import bcrypt from "bcryptjs";
import crypto from "crypto";
import { ServiceResponse } from "../types/response.types";
import Otp from "../models/Otp";
import { OtpPurpose } from "../types/user.types";
import { StatusCodes } from "http-status-codes";

export const generateOtp = (): string => {
  return crypto.randomInt(100000, 999999).toString();
};

export const hashOtp = async (otp: string): Promise<string> => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(otp, salt);
};

export const verifyOtpHash = async (
  otp: string,
  hash: string,
): Promise<boolean> => {
  return bcrypt.compare(otp, hash);
};

export const verifyOtpInternal = async (
  phoneNumber: string,
  email: string,
  otpCode: string,
  purpose: OtpPurpose,
): Promise<{
  error: ServiceResponse | null;
  verifiedVia?: "sms" | "email";
}> => {
  // Find the most recent unused OTP for EITHER the phone number (SMS) or email (Fallback)
  const otpRecord = await Otp.findOne({
    $or: [
      { phoneNumber, deliveryMethod: "sms" },
      { email, deliveryMethod: "email" },
    ],
    purpose,
    isUsed: false,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!otpRecord) {
    return {
      error: {
        status: StatusCodes.BAD_REQUEST,
        message: "Invalid or expired OTP",
      },
    };
  }

  const isValid = await verifyOtpHash(otpCode, otpRecord.otpHash);
  if (!isValid) {
    otpRecord.attemptCount += 1;
    await otpRecord.save();
    return {
      error: { status: StatusCodes.BAD_REQUEST, message: "Incorrect OTP" },
    };
  }

  otpRecord.isUsed = true;
  await otpRecord.save();

  return {
    error: null,
    verifiedVia: otpRecord.deliveryMethod as "sms" | "email",
  };
};
