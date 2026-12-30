# 🧭 Matching System

Everything that decides **which trotro a passenger gets, where they board it, and whether it's catchable** lives in this folder (plus the maps/geo helpers it needs). This README is the map — read it first.

## The two flows it serves

1. **Primary — match to a running van.** A passenger says where they are + where they're going. We find a trotro already heading that way whose **route actually passes** the destination, work out a **boarding point on that route**, check the passenger can **walk there before the van passes** (a trotro doesn't wait), reserve a seat, and create the booking.
2. **Secondary — create a route from demand.** When no van serves a destination, the request is recorded as **unmet demand**. When **5+** people want the same route from the same area (H3 clustering), nearby drivers are offered a new-route to run.

## Files in this folder

| File | What it does |
|---|---|
| **`match.service.ts`** | The matcher. `matchRideService` runs the whole primary flow; `pickBestRun` takes the nearest trotro going the passenger's way; `offerToNextDriver` moves a declined booking to the next one. `assessTiming` checks the passenger can be ready in time. |
| **`routeFit.ts`** | `servesRider` — is this trotro going my way? Pickup and stop must be near the route, in the right order, and not already passed. Without a saved route, only the final stop's surroundings count. |
| **`maps.service.ts`** | Google Maps access — **Routes API** (`computeRoute`/`getRoadDistance`/`getDirections`, traffic-aware driving ETA + walking ETA) and **Geocoding API** (`geocodeAddress`/`reverseGeocode`). DI factory `createMapsService({apiKey, fetchFn})`; default `mapsService` singleton. Throws `MapsError` without a key so callers fall back. |
| **`fare.service.ts`** | `calculateRouteFare` — zone-based fare (base + per-km + surcharges + platform fee + commission split into driver/platform). Pure. |
| **`fareQuote.service.ts`** | `quoteFare` — the one place a trip is priced, used by both the estimate and the booking. Resolves zones, gets the Google road distance (straight-line if Google fails or takes over 3s), and remembers the distance for 15 min so both show the same price. |
| **`zoneResolver.ts`** | `resolveZone(lat, lng)` — which pricing zone a point is in, using the shapes in `src/data/zoneBoundaries.ts`. Offline. Outside every shape = `REGIONAL_RURAL`. |
| **`locationLookup.ts`** | `haversineKm` — straight-line distance between two points. |
| **`polyline.ts`** | Route geometry: `decodePolyline`/`encodePolyline` (Google's encoded-polyline format), `nearestPointOnPath` (true segment projection — the pickup point on the route). |
| **`demand.service.ts`** | The secondary flow: `recordDemand`, `runClustering` (forms clusters), `listDemandForDriverService`, `acceptDemandService` (redirects a driver's run to serve a cluster). |
| **`demand.core.ts`** | `formClusters` — groups 5+ people waiting near each other (H3 cells) whose stops all lie along the road to whoever is going furthest. |

## End-to-end flow (primary match)

```
matchRideService(passenger pickup + destination)
  1. findNearbyRuns(pickup)                  # ../services/driver/run.service (SUPPLY)
  2. pickBestRun: nearest first, take the first that
       assessTiming()   -> can be caught      # match.service
       servesRider()    -> is going their way  # routeFit
  3. quoteFare(pickup, destination, seats)   # fareQuote.service
  4. create Booking (status "requested") + send the driver the offer
  5. driver declines, or 30s pass -> offerToNextDriver()  # same booking, next trotro
  6. nothing fits    -> recordDemand + runClustering   # demand.service (SECONDARY)
```

Seats are taken when a driver accepts, not when the trip is offered.

## Related pieces that live **outside** this folder (and why)

The matcher touches these, but they belong to other domains — so they stay put. Pointers so you don't hunt:

- **Supply side — `src/services/driver/run.service.ts`** — drivers going live (start/location/seats/end) **and `findNearbyRuns`** (the geo query the matcher calls). It's the driver-run lifecycle, hence the driver module. *(Kept here by decision.)*
- **Live tracking + geofence — `src/services/booking/tracking.service.ts`** — streams the van to the passenger and auto-ends the trip at the destination. Trip lifecycle, not matching.
- **Trip completion/expiry — `src/services/booking/lifecycle.service.ts`** — seat return, escrow release/refund on trip end.
- **Demand scheduler — `src/jobs/demand.scheduler.ts`** — the cron that periodically runs `runClustering` (schedulers live in `jobs/`).
- **Realtime infra — `src/services/realtime/`** — `sse.ts` (passenger/demand event streams) and `redis.ts` (optional backplane + **Redis GEO** fast path for `findNearbyRuns`).
- **Data — `src/data/`** — `zonesConfig.ts` (zone prices), `zoneBoundaries.ts` (zone shapes — **draft, needs a local check**) and `ghanaTownCoordinatesData.ts` (town → zone/coords, used by `locationLookup`).
- **Models — `src/models/`** — `DriverRun`, `Booking`, `DemandRequest`, `DemandCluster`.
- **Entry points** — `POST /api/v1/bookings/match` (controller `controllers/booking.controller.ts`); driver demand at `GET/POST /api/v1/driver/demand*` (controller `controllers/driver.controller.ts`).

## Tuning knobs (env)

| Var | Default | Meaning |
|---|---|---|
| `MATCH_READY_BUFFER_MIN` | 2 | Safety buffer added to the passenger's walk time |
| `MATCH_MAX_WAIT_MIN` | 15 | Longest acceptable wait at the stop |
| `MATCH_PAYMENT_LEAD_MIN` | 3 | Prefer trotros at least this many minutes away, so the passenger can pay first |
| `MATCH_DEST_CORRIDOR_KM` | 1.5 | How far off the route a pickup or stop may be |
| `GOOGLE_MAPS_API_KEY` | — | Routes + Geocoding; without it, straight-line fallbacks |
| `REDIS_URL` | — | Enables the SSE backplane + Redis GEO |

## Tests

Offline (no DB/network): `fare.zones`, `match.timing`, `match.routeFit`, `phase4.polyline`, `phase7.demand.test`, `phase2.maps`.
DB-integration (needs Mongo): `booking.offers.db`, `phase4.match.db`, `phase7.demand.db`.
