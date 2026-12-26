import { ClientSession } from "mongoose";
import { StatusCodes } from "http-status-codes";
import AuditLog from "../../models/AuditLog";
import {
  AdminActor,
  AuditCategory,
  AuditTargetType,
} from "../../types/admin.types";
import { ServiceResponse } from "../../types/response.types";
import {
  buildDateRangeFilter,
  buildSort,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from "../../utils/admin.utils";

const SENSITIVE_KEY_PATTERN =
  /password|pin|token|cookie|secret|apikey|api_key|authorization|cardnumber|cvv|ghanaCardImage|licenseImage/i;

export const sanitizeAuditPayload = (value: unknown): unknown => {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sanitizeAuditPayload);
  if (typeof value !== "object") return value;

  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = "[REDACTED]";
    } else {
      result[key] = sanitizeAuditPayload(entry);
    }
  }
  return result;
};

export type RecordAuditLogInput = {
  actor: AdminActor;
  action: string;
  category: AuditCategory;
  targetType: AuditTargetType;
  targetId: string;
  reason?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  session?: ClientSession;
};

export const recordAuditLog = async (
  input: RecordAuditLogInput,
): Promise<void> => {
  const doc = {
    admin: input.actor._id,
    adminId: input.actor.adminId ?? "UNKNOWN",
    adminRole: input.actor.adminRole,
    action: input.action,
    category: input.category,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason?.trim() || undefined,
    before: input.before
      ? (sanitizeAuditPayload(input.before) as Record<string, unknown>)
      : undefined,
    after: input.after
      ? (sanitizeAuditPayload(input.after) as Record<string, unknown>)
      : undefined,
    requestId: input.actor.requestId,
    ip: input.actor.ip,
    userAgent: input.actor.userAgent,
  };

  if (input.session) {
    await AuditLog.create([doc], { session: input.session });
    return;
  }

  await AuditLog.create(doc);
};

const getRoleScopeFilter = (
  actor: AdminActor,
): Record<string, unknown> | null => {
  switch (actor.adminRole) {
    case "SUPER_ADMIN":
      return {};
    case "OPERATIONS_ADMIN":
      return { category: "operations" };
    case "SUPPORT_ADMIN":
      return {
        category: { $in: ["support", "operations"] },
        targetType: { $ne: "administrator" },
      };
    default:
      return null;
  }
};

export type ListAuditLogsQuery = {
  action?: string;
  category?: string;
  targetType?: string;
  targetId?: string;
  adminId?: string;
  search?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
};

export const listAuditLogsService = async (
  actor: AdminActor,
  query: ListAuditLogsQuery,
): Promise<ServiceResponse> => {
  const scopeFilter = getRoleScopeFilter(actor);
  if (!scopeFilter) {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Insufficient administrator permissions to view audit logs",
    };
  }

  const andConditions: Record<string, unknown>[] = [];
  if (Object.keys(scopeFilter).length > 0) {
    andConditions.push(scopeFilter);
  }

  if (query.category) {
    andConditions.push({ category: query.category });
  }
  if (query.action) {
    andConditions.push({ action: query.action });
  }
  if (query.targetType) {
    andConditions.push({ targetType: query.targetType });
  }
  if (query.targetId) {
    andConditions.push({ targetId: query.targetId });
  }
  if (query.adminId) {
    andConditions.push({ adminId: query.adminId.trim().toUpperCase() });
  }
  if (query.search?.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    andConditions.push({
      $or: [
        { action: regex },
        { adminId: regex },
        { targetId: regex },
        { reason: regex },
      ],
    });
  }

  const createdRange = buildDateRangeFilter(query.from, query.to);
  if (createdRange) {
    andConditions.push({ createdAt: createdRange });
  }

  const filter = andConditions.length > 0 ? { $and: andConditions } : {};

  const { page, limit, skip } = parsePagination(query);
  const sort = buildSort(
    query.sortBy,
    query.sortOrder,
    ["createdAt", "action", "category"],
    "createdAt",
  );

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate("admin", "name adminId email adminRole")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    status: StatusCodes.OK,
    message: "Audit logs retrieved",
    data: {
      logs,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getAuditLogByIdService = async (
  actor: AdminActor,
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid audit log ID",
    };
  }

  const scopeFilter = getRoleScopeFilter(actor);
  if (!scopeFilter) {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Insufficient administrator permissions to view audit logs",
    };
  }

  const log = await AuditLog.findOne({ _id: id, ...scopeFilter })
    .populate("admin", "name adminId email adminRole")
    .lean();

  if (!log) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Audit log not found",
    };
  }

  return {
    status: StatusCodes.OK,
    message: "Audit log retrieved",
    data: { log },
  };
};
