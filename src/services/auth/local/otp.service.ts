import { ServiceResponse } from "../../../types/response.types";
import Otp from "../../../models/Otp";
import { OtpPurpose } from "../../../types/user.types";
import { StatusCodes } from "http-status-codes";
import { sendOtpEmail } from "../../email/email.service";
import { sendOtpSms } from "../../sms/sms.service";
import { generateOtp, hashOtp } from "../../../utils/otp.utils";

export const requestOtpService = async (
  identifier: string,
  deliveryMethod: "sms" | "email",
  purpose: OtpPurpose,
  name: string = "User",
): Promise<ServiceResponse> => {
  const query =
    deliveryMethod === "sms"
      ? { phoneNumber: identifier }
      : { email: identifier };

  const recentOtps = await Otp.countDocuments({
    ...query,
    purpose,
    createdAt: { $gt: new Date(Date.now() - 15 * 60 * 1000) },
  });

  if (recentOtps >= 3) {
    return {
      status: StatusCodes.TOO_MANY_REQUESTS,
      message: "Too many OTP requests. Please try again in 15 minutes.",
    };
  }

  const otpCode = generateOtp();
  const otpHash = await hashOtp(otpCode);

  await Otp.create({
    ...query,
    deliveryMethod,
    otpHash,
    purpose,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  try {
    if (deliveryMethod === "email") {
      await sendOtpEmail(identifier, name, otpCode);
    } else if (process.env.NODE_ENV === "development") {
      console.log(`[DEV OTP] ${identifier}: ${otpCode}`);
    } else {
      await sendOtpSms(identifier, otpCode);
    }
  } catch (error) {
    return {
      status: StatusCodes.INTERNAL_SERVER_ERROR,
      message: `Failed to send OTP via ${deliveryMethod}. Please try again later.`,
    };
  }

  return {
    status: StatusCodes.OK,
    message: `OTP sent successfully via ${deliveryMethod.toUpperCase()}`,
  };
};
