import crypto from "crypto";
import mongoose, { Types } from "mongoose";
import { StatusCodes } from "http-status-codes";
import Booking from "../../models/Booking";
import User from "../../models/User";
import PaymentTransaction from "../../models/PaymentTransaction";
import WebhookEvent from "../../models/WebhookEvent";
import { ServiceResponse } from "../../types/response.types";
import { postTransaction } from "./ledger.service";
import { driverWalletKey } from "./ledger.core";
import { splitEarnings } from "./earnings";
import { createRefundService, ENDED_WITHOUT_TRIP } from "./refund.service";
import { paystackService, type PaystackService } from "./paystack.service";
import { publish, bookingChannel } from "../realtime/sse";

export { splitEarnings };

export type PaymentPaystack = Pick<
  PaystackService,
  | "initializeTransaction"
  | "verifyTransaction"
  | "refund"
  | "getRefund"
  | "findRefund"
  | "verifyWebhookSignature"
>;

const CHARGEABLE_BOOKING_STATUSES = ["accepted", "arrived"];
const newReference = (): string =>
  `troski_${crypto.randomBytes(10).toString("hex")}`;
const channelToMethod = (
  channel: string | null,
): "momo" | "card" | undefined => {
  if (channel === "mobile_money") return "momo";
  if (channel === "card") return "card";
  return undefined;
};

