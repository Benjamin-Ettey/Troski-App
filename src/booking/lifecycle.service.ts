/*
 * THE END-OF-TRIP CLERK — tidying up when a ride finishes.
 *
 * In plain words: when a trip ends (or is called off), this file does the
 * closing paperwork — pay the driver and free up the seat — and lets the
 * passenger's app know. If a driver drops out before the trip starts, it looks for
 * another driver, and a passenger who has already paid doesn't pay again.
 */

import { Types } from "mongoose";
import Booking from "../models/Booking";
import DriverRun from "../models/DriverRun";
import { paymentService } from "../services/payment/payment.service";
import { offerToNextDriver } from "../matching/match.service";
import { publish, bookingChannel } from "../services/realtime/sse";

export const returnSeatToRun = async (
  runId: Types.ObjectId | string,
  seats: number,
): Promise<void> => {
  if (!runId || !seats) return;
  await DriverRun.updateOne(
    { _id: runId },
    [
      {
        $set: {
          availableSeats: {
            $min: ["$totalSeats", { $add: ["$availableSeats", seats] }],
          },
        },
      },
    ],
    // Mongoose 9 rejects updates written as a list without this.
    { updatePipeline: true },
  );
};

export const completeBooking = async (bookingId: string): Promise<boolean> => {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, status: { $in: ["accepted", "arrived", "in_progress"] } },
    [
      {
        $set: {
          status: "completed",
          completedAt: "$$NOW",
          fareFinal: "$fareEstimate",
        },
      },
    ],
    { new: true, updatePipeline: true },
  );
  if (!booking) return false;

  if (booking.run) {
    await returnSeatToRun(booking.run, booking.seatsRequested as number);
  }
  await paymentService.releaseEscrowForBooking(String(booking._id));

  publish(bookingChannel(String(booking._id)), "trip_completed", {
    bookingId: booking._id,
    fare: booking.fareFinal,
  });
  return true;
};

/**
 * The driver can't do this trip any more, so offer it to others. Any payment stays
 * with the booking. Returns false if the booking was no longer theirs.
 */
export const findAnotherDriver = async (
  bookingId: string,
  driverId: unknown,
): Promise<boolean> => {
  const before = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      driver: driverId as Types.ObjectId,
      status: { $in: ["requested", "accepted", "arrived"] },
    },
    {
      $set: {
        status: "requested",
        driver: null,
        run: null,
        vehicle: null,
        requestedAt: new Date(),
        pickupAlertSent: false,
      },
      $unset: { acceptedAt: 1, arrivedAt: 1 },
      $addToSet: { declinedBy: driverId as Types.ObjectId },
    },
    { returnDocument: "before" },
  );
  if (!before) return false;

  // A seat is only taken once a driver has accepted.
  if (before.status !== "requested") {
    if (before.run)
      await returnSeatToRun(before.run, before.seatsRequested as number);
    publish(bookingChannel(bookingId), "driver_dropped_out", { bookingId });
  }
  await offerToNextDriver(bookingId);
  return true;
};

export const resolveRunBookings = async (
  runId: Types.ObjectId | string,
  opts: { completeInProgress?: boolean } = {},
): Promise<void> => {
  if (opts.completeInProgress) {
    const riding = await Booking.find({
      run: runId,
      status: "in_progress",
    }).select("_id");
    for (const b of riding) await completeBooking(String(b._id));
  }
  // Everyone still waiting for this trotro gets another one.
  const waiting = await Booking.find({
    run: runId,
    status: { $in: ["requested", "accepted", "arrived"] },
  }).select("driver");
  for (const b of waiting) await findAnotherDriver(String(b._id), b.driver);
};
