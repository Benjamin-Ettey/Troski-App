/*
 * THE LIVE TRACKER — the moving dot on the passenger's map.
 *
 * In plain words: every few seconds the driver's phone sends where the trotro
 * is. This file passes that location to the waiting passenger so they watch it
 * approach, nudges them to "start walking to the stop" when it's close, and
 * marks the trip finished automatically once the trotro reaches the destination.
 *
 * ETA: on every tick we show an instant rough "minutes away" (straight-line
 * guess). When the van gets close we also ask Google for a real, traffic-aware
 * time — but in the background (never making the passenger's update wait) and at
 * most once every 30s per trip, so it stays accurate without costing much.
 */

import Booking from "../models/Booking";
import { publish, bookingChannel } from "../services/realtime/sse";
import { haversineKm } from "../matching/locationLookup";
import { mapsService } from "../matching/maps.service";
import { canAccessRideDetails } from "./access";
import { completeBooking } from "./lifecycle.service";
import type { BookingStatus } from "../types/booking.types";

const ALERT_THRESHOLD_MIN = 3;
const URBAN_SPEED_KMH = 25;
const DESTINATION_RADIUS_KM = 0.15;
const TRACK_STATUSES: BookingStatus[] = ["accepted", "arrived", "in_progress"];

// Accurate-ETA controls: only pay for Google when the van is getting close, and
// refresh at most this often per trip.
const ETA_REFRESH_MS = 30_000; // 30s cadence
const ETA_REFRESH_WITHIN_MIN = 10; // only refresh once the rough ETA is <= 10 min

// Per-trip cache of the last Google ETA, and which trips have a refresh running.
// In-memory on the instance that receives the driver's GPS — no DB writes on the
// hot path.
const etaCache = new Map<string, { etaMinutes: number; at: number }>();
const etaInFlight = new Set<string>();

export { bookingChannel };

/**
 * Fire-and-forget: ask Google for the traffic-aware ETA and cache it. Never
 * awaited on the GPS tick, so the live update is never blocked. On any failure
 * (e.g. no maps key) we simply keep using the straight-line estimate.
 */
const refreshGoogleEta = (
  bookingId: string,
  van: { lat: number; lng: number },
  pickup: { lat: number; lng: number },
): void => {
  etaInFlight.add(bookingId);
  mapsService
    .getRoadDistance(van, pickup)
    .then((r) => etaCache.set(bookingId, { etaMinutes: r.durationMin, at: Date.now() }))
    .catch(() => {})
    .finally(() => etaInFlight.delete(bookingId));
};

/** Send one passenger the van's position, and the one-time "start walking" alert. */
const sendLiveUpdate = async (
  booking: any,
  vanLat: number,
  vanLng: number,
): Promise<void> => {
  const bid = String(booking._id);
  const pLat = booking.pickupPoint?.latitude;
  const pLng = booking.pickupPoint?.longitude;

  let etaMinutes: number | null = null;
  let etaSource: "google" | "estimate" | null = null;
  if (pLat != null && pLng != null) {
    // Instant rough ETA — always available, never blocks.
    const km = haversineKm(vanLat, vanLng, pLat, pLng);
    const roughEta = Math.max(0, Math.round((km / URBAN_SPEED_KMH) * 60));

    // Prefer a recent Google ETA if we have one.
    const cached = etaCache.get(bid);
    const fresh = cached != null && Date.now() - cached.at < ETA_REFRESH_MS;
    etaMinutes = fresh ? cached!.etaMinutes : roughEta;
    etaSource = fresh ? "google" : "estimate";

    // When the van is getting close and our cache is stale, refresh in the
    // background (fire-and-forget — the next ticks pick up the fresh value).
    if (roughEta <= ETA_REFRESH_WITHIN_MIN && !fresh && !etaInFlight.has(bid)) {
      refreshGoogleEta(bid, { lat: vanLat, lng: vanLng }, { lat: pLat, lng: pLng });
    }
  }

  const channel = bookingChannel(bid);
  publish(channel, "van_location", {
    van: { latitude: vanLat, longitude: vanLng },
    etaMinutes,
    etaSource,
    pickupPoint: booking.pickupPoint,
    status: booking.status,
  });

  if (
    etaMinutes != null &&
    etaMinutes <= ALERT_THRESHOLD_MIN &&
    !booking.pickupAlertSent
  ) {
    publish(channel, "head_to_pickup", {
      pickupPoint: booking.pickupPoint,
      etaMinutes,
    });
    booking.pickupAlertSent = true;
    await booking.save();
  }
};

export const broadcastRunLocation = async (run: any): Promise<void> => {
  const bookings = await Booking.find({
    run: run._id,
    status: { $in: TRACK_STATUSES },
  });
  if (!bookings.length) return;

  const vanLng = run.currentLocation.coordinates[0];
  const vanLat = run.currentLocation.coordinates[1];

  for (const booking of bookings) {
    const bid = String(booking._id);

    // Only passengers who have paid may see where the van is. Trips still finish
    // at the destination either way.
    if (canAccessRideDetails(booking)) {
      await sendLiveUpdate(booking, vanLat, vanLng);
    }

    if (booking.status === "in_progress") {
      const dLat = booking.destination?.latitude;
      const dLng = booking.destination?.longitude;
      if (dLat != null && dLng != null) {
        const toDest = haversineKm(vanLat, vanLng, dLat, dLng);
        if (toDest <= DESTINATION_RADIUS_KM) {
          await completeBooking(bid);
          // Trip's over — drop its cached ETA.
          etaCache.delete(bid);
          etaInFlight.delete(bid);
        }
      }
    }
  }
};
