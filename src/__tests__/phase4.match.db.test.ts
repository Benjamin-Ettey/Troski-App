import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";
import User from "../models/User";
import Booking from "../models/Booking";
import DriverRun from "../models/DriverRun";
import { matchRideService } from "../matching/match.service";
import { encodePolyline, type Point } from "../matching/polyline";
import { connectTestDb, clearDb, closeTestDb } from "./helpers/db";

// Passenger in Accra; destination is "Mim" (coordinates — matching is coords-only now).
const PICKUP = { lat: 5.56, lng: -0.2 };
// Van ~2 km south, so it reaches the passenger on its way north-west to Mim.
const VAN = { lat: 5.542, lng: -0.2 };
const DEST = { latitude: 6.75, longitude: -2.52 };

let passengerId: any;

beforeAll(async () => {
  await connectTestDb();
  await DriverRun.createIndexes();
});
afterAll(async () => {
  await closeTestDb();
});
afterEach(async () => {
  await clearDb();
});

beforeEach(async () => {
  const passenger = await User.create({
    name: "Ama Rider", email: "rider@example.com", phoneNumber: "+233240000001",
    role: "passenger", pinHash: "1234", phoneVerified: true,
  });
  passengerId = passenger._id;
});

// Seed an active run near the passenger, heading to the destination.
const seedRun = async (opts: { seats?: number; lng?: number; lat?: number } = {}) =>
  DriverRun.create({
    driver: new mongoose.Types.ObjectId(),
    vehicle: new mongoose.Types.ObjectId(),
    origin: { town: "Accra", zoneId: "ACCRA_CBD", latitude: PICKUP.lat, longitude: PICKUP.lng },
    destination: { town: "Mim", latitude: DEST.latitude, longitude: DEST.longitude },
    currentLocation: {
      type: "Point",
      coordinates: [opts.lng ?? VAN.lng, opts.lat ?? VAN.lat],
    },
    availableSeats: opts.seats ?? 3,
    totalSeats: 4,
    status: "active",
    lastLocationAt: new Date(),
  });

// Default match request to the seeded destination.
const matchReq = (over: Record<string, any> = {}) => ({
  pickupLat: PICKUP.lat,
  pickupLng: PICKUP.lng,
  destLat: DEST.latitude,
  destLng: DEST.longitude,
  seats: 1,
  ...over,
});

describe("Booking Phase 4 — match a ride", () => {
  it("offers the trip to a nearby run without taking a seat yet", async () => {
    const run = await seedRun({ seats: 3 });

    const res = await matchRideService(passengerId, matchReq());

    expect(res.status).toBe(StatusCodes.CREATED);
    expect(res.data.booking.status).toBe("requested");
    expect(res.data.booking.fareEstimate).toBeGreaterThan(0);
    // The passenger hasn't paid, so they aren't told which trotro.
    expect(res.data.booking.run).toBeUndefined();

    const booking = await Booking.findById(res.data.booking._id);
    expect(booking?.run).toEqual(run._id);
    const updated = await DriverRun.findById(run._id);
    expect(updated?.availableSeats).toBe(3);
  });

  it("skips a nearer trotro that is going somewhere else", async () => {
    const elsewhere = await seedRun({ lat: 5.555 });
    await DriverRun.updateOne(
      { _id: elsewhere._id },
      { $set: { "destination.latitude": 5.6667, "destination.longitude": -0.0167 } },
    );
    const goingThere = await seedRun();
    const res = await matchRideService(passengerId, matchReq());
    const booking = await Booking.findById(res.data.booking._id);
    expect(booking?.run).toEqual(goingThere._id);
  });

  it("won't match a van that has already passed the passenger", async () => {
    await seedRun({ seats: 3, lat: 5.578, lng: PICKUP.lng });
    const res = await matchRideService(passengerId, matchReq());
    expect(res.status).toBe(StatusCodes.NOT_FOUND);
    expect(res.data.demandId).toBeDefined();
  });

  it("returns 404 when no trotro is heading that way nearby", async () => {
    const res = await matchRideService(passengerId, matchReq());
    expect(res.status).toBe(StatusCodes.NOT_FOUND);
  });

  it("won't match a run without enough seats", async () => {
    await seedRun({ seats: 1 });
    const res = await matchRideService(passengerId, matchReq({ seats: 2 }));
    expect(res.status).toBe(StatusCodes.NOT_FOUND);
  });

  it("blocks a passenger who already has an active ride", async () => {
    await seedRun({ seats: 3 });
    await matchRideService(passengerId, matchReq());

    await seedRun({ seats: 3 });
    const res = await matchRideService(passengerId, matchReq());
    expect(res.status).toBe(StatusCodes.CONFLICT);
  });
});

describe("Booking Phase 4 — route-corridor matching (with a polyline)", () => {
  // A straight west->east route; van at the western start.
  const ROUTE: Point[] = Array.from({ length: 11 }, (_, i) => ({
    lat: 5.5,
    lng: -0.2 + i * 0.01, // -0.20 .. -0.10
  }));
  const CORRIDOR_VAN = { lat: 5.5, lng: -0.2 }; // route[0]
  const PICKUP_ON_ROUTE = { lat: 5.5, lng: -0.18 }; // route[2]
  const DEST_AHEAD = { lat: 5.5, lng: -0.12 }; // route[8]
  const DEST_BEHIND = { lat: 5.5, lng: -0.19 }; // route[1], before pickup

  const seedRouteRun = async () =>
    DriverRun.create({
      driver: new mongoose.Types.ObjectId(),
      vehicle: new mongoose.Types.ObjectId(),
      origin: { town: "Start", zoneId: "ACCRA_CBD", latitude: CORRIDOR_VAN.lat, longitude: CORRIDOR_VAN.lng },
      destination: { town: "End", latitude: 5.5, longitude: -0.1 },
      routePolyline: encodePolyline(ROUTE),
      currentLocation: { type: "Point", coordinates: [CORRIDOR_VAN.lng, CORRIDOR_VAN.lat] },
      availableSeats: 3,
      totalSeats: 4,
      status: "active",
      lastLocationAt: new Date(),
    });

  it("matches when the destination is ahead on the van's route", async () => {
    await seedRouteRun();
    const res = await matchRideService(passengerId, {
      pickupLat: PICKUP_ON_ROUTE.lat,
      pickupLng: PICKUP_ON_ROUTE.lng,
      destLat: DEST_AHEAD.lat,
      destLng: DEST_AHEAD.lng,
      seats: 1,
    });
    expect(res.status).toBe(StatusCodes.CREATED);
  });

  it("does NOT match when the destination is behind the pickup", async () => {
    await seedRouteRun();
    const res = await matchRideService(passengerId, {
      pickupLat: PICKUP_ON_ROUTE.lat,
      pickupLng: PICKUP_ON_ROUTE.lng,
      destLat: DEST_BEHIND.lat,
      destLng: DEST_BEHIND.lng,
      seats: 1,
    });
    expect(res.status).toBe(StatusCodes.NOT_FOUND); // wrong direction -> demand
  });
});
