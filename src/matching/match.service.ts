/*
 * THE MATCHER — the brain that pairs a passenger with a trotro.
 *
 * In plain words: when someone wants a ride, this file looks at the trotros
 * driving nearby and offers the trip to the nearest one that is actually going
 * their way (that check is in routeFit). If that driver says no, or doesn't
 * answer in 30 seconds, it offers the same trip to the next one. If no trotro fits, it remembers the request so a new
 * route can be offered later (that part lives in demand.service).
 */

import { StatusCodes } from "http-status-codes";
import { Types } from "mongoose";
import Booking from "../models/Booking";
import { ServiceResponse } from "../../src/types/response.types";
import type { BookingStatus } from "../types/booking.types";
import { findNearbyRuns } from "../services/driver/run.service";
import { haversineKm } from "./locationLookup";
import { quoteFare } from "./fareQuote.service";
import { recordDemand, runClustering } from "./demand.service";
import { servesRider } from "./routeFit";
import { isPaid } from "../booking/access";
import { paymentService } from "../services/payment/payment.service";
import {
  publish,
  bookingChannel,
  driverChannel,
} from "../services/realtime/sse";

const SEARCH_RADIUS_KM = 5;
// Many nearby trotros will be going elsewhere, so look past the closest few.
const MAX_CANDIDATES = 100;
export const OFFER_TIMEOUT_MS = 30 * 1000;
// The passenger pays after the driver accepts, so prefer a trotro that won't have
// driven past by then.
const PAYMENT_LEAD_MIN = Number(process.env.MATCH_PAYMENT_LEAD_MIN || 3);
const URBAN_SPEED_KMH = 25;
const READY_BUFFER_MIN = Number(process.env.MATCH_READY_BUFFER_MIN || 2);
const MAX_WAIT_MIN = Number(process.env.MATCH_MAX_WAIT_MIN || 15);
const ACTIVE_STATUSES: BookingStatus[] = [
  "requested",
  "accepted",
  "arrived",
  "in_progress",
];

type Coord = { lat: number; lng: number };

const vanPosition = (run: any): Coord => ({
  lng: run.currentLocation.coordinates[0],
  lat: run.currentLocation.coordinates[1],
});

const etaToPickup = (distanceKm: number): number =>
  Math.max(1, Math.round((distanceKm / URBAN_SPEED_KMH) * 60));

export const assessTiming = (
  walkEta: number,
  vanEta: number,
  bufferMin: number = READY_BUFFER_MIN,
  maxWaitMin: number = MAX_WAIT_MIN,
): { readyIn: number; waitMin: number; feasible: boolean } => {
  const effectiveBuffer = walkEta === 0 ? 0 : bufferMin;
  const readyIn = walkEta + effectiveBuffer;
  const waitMin = Math.max(0, vanEta - readyIn);
  const feasible = readyIn <= vanEta && waitMin <= maxWaitMin;
  return { readyIn, waitMin, feasible };
};

export type Trip = { pickup: Coord; dest: Coord };

/**
 * The nearest trotro that is going this passenger's way, or null. If they still
 * have to pay, one far enough away to leave time for that comes first; a closer
 * one is used only when there is no other.
 */
export const pickBestRun = (
  candidates: any[],
  { pickup, dest }: Trip,
  { needsTimeToPay }: { needsTimeToPay: boolean },
) => {
  const nearestFirst = candidates
    .map((run) => {
      const van = vanPosition(run);
      return {
        run,
        van,
        distanceToPickupKm: haversineKm(van.lat, van.lng, pickup.lat, pickup.lng),
      };
    })
    .filter((c) => c.distanceToPickupKm <= SEARCH_RADIUS_KM)
    .sort((a, b) => a.distanceToPickupKm - b.distanceToPickupKm);

  let tooClose = null;
  for (const { run, van, distanceToPickupKm } of nearestFirst) {
    // The trotro picks passengers up where they are, so there's no walk.
    const walkEta = 0;
    const vanEta = etaToPickup(distanceToPickupKm);
    const { readyIn, waitMin, feasible } = assessTiming(walkEta, vanEta);
    if (!feasible) continue;

    const end = { lat: run.destination.latitude, lng: run.destination.longitude };
    const goingTheirWay = servesRider(
      { van, end, routePolyline: run.routePolyline },
      { pickup, dest },
    );
    if (!goingTheirWay) continue;

    const match = { run, pickup, vanEta, walkEta, readyIn, waitMin };
    if (!needsTimeToPay || vanEta >= PAYMENT_LEAD_MIN) return match;
    tooClose ??= match;
  }
  return tooClose;
};

