import { StatusCodes } from "http-status-codes";
import User from "../../models/User";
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

export type ListPassengersQuery = {
  search?: string;
  accountStatus?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
};

const formatPassenger = (user: any, maskContact: boolean) => ({
  _id: user._id,
  name: user.name,
  email: maskContact ? maskEmail(user.email) : user.email,
  phoneNumber: maskContact
    ? maskPhone(user.phoneNumber)
    : (user.phoneNumber ?? null),
  profileImage: user.profileImage ?? null,
  accountStatus: user.accountStatus,
  phoneVerified: user.phoneVerified,
  emailVerified: user.emailVerified,
  authProvider: user.authProvider,
  lastLogin: user.lastLogin ?? null,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const listPassengersService = async (
  actor: AdminActor,
  query: ListPassengersQuery,
): Promise<ServiceResponse> => {
  const maskContact = actor.adminRole === "OPERATIONS_ADMIN";
  const andConditions: Record<string, unknown>[] = [{ role: "passenger" }];

  if (query.accountStatus && query.accountStatus !== "all") {
    andConditions.push({ accountStatus: query.accountStatus });
  }

  const createdRange = buildDateRangeFilter(query.from, query.to);
  if (createdRange) {
    andConditions.push({ createdAt: createdRange });
  }

  if (query.search?.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    andConditions.push(
      maskContact
        ? { name: regex }
        : {
            $or: [{ name: regex }, { email: regex }, { phoneNumber: regex }],
          },
    );
  }

  const filter = { $and: andConditions };
  const { page, limit, skip } = parsePagination(query);
  const sort = buildSort(
    query.sortBy,
    query.sortOrder,
    ["createdAt", "name", "lastLogin"],
    "createdAt",
  );

  const [passengers, total] = await Promise.all([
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

  return {
    status: StatusCodes.OK,
    message: "Passengers retrieved",
    data: {
      passengers: passengers.map((p) => formatPassenger(p, maskContact)),
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    },
  };
};

export const getPassengerByIdService = async (
  actor: AdminActor,
  id: string,
): Promise<ServiceResponse> => {
  if (!isValidObjectId(id)) {
    return {
      status: StatusCodes.BAD_REQUEST,
      message: "Invalid passenger ID",
    };
  }

  const passenger = await User.findOne({ _id: id, role: "passenger" })
    .select(
      "name email phoneNumber profileImage accountStatus phoneVerified emailVerified authProvider lastLogin createdAt updatedAt",
    )
    .lean();

  if (!passenger) {
    return {
      status: StatusCodes.NOT_FOUND,
      message: "Passenger not found",
    };
  }

  const maskContact = actor.adminRole === "OPERATIONS_ADMIN";

  return {
    status: StatusCodes.OK,
    message: "Passenger details retrieved",
    data: {
      passenger: formatPassenger(passenger, maskContact),
    },
  };
};
