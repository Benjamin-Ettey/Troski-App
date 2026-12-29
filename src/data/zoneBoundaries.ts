/*
 * THE ZONE MAP — where each pricing zone starts and ends.
 *
 * In plain words: imagine drawing shapes on a map of Ghana with a crayon. Each
 * shape is one pricing zone. If a passenger's pin lands inside a shape, their
 * trip uses that zone's prices (the prices live in zonesConfig.ts). A pin outside
 * every shape is REGIONAL_RURAL.
 *
 * DRAFT — these shapes decide what people pay. They were drawn to agree with the
 * zone labels in ghanaTownCoordinatesData.ts, whose coordinates are only accurate
 * to about 1-2 km, so someone who knows each area should check the edges.
 *
 * Editing: points are [latitude, longitude], listed in order around the edge.
 * ORDER MATTERS: the first shape containing the pin wins, so inner zones come
 * before the larger zones around them.
 */

import zonesConfig from "./zonesConfig";

export type ZoneId = Exclude<keyof typeof zonesConfig, "routes">;
export type ZoneBoundary = {
  zoneId: ZoneId;
  polygon: ReadonlyArray<readonly [lat: number, lng: number]>;
};

const zoneBoundaries: ReadonlyArray<ZoneBoundary> = [
  // ACCRA
  {
    // Makola, Circle, Adabraka, Osu, Nima, Abossey Okai
    zoneId: "ACCRA_CBD",
    polygon: [
      [5.5, -0.2415], [5.591, -0.2415], [5.591, -0.175],
      [5.575, -0.175], [5.575, -0.158], [5.5, -0.158],
    ],
  },
  {
    // Wraps around the CBD: Achimota, Lapaz, Airport, Cantonments, Labadi
    zoneId: "CENTRAL_ACC",
    polygon: [[5.49, -0.2585], [5.625, -0.2585], [5.625, -0.133], [5.49, -0.133]],
  },
  {
    // Teshie, Nungua, Sakumono
    zoneId: "EAST_ACC",
    polygon: [[5.53, -0.133], [5.625, -0.133], [5.625, -0.035], [5.59, -0.035]],
  },
  {
    // Dansoman, Odorkor, Mallam, Weija, Kokrobite, Nyanyano
    zoneId: "WEST_ACC",
    polygon: [[5.45, -0.43], [5.625, -0.43], [5.625, -0.2585], [5.49, -0.2585]],
  },
  {
    // Madina, Legon, Adenta, Dome, Amasaman, plus Ashaiman and Tema
    zoneId: "NORTH_ACC",
    polygon: [
      [5.625, -0.37], [5.8, -0.37], [5.8, 0.04],
      [5.6, 0.04], [5.6, -0.035], [5.625, -0.035],
    ],
  },

  // KUMASI
  {
    // Kejetia, Adum, Bantama, Suame, Asokwa
    zoneId: "KUMASI_CBD",
    polygon: [
      [6.655, -1.658], [6.705, -1.658], [6.711, -1.642],
      [6.7265, -1.642], [6.7265, -1.5925], [6.655, -1.5925],
    ],
  },
  {
    // KNUST side: Oforikrom, Ayigya, Kentinkrono, Ejisu
    zoneId: "KUMASI_EAST",
    polygon: [[6.6415, -1.5925], [6.725, -1.5925], [6.725, -1.37], [6.6415, -1.37]],
  },
  {
    // Tanoso, Abuakwa, Nkawie
    zoneId: "KUMASI_WEST",
    polygon: [[6.6415, -1.9], [6.725, -1.9], [6.725, -1.658], [6.6415, -1.658]],
  },
  {
    // Tafo, Pankrono, Mamponteng, Offinso, Juaben
    zoneId: "KUMASI_NORTH",
    polygon: [
      [6.725, -1.88], [6.96, -1.88], [6.96, -1.39], [6.725, -1.39],
      [6.725, -1.642], [6.705, -1.642], [6.705, -1.658], [6.725, -1.658],
    ],
  },
  {
    // Atonsu, Trede, Bekwai, Kuntanase
    zoneId: "KUMASI_SOUTH",
    polygon: [
      [6.42, -1.83], [6.6415, -1.83], [6.6415, -1.658], [6.655, -1.658],
      [6.655, -1.5925], [6.6415, -1.5925], [6.6415, -1.42], [6.42, -1.42],
    ],
  },

  // TAKORADI
  {
    zoneId: "TAKORADI_CORE",
    polygon: [
      [4.86, -1.797], [4.922, -1.797], [4.922, -1.787], [4.9325, -1.787],
      [4.9325, -1.76], [4.915, -1.7255], [4.86, -1.7255],
    ],
  },
  {
    // Sekondi, Kojokrom, Shama, Agona Nkwanta, Mpohor
    zoneId: "TAKORADI_OUTSKIRTS",
    polygon: [
      [4.78, -1.985], [4.92, -1.985], [5.06, -1.905], [5.09, -1.905],
      [5.09, -1.59], [4.95, -1.59], [4.78, -1.9],
    ],
  },

  // CAPE COAST
  {
    zoneId: "CAPE_COAST_CORE",
    polygon: [[5.07, -1.2925], [5.142, -1.2925], [5.142, -1.19], [5.07, -1.19]],
  },
  {
    // Elmina, Komenda, Abura Dunkwa, Saltpond
    zoneId: "CAPE_COAST_OUTSKIRTS",
    polygon: [
      [5.03, -1.5], [5.16, -1.5], [5.26, -1.33], [5.345, -1.19],
      [5.345, -1.02], [5.15, -1.02], [5.06, -1.28],
    ],
  },

  // SINGLE-ZONE CITIES
  {
    zoneId: "TAMALE_CORE",
    polygon: [[9.365, -0.875], [9.45, -0.875], [9.45, -0.79], [9.365, -0.79]],
  },
  {
    zoneId: "SUNYANI_CORE",
    polygon: [[7.32, -2.38], [7.395, -2.38], [7.395, -2.29], [7.32, -2.29]],
  },
  {
    zoneId: "HO_CORE",
    polygon: [[6.54, 0.425], [6.645, 0.425], [6.645, 0.495], [6.54, 0.495]],
  },
  {
    zoneId: "WA_CORE",
    polygon: [[10.005, -2.515], [10.11, -2.515], [10.11, -2.47], [10.005, -2.47]],
  },
  {
    zoneId: "BOLGA_CORE",
    polygon: [[10.72, -0.91], [10.83, -0.91], [10.83, -0.805], [10.72, -0.805]],
  },
  {
    zoneId: "TECHIMAN_CORE",
    polygon: [[7.56, -1.96], [7.645, -1.96], [7.645, -1.905], [7.56, -1.905]],
  },
];

export default zoneBoundaries;
