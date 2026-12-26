import { StatusCodes } from "http-status-codes";
import User from "../../models/User";
import DriverProfile from "../../models/DriverProfile";
import Vehicle from "../../models/Vehicle";
import { VerificationStatus, VehicleStatus } from "../../types/driver.types";
import { AdminActor } from "../../types/admin.types";
import { ServiceResponse } from "../../types/response.types";
import {
  buildDateRangeFilter,
  buildSort,
  escapeRegex,
  isValidObjectId,
  maskEmail,
  maskPhone,
  parsePagination,
} from "../../utils/admin.utils";

export type ListAdminDriversQuery = {
  search?: string;
  accountStatus?: string;
  verificationStatus?: string;
  vehicleStatus?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
};

const formatDriverRecord = (
  user: any,
  profile: any,
  vehicle: any,
  isSupportView: boolean,
) => {
  const isDispatchable =
    profile?.verificationStatus === "approved" &&
    vehicle?.vehicleStatus === "approved";

  if (isSupportView) {
    return {
      _id: user._id,
      driverProfileId: profile?._id ?? null,
      profile: {
        name: user.name,
        email: maskEmail(user.email),
        phoneNumber: maskPhone(user.phoneNumber),
        profileImage: user.profileImage ?? null,
      },
      applicationStatus: {
        verificationStatus: profile?.verificationStatus ?? null,
        vehicleStatus: vehicle?.vehicleStatus ?? null,
        isDispatchable,
      },
      vehicle: vehicle
        ? {
            vehicleMake: vehicle.vehicleMake,
            plateNumber: vehicle.plateNumber,
            vehicleColor: vehicle.vehicleColor,
            vehicleCapacity: vehicle.vehicleCapacity,
            vehicleStatus: vehicle.vehicleStatus,
          }
        : null,
      accountInfo: {
        accountStatus: user.accountStatus,
        phoneVerified: user.phoneVerified,
        emailVerified: user.emailVerified,
        isOnline: profile?.isOnline ?? false,
        lastSeenAt: profile?.lastSeenAt ?? null,
        createdAt: user.createdAt,
      },
    };
  }

  return {
    _id: user._id,
    driverProfileId: profile?._id ?? null,
    profile: {
      name: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber ?? null,
      profileImage: user.profileImage ?? null,
    },
    submittedDetails: profile
      ? {
          ghanaCardNumber: profile.ghanaCardNumber ?? null,
          ghanaCardImage: profile.ghanaCardImage ?? null,
          licenseNumber: profile.licenseNumber ?? null,
          licenseImage: profile.licenseImage ?? null,
          licenseExpiryDate: profile.licenseExpiryDate ?? null,
          momoNumber: profile.momoNumber ?? null,
          momoProvider: profile.momoProvider ?? null,
          routePreferences: profile.routePreferences ?? [],
        }
      : null,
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
    applicationStatus: {
      verificationStatus: profile?.verificationStatus ?? null,
      rejectionReason: profile?.rejectionReason ?? null,
      reviewedBy: profile?.reviewedBy ?? null,
      reviewedAt: profile?.reviewedAt ?? null,
      vehicleStatus: vehicle?.vehicleStatus ?? null,
      isDispatchable,
    },
    accountInfo: {
      accountStatus: user.accountStatus,
      phoneVerified: user.phoneVerified,
      emailVerified: user.emailVerified,
      authProvider: user.authProvider,
      isOnline: profile?.isOnline ?? false,
      lastSeenAt: profile?.lastSeenAt ?? null,
      lastLogin: user.lastLogin ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
  };
};

export const listAdminDriversService = async (
  actor: AdminActor,
  query: ListAdminDriversQuery,
): Promise<ServiceResponse> => {
  const isSupportView = actor.adminRole === "SUPPORT_ADMIN";
  const andConditions: Record<string, unknown>[] = [{ role: "driver" }];

  if (query.accountStatus && query.accountStatus !== "all") {
    andConditions.push({ accountStatus: query.accountStatus });
  }

  const createdRange = buildDateRangeFilter(query.from, query.to);
  if (createdRange) {
    andConditions.push({ createdAt: createdRange });
  }

  if (query.verificationStatus && query.verificationStatus !== "all") {
    const matchingProfiles = await DriverProfile.find({
      verificationStatus: query.verificationStatus as VerificationStatus,
    })
      .select("user")
      .lean();
    andConditions.push({
      _id: { $in: matchingProfiles.map((p) => p.user) },
    });
  }

  if (query.vehicleStatus && query.vehicleStatus !== "all") {
    const matchingVehicles = await Vehicle.find({
      vehicleStatus: query.vehicleStatus as VehicleStatus,
    })
      .select("driver")
      .lean();
    const profiles = await DriverProfile.find({
      _id: { $in: matchingVehicles.map((v) => v.driver) },
    })
      .select("user")
      .lean();
    andConditions.push({
      _id: { $in: profiles.map((p) => p.user) },
    });
  }

  if (query.search?.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    if (isSupportView) {
      andConditions.push({
        $or: [{ name: regex }],
      });
    } else {
      const [matchingVehicles, matchingProfiles] = await Promise.all([
        Vehicle.find({ plateNumber: regex }).select("driver").limit(200).lean(),
        DriverProfile.find({
          $or: [{ ghanaCardNumber: regex }, { licenseNumber: regex }],
        })
          .select("user")
          .limit(200)
          .lean(),
      ]);

      const vehicleProfileIds = matchingVehicles.map((v) => v.driver);
      const vehicleProfiles = vehicleProfileIds.length
        ? await DriverProfile.find({ _id: { $in: vehicleProfileIds } })
            .select("user")
            .lean()
        : [];

      const extraUserIds = [
        ...matchingProfiles.map((p) => p.user),
        ...vehicleProfiles.map((p) => p.user),
      ];

      andConditions.push({
        $or: [
          { name: regex },
          { email: regex },
          { phoneNumber: regex },
          { _id: { $in: extraUserIds } },
        ],
      });
    }
  }

  const filter = { $and: andConditions };
  const { page, limit, skip } = parsePagination(query);
  const sort = buildSort(
    query.sortBy,
    query.sortOrder,
    ["createdAt", "name", "lastLogin"],
    "createdAt",
  );

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(
        "name email phoneNumber profileImage accountStatus phoneVerified emailVerified authProvider lastLogin createdAt updatedAt",
      )
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const profiles = await DriverProfile.find({
    user: { $in: users.map((u) => u._id) },
  })
    .populate("reviewedBy", "name adminId adminRole")
    .lean();

  const vehicles = profiles.length
    ? await Vehicle.find({ driver: { $in: profiles.map((p) => p._id) } })
        .populate("reviewedBy", "name adminId adminRole")
        .lean()
    : [];

  const profileByUser = new Map(profiles.map((p) => [String(p.user), p]));
  const vehicleByDriver = new Map(vehicles.map((v) => [String(v.driver), v]));

  return {
    status: StatusCodes.OK,
    message: "Drivers retrieved",
    data: {
      drivers: users.map((user) => {
        const profile = profileByUser.get(String(user._id)) ?? null;
        const vehicle = profile
          ? (vehicleByDriver.get(String(profile._id)) ?? null)
          : null;
        return formatDriverRecord(user, profile, vehicle, isSupportView);
      }),
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getAdminDriverByIdService = async (
  actor: AdminActor,
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid driver ID",
    };
  }

  // Accept either User._id or DriverProfile._id for compatibility with existing callers.
  let user = await User.findOne({ _id: id, role: "driver" })
    .select(
      "name email phoneNumber profileImage accountStatus phoneVerified emailVerified authProvider lastLogin createdAt updatedAt",
    )
    .lean();

  let profile = null;
  if (user) {
    profile = await DriverProfile.findOne({ user: user._id })
      .populate("reviewedBy", "name adminId adminRole")
      .lean();
  } else {
    profile = await DriverProfile.findById(id)
      .populate("reviewedBy", "name adminId adminRole")
      .lean();
    if (profile) {
      user = await User.findOne({ _id: profile.user, role: "driver" })
        .select(
          "name email phoneNumber profileImage accountStatus phoneVerified emailVerified authProvider lastLogin createdAt updatedAt",
        )
        .lean();
    }
  }

  if (!user) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Driver not found",
    };
  }

  const vehicle = profile
    ? await Vehicle.findOne({ driver: profile._id })
        .populate("reviewedBy", "name adminId adminRole")
        .lean()
    : null;

  const isSupportView = actor.adminRole === "SUPPORT_ADMIN";

  return {
    status: StatusCodes.OK,
    message: "Driver details retrieved",
    data: {
      driver: formatDriverRecord(user, profile, vehicle ?? null, isSupportView),
    },
  };
};
