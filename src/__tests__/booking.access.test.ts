import { jest } from "@jest/globals";
import mongoose from "mongoose";
import Booking from "../models/Booking";
import { canAccessRideDetails } from "../booking/access";
import { maskSensitiveBooking } from "../booking/booking.service";
import { broadcastRunLocation, bookingChannel } from "../booking/tracking.service";
import { subscribe } from "../services/realtime/sse";

const id = () => new mongoose.Types.ObjectId();

const makeBooking = (paymentStatus: string) =>
  new Booking({
    passenger: id(),
    driver: id(),
    vehicle: id(),
    run: id(),
    pickup: { latitude: 5.56, longitude: -0.2 },
    destination: { latitude: 5.66, longitude: -0.1 },
    pickupPoint: { latitude: 5.56, longitude: -0.2 },
    distanceKm: 8,
    fareEstimate: 7,
    status: "accepted",
    paymentStatus,
  });

afterEach(() => {
  jest.restoreAllMocks();
});

describe("ride details stay hidden until the passenger pays", () => {
  it.each([
    ["pending", false],
    ["failed", false],
    ["refunding", false],
    ["refunded", false],
    ["escrow_held", true],
    ["released", true],
  ])("%s -> %s", (paymentStatus, allowed) => {
    expect(canAccessRideDetails(makeBooking(paymentStatus))).toBe(allowed);
  });

  it("removes driver, vehicle, run and boarding point from an unpaid booking", () => {
    const booking = makeBooking("pending");
    const seen = maskSensitiveBooking(booking, "passenger", String(booking.passenger));
    expect(seen.driver).toBeUndefined();
    expect(seen.vehicle).toBeUndefined();
    expect(seen.run).toBeUndefined();
    expect(seen.pickupPoint.latitude).toBeUndefined();
  });

  it("shows the driver once paid", () => {
    const booking = makeBooking("escrow_held");
    const seen = maskSensitiveBooking(booking, "passenger", String(booking.passenger));
    expect(String(seen.driver)).toBe(String(booking.driver));
  });

  it.each([
    ["pending", false],
    ["escrow_held", true],
  ])("live tracking for a %s booking -> %s", async (paymentStatus, sent) => {
    const booking = makeBooking(paymentStatus);
    jest.spyOn(Booking, "find").mockResolvedValue([booking] as never);
    jest.spyOn(booking, "save").mockResolvedValue(booking as never);

    const writes: string[] = [];
    subscribe(bookingChannel(String(booking._id)), {
      setHeader() {},
      flushHeaders() {},
      on() {},
      write: (chunk: string) => writes.push(chunk) > 0,
    } as any);

    // The van is right at the pickup, so the "start walking" alert is due too.
    await broadcastRunLocation({
      _id: booking.run,
      currentLocation: { coordinates: [-0.2, 5.56] },
    });

    const stream = writes.join("");
    expect(stream.includes("event: van_location")).toBe(sent);
    expect(stream.includes("event: head_to_pickup")).toBe(sent);
  });
});
