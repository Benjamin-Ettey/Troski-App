import { Request, Response } from "express";
import { attachCookiesToResponse } from "../utils/token.utils";
import { StatusCodes } from "http-status-codes";
import { googleAuthService } from "../services/auth/google/googleAuth.service";
import * as authService from "../services/auth/local/auth.service";
import * as otpService from "../services/auth/local/otp.service";
import * as passengerAuthService from "../services/auth/local/passenger/passengerAuth.service";
import * as driverAuthService from "../services/auth/local/driver/driverAuth.service";
import * as adminAuthService from "../services/auth/local/admin/adminAuth.service";

export const requestSmsOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { phoneNumber } = req.body;
  const result = await otpService.requestOtpService(
    phoneNumber,
    "sms",
    "signup",
  );
  res.status(result.status).json({ message: result.message });
};

export const requestEmailOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { email, name } = req.body;
  const result = await otpService.requestOtpService(
    email,
    "email",
    "signup",
    name,
  );
  res.status(result.status).json({ message: result.message });
};

export const registerPassenger = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await passengerAuthService.registerPassengerService(
    req.body,
    req.ip || "",
    req.headers["user-agent"],
  );
  let tokens;
  if (result.cookieData) {
    tokens = attachCookiesToResponse({ res, ...result.cookieData });
  }
  res.status(result.status).json({
    message: result.message,
    data: result.data,
    ...(tokens && {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    }),
  });
};

export const registerDriver = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await driverAuthService.registerDriverService(
    req.body,
    req.ip || "",
    req.headers["user-agent"],
  );
  let tokens;
  if (result.cookieData) {
    tokens = attachCookiesToResponse({ res, ...result.cookieData });
  }
  res.status(result.status).json({
    message: result.message,
    data: result.data,
    ...(tokens && {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    }),
  });
};

export const loginPassenger = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await authService.loginUserService(
    { ...req.body, expectedRole: "passenger" },
    req.ip || "",
    req.headers["user-agent"],
  );
  let tokens;
  if (result.cookieData) {
    tokens = attachCookiesToResponse({ res, ...result.cookieData });
  }
  res.status(result.status).json({
    message: result.message,
    data: result.data,
    ...(tokens && {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    }),
  });
};

export const loginDriver = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await authService.loginUserService(
    { ...req.body, expectedRole: "driver" },
    req.ip || "",
    req.headers["user-agent"],
  );
  let tokens;
  if (result.cookieData) {
    tokens = attachCookiesToResponse({ res, ...result.cookieData });
  }
  res.status(result.status).json({
    message: result.message,
    data: result.data,
    ...(tokens && {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    }),
  });
};

export const clearAuthCookies = (res: Response): void => {
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: (process.env.NODE_ENV === "production" ? "none" : "lax") as
      | "none"
      | "lax",
    expires: new Date(0),
  };
  res.cookie("accessToken", "logout", cookieOptions);
  res.cookie("refreshToken", "logout", cookieOptions);
};

export const registerAdmin = async (
  req: Request,
  res: Response,
): Promise<void> => {
  if (!req.user) {
    res
      .status(StatusCodes.UNAUTHORIZED)
      .json({ message: "Authentication required" });
    return;
  }

  const result = await adminAuthService.registerAdminService(
    req.body,
    req.user._id.toString(),
  );

  res.status(result.status).json({
    message: result.message,
    data: result.data,
  });
};

export const acceptAdminInvitation = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await adminAuthService.acceptAdminInvitationService(req.body);

  res.status(result.status).json({
    message: result.message,
    data: result.data,
  });
};

export const loginAdmin = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await adminAuthService.loginAdminService(
    req.body,
    req.ip || "",
    req.headers["user-agent"],
  );
  let tokens;
  if (result.cookieData) {
    tokens = attachCookiesToResponse({ res, ...result.cookieData });
  }
  res.status(result.status).json({
    message: result.message,
    data: result.data,
    ...(tokens && {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    }),
  });
};

export const forgotAdminPassword = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await adminAuthService.forgotAdminPasswordService(req.body);

  res.status(result.status).json({
    message: result.message,
  });
};

export const resetAdminPassword = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await adminAuthService.resetAdminPasswordService(req.body);

  if (result.status === StatusCodes.OK) {
    clearAuthCookies(res);
  }

  res.status(result.status).json({
    message: result.message,
  });
};

export const googleAuth = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await googleAuthService(
    req.body,
    req.ip || "",
    req.headers["user-agent"],
  );
  let tokens;
  if (result.cookieData) {
    tokens = attachCookiesToResponse({ res, ...result.cookieData });
  }
  res.status(result.status).json({
    message: result.message,
    data: result.data,
    ...(tokens && {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    }),
  });
};

export const logoutUser = async (
  req: Request,
  res: Response,
): Promise<void> => {
  if (req.user) {
    await authService.logoutUserService(req.user._id.toString());
  }

  // Clear cookies by setting immediate expiration
  clearAuthCookies(res);

  res.status(StatusCodes.OK).json({ message: "Logged out successfully" });
};

export const requestForgotPinSmsOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { phoneNumber } = req.body;
  const result = await otpService.requestOtpService(
    phoneNumber,
    "sms",
    "forgot-pin" as any,
  );
  res.status(result.status).json({ message: result.message });
};

export const requestForgotPinEmailOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { email, name } = req.body;
  const result = await otpService.requestOtpService(
    email,
    "email",
    "forgot-pin",
    name,
  );
  res.status(result.status).json({ message: result.message });
};

export const forgotPinPassenger = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await authService.forgotPinService({
    ...req.body,
    expectedRole: "passenger",
  });
  res.status(result.status).json({ message: result.message });
};

export const forgotPinDriver = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await authService.forgotPinService({
    ...req.body,
    expectedRole: "driver",
  });
  res.status(result.status).json({ message: result.message });
};

export const changePin = async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    res
      .status(StatusCodes.UNAUTHORIZED)
      .json({ message: "Authentication required" });
    return;
  }

  const result = await authService.changePinService(
    req.user._id.toString(),
    req.body,
  );

  if (result.status === StatusCodes.OK) {
    // Clear cookies immediately
    res.cookie("accessToken", "logout", {
      httpOnly: true,
      expires: new Date(Date.now()),
    });
    res.cookie("refreshToken", "logout", {
      httpOnly: true,
      expires: new Date(Date.now()),
    });
  }

  res.status(result.status).json({ message: result.message });
};

export const refreshUserToken = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const refreshTokenStr =
    req.body.refreshToken || req.signedCookies?.refreshToken;

  if (!refreshTokenStr) {
    res
      .status(StatusCodes.UNAUTHORIZED)
      .json({ message: "Refresh token is missing" });
    return;
  }

  const result = await authService.refreshUserTokenService(
    refreshTokenStr,
    req.ip || "",
    req.headers["user-agent"],
  );

  if (result.status !== StatusCodes.OK || !result.cookieData) {
    res.status(result.status).json({ message: result.message });
    return;
  }

  const tokens = attachCookiesToResponse({
    res,
    user: result.cookieData.user,
    refreshToken: result.cookieData.refreshToken,
  });

  res.status(StatusCodes.OK).json({
    message: "Token refreshed successfully",
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
};
