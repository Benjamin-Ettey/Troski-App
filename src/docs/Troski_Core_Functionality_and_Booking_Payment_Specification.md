# Troski Core Functionality and Booking, Payment & Trip Completion Specification

## Purpose

This document describes Troski's intended operating model and end-to-end backend functionality. It covers route-aware individual matching, demand-based passenger pooling, booking and payment flows, driver earnings settlement, and automatic passenger drop-off verification.

The specification is based on the supplied Troski functionality discussion. It preserves the decisions, examples, proposed initial thresholds and implementation recommendations from that discussion. Values described as initial targets or examples should remain configurable and should be validated during real-world testing.

## Contents

1. [Core operating model and matching functionality](#part-i-core-operating-model-and-matching-functionality)
2. [Booking and payment flows for Modes 1 and 2](#part-ii-booking-and-payment-flows-for-modes-1-and-2)
3. [Automatic drop-off detection and driver earnings release](#part-iii-automatic-drop-off-detection-and-driver-earnings-release)

---

# Part I: Core operating model and matching functionality

I genuinely think you are moving in the right direction. In fact, I think this is the point at which Troski can become something more useful than another ride-hailing application.

However, I would refine your proposal slightly. **Troski should be built around route-aware trotro matching and demand-based passenger pooling, rather than individual ride requests alone.**

The important thing is to design around how trotros actually operate, instead of trying to make them behave like Bolt or Uber.

## 1. First, understand what Troski is trying to solve

A conventional ride-hailing application generally works like this:

1. A passenger requests a ride.
2. A driver is found.
3. The driver travels to the passenger's location.
4. The passenger travels to their destination.

That model assumes the driver is willing to travel specifically for that passenger.

But a trotro driver usually has an existing route, a direction of travel, a certain number of available seats and an interest in picking up passengers along that route.

There are differences even among trotro operations. Some services rely heavily on filling up at terminals, while others are more flexible and pick up passengers along the way. Research through the Ghana Urban Mobility and Accessibility Project has documented these variations, including route extensions and changes in actual operating patterns. [MIT's Atlas of Popular Transport: Accra](https://atlasofpopulartransport.mit.edu/accra?utm_source=chatgpt.com).

Another important reference is the Greater Accra paratransit mapping exercise, which surveyed 110 routes and collected information about actual itineraries, stops, passenger boarding and alighting, speeds and route frequencies. [Transitec's Accra paratransit mapping report](https://transitec.net/en/publication/11165-mapping-paratransit-routes-in-accra-technical-assistance-completed?utm_source=chatgpt.com).

This tells me something important:

**Troski shouldn't primarily be asking, "Which driver can take this passenger to their destination?" It should be asking, "Which available trotro is already travelling in the direction of this passenger, and how can we coordinate their boarding?"**

That is a much better starting point.

## 2. I recommend two main operating modes

I would divide Troski's core functionality into two systems.

### Mode 1: On-route passenger matching

**For passengers whose trips align with existing trotro routes.**

The system finds an incoming trotro that can pick up the passenger without making a significant diversion from its existing route.

### Mode 2: Demand-based passenger pooling

**For passengers whose trips cannot be accommodated by currently available routes.**

The system collects compatible passenger requests, groups them and finds a suitable driver who can serve the group.

These two modes should work together. One shouldn't replace the other.

## 3. Mode 1: On-route passenger matching

I strongly agree with your idea that an individual request should only go to a driver when the passenger's trip aligns with the driver's direction of travel.

But I would make the matching conditions more precise.

Imagine this:

A trotro is travelling from A to B.

A passenger wants to travel from P to Q.

The application should check the following:

| Condition             | What Troski should verify                                                              |
| --------------------- | -------------------------------------------------------------------------------------- |
| Driver availability   | The run is active, GPS is recent and enough seats are available.                       |
| Pickup alignment      | The driver's route passes sufficiently close to P.                                     |
| Direction             | The driver has not passed the passenger's pickup point.                                |
| Destination alignment | Q is ahead of P along the remaining route, or has an acceptable nearby drop-off point. |
| Walking distance      | The passenger can reach a safe boarding point within an acceptable walking distance.   |
| Arrival coordination  | The passenger can reach the pickup point shortly before the trotro arrives.            |

The last two conditions are particularly important.

### A. Don't use straight-line distance alone

You suggested checking whether the passenger is in a straight line with the incoming driver.

I understand what you mean, but I would not implement that literally.

For example, a passenger might be 200 metres away from a trotro in straight-line distance, but a river, railway, inaccessible road or large barrier might make the actual walking distance much longer.

Instead, use:

- The driver's actual route.
- The passenger's pedestrian route to a safe boarding point.
- The vehicle's estimated road travel time to that point.

A passenger should not be assigned to an arbitrary point on a road just because it is geographically close.

I would also establish a maximum walking distance. For the initial urban pilot, I would experiment with a limit around 400–500 metres, then adjust it based on real passenger feedback. This should be configurable, not a permanent universal rule.

### B. The destination must be ahead on the route

Suppose the driver is currently moving from A towards B.

A passenger wants to travel from P to Q.

The passenger should qualify when:

- P is ahead of the driver's current position.
- P is sufficiently close to the route.
- Q is further along the same route, or can be reached through an acceptable short drop-off deviation.

A passenger whose destination is behind the driver should not be matched to that run.

This is more reliable than simply checking whether the passenger's destination belongs to the same town or geographical zone.

### C. Synchronise the passenger and vehicle arrival times

This is one of the most important parts of your idea.

Suppose:

- Passenger walking time: 4 minutes.
- Driver's ETA to pickup: 6 minutes.
- Passenger preparation buffer: 1 minute.

The passenger is ready in approximately 5 minutes, while the trotro is expected in 6 minutes.

**Example: coordinated arrival**

Passenger walking

**4 min**

Passenger ready

**5 min**

Trotro arrival

**6 min**

Good match

The passenger is ready shortly before the trotro arrives.

Compare that with a driver who is 20 minutes away. The passenger might have to stand by the roadside for too long.

Troski should prioritise matches that minimise both passenger waiting time and vehicle detour.

I would also use live traffic and actual GPS movement where possible, rather than relying entirely on fixed speeds.

### D. What should the driver receive?

The driver should receive a simple offer containing:

- Boarding point and landmark.
- Number of passengers.
- Available seats required.
- Passenger's destination or alighting point.
- Estimated additional travel time.
- Expected fare and driver earnings.

The driver should be able to accept or decline quickly, preferably without interacting with the phone while driving.

If the driver declines or doesn't respond within the offer window, Troski should try another suitable driver.

The passenger should never be led to believe that a driver has been confirmed until the driver has actually accepted.

## 4. Mode 2: Demand-based passenger pooling

This is where I think Troski could develop its real competitive advantage.

Your suggestion is that when someone requests a ride from an area that isn't adequately served by existing trotro routes, the application should collect that demand until enough passengers have requested compatible journeys.

I agree.

But I would build it as more than a heatmap.

I would build a **demand collection, passenger grouping and group dispatch system**.

### How I envision it working

Imagine three passengers:

- Passenger 1: Location A → Circle.
- Passenger 2: Location B → Circle.
- Passenger 3: Location C → Circle.

A, B and C are relatively close to one another, and all three passengers want to travel in the same direction around the same time.

There is no suitable trotro currently heading through their pickup area.

Instead of immediately rejecting their requests:

1. Troski records each request.
2. The requests enter a demand pool.
3. The system identifies their geographical proximity, destinations, direction of travel and requested departure times.
4. Once sufficient compatible demand is available, it creates a group dispatch request.
5. Troski identifies an appropriate pickup point or small number of pickup points.
6. It searches for a trotro that can serve the group.
7. The driver receives one combined offer.

### A. How many passengers should constitute a demand group?

Your suggestion of three or more passengers is a reasonable initial target.

But I would make an important distinction:

**Count the total number of passenger seats requested, not simply the number of booking records.**

For example:

| Request     | Number of passengers |
| ----------- | -------------------- |
| Passenger A | 1                    |
| Passenger B | 2                    |
| Passenger C | 1                    |
| **Total**   | **4**                |

This represents four passengers, even though there are only three bookings.

I would start with a target of at least three passengers, with the threshold configurable by route and vehicle capacity.

I would not make three a permanent requirement. If two passengers have been waiting for a long time and a suitable driver with available seats is approaching, it may be better to dispatch them rather than keep them waiting for a third passenger.

### B. Group passengers based on compatible journeys

This is very important.

The system should not group passengers just because they are geographically close.

It should consider:

- Pickup area.
- Destination area.
- Direction of travel.
- Requested departure time.
- Number of seats.
- Maximum acceptable walking distance.
- Maximum acceptable waiting time.

For example, these requests might be compatible:

| Passenger | Pickup        | Destination |
| --------- | ------------- | ----------- |
| A         | Madina        | Circle      |
| B         | Adenta        | Circle      |
| C         | Ritz Junction | Kaneshie    |

However, they should only be grouped if their origins and destinations can be served by a reasonable common route. Geographic proximity alone isn't enough.

This is an origin-destination demand problem, not just a location clustering problem.

### C. How should Troski choose the pickup point?

This is where your maps integration becomes useful.

I would not simply calculate the average latitude and longitude of all passengers and use it as the pickup point.

That point could be inside a building, on private property or somewhere the trotro cannot safely stop.

Instead, Troski should evaluate suitable roadside pickup points.

For example:

The system should choose a pickup point that minimises:

1. The combined walking distance of passengers.
2. The additional distance the trotro must travel.
3. The time passengers spend waiting.
4. The time the driver spends waiting.
5. The number of separate stops required.

I would initially prefer one common pickup point. If that creates excessive walking for certain passengers, the system could use two pickup points, provided the additional vehicle time remains reasonable.

The pickup points should be safe and accessible, not just geometrically convenient.

### D. Coordinate the group's arrival with the driver

This is where your proposal becomes especially interesting.

Let's assume Troski finds a common pickup point.

| Item                       | Estimated time |
| -------------------------- | -------------- |
| Passenger A reaches pickup | 5 min          |
| Passenger B reaches pickup | 6 min          |
| Passenger C reaches pickup | 4 min          |
| Trotro reaches pickup      | 7 min          |

The system can coordinate the group so the driver arrives shortly after the passengers are ready.

Ideally, the passengers should receive individual instructions and countdowns.

This could significantly reduce unnecessary roadside waiting.

### E. What does the driver receive?

Instead of three individual requests, the driver receives a single group offer.

For example:

**New Troski group request**

4 passengers

**4 seats required**

**Proposed pickup**

Madina Zongo Junction

**Direction**

Circle

**Passenger details**

- 4 passengers
- One shared pickup point
- Individual destinations along the route

**Estimated additional time**

5–7 minutes

**Expected driver earnings**

Shown before acceptance, based on the group's confirmed fares and payment arrangements.

Illustrative group offer, not an actual booking.

**Accept**

**Decline**

The driver should be able to see the benefit of accepting the group.

If the group requires a substantial route deviation, the driver needs to know that before accepting and should receive an appropriate financial incentive.

One important point: each passenger should retain an individual booking, payment record, cancellation status and journey tracking. The demand group should be the dispatch unit, not a replacement for the individual bookings.

## 5. What happens if demand never reaches the required number?

This is something I would be very careful about.

Imagine someone requests a ride and waits for three passengers to join.

What happens if only two people request that route over the next 15 minutes?

We cannot leave the passenger waiting indefinitely.

I recommend:

- Set a maximum pooling window, initially around 5 minutes for testing.
- Let the passenger see how many compatible passengers have joined.
- Automatically dispatch when the threshold is reached and a suitable driver is available.
- If the threshold isn't reached, check whether an alternative existing route or suitable driver is available.
- Otherwise, allow the passenger to cancel without penalty or choose a later demand-backed departure.

The important point is that reaching three passengers does not automatically mean a trotro is available.

There are two things we must match:

**Passenger demand and available transport supply.**

The application needs both.

## 6. Another feature I strongly recommend: demand-backed routes

This is slightly different from pooling passengers for an existing driver.

Suppose Troski notices that, over several days:

- Many people request rides from a particular neighbourhood.
- Most of them want to travel to Circle.
- Most requests happen during the morning.
- There are consistently no active trotro runs serving that area.

This is valuable information.

Instead of repeatedly waiting for individual groups, Troski can identify that a particular area has enough recurring demand to justify a new scheduled or semi-scheduled trotro run.

For example:

**Demand insight**

Illustrative example

**46 passengers**

Aggregated demand for a corridor over a selected period

**Suggested service**

Route

**Neighbourhood → Circle**

Peak demand

**6:00–9:00 AM**

Suggested action

**Recruit or schedule a driver**

This becomes one of Troski's biggest advantages.

You aren't just connecting available drivers to passengers. You are collecting information that helps identify where transport services are needed.

The admin dashboard should eventually make these demand patterns visible.

## 7. How this changes the main Admin dashboard

Having considered the functionality, I would not make the admin page primarily about viewing and editing users.

It should be an **operations and transport intelligence dashboard**.

I would make these its central sections:

| Admin section      | Main purpose                                                                         |
| ------------------ | ------------------------------------------------------------------------------------ |
| Overview           | Active drivers, available seats, bookings, unmatched demand and service performance. |
| Live Transport Map | View active trotro runs, their routes, directions and available seats.               |
| Demand Mapping     | Visualise passenger demand by location, destination, direction and time.             |
| Demand Groups      | Monitor pooling requests, group sizes, selected pickup points and dispatch status.   |
| Route Management   | Manage verified routes, stops, corridors and service coverage.                       |
| Driver Management  | Approvals, performance, account status and driver reliability.                       |
| Booking Management | Passenger requests, confirmed rides, cancellations and completed trips.              |
| Finance            | Payments, refunds, commissions and driver earnings.                                  |
| Support            | Passenger and driver complaints and operational issues.                              |

The most important part is Demand Mapping.

I would actually represent demand as flows between locations rather than only displaying hot spots.

A location with 100 passengers wanting to travel to Circle is more useful operational information than a map showing 100 unrelated passenger dots.

## 8. What I would improve in your current backend before implementing these features

Your existing code is not a bad starting point. You already have parts of the direct matching system.

In particular, `match.service.ts` contains:

- `assessCorridor()`
- `evaluateCandidates()`
- `assessTiming()`
- `findNearbyRuns()`
- `recordDemand()`
- `runClustering()`

These are useful foundations.

However, there are some important differences between what you currently implement and what I am proposing.

| Current implementation                            | What I recommend                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Straight-line walking ETA                         | Actual pedestrian route ETA where supported.                                           |
| Fixed vehicle speed for pickup ETA                | Route-based driving ETA using live road conditions where available.                    |
| Polyline point-index comparison                   | Measure the driver's and passenger's progress along the route.                         |
| Destination zone fallback when no polyline exists | Require a reliable route or corridor match before dispatch.                            |
| No explicit maximum walking distance              | Configurable maximum walking distance.                                                 |
| Unmet requests recorded and clustering initiated  | Full demand-pooling and group-dispatch workflow.                                       |
| Individual driver offers                          | Individual offers for direct matches and combined offers for compatible demand groups. |

One particularly important issue is your existing fallback in `servesCorridor()`:

```typescript
return {
  serves: run.destination?.zoneId === passengerDestZone
};
```

When a driver's route polyline is unavailable, matching based on destination zone alone is not reliable enough for the service I am proposing. Two destinations can belong to the same zone while requiring completely different directions of travel.

I would avoid using that as sufficient evidence for an individual match.

Also, your current `walkingEta()` and `etaToPickup()` use straight-line distance and fixed walking/driving speeds. Those are acceptable approximations for early experiments, but not ideal for a system whose main value depends on coordinating arrival times.

And remember: a maps provider can calculate roads and walking paths, but it cannot automatically know every informal trotro route, variation or preferred stopping point. Troski will need to build and continuously improve its own route and stop data using actual driver traces and operational feedback. This is consistent with the mapping challenges identified by the Accra transport studies cited above.

## 9. My recommended implementation strategy

I would not try to build every feature at once. I would develop the system in this order.

1. **First: Reliable on-route matching**

   Get individual passenger matching working correctly. A passenger should only be offered to a suitable trotro that is travelling in the correct direction, has seats and can reach a safe pickup point at the right time.
2. **Second: Complete demand pooling**

   When no suitable individual match exists, store the request, group compatible passengers, calculate pickup points and dispatch the group to a suitable driver.
3. **Third: Demand mapping and route intelligence**

   Build meaningful demand heatmaps and origin-destination flows. Identify areas with recurring unmet demand.
4. **Fourth: Demand-backed scheduled runs**

   Use accumulated data to organise additional routes or departures with participating drivers.
5. **Fifth: Improve incentives and automation**

   Introduce driver reliability scores, better dispatch prioritisation, automated suitable-pickup acceptance preferences and demand prediction.

## 10. What will make passengers and drivers actually use Troski?

This is the question I would keep returning to throughout development.

**For passengers**, Troski needs to eliminate the uncertainty associated with finding a trotro:

- They know which trotro is suitable for their destination.
- They know where to board.
- They know how far they must walk.
- They know approximately when it will arrive.
- They can reserve a seat.
- They don't have to keep standing by the road hoping the right trotro arrives.

**For drivers**, Troski needs to make it economically worthwhile:

- They receive passengers already travelling in their direction.
- They can fill available seats without searching for every passenger.
- They know how many people are waiting.
- They know the additional time and distance required.
- They see the expected earnings before accepting.
- They are not forced to make large diversions for individual requests.

I would also consider the mate/conductor's role in the operational design. Where a vehicle has a mate who coordinates boarding and passenger collection, the app should make that person's job easier rather than introduce another complicated process. Driver interaction while driving should be avoided.

## My final position

I would define Troski's main product as:

**A route-aware, demand-responsive trotro booking and passenger pooling platform.**

The most important distinction is this:

- When a trotro is already heading in a passenger's direction, Troski coordinates an individual pickup.
- When there isn't a suitable trotro, Troski gathers compatible demand, finds an optimised pickup arrangement and dispatches a group.
- When certain areas repeatedly generate unmet demand, Troski uses that information to help establish new transport services.

That gives Troski three interconnected capabilities: **live route matching, demand pooling and demand-backed route planning.**

I believe this is a much stronger proposition than trying to make trotros operate like private taxis.

One recommendation before we start implementing the main admin functionality: we should first turn these decisions into a clear Troski operational specification, including the matching rules, demand-group lifecycle, driver acceptance, passenger experience, timeouts and seat allocation. That specification should become the foundation for the admin dashboard and the backend changes.

---

# Part II: Booking and payment flows for Modes 1 and 2

My recommendation remains: **passengers should pay after a driver has provisionally accepted the request, but before Troski confirms the booking and reveals the exact ride details.**

However, Modes 1 and 2 need slightly different booking flows because they solve different transport problems.

The payment principle should be the same in both modes:

### Troski's payment principle

**Passenger requests a ride**

No payment yet

**Suitable driver or group dispatch is found**

No payment yet

**Driver provisionally accepts**

Seats are temporarily reserved

Payment required

**Passenger pays through Troski**

Payment is verified and recorded in escrow.

**Booking confirmed**

Exact pickup instructions, driver and vehicle details are unlocked.

**Trip completed**

Funds are settled according to the payment rules.

This prevents Troski from becoming a free driver-location directory while ensuring passengers don't pay for a ride that hasn't been accepted by anyone.

Let's examine both modes properly.

## Mode 1: On-route individual passenger matching

**Scenario: A passenger wants to travel from Madina to Circle.**

A trotro is already operating along a route that passes through the passenger's pickup area and continues towards Circle.

The passenger should be able to join that trotro without requiring the driver to make a substantial diversion.

### Step 1. Passenger submits a request

The passenger opens Troski and enters:

- Pickup: Madina.
- Destination: Circle.
- Passengers: 1.
- Payment method: Mobile Money.

The passenger receives an estimated fare.

At this stage:

- No money is collected.
- No seat is confirmed.
- The request enters the matching process.

Troski searches for active driver runs using MongoDB's geospatial search.

### Step 2. Troski evaluates possible drivers

Suppose three drivers are nearby.

| Driver   | Current run            | Evaluation                              |
| -------- | ---------------------- | --------------------------------------- |
| Driver A | Madina → Circle        | Suitable                                |
| Driver B | Madina → Adenta        | Not suitable direction                  |
| Driver C | Accra Central → Madina | Passenger's pickup is behind the driver |

Driver A is the best candidate.

But proximity alone is not enough.

Troski must evaluate:

1. Whether the driver's actual route passes close enough to the passenger.
2. Whether the pickup point is still ahead of the vehicle.
3. Whether Circle is along the remaining route.
4. Whether the passenger can reach a safe boarding point.
5. Whether the driver can reach the boarding point at a reasonable time.
6. Whether enough seats remain available.

The system should prioritise drivers that require the least additional travel time and provide the best passenger arrival coordination.

### Step 3. Send an offer to the driver

Troski sends Driver A a single passenger offer.

**New passenger request**

On-route match

**Pickup:** Madina, near the proposed boarding area

**Destination:** Circle

**Passengers:** 1

**Estimated additional time:** 2 minutes

**Expected earnings:** Displayed to the driver before acceptance.

Illustrative driver offer.

Driver A has two options: accept or decline.

If Driver A declines, Troski tries the next suitable candidate.

The passenger continues seeing:

**"Searching for a trotro heading your way..."**

The app must not reveal which vehicles are being evaluated or where they are currently located.

### Step 4. Driver provisionally accepts

Driver A accepts.

The backend:

- Verifies that the booking is still eligible.
- Checks that the run is still active.
- Checks available seats.
- Reserves one seat atomically.
- Changes the booking to `accepted_pending_payment`.
- Starts the payment deadline.

This is a provisional reservation, not yet a confirmed passenger booking.

The passenger now sees:

Driver accepted

**Confirm your ride**

A trotro has accepted your request.

**Destination:** Circle

**Passengers:** 1

**Estimated walking distance:** Approximately 250 metres

**Estimated arrival:** Approximately 6 minutes

**GH₵ XX.XX**

**Complete payment to confirm your seat.**

Illustrative payment screen. Exact driver and boarding details remain locked.

Notice what we disclose:

- The driver accepted.
- The fare.
- The approximate walking distance.
- An estimated arrival window.
- A general pickup area or landmark.

What we do not disclose yet:

- Driver's name and telephone number.
- Vehicle registration and identifying details.
- Exact boarding coordinates.
- Live driver location.
- Detailed vehicle movement.

This gives the passenger enough information to decide whether to proceed without turning Troski into a driver-location service.

### Step 5. Passenger pays

The passenger taps Pay.

Troski initializes the Paystack transaction and opens the Mobile Money checkout.

The backend waits for actual payment confirmation.

It must not consider the booking paid just because the passenger returns from the payment page.

Once the payment is successfully verified:

1. The payment transaction is recorded.
2. The ledger records the appropriate escrow entry.
3. The booking's payment status changes to `escrow_held`.
4. The booking becomes `confirmed`.
5. Troski publishes `ride_unlocked`.

The passenger's app then fetches the protected ride details.

### Step 6. Passenger receives the confirmed ride

The passenger now sees:

- Driver details.
- Vehicle details.
- Exact boarding point.
- Walking directions.
- Live vehicle tracking.
- Estimated arrival.

The driver also receives confirmation that the passenger has completed payment.

The driver can now make the agreed pickup.

### Step 7. Trip completion

The passenger boards the trotro.

The driver progresses through the trip lifecycle:

`accepted → arrived → in_progress → completed`

After completion:

- Booking is marked completed.
- Escrow is released according to the agreed financial split.
- Driver earnings are credited.
- Troski's commission is recorded.
- The seat is returned to the run.

### What if payment fails or expires?

Suppose the passenger doesn't complete Mobile Money payment within three minutes.

The following happens:

1. The provisional booking expires.
2. The reserved seat is returned exactly once.
3. The driver is notified that the offer was not completed.
4. Troski searches for the next suitable driver, provided the original request is still valid.
5. If no suitable driver accepts, the passenger is told that no driver could be secured.

A critical condition: drivers should not stop or make a diversion merely because they provisionally accepted an unpaid passenger. Troski should offer the ride only when the payment window and the vehicle's ETA leave sufficient time for confirmation.

I would initially test a three-minute payment window and make it configurable.

## Mode 2: Demand-based passenger pooling

This is different.

Here, a passenger requests a route that is not currently served by an appropriate available trotro.

Instead of immediately returning an error, Troski collects compatible passenger demand.

**The important distinction is that passengers are not paying to enter the demand pool. They are expressing demand and waiting for a viable group dispatch.**

### Step 1. Passenger submits a request

Suppose three passengers want to travel from nearby underserved neighbourhoods towards Circle.

Their requests look like this:

| Passenger | Pickup area | Destination |
| --------- | ----------- | ----------- |
| A         | Location A  | Circle      |
| B         | Location B  | Circle      |
| C         | Location C  | Circle      |

Troski first attempts Mode 1 matching.

No suitable driver is found.

Instead of rejecting the requests, the system records them as demand requests.

For each request:

- No payment is collected.
- No driver is assigned.
- No seat is reserved.
- The request joins a suitable demand group.

The passenger sees:

Demand pooling

**We're gathering passengers heading your way.**

Your request has been added to the demand pool.

**2 / 3**

Illustrative group progress

**Destination:** Circle

**Estimated pooling window:** 5–10 minutes

Actual timings and thresholds will be configurable.

The passenger must be able to cancel their request while it is still in the collection stage.

### Step 2. Troski groups compatible requests

When new demand arrives, Troski evaluates whether it belongs to an existing group.

It must not group people based on location alone.

It checks:

- Origin proximity.
- Destination compatibility.
- Direction of travel.
- Requested departure times.
- Number of passengers.
- Vehicle capacity requirements.
- Feasible pickup and drop-off arrangements.

For example, someone travelling towards Circle should not automatically be grouped with someone going in the opposite direction simply because their pickup points are nearby.

The system should also support passengers with different destinations along the same corridor, provided the route remains feasible.

Let's say the group reaches four requested seats.

Demand threshold reached

**A suitable passenger group has formed.**

**4 passengers**

Common direction

**Towards Circle**

Pickup arrangement

**1–2 proposed stops**

Dispatch status

**Finding a suitable trotro**

A group should only be dispatched when its proposed route, stops, passenger demand and driver economics make sense.

### Step 3. Troski optimises the pickup arrangement

This is where the maps service becomes particularly valuable.

Suppose the passengers have the following locations:

- Passenger A is 200 metres from a potential pickup point.
- Passenger B is 350 metres away.
- Passenger C is 150 metres away.

Troski searches for suitable roadside pickup points.

It considers:

1. Combined pedestrian walking distances.
2. Pedestrian travel time for each passenger.
3. Safe and accessible boarding locations.
4. Additional vehicle travel distance.
5. Additional vehicle travel time.
6. The number of pickup stops.
7. The driver's existing route and direction.

I recommend allowing one common pickup point where possible, with two pickup points as an initial maximum for testing.

Do not calculate the average of the passenger coordinates and assume it is a valid pickup point.

The chosen point must be a real, accessible roadside location.

### Step 4. Troski coordinates arrival times

Now suppose the optimised pickup point produces the following estimates:

| Passenger | Walking time | Ready time (including buffer) |
| --------- | ------------ | ----------------------------- |
| A         | 3 min        | 4 min                         |
| B         | 5 min        | 6 min                         |
| C         | 2 min        | 3 min                         |

The selected trotro is expected to reach the pickup point in approximately 7 minutes.

This is a good arrangement because all passengers should be ready before the vehicle arrives.

The driver ETA and passenger walking ETAs must be recalculated using updated locations, not treated as permanent estimates.

If the driver is too far away, or passengers cannot reach the pickup point within an acceptable time, Troski should look for another driver or another pickup arrangement.

### Step 5. Send one combined group offer to the driver

Suppose Driver D is operating an active run close enough to serve the group.

Troski sends a group offer, not three individual requests.

**New group dispatch**

4 seats requested

**Destination direction:** Circle

**Proposed pickup points:**

- Pickup 1: Location X
- Pickup 2: Location Y

**Additional journey time:** Approximately 7 minutes

**Expected group earnings:** Displayed before acceptance.

**Required capacity:** 4 seats

Illustrative combined driver offer.

The driver can accept or decline.

The offer should tell the driver exactly what the proposed group journey involves, including the expected additional travel and minimum guaranteed earnings.

The driver must not accept an unknown route or an undefined financial arrangement.

### Step 6. Driver provisionally accepts the group

Once the driver accepts:

- The group is assigned to that driver and run.
- Required seats are provisionally reserved.
- The group enters `accepted_pending_payment`.
- Each passenger receives an individual payment request.

Each passenger pays their own fare.

This is very important: **a demand group is not one financial transaction. Every passenger must have an individual booking and payment record.**

The passengers now see the amount they must pay and a short payment deadline.

The exact pickup instructions and driver details remain locked until their individual payments are confirmed.

### Step 7. How do we handle passengers who don't pay?

This is the most important extra consideration in Mode 2.

Suppose the group contains four passengers, but only two complete payment.

Should we dispatch the trotro for two passengers?

Not automatically.

I recommend that each group dispatch has:

- A target number of passengers/seats.
- A minimum viable number of paid passenger seats.
- A payment deadline.
- A minimum driver earnings requirement.

For the initial version, use three paid passenger seats as an illustrative dispatch minimum, adjustable according to vehicle size and economics.

Consider these outcomes:

| Payment outcome | Action                                                                                 |
| --------------- | -------------------------------------------------------------------------------------- |
| 4 out of 4 pay  | Confirm the group.                                                                     |
| 3 out of 4 pay  | Confirm the three paid passengers if the driver accepts the minimum group arrangement. |
| 2 out of 4 pay  | Cancel the group if the minimum is 3; refund successful payments.                      |
| 0 out of 4 pay  | Cancel the group and release all reserved seats.                                       |

If the group reaches the paid-seat threshold:

1. Unpaid bookings expire.
2. The system recalculates the pickup arrangement using the remaining passengers.
3. It checks that the revised route still meets the driver's accepted conditions.
4. If the route changes materially, the driver must reconfirm.
5. The paid passengers receive their confirmed ride details.

This prevents Troski from dispatching a trotro for a group that no longer makes operational or financial sense.

For a simpler first release, we could require every passenger in a selected group to pay. However, I prefer the minimum-paid-seat approach because it allows the group to survive an individual passenger dropping out.

### Step 8. Group journey begins

Once the group is confirmed:

- Each paid passenger sees their own boarding instructions.
- The driver sees the final passenger list and pickup sequence.
- The driver navigates the agreed pickup route.
- Passengers can track the vehicle.
- Each passenger has an individual booking lifecycle.

When the journey is complete, each passenger's booking is completed individually, and the payment ledger settles the corresponding amount.

## 3. Comparing the two booking processes

This is how I would distinguish the two modes at the system level.

| Feature              | Mode 1: On-route matching                  | Mode 2: Demand pooling                                                 |
| -------------------- | ------------------------------------------ | ---------------------------------------------------------------------- |
| Initial trigger      | One passenger request                      | One or more passenger requests                                         |
| Initial matching     | Search existing driver runs                | Search existing groups or create a new group                           |
| Driver assignment    | One suitable driver                        | One driver for the group                                               |
| Driver offer         | Individual passenger                       | Combined passenger group                                               |
| Pickup planning      | Point along existing route                 | Optimised common pickup arrangement                                    |
| Passenger payment    | After driver acceptance                    | After group dispatch acceptance                                        |
| Seat reservation     | Individual seats                           | Group capacity                                                         |
| Payment records      | Individual                                 | Individual                                                             |
| Confirmation         | After verified payment                     | After minimum group payment threshold and final dispatch checks        |
| Driver details       | After payment                              | After individual payment                                               |
| If no driver accepts | Try next candidate or enter demand pooling | Continue pooling, retry dispatch or expire                             |
| If payment fails     | Release seat and retry if possible         | Remove non-payers; continue only if minimum paid threshold is achieved |

## 4. How the booking states should work

We need to be careful not to mix up a booking's operational state with its payment state.

I would maintain two separate sets of states.

### Individual booking lifecycle

A possible structure:

```plaintext
requested
    |
    |-- Mode 1: direct matching
    |
    |-- Mode 2: demand pooling
             |
             v
          pooling
             |
             v
       ready_for_dispatch
             |
             v
       dispatching
             |
             v
accepted_pending_payment
             |
             v
         confirmed
             |
             v
          arrived
             |
             v
        in_progress
             |
             v
         completed
```

Possible terminal states include:

```plaintext
cancelled
expired
no_drivers
```

The exact state model should be consolidated before implementation. For instance, we should decide whether `pooling`, `dispatching` and `ready_for_dispatch` belong to the individual booking or the associated demand group.

### Payment lifecycle

Keep this separate:

```plaintext
unpaid
   |
   v
initializing
   |
   v
pending
   |
   |-- verified successfully
   |       |
   |       v
   |   escrow_held
   |       |
   |       v
   |   released
   |
   |-- failed / expired
           |
           v
         failed
```

Additional payment states should cover refunds and reconciliation, rather than treating every unsuccessful or reversed transaction as simply `failed`.

Do not let the frontend set a booking to confirmed merely because it receives a successful redirect from Paystack. Confirmation must be based on verified provider payment.

## 5. Important rules that apply to both modes

There are a few rules I would make non-negotiable.

**1. No exact driver location before payment.**

The passenger should never be able to use Troski to view nearby vehicles and their movements without booking.

**2. No confirmed seat without payment.**

A driver can provisionally accept and hold a seat, but the passenger's seat becomes confirmed only after verified payment.

**3. The driver must know the financial benefit.**

Driver offers should show the expected earnings, extra time and route deviation before acceptance. We need to give drivers a reason to accept Troski requests rather than simply continue picking passengers traditionally.

**4. Every passenger pays individually.**

This applies even to pooled dispatches. Each passenger has their own fare, payment transaction, booking, cancellation and refund records.

**5. Seat reservations must be idempotent.**

A seat must never be reserved twice or returned twice because of repeated events, cancellations, payment timeouts or duplicate webhook deliveries.

**6. Late payments must be reconciled.**

Suppose a provisional booking expires, its seat is released, and then Paystack reports a successful payment afterwards. We must not unlock the expired ride or silently take the money. The system should initiate the appropriate refund/reconciliation process.

**7. A failed driver acceptance should not result in passenger payment.**

No driver accepted means no payment request.

## 6. How I would organise the backend

I think both modes should use the same underlying Booking, DriverRun, Payment and Ledger infrastructure, but introduce a separate demand-group concept.

I would expect the architecture to grow towards:

| Component                        | Responsibility                                               |
| -------------------------------- | ------------------------------------------------------------ |
| `match.service.ts`               | Mode 1 candidate discovery and on-route matching             |
| `demand.service.ts`              | Demand collection, grouping and demand statistics            |
| `demand-group.service.ts`        | Group lifecycle, passenger membership and dispatch readiness |
| `dispatch.service.ts`            | Individual and group driver offers, acceptance and retry     |
| `pickup-optimization.service.ts` | Roadside pickup selection and walking/vehicle coordination   |
| `booking.service.ts`             | Individual booking lifecycle and seat reservation            |
| `payment.service.ts`             | Payment initialization, provider verification and escrow     |
| `tracking.service.ts`            | Driver location and booking-specific live updates            |
| `lifecycle.service.ts`           | Trip completion, cancellations and seat release              |

This is a proposed organisation, not a requirement to create all these files immediately. We should first inspect the current implementation and avoid duplicating existing functionality.

For example, your current `demand.service.ts` already records unmet demand and performs clustering. But that isn't yet a complete passenger-pooling dispatch lifecycle. We would extend the existing approach rather than start from zero.

## 7. My final recommendation for the first implementation

I would launch the two modes with these rules:

**Mode 1: On-route matching**

Individual dispatch

- A passenger submits a request.
- Troski finds a route-aligned driver.
- Driver provisionally accepts and a seat is reserved.
- Passenger pays.
- Payment is verified.
- Booking is confirmed and ride details unlocked.

  **Mode 2: Demand pooling**

  Group dispatch
- Passenger requests enter a demand pool.
- Troski groups compatible passengers.
- Pickup points and timing are optimised.
- A suitable driver accepts the combined offer.
- Seats are provisionally reserved.
- Passengers pay individually.
- The minimum paid-seat threshold is checked.
- The group is confirmed and ride details are unlocked.

One commercial decision I would keep consistent across both modes: **no cash bookings at initial launch**. Start with digital payments through Troski, mobile money as the priority, and escrow-backed settlement. We can revisit cash after driver compliance and commission collection have been proven.

Also, the exact payment timeout, pooling window, minimum group size and minimum paid-seat threshold should be configurable and tested against real operating data, not embedded permanently in the code.

**The product principle I would build around is this:**

Troski does not charge passengers simply for finding a trotro. It charges for securing a confirmed seat in a coordinated journey. Passengers should only pay once a driver has accepted a viable individual or group dispatch, and Troski should only reveal the exact ride details after successful payment.

That gives both sides a reason to use the platform: passengers gain a more predictable way to board, while drivers receive organised passengers and an agreed financial return.

---

# Part III: Automatic drop-off detection and driver earnings release

I agree. **Troski should verify trip completion automatically, without requiring either the driver or passenger to press a confirmation button.**

I actually think this is a better design for a trotro platform, where drivers may be managing several passengers with different destinations. We shouldn't expect a driver to remember to complete every passenger's booking or a passenger to remember to confirm every drop-off.

However, I would not implement this using GPS geofencing alone. There is an important difference between a vehicle reaching a passenger's destination and the passenger actually getting off.

My recommendation is to build an **Automatic Drop-off Detection System** using the driver's GPS, the passenger's GPS and the vehicle's movement.

## 1. How automatic drop-off detection should work

Troski should independently track two things during a confirmed trip:

- The trotro's location, using the driver's device.
- The passenger's location, using the passenger's device.

The backend continuously compares these locations against the passenger's agreed drop-off point.

### Automatic drop-off detection

**Driver's device**

Reports the vehicle's GPS position, movement and speed.

**Passenger's device**

Reports the passenger's location while their booking is active.

**Troski backend compares both location streams**

- Has the vehicle reached the agreed drop-off area?
- Is the passenger also in that area?
- Has the vehicle stopped?
- Has the passenger's device separated from the vehicle?

**Drop-off automatically verified**

Booking is completed and the driver's earnings become payable.

The important part is the last condition: the passenger's device must stop moving with the vehicle.

That helps distinguish a passenger who has actually alighted from someone who is still sitting in the trotro while it passes through their destination area.

## 2. The actual verification algorithm

I would implement this as a sequence of detection stages.

### Stage 1: Vehicle approaches the destination

Every booking has an agreed drop-off point.

As the vehicle approaches it, the backend checks:

- The driver is following a route that serves the destination.
- The vehicle is entering the destination's geofence.
- The location updates are recent and sufficiently accurate.
- The passenger is also approaching the same area.

For an initial test, we could use a configurable geofence of approximately 100–150 metres, then calibrate it using actual GPS data collected around Accra.

We should not use the centre of a town or a random address coordinate. The destination needs to be a valid, accessible drop-off point on or near the vehicle's route.

### Stage 2: Vehicle stops and passenger is present

When the vehicle reaches the drop-off area, Troski checks whether:

1. The vehicle slows down or stops.
2. It remains in the destination area long enough to represent a plausible passenger stop.
3. The passenger's device is also detected near the destination.

For initial testing, I would experiment with a stop duration of around 20–45 seconds, rather than treating one GPS reading as proof.

### Stage 3: Passenger separates from the vehicle

This is the most important stage.

Imagine:

- The trotro stops near Circle.
- The passenger gets off.
- The trotro continues towards its next destination.
- The passenger remains around Circle or starts walking away.

The driver's device and passenger's device now begin reporting different locations.

Troski recognises that:

- Both devices were near the agreed destination.
- The vehicle subsequently moves away.
- The passenger's device remains around the destination or moves independently.
- Their location movement is no longer consistent with the passenger remaining inside the vehicle.

After sufficient reliable location readings, Troski marks the passenger as dropped off.

This is much stronger evidence than simply checking whether a driver entered a geofence.

### Stage 4: Backend automatically completes the booking

Once the backend has sufficient evidence:

```plaintext
in_progress
     |
     v
destination_approach
     |
     v
dropoff_candidate
     |
     | GPS evidence satisfies verification rules
     v
completed
     |
     v
driver_earnings_payable
     |
     v
automatic_payout
```

Neither the driver nor the passenger needs to press a completion button.

The backend publishes a `trip_completed` event, sends notifications to both parties and updates the payment ledger.

## 3. How this works in Mode 1: Individual on-route matching

Consider a passenger travelling from Madina to Circle.

The driver is already travelling towards Circle.

The passenger gets into the trotro at the agreed pickup point. The trip begins, and both devices are tracked during the journey.

When the vehicle reaches the agreed Circle drop-off point:

1. Troski detects the vehicle entering the destination geofence.
2. It checks that the passenger's device is also near the destination.
3. It detects the vehicle slowing down or stopping.
4. The passenger gets off.
5. The trotro continues its route.
6. The passenger's device separates from the vehicle's location.
7. Troski automatically completes the booking.

The driver can continue picking up other passengers. There is no need to open the app and complete individual bookings manually.

## 4. How this works in Mode 2: Demand-based passenger pooling

This is where automatic verification becomes particularly valuable.

Suppose four passengers are travelling in the same trotro:

| Passenger | Destination |
| --------- | ----------- |
| A         | Kaneshie    |
| B         | Kaneshie    |
| C         | Circle      |
| D         | Circle      |

All four bookings have individual drop-off points.

The vehicle reaches Kaneshie first.

Troski automatically detects that passengers A and B have alighted.

Their individual bookings are completed, and their corresponding driver earnings become payable.

The vehicle continues towards Circle.

When it reaches Circle, Troski detects that passengers C and D have alighted and completes their bookings too.

**Example: automatic group drop-offs**

1. **Kaneshie**

   2 bookings completed

   Passengers A and B are detected leaving the vehicle.
2. **Circle**

   2 bookings completed

   Passengers C and D are detected leaving the vehicle.
3. **Group journey completed**

   All four individual bookings have been settled independently.

Notice that the entire group does not need to finish its journey before one passenger's earnings can be released.

Each booking is completed independently as its own drop-off is verified.

## 5. What happens when GPS signals are unreliable?

This is something we must design carefully.

GPS is not perfect. Buildings, urban density, poor connectivity and device settings can affect location readings.

Android's documentation, for example, describes precise location estimates as typically around 50 metres, sometimes much better. The actual accuracy varies by device and conditions.

Android Developers documentation describes the platform location requirements.

Therefore, I would introduce a confidence-based verification system.

| Evidence                                                                           | Confidence |
| ---------------------------------------------------------------------------------- | ---------- |
| Vehicle enters the destination area only                                           | Low        |
| Vehicle enters and stops at destination                                            | Moderate   |
| Vehicle and passenger are both detected at destination                             | Higher     |
| Both are detected there, then the vehicle moves away while the passenger separates | High       |

**Only high-confidence evidence should automatically release earnings.**

For weaker or incomplete evidence, use an intermediate state such as:

`completion_pending_verification`

The system should continue trying to establish reliable evidence. It should not automatically pay the driver simply because their vehicle passed the destination.

This distinction is important. I would rather have an occasional booking awaiting verification than incorrectly complete a trip and release money when the passenger is still travelling.

### What if the passenger's phone loses GPS or runs out of battery?

There is a limitation we should acknowledge.

If Troski only has the driver's GPS, it cannot reliably determine whether the passenger has actually alighted. The vehicle could pass the destination while the passenger remains onboard.

My recommendation is:

- Require the travelling passenger's device to share location during an active confirmed booking.
- If location becomes unavailable, preserve the last reliable location samples and wait for updates.
- Use the vehicle's route progress and stop information as supporting evidence.
- Do not treat driver GPS alone as high-confidence proof of drop-off.
- Flag unresolved cases for an automated recovery process or operational review.

This means the passenger needs to grant the necessary location permission for automatic verification to work reliably.

The permission should only be used during the active journey, not for unrestricted tracking throughout the day.

## 6. Background location tracking is essential

There is a technical requirement here that I don't want us to overlook.

The passenger will probably lock their phone or switch to another application during the journey. The driver's app may also be in the background.

We cannot rely on an ordinary JavaScript `setInterval()` to provide reliable location updates in this situation.

On Android, a location foreground service can maintain location access while the app is in the background, with a persistent notification informing the user.

Android Developers documentation describes the platform location requirements.

On iOS, the app must configure the appropriate Core Location background functionality. iOS can suspend ordinary background apps, so background tracking must be deliberately implemented rather than assumed.

Apple Developer Documentation describes the required iOS background-location configuration.

For Troski, I would use:

| Device        | Tracking responsibility                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Driver app    | Continuous vehicle tracking throughout active runs, with suitable higher-frequency updates while carrying confirmed passengers. |
| Passenger app | Location tracking only during the passenger's confirmed active journey.                                                         |
| Backend       | Store, compare and analyse the location events and determine completion.                                                        |

The backend, not the mobile application, must make the final completion decision.

## 7. What should we store in the backend?

I would extend the existing Booking model with automatic completion information.

For example:

```typescript
completionTracking: {
  status: {
    type: String,
    enum: [
      "tracking",
      "destination_approach",
      "dropoff_candidate",
      "verified",
      "pending_verification",
    ],
    default: "tracking",
  },

  destinationReachedAt: Date,
  vehicleStoppedAt: Date,
  passengerPresenceDetectedAt: Date,
  passengerSeparatedAt: Date,

  verifiedAt: Date,

  confidence: {
    type: String,
    enum: ["low", "medium", "high"],
  },

  verificationMethod: {
    type: String,
    enum: [
      "dual_device_location",
      "route_and_location_evidence",
      "manual_review",
    ],
  },
}
```

This is a proposed model structure. We should adapt it to your existing Booking schema rather than duplicate fields you already have.

I would also record enough location evidence to audit why a booking was automatically completed. For example, retain the relevant GPS samples, timestamps, accuracy values and the verification rule version used.

The system should not have to retain every passenger location forever. We should define a limited retention period and restrict access to this tracking information.

## 8. How does this affect automatic payment release?

This becomes much simpler once automatic completion is reliable.

The financial flow becomes:

**Passenger pays before boarding confirmation**

Provider payment is verified and accounted for.

**Driver picks up passenger**

Driver earnings remain pending.

**Troski automatically verifies drop-off**

No confirmation required from either party.

Trip completed

**Driver earnings become payable**

The appropriate amount is released in the internal ledger.

**Automatic driver payout**

The approved payout process transfers the driver's earnings.

I would still retain a short configurable financial reconciliation buffer before the external payout is initiated. The trip can be automatically marked completed immediately after reliable verification, while the payout process handles any payment-provider processing or exceptional flags.

## 9. Additional safeguard: detect early drop-offs and unexpected stops

While implementing automatic drop-off detection, I would also make Troski detect when:

- The vehicle stops significantly before the agreed destination.
- The driver deviates from the expected route.
- The passenger's device separates from the vehicle before the destination.
- The vehicle passes the destination without the passenger's device being detected there.
- The driver ends the run while some passenger bookings remain in progress.

These events should not automatically be treated as normal trip completion.

For example, if the vehicle stops halfway to Circle and the passenger's phone separates from it, Troski should detect an unexpected early drop-off. It should not release the entire driver's earnings.

This is useful for passenger protection and for investigating complaints later.

## My final recommendation

I would make automatic drop-off detection a core part of Troski, not an optional convenience.

The principle should be:

**A booking is completed when Troski's backend has sufficient independent location evidence that the passenger has reached their agreed drop-off point and separated from the vehicle.**

No driver button. No passenger confirmation. No automatic release based solely on the vehicle reaching a geofence.

There is one important implementation dependency: both devices must provide reliable location updates during the journey. We should make that clear to users and handle missing tracking evidence conservatively.

**I would implement this before completing the final payment-settlement functionality**, because it determines exactly when a passenger's booking is completed and when the driver becomes entitled to their earnings.