import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";
import User from "../../models/User";
import AuditLog from "../../models/AuditLog";
import { sendAdminInvitationEmail } from "../email/email.service";
import {
  ADMIN_INVITATION_EXPIRY_MS,
  generateSecureToken,
  getAdminFrontendUrl,
  hashSecureToken,
} from "../auth/local/admin/adminAuth.service";
import { AdminRoleType } from "../../types/user.types";
import { AdminActor } from "../../types/admin.types";
import { ServiceResponse } from "../../types/response.types";
import { recordAuditLog } from "./audit.service";
import {
  buildSort,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from "../../utils/admin.utils";

const SAFE_ADMIN_PROJECTION =
  "adminId name email role adminRole accountStatus emailVerified invitedBy invitationAcceptedAt lastLogin createdAt updatedAt";

export type ListAdministratorsQuery = {
  search?: string;
  adminRole?: string;
  accountStatus?: string;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
};

export const listAdministratorsService = async (
  query: ListAdministratorsQuery,
): Promise<ServiceResponse> => {
  const andConditions: Record<string, unknown>[] = [{ role: "admin" }];

  if (query.adminRole && query.adminRole !== "all") {
    andConditions.push({ adminRole: query.adminRole });
  }
  if (query.accountStatus && query.accountStatus !== "all") {
    andConditions.push({ accountStatus: query.accountStatus });
  }
  if (query.search?.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    andConditions.push({
      $or: [{ name: regex }, { email: regex }, { adminId: regex }],
    });
  }

  const filter = { $and: andConditions };
  const { page, limit, skip } = parsePagination(query);
  const sort = buildSort(
    query.sortBy,
    query.sortOrder,
    ["createdAt", "name", "adminId", "lastLogin"],
    "createdAt",
  );

  const [administrators, total] = await Promise.all([
    User.find(filter)
      .select(SAFE_ADMIN_PROJECTION)
      .populate("invitedBy", "name adminId adminRole")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    status: StatusCodes.OK,
    message: "Administrators retrieved",
    data: {
      administrators,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getAdministratorByIdService = async (
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid administrator ID",
    };
  }

  const administrator = await User.findOne({ _id: id, role: "admin" })
    .select(SAFE_ADMIN_PROJECTION)
    .populate("invitedBy", "name adminId adminRole")
    .lean();

  if (!administrator) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Administrator not found",
    };
  }

  const [auditHistory, recentActions] = await Promise.all([
    AuditLog.find({
      targetType: "administrator",
      targetId: String(administrator._id),
    })
      .populate("admin", "name adminId adminRole")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    AuditLog.find({ admin: administrator._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  return {
    status: StatusCodes.OK,
    message: "Administrator details retrieved",
    data: {
      administrator,
      auditHistory,
      recentActions,
    },
  };
};

export const updateAdministratorRoleService = async (
  actor: AdminActor,
  id: string,
  payload: { adminRole: AdminRoleType; reason?: string },
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid administrator ID",
    };
  }

  if (String(actor._id) === id) {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Administrators cannot modify their own role",
    };
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const target = await User.findOne({ _id: id, role: "admin" })
      .select(SAFE_ADMIN_PROJECTION)
      .session(session);

    if (!target) {
      await session.abortTransaction();
      return {
        status: StatusCodes.NOT_FOUND,
        message: "Administrator not found",
      };
    }

    if (target.adminRole === payload.adminRole) {
      await session.abortTransaction();
      return {
        status: StatusCodes.BAD_REQUEST,
        message: `Administrator already has the '${payload.adminRole}' role`,
      };
    }

    // Protect the last active SUPER_ADMIN from accidental demotion.
    if (
      target.adminRole === "SUPER_ADMIN" &&
      target.accountStatus === "active" &&
      payload.adminRole !== "SUPER_ADMIN"
    ) {
      const remainingSuperAdmins = await User.countDocuments({
        role: "admin",
        adminRole: "SUPER_ADMIN",
        accountStatus: "active",
        _id: { $ne: target._id },
      }).session(session);

      if (remainingSuperAdmins === 0) {
        await session.abortTransaction();
        return {
          status: StatusCodes.CONFLICT,
          message: "Cannot demote the last active Super Admin",
        };
      }
    }

    const previousRole = target.adminRole;
    const updated = await User.findOneAndUpdate(
      { _id: target._id, role: "admin" },
      { $set: { adminRole: payload.adminRole } },
      { returnDocument: "after", session },
    )
      .select(SAFE_ADMIN_PROJECTION)
      .lean();

    await recordAuditLog({
      actor,
      action: "administrator.role.updated",
      category: "administrators",
      targetType: "administrator",
      targetId: String(target._id),
      reason: payload.reason,
      before: { adminRole: previousRole },
      after: { adminRole: payload.adminRole },
      session,
    });

    await session.commitTransaction();

    return {
      status: StatusCodes.OK,
      message: `Administrator role updated to ${payload.adminRole}`,
      data: { administrator: updated },
    };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const resendAdministratorInvitationService = async (
  actor: AdminActor,
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid administrator ID",
    };
  }

  const frontendUrl = getAdminFrontendUrl();
  if (!frontendUrl) {
    return {
      status: StatusCodes.INTERNAL_SERVER_ERROR,
      message: "ADMIN_FRONTEND_URL is not configured properly",
    };
  }

  const existing = await User.findOne({ _id: id, role: "admin" }).select(
    "adminId name email adminRole accountStatus +invitationTokenHash +invitationExpiresAt",
  );

  if (!existing) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Administrator not found",
    };
  }

  if (existing.accountStatus !== "pending") {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Only pending administrator invitations can be resent",
    };
  }

  const previousTokenHash = existing.invitationTokenHash;
  const previousExpiresAt = existing.invitationExpiresAt;

  const rawInvitationToken = generateSecureToken();
  const newTokenHash = hashSecureToken(rawInvitationToken);
  const newExpiresAt = new Date(Date.now() + ADMIN_INVITATION_EXPIRY_MS);

  const updated = await User.findOneAndUpdate(
    { _id: existing._id, role: "admin", accountStatus: "pending" },
    {
      $set: {
        invitationTokenHash: newTokenHash,
        invitationExpiresAt: newExpiresAt,
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    return {
      status: StatusCodes.CONFLICT,
      message:
        "Administrator status changed concurrently; invitation not resent",
    };
  }

  const invitationUrl = `${frontendUrl}/admin/accept-invitation?token=${encodeURIComponent(rawInvitationToken)}`;

  const restorePreviousToken = async () => {
    const restore: Record<string, unknown> = {};
    if (previousTokenHash) {
      restore.$set = {
        invitationTokenHash: previousTokenHash,
        ...(previousExpiresAt && { invitationExpiresAt: previousExpiresAt }),
      };
    } else {
      restore.$unset = {
        invitationTokenHash: 1,
        invitationExpiresAt: 1,
      };
    }
    await User.updateOne(
      { _id: existing._id, invitationTokenHash: newTokenHash },
      restore,
    );
  };

  try {
    const emailResult = await sendAdminInvitationEmail(
      existing.email,
      existing.name,
      existing.adminId!,
      existing.adminRole as AdminRoleType,
      invitationUrl,
      24,
      String(existing._id),
    );

    if (!emailResult) {
      await restorePreviousToken();
      return {
        status: StatusCodes.INTERNAL_SERVER_ERROR,
        message: "Failed to resend invitation email. Please try again later.",
      };
    }
  } catch {
    await restorePreviousToken();
    return {
      status: StatusCodes.INTERNAL_SERVER_ERROR,
      message: "Failed to resend invitation email. Please try again later.",
    };
  }

  await recordAuditLog({
    actor,
    action: "administrator.invitation.resent",
    category: "administrators",
    targetType: "administrator",
    targetId: String(existing._id),
    after: {
      adminId: existing.adminId,
      adminRole: existing.adminRole,
      invitationExpiresAt: newExpiresAt,
    },
  });

  return {
    status: StatusCodes.OK,
    message: "Administrator invitation resent successfully",
    data: {
      administrator: {
        _id: existing._id,
        adminId: existing.adminId,
        name: existing.name,
        email: existing.email,
        adminRole: existing.adminRole,
        accountStatus: existing.accountStatus,
        invitationExpiresAt: newExpiresAt,
      },
    },
  };
};
