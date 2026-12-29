/*
 * THE DEMAND BOARD — creating new routes when people want them.
 *
 * In plain words: sometimes no trotro is going where a passenger wants. This
 * file writes those unmet requests onto a "board." When enough people (5 or
 * more) waiting near each other could share one road, even if some get off
 * earlier than others, it bundles them together and offers a nearby driver the
 * chance to run that brand-new route.
 */

import { StatusCodes } from "http-status-codes";
import { Types } from "mongoose";
import DemandRequest from "../models/DemandRequest";
import DemandCluster from "../models/DemandCluster";
import DriverProfile from "../models/DriverProfile";
import DriverRun from "../models/DriverRun";
import { ServiceResponse } from "../../src/types/response.types";
import Booking from "../models/Booking";
import { mapsService } from "./maps.service";
import { decodePolyline, type Point } from "./polyline";
import { servesRider } from "./routeFit";
import { resolveZone } from "./zoneResolver";
import { publish, demandChannel, driverChannel } from "../services/realtime/sse";
import { toCell, formClusters, type DemandItem } from "./demand.core";
import type { BookingStatus, LocationPoint } from "../types/booking.types";

const DEMAND_WINDOW_MIN = 30;
const DRIVER_DEMAND_RADIUS_KM = 8;
const demandWindowCutoff = (): Date =>
  new Date(Date.now() - DEMAND_WINDOW_MIN * 60 * 1000);
const COMMITTED_STATUSES: BookingStatus[] = [
  "requested",
  "accepted",
  "arrived",
  "in_progress",
];

// Grouping runs every couple of minutes over the same waiting people, so remember
// each road for as long as they can be waiting instead of paying Google again.
const pathCache = new Map<string, { at: number; path: Promise<Point[] | null> }>();

const getPath = (from: Point, to: Point): Promise<Point[] | null> => {
  const expired = demandWindowCutoff().getTime();
  for (const [key, entry] of pathCache)
    if (entry.at < expired) pathCache.delete(key);

  const key = [from.lat, from.lng, to.lat, to.lng]
    .map((n) => n.toFixed(4))
    .join(",");
  const known = pathCache.get(key);
  if (known) return known.path;

  const path = mapsService
    .getDirections(from, to, { traffic: false })
    .then((r) => (r.polyline ? decodePolyline(r.polyline) : null))
    .catch(() => {
      pathCache.delete(key); // try again next time
      return null;
    });
  pathCache.set(key, { at: Date.now(), path });
  return path;
};

export const recordDemand = async (
  passengerId: Types.ObjectId,
  pickup: Point,
  destination: LocationPoint,
  seats: number,
): Promise<any> => {
  return DemandRequest.create({
    passenger: passengerId,
    pickup: {
      latitude: pickup.lat,
      longitude: pickup.lng,
      zoneId: resolveZone(pickup.lat, pickup.lng),
    },
    destination: {
      latitude: destination.latitude,
      longitude: destination.longitude,
      zoneId: resolveZone(destination.latitude, destination.longitude),
    },
    originH3: toCell(pickup.lat, pickup.lng),
    seats,
    status: "pending",
  });
};

export const runClustering = async (): Promise<{ clustersFormed: number }> => {
  const pending = await DemandRequest.find({
    status: "pending",
    createdAt: { $gte: demandWindowCutoff() },
  });
  if (!pending.length) return { clustersFormed: 0 };

  const byId = new Map<string, any>();
  const items: DemandItem[] = pending.map((r) => {
    byId.set(String(r._id), r);
    return {
      id: String(r._id),
      h3: r.originH3 as string,
      pickup: {
        lat: r.pickup?.latitude as number,
        lng: r.pickup?.longitude as number,
      },
      dest: {
        lat: r.destination?.latitude as number,
        lng: r.destination?.longitude as number,
      },
      seats: (r.seats as number) ?? 1,
    };
  });

  const clusters = await formClusters(items, getPath);
  let clustersFormed = 0;

  for (const cluster of clusters) {
    // Claim the requests first. If another run of this got to any of them, let go
    // so nobody ends up in two groups.
    const clusterId = new Types.ObjectId();
    const claimed = await DemandRequest.updateMany(
      { _id: { $in: cluster.requestIds }, status: "pending" },
      { $set: { status: "clustered", cluster: clusterId } },
    );
    if (claimed.modifiedCount < cluster.requestIds.length) {
      await DemandRequest.updateMany(
        { cluster: clusterId },
        { $set: { status: "pending", cluster: null } },
      );
      continue;
    }

    const rep = byId.get(cluster.furthestId);
    const [doc] = await DemandCluster.create([
      {
        _id: clusterId,
        destination: {
          town: rep.destination?.town,
          zoneId: rep.destination?.zoneId,
          latitude: rep.destination?.latitude,
          longitude: rep.destination?.longitude,
        },
        centroid: {
          type: "Point",
          coordinates: [cluster.centroid.lng, cluster.centroid.lat],
        },
        requests: cluster.requestIds,
        passengerCount: cluster.passengerCount,
        totalSeats: cluster.totalSeats,
        status: "open",
      },
    ]);

    clustersFormed++;

    // Notify drivers if 5 or more passengers form a cluster
    if (cluster.passengerCount >= 5) {
      const nearbyRuns = await DriverRun.find({
        status: "active",
        currentLocation: {
          $near: {
            $geometry: {
              type: "Point",
              coordinates: [cluster.centroid.lng, cluster.centroid.lat],
            },
            $maxDistance: DRIVER_DEMAND_RADIUS_KM * 1000,
          },
        },
      }).select("driver");

      for (const run of nearbyRuns) {
        publish(driverChannel(run.driver), "high_demand_alert", {
          clusterId: doc._id,
          passengerCount: cluster.passengerCount,
          location: doc.centroid?.coordinates,
          destinationTown: doc.destination?.town,
        });
      }
    }
  }

  return { clustersFormed };
};

