import crypto from "crypto";
import bcrypt from "bcryptjs";
import { StatusCodes } from "http-status-codes";
import User, { hashPassword } from "../../../../models/User";
import Counter from "../../../../models/Counter";
import Token from "../../../../models/Token";
import {
  sendAdminInvitationEmail,
  sendAdminPasswordResetEmail,
} from "../../../email/email.service";
import {
  TokenUser,
  RoleType,
  AdminRoleType,
} from "../../../../types/user.types";
import { ServiceResponse } from "../../../../types/response.types";

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME = 15 * 60 * 1000;
export const ADMIN_INVITATION_EXPIRY_MS = 24 * 60 * 60 * 1000;
const ADMIN_PASSWORD_RESET_EXPIRY_MS = 30 * 60 * 1000;

export const generateSecureToken = (): string =>
  crypto.randomBytes(32).toString("hex");

export const hashSecureToken = (token: string): string =>
  crypto.createHash("sha256").update(token).digest("hex");

export const getAdminFrontendUrl = (): string | null => {
  const raw = process.env.ADMIN_FRONTEND_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return raw.replace(/\/+$/, "");
  } catch {
    return null;
  }
};

export const generateAdminId = async (): Promise<string> => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const counter = await Counter.findByIdAndUpdate(
        "adminId",
        { $inc: { seq: 1 } },
        { returnDocument: "after", upsert: true },
      );
      return `TSK-ADM-${String(counter.seq).padStart(6, "0")}`;
    } catch (error: any) {
      if (error?.code === 11000 && attempt === 0) {
        continue;
      }
      throw error;
    }
  }
  throw new Error("Failed to generate unique admin ID");
};

export const registerAdminService = async (
  payload: {
    name: string;
    email: string;
    adminRole: AdminRoleType;
  },
  invitedBy: string,
): Promise<ServiceResponse> => {
  const frontendUrl = getAdminFrontendUrl();
  if (!frontendUrl) {
    return {
      status: StatusCodes.INTERNAL_SERVER_ERROR,
      message: "ADMIN_FRONTEND_URL is not configured properly",
    };
  }

  const normalizedEmail = payload.email.trim().toLowerCase();
  const normalizedName = payload.name.trim();

  const existingAdmin = await User.findOne({
    role: "admin",
    email: normalizedEmail,
  });

  if (existingAdmin) {
    return {
      status: StatusCodes.CONFLICT,
      message: "An administrator account with this email already exists",
    };
  }

  const adminId = await generateAdminId();
  const rawInvitationToken = generateSecureToken();
  const invitationTokenHash = hashSecureToken(rawInvitationToken);
  const invitationExpiresAt = new Date(Date.now() + ADMIN_INVITATION_EXPIRY_MS);

  let admin;
  try {
    admin = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      adminId,
      role: "admin" as RoleType,
      adminRole: payload.adminRole,
      accountStatus: "pending",
      emailVerified: false,
      invitationTokenHash,
      invitationExpiresAt,
      invitedBy,
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      return {
        status: StatusCodes.CONFLICT,
        message: "An administrator account with this email already exists",
      };
    }
    throw error;
  }

  const invitationUrl = `${frontendUrl}/admin/accept-invitation?token=${encodeURIComponent(rawInvitationToken)}`;

  try {
    const emailResult = await sendAdminInvitationEmail(
      admin.email,
      admin.name,
      admin.adminId!,
      admin.adminRole as AdminRoleType,
      invitationUrl,
      24,
    );

    if (!emailResult) {
      await User.deleteOne({ _id: admin._id });
      return {
        status: StatusCodes.INTERNAL_SERVER_ERROR,
        message: "Failed to send invitation email. Please try again later.",
      };
    }
  } catch {
    await User.deleteOne({ _id: admin._id });
    return {
      status: StatusCodes.INTERNAL_SERVER_ERROR,
      message: "Failed to send invitation email. Please try again later.",
    };
  }

  return {
    status: StatusCodes.CREATED,
    message: "Admin invitation sent successfully",
    data: {
      admin: {
        _id: admin._id,
        adminId: admin.adminId,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        adminRole: admin.adminRole,
        accountStatus: admin.accountStatus,
        invitationExpiresAt: admin.invitationExpiresAt,
        createdAt: admin.createdAt,
      },
    },
  };
};

export const acceptAdminInvitationService = async (payload: {
  token: string;
  password: string;
}): Promise<ServiceResponse> => {
  const trimmedToken = payload.token?.trim();
  if (!trimmedToken || !payload.password) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invitation token and password are required",
    };
  }

  const invitationTokenHash = hashSecureToken(trimmedToken);
  const passwordHash = await hashPassword(payload.password);
  const now = new Date();

  const admin = await User.findOneAndUpdate(
    {
      role: "admin",
      accountStatus: "pending",
      invitationTokenHash,
      invitationExpiresAt: { $gt: now },
    },
    {
      $set: {
        password: passwordHash,
        accountStatus: "active",
        emailVerified: true,
        invitationAcceptedAt: now,
      },
      $unset: {
        invitationTokenHash: 1,
        invitationExpiresAt: 1,
      },
    },
    { returnDocument: "after" },
  );

  if (!admin) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid or expired invitation token",
    };
  }

  return {
    status: StatusCodes.OK,
    message: "Invitation accepted successfully. You can now log in.",
    data: {
      admin: {
        _id: admin._id,
        adminId: admin.adminId,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        adminRole: admin.adminRole,
        accountStatus: admin.accountStatus,
      },
    },
  };
};

