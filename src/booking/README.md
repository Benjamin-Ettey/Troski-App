# 🚐 Booking System

The ride lifecycle — from a passenger's request to the trip ending and money settling. The **business logic** lives in this folder; the thin HTTP layer and the shared model/types stay in their conventional layer folders (same pattern as `src/matching/`). This README is the full map.

> Closely related: **`src/matching/`** decides *which* van a passenger gets and *where* they board. Booking owns everything *after* a match: tracking, status changes, completion, cancellation, settlement.

## Files in this folder (the logic)

| File | What it does |
|---|---|
| **`booking.service.ts`** | The booking service layer: `estimateFareService`, `acceptBookingService`, `declineBookingService`, `updateBookingStatusService` (arrived → in_progress → completed), `cancelBookingService`, `getMyBookingsService`, `getBookingByIdService`, `getBookingRideDetailsService`, plus helpers `maskSensitiveBooking`, `expireStaleRequests`, `expireUnansweredOffers` (30s without an answer → next driver) and `expireUnpaidBookings`. |
| **`access.ts`** | `canAccessRideDetails` — the one rule for who may see the driver, vehicle and live location: only a passenger who has paid. |
| **`lifecycle.service.ts`** | Trip resolution + money settlement: `completeBooking` (settle fare → driver wallet, free seat, notify), `findAnotherDriver` (a driver dropped out → offer the trip to others, payment carried over), `returnSeatToRun`, `resolveRunBookings` (what happens to a run's bookings when it ends). |
| **`tracking.service.ts`** | `broadcastRunLocation` — on each driver GPS tick, streams `van_location` to the passenger, fires the one-time `head_to_pickup` alert, and **geofence-auto-completes** the trip when the van reaches the destination. |

## End-to-end lifecycle

```
(matched by src/matching) ─▶ Booking { status: "accepted", pickupPoint, walk/wait/ETA }
   driver GPS tick ──▶ tracking.broadcastRunLocation  ──▶ van_location / head_to_pickup (SSE)
   driver marks arrived / in_progress ──▶ booking.updateBookingStatusService
   van reaches destination ──▶ tracking geofence ──▶ lifecycle.completeBooking
        └─ settle fare (payment.service.releaseEscrow) + returnSeatToRun + "trip_completed"
   OR passenger cancels ──▶ booking.cancelBookingService ─▶ refund + free seat
   OR driver cancels ──▶ lifecycle.findAnotherDriver ─▶ next driver, or full refund if nobody
   OR run ends with waiters ──▶ lifecycle.resolveRunBookings ─▶ complete riders / findAnotherDriver for waiters
```

## The rest of the booking system (kept in layer folders — pointers so you don't hunt)

**HTTP layer**
- `src/controllers/booking.controller.ts` — `trackBooking` (SSE), `estimateFare`, `acceptBooking`, `declineBooking`, `updateBookingStatus`, `cancelBooking`, `getMyBookings`, `getBookingById`, `getBookingRideDetails`. *(Also hosts the matching endpoints `matchRide` + `getDemandStatus` — the HTTP layer is shared with matching.)*
- `src/routes/booking.routes.ts` — route wiring (`/bookings/*`).
- `src/validators/booking.validator.ts` — create / status / cancel schemas (+ `matchRideSchema` for matching).
- `src/middleware/requireApprovedDriver.ts` — guard on driver booking actions.

**Model & types**
- `src/models/Booking.ts` — the booking document (pickup/destination, pickupPoint, status, payment status, walk/wait/ETA). *(Widely imported, so kept in `models/`.)*
- `src/types/booking.types.ts` — `BookingStatus`, `PaymentMethod`, `PaymentStatus`, `CancelledBy`, `LocationPoint`.

**Background job**
- `src/jobs/booking.scheduler.ts` — `startBookingScheduler` (old and unpaid bookings every minute, unanswered offers every 5 seconds).

**Realtime**
- `src/services/realtime/sse.ts` — `bookingChannel`, `subscribe`/`publish`/`sendTo`; the passenger tracking stream and the driver's stream (`driverChannel`, opened by `GET /driver/stream` in `driver.controller.ts`) (+ optional Redis backplane in `redis.ts`).

**Cross-system boundaries**
- **Matching** (`src/matching/`) produces the Booking (`match.service.matchRideService`) and the supply query (`services/driver/run.service.findNearbyRuns`).
- **Payments** (`src/services/payment/`) — `lifecycle.service` calls `paymentService.releaseEscrowForBooking` / `refundForBooking` at trip end/cancel. Refund rules, retries and Paystack confirmation are in `refund.service.ts`.

## Tests
- Offline: `phase5.sse` (SSE hub). Logic touched indirectly by `phase2.maps` (estimate).
- DB-integration (needs Mongo): `phase5.tracking.db`, `phase6.boarding.db`.
