import crypto from "crypto";
import bcrypt from "bcryptjs";
import { StatusCodes } from "http-status-codes";
import User from "../../../models/User";
import Token from "../../../models/Token";
import { isTokenValid } from "../../../utils/token.utils";
import {
  TokenUser,
  RoleType,
  AdminRoleType,
  OtpPurpose,
} from "../../../types/user.types";
import { ServiceResponse } from "../../../types/response.types";
import { verifyOtpInternal } from "../../../utils/otp.utils";

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME = 15 * 60 * 1000;

export const loginUserService = async (
  payload: { phoneNumber: string; pin: string; expectedRole: RoleType },
  ip: string,
  userAgent: string | undefined,
): Promise<ServiceResponse> => {
  const { phoneNumber, pin, expectedRole } = payload;

  if (!phoneNumber || !pin) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Please provide phone number and PIN",
    };
  }

  const user = await User.findOne({
    phoneNumber,
    role: expectedRole,
  }).select("+pinHash");

  if (!user) {
    return { status: StatusCodes.UNAUTHORIZED, message: "Invalid credentials" };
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
      message: "Account is suspended. Contact support.",
    };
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

  if (!user.pinHash) {
    return { status: StatusCodes.UNAUTHORIZED, message: "Invalid credentials" };
  }

  const isPinCorrect = await bcrypt.compare(pin, user.pinHash);

  if (!isPinCorrect) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_TIME);
    }
    await user.save();
    return { status: StatusCodes.UNAUTHORIZED, message: "Invalid credentials" };
  }

  if (!user.phoneVerified) {
    return {
      status: StatusCodes.UNAUTHORIZED,
      message: "Please verify your phone number",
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
    return {
      status: StatusCodes.OK,
      message: "Login successful",
      cookieData: { user: tokenUser, refreshToken },
    };
  }

  refreshToken = crypto.randomBytes(40).toString("hex");
  await Token.create({ refreshToken, ip, userAgent, user: user._id });

  return {
    status: StatusCodes.OK,
    message: "Login successful",
    cookieData: { user: tokenUser, refreshToken },
  };
};

export const logoutUserService = async (userId: string): Promise<void> => {
  await Token.deleteMany({ user: userId });
};

export const forgotPinService = async (payload: {
  phoneNumber: string;
  newPin: string;
  otpCode: string;
  expectedRole: RoleType;
}): Promise<ServiceResponse> => {
  const { phoneNumber, newPin, otpCode, expectedRole } = payload;

  const user = await User.findOne({ phoneNumber, role: expectedRole });

  if (!user) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "User not found",
    };
  }

  if (
    user.accountStatus === "deactivated" ||
    user.accountStatus === "suspended"
  ) {
    return {
      status: StatusCodes.FORBIDDEN,
      message: `Account is ${user.accountStatus}. Contact support.`,
    };
  }

  const { error: otpError } = await verifyOtpInternal(
    phoneNumber,
    user.email || "",
    otpCode,
    "forgot-pin" as OtpPurpose,
  );

  if (otpError) return otpError;

  user.pinHash = newPin;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();

  // Invalidate all existing sessions
  await Token.deleteMany({ user: user._id });

  return {
    status: StatusCodes.OK,
    message: "PIN updated successfully",
  };
};

export const changePinService = async (
  userId: string,
  payload: {
    currentPin: string;
    newPin: string;
  },
): Promise<ServiceResponse> => {
  const { currentPin, newPin } = payload;

  const user = await User.findById(userId).select("+pinHash");
  if (!user || !user.pinHash) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "User not found",
    };
  }

  const isPinCorrect = await bcrypt.compare(currentPin, user.pinHash);
  if (!isPinCorrect) {
    return {
      status: StatusCodes.UNAUTHORIZED,
      message: "Incorrect current PIN",
    };
  }

  user.pinHash = newPin;
  await user.save();

  // Invalidate all existing sessions to force login
  await Token.deleteMany({ user: user._id });

  return {
    status: StatusCodes.OK,
    message: "PIN changed successfully. Please log in again.",
  };
};

export const refreshUserTokenService = async (
  clientRefreshTokenJWT: string,
  ip: string,
  userAgent: string | undefined,
): Promise<ServiceResponse> => {
  try {
    const payload = isTokenValid(clientRefreshTokenJWT) as {
      user: TokenUser;
      refreshToken: string;
    };

    const existingToken = await Token.findOne({
      user: payload.user._id,
      refreshToken: payload.refreshToken,
    });

    if (!existingToken || !existingToken.isValid) {
      return {
        status: StatusCodes.UNAUTHORIZED,
        message: "Invalid refresh session",
      };
    }

    let tokenUser: TokenUser = payload.user;
    if (payload.user.role === "admin") {
      const admin = await User.findById(payload.user._id).select(
        "name role adminRole adminId accountStatus +adminTokenVersion",
      );
      if (
        !admin ||
        admin.role !== "admin" ||
        admin.accountStatus !== "active" ||
        (payload.user.adminTokenVersion ?? -1) !==
          (admin.adminTokenVersion ?? 0)
      ) {
        await Token.deleteMany({ user: payload.user._id });
        return {
          status: StatusCodes.UNAUTHORIZED,
          message: "Invalid refresh session",
        };
      }
      tokenUser = {
        _id: admin._id,
        name: admin.name,
        role: admin.role as RoleType,
        accountStatus: admin.accountStatus,
        adminRole: admin.adminRole as AdminRoleType,
        adminId: admin.adminId ?? undefined,
        adminTokenVersion: admin.adminTokenVersion ?? 0,
      };
    }

    // Security practice: Rotate the raw refresh token on explicit refresh
    const newRawRefreshToken = crypto.randomBytes(40).toString("hex");
    existingToken.refreshToken = newRawRefreshToken;
    existingToken.ip = ip || existingToken.ip || "unknown";
    existingToken.userAgent = userAgent || existingToken.userAgent || "unknown";
    await existingToken.save();

    return {
      status: StatusCodes.OK,
      cookieData: { user: tokenUser, refreshToken: newRawRefreshToken },
    };
  } catch (error) {
    return {
      status: StatusCodes.UNAUTHORIZED,
      message: "Invalid or expired refresh token",
    };
  }
};