/** What a driver's app receives for an offer. */
export const offerDetails = (booking: any) => ({
  bookingId: booking._id,
  pickupPoint: booking.pickupPoint,
  readyInMinutes: booking.walkMinutes,
  waitMinutes: booking.waitMinutes,
  // So the app can show a countdown.
  expiresAt: booking.offeredAt
    ? new Date(booking.offeredAt.getTime() + OFFER_TIMEOUT_MS)
    : null,
});

const sendOffer = (booking: any): void =>
  publish(
    driverChannel(booking.driver),
    "new_booking_offer",
    offerDetails(booking),
  );

/**
 * After a driver declines or doesn't answer: offer the same booking to the next
 * trotro that fits, skipping everyone who already had their turn. If nobody is
 * left, the booking ends as "no_drivers" and any payment is refunded. Returns whether another driver was found.
 */
export const offerToNextDriver = async (bookingId: string): Promise<boolean> => {
  // Only while it's unassigned, so we never take it from a driver who has it.
  const unassigned = {
    _id: bookingId,
    status: "requested" as const,
    driver: null,
  };
  const booking = await Booking.findOne(unassigned).select("+declinedBy");
  if (!booking?.pickup || !booking.destination) return false;

  const hadTheirTurn = new Set((booking.declinedBy ?? []).map(String));
  const candidates = await findNearbyRuns({
    lat: booking.pickup.latitude,
    lng: booking.pickup.longitude,
    minSeats: booking.seatsRequested,
    radiusKm: SEARCH_RADIUS_KM,
    limit: MAX_CANDIDATES,
  });
  const next = pickBestRun(
    candidates.filter((run) => !hadTheirTurn.has(String(run.driver))),
    {
      pickup: { lat: booking.pickup.latitude, lng: booking.pickup.longitude },
      dest: {
        lat: booking.destination.latitude,
        lng: booking.destination.longitude,
      },
    },
    { needsTimeToPay: !isPaid(booking) },
  );

  if (!next) {
    const ended = await Booking.findOneAndUpdate(unassigned, {
      $set: { status: "no_drivers" },
    });
    if (ended) {
      publish(bookingChannel(bookingId), "booking_declined", {});
      await paymentService.refundForBooking(bookingId);
    }
    return false;
  }

  const offered = await Booking.findOneAndUpdate(
    unassigned,
    {
      $set: {
        driver: next.run.driver,
        run: next.run._id,
        vehicle: next.run.vehicle ?? null,
        etaMinutes: next.vanEta,
        walkMinutes: next.walkEta,
        waitMinutes: next.waitMin,
        offeredAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  if (!offered) return false; // cancelled or expired while we were looking

  sendOffer(offered);
  // No driver details: the passenger hasn't paid yet.
  publish(bookingChannel(bookingId), "trying_next_driver", {});
  return true;
};

export const matchRideService = async (
  passengerId: Types.ObjectId,
  payload: {
    pickupLat: number;
    pickupLng: number;
    destLat: number;
    destLng: number;
    seats: number;
  },
): Promise<ServiceResponse> => {
  if (
    payload.pickupLat == null ||
    payload.pickupLng == null ||
    payload.destLat == null ||
    payload.destLng == null
  ) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Pickup and destination coordinates are required.",
    };
  }

  if (
    payload.pickupLat === payload.destLat &&
    payload.pickupLng === payload.destLng
  ) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Pickup and destination cannot be the same.",
    };
  }

  const existing = await Booking.findOne({
    passenger: passengerId,
    status: { $in: ACTIVE_STATUSES },
  });
  if (existing)
    return {
      status: StatusCodes.CONFLICT,
      message: "You already have an active ride.",
    };

  const candidates = await findNearbyRuns({
    lat: payload.pickupLat,
    lng: payload.pickupLng,
    minSeats: payload.seats,
    radiusKm: SEARCH_RADIUS_KM,
    limit: MAX_CANDIDATES,
  });

  const registerUnmetDemand = async (
    message: string,
  ): Promise<ServiceResponse> => {
    const demand = await recordDemand(
      passengerId,
      {
        lat: payload.pickupLat,
        lng: payload.pickupLng,
      },
      {
        latitude: payload.destLat,
        longitude: payload.destLng,
      },
      payload.seats,
    );
    // In the background: grouping may ask Google for routes, and this passenger
    // shouldn't wait for that.
    void runClustering().catch((err) =>
      console.error("[demand] clustering failed", err),
    );
    return {
      status: StatusCodes.NOT_FOUND,
      message,
      data: { demandId: demand._id },
    };
  };

  if (!candidates.length)
    return registerUnmetDemand("No trotro available near you right now.");

  const chosen = pickBestRun(
    candidates,
    {
      pickup: { lat: payload.pickupLat, lng: payload.pickupLng },
      dest: { lat: payload.destLat, lng: payload.destLng },
    },
    { needsTimeToPay: true },
  );
  if (!chosen)
    return registerUnmetDemand("No nearby trotro is going your way right now.");

  const { fare, pickupZone, dropoffZone, distanceSource } = await quoteFare({
    pickup: { lat: payload.pickupLat, lng: payload.pickupLng },
    dropoff: { lat: payload.destLat, lng: payload.destLng },
    seats: payload.seats,
  });

  const total = fare.finalFare;

  const booking = await Booking.create({
    passenger: passengerId,
    run: chosen.run._id,
    driver: chosen.run.driver,
    vehicle: chosen.run.vehicle ?? null,
    pickup: {
      latitude: chosen.pickup.lat,
      longitude: chosen.pickup.lng,
      zoneId: pickupZone,
    },
    destination: {
      latitude: payload.destLat,
      longitude: payload.destLng,
      zoneId: dropoffZone,
    },
    pickupPoint: {
      latitude: chosen.pickup.lat,
      longitude: chosen.pickup.lng,
    },
    distanceKm: fare.distanceInKm,
    seatsRequested: payload.seats,
    fareEstimate: total,
    etaMinutes: chosen.vanEta,
    walkMinutes: chosen.walkEta,
    waitMinutes: chosen.waitMin,
    paymentMethod: "momo",
    status: "requested",
    offeredAt: new Date(),
  });

  sendOffer(booking);

  // Every booking is momo (prepaid via escrow), so driver details stay hidden
  // until payment clears.
  const isLocked = true;
  const responseBooking = booking.toObject();
  let responsePickupPoint: Partial<Coord> | null = { ...chosen.pickup };

  if (isLocked) {
    delete responseBooking.driver;
    delete responseBooking.vehicle;
    delete responseBooking.run;
    if (responseBooking.pickupPoint) {
      delete responseBooking.pickupPoint.latitude;
      delete responseBooking.pickupPoint.longitude;
    }
    responsePickupPoint = null;
  }

  return {
    status: StatusCodes.CREATED,
    message: isLocked
      ? "Request sent. You can pay once a driver accepts."
      : `Request sent to driver. Estimated arrival in ~${chosen.vanEta} min.`,
    data: {
      booking: responseBooking,
      pickupPoint: responsePickupPoint,
      etaMinutes: chosen.vanEta,
      walkMinutes: chosen.walkEta,
      readyInMinutes: chosen.readyIn,
      waitMinutes: chosen.waitMin,
      fare: { total, ...fare, distanceSource },
    },
  };
};
