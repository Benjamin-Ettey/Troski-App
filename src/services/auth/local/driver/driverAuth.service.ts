import mongoose from "mongoose";
import { ServiceResponse } from "../../../../types/response.types";
import User from "../../../../models/User";
import DriverProfile from "../../../../models/DriverProfile";
import { StatusCodes } from "http-status-codes";
import { verifyOtpInternal } from "../../../../utils/otp.utils";
import { RoleType, TokenUser } from "../../../../types/user.types";
import crypto from "crypto";
import Token from "../../../../models/Token";
import { sendWelcomeEmail } from "../../../email/email.service";
import { sendWelcomeSms } from "../../../sms/sms.service";

export const registerDriverService = async (
  payload: {
    name: string;
    email: string;
    phoneNumber: string;
    pin: string;
    otpCode: string;
  },
  ip: string,
  userAgent: string | undefined,
): Promise<ServiceResponse> => {
  const { name, email, phoneNumber, pin, otpCode } = payload;

  const existingUser = await User.findOne({
    role: "driver",
    $or: [{ email }, { phoneNumber }],
  });
  if (existingUser) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message:
        existingUser.email === email
          ? "Email already exists"
          : "Phone number already exists",
    };
  }

  const { error: otpError, verifiedVia } = await verifyOtpInternal(
    phoneNumber,
    email,
    otpCode,
    "signup",
  );
  if (otpError) return otpError;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const [user] = await User.create(
      [
        {
          name,
          email,
          phoneNumber,
          pinHash: pin,
          role: "driver" as RoleType,
          phoneVerified: true,
        },
      ],
      { session },
    );

    await DriverProfile.create(
      [
        {
          user: user._id,
          verificationStatus: "incomplete",
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    const tokenUser: TokenUser = {
      _id: user._id,
      name: user.name,
      role: user.role as RoleType,
      accountStatus: user.accountStatus,
    };

    const refreshToken = crypto.randomBytes(40).toString("hex");
    await Token.create({ refreshToken, ip, userAgent, user: user._id });

    if (verifiedVia === "email") {
      sendWelcomeEmail(email, name, "driver").catch(console.error);
    } else if (process.env.NODE_ENV === "development") {
      console.log(`[DEV WELCOME SMS] ${phoneNumber}`);
    } else {
      sendWelcomeSms(phoneNumber, "driver").catch(console.error);
    }

    return {
      status: StatusCodes.CREATED,
      message: "Driver registered successfully",
      cookieData: { user: tokenUser, refreshToken },
    };
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    return {
      status: StatusCodes.INTERNAL_SERVER_ERROR,
      message: "An error occurred during registration.",
    };
  }
};
