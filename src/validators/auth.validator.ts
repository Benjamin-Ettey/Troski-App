import { z } from "zod";
import { ADMIN_ROLES } from "../types/user.types";

const pinSchema = z
  .string()
  .length(6, "PIN must be exactly 6 digits")
  .regex(/^\d+$/, "PIN must contain only numbers");

const phoneSchema = z.string().min(10, "Invalid phone number");

const adminEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Invalid email address"));

export const adminPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(128, "Password must not exceed 128 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/\d/, "Password must contain at least one number")
  .regex(
    /[^A-Za-z0-9]/,
    "Password must contain at least one special character",
  );

export const registerPassengerSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.email("Invalid email address"),
  phoneNumber: phoneSchema,
  pin: pinSchema,
  otpCode: z.string().length(6, "OTP must be 6 digits"),
  deliveryMethod: z.enum(["sms", "email"]).default("sms"),
});

export const registerDriverSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.email("Invalid email address"),
  phoneNumber: phoneSchema,
  pin: pinSchema,
  otpCode: z.string().length(6, "OTP must be 6 digits"),
  deliveryMethod: z.enum(["sms", "email"]).default("sms"),
});

// Validates the initial SMS request
export const requestSmsOtpSchema = z.object({
  phoneNumber: phoneSchema,
});

// Validates the fallback email request
export const requestEmailOtpSchema = z.object({
  email: z.email("Valid email required"),
  name: z.string().min(2, "Name is required"),
});

export const verifyOtpSchema = z.object({
  phoneNumber: phoneSchema,
  otp: z.string().length(6, "OTP must be 6 digits"),
  purpose: z.enum([
    "signup",
    "login",
    "forgot-pin",
    "change-pin",
    "sensitive-transaction",
  ]),
});

export const loginSchema = z.object({
  phoneNumber: phoneSchema,
  pin: pinSchema,
});

export const registerAdminSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name is required")
    .max(100, "Name must not exceed 100 characters"),
  email: adminEmailSchema,
  adminRole: z.enum(ADMIN_ROLES, { message: "Invalid administrator role" }),
});

export const acceptAdminInvitationSchema = z.object({
  token: z.string().trim().min(1, "Invitation token is required"),
  password: adminPasswordSchema,
});

export const loginAdminSchema = z.object({
  email: adminEmailSchema,
  password: z.string().min(1, "Password is required"),
});

export const forgotAdminPasswordSchema = z.object({
  email: adminEmailSchema,
});

export const resetAdminPasswordSchema = z.object({
  token: z.string().trim().min(1, "Reset token is required"),
  password: adminPasswordSchema,
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(1, "Google ID token is required"),
  role: z.enum(["passenger", "driver"]).optional(),
  phoneNumber: z.string().optional(),
});

export const forgotPinSchema = z.object({
  phoneNumber: phoneSchema,
  newPin: pinSchema, // This acts as the new PIN
  otpCode: z.string().length(6, "OTP must be 6 digits"),
});

export const changePinSchema = z
  .object({
    currentPin: pinSchema,
    newPin: pinSchema,
  })
  .refine((data) => data.currentPin !== data.newPin, {
    message: "New PIN must be different from the current PIN",
    path: ["newPin"],
  });
