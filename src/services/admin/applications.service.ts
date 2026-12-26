import { StatusCodes } from "http-status-codes";
import User from "../../models/User";
import DriverProfile from "../../models/DriverProfile";
import Vehicle from "../../models/Vehicle";
import {
  sendKycStatusEmail,
  sendVehicleStatusEmail,
} from "../email/email.service";
import { AdminActor } from "../../types/admin.types";
import { ServiceResponse } from "../../types/response.types";
import { recordAuditLog } from "./audit.service";
import {
  buildDateRangeFilter,
  buildSort,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from "../../utils/admin.utils";

export type ListApplicationsQuery = {
  status?: string;
  search?: string;
  submittedFrom?: string;
  submittedTo?: string;
  reviewedFrom?: string;
  reviewedTo?: string;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
};

const formatApplication = (profile: any, vehicle: any) => ({
  _id: profile._id,
  profile: profile.user
    ? {
        _id: profile.user._id,
        name: profile.user.name,
        email: profile.user.email,
        phoneNumber: profile.user.phoneNumber ?? null,
        profileImage: profile.user.profileImage ?? null,
        accountStatus: profile.user.accountStatus,
        createdAt: profile.user.createdAt,
      }
    : null,
  submittedDetails: {
    ghanaCardNumber: profile.ghanaCardNumber ?? null,
    ghanaCardImage: profile.ghanaCardImage ?? null,
    licenseNumber: profile.licenseNumber ?? null,
    licenseImage: profile.licenseImage ?? null,
    licenseExpiryDate: profile.licenseExpiryDate ?? null,
    momoNumber: profile.momoNumber ?? null,
    momoProvider: profile.momoProvider ?? null,
    routePreferences: profile.routePreferences ?? [],
  },
  vehicle: vehicle
    ? {
        _id: vehicle._id,
        vehicleMake: vehicle.vehicleMake,
        plateNumber: vehicle.plateNumber,
        vehicleColor: vehicle.vehicleColor,
        vehicleCapacity: vehicle.vehicleCapacity,
        vehicleImage: vehicle.vehicleImage,
        insuranceCertImage: vehicle.insuranceCertImage,
        vehicleRegDocImage: vehicle.vehicleRegDocImage,
        DVLARoadworthyImage: vehicle.DVLARoadworthyImage,
        vehicleStatus: vehicle.vehicleStatus,
        rejectionReason: vehicle.rejectionReason ?? null,
        reviewedBy: vehicle.reviewedBy ?? null,
        reviewedAt: vehicle.reviewedAt ?? null,
        createdAt: vehicle.createdAt,
        updatedAt: vehicle.updatedAt,
      }
    : null,
  review: {
    verificationStatus: profile.verificationStatus,
    rejectionReason: profile.rejectionReason ?? null,
    reviewedBy: profile.reviewedBy ?? null,
    reviewedAt: profile.reviewedAt ?? null,
  },
  timestamps: {
    submittedAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  },
});

export const listApplicationsService = async (
  query: ListApplicationsQuery,
): Promise<ServiceResponse> => {
  const andConditions: Record<string, unknown>[] = [];

  if (query.status && query.status !== "all") {
    andConditions.push({ verificationStatus: query.status });
  } else if (!query.status) {
    andConditions.push({ verificationStatus: "pending" });
  }

  const submittedRange = buildDateRangeFilter(
    query.submittedFrom,
    query.submittedTo,
  );
  if (submittedRange) {
    andConditions.push({ createdAt: submittedRange });
  }

  const reviewedRange = buildDateRangeFilter(
    query.reviewedFrom,
    query.reviewedTo,
  );
  if (reviewedRange) {
    andConditions.push({ reviewedAt: reviewedRange });
  }

  if (query.search?.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    const [matchingUsers, matchingVehicles] = await Promise.all([
      User.find({
        role: "driver",
        $or: [{ name: regex }, { email: regex }, { phoneNumber: regex }],
      })
        .select("_id")
        .limit(200)
        .lean(),
      Vehicle.find({ plateNumber: regex }).select("driver").limit(200).lean(),
    ]);

    const userIds = matchingUsers.map((u) => u._id);
    const vehicleDriverIds = matchingVehicles.map((v) => v.driver);

    andConditions.push({
      $or: [
        { user: { $in: userIds } },
        { _id: { $in: vehicleDriverIds } },
        { ghanaCardNumber: regex },
        { licenseNumber: regex },
      ],
    });
  }

  const filter = andConditions.length > 0 ? { $and: andConditions } : {};
  const { page, limit, skip } = parsePagination(query);
  const sort = buildSort(
    query.sortBy,
    query.sortOrder,
    ["createdAt", "updatedAt", "reviewedAt"],
    "createdAt",
  );

  const [profiles, total] = await Promise.all([
    DriverProfile.find(filter)
      .populate(
        "user",
        "name email phoneNumber profileImage accountStatus createdAt",
      )
      .populate("reviewedBy", "name adminId adminRole")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    DriverProfile.countDocuments(filter),
  ]);

  const vehicles = await Vehicle.find({
    driver: { $in: profiles.map((p) => p._id) },
  })
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  const vehicleByDriver = new Map(vehicles.map((v) => [String(v.driver), v]));

  return {
    status: StatusCodes.OK,
    message: "Driver applications retrieved",
    data: {
      applications: profiles.map((profile) =>
        formatApplication(
          profile,
          vehicleByDriver.get(String(profile._id)) ?? null,
        ),
      ),
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getApplicationByIdService = async (
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid application ID",
    };
  }

  const profile = await DriverProfile.findById(id)
    .populate(
      "user",
      "name email phoneNumber profileImage accountStatus createdAt",
    )
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  if (!profile) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver application not found",
    };
  }

  const vehicle = await Vehicle.findOne({ driver: profile._id })
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  return {
    status: StatusCodes.OK,
    message: "Driver application retrieved",
    data: {
      application: formatApplication(profile, vehicle ?? null),
    },
  };
};

