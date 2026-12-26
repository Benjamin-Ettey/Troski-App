import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";
import DriverProfile from "../../models/DriverProfile";
import User from "../../models/User";
import Token from "../../models/Token";
import Vehicle from "../../models/Vehicle";
import { AdminActor } from "../../types/admin.types";
import { ServiceResponse } from "../../types/response.types";
import { isValidObjectId } from "../../utils/admin.utils";
import { recordAuditLog } from "./audit.service";

type ListQuery = { status?: string; page?: number; limit?: number };

const paginate = (query: ListQuery) => {
  const page = Math.max(1, query.page || 1);
  const limit = Math.min(50, Math.max(1, query.limit || 20));
  return { page, limit, skip: (page - 1) * limit };
};

export const listDriversService = async (
  query: ListQuery,
): Promise<ServiceResponse> => {
  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== "all") {
    filter.verificationStatus = query.status;
  } else if (!query.status) {
    filter.verificationStatus = "pending";
  }

  const { page, limit, skip } = paginate(query);

  const [drivers, total] = await Promise.all([
    DriverProfile.find(filter)
      .populate("user", "name email phoneNumber profileImage")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    DriverProfile.countDocuments(filter),
  ]);

  // Attach each driver's vehicle in a single extra query (avoids N+1).
  const vehicles = await Vehicle.find({
    driver: { $in: drivers.map((d) => d._id) },
  });
  const vehicleByDriver = new Map(vehicles.map((v) => [String(v.driver), v]));

  const data = drivers.map((d) => ({
    ...d.toObject(),
    vehicle: vehicleByDriver.get(String(d._id)) ?? null,
  }));

  return {
    status: StatusCodes.OK,
    message: "Drivers retrieved",
    data: {
      drivers: data,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const listVehiclesService = async (
  query: ListQuery,
): Promise<ServiceResponse> => {
  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== "all") {
    filter.vehicleStatus = query.status;
  } else if (!query.status) {
    filter.vehicleStatus = "pending";
  }

  const { page, limit, skip } = paginate(query);

  const [vehicles, total] = await Promise.all([
    Vehicle.find(filter)
      .populate({
        path: "driver",
        select: "user verificationStatus",
        populate: { path: "user", select: "name email phoneNumber" },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Vehicle.countDocuments(filter),
  ]);

  return {
    status: StatusCodes.OK,
    message: "Vehicles retrieved",
    data: {
      vehicles,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getDriverDetailService = async (
  driverId: string,
): Promise<ServiceResponse> => {
  const profile = await DriverProfile.findById(driverId).populate(
    "user",
    "name email phoneNumber profileImage accountStatus",
  );
  if (!profile) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver profile not found",
    };
  }

  const vehicle = await Vehicle.findOne({ driver: profile._id });

  return {
    status: StatusCodes.OK,
    message: "Driver detail retrieved",
    data: { ...profile.toObject(), vehicle: vehicle ?? null },
  };
};

export const updateUserAccountStatusService = async (
  actor: AdminActor,
  id: string,
  payload: {
    accountStatus: "active" | "suspended" | "deactivated";
    reason?: string;
  },
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid user ID",
    };
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const target = await User.findById(id)
      .select(
        "name email role adminId adminRole accountStatus phoneNumber profileImage",
      )
      .session(session);

    if (!target) {
      await session.abortTransaction();
      return {
        status: StatusCodes.NOT_FOUND,
        message: "User not found",
      };
    }

    const isAdministrator = target.role === "admin";
    if (isAdministrator && String(actor._id) === id) {
      await session.abortTransaction();
      return {
        status: StatusCodes.FORBIDDEN,
        message: "Administrators cannot change their own account status",
      };
    }

    if (
      isAdministrator &&
      target.accountStatus === "pending" &&
      payload.accountStatus === "active"
    ) {
      await session.abortTransaction();
      return {
        status: StatusCodes.BAD_REQUEST,
        message:
          "Pending administrators must accept their invitation to activate their account",
      };
    }

    if (target.accountStatus === payload.accountStatus) {
      await session.abortTransaction();
      return {
        status: StatusCodes.BAD_REQUEST,
        message: `${isAdministrator ? "Administrator" : "User"} account is already '${payload.accountStatus}'`,
      };
    }

    if (
      isAdministrator &&
      target.adminRole === "SUPER_ADMIN" &&
      target.accountStatus === "active" &&
      payload.accountStatus !== "active"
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
          message: `Cannot change status of the last active Super Admin to '${payload.accountStatus}'`,
        };
      }
    }

    const previousStatus = target.accountStatus;
    const isRevokingAccess = payload.accountStatus !== "active";
    const updateDoc: Record<string, unknown> = {
      $set: { accountStatus: payload.accountStatus },
    };
    if (isAdministrator && isRevokingAccess) {
      updateDoc.$inc = { adminTokenVersion: 1 };
    }

    const updated = await User.findOneAndUpdate(
      {
        _id: target._id,
        accountStatus: previousStatus,
      },
      updateDoc,
      { returnDocument: "after", session },
    )
      .select(
        "name email role adminId adminRole accountStatus phoneNumber profileImage",
      )
      .lean();

    if (!updated) {
      await session.abortTransaction();
      return {
        status: StatusCodes.CONFLICT,
        message: "User account status changed concurrently; please try again",
      };
    }

    if (isRevokingAccess) {
      await Token.deleteMany({ user: target._id }).session(session);
    }

    await recordAuditLog({
      actor,
      action: isAdministrator
        ? "administrator.status.updated"
        : "user.status.updated",
      category: isAdministrator ? "administrators" : "operations",
      targetType: isAdministrator ? "administrator" : "user",
      targetId: String(target._id),
      reason: payload.reason,
      before: { accountStatus: previousStatus },
      after: { accountStatus: payload.accountStatus },
      session,
    });

    await session.commitTransaction();

    return {
      status: StatusCodes.OK,
      message: `${isAdministrator ? "Administrator" : "User"} account status updated to ${payload.accountStatus}`,
      data: isAdministrator
        ? { administrator: updated }
        : { user: updated },
    };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    await session.endSession();
  }
};
