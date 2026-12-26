import { sendEmail } from "./email.config";
import { AdminRoleType } from "../../types/user.types";

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const sendOtpEmail = async (
  email: string,
  name: string,
  otp: string,
) => {
  const subject = "Your Troski Verification Code";
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Hello ${name},</h2>
      <p>Your verification code is: <strong>${otp}</strong></p>
      <p>This code will expire in 10 minutes. Do not share it with anyone.</p>
    </div>
  `;

  return sendEmail({ to: email, subject, html });
};

export const sendWelcomeEmail = async (
  email: string,
  name: string,
  role: "passenger" | "driver",
) => {
  const subject = "Welcome to Troski!";
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Welcome aboard, ${name}!</h2>
      <p>We are thrilled to have you join as a ${role}.</p>
      <p>Get ready for a seamless ride experience.</p>
    </div>
  `;

  return sendEmail({ to: email, subject, html });
};

export const sendKycStatusEmail = async (
  email: string,
  name: string,
  status: "approved" | "rejected",
  reason?: string,
  relatedUser?: string,
) => {
  const subject =
    status === "approved"
      ? "Troski KYC Approved"
      : "Action Required: Troski KYC Update";
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Hello ${name},</h2>
      <p>Your driver profile verification status has been updated to: <strong>${status.toUpperCase()}</strong></p>
      ${status === "rejected" ? `<p><strong>Reason:</strong> ${reason}</p><p>Please log in to the Troski Driver app to update your details.</p>` : "<p>You are one step closer to hitting the road!</p>"}
    </div>
  `;
  return sendEmail({
    to: email,
    subject,
    html,
    meta: {
      messageType: `kyc_${status}`,
      audience: "driver",
      category: "operations",
      relatedUser,
    },
  });
};

export const sendVehicleStatusEmail = async (
  email: string,
  name: string,
  plateNumber: string,
  status: "approved" | "rejected",
  reason?: string,
  relatedUser?: string,
) => {
  const subject =
    status === "approved"
      ? "Troski Vehicle Approved"
      : "Action Required: Vehicle Verification Update";
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Hello ${name},</h2>
      <p>The verification for your vehicle (<strong>${plateNumber}</strong>) has been updated to: <strong>${status.toUpperCase()}</strong></p>
      ${status === "rejected" ? `<p><strong>Reason:</strong> ${reason}</p><p>Please review your documents and submit again.</p>` : "<p>Your vehicle is now cleared for trips.</p>"}
    </div>
  `;
  return sendEmail({
    to: email,
    subject,
    html,
    meta: {
      messageType: `vehicle_${status}`,
      audience: "driver",
      category: "operations",
      relatedUser,
    },
  });
};

export const sendAdminInvitationEmail = async (
  email: string,
  name: string,
  adminId: string,
  adminRole: AdminRoleType,
  invitationUrl: string,
  expiresInHours: number = 24,
  relatedUser?: string,
) => {
  const safeName = escapeHtml(name);
  const safeAdminId = escapeHtml(adminId);
  const safeAdminRole = escapeHtml(adminRole);
  const safeInvitationUrl = escapeHtml(invitationUrl);

  const subject = "You're Invited as a Troski Administrator";
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Hello ${safeName},</h2>
      <p>You have been invited to join the Troski admin platform.</p>
      <p><strong>Admin ID:</strong> ${safeAdminId}</p>
      <p><strong>Assigned Role:</strong> ${safeAdminRole}</p>
      <p>Please click the link below to set your password and activate your account:</p>
      <p><a href="${safeInvitationUrl}">${safeInvitationUrl}</a></p>
      <p>This invitation link will expire in ${expiresInHours} hours and can only be used once.</p>
      <p>If you did not expect this invitation, you can safely ignore this email.</p>
    </div>
  `;

  return sendEmail({
    to: email,
    subject,
    html,
    meta: {
      messageType: "admin_invitation",
      audience: "admin",
      category: "administrators",
      relatedUser,
    },
  });
};

export const sendAdminPasswordResetEmail = async (
  email: string,
  name: string,
  resetUrl: string,
  expiresInMinutes: number = 30,
  relatedUser?: string,
) => {
  const safeName = escapeHtml(name);
  const safeResetUrl = escapeHtml(resetUrl);

  const subject = "Reset Your Troski Admin Password";
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Hello ${safeName},</h2>
      <p>We received a request to reset the password for your Troski administrator account.</p>
      <p>Click the link below to choose a new password:</p>
      <p><a href="${safeResetUrl}">${safeResetUrl}</a></p>
      <p>This reset link will expire in ${expiresInMinutes} minutes and can only be used once.</p>
      <p>If you did not request a password reset, please ignore this email and your password will remain unchanged.</p>
    </div>
  `;

  return sendEmail({
    to: email,
    subject,
    html,
    meta: {
      messageType: "admin_password_reset",
      audience: "admin",
      category: "administrators",
      relatedUser,
    },
  });
};
