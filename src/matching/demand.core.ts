/*
 * THE GROUPING MATHS for the demand board.
 *
 * In plain words: this decides which waiting passengers could share one trotro.
 * It lays a grid of little hexagons over the map to find people waiting near each
 * other. Then it takes the person going furthest, looks at the road to their stop,
 * and groups everyone whose own stop is along that road. No database here.
 */

import { latLngToCell, cellToLatLng, gridDisk } from "h3-js";
import { haversineKm } from "./locationLookup";
import type { Point } from "./polyline";
import { CORRIDOR_KM, fitsPath } from "./routeFit";

export const DEMAND_H3_RES = 8;
export const MIN_CLUSTER = 5;

/** Map a coordinate to its H3 cell at the demand resolution. */
export const toCell = (lat: number, lng: number): string =>
  latLngToCell(lat, lng, DEMAND_H3_RES);

export type DemandItem = {
  id: string;
  h3: string;
  pickup: Point;
  dest: Point;
  seats: number;
};

export type Cluster = {
  /** The request going furthest: its destination is where the route ends. */
  furthestId: string;
  requestIds: string[];
  centroid: Point;
  passengerCount: number;
  totalSeats: number;
};

/** The road between two points, or null when it isn't available. */
export type GetPath = (from: Point, to: Point) => Promise<Point[] | null>;

const kmBetween = (a: Point, b: Point): number =>
  haversineKm(a.lat, a.lng, b.lat, b.lng);

const centroidOf = (items: DemandItem[]): Point => ({
  lat: items.reduce((sum, i) => sum + i.pickup.lat, 0) / items.length,
  lng: items.reduce((sum, i) => sum + i.pickup.lng, 0) / items.length,
});

// Cheap straight-line guess at "could this stop be on the way?", used to avoid
// paying for a route when there clearly aren't enough people. Deliberately loose.
const couldBeOnTheWay = (from: Point, stop: Point, end: Point): boolean =>
  kmBetween(from, stop) + kmBetween(stop, end) <=
  1.6 * kmBetween(from, end) + 2 * CORRIDOR_KM;

export const formClusters = async (
  items: DemandItem[],
  getPath: GetPath,
  minCluster = MIN_CLUSTER,
): Promise<Cluster[]> => {
  const byCell = new Map<string, DemandItem[]>();
  for (const it of items) byCell.set(it.h3, [...(byCell.get(it.h3) ?? []), it]);

  const grouped = new Set<string>();
  const clusters: Cluster[] = [];

  // Deterministic order so clustering is reproducible.
  for (const cell of [...byCell.keys()].sort()) {
    const [lat, lng] = cellToLatLng(cell);
    const start: Point = { lat, lng };
    // People in this cell and the ones touching it, furthest-going first.
    let waiting = gridDisk(cell, 1)
      .flatMap((c) => byCell.get(c) ?? [])
      .filter((it) => !grouped.has(it.id))
      .sort(
        (a, b) =>
          kmBetween(start, b.dest) - kmBetween(start, a.dest) ||
          a.id.localeCompare(b.id),
      );

    while (waiting.length >= minCluster) {
      const furthest = waiting[0];
      const likely = waiting.filter((it) =>
        couldBeOnTheWay(start, it.dest, furthest.dest),
      );

      let members: DemandItem[] = [];
      if (likely.length >= minCluster) {
        const path = await getPath(start, furthest.dest);
        // No road available: only group people going to about the same place.
        members = likely.filter((it) =>
          path
            ? fitsPath(path, it)
            : kmBetween(it.dest, furthest.dest) <= CORRIDOR_KM,
        );
      }

      if (members.length >= minCluster) {
        members.forEach((m) => grouped.add(m.id));
        clusters.push({
          furthestId: furthest.id,
          requestIds: members.map((m) => m.id),
          centroid: centroidOf(members),
          passengerCount: members.length,
          totalSeats: members.reduce((sum, m) => sum + m.seats, 0),
        });
        waiting = waiting.filter((it) => !grouped.has(it.id));
      } else {
        // Nobody shares this person's road; try the next furthest.
        waiting = waiting.slice(1);
      }
    }
  }

  return clusters;
};
