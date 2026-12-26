import { Types } from "mongoose";
import { AdminRoleType } from "./user.types";

export const ADMIN_PERMISSIONS = [
  "overview.read",

  "applications.read",
  "applications.review",
  "applications.approve",
  "applications.reject",

  "drivers.read",
  "drivers.details.read",

  "passengers.read",
  "passengers.details.read",

  "audit.read",
  "communications.read",

  "administrators.read",
  "administrators.manage",
  "administrators.role.update",
  "administrators.invitation.resend",
  "users.status.update",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<
  AdminRoleType,
  readonly AdminPermission[]
> = {
  SUPER_ADMIN: ADMIN_PERMISSIONS,

  OPERATIONS_ADMIN: [
    "overview.read",
    "applications.read",
    "applications.review",
    "applications.approve",
    "applications.reject",
    "drivers.read",
    "drivers.details.read",
    "passengers.read",
    "audit.read",
    "communications.read",
    "users.status.update",
  ],

  FINANCE_ADMIN: ["overview.read"],

  SUPPORT_ADMIN: [
    "overview.read",
    "drivers.read",
    "passengers.read",
    "passengers.details.read",
    "audit.read",
    "communications.read",
  ],
};

export type AdminActor = {
  _id: Types.ObjectId;
  name: string;
  adminId?: string;
  adminRole: AdminRoleType;
  requestId?: string;
  ip?: string;
  userAgent?: string;
};

export type AuditCategory =
  | "operations"
  | "support"
  | "administrators"
  | "general";

export type AuditTargetType =
  | "driver_application"
  | "driver_profile"
  | "vehicle"
  | "user"
  | "administrator";

export type MessageChannel = "email" | "sms";
export type MessageStatus = "sent" | "failed";
export type MessageAudience = "driver" | "passenger" | "admin" | "unknown";

export type MessageLogMeta = {
  messageType?: string;
  audience?: MessageAudience;
  category?: "operations" | "support" | "administrators" | "general";
  relatedUser?: Types.ObjectId | string;
};
