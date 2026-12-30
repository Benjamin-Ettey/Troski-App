/*
 * THE REFUND DESK — giving a passenger their money back.
 *
 * In plain words: when a paid trip doesn't happen, this file works out how much
 * goes back, asks Paystack to send it, and keeps asking if Paystack is down. The
 * refund only counts as done when Paystack says the money was really sent.
 */

import mongoose, { Types } from "mongoose";
import { StatusCodes } from "http-status-codes";
import Booking from "../../models/Booking";
import PaymentTransaction from "../../models/PaymentTransaction";
import type { ServiceResponse } from "../../types/response.types";
import { postTransaction } from "./ledger.service";
import { driverWalletKey, type EntryInput } from "./ledger.core";
import { round2, splitEarnings } from "./earnings";
import type { PaystackService, RefundResult } from "./paystack.service";
import { publish, bookingChannel } from "../realtime/sse";

export type RefundPaystack = Pick<
  PaystackService,
  "refund" | "getRefund" | "findRefund"
>;

export const ENDED_WITHOUT_TRIP = ["cancelled", "expired", "no_drivers"];

const LATE_CANCEL_RATE = 0.3;
// Only used for payments saved before we recorded Paystack's exact charge.
const FALLBACK_CHARGE_RATE = 0.0195;
const MAX_ATTEMPTS = 8;
const MINUTE = 60 * 1000;
const inMinutes = (n: number): Date => new Date(Date.now() + n * MINUTE);

/**
 * Who pays what when a paid trip doesn't happen:
 * - the passenger changes their mind: they cover Paystack's charge, and after
 *   the driver has arrived also a 30% late-cancellation fee;
 * - anything else (no driver, a late payment): they get everything back.
 */
export const refundBreakdown = (
  held: number,
  paystackCharge: number,
  booking: {
    driver?: unknown;
    acceptedAt?: Date | null;
    arrivedAt?: Date | null;
    cancellation?: { by?: string | null } | null;
  },
): { refund: number; charge: number; penalty: number } => {
  // No acceptedAt means they had no driver when they cancelled, which can happen
  // after paying if their driver dropped out. That isn't their fault.
  const changedMind =
    booking.cancellation?.by === "passenger" && !!booking.acceptedAt;
  const late = changedMind && !!booking.arrivedAt && !!booking.driver;
  const penalty = late ? round2(held * LATE_CANCEL_RATE) : 0;
  const charge = changedMind
    ? Math.min(paystackCharge, round2(held - penalty))
    : 0;
  return { refund: round2(held - penalty - charge), charge, penalty };
};

