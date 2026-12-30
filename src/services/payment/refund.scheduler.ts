import cron from "node-cron";
import { paymentService } from "./payment.service";
import { runSingleton } from "../scheduler/leaderLock";

const LOCK_TTL_MS = 5 * 60 * 1000;
let started = false;

/** Every minute: retry refunds and settle money left behind by ended trips. */
export const startRefundScheduler = (): void => {
  if (started) return;
  cron.schedule(
    "* * * * *",
    async () => {
      try {
        await runSingleton("refunds", LOCK_TTL_MS, paymentService.settleMoney);
      } catch (err) {
        console.error("[refunds] sweep failed", err);
      }
    },
    { noOverlap: true },
  );
  started = true;
  console.log("[refunds] scheduler started (every minute)");
};
