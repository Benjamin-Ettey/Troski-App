# 🧭 Matching System

Everything that decides **which trotro a passenger gets, where they board it, and whether it's catchable** lives in this folder (plus the maps/geo helpers it needs). This README is the map — read it first.

## The two flows it serves

1. **Primary — match to a running van.** A passenger says where they are + where they're going. We find a trotro already heading that way whose **route actually passes** the destination, work out a **boarding point on that route**, check the passenger can **walk there before the van passes** (a trotro doesn't wait), reserve a seat, and create the booking.
2. **Secondary — create a route from demand.** When no van serves a destination, the request is recorded as **unmet demand**. When **5+** people want the same route from the same area (H3 clustering), nearby drivers are offered a new-route to run.

## Files in this folder

| File | What it does |
|---|---|
| **`match.service.ts`** | The matcher. `matchRideService` orchestrates the whole primary flow. Also exports the pure, unit-tested rules: `assessCorridor` (does the route pass the destination, is it ahead, has the van not already passed the pickup) and `assessTiming` (`readyIn = walk + buffer`; feasible iff the passenger reaches the stop before the van **and** the wait isn't too long). |
| **`maps.service.ts`** | Google Maps access — **Routes API** (`computeRoute`/`getRoadDistance`/`getDirections`, traffic-aware driving ETA + walking ETA) and **Geocoding API** (`geocodeAddress`/`reverseGeocode`). DI factory `createMapsService({apiKey, fetchFn})`; default `mapsService` singleton. Throws `MapsError` without a key so callers fall back. |
| **`fare.service.ts`** | `calculateRouteFare` — zone-based fare (base + per-km + surcharges + platform fee + commission split into driver/platform). Pure. |
| **`locationLookup.ts`** | Place resolution: `resolvePlace` (coords **or** town name → exact point + pricing zone), `nearestTown`, `resolveTown`, `haversineKm`. Backs the "pricing zone for any GPS point" bridge and keyless fallbacks. |
| **`polyline.ts`** | Route geometry: `decodePolyline`/`encodePolyline` (Google's encoded-polyline format), `nearestPointOnPath` (true segment projection — the pickup point on the route). |
| **`demand.service.ts`** | The secondary flow: `recordDemand`, `runClustering` (forms clusters), `listDemandForDriverService`, `acceptDemandService` (redirects a driver's run to serve a cluster). |
| **`demand.core.ts`** | Pure H3 clustering: `formClusters` buckets unmet demand by destination + hex cell (merging adjacent cells), emits a cluster at `MIN_CLUSTER` (5). |

## End-to-end flow (primary match)

```
matchRideService(passenger pickup + destination)
  1. resolvePlace(destination)                         # locationLookup — coords/town → zone
  2. findNearbyRuns(pickup)                             # ../services/driver/run.service (SUPPLY)
  3. for each candidate van:
       servesCorridor()  -> assessCorridor(polyline)    # match.service + polyline — route passes dest, ahead, not passed
       pickup point = nearestPointOnPath(route)          # polyline
       vanEta  = maps road distance (traffic-aware)      # maps.service
       walkEta = maps walking distance                   # maps.service
       assessTiming(walkEta, vanEta)                      # match.service — catchable?
  4. keep feasible vans, rank by soonest-catchable
  5. reserve a seat atomically ($inc on the run)         # DriverRun model
  6. calculateRouteFare(pickupZone→destZone, distance)  # fare.service
  7. create Booking (status "accepted" + pickupPoint + walk/wait/ETA)
  8. if nothing workable -> recordDemand + runClustering # demand.service (SECONDARY)
```

## Related pieces that live **outside** this folder (and why)

The matcher touches these, but they belong to other domains — so they stay put. Pointers so you don't hunt:

- **Supply side — `src/services/driver/run.service.ts`** — drivers going live (start/location/seats/end) **and `findNearbyRuns`** (the geo query the matcher calls). It's the driver-run lifecycle, hence the driver module. *(Kept here by decision.)*
- **Live tracking + geofence — `src/services/booking/tracking.service.ts`** — streams the van to the passenger and auto-ends the trip at the destination. Trip lifecycle, not matching.
- **Trip completion/expiry — `src/services/booking/lifecycle.service.ts`** — seat return, escrow release/refund on trip end.
- **Demand scheduler — `src/jobs/demand.scheduler.ts`** — the cron that periodically runs `runClustering` (schedulers live in `jobs/`).
- **Realtime infra — `src/services/realtime/`** — `sse.ts` (passenger/demand event streams) and `redis.ts` (optional backplane + **Redis GEO** fast path for `findNearbyRuns`).
- **Data — `src/data/`** — `zonesConfig.ts` (fare zones) and `ghanaTownCoordinatesData.ts` (town → zone/coords, used by `locationLookup`).
- **Models — `src/models/`** — `DriverRun`, `Booking`, `DemandRequest`, `DemandCluster`.
- **Entry points** — `POST /api/v1/bookings/match` (controller `controllers/booking.controller.ts`); driver demand at `GET/POST /api/v1/driver/demand*` (controller `controllers/driver.controller.ts`).

## Tuning knobs (env)

| Var | Default | Meaning |
|---|---|---|
| `MATCH_READY_BUFFER_MIN` | 2 | Safety buffer added to the passenger's walk time |
| `MATCH_MAX_WAIT_MIN` | 10 | Longest acceptable wait at the stop |
| `MATCH_DEST_CORRIDOR_KM` | 1.5 | How far off the route the destination may be |
| `GOOGLE_MAPS_API_KEY` | — | Routes + Geocoding; without it, straight-line fallbacks |
| `REDIS_URL` | — | Enables the SSE backplane + Redis GEO |

## Tests

Offline (no DB/network): `match.timing`, `match.corridor`, `phase4.polyline`, `flexible-location`, `phase7.demand.test`, `phase2.maps`.
DB-integration (needs Mongo): `phase4.match.db`, `phase7.demand.db`.
