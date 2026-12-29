/*
 * THE "GOING MY WAY?" CHECK.
 *
 * In plain words: a trotro's route is like a string laid on the map. People get
 * on and off at different points, so a passenger doesn't need the same final stop
 * as the trotro. They fit if where they get on and where they get off are both
 * close to the string, they get off AFTER they get on, and the trotro hasn't
 * already driven past them.
 */

import { haversineKm } from "./locationLookup";
import { decodePolyline, nearestPointOnPath, type Point } from "./polyline";

/** How far from the route a pickup or stop may be. */
export const CORRIDOR_KM = Number(process.env.MATCH_DEST_CORRIDOR_KM || 1.5);

// A trotro still loading beside the passenger hasn't "passed" them, even if GPS
// puts it a few metres ahead.
const BESIDE_KM = 0.3;

const kmBetween = (a: Point, b: Point): number =>
  haversineKm(a.lat, a.lng, b.lat, b.lng);

/** `pickup` is left out for someone already on board. */
export type Rider = { pickup?: Point; dest: Point };

export const fitsPath = (path: Point[], rider: Rider, van?: Point): boolean => {
  const stop = nearestPointOnPath(path, rider.dest.lat, rider.dest.lng);
  if (!stop || stop.distanceKm > CORRIDOR_KM) return false;

  const vanAt = van && nearestPointOnPath(path, van.lat, van.lng);
  if (!rider.pickup) return !vanAt || stop.progress > vanAt.progress;

  const board = nearestPointOnPath(path, rider.pickup.lat, rider.pickup.lng);
  if (!board || board.distanceKm > CORRIDOR_KM) return false;
  if (stop.progress <= board.progress) return false;

  return (
    !van ||
    !vanAt ||
    vanAt.progress <= board.progress ||
    kmBetween(van, rider.pickup) <= BESIDE_KM
  );
};

/**
 * Does this trotro serve this rider? Without a saved route we can't know what it
 * passes, so only riders going close to its final stop fit.
 */
export const servesRider = (
  trotro: { van: Point; end: Point; routePolyline?: string | null },
  rider: Rider,
): boolean => {
  const { van, end, routePolyline } = trotro;
  if (routePolyline) return fitsPath(decodePolyline(routePolyline), rider, van);

  if (kmBetween(rider.dest, end) > CORRIDOR_KM) return false;
  return (
    !rider.pickup ||
    kmBetween(rider.pickup, end) <= kmBetween(van, end) ||
    kmBetween(van, rider.pickup) <= BESIDE_KM
  );
};
