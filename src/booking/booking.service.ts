/*
 * THE BOOKING DESK — the everyday handling of a ride booking.
 *
 * In plain words: this file does the ordinary jobs around a booking — give a
 * fare estimate, let a driver accept or decline, move a trip along its stages
 * (arrived → started → finished), cancel a ride, and list a person's rides.
 * Think of it as the front desk for everything that happens to a booking.
 */

import { StatusCodes } from "http-status-codes";
import mongoose, { Types } from "mongoose";
import Booking from "../models/Booking";
import DriverProfile from "../models/DriverProfile";
import DriverRun from "../models/DriverRun";
import { ServiceResponse } from "../../src/types/response.types";
import { quoteFare } from "../matching/fareQuote.service";
import { paymentService } from "../services/payment/payment.service";
import { offerToNextDriver, OFFER_TIMEOUT_MS } from "../matching/match.service";
import { canAccessRideDetails, isPaid, PAID_STATUSES } from "./access";
import { completeBooking, returnSeatToRun } from "./lifecycle.service";
import {
  publish,
  bookingChannel,
  driverChannel,
} from "../services/realtime/sse";
import type { BookingStatus, CancelledBy } from "../types/booking.types";

const REQUEST_EXPIRY_MINUTES = 15;
const PAYMENT_WINDOW_MINUTES = 5;

const DRIVER_TRANSITIONS: Record<string, BookingStatus[]> = {
  accepted: ["arrived"],
  arrived: ["in_progress"],
  in_progress: ["completed"],
};

const STATUS_TIMESTAMP: Record<string, string> = {
  arrived: "arrivedAt",
  in_progress: "startedAt",
  completed: "completedAt",
};

export const maskSensitiveBooking = (
  booking: any,
  role: string,
  userId: string,
) => {
  const isPassenger =
    String(booking.passenger?._id || booking.passenger) === String(userId);
  if (!isPassenger || role !== "passenger") return booking;
  if (canAccessRideDetails(booking)) return booking;

  const masked = booking.toObject ? booking.toObject() : { ...booking };
  delete masked.driver;
  delete masked.vehicle;
  delete masked.run;
  if (masked.pickupPoint) {
    delete masked.pickupPoint.latitude;
    delete masked.pickupPoint.longitude;
  }
  return masked;
};

const requestExpiryCutoff = (): Date =>
  new Date(Date.now() - REQUEST_EXPIRY_MINUTES * 60 * 1000);

export const expireStaleRequests = async (): Promise<void> => {
  const cutoff = requestExpiryCutoff();
  const expired = await Booking.find({
    status: "requested",
    createdAt: { $lt: cutoff },
  }).select("_id");

  for (const b of expired) {
    const updated = await Booking.findOneAndUpdate(
      { _id: b._id, status: "requested" },
      { $set: { status: "expired" } },
    );
    if (updated) {
      publish(bookingChannel(String(b._id)), "booking_expired", {});
    }
  }
};

/** Move offers a driver hasn't answered in time on to the next driver. */
export const expireUnansweredOffers = async (): Promise<void> => {
  const unanswered = {
    status: "requested" as const,
    offeredAt: { $lt: new Date(Date.now() - OFFER_TIMEOUT_MS) },
  };
  const overdue = await Booking.find(unanswered).select("driver");

  for (const { _id, driver } of overdue) {
    // No driver means an earlier hand-over was cut short, so just carry it on.
    if (driver) {
      // Re-checks in the same step, in case they accepted just now.
      const released = await Booking.findOneAndUpdate(
        { _id, driver, ...unanswered },
        {
          $set: { driver: null, run: null, vehicle: null },
          $addToSet: { declinedBy: driver },
        },
      );
      if (!released) continue;
      publish(driverChannel(driver), "offer_expired", { bookingId: _id });
    }
    await offerToNextDriver(String(_id));
  }
};

