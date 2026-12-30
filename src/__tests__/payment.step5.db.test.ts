import { StatusCodes } from "http-status-codes";
import User from "../models/User";
import DriverProfile from "../models/DriverProfile";
import Booking from "../models/Booking";
import PaymentTransaction from "../models/PaymentTransaction";
import {
  createPaymentService,
  type PaymentPaystack,
} from "../services/payment/payment.service";
import { getBalance } from "../services/payment/ledger.service";
import { driverWalletKey } from "../services/payment/ledger.core";
import { connectTestDb, clearDb, closeTestDb } from "./helpers/db";

// Fake Paystack that records refund calls. `refund` and `status` can be changed
// by a test to make requests fail or to move a refund along.
const makePaystack = () => {
  const refundCalls: Array<{ reference: string; amount?: number }> = [];
  const state = { status: "pending", down: false, answerLost: false };
  const paystack: PaymentPaystack = {
    initializeTransaction: async ({ reference }) => ({
      authorizationUrl: `https://checkout.test/${reference}`,
      accessCode: "ACCESS",
      reference,
    }),
    verifyTransaction: async (reference) => ({
      reference,
      status: "success",
      amount: 7,
      fees: 0.14,
      currency: "GHS",
      channel: "mobile_money",
      paidAt: "2026-09-28T10:00:00Z",
      gatewayResponse: "Approved",
      customerEmail: "rider@example.com",
    }),
    refund: async ({ reference, amount }) => {
      if (state.down) throw new Error("Paystack is down");
      refundCalls.push({ reference, amount });
      if (state.answerLost) throw new Error("timed out");
      return { id: refundCalls.length, status: state.status, reference };
    },
    getRefund: async (id) => ({ id, status: state.status, reference: "" }),
    findRefund: async ({ reference }) =>
      refundCalls.length && state.status !== "failed"
        ? { id: refundCalls.length, status: state.status, reference }
        : null,
    verifyWebhookSignature: () => true,
  };
  return { paystack, refundCalls, state };
};

let passengerId: any;
let driverProfileId: any;
let bookingId: any;

beforeAll(async () => {
  await connectTestDb();
});
afterAll(async () => {
  await closeTestDb();
});
afterEach(async () => {
  await clearDb();
});

beforeEach(async () => {
  const passenger = await User.create({
    name: "Ama Rider", email: "rider@example.com", phoneNumber: "+233240000001",
    role: "passenger", pinHash: "1234", phoneVerified: true,
  });
  passengerId = passenger._id;

  const driverUser = await User.create({
    name: "Kofi Driver", email: "driver@example.com", phoneNumber: "+233240000002",
    role: "driver", pinHash: "1234", phoneVerified: true,
  });
  const profile = await DriverProfile.create({
    user: driverUser._id,
    verificationStatus: "approved",
  });
  driverProfileId = profile._id;

  const booking = await Booking.create({
    passenger: passenger._id,
    driver: profile._id,
    pickup: { town: "Accra CBD", zoneId: "ACCRA_CBD", latitude: 5.55, longitude: -0.2 },
    destination: { town: "North Accra", zoneId: "NORTH_ACC", latitude: 5.65, longitude: -0.17 },
    distanceKm: 12,
    seatsRequested: 1,
    fareEstimate: 7,
    status: "accepted",
  });
  bookingId = booking._id;
});

const chargeToEscrow = async (svc: ReturnType<typeof createPaymentService>) => {
  const init = await svc.initializeCharge(passengerId, String(bookingId));
  await svc.applyChargeSuccessByReference(init.data.reference);
};

// The passenger's first payment fails (wrong PIN, low balance) and the second works.
const failThenPay = async () => {
  const { paystack, refundCalls, state } = makePaystack();
  let attempts = 0;
  const svc = createPaymentService({
    paystack: {
      ...paystack,
      verifyTransaction: async (reference) => ({
        ...(await paystack.verifyTransaction(reference)),
        status: ++attempts === 1 ? "failed" : "success",
      }),
    },
  });
  await chargeToEscrow(svc);
  await chargeToEscrow(svc);
  const paid = await PaymentTransaction.findOne({ booking: bookingId, status: "success" });
  expect(await PaymentTransaction.countDocuments({ booking: bookingId })).toBe(2);
  expect(await getBalance("escrow")).toBe(7);
  return { svc, refundCalls, state, paidReference: paid!.reference };
};

const endBooking = (fields: Record<string, unknown>) =>
  Booking.updateOne({ _id: bookingId }, { $set: fields });
const passengerCancels = (extra = {}) =>
  endBooking({
    status: "cancelled",
    acceptedAt: new Date(),
    cancellation: { by: "passenger", at: new Date() },
    ...extra,
  });
const payment = () =>
  PaymentTransaction.findOne({ booking: bookingId, status: "success" });
const paymentStatus = async () =>
  (await Booking.findById(bookingId))?.paymentStatus;
// Pretend the waiting time before the next try has passed.
const makeDue = () =>
  PaymentTransaction.updateMany({}, { $set: { "refund.nextActionAt": new Date(0) } });
const webhook = (svc: any, reference: string, event = "refund.processed") =>
  svc.handleWebhook(
    JSON.stringify({ event, data: { transaction_reference: reference } }),
    `sig-${event}-${Math.random()}`,
  );
const paidService = async () => {
  const fake = makePaystack();
  const svc = createPaymentService({ paystack: fake.paystack });
  await chargeToEscrow(svc);
  return { svc, ...fake };
};

