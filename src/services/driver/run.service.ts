import { StatusCodes } from "http-status-codes";
import { Types } from "mongoose";
import DriverProfile from "../../models/DriverProfile";
import Vehicle from "../../models/Vehicle";
import DriverRun from "../../models/DriverRun";
import { ServiceResponse } from "../../types/response.types";
import { mapsService } from "../../matching/maps.service";
import { broadcastRunLocation } from "../../booking/tracking.service";
import { resolveRunBookings } from "../../booking/lifecycle.service";
import { publish, driverChannel } from "../realtime/sse";
import {
  isRedisEnabled,
  geoUpsert,
  geoRemove,
  geoNearby,
} from "../realtime/redis";

const clampSeats = (n: number, max: number): number =>
  Math.max(0, Math.min(max, Math.floor(n)));

const STALE_RUN_MINUTES = 15;
const staleRunCutoff = (): Date =>
  new Date(Date.now() - STALE_RUN_MINUTES * 60 * 1000);

/**
 * A driver whose phone has been silent for 15 minutes goes inactive: they get no
 * more requests until they start a new run, and passengers waiting for them get
 * another driver.
 */
export const endStaleRuns = async (): Promise<void> => {
  const silent = {
    status: "active" as const,
    lastLocationAt: { $lt: staleRunCutoff() },
  };
  const stale = await DriverRun.find(silent).select("driver");

  const ended: typeof stale = [];
  for (const run of stale) {
    const claimed = await DriverRun.findOneAndUpdate(
      { _id: run._id, ...silent },
      { $set: { status: "ended", endedAt: new Date() } },
    );
    if (claimed) ended.push(run);
  }
  if (!ended.length) return;

  await DriverProfile.updateMany(
    { _id: { $in: ended.map((r) => r.driver) } },
    { $set: { isOnline: false } },
  );
  await Promise.all(
    ended.map((r) => geoRemove(String(r._id)).catch(() => {})),
  );

  // Last, because finding new drivers searches the active runs again.
  for (const run of ended) {
    publish(driverChannel(run.driver), "went_inactive", { runId: run._id });
    await resolveRunBookings(String(run._id), { completeInProgress: false });
  }
};

export const startRunService = async (
  driverUserId: Types.ObjectId,
  payload: {
    fromLat: number;
    fromLng: number;
    toLat: number;
    toLng: number;
    availableSeats: number;
  },
): Promise<ServiceResponse> => {
  const profile = await DriverProfile.findOne({ user: driverUserId });
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };

  if (
    payload.fromLat == null ||
    payload.fromLng == null ||
    payload.toLat == null ||
    payload.toLng == null
  ) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Start and destination coordinates are required",
    };
  }

  if (payload.fromLat === payload.toLat && payload.fromLng === payload.toLng) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Start and destination cannot be the same",
    };
  }

  const origin = {
    latitude: payload.fromLat,
    longitude: payload.fromLng,
  };

  const destination = {
    latitude: payload.toLat,
    longitude: payload.toLng,
  };

  const existing = await DriverRun.findOne({
    driver: profile._id,
    status: "active",
  });
  if (existing)
    return {
      status: StatusCodes.CONFLICT,
      message:
        "You already have an active run. End it before starting another.",
      data: { runId: existing._id },
    };

  const vehicle = await Vehicle.findOne({
    driver: profile._id,
    vehicleStatus: "approved",
  });
  const capacity = (vehicle?.vehicleCapacity as number) ?? 1;
  // The driver tells us the vacant seats; never allow more than the vehicle holds.
  const availableSeats = clampSeats(payload.availableSeats, capacity);

  let routePolyline: string | null = null;
  let routeDistanceKm: number | null = null;
  try {
    const directions = await mapsService.getDirections(
      { lat: origin.latitude, lng: origin.longitude },
      { lat: destination.latitude, lng: destination.longitude },
    );
    routePolyline = directions.polyline;
    routeDistanceKm = directions.distanceKm;
  } catch {}

  const run = await DriverRun.create({
    driver: profile._id,
    vehicle: vehicle?._id,
    origin,
    destination,
    routePolyline,
    routeDistanceKm,
    currentLocation: {
      type: "Point",
      coordinates: [origin.longitude, origin.latitude],
    },
    availableSeats,
    totalSeats: capacity,
    status: "active",
    startedAt: new Date(),
    lastLocationAt: new Date(),
  });

  profile.isOnline = true;
  profile.lastSeenAt = new Date();
  await profile.save();

  void geoUpsert(String(run._id), origin.longitude, origin.latitude).catch(
    () => {},
  );

  return {
    status: StatusCodes.CREATED,
    message: "Run started. You are now live.",
    data: { run },
  };
};

