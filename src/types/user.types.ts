import { Types } from "mongoose";

export const ADMIN_ROLES = [
  "SUPER_ADMIN",
  "OPERATIONS_ADMIN",
  "FINANCE_ADMIN",
  "SUPPORT_ADMIN",
] as const;

export type AdminRoleType = (typeof ADMIN_ROLES)[number];

export type RoleType = "passenger" | "driver" | "admin";
export type AccountStatusType =
  | "active"
  | "pending"
  | "suspended"
  | "deactivated";
export type DriverVerificationStatus =
  | "incomplete"
  | "pending"
  | "approved"
  | "rejected"
  | "suspended";
export type VehicleStatus = "pending" | "approved" | "rejected";
export type OtpPurpose =
  | "signup"
  | "login"
  | "forgot-pin"
  | "change-pin"
  | "sensitive-transaction";

export type RoutePreference = {
  from: string;
  to: string;
};

export type TokenUser = {
  _id: Types.ObjectId;
  name: string;
  role: RoleType;
  accountStatus: AccountStatusType;
  adminRole?: AdminRoleType;
  adminId?: string;
  adminTokenVersion?: number;
};
