import { jest } from "@jest/globals";
import towns from "../data/ghanaTownCoordinatesData";
import zoneBoundaries from "../data/zoneBoundaries";
import zonesConfig from "../data/zonesConfig";
import { createFareQuoteService } from "../matching/fareQuote.service";
import { haversineKm } from "../matching/locationLookup";
import { createMapsService } from "../matching/maps.service";
import { resolveZone } from "../matching/zoneResolver";

const MAKOLA = { lat: 5.5475, lng: -0.2075 };
const MADINA = { lat: 5.668, lng: -0.165 };

const road = (distanceKm: number) => ({
  distanceKm,
  durationMin: 30,
  distanceText: "",
  durationText: "",
});

describe("zone resolver", () => {
  it.each([
    ["Makola", 5.5475, -0.2075, "ACCRA_CBD"],
    ["Kotoka Airport", 5.605, -0.171, "CENTRAL_ACC"],
    ["Tema Community 1", 5.6667, -0.0167, "NORTH_ACC"],
    ["Kejetia", 6.6975, -1.6235, "KUMASI_CBD"],
    ["KNUST", 6.675, -1.572, "KUMASI_EAST"],
    ["Goaso", 6.8016, -2.5222, "REGIONAL_RURAL"],
    ["out at sea", 4.0, -1.0, "REGIONAL_RURAL"],
  ])("%s", (_name, lat, lng, zone) => {
    expect(resolveZone(lat, lng)).toBe(zone);
  });

  it("agrees with the zone label of every town in a priced zone", () => {
    const wrong = towns.filter(
      (t) =>
        t.zoneID !== "REGIONAL_RURAL" &&
        t.zoneID in zonesConfig &&
        resolveZone(t.latitude, t.longitude) !== t.zoneID,
    );
    expect(wrong).toEqual([]);
  });

  it("has a boundary for every priced zone", () => {
    const drawn = zoneBoundaries.map((z) => z.zoneId).sort();
    const priced = Object.keys(zonesConfig)
      .filter((k) => k !== "routes" && k !== "REGIONAL_RURAL")
      .sort();
    expect(drawn).toEqual(priced);
  });
});

describe("fare quote", () => {
  const trip = { pickup: MAKOLA, dropoff: MADINA, seats: 1 };
  const straightLineKm = haversineKm(
    MAKOLA.lat, MAKOLA.lng, MADINA.lat, MADINA.lng,
  );

  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("prices on real zones and road distance", async () => {
    const maps = { getRoadDistance: jest.fn(async () => road(18)) };
    const q = await createFareQuoteService({ maps }).quoteFare(trip);
    expect(q).toMatchObject({
      pickupZone: "ACCRA_CBD",
      dropoffZone: "NORTH_ACC",
      distanceSource: "road",
    });
    // 3.5 flat route + 18 x 0.95 + 1 (over 12 km) + 0.3 fee = 21.9 -> 22
    expect(q.fare.finalFare).toBe(22);
  });

  it("asks Google once for an estimate then a booking", async () => {
    const maps = { getRoadDistance: jest.fn(async () => road(18)) };
    const { quoteFare } = createFareQuoteService({ maps });
    const estimate = await quoteFare(trip);
    const booking = await quoteFare(trip);
    expect(booking).toEqual(estimate);
    expect(maps.getRoadDistance).toHaveBeenCalledTimes(1);
  });

  it("asks again after 15 minutes", async () => {
    jest.useFakeTimers();
    const maps = { getRoadDistance: jest.fn(async () => road(18)) };
    const { quoteFare } = createFareQuoteService({ maps });
    await quoteFare(trip);
    jest.advanceTimersByTime(15 * 60 * 1000);
    await quoteFare(trip);
    expect(maps.getRoadDistance).toHaveBeenCalledTimes(2);
  });

  it("uses straight-line when Google fails, and keeps that price for the booking", async () => {
    const maps = {
      getRoadDistance: jest
        .fn(async () => road(18))
        .mockRejectedValueOnce(new Error("down")),
    };
    const { quoteFare } = createFareQuoteService({ maps });
    const estimate = await quoteFare(trip);
    expect(estimate.distanceSource).toBe("straight-line");
    expect(estimate.fare.distanceInKm).toBeCloseTo(straightLineKm, 1);
    expect(await quoteFare(trip)).toEqual(estimate);
  });

  it("uses straight-line when Google hangs", async () => {
    const maps = { getRoadDistance: () => new Promise<never>(() => {}) };
    const q = await createFareQuoteService({ maps, timeoutMs: 20 }).quoteFare(trip);
    expect(q.distanceSource).toBe("straight-line");
  });

  it("uses Google's cheaper non-traffic request for fares only", async () => {
    const sent: string[] = [];
    const maps = createMapsService({
      apiKey: "test-key",
      fetchFn: async (_url, init) => {
        sent.push(JSON.parse(init!.body!).routingPreference);
        return {
          ok: true,
          status: 200,
          json: async () => ({ routes: [{ distanceMeters: 18000, duration: "1800s" }] }),
        };
      },
    });
    await createFareQuoteService({ maps }).quoteFare(trip);
    await maps.getRoadDistance(MAKOLA, MADINA);
    expect(sent).toEqual(["TRAFFIC_UNAWARE", "TRAFFIC_AWARE"]);
  });
});
