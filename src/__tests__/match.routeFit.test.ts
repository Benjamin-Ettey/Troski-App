import { encodePolyline, type Point } from "../matching/polyline";
import { servesRider } from "../matching/routeFit";

// Circle -> Madina, with Legon on the way.
const CIRCLE: Point = { lat: 5.567, lng: -0.208 };
const LEGON: Point = { lat: 5.65, lng: -0.187 };
const MADINA: Point = { lat: 5.668, lng: -0.165 };
const KASOA: Point = { lat: 5.534, lng: -0.42 };
const AIRPORT: Point = { lat: 5.605, lng: -0.19 };

const routePolyline = encodePolyline([CIRCLE, AIRPORT, LEGON, MADINA]);
const trotro = (van: Point, polyline: string | null = routePolyline) => ({
  van,
  end: MADINA,
  routePolyline: polyline,
});

describe("is this trotro going my way?", () => {
  it.each<[string, Point, Point, Point, boolean]>([
    ["same final stop", CIRCLE, CIRCLE, MADINA, true],
    ["getting off early", CIRCLE, CIRCLE, LEGON, true],
    ["getting on partway", CIRCLE, AIRPORT, LEGON, true],
    ["somewhere else entirely", CIRCLE, CIRCLE, KASOA, false],
    ["opposite direction", CIRCLE, LEGON, AIRPORT, false],
    ["trotro already passed", LEGON, AIRPORT, MADINA, false],
    ["waiting far off the route", CIRCLE, { lat: 5.605, lng: -0.16 }, MADINA, false],
    ["trotro still beside them", { lat: 5.6055, lng: -0.1899 }, AIRPORT, MADINA, true],
  ])("%s", (_name, van, pickup, dest, fits) => {
    expect(servesRider(trotro(van), { pickup, dest })).toBe(fits);
  });

  it("checks only the stop for someone already on board", () => {
    expect(servesRider(trotro(AIRPORT), { dest: LEGON })).toBe(true);
    expect(servesRider(trotro(MADINA), { dest: LEGON })).toBe(false);
  });

  it("without a saved route, only fits people going near the final stop", () => {
    const noRoute = trotro(CIRCLE, null);
    expect(servesRider(noRoute, { pickup: CIRCLE, dest: MADINA })).toBe(true);
    expect(servesRider(noRoute, { pickup: CIRCLE, dest: AIRPORT })).toBe(false);
    expect(
      servesRider(trotro(LEGON, null), { pickup: CIRCLE, dest: MADINA }),
    ).toBe(false);
  });
});
