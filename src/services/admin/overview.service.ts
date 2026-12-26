import { StatusCodes } from "http-status-codes";
import User from "../../models/User";
import DriverProfile from "../../models/DriverProfile";
import AuditLog from "../../models/AuditLog";
import MessageLog from "../../models/MessageLog";
import { AdminActor } from "../../types/admin.types";
import { ServiceResponse } from "../../types/response.types";
import {
  buildDateRangeFilter,
  maskEmail,
  maskPhone,
} from "../../utils/admin.utils";

export type OverviewQuery = {
  from?: string;
  to?: string;
};

const countFullyApprovedDrivers = async (): Promise<number> => {
  const result = await DriverProfile.aggregate([
    { $match: { verificationStatus: "approved" } },
    {
      $lookup: {
        from: "vehicles",
        let: { driverId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$driver", "$$driverId"] },
                  { $eq: ["$vehicleStatus", "approved"] },
                ],
              },
            },
          },
          { $limit: 1 },
        ],
        as: "approvedVehicles",
      },
    },
    { $match: { "approvedVehicles.0": { $exists: true } } },
    { $count: "total" },
  ]);

  return result[0]?.total ?? 0;
};

const getApplicationCounts = async () => {
  const [grouped, totalApprovedDrivers] = await Promise.all([
    DriverProfile.aggregate([
      { $group: { _id: "$verificationStatus", count: { $sum: 1 } } },
    ]),
    countFullyApprovedDrivers(),
  ]);

  const counts = {
    incomplete: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    suspended: 0,
    totalApprovedDrivers,
  };

  for (const row of grouped) {
    if (row._id in counts) {
      counts[row._id as keyof typeof counts] = row.count;
    }
  }

  return counts;
};

const getMessageStats = async (
  scopeFilter: Record<string, unknown>,
  dateRange?: Record<string, Date>,
) => {
  const match: Record<string, unknown> = { ...scopeFilter };
  if (dateRange) {
    match.sentAt = dateRange;
  }

  const grouped = await MessageLog.aggregate([
    { $match: match },
    {
      $group: {
        _id: { channel: "$channel", status: "$status" },
        count: { $sum: 1 },
      },
    },
  ]);

  const summary = {
    total: 0,
    sent: 0,
    failed: 0,
    byChannel: {
      email: { sent: 0, failed: 0 },
      sms: { sent: 0, failed: 0 },
    },
  };

  for (const row of grouped) {
    const channel = row._id.channel as "email" | "sms";
    const status = row._id.status as "sent" | "failed";
    summary.total += row.count;
    summary[status] += row.count;
    if (summary.byChannel[channel]) {
      summary.byChannel[channel][status] += row.count;
    }
  }

  return summary;
};

