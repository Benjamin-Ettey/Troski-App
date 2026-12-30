import type { AddressInfo } from "net";
import { StatusCodes } from "http-status-codes";
import app from "../app";
import Vehicle from "../models/Vehicle";
import { createJWT } from "../utils/token.utils";
import User from "../models/User";
import DriverProfile from "../models/DriverProfile";
import DriverRun from "../models/DriverRun";
import Booking from "../models/Booking";
import { matchRideService } from "../matching/match.service";
import {
  acceptBookingService,
  cancelBookingService,
  declineBookingService,
  expireStaleRequests,
  expireUnansweredOffers,
  expireUnpaidBookings,
  getBookingByIdService,
  updateBookingStatusService,
} from "../booking/booking.service";
import { bookingChannel } from "../booking/tracking.service";
import PaymentTransaction from "../models/PaymentTransaction";
import { endRunService, endStaleRuns } from "../services/driver/run.service";
import { subscribe } from "../services/realtime/sse";
import { connectTestDb, clearDb, closeTestDb } from "./helpers/db";

const PICKUP = { lat: 5.567, lng: -0.208 };
const MADINA = { lat: 5.668, lng: -0.165 };

let seq = 0;
const makeUser = (role: "passenger" | "driver") => {
  const n = ++seq;
  return User.create({
    name: `${role} ${n}`, email: `${role}${n}@example.com`,
    phoneNumber: `+2332400${10000 + n}`, role, pinHash: "1234", phoneVerified: true,
  });
};

// A driver on the way to Madina, `kmSouth` before the passenger.
const makeDriver = async (kmSouth: number, dest = MADINA) => {
  const user = await makeUser("driver");
  const profile = await DriverProfile.create({
    user: user._id, verificationStatus: "approved",
  });
  const run = await DriverRun.create({
    driver: profile._id,
    origin: { latitude: 5.53, longitude: -0.21 },
    destination: { latitude: dest.lat, longitude: dest.lng },
    currentLocation: {
      type: "Point",
      coordinates: [PICKUP.lng, PICKUP.lat - kmSouth / 111],
    },
    availableSeats: 3, totalSeats: 4, status: "active", lastLocationAt: new Date(),
  });
  return { userId: user._id, profileId: profile._id, runId: run._id };
};

const requestRide = async () => {
  const passenger = await makeUser("passenger");
  const res = await matchRideService(passenger._id, {
    pickupLat: PICKUP.lat, pickupLng: PICKUP.lng,
    destLat: MADINA.lat, destLng: MADINA.lng, seats: 1,
  });
  expect(res.status).toBe(StatusCodes.CREATED);
  return { passengerId: passenger._id, bookingId: String(res.data.booking._id) };
};

const listen = (channel: string) => {
  const writes: string[] = [];
  subscribe(channel, {
    setHeader() {}, flushHeaders() {}, on() {},
    write: (chunk: string) => writes.push(chunk) > 0,
  } as any);
  return () => writes.join("");
};

beforeAll(async () => {
  await connectTestDb();
  await DriverRun.createIndexes();
});
afterAll(closeTestDb);
afterEach(clearDb);

describe("when a driver declines", () => {
  it("offers the same booking to the next driver, then the one after", async () => {
    const [a, b, c] = [await makeDriver(1.5), await makeDriver(2), await makeDriver(2.5)];
    const goingElsewhere = await makeDriver(1.7, { lat: 5.534, lng: -0.42 });
    const { passengerId, bookingId } = await requestRide();
    const heardByPassenger = listen(bookingChannel(bookingId));
    const heardByB = listen(`driver_${b.profileId}`);
    const heardElsewhere = listen(`driver_${goingElsewhere.profileId}`);

    expect((await Booking.findById(bookingId))?.driver).toEqual(a.profileId);

    await declineBookingService(a.userId, bookingId);
    let booking = await Booking.findById(bookingId);
    expect(booking?.status).toBe("requested");
    expect(booking?.driver).toEqual(b.profileId);
    expect(booking?.run).toEqual(b.runId);
    expect(heardByB()).toContain(`"bookingId":"${bookingId}"`);
    expect(heardByPassenger()).toContain("event: trying_next_driver");
    expect(heardByPassenger()).not.toContain(String(b.profileId));

    // A already said no, so it moves on to C rather than back.
    await declineBookingService(b.userId, bookingId);
    booking = await Booking.findById(bookingId);
    expect(booking?.driver).toEqual(c.profileId);
    expect(await Booking.countDocuments()).toBe(1);
    expect(heardElsewhere()).not.toContain("new_booking_offer");

    // The passenger never sees who declined.
    const seen = await getBookingByIdService(passengerId, "passenger", bookingId);
    expect(JSON.stringify(seen.data)).not.toContain(String(a.profileId));

    const accepted = await acceptBookingService(c.userId, bookingId);
    expect(accepted.status).toBe(StatusCodes.OK);
    expect((await DriverRun.findById(c.runId))?.availableSeats).toBe(2);
    expect((await DriverRun.findById(a.runId))?.availableSeats).toBe(3);
  });

  it("ends as no_drivers when nobody is left", async () => {
    const only = await makeDriver(1);
    const { bookingId } = await requestRide();
    const heard = listen(bookingChannel(bookingId));
    await declineBookingService(only.userId, bookingId);
    const booking = await Booking.findById(bookingId);
    expect(booking?.status).toBe("no_drivers");
    expect(booking?.driver).toBeNull();
    expect(heard()).toContain("event: booking_declined");
  });

  it("ignores a decline from a driver who wasn't offered it", async () => {
    const a = await makeDriver(1.5);
    const b = await makeDriver(2);
    const { bookingId } = await requestRide();
    const res = await declineBookingService(b.userId, bookingId);
    expect(res.status).toBe(StatusCodes.CONFLICT);
    expect((await Booking.findById(bookingId))?.driver).toEqual(a.profileId);
  });
});

