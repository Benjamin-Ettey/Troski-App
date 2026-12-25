import jwt from "jsonwebtoken";
import { Response } from "express";
import { TokenUser } from "../types/user.types";

export const createJWT = ({
  payload,
  expiresIn,
}: {
  payload: object;
  expiresIn?: jwt.SignOptions["expiresIn"];
}): string => {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET environment variable is not defined.");
  }

  return expiresIn
    ? jwt.sign(payload, jwtSecret, { expiresIn })
    : jwt.sign(payload, jwtSecret);
};

export const isTokenValid = (token: string) => {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET environment variable is not defined.");
  }

  return jwt.verify(token, jwtSecret);
};

export const attachCookiesToResponse = ({
  res,
  user,
  refreshToken,
}: {
  res: Response;
  user: TokenUser;
  refreshToken: string;
}): { accessToken: string; refreshToken: string } => {
  const accessTokenJWT = createJWT({
    payload: { user },
    ...(user.role === "admin" && { expiresIn: "15m" }),
  });

  const refreshTokenJWT = createJWT({
    payload: { user, refreshToken },
    ...(user.role === "admin" && { expiresIn: "30d" }),
  });

  const fifteenMinutes = 1000 * 60 * 15;
  const thirtyDays = 1000 * 60 * 60 * 24 * 30;

  res.cookie("accessToken", accessTokenJWT, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    signed: true,
    expires: new Date(Date.now() + fifteenMinutes),
  });

  res.cookie("refreshToken", refreshTokenJWT, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    signed: true,
    expires: new Date(Date.now() + thirtyDays),
  });

  // Return the generated tokens for mobile clients
  return { accessToken: accessTokenJWT, refreshToken: refreshTokenJWT };
};
