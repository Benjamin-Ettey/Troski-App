import { z } from "zod";

export const estimateFareSchema = z.object({
  pickupLatitude: z.coerce.number().min(-90).max(90, "Invalid pickup latitude"),
  pickupLongitude: z.coerce
    .number()
    .min(-180)
    .max(180, "Invalid pickup longitude"),
  dropoffLatitude: z.coerce
    .number()
    .min(-90)
    .max(90, "Invalid dropoff latitude"),
  dropoffLongitude: z.coerce
    .number()
    .min(-180)
    .max(180, "Invalid dropoff longitude"),
  seats: z.coerce.number().int().min(1).max(6).default(1),
});

export const matchRideSchema = z
  .object({
    pickupLat: z.coerce.number().min(-90).max(90),
    pickupLng: z.coerce.number().min(-180).max(180),
    // Destination is required — the dropped-pin coordinates the passenger is heading to.
    destLat: z.coerce.number().min(-90).max(90),
    destLng: z.coerce.number().min(-180).max(180),
    // Seats is optional — if the passenger doesn't say, we assume just them (1).
    seats: z.coerce.number().int().min(1).max(6).default(1),
    // All bookings are mobile-money (momo) now — there's no cash option.
  });

export const updateBookingStatusSchema = z.object({
  status: z.enum(["arrived", "in_progress", "completed"]),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(300, "Reason is too long").optional(),
});