export const getDemandStatusService = async (
  passengerId: Types.ObjectId,
  demandId: string,
): Promise<ServiceResponse> => {
  const demand = await DemandRequest.findById(demandId).populate(
    "cluster",
    "status passengerCount destination run",
  );
  if (!demand)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Demand request not found",
    };
  if (String(demand.passenger) !== String(passengerId))
    return { status: StatusCodes.FORBIDDEN, message: "Not your request" };
  return { status: StatusCodes.OK, message: "Demand status", data: { demand } };
};

export const listDemandForDriverService = async (
  driverUserId: Types.ObjectId,
): Promise<ServiceResponse> => {
  const profile = await DriverProfile.findOne({ user: driverUserId });
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };

  const run = await DriverRun.findOne({
    driver: profile._id,
    status: "active",
  });
  if (!run)
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Start a run to see demand near you",
    };

  const [lng, lat] = run.currentLocation!.coordinates as number[];
  const clusters = await DemandCluster.find({
    status: "open",
    centroid: {
      $near: {
        $geometry: { type: "Point", coordinates: [lng, lat] },
        $maxDistance: DRIVER_DEMAND_RADIUS_KM * 1000,
      },
    },
  }).limit(20);

  return {
    status: StatusCodes.OK,
    message: "Demand clusters near you",
    data: { count: clusters.length, clusters },
  };
};

export const acceptDemandService = async (
  driverUserId: Types.ObjectId,
  clusterId: string,
): Promise<ServiceResponse> => {
  const profile = await DriverProfile.findOne({ user: driverUserId });
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };

  const run = await DriverRun.findOne({
    driver: profile._id,
    status: "active",
  });
  if (!run)
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "You need an active run to accept demand",
    };

  const taken: ServiceResponse = {
    status: StatusCodes.CONFLICT,
    message: "This demand is no longer available",
  };
  const offer = await DemandCluster.findOne({ _id: clusterId, status: "open" });
  if (!offer?.destination || !offer.centroid) return taken;

  // The new route: from the trotro, past the waiting group, to the furthest stop.
  const [vanLng, vanLat] = run.currentLocation!.coordinates as number[];
  const [groupLng, groupLat] = offer.centroid.coordinates as number[];
  const van = { lat: vanLat, lng: vanLng };
  const end = {
    lat: offer.destination.latitude,
    lng: offer.destination.longitude,
  };
  const route = await mapsService
    .getDirections(van, end, {
      traffic: false,
      via: [{ lat: groupLat, lng: groupLng }],
    })
    .catch(() => null);
  const routePolyline = route?.polyline || null;

  // Passengers this driver already has must still reach their stops.
  const committed = await Booking.find({
    run: run._id,
    status: { $in: COMMITTED_STATUSES },
  });
  const allStillFit = committed.every((b) =>
    servesRider(
      { van, end, routePolyline },
      {
        pickup:
          b.status === "in_progress"
            ? undefined
            : { lat: b.pickup!.latitude, lng: b.pickup!.longitude },
        dest: { lat: b.destination!.latitude, lng: b.destination!.longitude },
      },
    ),
  );
  if (!allStillFit)
    return {
      status: StatusCodes.CONFLICT,
      message:
        "You have passengers whose stops aren't on this route. Finish their trips first.",
    };

  const cluster = await DemandCluster.findOneAndUpdate(
    { _id: clusterId, status: "open" },
    {
      $set: {
        status: "accepted",
        driver: profile._id,
        run: run._id,
        acceptedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!cluster) return taken;

  run.destination = {
    town: cluster.destination?.town ?? "Destination",
    zoneId: cluster.destination?.zoneId as string,
    latitude: cluster.destination?.latitude as number,
    longitude: cluster.destination?.longitude as number,
  };
  // Never keep the old route: passengers are matched against it.
  run.routePolyline = routePolyline;
  run.routeDistanceKm = route?.distanceKm ?? null;
  await run.save();

  const requests = await DemandRequest.find({ cluster: cluster._id });
  for (const req of requests) {
    req.status = "served";
    await req.save();
    publish(demandChannel(String(req._id)), "demand_matched", {
      runId: run._id,
      destination: cluster.destination,
    });
  }

  return {
    status: StatusCodes.OK,
    message: `Accepted ${cluster.passengerCount} passengers heading to ${cluster.destination?.town ?? "the destination"}. Your route is updated.`,
    data: { cluster, run },
  };
};
