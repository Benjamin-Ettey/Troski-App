import "dotenv/config";
import { jest } from "@jest/globals";
import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";
import User from "../models/User";
import Token from "../models/Token";
import DriverProfile from "../models/DriverProfile";
import Vehicle from "../models/Vehicle";
import AuditLog from "../models/AuditLog";
import MessageLog from "../models/MessageLog";
import { getOverviewService } from "../services/admin/overview.service";
import {
  listApplicationsService,
  approveDriverApplicationService,
  rejectDriverApplicationService,
  approveVehicleDetailsService,
  rejectVehicleDetailsService,
} from "../services/admin/applications.service";
import { listAdminDriversService } from "../services/admin/drivers.service";
import { listPassengersService } from "../services/admin/passengers.service";
import { listAuditLogsService } from "../services/admin/audit.service";
import { listMessageLogsService } from "../services/admin/messages.service";
import {
  updateAdministratorRoleService,
  resendAdministratorInvitationService,
} from "../services/admin/administrators.service";
import { updateUserAccountStatusService } from "../services/admin/admin.service";
import { AdminActor } from "../types/admin.types";

const TEST_DB_NAME = "troski_test";

const assertTestDb = (): void => {
  if (mongoose.connection.name !== TEST_DB_NAME) {
    throw new Error(
      `Safety stop: connected DB is "${mongoose.connection.name}", not "${TEST_DB_NAME}"`,
    );
  }
};

const connectTestDb = async (): Promise<void> => {
  const base = process.env.MONGO_URL;
  if (!base) {
    throw new Error("MONGO_URL is not set — cannot run integration tests");
  }
  await mongoose.connect(base, { dbName: TEST_DB_NAME });
  assertTestDb();
};

const clearDb = async (): Promise<void> => {
  assertTestDb();
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await mongoose.connection.collection(key).deleteMany({});
  }
};

const makeActor = (admin: any): AdminActor => ({
  _id: admin._id,
  name: admin.name,
  adminId: admin.adminId,
  adminRole: admin.adminRole,
  ip: "127.0.0.1",
  userAgent: "jest",
});

let fetchSpy: jest.SpiedFunction<typeof globalThis.fetch> | undefined;

beforeAll(async () => {
  process.env.ADMIN_FRONTEND_URL = "https://admin.troski.test";
  process.env.BREVO_API_KEY = "test-brevo-key";
  process.env.BREVO_SENDER_EMAIL = "noreply@troski.test";
  await connectTestDb();
});

beforeEach(() => {
  fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({ messageId: "mock-msg-id" }),
  } as Response) as any;
});

afterEach(async () => {
  fetchSpy?.mockRestore();
  if (mongoose.connection.name === TEST_DB_NAME) {
    await clearDb();
  }
});