const getActiveRun = async (driverUserId: Types.ObjectId) => {
  const profile = await DriverProfile.findOne({ user: driverUserId });
  if (!profile) return { profile: null, run: null };
  const run = await DriverRun.findOne({
    driver: profile._id,
    status: "active",
  });
  return { profile, run };
};

export const updateLocationService = async (
  driverUserId: Types.ObjectId,
  payload: { latitude: number; longitude: number },
): Promise<ServiceResponse> => {
  const { profile, run } = await getActiveRun(driverUserId);
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };
  if (!run) return { status: StatusCodes.NOT_FOUND, message: "No active run" };

  run.currentLocation = {
    type: "Point",
    coordinates: [payload.longitude, payload.latitude],
  };
  run.lastLocationAt = new Date();
  await run.save();

  profile.lastSeenAt = new Date();
  await profile.save();

  void geoUpsert(String(run._id), payload.longitude, payload.latitude).catch(
    () => {},
  );
  await broadcastRunLocation(run);

  return {
    status: StatusCodes.OK,
    message: "Location updated",
    data: {
      location: run.currentLocation.coordinates,
      availableSeats: run.availableSeats,
    },
  };
};

export const updateSeatsService = async (
  driverUserId: Types.ObjectId,
  payload: { availableSeats?: number; delta?: number },
): Promise<ServiceResponse> => {
  const { profile, run } = await getActiveRun(driverUserId);
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };
  if (!run) return { status: StatusCodes.NOT_FOUND, message: "No active run" };

  const next =
    payload.availableSeats != null
      ? payload.availableSeats
      : run.availableSeats + (payload.delta ?? 0);
  run.availableSeats = clampSeats(next, run.totalSeats);
  await run.save();

  return {
    status: StatusCodes.OK,
    message: "Seats updated",
    data: { availableSeats: run.availableSeats, totalSeats: run.totalSeats },
  };
};

export const endRunService = async (
  driverUserId: Types.ObjectId,
): Promise<ServiceResponse> => {
  const { profile, run } = await getActiveRun(driverUserId);
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };
  if (!run) return { status: StatusCodes.NOT_FOUND, message: "No active run" };

  run.status = "ended";
  run.endedAt = new Date();
  await run.save();

  profile.isOnline = false;
  await profile.save();

  void geoRemove(String(run._id)).catch(() => {});
  await resolveRunBookings(String(run._id), { completeInProgress: true });

  return {
    status: StatusCodes.OK,
    message: "Run ended. You are now offline.",
    data: { runId: run._id },
  };
};

export const getActiveRunService = async (
  driverUserId: Types.ObjectId,
): Promise<ServiceResponse> => {
  const { profile, run } = await getActiveRun(driverUserId);
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };
  if (!run) return { status: StatusCodes.NOT_FOUND, message: "No active run" };
  return { status: StatusCodes.OK, message: "Active run", data: { run } };
};

export const findNearbyRuns = async (opts: {
  lat: number;
  lng: number;
  destinationZone?: string;
  minSeats?: number;
  radiusKm?: number;
  limit?: number;
}) => {
  // End runs that have stopped sending location updates.
  await endStaleRuns();

  const radiusKm = opts.radiusKm ?? 5;
  const limit = opts.limit ?? 20;

  const filter: Record<string, any> = {
    status: "active",
    availableSeats: { $gte: opts.minSeats ?? 1 },
    lastLocationAt: { $gte: staleRunCutoff() },
  };

  // Optional destination-zone restriction.
  if (opts.destinationZone) {
    filter["destination.zoneId"] = opts.destinationZone;
  }

  // MongoDB finds nearby runs and returns them nearest-first.
  return DriverRun.find({
    ...filter,
    currentLocation: {
      $near: {
        $geometry: {
          type: "Point",
          coordinates: [opts.lng, opts.lat],
        },
        $maxDistance: radiusKm * 1000,
      },
    },
  }).limit(limit);
};