/** Cancel accepted bookings that weren't paid for in time, and free their seats. */
export const expireUnpaidBookings = async (): Promise<void> => {
  const unpaid = {
    status: "accepted" as const,
    acceptedAt: {
      $lt: new Date(Date.now() - PAYMENT_WINDOW_MINUTES * 60 * 1000),
    },
    paymentStatus: { $nin: PAID_STATUSES },
  };
  const overdue = await Booking.find(unpaid).select("_id");

  for (const { _id } of overdue) {
    // Re-checks "unpaid" in the same step, in case the payment just landed.
    const cancelled = await Booking.findOneAndUpdate(
      { _id, ...unpaid },
      {
        $set: {
          status: "cancelled",
          cancellation: {
            by: "system",
            reason: "payment_timeout",
            at: new Date(),
          },
        },
      },
    );
    if (!cancelled) continue;

    if (cancelled.run) {
      await returnSeatToRun(cancelled.run, cancelled.seatsRequested as number);
    }
    const event = { bookingId: _id, reason: "payment_timeout" };
    publish(bookingChannel(String(_id)), "booking_cancelled", event);
    publish(driverChannel(cancelled.driver), "booking_cancelled", event);
  }
};

export const estimateFareService = async (
  pickupLatitude: number,
  pickupLongitude: number,
  dropoffLatitude: number,
  dropoffLongitude: number,
  seats: number,
): Promise<ServiceResponse> => {
  if (
    pickupLatitude == null ||
    pickupLongitude == null ||
    dropoffLatitude == null ||
    dropoffLongitude == null
  ) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Pickup and destination coordinates are required.",
    };
  }

  if (
    pickupLatitude === dropoffLatitude &&
    pickupLongitude === dropoffLongitude
  ) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Pickup and destination cannot be the same.",
    };
  }

  const { fare, pickupZone, dropoffZone, distanceSource } = await quoteFare({
    pickup: { lat: pickupLatitude, lng: pickupLongitude },
    dropoff: { lat: dropoffLatitude, lng: dropoffLongitude },
    seats,
  });

  return {
    status: StatusCodes.OK,
    message: "Fare estimated successfully",
    data: {
      pickup: {
        latitude: pickupLatitude,
        longitude: pickupLongitude,
        zoneId: pickupZone,
      },
      dropoff: {
        latitude: dropoffLatitude,
        longitude: dropoffLongitude,
        zoneId: dropoffZone,
      },
      seats,
      distanceKm: fare.distanceInKm,
      distanceSource,
      fare,
    },
  };
};

export const acceptBookingService = async (
  driverUserId: Types.ObjectId,
  bookingId: string,
): Promise<ServiceResponse> => {
  const profile = await DriverProfile.findOne({ user: driverUserId });
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };

  profile.lastSeenAt = new Date();
  await profile.save();

  const session = await mongoose.startSession();
  session.startTransaction();

  let booking, reservedRun;
  try {
    booking = await Booking.findOneAndUpdate(
      { _id: bookingId, status: "requested", driver: profile._id },
      { $set: { status: "accepted", acceptedAt: new Date() } },
      { session, new: true },
    );

    if (!booking) {
      throw new Error("Offer expired, not found, or already processed");
    }

    reservedRun = await DriverRun.findOneAndUpdate(
      {
        _id: booking.run,
        status: "active",
        availableSeats: { $gte: booking.seatsRequested },
      },
      { $inc: { availableSeats: -(booking.seatsRequested as number) } },
      { session, new: true },
    );

    if (!reservedRun) {
      await session.abortTransaction();
      session.endSession();

      await Booking.updateOne(
        { _id: bookingId, status: "requested" },
        { $set: { status: "no_drivers", driver: null, run: null } },
      );

      return {
        status: StatusCodes.CONFLICT,
        message: "Vehicle no longer has enough seats for this request.",
      };
    }

    await session.commitTransaction();
  } catch (error: any) {
    await session.abortTransaction();
    return { status: StatusCodes.CONFLICT, message: error.message };
  } finally {
    session.endSession();
  }

  await booking.populate("passenger", "name phoneNumber profileImage");
  publish(bookingChannel(bookingId), "booking_accepted", {
    bookingId: booking._id,
    paymentRequired: booking.paymentMethod === "momo",
  });

  return {
    status: StatusCodes.OK,
    message: "Ride accepted. Head to the pickup point.",
    data: { booking, seatsRemaining: reservedRun.availableSeats },
  };
};