export const createRefundService = ({
  paystack,
}: {
  paystack: RefundPaystack;
}) => {
  /** Paystack confirmed the money was sent. */
  const finishRefund = async (id: Types.ObjectId): Promise<void> => {
    const session = await mongoose.startSession();
    let done: any = null;
    try {
      await session.withTransaction(async () => {
        done = await PaymentTransaction.findOneAndUpdate(
          { _id: id, escrowStatus: "refunding" },
          { $set: { escrowStatus: "refunded", "refund.status": "processed" } },
          { session, returnDocument: "after" },
        );
        if (!done) return;
        if (done.refund.amount > 0) {
          await postTransaction(
            {
              type: "refund",
              reference: { kind: "booking", id: String(done.booking) },
              entries: [
                {
                  account: "refunds_payable",
                  direction: "debit",
                  amount: done.refund.amount,
                },
                {
                  account: "gateway",
                  direction: "credit",
                  amount: done.refund.amount,
                },
              ],
            },
            session,
          );
        }
        await Booking.updateOne(
          { _id: done.booking },
          { $set: { paymentStatus: "refunded" } },
          { session },
        );
      });
    } finally {
      session.endSession();
    }
    if (done)
      publish(bookingChannel(String(done.booking)), "refund_completed", {
        bookingId: done.booking,
        amount: done.refund.amount,
      });
  };

  /** Try again later, or hand it to a person after too many tries. */
  const tryLater = async (tx: any, error: string): Promise<void> => {
    const giveUp = tx.refund.attempts >= MAX_ATTEMPTS;
    await PaymentTransaction.updateOne(
      { _id: tx._id, escrowStatus: "refunding" },
      {
        $set: {
          "refund.status": giveUp ? "needs_attention" : "queued",
          "refund.nextActionAt": inMinutes(Math.min(2 ** tx.refund.attempts, 60)),
          "refund.lastError": error,
        },
      },
    );
    if (giveUp)
      console.error(
        `[refunds] ${tx.reference} needs a person to look at it: ${error}`,
      );
  };

  const applyPaystackStatus = async (
    tx: any,
    result: RefundResult,
  ): Promise<void> => {
    if (result.status === "processed") return finishRefund(tx._id);
    if (result.status === "failed")
      return tryLater(tx, "Paystack could not complete the refund");

    const stuck = result.status === "needs-attention";
    await PaymentTransaction.updateOne(
      { _id: tx._id, escrowStatus: "refunding" },
      {
        $set: {
          "refund.status": stuck ? "needs_attention" : "requested",
          "refund.paystackId": result.id,
          // We normally hear from Paystack's webhook; check ourselves if not.
          "refund.nextActionAt": inMinutes(60),
        },
      },
    );
    if (stuck)
      console.error(
        `[refunds] ${tx.reference} needs a person: open it in the Paystack dashboard`,
      );
  };

  const sendRefund = async (id: Types.ObjectId): Promise<void> => {
    const tx: any = await PaymentTransaction.findOneAndUpdate(
      {
        _id: id,
        escrowStatus: "refunding",
        // "sending" and overdue means the server stopped halfway through.
        "refund.status": { $in: ["queued", "sending"] },
        "refund.nextActionAt": { $lte: new Date() },
      },
      {
        $set: { "refund.status": "sending", "refund.nextActionAt": inMinutes(5) },
        $inc: { "refund.attempts": 1 },
      },
      { returnDocument: "after" },
    );
    if (!tx) return;

    try {
      // An earlier try may have reached Paystack even though we got no answer, so
      // look before asking again. Otherwise the passenger could be paid twice.
      const existing =
        tx.refund.attempts > 1
          ? await paystack.findRefund({
              reference: tx.reference,
              since: tx.refund.requestedAt,
            })
          : null;
      const result =
        existing ??
        (await paystack.refund({
          reference: tx.reference,
          amount: tx.refund.amount,
        }));
      await applyPaystackStatus(tx, result);
    } catch (err) {
      await tryLater(tx, (err as Error).message);
    }
  };

  /** Ask Paystack how a refund is going. Used by the webhook and the sweep. */
  const refreshRefund = async (reference: string): Promise<void> => {
    const tx: any = await PaymentTransaction.findOne({
      reference,
      escrowStatus: "refunding",
    });
    if (!tx?.refund) return;
    const result = tx.refund.paystackId
      ? await paystack.getRefund(tx.refund.paystackId)
      : await paystack.findRefund({ reference, since: tx.refund.requestedAt });
    if (result) await applyPaystackStatus(tx, result);
  };

  /** Give back the money held for a booking that ended without a trip. */
  const refundForBooking = async (
    bookingId: string,
  ): Promise<ServiceResponse> => {
    const session = await mongoose.startSession();
    let tx: any = null;
    try {
      await session.withTransaction(async () => {
        tx = null;
        const booking = await Booking.findById(bookingId).session(session);
        if (!booking || !ENDED_WITHOUT_TRIP.includes(booking.status as string))
          return;
        const held = await PaymentTransaction.findOne({
          booking: bookingId,
          escrowStatus: "held",
        }).session(session);
        if (!held) return;

        const amount = held.amount as number;
        const { refund, charge, penalty } = refundBreakdown(
          amount,
          held.paystack?.fees ?? round2(amount * FALLBACK_CHARGE_RATE),
          booking,
        );
        tx = await PaymentTransaction.findOneAndUpdate(
          { _id: held._id, escrowStatus: "held" },
          {
            $set: {
              escrowStatus: "refunding",
              refund: {
                amount: refund,
                charge,
                penalty,
                status: "queued",
                attempts: 0,
                requestedAt: new Date(),
                nextActionAt: new Date(),
              },
            },
          },
          { session, returnDocument: "after" },
        );
        if (!tx) return;

        const entries: EntryInput[] = [
          { account: "escrow", direction: "debit", amount },
          { account: "refunds_payable", direction: "credit", amount: refund },
          // Paystack already took its charge out of our balance.
          { account: "gateway", direction: "credit", amount: charge },
        ];
        if (penalty > 0) {
          const { driverShare, platformShare } = splitEarnings(
            penalty,
            booking.pickup?.zoneId as string,
            booking.destination?.zoneId as string,
            booking.distanceKm as number,
            booking.seatsRequested as number,
          );
          entries.push(
            {
              account: driverWalletKey(String(booking.driver)),
              direction: "credit",
              amount: driverShare,
            },
            {
              account: "platform_revenue",
              direction: "credit",
              amount: platformShare,
            },
          );
        }
        await postTransaction(
          {
            type: penalty > 0 ? "penalty" : "refund",
            reference: { kind: "booking", id: bookingId },
            entries: entries.filter((e) => e.amount > 0),
          },
          session,
        );
        await Booking.updateOne(
          { _id: bookingId },
          { $set: { paymentStatus: "refunding" } },
          { session },
        );
      });
    } finally {
      session.endSession();
    }

    if (!tx)
      return { status: StatusCodes.OK, message: "No held funds to refund" };

    const { amount, charge, penalty } = tx.refund;
    publish(bookingChannel(bookingId), "refund_started", {
      bookingId,
      amount,
      charge,
      penalty,
    });
    if (amount > 0) await sendRefund(tx._id);
    else await finishRefund(tx._id);

    return {
      status: StatusCodes.OK,
      message: "Refund started",
      data: { reference: tx.reference, amount, charge, penalty },
    };
  };

  /** Retry refunds that are due, and check on ones we've heard nothing about. */
  const processDueRefunds = async (): Promise<void> => {
    const due = await PaymentTransaction.find({
      escrowStatus: "refunding",
      "refund.status": { $in: ["queued", "sending", "requested"] },
      "refund.nextActionAt": { $lte: new Date() },
    });
    for (const tx of due) {
      try {
        if (tx.refund?.status === "requested") await refreshRefund(tx.reference);
        else await sendRefund(tx._id);
      } catch (err) {
        console.error(`[refunds] ${tx.reference} check failed`, err);
      }
    }
  };

  return { refundForBooking, refreshRefund, processDueRefunds };
};
