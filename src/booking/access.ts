/*
 * THE CURTAIN — who may see the driver before the trip.
 *
 * In plain words: until a passenger has paid, we don't show them who the driver
 * is or where the trotro is. Every place that could reveal those details asks
 * this file first.
 */

import type { PaymentStatus } from "../types/booking.types";

export const PAID_STATUSES: PaymentStatus[] = ["escrow_held", "released"];

/** Paid = the money is being held for the trip, or was paid out when it ended. */
export const isPaid = (booking: { paymentStatus?: string | null }): boolean =>
  PAID_STATUSES.includes(booking.paymentStatus as PaymentStatus);

/** Paid, and a driver has accepted (not true while we look for a new driver). */
export const canAccessRideDetails = (booking: {
  paymentStatus?: string | null;
  status?: string | null;
}): boolean => isPaid(booking) && booking.status !== "requested";
