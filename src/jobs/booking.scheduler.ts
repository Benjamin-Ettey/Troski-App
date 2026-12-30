import cron from "node-cron";
import {
  expireStaleRequests,
  expireUnansweredOffers,
  expireUnpaidBookings,
} from "../booking/booking.service";
import { endStaleRuns } from "../services/driver/run.service";
import { runSingleton } from "../services/scheduler/leaderLock";

const LOCK_TTL_MS = 60 * 1000; // 1 minute
const OFFER_CHECK_SCHEDULE = "*/5 * * * * *"; // every 5 seconds

let started = false;
let running = false;

export const startBookingScheduler = (): void => {
  if (started) return;
  const schedule = process.env.BOOKING_EXPIRY_CRON || "* * * * *"; // Run every minute

  if (!cron.validate(schedule)) {
    console.error(
      `[booking] invalid BOOKING_EXPIRY_CRON "${schedule}" — scheduler off`,
    );
    return;
  }

  cron.schedule(schedule, async () => {
    if (running) return;
    running = true;
    try {
      // Prevents multiple pods/instances from expiring bookings simultaneously
      await runSingleton("booking-stale-expiry", LOCK_TTL_MS, async () => {
        await endStaleRuns();
        await expireStaleRequests();
        await expireUnpaidBookings();
      });
    } catch (err) {
      console.error("[booking] stale request expiry failed", err);
    } finally {
      running = false;
    }
  });

  // No leader lock needed: each hand-over is a single database step that only one
  // instance can win.
  cron.schedule(
    OFFER_CHECK_SCHEDULE,
    async () => {
      try {
        await expireUnansweredOffers();
      } catch (err) {
        console.error("[booking] unanswered offer check failed", err);
      }
    },
    { noOverlap: true },
  );

  started = true;
  console.log(`[booking] stale request expiry scheduler started (${schedule})`);
};