export const approveDriverApplicationService = async (
  actor: AdminActor,
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid application ID",
    };
  }

  const existing = await DriverProfile.findById(id).populate(
    "user",
    "name email",
  );
  if (!existing) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver application not found",
    };
  }

  if (existing.verificationStatus === "incomplete") {
    return {
      status: StatusCodes.BAD_REQUEST,
      message:
        "Application is incomplete and has not submitted required KYC details",
    };
  }

  if (existing.verificationStatus !== "pending") {
    return {
      status: StatusCodes.CONFLICT,
      message: `Application is already '${existing.verificationStatus}' and cannot be approved`,
    };
  }

  if (
    !existing.ghanaCardNumber ||
    !existing.ghanaCardImage ||
    !existing.licenseNumber ||
    !existing.licenseImage
  ) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message:
        "Application is missing required submitted identity or license details",
    };
  }

  const now = new Date();
  const updatedProfile = await DriverProfile.findOneAndUpdate(
    { _id: id, verificationStatus: "pending" },
    {
      $set: {
        verificationStatus: "approved",
        reviewedBy: actor._id,
        reviewedAt: now,
      },
      $unset: {
        rejectionReason: 1,
      },
    },
    { returnDocument: "after" },
  )
    .populate(
      "user",
      "name email phoneNumber profileImage accountStatus createdAt",
    )
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  if (!updatedProfile) {
    return {
      status: StatusCodes.CONFLICT,
      message:
        "Application status changed concurrently. Please refresh and try again.",
    };
  }

  await recordAuditLog({
    actor,
    action: "application.approved",
    category: "operations",
    targetType: "driver_application",
    targetId: String(updatedProfile._id),
    before: { verificationStatus: existing.verificationStatus },
    after: {
      verificationStatus: "approved",
      reviewedAt: now,
    },
  });

  const user = updatedProfile.user as any;
  const vehicle = await Vehicle.findOne({ driver: updatedProfile._id })
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  let notificationSent = false;
  if (user?.email) {
    const emailRes = await sendKycStatusEmail(
      user.email,
      user.name,
      "approved",
      undefined,
      String(user._id),
    );
    notificationSent = Boolean(emailRes);
  }

  return {
    status: StatusCodes.OK,
    message: "Driver application approved successfully",
    data: {
      application: formatApplication(updatedProfile, vehicle ?? null),
      notificationSent,
    },
  };
};

