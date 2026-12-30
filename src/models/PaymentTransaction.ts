import mongoose from "mongoose";

const PaymentTransactionSchema = new mongoose.Schema(
  {
    passenger: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
    },

    amount: {
      type: Number,
      required: true,
    },

    currency: {
      type: String,
      default: "GHS",
    },

    // Our reference, also sent to Paystack; the join key across systems.
    reference: {
      type: String,
      required: true,
      unique: true,
    },

    method: {
      type: String,
      enum: ["momo", "card"],
    },

    // Paystack's view of the payment.
    status: {
      type: String,
      enum: ["pending", "success", "failed", "abandoned"],
      default: "pending",
    },

    // Our escrow lifecycle for these funds.
    escrowStatus: {
      type: String,
      enum: [
        "none",
        "processing",
        "held",
        "releasing",
        "released",
        "refunding",
        "refunded",
      ],
      default: "none",
    },

    paystack: {
      channel: { type: String },
      gatewayResponse: { type: String },
      paidAt: { type: String },
      customerEmail: { type: String },
      fees: { type: Number }, // what Paystack charged us, in GHS
    },

    // Set once the money has to go back to the passenger.
    refund: {
      type: new mongoose.Schema(
        {
          amount: { type: Number, required: true }, // what the passenger gets
          charge: { type: Number, default: 0 }, // Paystack's charge, if they cover it
          penalty: { type: Number, default: 0 }, // late-cancellation fee
          status: {
            type: String,
            enum: [
              "queued", // waiting to be sent to Paystack
              "sending",
              "requested", // Paystack has it, not confirmed yet
              "processed", // Paystack sent the money
              "needs_attention", // a person has to sort it out
            ],
          },
          paystackId: { type: Number },
          attempts: { type: Number, default: 0 },
          requestedAt: { type: Date },
          nextActionAt: { type: Date },
          lastError: { type: String },
        },
        { _id: false },
      ),
    },

    // Links to the ledger posting that placed these funds into escrow.
    ledgerPostingId: {
      type: mongoose.Schema.Types.ObjectId,
    },
  },
  { timestamps: true },
);

PaymentTransactionSchema.index({ booking: 1 });
PaymentTransactionSchema.index({ passenger: 1, createdAt: -1 });

export default mongoose.model("PaymentTransaction", PaymentTransactionSchema);