export const declineBookingService = async (
  driverUserId: Types.ObjectId,
  bookingId: string,
): Promise<ServiceResponse> => {
  const profile = await DriverProfile.findOne({ user: driverUserId });
  if (!profile)
    return { status: StatusCodes.NOT_FOUND, message: "Driver not found" };

  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, status: "requested", driver: profile._id },
    {
      $set: { driver: null, run: null, vehicle: null },
      $addToSet: { declinedBy: profile._id },
    },
  );

  if (!booking)
    return {
      status: StatusCodes.CONFLICT,
      message: "Offer expired, changed, or not assigned to you.",
    };

  await offerToNextDriver(bookingId);
  return { status: StatusCodes.OK, message: "Booking declined" };
};

export const updateBookingStatusService = async (
  driverUserId: Types.ObjectId,
  bookingId: string,
  nextStatus: BookingStatus,
): Promise<ServiceResponse> => {
  const profile = await DriverProfile.findOne({ user: driverUserId });
  if (!profile)
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };

  profile.lastSeenAt = new Date();
  await profile.save();

  const booking = await Booking.findById(bookingId);
  if (!booking)
    return { status: StatusCodes.NOT_FOUND, message: "Booking not found" };

  if (String(booking.driver) !== String(profile._id)) {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "You are not assigned to this booking",
    };
  }

  const allowed = DRIVER_TRANSITIONS[booking.status] || [];
  if (!allowed.includes(nextStatus)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: `Cannot change status from '${booking.status}' to '${nextStatus}'`,
    };
  }

  // No arriving or starting until the passenger has paid.
  if (nextStatus !== "completed" && !isPaid(booking)) {
    return {
      status: StatusCodes.PAYMENT_REQUIRED,
      message: "The passenger hasn't paid for this ride yet.",
    };
  }

  if (nextStatus === "completed") {
    await completeBooking(bookingId);
    const completed = await Booking.findById(bookingId);
    return {
      status: StatusCodes.OK,
      message: "Booking marked as completed",
      data: { booking: completed },
    };
  }

  booking.status = nextStatus;
  const timestampField = STATUS_TIMESTAMP[nextStatus];
  if (timestampField) (booking as any)[timestampField] = new Date();
  await booking.save();

  publish(
    bookingChannel(bookingId),
    nextStatus === "arrived" ? "driver_arrived" : "trip_started",
    { status: nextStatus },
  );

  return {
    status: StatusCodes.OK,
    message: `Booking marked as ${nextStatus}`,
    data: { booking },
  };
};

export const cancelBookingService = async (
  userId: Types.ObjectId,
  role: CancelledBy,
  bookingId: string,
  reason?: string,
): Promise<ServiceResponse> => {
  const booking = await Booking.findById(bookingId);
  if (!booking)
    return { status: StatusCodes.NOT_FOUND, message: "Booking not found" };

  let isParticipant = false;
  if (role === "passenger") {
    isParticipant = String(booking.passenger) === String(userId);
  } else if (role === "driver") {
    const profile = await DriverProfile.findOne({ user: userId });
    isParticipant = !!profile && String(booking.driver) === String(profile._id);
  }

  if (!isParticipant)
    return {
      status: StatusCodes.FORBIDDEN,
      message: "You are not allowed to cancel this booking",
    };

  const cancellable: BookingStatus[] = ["requested", "accepted", "arrived"];
  if (!cancellable.includes(booking.status as BookingStatus)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: `A booking that is '${booking.status}' cannot be cancelled`,
    };
  }

  const seatsWereReserved =
    booking.status === "accepted" || booking.status === "arrived";
  const penaltyApplies = booking.status === "arrived" && role === "passenger";

  booking.status = "cancelled";
  booking.cancellation = { by: role, reason, at: new Date() };
  await booking.save();

  if (seatsWereReserved && booking.run) {
    await returnSeatToRun(booking.run, booking.seatsRequested as number);
  }

  try {
    if (penaltyApplies) {
      await paymentService.applyCancellationPenalty(String(booking._id));
    } else {
      await paymentService.refundForBooking(String(booking._id));
    }
  } catch (error) {
    console.error(
      `[PAYMENT FAILURE] Failed to process refund/penalty for cancellation of booking ${booking._id}. Requires reconciliation.`,
      error,
    );
  }

  const refreshed = await Booking.findById(booking._id);

  const event = { bookingId: booking._id, cancelledBy: role };
  publish(bookingChannel(bookingId), "booking_cancelled", event);
  if (refreshed?.driver)
    publish(driverChannel(refreshed.driver), "booking_cancelled", event);

  return {
    status: StatusCodes.OK,
    message: penaltyApplies
      ? "Booking cancelled. Cancellation fee applied."
      : "Booking cancelled",
    data: {
      booking: maskSensitiveBooking(refreshed ?? booking, role, String(userId)),
    },
  };
};