afterAll(async () => {
  if (mongoose.connection.name === TEST_DB_NAME) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

const seedAdmin = (overrides: Record<string, unknown> = {}) =>
  User.create({
    name: "Admin User",
    email: `admin-${new mongoose.Types.ObjectId()}@troski.test`,
    adminId: `TSK-ADM-${Math.floor(100000 + Math.random() * 899999)}`,
    password: "StrongPassword!1",
    role: "admin",
    adminRole: "SUPER_ADMIN",
    accountStatus: "active",
    emailVerified: true,
    ...overrides,
  });

const seedDriverApplication = async (status: "pending" | "incomplete" = "pending") => {
  const user = await User.create({
    name: "Kwame Mensah",
    email: `driver-${new mongoose.Types.ObjectId()}@troski.test`,
    phoneNumber: `+23324${Math.floor(1000000 + Math.random() * 8999999)}`,
    pinHash: "123456",
    role: "driver",
    phoneVerified: true,
  });

  const profile = await DriverProfile.create({
    user: user._id,
    ghanaCardNumber: "GHA-123456789-0",
    ghanaCardImage: "https://cdn.example.com/ghana-card.jpg",
    licenseNumber: "DL-123456-A",
    licenseImage: "https://cdn.example.com/license.jpg",
    licenseExpiryDate: new Date(Date.now() + 86400 * 365 * 1000),
    momoNumber: "0241234567",
    verificationStatus: status,
  });

  const vehicle = await Vehicle.create({
    driver: profile._id,
    vehicleMake: "Toyota Hiace",
    plateNumber: `GT-${Math.floor(1000 + Math.random() * 8999)}-24`,
    vehicleColor: "Yellow",
    vehicleCapacity: 15,
    vehicleImage: "https://cdn.example.com/vehicle.jpg",
    insuranceCertImage: "https://cdn.example.com/insurance.jpg",
    vehicleRegDocImage: "https://cdn.example.com/reg.jpg",
    DVLARoadworthyImage: "https://cdn.example.com/dvla.jpg",
    vehicleStatus: "pending",
  });

  return { user, profile, vehicle };
};

describe("Phase 1 Main Admin — DB integration tests", () => {
  it("updates a user account status, revokes refresh sessions, and records an audit log", async () => {
    const admin = await seedAdmin({ adminRole: "OPERATIONS_ADMIN" });
    const actor = makeActor(admin);
    const passenger = await User.create({
      name: "Ama Passenger",
      email: `passenger-${new mongoose.Types.ObjectId()}@troski.test`,
      phoneNumber: `+23320${Math.floor(1000000 + Math.random() * 8999999)}`,
      pinHash: "123456",
      role: "passenger",
      phoneVerified: true,
    });
    await Token.create({
      user: passenger._id,
      refreshToken: `passenger-refresh-${new mongoose.Types.ObjectId()}`,
      ip: "127.0.0.1",
      userAgent: "jest",
    });

    const result = await updateUserAccountStatusService(
      actor,
      String(passenger._id),
      { accountStatus: "suspended", reason: "Policy violation" },
    );

    expect(result.status).toBe(StatusCodes.OK);
    expect(result.data.user.accountStatus).toBe("suspended");
    expect(await Token.countDocuments({ user: passenger._id })).toBe(0);
    expect(
      await AuditLog.countDocuments({
        action: "user.status.updated",
        targetType: "user",
        targetId: String(passenger._id),
      }),
    ).toBe(1);

    const adminTarget = await updateUserAccountStatusService(
      actor,
      String(admin._id),
      { accountStatus: "suspended" },
    );
    expect(adminTarget.status).toBe(StatusCodes.NOT_FOUND);
  });

  it("reviews driver applications and vehicle details separately with reviewer metadata, audit logs, and message logs", async () => {
    const opsAdmin = await seedAdmin({ adminRole: "OPERATIONS_ADMIN" });
    const actor = makeActor(opsAdmin);

    const app1 = await seedDriverApplication("pending");
    const app2 = await seedDriverApplication("pending");
    const incomplete = await seedDriverApplication("incomplete");

    const listRes = await listApplicationsService({ status: "pending" });
    expect(listRes.status).toBe(StatusCodes.OK);
    expect(listRes.data.applications).toHaveLength(2);

    // Concurrent application approve/reject — exactly one succeeds
    const [approveRes, rejectRes] = await Promise.all([
      approveDriverApplicationService(actor, String(app1.profile._id)),
      rejectDriverApplicationService(actor, String(app1.profile._id), {
        rejectionReason: "Conflicting test rejection",
      }),
    ]);
    expect([approveRes.status, rejectRes.status].sort()).toEqual([
      StatusCodes.OK,
      StatusCodes.CONFLICT,
    ]);

    // Incomplete application cannot be approved
    const incRes = await approveDriverApplicationService(
      actor,
      String(incomplete.profile._id),
    );
    expect(incRes.status).toBe(StatusCodes.BAD_REQUEST);

    const app2Result = await approveDriverApplicationService(
      actor,
      String(app2.profile._id),
    );
    expect(app2Result.status).toBe(StatusCodes.OK);
    expect(app2Result.data.application.vehicle.vehicleStatus).toBe("pending");

    // Vehicle review is independent from the associated driver application.
    const vehicleReject = await rejectVehicleDetailsService(
      actor,
      String(app2.vehicle._id),
      { rejectionReason: "Expired roadworthy certificate" },
    );
    expect(vehicleReject.status).toBe(StatusCodes.OK);
    expect(vehicleReject.data.vehicle.vehicleStatus).toBe("rejected");

    const separateVehicle = await seedDriverApplication("pending");
    const vehicleApprove = await approveVehicleDetailsService(
      actor,
      String(separateVehicle.vehicle._id),
    );
    expect(vehicleApprove.status).toBe(StatusCodes.OK);
    expect(vehicleApprove.data.vehicle.vehicleStatus).toBe("approved");

    const driverAfterVehicleReview = await DriverProfile.findById(
      separateVehicle.profile._id,
    );
    expect(driverAfterVehicleReview?.verificationStatus).toBe("pending");

    // Confirm driver rejection does not change vehicle review status.
    const app3 = await seedDriverApplication("pending");
    const rej3 = await rejectDriverApplicationService(
      actor,
      String(app3.profile._id),
      { rejectionReason: "Submitted identity details are unclear" },
    );
    expect(rej3.status).toBe(StatusCodes.OK);
    expect((await Vehicle.findById(app3.vehicle._id))?.vehicleStatus).toBe(
      "pending",
    );

    // Reject a second driver application cleanly.
    const rej2 = await rejectDriverApplicationService(
      actor,
      String((await seedDriverApplication("pending")).profile._id),
      { rejectionReason: "Submitted license details are unclear" },
    );
    expect(rej2.status).toBe(StatusCodes.OK);

    const audits = await listAuditLogsService(actor, {});
    expect(audits.status).toBe(StatusCodes.OK);
    expect(audits.data.logs.length).toBeGreaterThanOrEqual(2);

    const logs = await listMessageLogsService(actor, {});
    expect(logs.status).toBe(StatusCodes.OK);
    expect(logs.data.messages.length).toBeGreaterThanOrEqual(2);
    // OPERATIONS_ADMIN sees masked recipient
    expect(logs.data.messages[0].recipient).toContain("***");
  });

  it("scopes overview, drivers, and passengers accurately by admin role", async () => {
    const superAdmin = await seedAdmin({ adminRole: "SUPER_ADMIN" });
    const financeAdmin = await seedAdmin({ adminRole: "FINANCE_ADMIN" });
    const opsAdmin = await seedAdmin({ adminRole: "OPERATIONS_ADMIN" });
    const supportAdmin = await seedAdmin({ adminRole: "SUPPORT_ADMIN" });

    await seedDriverApplication("pending");
    await User.create({
      name: "Ama Passenger",
      email: "ama@troski.test",
      phoneNumber: "+233201112233",
      pinHash: "654321",
      role: "passenger",
      phoneVerified: true,
    });

    const finOverview = await getOverviewService(makeActor(financeAdmin), {});
    expect(finOverview.data.scope).toBe("finance_restricted");
    expect(finOverview.data.applications).toBeUndefined();
    expect(finOverview.data.accounts.totalDrivers).toBe(1);
    expect(finOverview.data.accounts.totalPassengers).toBe(1);

    const superOverview = await getOverviewService(makeActor(superAdmin), {});
    expect(superOverview.data.accounts.totalAdministrators).toBe(4);
    expect(superOverview.data.applications.pending).toBe(1);

    // SUPPORT_ADMIN driver list omits sensitive KYC fields and masks contact info
    const supportDrivers = await listAdminDriversService(makeActor(supportAdmin), {});
    expect(supportDrivers.data.drivers[0].submittedDetails).toBeUndefined();
    expect(supportDrivers.data.drivers[0].profile.email).toContain("***");

    // OPERATIONS_ADMIN passenger list masks contact info
    const opsPassengers = await listPassengersService(makeActor(opsAdmin), {});
    expect(opsPassengers.data.passengers[0].email).toContain("***");

    // SUPPORT_ADMIN sees full passenger contact info
    const supportPassengers = await listPassengersService(makeActor(supportAdmin), {});
    expect(supportPassengers.data.passengers[0].email).toBe("ama@troski.test");
  });

  it("protects the last active SUPER_ADMIN, prevents self-changes, revokes sessions on deactivation, and resends pending invitations", async () => {
    const superAdmin = await seedAdmin({ adminRole: "SUPER_ADMIN" });
    const superActor = makeActor(superAdmin);

    const opsAdmin = await seedAdmin({ adminRole: "OPERATIONS_ADMIN" });
    await Token.create({
      user: opsAdmin._id,
      refreshToken: "ops-refresh-token",
      ip: "127.0.0.1",
      userAgent: "jest",
    });

    // Self-demotion / deactivation blocked
    const selfRole = await updateAdministratorRoleService(
      superActor,
      String(superAdmin._id),
      { adminRole: "SUPPORT_ADMIN" },
    );
    expect(selfRole.status).toBe(StatusCodes.FORBIDDEN);

    const selfStatus = await updateUserAccountStatusService(
      superActor,
      String(superAdmin._id),
      { accountStatus: "deactivated" },
    );
    expect(selfStatus.status).toBe(StatusCodes.FORBIDDEN);

    // Another super admin cannot demote/deactivate the last active super admin
    const fakeOtherActor: AdminActor = {
      _id: new mongoose.Types.ObjectId(),
      name: "Other",
      adminId: "TSK-ADM-999999",
      adminRole: "SUPER_ADMIN",
    };
    const lastStatus = await updateUserAccountStatusService(
      fakeOtherActor,
      String(superAdmin._id),
      { accountStatus: "deactivated" },
    );
    expect(lastStatus.status).toBe(StatusCodes.CONFLICT);

    const lastDemote = await updateAdministratorRoleService(
      fakeOtherActor,
      String(superAdmin._id),
      { adminRole: "SUPPORT_ADMIN" },
    );
    expect(lastDemote.status).toBe(StatusCodes.CONFLICT);

    // Role change succeeds & writes audit log
    const roleUpdated = await updateAdministratorRoleService(
      superActor,
      String(opsAdmin._id),
      { adminRole: "SUPPORT_ADMIN", reason: "Reassigned to support" },
    );
    expect(roleUpdated.status).toBe(StatusCodes.OK);
    expect(roleUpdated.data.administrator.adminRole).toBe("SUPPORT_ADMIN");

    // Deactivation revokes tokens and bumps adminTokenVersion
    const statusUpdated = await updateUserAccountStatusService(
      superActor,
      String(opsAdmin._id),
      { accountStatus: "deactivated", reason: "Offboarded" },
    );
    expect(statusUpdated.status).toBe(StatusCodes.OK);
    expect(statusUpdated.data.administrator.accountStatus).toBe("deactivated");
    expect(await Token.countDocuments({ user: opsAdmin._id })).toBe(0);

    // Resend invitation on pending admin
    const pendingAdmin = await User.create({
      name: "Pending Admin",
      email: "pending-admin@troski.test",
      adminId: "TSK-ADM-777777",
      role: "admin",
      adminRole: "SUPPORT_ADMIN",
      accountStatus: "pending",
      invitationTokenHash: "old-hash",
      invitationExpiresAt: new Date(Date.now() + 60_000),
    });

    const resendRes = await resendAdministratorInvitationService(
      superActor,
      String(pendingAdmin._id),
    );
    expect(resendRes.status).toBe(StatusCodes.OK);

    const updatedPending = await User.findById(pendingAdmin._id).select(
      "+invitationTokenHash",
    );
    expect(updatedPending!.invitationTokenHash).not.toBe("old-hash");

    expect(
      await AuditLog.countDocuments({ targetType: "administrator" }),
    ).toBe(3);
    expect(
      await MessageLog.countDocuments({ messageType: "admin_invitation" }),
    ).toBe(1);
  });
});
