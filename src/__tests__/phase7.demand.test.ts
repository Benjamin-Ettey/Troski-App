import { gridDisk, cellToLatLng } from "h3-js";
import {
  formClusters,
  toCell,
  type DemandItem,
  type GetPath,
} from "../matching/demand.core";
import type { Point } from "../matching/polyline";

const START: Point = { lat: 5.6, lng: -0.2 };
const NORTH_NEAR: Point = { lat: 5.65, lng: -0.2 };
const NORTH_FAR: Point = { lat: 5.7, lng: -0.2 };
const EAST: Point = { lat: 5.6, lng: -0.1 };

const item = (id: string, dest: Point, pickup = START, seats = 1): DemandItem => ({
  id,
  pickup,
  dest,
  seats,
  h3: toCell(pickup.lat, pickup.lng),
});
const people = (n: number, prefix: string, dest: Point) =>
  Array.from({ length: n }, (_, i) => item(`${prefix}${i}`, dest));

// A dead-straight road between the two points.
const straightRoad: GetPath = async (from, to) => [from, to];

describe("Booking Phase 7 — grouping waiting passengers", () => {
  it("groups 5 people going to the same place", async () => {
    const clusters = await formClusters(people(5, "a", NORTH_FAR), straightRoad);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toMatchObject({ passengerCount: 5, totalSeats: 5 });
  });

  it("groups people who get off earlier along the same road", async () => {
    const clusters = await formClusters(
      [...people(4, "early", NORTH_NEAR), ...people(1, "far", NORTH_FAR)],
      straightRoad,
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0].passengerCount).toBe(5);
    // The route runs to the furthest stop.
    expect(clusters[0].furthestId).toBe("far0");
  });

  it("does not form a group below 5", async () => {
    expect(await formClusters(people(4, "a", NORTH_FAR), straightRoad)).toEqual([]);
  });

  it("does not mix people going in different directions", async () => {
    const waiting = [...people(3, "n", NORTH_FAR), ...people(3, "e", EAST)];
    expect(await formClusters(waiting, straightRoad)).toEqual([]);
  });

  it("isn't blocked by one person going further on another road", async () => {
    const farEast: Point = { lat: 5.6, lng: 0.2 };
    const clusters = await formClusters(
      [...people(5, "n", NORTH_FAR), ...people(1, "x", farEast)],
      straightRoad,
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0].requestIds).not.toContain("x0");
  });

  it("groups people waiting in neighbouring hexagons", async () => {
    const base = toCell(START.lat, START.lng);
    const neighbour = gridDisk(base, 1).find((c) => c !== base)!;
    const [lat, lng] = cellToLatLng(neighbour);
    const clusters = await formClusters(
      [
        ...people(3, "a", NORTH_FAR),
        item("b0", NORTH_FAR, { lat, lng }),
        item("b1", NORTH_FAR, { lat, lng }),
      ],
      straightRoad,
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0].passengerCount).toBe(5);
  });

  it("without a road, only groups people going to about the same place", async () => {
    const noRoad: GetPath = async () => null;
    expect(await formClusters(people(5, "a", NORTH_FAR), noRoad)).toHaveLength(1);
    const mixed = [...people(4, "early", NORTH_NEAR), ...people(1, "far", NORTH_FAR)];
    expect(await formClusters(mixed, noRoad)).toEqual([]);
  });

  it("doesn't pay for a road when too few people could share it", async () => {
    let calls = 0;
    const countingRoad: GetPath = async (from, to) => {
      calls++;
      return [from, to];
    };
    const south: Point = { lat: 5.5, lng: -0.2 };
    await formClusters([...people(4, "n", NORTH_FAR), item("x", south)], countingRoad);
    expect(calls).toBe(0);
  });
});
