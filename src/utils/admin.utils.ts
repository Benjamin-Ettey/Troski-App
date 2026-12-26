import mongoose from "mongoose";

export type PaginationQuery = {
  page?: number;
  limit?: number;
};

export const parsePagination = (query: PaginationQuery, maxLimit = 50) => {
  const page = Math.max(
    1,
    Number.isFinite(query.page) ? Number(query.page) : 1,
  );
  const rawLimit = Number.isFinite(query.limit) ? Number(query.limit) : 20;
  const limit = Math.min(maxLimit, Math.max(1, rawLimit));
  return { page, limit, skip: (page - 1) * limit };
};

export const isValidObjectId = (id: string): boolean =>
  mongoose.Types.ObjectId.isValid(id);

export const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const buildDateRangeFilter = (
  from?: string,
  to?: string,
): Record<string, Date> | undefined => {
  const range: Record<string, Date> = {};
  if (from) {
    const parsedFrom = new Date(from);
    if (!Number.isNaN(parsedFrom.getTime())) {
      range.$gte = parsedFrom;
    }
  }
  if (to) {
    const parsedTo = new Date(to);
    if (!Number.isNaN(parsedTo.getTime())) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(to.trim())) {
        parsedTo.setUTCHours(23, 59, 59, 999);
      }
      range.$lte = parsedTo;
    }
  }
  return Object.keys(range).length > 0 ? range : undefined;
};

export const buildSort = (
  sortBy: string | undefined,
  sortOrder: string | undefined,
  allowedFields: readonly string[],
  defaultField = "createdAt",
): Record<string, 1 | -1> => {
  const field =
    sortBy && allowedFields.includes(sortBy) ? sortBy : defaultField;
  const direction: 1 | -1 = sortOrder === "asc" ? 1 : -1;
  return { [field]: direction };
};

export const maskEmail = (email?: string | null): string | null => {
  if (!email) return null;
  const atIndex = email.indexOf("@");
  if (atIndex <= 0) return "***";
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***@${domain}`;
};

export const maskPhone = (phone?: string | null): string | null => {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return "****";
  return `${trimmed.slice(0, Math.min(4, trimmed.length - 4))}****${trimmed.slice(-3)}`;
};

export const maskRecipient = (
  recipient: string,
  channel: "email" | "sms",
): string =>
  channel === "email"
    ? (maskEmail(recipient) ?? "***")
    : (maskPhone(recipient) ?? "****");