export const createPaymentService = (deps: { paystack: PaymentPaystack }) => {
  const { paystack } = deps;
  const { refundForBooking, refreshRefund, processDueRefunds } =
    createRefundService({ paystack });

  const initializeCharge = async (
    passengerId: Types.ObjectId,
    bookingId: string,
  ): Promise<ServiceResponse> => {
    const booking = await Booking.findById(bookingId);
    if (!booking)
      return { status: StatusCodes.NOT_FOUND, message: "Booking not found" };
    if (String(booking.passenger) !== String(passengerId))
      return {
        status: StatusCodes.FORBIDDEN,
        message: "You cannot pay for a booking that is not yours",
      };
    if (booking.paymentStatus === "escrow_held")
      return {
        status: StatusCodes.CONFLICT,
        message: "This booking is already paid for",
      };

    if (!CHARGEABLE_BOOKING_STATUSES.includes(booking.status as string)) {
      return {
        status: StatusCodes.BAD_REQUEST,
        message: `A booking that is '${booking.status}' cannot be paid for`,
      };
    }


    const amount = booking.fareEstimate as number;
    if (!amount || amount <= 0)
      return {
        status: StatusCodes.BAD_REQUEST,
        message: "Booking has no payable fare",
      };

    const user = await User.findById(passengerId).select("email");
    if (!user?.email)
      return {
        status: StatusCodes.BAD_REQUEST,
        message: "Passenger has no email for payment receipts",
      };

    const activeTransaction = await PaymentTransaction.findOne({
      booking: booking._id,
      status: { $in: ["pending", "success"] },
      escrowStatus: { $ne: "refunded" },
    });

    if (activeTransaction) {
      return {
        status: StatusCodes.CONFLICT,
        message: "An active payment process already exists for this booking",
        data: {
          reference: activeTransaction.reference,
          status: activeTransaction.status,
        },
      };
    }

    const reference = newReference();
    const init = await paystack.initializeTransaction({
      email: user.email,
      amount,
      reference,
      channels: ["mobile_money", "card"],
      metadata: {
        bookingId: String(booking._id),
        passengerId: String(passengerId),
      },
    });

    await PaymentTransaction.create({
      passenger: passengerId,
      booking: booking._id,
      amount,
      reference,
      status: "pending",
      escrowStatus: "none",
    });

    return {
      status: StatusCodes.OK,
      message: "Payment initialized",
      data: {
        authorizationUrl: init.authorizationUrl,
        accessCode: init.accessCode,
        reference,
        amount,
      },
    };
  };

  const applyChargeSuccessByReference = async (
    reference: string,
  ): Promise<ServiceResponse> => {
    const tx = await PaymentTransaction.findOne({ reference });
    if (!tx)
      return { status: StatusCodes.NOT_FOUND, message: "Payment not found" };
    if (tx.escrowStatus === "held")
      return {
        status: StatusCodes.OK,
        message: "Payment already held",
        data: { reference, escrowStatus: "held" },
      };

    const claimed = await PaymentTransaction.findOneAndUpdate(
      { reference, escrowStatus: "none" },
      { $set: { escrowStatus: "processing" } },
      { returnDocument: "after" },
    );
    if (!claimed)
      return {
        status: StatusCodes.OK,
        message: "Payment processing",
        data: { reference, escrowStatus: tx.escrowStatus },
      };

    const verify = await paystack.verifyTransaction(reference);

    if (verify.status !== "success") {
      await PaymentTransaction.updateOne(
        { _id: claimed._id },
        { $set: { status: verify.status, escrowStatus: "none" } },
      );
      return {
        status: StatusCodes.PAYMENT_REQUIRED,
        message: `Payment not completed (${verify.status})`,
      };
    }
    if (Math.abs(verify.amount - (claimed.amount as number)) > 0.005) {
      await PaymentTransaction.updateOne(
        { _id: claimed._id },
        { $set: { status: "success", escrowStatus: "none" } },
      );
      return {
        status: StatusCodes.BAD_REQUEST,
        message: "Paid amount does not match the booking fare",
      };
    }

    // Read inside the transaction below: the booking may have been cancelled while
    // we were waiting for Paystack, and then this money must go back.
    let bookingStatus: string | undefined;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const posting = await postTransaction(
          {
            type: "charge",
            reference: { kind: "booking", id: String(claimed.booking) },
            entries: [
              {
                account: "gateway",
                direction: "debit",
                amount: claimed.amount as number,
              },
              {
                account: "escrow",
                direction: "credit",
                amount: claimed.amount as number,
              },
            ],
          },
          session,
        );

        await PaymentTransaction.updateOne(
          { _id: claimed._id },
          {
            $set: {
              status: "success",
              escrowStatus: "held",
              method: channelToMethod(verify.channel),
              ledgerPostingId: posting.postingId,
              paystack: {
                channel: verify.channel,
                gatewayResponse: verify.gatewayResponse,
                paidAt: verify.paidAt,
                customerEmail: verify.customerEmail,
                fees: verify.fees ?? undefined,
              },
            },
          },
          { session },
        );

        const paid = await Booking.findOneAndUpdate(
          { _id: claimed.booking },
          { $set: { paymentStatus: "escrow_held" } },
          { session, returnDocument: "after" },
        );
        bookingStatus = paid?.status;
      });
    } catch (err) {
      await PaymentTransaction.updateOne(
        { _id: claimed._id, escrowStatus: "processing" },
        { $set: { escrowStatus: "none" } },
      );
      throw err;
    } finally {
      session.endSession();
    }

    if (bookingStatus && ENDED_WITHOUT_TRIP.includes(bookingStatus)) {
      console.warn(
        `Late payment detected for ${bookingStatus} booking ${claimed.booking}. Triggering auto-refund.`,
      );
      await refundForBooking(String(claimed.booking));

      return {
        status: StatusCodes.OK,
        message: `Payment received but booking was already ${bookingStatus}. A refund has been automatically initiated.`,
        data: { reference, escrowStatus: "refunding", amount: claimed.amount },
      };
    }

    // NOTIFY: Broadcast the unlock event to trigger a data refetch on the client
    if (claimed.booking) {
      publish(bookingChannel(String(claimed.booking)), "ride_unlocked", {
        bookingId: claimed.booking,
      });
    }

    return {
      status: StatusCodes.OK,
      message: "Payment received and held in escrow",
      data: { reference, escrowStatus: "held", amount: claimed.amount },
    };
  };

  /** The passenger may have paid without us hearing yet, so ask Paystack. */
  const checkPendingPayment = async (bookingId: string): Promise<void> => {
    const tx = await PaymentTransaction.findOne({
      booking: bookingId,
      status: "pending",
      escrowStatus: "none",
    }).sort({ createdAt: -1 });
    if (tx) await applyChargeSuccessByReference(tx.reference);
  };

  // A booking can have several payment attempts (a failed one, then one that
  // worked). Use the one holding the money, or else the latest.
  const findPaymentToSettle = async (bookingId: string) =>
    (await PaymentTransaction.findOne({
      booking: bookingId,
      escrowStatus: "held",
    })) ??
    PaymentTransaction.findOne({ booking: bookingId }).sort({ createdAt: -1 });

  const releaseEscrowForBooking = async (
    bookingId: string,
  ): Promise<ServiceResponse> => {
    const tx = await findPaymentToSettle(bookingId);
    if (!tx)
      return {
        status: StatusCodes.OK,
        message: "No escrowed payment to release",
      };
    if (tx.escrowStatus === "released")
      return {
        status: StatusCodes.OK,
        message: "Payment already released",
        data: { reference: tx.reference, escrowStatus: "released" },
      };
    if (tx.escrowStatus !== "held")
      return {
        status: StatusCodes.CONFLICT,
        message: `Cannot release funds from state '${tx.escrowStatus}'`,
      };

    const booking = await Booking.findById(bookingId);
    if (!booking?.driver)
      return {
        status: StatusCodes.BAD_REQUEST,
        message: "Cannot release: booking has no assigned driver",
      };

    const claimed = await PaymentTransaction.findOneAndUpdate(
      { _id: tx._id, escrowStatus: "held" },
      { $set: { escrowStatus: "releasing" } },
      { returnDocument: "after" },
    );
    if (!claimed)
      return {
        status: StatusCodes.OK,
        message: "Release already in progress",
        data: { reference: tx.reference },
      };

    const held = claimed.amount as number;
    const { driverShare, platformShare } = splitEarnings(
      held,
      booking.pickup?.zoneId as string,
      booking.destination?.zoneId as string,
      booking.distanceKm as number,
      booking.seatsRequested as number,
    );
    const walletKey = driverWalletKey(String(booking.driver));

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await postTransaction(
          {
            type: "release",
            reference: { kind: "booking", id: bookingId },
            entries: [
              { account: "escrow", direction: "debit", amount: held },
              { account: walletKey, direction: "credit", amount: driverShare },
              {
                account: "platform_revenue",
                direction: "credit",
                amount: platformShare,
              },
            ],
          },
          session,
        );

        await PaymentTransaction.updateOne(
          { _id: claimed._id },
          { $set: { escrowStatus: "released" } },
          { session },
        );
        await Booking.updateOne(
          { _id: bookingId },
          { $set: { paymentStatus: "released" } },
          { session },
        );
      });
    } catch (err) {
      await PaymentTransaction.updateOne(
        { _id: claimed._id, escrowStatus: "releasing" },
        { $set: { escrowStatus: "held" } },
      );
      throw err;
    } finally {
      session.endSession();
    }

    return {
      status: StatusCodes.OK,
      message: "Funds released to driver wallet",
      data: {
        reference: claimed.reference,
        driverShare,
        platformShare,
        walletKey,
      },
    };
  };

  /**
   * The safety net, run every minute: money still held for a trip that is over
   * (say the server stopped halfway) goes to the driver or back to the passenger.
   */
  const settleMoney = async (): Promise<void> => {
    const held = await PaymentTransaction.find({
      escrowStatus: "held",
    }).populate<{ booking: { _id: Types.ObjectId; status: string } | null }>(
      "booking",
      "status",
    );
    for (const { booking } of held) {
      if (!booking) continue;
      const id = String(booking._id);
      try {
        if (booking.status === "completed") await releaseEscrowForBooking(id);
        else if (ENDED_WITHOUT_TRIP.includes(booking.status))
          await refundForBooking(id);
      } catch (err) {
        console.error(`[payments] could not settle booking ${id}`, err);
      }
    }
    await processDueRefunds();
  };

  const verifyAndApply = async (
    passengerId: Types.ObjectId,
    reference: string,
  ): Promise<ServiceResponse> => {
    const tx = await PaymentTransaction.findOne({ reference });
    if (!tx)
      return { status: StatusCodes.NOT_FOUND, message: "Payment not found" };
    if (String(tx.passenger) !== String(passengerId))
      return {
        status: StatusCodes.FORBIDDEN,
        message: "This payment is not yours",
      };
    return applyChargeSuccessByReference(reference);
  };

  const handleWebhook = async (
    rawBody: Buffer | string,
    signature: string | undefined,
  ): Promise<{ ok: boolean; status: number }> => {
    if (!paystack.verifyWebhookSignature(rawBody, signature))
      return { ok: false, status: StatusCodes.UNAUTHORIZED };

    let event: any;
    try {
      event = JSON.parse(
        typeof rawBody === "string" ? rawBody : rawBody.toString("utf8"),
      );
    } catch {
      return { ok: false, status: StatusCodes.BAD_REQUEST };
    }

    const dedupeKey = signature as string;
    const existing = await WebhookEvent.findOne({ dedupeKey });
    if (existing?.processed) return { ok: true, status: StatusCodes.OK };

    if (event?.event === "charge.success" && event?.data?.reference) {
      await applyChargeSuccessByReference(event.data.reference);
    } else if (event?.event?.startsWith("refund.")) {
      const reference =
        event.data?.transaction_reference ?? event.data?.transaction?.reference;
      if (reference) await refreshRefund(reference);
    }

    await WebhookEvent.updateOne(
      { dedupeKey },
      {
        $set: {
          provider: "paystack",
          event: event?.event,
          reference: event?.data?.reference,
          processed: true,
          processedAt: new Date(),
        },
      },
      { upsert: true },
    );
    return { ok: true, status: StatusCodes.OK };
  };

  return {
    initializeCharge,
    applyChargeSuccessByReference,
    releaseEscrowForBooking,
    refundForBooking,
    checkPendingPayment,
    settleMoney,
    verifyAndApply,
    handleWebhook,
  };
};

export type PaymentService = ReturnType<typeof createPaymentService>;

export const paymentService = createPaymentService({
  paystack: paystackService,
});