export const getMyBookingsService = async (
  userId: Types.ObjectId,
  role: "passenger" | "driver",
  query: { status?: string; page?: number; limit?: number },
): Promise<ServiceResponse> => {
  const filter: Record<string, unknown> = {};

  if (role === "driver") {
    const profile = await DriverProfile.findOne({ user: userId });
    if (!profile)
      return {
        status: StatusCodes.NOT_FOUND,
        message: "Driver profile not found",
      };
    filter.driver = profile._id;
  } else {
    filter.passenger = userId;
  }
  if (query.status) filter.status = query.status;

  const page = Math.max(1, query.page || 1);
  const limit = Math.min(50, Math.max(1, query.limit || 10));
  const skip = (page - 1) * limit;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate("passenger", "name phoneNumber profileImage")
      .populate({
        path: "driver",
        select: "user isOnline",
        populate: { path: "user", select: "name phoneNumber profileImage" },
      })
      .populate("vehicle")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);

  const maskedBookings = bookings.map((b) =>
    maskSensitiveBooking(b, role, String(userId)),
  );

  return {
    status: StatusCodes.OK,
    message: "Bookings retrieved",
    data: {
      bookings: maskedBookings,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getBookingByIdService = async (
  userId: Types.ObjectId,
  role: string,
  bookingId: string,
): Promise<ServiceResponse> => {
  const booking = await Booking.findById(bookingId)
    .populate("passenger", "name phoneNumber profileImage")
    .populate({
      path: "driver",
      select: "user isOnline",
      populate: { path: "user", select: "name phoneNumber profileImage" },
    })
    .populate("vehicle");

  if (!booking)
    return { status: StatusCodes.NOT_FOUND, message: "Booking not found" };

  const isPassenger =
    String(booking.passenger?._id ?? booking.passenger) === String(userId);
  let isDriver = false;
  if (role === "driver") {
    const profile = await DriverProfile.findOne({ user: userId });
    isDriver =
      !!profile &&
      String((booking.driver as any)?._id ?? booking.driver) ===
        String(profile._id);
  }

  if (!isPassenger && !isDriver && role !== "admin") {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "You are not allowed to view this booking",
    };
  }

  return {
    status: StatusCodes.OK,
    message: "Booking retrieved",
    data: { booking: maskSensitiveBooking(booking, role, String(userId)) },
  };
};

export const getBookingRideDetailsService = async (
  userId: Types.ObjectId,
  bookingId: string,
): Promise<ServiceResponse> => {
  const booking = await Booking.findById(bookingId)
    .populate({
      path: "driver",
      select: "user vehicle",
      populate: { path: "user", select: "name phoneNumber profileImage" },
    })
    .populate("vehicle");

  if (!booking)
    return { status: StatusCodes.NOT_FOUND, message: "Booking not found" };

  if (String(booking.passenger) !== String(userId)) {
    return { status: StatusCodes.FORBIDDEN, message: "Unauthorized" };
  }

  if (!canAccessRideDetails(booking)) {
    return {
      status: StatusCodes.PAYMENT_REQUIRED,
      message: "Complete payment to unlock ride details.",
    };
  }

  return {
    status: StatusCodes.OK,
    message: "Ride details unlocked",
    data: { booking },
  };
};
