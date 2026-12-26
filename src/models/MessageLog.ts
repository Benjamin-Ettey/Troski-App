import mongoose from "mongoose";

const MessageLogSchema = new mongoose.Schema(
  {
    channel: {
      type: String,
      enum: ["email", "sms"],
      required: true,
    },
    provider: {
      type: String,
      enum: ["brevo", "arkesel"],
      required: true,
    },
    recipient: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      trim: true,
    },
    messageType: {
      type: String,
      default: "general",
      trim: true,
    },
    audience: {
      type: String,
      enum: ["driver", "passenger", "admin", "unknown"],
      default: "unknown",
    },
    category: {
      type: String,
      enum: ["operations", "support", "administrators", "general"],
      default: "general",
    },
    status: {
      type: String,
      enum: ["sent", "failed"],
      required: true,
    },
    providerMessageId: {
      type: String,
      trim: true,
    },
    providerResponse: {
      type: mongoose.Schema.Types.Mixed,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
    relatedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

MessageLogSchema.index({ sentAt: -1 });
MessageLogSchema.index({ channel: 1, status: 1, sentAt: -1 });
MessageLogSchema.index({ audience: 1, sentAt: -1 });
MessageLogSchema.index({ category: 1, sentAt: -1 });
MessageLogSchema.index({ messageType: 1, sentAt: -1 });
MessageLogSchema.index({ relatedUser: 1, sentAt: -1 });

// Communication logs are historical and strictly read-only.
const rejectMutation = function () {
  throw new Error(
    "Message logs are read-only and cannot be modified or deleted",
  );
};

MessageLogSchema.pre("updateOne", rejectMutation);
MessageLogSchema.pre("updateMany", rejectMutation);
MessageLogSchema.pre("findOneAndUpdate", rejectMutation);
MessageLogSchema.pre("deleteOne", rejectMutation);
MessageLogSchema.pre("deleteMany", rejectMutation);
MessageLogSchema.pre("findOneAndDelete", rejectMutation);

export default mongoose.model("MessageLog", MessageLogSchema);
