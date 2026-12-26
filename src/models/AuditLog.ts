import mongoose from "mongoose";
import { ADMIN_ROLES } from "../types/user.types";

const AuditLogSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    adminId: {
      type: String,
      required: true,
      trim: true,
    },
    adminRole: {
      type: String,
      enum: ADMIN_ROLES,
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ["operations", "support", "administrators", "general"],
      required: true,
      default: "general",
    },
    targetType: {
      type: String,
      enum: [
        "driver_application",
        "driver_profile",
        "vehicle",
        "user",
        "administrator",
      ],
      required: true,
    },
    targetId: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
      type: String,
      trim: true,
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
    },
    requestId: {
      type: String,
      trim: true,
    },
    ip: {
      type: String,
      trim: true,
    },
    userAgent: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ category: 1, createdAt: -1 });
AuditLogSchema.index({ admin: 1, createdAt: -1 });
AuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });

// Audit logs are strictly append-only.
const rejectMutation = function () {
  throw new Error("Audit logs are append-only and cannot be modified or deleted");
};

AuditLogSchema.pre("updateOne", rejectMutation);
AuditLogSchema.pre("updateMany", rejectMutation);
AuditLogSchema.pre("findOneAndUpdate", rejectMutation);
AuditLogSchema.pre("deleteOne", rejectMutation);
AuditLogSchema.pre("deleteMany", rejectMutation);
AuditLogSchema.pre("findOneAndDelete", rejectMutation);

export default mongoose.model("AuditLog", AuditLogSchema);