export const loginAdminService = async (
  payload: { email: string; password: string },
  ip: string,
  userAgent: string | undefined,
): Promise<ServiceResponse> => {
  const normalizedEmail = payload.email?.trim().toLowerCase();
  const { password } = payload;

  if (!normalizedEmail || !password) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Please provide email and password",
    };
  }

  const user = await User.findOne({
    email: normalizedEmail,
    role: "admin",
  }).select("+password +adminTokenVersion");

  if (!user || !user.password) {
    return { status: StatusCodes.UNAUTHORIZED, message: "Invalid credentials" };
  }

  if (user.lockUntil && user.lockUntil < new Date()) {
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    const minutes = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    return {
      status: StatusCodes.LOCKED,
      message: `Account locked. Try again in ${minutes} minutes.`,
    };
  }

  const isPasswordCorrect = await bcrypt.compare(password, user.password);

  if (!isPasswordCorrect) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_TIME);
    }
    await user.save();
    return { status: StatusCodes.UNAUTHORIZED, message: "Invalid credentials" };
  }

  if (user.accountStatus === "pending") {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Please accept your invitation before logging in",
    };
  }

  if (user.accountStatus === "deactivated") {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Account has been deactivated",
    };
  }

  if (user.accountStatus === "suspended") {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Account is suspended. Contact a Super Admin.",
    };
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastLogin = new Date();
  await user.save();

  const tokenUser: TokenUser = {
    _id: user._id,
    name: user.name,
    role: user.role as RoleType,
    accountStatus: user.accountStatus,
    adminRole: user.adminRole as AdminRoleType,
    adminId: user.adminId ?? undefined,
    adminTokenVersion: user.adminTokenVersion ?? 0,
  };

  let refreshToken = "";
  const existingToken = await Token.findOne({ user: user._id });

  if (existingToken) {
    if (!existingToken.isValid) {
      return {
        status: StatusCodes.UNAUTHORIZED,
        message: "Invalid credentials",
      };
    }
    refreshToken = existingToken.refreshToken;
  } else {
    refreshToken = crypto.randomBytes(40).toString("hex");
    await Token.create({
      refreshToken,
      ip: ip || "unknown",
      userAgent: userAgent || "unknown",
      user: user._id,
    });
  }

  return {
    status: StatusCodes.OK,
    message: "Admin login successful",
    data: {
      admin: {
        _id: user._id,
        adminId: user.adminId,
        name: user.name,
        email: user.email,
        role: user.role,
        adminRole: user.adminRole,
        accountStatus: user.accountStatus,
        lastLogin: user.lastLogin,
      },
    },
    cookieData: { user: tokenUser, refreshToken },
  };
};

export const forgotAdminPasswordService = async (payload: {
  email: string;
}): Promise<ServiceResponse> => {
  const frontendUrl = getAdminFrontendUrl();
  if (!frontendUrl) {
    return {
      status: StatusCodes.INTERNAL_SERVER_ERROR,
      message: "ADMIN_FRONTEND_URL is not configured properly",
    };
  }

  const genericResponse: ServiceResponse = {
    status: StatusCodes.OK,
    message:
      "If an eligible administrator account exists for that email, a password reset link has been sent.",
  };

  const normalizedEmail = payload.email?.trim().toLowerCase();
  if (!normalizedEmail) {
    return genericResponse;
  }

  const admin = await User.findOne({
    email: normalizedEmail,
    role: "admin",
    accountStatus: "active",
  });

  if (!admin) {
    return genericResponse;
  }

  const rawResetToken = generateSecureToken();
  const passwordResetTokenHash = hashSecureToken(rawResetToken);
  const passwordResetExpiresAt = new Date(
    Date.now() + ADMIN_PASSWORD_RESET_EXPIRY_MS,
  );

  await User.updateOne(
    { _id: admin._id },
    {
      $set: {
        passwordResetTokenHash,
        passwordResetExpiresAt,
      },
    },
  );

  const resetUrl = `${frontendUrl}/admin/reset-password?token=${encodeURIComponent(rawResetToken)}`;

  try {
    const emailResult = await sendAdminPasswordResetEmail(
      admin.email,
      admin.name,
      resetUrl,
      30,
    );

    if (!emailResult) {
      await User.updateOne(
        { _id: admin._id, passwordResetTokenHash },
        {
          $unset: {
            passwordResetTokenHash: 1,
            passwordResetExpiresAt: 1,
          },
        },
      );
      console.error("Failed to send admin password reset email");
    }
  } catch {
    await User.updateOne(
      { _id: admin._id, passwordResetTokenHash },
      {
        $unset: {
          passwordResetTokenHash: 1,
          passwordResetExpiresAt: 1,
        },
      },
    );
    console.error("Failed to send admin password reset email");
  }

  return genericResponse;
};

export const resetAdminPasswordService = async (payload: {
  token: string;
  password: string;
}): Promise<ServiceResponse> => {
  const trimmedToken = payload.token?.trim();
  if (!trimmedToken || !payload.password) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Reset token and new password are required",
    };
  }

  const passwordResetTokenHash = hashSecureToken(trimmedToken);
  const passwordHash = await hashPassword(payload.password);
  const now = new Date();

  const admin = await User.findOneAndUpdate(
    {
      role: "admin",
      accountStatus: "active",
      passwordResetTokenHash,
      passwordResetExpiresAt: { $gt: now },
    },
    {
      $set: {
        password: passwordHash,
        failedLoginAttempts: 0,
      },
      $unset: {
        passwordResetTokenHash: 1,
        passwordResetExpiresAt: 1,
        lockUntil: 1,
      },
      $inc: {
        adminTokenVersion: 1,
      },
    },
    { returnDocument: "after" },
  );

  if (!admin) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid or expired reset token",
    };
  }

  await Token.deleteMany({ user: admin._id });

  return {
    status: StatusCodes.OK,
    message: "Password reset successfully. Please log in again.",
  };
};