export const getOverviewService = async (
  actor: AdminActor,
  query: OverviewQuery,
): Promise<ServiceResponse> => {
  const dateRange = buildDateRangeFilter(query.from, query.to);
  const periodFilter = dateRange ? { createdAt: dateRange } : {};
  const decisionFilter = dateRange ? { reviewedAt: dateRange } : {};

  if (actor.adminRole === "FINANCE_ADMIN") {
    const [totalDrivers, totalPassengers] = await Promise.all([
      User.countDocuments({ role: "driver", ...periodFilter }),
      User.countDocuments({ role: "passenger", ...periodFilter }),
    ]);

    return {
      status: StatusCodes.OK,
      message: "Overview retrieved",
      data: {
        scope: "finance_restricted",
        period: dateRange
          ? { from: query.from ?? null, to: query.to ?? null }
          : null,
        accounts: {
          totalDrivers,
          totalPassengers,
        },
      },
    };
  }

  if (actor.adminRole === "SUPPORT_ADMIN") {
    const [
      totalPassengers,
      totalDrivers,
      recentPassengerDocs,
      recentDriverDocs,
      communications,
    ] = await Promise.all([
      User.countDocuments({ role: "passenger", ...periodFilter }),
      User.countDocuments({ role: "driver", ...periodFilter }),
      User.find({ role: "passenger", ...periodFilter })
        .select("name email phoneNumber accountStatus createdAt")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      User.find({ role: "driver", ...periodFilter })
        .select("name email phoneNumber accountStatus createdAt")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      getMessageStats(
        {
          audience: { $in: ["passenger", "driver"] },
          category: { $ne: "administrators" },
        },
        dateRange,
      ),
    ]);

    return {
      status: StatusCodes.OK,
      message: "Overview retrieved",
      data: {
        scope: "support",
        period: dateRange
          ? { from: query.from ?? null, to: query.to ?? null }
          : null,
        accounts: {
          totalPassengers,
          totalDrivers,
        },
        recentPassengerRegistrations: recentPassengerDocs.map((p) => ({
          _id: p._id,
          name: p.name,
          email: maskEmail(p.email),
          phoneNumber: maskPhone(p.phoneNumber),
          accountStatus: p.accountStatus,
          createdAt: p.createdAt,
        })),
        recentDriverRegistrations: recentDriverDocs.map((d) => ({
          _id: d._id,
          name: d.name,
          email: maskEmail(d.email),
          phoneNumber: maskPhone(d.phoneNumber),
          accountStatus: d.accountStatus,
          createdAt: d.createdAt,
        })),
        communications,
      },
    };
  }

  if (actor.adminRole === "OPERATIONS_ADMIN") {
    const [
      totalDrivers,
      applications,
      recentSubmissions,
      recentApplicationDecisions,
      communications,
    ] = await Promise.all([
      User.countDocuments({ role: "driver", ...periodFilter }),
      getApplicationCounts(),
      DriverProfile.find({ verificationStatus: "pending", ...periodFilter })
        .populate("user", "name email phoneNumber")
        .select("user verificationStatus createdAt updatedAt")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      DriverProfile.find({
        verificationStatus: { $in: ["approved", "rejected"] },
        reviewedAt: { $exists: true },
        ...decisionFilter,
      })
        .populate("user", "name email")
        .populate("reviewedBy", "name adminId adminRole")
        .select("user verificationStatus rejectionReason reviewedBy reviewedAt")
        .sort({ reviewedAt: -1 })
        .limit(10)
        .lean(),
      getMessageStats(
        { $or: [{ category: "operations" }, { audience: "driver" }] },
        dateRange,
      ),
    ]);

    return {
      status: StatusCodes.OK,
      message: "Overview retrieved",
      data: {
        scope: "operations",
        period: dateRange
          ? { from: query.from ?? null, to: query.to ?? null }
          : null,
        accounts: {
          totalDrivers,
        },
        applications,
        recentSubmissions,
        recentApplicationDecisions,
        communications,
      },
    };
  }

  // SUPER_ADMIN full Phase 1 overview
  const [
    totalDrivers,
    totalPassengers,
    totalAdministrators,
    activeAdministrators,
    applications,
    recentActivity,
    recentApplicationDecisions,
    communications,
  ] = await Promise.all([
    User.countDocuments({ role: "driver", ...periodFilter }),
    User.countDocuments({ role: "passenger", ...periodFilter }),
    User.countDocuments({ role: "admin" }),
    User.countDocuments({ role: "admin", accountStatus: "active" }),
    getApplicationCounts(),
    AuditLog.find(periodFilter)
      .populate("admin", "name adminId adminRole")
      .select(
        "admin adminId adminRole action category targetType targetId reason createdAt",
      )
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    DriverProfile.find({
      verificationStatus: { $in: ["approved", "rejected"] },
      reviewedAt: { $exists: true },
      ...decisionFilter,
    })
      .populate("user", "name email")
      .populate("reviewedBy", "name adminId adminRole")
      .select("user verificationStatus rejectionReason reviewedBy reviewedAt")
      .sort({ reviewedAt: -1 })
      .limit(10)
      .lean(),
    getMessageStats({}, dateRange),
  ]);

  return {
    status: StatusCodes.OK,
    message: "Overview retrieved",
    data: {
      scope: "super_admin",
      period: dateRange
        ? { from: query.from ?? null, to: query.to ?? null }
        : null,
      accounts: {
        totalDrivers,
        totalPassengers,
        totalAdministrators,
        activeAdministrators,
      },
      applications,
      recentActivity,
      recentApplicationDecisions,
      communications,
    },
  };
};
