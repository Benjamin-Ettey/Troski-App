/*
 * THE ZONE FINDER.
 *
 * In plain words: give it a spot on the map and it tells you which pricing zone
 * that spot is in, by checking which shape from the zone map (zoneBoundaries.ts)
 * the spot falls inside. No internet needed, so it's instant and free.
 */

import zoneBoundaries, { type ZoneId } from "../data/zoneBoundaries";

// Count how many edges a line drawn from the point crosses: odd = inside.
const isInside = (
  lat: number,
  lng: number,
  polygon: ReadonlyArray<readonly [number, number]>,
): boolean => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [latA, lngA] = polygon[i];
    const [latB, lngB] = polygon[j];
    if (
      latA > lat !== latB > lat &&
      lng < ((lngB - lngA) * (lat - latA)) / (latB - latA) + lngA
    ) {
      inside = !inside;
    }
  }
  return inside;
};

export const resolveZone = (lat: number, lng: number): ZoneId =>
  zoneBoundaries.find((z) => isInside(lat, lng, z.polygon))?.zoneId ??
  "REGIONAL_RURAL";