export const rejectDriverApplicationService = async (
  actor: AdminActor,
  id: string,
  payload: { rejectionReason: string },
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid application ID",
    };
  }

  const rejectionReason = payload.rejectionReason?.trim();
  if (!rejectionReason) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Rejection reason is required",
    };
  }

  const existing = await DriverProfile.findById(id).populate(
    "user",
    "name email",
  );
  if (!existing) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver application not found",
    };
  }

  if (existing.verificationStatus === "incomplete") {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Incomplete applications cannot be rejected before submission",
    };
  }

  if (existing.verificationStatus !== "pending") {
    return {
      status: StatusCodes.CONFLICT,
      message: `Application is already '${existing.verificationStatus}' and cannot be rejected`,
    };
  }

  const now = new Date();
  const updatedProfile = await DriverProfile.findOneAndUpdate(
    { _id: id, verificationStatus: "pending" },
    {
      $set: {
        verificationStatus: "rejected",
        rejectionReason,
        reviewedBy: actor._id,
        reviewedAt: now,
      },
    },
    { returnDocument: "after" },
  )
    .populate(
      "user",
      "name email phoneNumber profileImage accountStatus createdAt",
    )
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  if (!updatedProfile) {
    return {
      status: StatusCodes.CONFLICT,
      message:
        "Application status changed concurrently. Please refresh and try again.",
    };
  }

  await recordAuditLog({
    actor,
    action: "application.rejected",
    category: "operations",
    targetType: "driver_application",
    targetId: String(updatedProfile._id),
    reason: rejectionReason,
    before: { verificationStatus: existing.verificationStatus },
    after: {
      verificationStatus: "rejected",
      rejectionReason,
      reviewedAt: now,
    },
  });

  const user = updatedProfile.user as any;
  const vehicle = await Vehicle.findOne({ driver: updatedProfile._id })
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  let notificationSent = false;
  if (user?.email) {
    const emailRes = await sendKycStatusEmail(
      user.email,
      user.name,
      "rejected",
      rejectionReason,
      String(user._id),
    );
    notificationSent = Boolean(emailRes);
  }

  return {
    status: StatusCodes.OK,
    message: "Driver application rejected",
    data: {
      application: formatApplication(updatedProfile, vehicle ?? null),
      notificationSent,
    },
  };
};

const reviewVehicleDetailsService = async (
  actor: AdminActor,
  vehicleId: string,
  status: "approved" | "rejected",
  rejectionReason?: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(vehicleId)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid vehicle ID",
    };
  }

  const reason = rejectionReason?.trim();
  if (status === "rejected" && !reason) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Rejection reason is required",
    };
  }

  const existing = await Vehicle.findById(vehicleId).populate({
    path: "driver",
    populate: { path: "user", select: "name email" },
  });
  if (!existing) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Vehicle not found",
    };
  }

  if (existing.vehicleStatus !== "pending") {
    return {
      status: StatusCodes.CONFLICT,
      message: `Vehicle is already '${existing.vehicleStatus}' and cannot be ${status}`,
    };
  }

  const now = new Date();
  const update = {
    $set: {
      vehicleStatus: status,
      reviewedBy: actor._id,
      reviewedAt: now,
      ...(reason && { rejectionReason: reason }),
    },
    ...(status === "approved" && { $unset: { rejectionReason: 1 } }),
  };
  const vehicle = await Vehicle.findOneAndUpdate(
    { _id: vehicleId, vehicleStatus: "pending" },
    update,
    { returnDocument: "after" },
  )
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  if (!vehicle) {
    return {
      status: StatusCodes.CONFLICT,
      message:
        "Vehicle status changed concurrently. Please refresh and try again.",
    };
  }

  await recordAuditLog({
    actor,
    action: `vehicle.${status}`,
    category: "operations",
    targetType: "vehicle",
    targetId: String(vehicle._id),
    ...(reason && { reason }),
    before: { vehicleStatus: "pending" },
    after: {
      vehicleStatus: status,
      ...(reason && { rejectionReason: reason }),
      reviewedAt: now,
    },
  });

  const driver = existing.driver as any;
  const user = driver?.user;
  let notificationSent = false;
  if (user?.email) {
    const emailResponse = await sendVehicleStatusEmail(
      user.email,
      user.name,
      vehicle.plateNumber,
      status,
      reason,
      String(user._id),
    );
    notificationSent = Boolean(emailResponse);
  }

  return {
    status: StatusCodes.OK,
    message: `Vehicle details ${status}`,
    data: { vehicle, notificationSent },
  };
};

export const approveVehicleDetailsService = async (
  actor: AdminActor,
  vehicleId: string,
): Promise<ServiceResponse> =>
  reviewVehicleDetailsService(actor, vehicleId, "approved");

export const rejectVehicleDetailsService = async (
  actor: AdminActor,
  vehicleId: string,
  payload: { rejectionReason: string },
): Promise<ServiceResponse> =>
  reviewVehicleDetailsService(
    actor,
    vehicleId,
    "rejected",
    payload.rejectionReason,
  );
