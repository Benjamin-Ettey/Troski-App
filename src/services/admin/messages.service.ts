import { StatusCodes } from "http-status-codes";
import MessageLog from "../../models/MessageLog";
import { AdminActor } from "../../types/admin.types";
import { ServiceResponse } from "../../types/response.types";
import {
  buildDateRangeFilter,
  buildSort,
  escapeRegex,
  isValidObjectId,
  maskRecipient,
  parsePagination,
} from "../../utils/admin.utils";

export type ListMessageLogsQuery = {
  channel?: string;
  status?: string;
  messageType?: string;
  audience?: string;
  search?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
};

const getMessageScopeFilter = (
  actor: AdminActor,
): Record<string, unknown> | null => {
  switch (actor.adminRole) {
    case "SUPER_ADMIN":
      return {};
    case "OPERATIONS_ADMIN":
      return {
        $or: [{ category: "operations" }, { audience: "driver" }],
      };
    case "SUPPORT_ADMIN":
      return {
        audience: { $in: ["passenger", "driver"] },
        category: { $ne: "administrators" },
      };
    default:
      return null;
  }
};

const formatMessageLog = (log: any, canViewFullRecipient: boolean) => ({
  _id: log._id,
  channel: log.channel,
  provider: log.provider,
  recipient: canViewFullRecipient
    ? log.recipient
    : maskRecipient(log.recipient, log.channel),
  subject: log.subject ?? null,
  messageType: log.messageType,
  audience: log.audience,
  category: log.category,
  status: log.status,
  providerMessageId: log.providerMessageId ?? null,
  providerResponse: canViewFullRecipient
    ? (log.providerResponse ?? null)
    : log.providerResponse?.status !== undefined
      ? { status: log.providerResponse.status }
      : null,
  errorMessage: log.errorMessage ?? null,
  relatedUser: log.relatedUser ?? null,
  sentAt: log.sentAt,
  createdAt: log.createdAt,
});

export const listMessageLogsService = async (
  actor: AdminActor,
  query: ListMessageLogsQuery,
): Promise<ServiceResponse> => {
  const scopeFilter = getMessageScopeFilter(actor);
  if (!scopeFilter) {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Insufficient administrator permissions to view message logs",
    };
  }

  const canViewFullRecipient = actor.adminRole === "SUPER_ADMIN";
  const andConditions: Record<string, unknown>[] = [];
  if (Object.keys(scopeFilter).length > 0) {
    andConditions.push(scopeFilter);
  }

  if (query.channel && query.channel !== "all") {
    andConditions.push({ channel: query.channel });
  }
  if (query.status && query.status !== "all") {
    andConditions.push({ status: query.status });
  }
  if (query.messageType) {
    andConditions.push({ messageType: query.messageType.trim() });
  }
  if (query.audience && query.audience !== "all") {
    andConditions.push({ audience: query.audience });
  }
  if (query.search?.trim() && canViewFullRecipient) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    andConditions.push({
      $or: [{ recipient: regex }, { subject: regex }, { messageType: regex }],
    });
  } else if (query.search?.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    andConditions.push({ messageType: regex });
  }

  const sentRange = buildDateRangeFilter(query.from, query.to);
  if (sentRange) {
    andConditions.push({ sentAt: sentRange });
  }

  const filter = andConditions.length > 0 ? { $and: andConditions } : {};
  const { page, limit, skip } = parsePagination(query);
  const sort = buildSort(
    query.sortBy,
    query.sortOrder,
    ["sentAt", "createdAt", "status", "channel"],
    "sentAt",
  );

  const [messages, total] = await Promise.all([
    MessageLog.find(filter)
      .populate("relatedUser", "name role")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    MessageLog.countDocuments(filter),
  ]);

  return {
    status: StatusCodes.OK,
    message: "Message logs retrieved",
    data: {
      messages: messages.map((msg) =>
        formatMessageLog(msg, canViewFullRecipient),
      ),
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getMessageLogByIdService = async (
  actor: AdminActor,
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid message log ID",
    };
  }

  const scopeFilter = getMessageScopeFilter(actor);
  if (!scopeFilter) {
    return {
      status: StatusCodes.FORBIDDEN,
      message: "Insufficient administrator permissions to view message logs",
    };
  }

  const message = await MessageLog.findOne({ _id: id, ...scopeFilter })
    .populate("relatedUser", "name role")
    .lean();

  if (!message) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Message log not found",
    };
  }

  const canViewFullRecipient = actor.adminRole === "SUPER_ADMIN";

  return {
    status: StatusCodes.OK,
    message: "Message log retrieved",
    data: {
      message: formatMessageLog(message, canViewFullRecipient),
    },
  };
};