describe("Payments Step 5 — who pays what", () => {
  it("passenger changes their mind: refunded minus Paystack's charge", async () => {
    const { svc, refundCalls } = await paidService();
    await passengerCancels();
    const res = await svc.refundForBooking(String(bookingId));
    expect(res.data).toMatchObject({ amount: 6.86, charge: 0.14, penalty: 0 });
    expect(refundCalls[0].amount).toBe(6.86);
  });

  it("no driver found: refunded in full", async () => {
    const { svc, refundCalls } = await paidService();
    await endBooking({ status: "no_drivers" });
    await svc.refundForBooking(String(bookingId));
    expect(refundCalls[0].amount).toBe(7);
  });

  it("cancels after the driver arrived: 30% fee and the charge are kept", async () => {
    const { svc, state } = await paidService();
    await passengerCancels({ arrivedAt: new Date() });
    const res = await svc.refundForBooking(String(bookingId));
    expect(res.data).toMatchObject({ amount: 4.76, charge: 0.14, penalty: 2.1 });

    const driver = await getBalance(driverWalletKey(String(driverProfileId)));
    const troski = await getBalance("platform_revenue");
    expect(driver + troski).toBeCloseTo(2.1, 2);

    // What's left at Paystack is exactly what the driver and Troski are owed.
    state.status = "processed";
    await webhook(svc, (await payment())!.reference);
    expect(await getBalance("gateway")).toBeCloseTo(2.1, 2);
  });
});

describe("Payments Step 5 — sending the refund", () => {
  it("is only done once Paystack confirms, and happens once", async () => {
    const { svc, refundCalls, state } = await paidService();
    await passengerCancels();
    await Promise.all([
      svc.refundForBooking(String(bookingId)),
      svc.refundForBooking(String(bookingId)),
    ]);
    expect(refundCalls).toHaveLength(1);
    expect(await paymentStatus()).toBe("refunding");
    expect(await getBalance("escrow")).toBe(0);
    expect(await getBalance("refunds_payable")).toBe(6.86);

    // "Processing" isn't "done".
    state.status = "processing";
    const { reference } = (await payment())!;
    await webhook(svc, reference, "refund.processing");
    expect(await paymentStatus()).toBe("refunding");

    state.status = "processed";
    await webhook(svc, reference);
    await webhook(svc, reference);
    expect(await paymentStatus()).toBe("refunded");
    expect((await payment())?.escrowStatus).toBe("refunded");
    expect(await getBalance("refunds_payable")).toBe(0);
    expect(await getBalance("gateway")).toBe(0);
  });

  it("tries again when Paystack is down", async () => {
    const { svc, refundCalls, state } = await paidService();
    state.down = true;
    await endBooking({ status: "no_drivers" });
    await svc.refundForBooking(String(bookingId));
    expect((await payment())?.refund?.status).toBe("queued");

    state.down = false;
    await svc.settleMoney(); // too soon
    expect(refundCalls).toHaveLength(0);
    await makeDue();
    await svc.settleMoney();
    expect(refundCalls).toHaveLength(1);
    expect((await payment())?.refund?.status).toBe("requested");
  });

  it("doesn't refund twice when Paystack's answer got lost", async () => {
    const { svc, refundCalls, state } = await paidService();
    state.answerLost = true;
    await passengerCancels({ arrivedAt: new Date() });
    await svc.refundForBooking(String(bookingId));
    state.answerLost = false;
    await makeDue();
    await svc.settleMoney();
    expect(refundCalls).toHaveLength(1);
    expect((await payment())?.refund?.status).toBe("requested");
  });

  it("asks Paystack itself when no confirmation arrives", async () => {
    const { svc, state } = await paidService();
    await endBooking({ status: "expired" });
    await svc.refundForBooking(String(bookingId));
    state.status = "processed";
    await makeDue();
    await svc.settleMoney();
    expect(await paymentStatus()).toBe("refunded");
  });

  it("asks again after a failed refund, then hands it to a person", async () => {
    const { svc, refundCalls, state } = await paidService();
    state.status = "failed";
    await endBooking({ status: "no_drivers" });
    await svc.refundForBooking(String(bookingId));
    for (let i = 0; i < 10; i++) {
      await makeDue();
      await svc.settleMoney();
    }
    expect(refundCalls).toHaveLength(8);
    expect((await payment())?.refund?.status).toBe("needs_attention");
    // The money is still recorded as owed to the passenger.
    expect(await getBalance("refunds_payable")).toBe(7);
  });

  it("picks up a refund that was never started", async () => {
    const { svc, refundCalls } = await paidService();
    await endBooking({ status: "expired" });
    await svc.settleMoney();
    expect(refundCalls).toHaveLength(1);
  });

  it("refunds the payment that worked when an earlier one failed", async () => {
    const { svc, refundCalls, paidReference } = await failThenPay();
    await endBooking({ status: "no_drivers" });
    await svc.refundForBooking(String(bookingId));
    expect(refundCalls).toEqual([{ reference: paidReference, amount: 7 }]);
  });
});

describe("Payments Step 5 — when there is nothing to refund", () => {
  it("does nothing without a payment", async () => {
    const { paystack, refundCalls } = makePaystack();
    const svc = createPaymentService({ paystack });
    await endBooking({ status: "no_drivers" });
    await svc.refundForBooking(String(bookingId));
    expect(refundCalls).toHaveLength(0);
  });

  it("never refunds a trip that is still going ahead", async () => {
    const { svc, refundCalls } = await paidService();
    await svc.refundForBooking(String(bookingId));
    expect(refundCalls).toHaveLength(0);
    expect(await paymentStatus()).toBe("escrow_held");
  });

  it("never refunds after the driver has been paid", async () => {
    const { svc, refundCalls } = await paidService();
    await svc.releaseEscrowForBooking(String(bookingId));
    await endBooking({ status: "cancelled" });
    await svc.refundForBooking(String(bookingId));
    expect(refundCalls).toHaveLength(0);
  });
});
