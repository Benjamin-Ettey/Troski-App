import { z } from "zod";
import { ADMIN_ROLES } from "../types/user.types";

const dateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date format");

const paginationFields = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  sortBy: z.string().trim().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
};

export const overviewQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});

export const listApplicationsQuerySchema = z.object({
  status: z
    .enum(["all", "incomplete", "pending", "approved", "rejected", "suspended"])
    .optional(),
  search: z.string().trim().max(100).optional(),
  submittedFrom: dateStringSchema.optional(),
  submittedTo: dateStringSchema.optional(),
  reviewedFrom: dateStringSchema.optional(),
  reviewedTo: dateStringSchema.optional(),
  ...paginationFields,
});

export const approveDriverApplicationSchema = z
  .object({})
  .strict()
  .optional()
  .default({});

export const rejectDriverApplicationSchema = z
  .object({
    rejectionReason: z
      .string()
      .trim()
      .min(3, "Rejection reason must be at least 3 characters")
      .max(500, "Rejection reason must not exceed 500 characters"),
  })
  .strict();

export const rejectVehicleDetailsSchema = z
  .object({
    rejectionReason: z
      .string()
      .trim()
      .min(3, "Rejection reason must be at least 3 characters")
      .max(500, "Rejection reason must not exceed 500 characters"),
  })
  .strict();

export const listAdminDriversQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  accountStatus: z
    .enum(["all", "active", "pending", "suspended", "deactivated"])
    .optional(),
  verificationStatus: z
    .enum(["all", "incomplete", "pending", "approved", "rejected", "suspended"])
    .optional(),
  vehicleStatus: z.enum(["all", "pending", "approved", "rejected"]).optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  ...paginationFields,
});

export const listPassengersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  accountStatus: z
    .enum(["all", "active", "pending", "suspended", "deactivated"])
    .optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  ...paginationFields,
});

export const listAuditLogsQuerySchema = z.object({
  action: z.string().trim().max(100).optional(),
  category: z
    .enum(["operations", "support", "administrators", "general"])
    .optional(),
  targetType: z
    .enum([
      "driver_application",
      "driver_profile",
      "vehicle",
      "user",
      "administrator",
    ])
    .optional(),
  targetId: z.string().trim().max(100).optional(),
  adminId: z.string().trim().max(50).optional(),
  search: z.string().trim().max(100).optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  ...paginationFields,
});

export const listMessageLogsQuerySchema = z.object({
  channel: z.enum(["all", "email", "sms"]).optional(),
  status: z.enum(["all", "sent", "failed"]).optional(),
  messageType: z.string().trim().max(100).optional(),
  audience: z
    .enum(["all", "driver", "passenger", "admin", "unknown"])
    .optional(),
  search: z.string().trim().max(100).optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  ...paginationFields,
});

export const listAdministratorsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  adminRole: z.enum(["all", ...ADMIN_ROLES]).optional(),
  accountStatus: z
    .enum(["all", "active", "pending", "suspended", "deactivated"])
    .optional(),
  ...paginationFields,
});

export const updateAdministratorRoleSchema = z.object({
  adminRole: z.enum(ADMIN_ROLES, { message: "Invalid administrator role" }),
  reason: z.string().trim().max(500).optional(),
});

export const updateUserAccountStatusSchema = z
  .object({
    accountStatus: z.enum(["active", "suspended", "deactivated"], {
      message: "Invalid account status",
    }),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();
