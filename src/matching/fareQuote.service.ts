/*
 * THE PRICE TAG — the one place that prices a trip.
 *
 * In plain words: give it where you're starting, where you're going and how many
 * seats, and it says the price. It finds the zones, asks Google how long the road
 * is, and hands both to the price calculator. Both the "how much will it cost?"
 * screen and the real booking ask this file, so they agree on the price.
 *
 * If Google is down, slow or not set up, it uses the straight-line distance. It
 * remembers each distance for 15 minutes, so booking right after an estimate
 * keeps the same price and doesn't pay Google twice.
 */

import zonesConfig from "../data/zonesConfig";
import { calculateRouteFare } from "./fare.service";
import { haversineKm } from "./locationLookup";
import { mapsService, type LatLng, type MapsService } from "./maps.service";
import { resolveZone } from "./zoneResolver";

export type DistanceSource = "road" | "straight-line";
type Distance = { km: number; source: DistanceSource };

const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_MAX_ENTRIES = 5000;
const GOOGLE_TIMEOUT_MS = 3000;

// 4 decimals is ~11 m, so a tiny GPS wobble still counts as the same spot.
const cacheKey = (from: LatLng, to: LatLng): string =>
  [from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(4)).join(",");

const withTimeout = async <T>(work: Promise<T>, ms: number): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`No answer in ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

export const createFareQuoteService = (deps: {
  maps: Pick<MapsService, "getRoadDistance">;
  timeoutMs?: number;
}) => {
  const timeoutMs = deps.timeoutMs ?? GOOGLE_TIMEOUT_MS;
  // Holds promises, so two requests at the same moment share one Google call.
  const cache = new Map<string, { at: number; distance: Promise<Distance> }>();

  const measure = async (from: LatLng, to: LatLng): Promise<Distance> => {
    try {
      const road = await withTimeout(
        deps.maps.getRoadDistance(from, to, { traffic: false }),
        timeoutMs,
      );
      if (road.distanceKm > 0) return { km: road.distanceKm, source: "road" };
    } catch (error) {
      console.warn(
        `[FARE] Using straight-line distance: ${(error as Error).message}`,
      );
    }
    return {
      km: haversineKm(from.lat, from.lng, to.lat, to.lng),
      source: "straight-line",
    };
  };

  const getDistance = (from: LatLng, to: LatLng): Promise<Distance> => {
    const key = cacheKey(from, to);
    const now = Date.now();
    const cached = cache.get(key);
    if (cached && now - cached.at < CACHE_TTL_MS) return cached.distance;

    // Entries sit oldest-first, so clear out from the front.
    cache.delete(key);
    for (const [oldKey, entry] of cache) {
      if (now - entry.at < CACHE_TTL_MS && cache.size < CACHE_MAX_ENTRIES) break;
      cache.delete(oldKey);
    }

    // The straight-line fallback is remembered too: otherwise Google recovering
    // between the estimate and the booking would change the price shown.
    const distance = measure(from, to);
    cache.set(key, { at: now, distance });
    return distance;
  };

  const quoteFare = async (trip: {
    pickup: LatLng;
    dropoff: LatLng;
    seats: number;
  }) => {
    const pickupZone = resolveZone(trip.pickup.lat, trip.pickup.lng);
    const dropoffZone = resolveZone(trip.dropoff.lat, trip.dropoff.lng);
    const { km, source } = await getDistance(trip.pickup, trip.dropoff);
    const fare = calculateRouteFare({
      pickupZone,
      dropoffZone,
      distanceInKm: km,
      zonesConfig,
      seats: trip.seats,
    });
    return { fare, pickupZone, dropoffZone, distanceSource: source };
  };

  return { quoteFare };
};

export const { quoteFare } = createFareQuoteService({ maps: mapsService });
