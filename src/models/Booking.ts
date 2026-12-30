import mongoose from "mongoose";

const LocationSchema = new mongoose.Schema(
  {
    town: { type: String, trim: true },
    zoneId: { type: String },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
  },
  { _id: false },
);

const BookingSchema = new mongoose.Schema(
  {
    passenger: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DriverProfile",
      default: null,
    },

    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vehicle",
      default: null,
    },

    run: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DriverRun",
      default: null,
      index: true,
    },

    // When we started looking for a driver, again if one drops out.
    requestedAt: { type: Date, default: Date.now },

    // When the current driver was offered this trip; they have 30s to answer.
    offeredAt: { type: Date },

    // Drivers who said no or didn't answer, so we don't offer it to them again.
    // Hidden by default so passengers never receive it.
    declinedBy: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "DriverProfile" }],
      select: false,
    },

    pickup: { type: LocationSchema, required: true },
    destination: { type: LocationSchema, required: true },

    pickupPoint: {
      name: { type: String },
      latitude: { type: Number },
      longitude: { type: Number },
    },
    etaMinutes: { type: Number, default: null }, // van arrival at the pickup point
    walkMinutes: { type: Number, default: null }, // passenger walk time to the point
    waitMinutes: { type: Number, default: null }, // expected wait at the stop

    pickupAlertSent: { type: Boolean, default: false },

    distanceKm: { type: Number, required: true },

    seatsRequested: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },

    // Snapshot of the fare at request time. fareFinal is set on completion.
    fareEstimate: { type: Number, required: true },
    fareFinal: { type: Number, default: null },

    status: {
      type: String,
      enum: [
        "requested",
        "accepted",
        "arrived",
        "in_progress",
        "completed",
        "cancelled",
        "expired",
        "no_drivers",
      ],
      default: "requested",
      index: true,
    },

    paymentMethod: {
      type: String,
      enum: ["momo"],
      default: "momo",
    },

    paymentStatus: {
      type: String,
      enum: [
        "pending",
        "escrow_held",
        "released",
        "refunding",
        "refunded",
        "failed",
      ],
      default: "pending",
    },

    cancellation: {
      by: { type: String, enum: ["passenger", "driver", "system"] },
      reason: { type: String, trim: true },
      at: { type: Date },
    },

    // Lifecycle timestamps for analytics and dispute resolution.
    acceptedAt: { type: Date },
    arrivedAt: { type: Date },
    startedAt: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

// Drivers poll for open requests by zone; passengers/drivers list their own trips.
BookingSchema.index({ status: 1, "pickup.zoneId": 1, "destination.zoneId": 1 });
BookingSchema.index({ passenger: 1, createdAt: -1 });
BookingSchema.index({ driver: 1, createdAt: -1 });

export default mongoose.model("Booking", BookingSchema);