describe("when a driver doesn't answer", () => {
  const offeredSecondsAgo = (bookingId: string, seconds: number) =>
    Booking.updateOne(
      { _id: bookingId },
      { $set: { offeredAt: new Date(Date.now() - seconds * 1000) } },
    );

  it("moves the offer on after 30 seconds, not before", async () => {
    const a = await makeDriver(1.5);
    const b = await makeDriver(2);
    const { bookingId } = await requestRide();
    const heardByA = listen(`driver_${a.profileId}`);
    const heardByB = listen(`driver_${b.profileId}`);

    await offeredSecondsAgo(bookingId, 25);
    await expireUnansweredOffers();
    expect((await Booking.findById(bookingId))?.driver).toEqual(a.profileId);

    await offeredSecondsAgo(bookingId, 31);
    // Two servers checking at the same moment must hand it over only once.
    await Promise.all([expireUnansweredOffers(), expireUnansweredOffers()]);
    expect((await Booking.findById(bookingId))?.driver).toEqual(b.profileId);
    expect(heardByA()).toContain("event: offer_expired");
    expect(heardByB().match(/new_booking_offer/g)).toHaveLength(1);

    // B gets a full 30 seconds of their own, and A is too late.
    await expireUnansweredOffers();
    expect((await Booking.findById(bookingId))?.driver).toEqual(b.profileId);
    expect((await acceptBookingService(a.userId, bookingId)).status).toBe(
      StatusCodes.CONFLICT,
    );
    expect((await acceptBookingService(b.userId, bookingId)).status).toBe(
      StatusCodes.OK,
    );

    // Once accepted, it's never taken away for being old.
    await offeredSecondsAgo(bookingId, 60);
    await expireUnansweredOffers();
    expect((await Booking.findById(bookingId))?.status).toBe("accepted");
  });

  it("ends as no_drivers when nobody answers", async () => {
    await makeDriver(1);
    const { bookingId } = await requestRide();
    await offeredSecondsAgo(bookingId, 31);
    await expireUnansweredOffers();
    expect((await Booking.findById(bookingId))?.status).toBe("no_drivers");
  });

  it("carries on a hand-over that was cut short", async () => {
    const a = await makeDriver(1);
    const { bookingId } = await requestRide();
    await offeredSecondsAgo(bookingId, 31);
    await Booking.updateOne({ _id: bookingId }, { $set: { driver: null, run: null } });
    await expireUnansweredOffers();
    expect((await Booking.findById(bookingId))?.driver).toEqual(a.profileId);
  });
});

