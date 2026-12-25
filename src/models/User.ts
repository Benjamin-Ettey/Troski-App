import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { ADMIN_ROLES } from "../types/user.types";

export const hashPassword = async (password: string): Promise<string> => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
};

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    phoneNumber: {
      type: String,
      required: function (): boolean {
        return this.role !== "admin";
      },
      trim: true,
    },

    pinHash: {
      type: String,
      required: function (): boolean {
        return this.role !== "admin" && this.authProvider === "local";
      },
      select: false,
    },

    adminId: {
      type: String,
      required: function (): boolean {
        return this.role === "admin";
      },
      trim: true,
    },

    password: {
      type: String,
      required: function (): boolean {
        return this.role === "admin" && this.accountStatus === "active";
      },
      select: false,
    },

    adminRole: {
      type: String,
      enum: ADMIN_ROLES,
      required: function (): boolean {
        return this.role === "admin";
      },
    },

    invitationTokenHash: {
      type: String,
      select: false,
    },

    invitationExpiresAt: {
      type: Date,
      select: false,
    },

    invitationAcceptedAt: {
      type: Date,
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    passwordResetTokenHash: {
      type: String,
      select: false,
    },

    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },

    adminTokenVersion: {
      type: Number,
      default: 0,
      select: false,
    },

    role: {
      type: String,
      enum: ["passenger", "driver", "admin"],
      required: true,
    },

    phoneVerified: {
      type: Boolean,
      default: false,
    },

    emailVerified: {
      type: Boolean,
      default: false,
    },

    accountStatus: {
      type: String,
      enum: ["active", "pending", "suspended", "deactivated"],
      default: "active",
    },

    profileImage: {
      type: String,
      default: null,
    },

    failedLoginAttempts: {
      type: Number,
      default: 0,
    },

    lockUntil: {
      type: Date,
    },

    lastLogin: {
      type: Date,
    },

    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },

    googleId: {
      type: String,
      sparse: true, // Allows null/undefined but keeps it unique if present
      unique: true,
    },
  },
  { timestamps: true },
);

UserSchema.index({ email: 1, role: 1 }, { unique: true });
UserSchema.index(
  { phoneNumber: 1, role: 1 },
  {
    unique: true,
    partialFilterExpression: {
      phoneNumber: { $exists: true, $type: "string" },
    },
  },
);
UserSchema.index(
  { adminId: 1 },
  {
    unique: true,
    partialFilterExpression: { adminId: { $exists: true, $type: "string" } },
  },
);
UserSchema.index(
  { invitationTokenHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      invitationTokenHash: { $exists: true, $type: "string" },
    },
  },
);
UserSchema.index(
  { passwordResetTokenHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      passwordResetTokenHash: { $exists: true, $type: "string" },
    },
  },
);

UserSchema.pre("save", async function () {
  if (this.isModified("pinHash") && this.pinHash) {
    this.pinHash = await hashPassword(this.pinHash);
  }

  if (this.isModified("password") && this.password) {
    this.password = await hashPassword(this.password);
  }
});

UserSchema.methods.toJSON = function () {
  let obj = this.toObject();
  delete obj.pinHash;
  delete obj.password;
  delete obj.invitationTokenHash;
  delete obj.invitationExpiresAt;
  delete obj.passwordResetTokenHash;
  delete obj.passwordResetExpiresAt;
  delete obj.adminTokenVersion;
  return obj;
};

export default mongoose.model("User", UserSchema);