describe("the driver's live connection", () => {
  let server: ReturnType<typeof app.listen>;
  const open = new AbortController();
  beforeAll(() => {
    server = app.listen(0);
  });
  afterAll(() => {
    open.abort();
    server.closeAllConnections();
    server.close();
  });

  const connect = (userId?: unknown, role = "driver") => {
    const { port } = server.address() as AddressInfo;
    const token = createJWT({ payload: { user: { _id: userId, role } } });
    return fetch(`http://127.0.0.1:${port}/api/v1/driver/stream`, {
      headers: userId ? { Authorization: `Bearer ${token}` } : {},
      signal: open.signal,
    });
  };
  const readUntil = async (res: Response, text: string) => {
    const reader = res.body!.getReader();
    let heard = "";
    while (!heard.includes(text)) {
      const { value, done } = await reader.read();
      if (done) break;
      heard += new TextDecoder().decode(value);
    }
    reader.releaseLock();
    return heard;
  };
  const approveVehicle = (driver: { profileId: unknown }) =>
    Vehicle.create({
      driver: driver.profileId, vehicleMake: "Toyota", plateNumber: `GT-${++seq}-26`,
      vehicleColor: "white", vehicleCapacity: 14, vehicleStatus: "approved",
      vehicleImage: "x", insuranceCertImage: "x", vehicleRegDocImage: "x",
      DVLARoadworthyImage: "x",
    } as any);

  it("delivers offers and cancellations, and resends a waiting offer", async () => {
    const driver = await makeDriver(1);
    await approveVehicle(driver);
    const stream = await connect(driver.userId);
    expect(stream.headers.get("content-type")).toContain("text/event-stream");
    await readUntil(stream, ": connected");

    const { passengerId, bookingId } = await requestRide();
    const offer = await readUntil(stream, "\n\n");
    expect(offer).toContain("event: new_booking_offer");
    expect(offer).toContain(bookingId);
    expect(offer).toMatch(/"expiresAt":"20/);

    // The phone lost signal and reconnected.
    const again = await connect(driver.userId);
    expect(await readUntil(again, "expiresAt")).toContain(bookingId);

    await cancelBookingService(passengerId, "passenger", bookingId);
    expect(await readUntil(stream, "\n\n")).toContain("event: booking_cancelled");
  });

  it("is only for approved drivers", async () => {
    const passenger = await makeUser("passenger");
    const noVehicle = await makeDriver(1);
    expect((await connect()).status).toBe(StatusCodes.UNAUTHORIZED);
    expect((await connect(passenger._id, "passenger")).status).toBe(StatusCodes.FORBIDDEN);
    expect((await connect(noVehicle.userId)).status).toBe(StatusCodes.FORBIDDEN);
  });
});

describe("choosing a trotro the passenger has time to pay for", () => {
  it("prefers one that won't drive past before they've paid", async () => {
    await makeDriver(0.4); // about a minute away
    const further = await makeDriver(2);
    const { bookingId } = await requestRide();
    expect((await Booking.findById(bookingId))?.driver).toEqual(further.profileId);
  });

  it("still uses a very close one when it's the only one", async () => {
    const close = await makeDriver(0.4);
    const { bookingId } = await requestRide();
    expect((await Booking.findById(bookingId))?.driver).toEqual(close.profileId);
  });
});

describe("when a driver drops out after the passenger paid", () => {
  const paidRide = async () => {
    const first = await makeDriver(1.5);
    const ride = await requestRide();
    await acceptBookingService(first.userId, ride.bookingId);
    const booking = await Booking.findByIdAndUpdate(ride.bookingId, {
      $set: { paymentStatus: "escrow_held" },
    });
    await PaymentTransaction.create({
      passenger: ride.passengerId, booking: ride.bookingId,
      amount: booking!.fareEstimate, reference: `test_${ride.bookingId}`,
      status: "success", escrowStatus: "held",
    });
    return { first, ...ride };
  };
  const seats = async (d: { runId: unknown }) =>
    (await DriverRun.findById(d.runId))?.availableSeats;

  it("gives them another driver without paying again", async () => {
    const { first, passengerId, bookingId } = await paidRide();
    const second = await makeDriver(2);
    const heard = listen(bookingChannel(bookingId));

    const res = await cancelBookingService(first.userId, "driver", bookingId, "Flat tyre");
    expect(res.status).toBe(StatusCodes.OK);
    let booking = await Booking.findById(bookingId);
    expect(booking?.status).toBe("requested");
    expect(booking?.driver).toEqual(second.profileId);
    expect(booking?.paymentStatus).toBe("escrow_held");
    expect(await seats(first)).toBe(3);
    expect(heard()).toContain("event: driver_dropped_out");

    // The new driver stays hidden until they accept.
    const seen = await getBookingByIdService(passengerId, "passenger", bookingId);
    expect(JSON.stringify(seen.data)).not.toContain(String(second.profileId));

    await acceptBookingService(second.userId, bookingId);
    expect(heard()).toContain('"paymentRequired":false');
    expect(heard()).toContain("event: ride_unlocked");
    expect(await seats(second)).toBe(2);
    await expireUnpaidBookings();
    const arrived = await updateBookingStatusService(second.userId, bookingId, "arrived");
    expect(arrived.status).toBe(StatusCodes.OK);
  });

  it("refunds everything when nobody else can take them", async () => {
    const { first, bookingId } = await paidRide();
    await cancelBookingService(first.userId, "driver", bookingId);
    const booking = await Booking.findById(bookingId);
    expect(booking?.status).toBe("no_drivers");
    expect(booking?.paymentStatus).toBe("refunding");
    const tx = await PaymentTransaction.findOne({ booking: bookingId });
    expect(tx?.refund).toMatchObject({ amount: tx?.amount, charge: 0, penalty: 0 });
  });

  it("does the same when the driver ends their run", async () => {
    const { first, bookingId } = await paidRide();
    const second = await makeDriver(2);
    await endRunService(first.userId);
    expect((await Booking.findById(bookingId))?.driver).toEqual(second.profileId);
  });

  it("makes a silent driver inactive and moves their passenger on", async () => {
    const { first, bookingId } = await paidRide();
    const second = await makeDriver(2);
    await DriverProfile.updateOne({ _id: first.profileId }, { $set: { isOnline: true } });
    await DriverRun.updateOne(
      { _id: first.runId },
      { $set: { lastLocationAt: new Date(Date.now() - 16 * 60_000) } },
    );
    await Promise.all([endStaleRuns(), endStaleRuns()]);
    expect((await DriverRun.findById(first.runId))?.status).toBe("ended");
    expect((await DriverProfile.findById(first.profileId))?.isOnline).toBe(false);
    expect((await Booking.findById(bookingId))?.driver).toEqual(second.profileId);
    expect(await seats(first)).toBe(3);
  });

  it("gives a full 15 minutes to find the new driver", async () => {
    const { first, bookingId } = await paidRide();
    await makeDriver(2);
    await Booking.collection.updateOne(
      { _id: (await Booking.findById(bookingId))!._id },
      { $set: { createdAt: new Date(Date.now() - 60 * 60_000), requestedAt: new Date(Date.now() - 60 * 60_000) } },
    );
    await cancelBookingService(first.userId, "driver", bookingId);
    await expireStaleRequests();
    expect((await Booking.findById(bookingId))?.status).toBe("requested");
  });

  it("tells a passenger who cancels exactly what they get back", async () => {
    const { passengerId, bookingId } = await paidRide();
    const res = await cancelBookingService(passengerId, "passenger", bookingId);
    expect(res.message).toMatch(/GHS \d+\.\d\d will be refunded, after a GHS \d+\.\d\d payment charge/);
    const twice = await cancelBookingService(passengerId, "passenger", bookingId);
    expect(twice.status).toBe(StatusCodes.BAD_REQUEST);
  });
});

describe("bookings nobody paid for", () => {
  const acceptedRide = async () => {
    const driver = await makeDriver(1);
    const ride = await requestRide();
    await acceptBookingService(driver.userId, ride.bookingId);
    return { driver, ...ride };
  };
  const acceptedMinutesAgo = (bookingId: string, minutes: number, extra = {}) =>
    Booking.updateOne(
      { _id: bookingId },
      { $set: { acceptedAt: new Date(Date.now() - minutes * 60_000), ...extra } },
    );

  it("can't be started by the driver until paid", async () => {
    const { driver, bookingId } = await acceptedRide();
    const early = await updateBookingStatusService(driver.userId, bookingId, "arrived");
    expect(early.status).toBe(StatusCodes.PAYMENT_REQUIRED);
    expect((await Booking.findById(bookingId))?.status).toBe("accepted");

    await Booking.updateOne({ _id: bookingId }, { $set: { paymentStatus: "escrow_held" } });
    const paid = await updateBookingStatusService(driver.userId, bookingId, "arrived");
    expect(paid.status).toBe(StatusCodes.OK);
  });

  it("are cancelled after 5 minutes and give the seat back once", async () => {
    const { driver, bookingId } = await acceptedRide();
    const heardByDriver = listen(`driver_${driver.profileId}`);
    expect((await DriverRun.findById(driver.runId))?.availableSeats).toBe(2);

    await acceptedMinutesAgo(bookingId, 4);
    await expireUnpaidBookings();
    expect((await Booking.findById(bookingId))?.status).toBe("accepted");

    await acceptedMinutesAgo(bookingId, 6);
    await Promise.all([expireUnpaidBookings(), expireUnpaidBookings()]);
    const booking = await Booking.findById(bookingId);
    expect(booking?.status).toBe("cancelled");
    expect(booking?.cancellation).toMatchObject({ by: "system", reason: "payment_timeout" });
    expect((await DriverRun.findById(driver.runId))?.availableSeats).toBe(3);
    expect(heardByDriver()).toContain("event: booking_cancelled");
  });

  it("stay when they were paid in time", async () => {
    const { bookingId } = await acceptedRide();
    await acceptedMinutesAgo(bookingId, 60, { paymentStatus: "escrow_held" });
    await expireUnpaidBookings();
    expect((await Booking.findById(bookingId))?.status).toBe("accepted");
  });
});
