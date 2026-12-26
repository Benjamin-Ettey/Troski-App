import mongoose from "mongoose";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { StatusCodes } from "http-status-codes";
import app from "../app";
import User from "../models/User";
import Token from "../models/Token";
import {
  registerAdminService,
  acceptAdminInvitationService,
  loginAdminService,
  forgotAdminPasswordService,
  resetAdminPasswordService,
  generateAdminId,
} from "../services/auth/local/admin/adminAuth.service";
import { bootstrapSuperAdmin } from "../../scripts/bootstrap-super-admin";
import { createJWT } from "../utils/token.utils";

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
  // Use dbName option instead of new URL(), which rejects multi-host mongodb:// replica-set URIs.
  await mongoose.connect(base, { dbName: TEST_DB_NAME });
  if (mongoose.connection.name !== TEST_DB_NAME) {
    const landed = mongoose.connection.name;
    await mongoose.disconnect();
    throw new Error(`Refusing to run tests against non-test DB "${landed}"`);
  }
  // Ensure unique partial indexes exist before concurrent tests run.
  await User.syncIndexes();
};

const clearDb = async (): Promise<void> => {
  assertTestDb();
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
};

const closeTestDb = async (): Promise<void> => {
  assertTestDb();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

const ORIGINAL_FRONTEND_URL = process.env.ADMIN_FRONTEND_URL;
const ORIGINAL_JWT_SECRET = process.env.JWT_SECRET;
const ORIGINAL_BREVO_API_KEY = process.env.BREVO_API_KEY;
const ORIGINAL_BREVO_SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL;

const SUPER_ADMIN_PASSWORD = "SuperStrongPassword!1";
const ADMIN_PASSWORD = "AdminStrongPassword!1";
const NEW_ADMIN_PASSWORD = "NewAdminPassword!2";

let fetchSpy: jest.SpiedFunction<typeof globalThis.fetch> | undefined;
let lastEmailHtml = "";
let lastEmailTo = "";

const mockEmailSuccess = () => {
  fetchSpy?.mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? "{}"));
    lastEmailHtml = body.htmlContent ?? "";
    lastEmailTo = body.to?.[0]?.email ?? "";
    return {
      ok: true,
      json: async () => ({ messageId: "test-msg-id" }),
    } as Response;
  });
};

const mockEmailFailure = () => {
  fetchSpy?.mockImplementation(async () => {
    return {
      ok: false,
      json: async () => ({ message: "simulated provider failure" }),
    } as Response;
  });
};

const extractTokenFromEmail = (pathSegment: string): string => {
  const regex = new RegExp(`${pathSegment}\\?token=([^"&<\\s]+)`);
  const match = lastEmailHtml.match(regex);
  if (!match) {
    throw new Error(`Could not find token for ${pathSegment} in email HTML`);
  }
  return decodeURIComponent(match[1]);
};

const loginViaService = async (email: string, password: string) => {
  const result = await loginAdminService(
    { email, password },
    "127.0.0.1",
    "jest",
  );
  if (!result.cookieData) {
    throw new Error(
      `Expected login success for ${email}, got ${result.status}`,
    );
  }
  return {
    result,
    accessToken: createJWT({
      payload: { user: result.cookieData.user },
      expiresIn: "15m",
    }),
    refreshToken: createJWT({
      payload: {
        user: result.cookieData.user,
        refreshToken: result.cookieData.refreshToken,
      },
      expiresIn: "30d",
    }),
  };
};

const loginViaApi = async (email: string, password: string) =>
  request(app).post("/api/v1/auth/admin/login").send({ email, password });

beforeAll(async () => {
  process.env.ADMIN_FRONTEND_URL = "https://admin.troski.test/";
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key";
  process.env.BREVO_API_KEY = "test-brevo-key";
  process.env.BREVO_SENDER_EMAIL = "noreply@troski.test";
  await connectTestDb();
});

beforeEach(() => {
  lastEmailHtml = "";
  lastEmailTo = "";
  fetchSpy = jest.spyOn(globalThis, "fetch");
  mockEmailSuccess();
});

afterEach(async () => {
  fetchSpy?.mockRestore();
  if (mongoose.connection.name === TEST_DB_NAME) {
    await clearDb();
  }
});

afterAll(async () => {
  process.env.ADMIN_FRONTEND_URL = ORIGINAL_FRONTEND_URL;
  process.env.JWT_SECRET = ORIGINAL_JWT_SECRET;
  process.env.BREVO_API_KEY = ORIGINAL_BREVO_API_KEY;
  process.env.BREVO_SENDER_EMAIL = ORIGINAL_BREVO_SENDER_EMAIL;
  if (mongoose.connection.name === TEST_DB_NAME) {
    await closeTestDb();
  }
});

describe("Admin Auth — Super Admin bootstrap & ID generation", () => {
  it("repairs the legacy phone-number index before creating an admin without a phone", async () => {
    await User.collection.dropIndex("phoneNumber_1_role_1");
    await User.collection.createIndex(
      { phoneNumber: 1, role: 1 },
      { unique: true },
    );

    const result = await bootstrapSuperAdmin({
      name: "Root Super Admin",
      email: "super@troski.test",
      password: SUPER_ADMIN_PASSWORD,
    });

    expect(result.created).toBe(true);
    const index = (await User.collection.listIndexes().toArray()).find(
      (item) => item.name === "phoneNumber_1_role_1",
    );
    expect(index?.partialFilterExpression).toEqual({
      phoneNumber: { $exists: true, $type: "string" },
    });
  });

  it("creates the first Super Admin with a hashed password and refuses to overwrite", async () => {
    const first = await bootstrapSuperAdmin({
      name: "Root Super Admin",
      email: "  SUPER@Troski.Test ",
      password: SUPER_ADMIN_PASSWORD,
    });

    expect(first.created).toBe(true);
    if (first.created) {
      expect(first.adminId).toBe("TSK-ADM-000001");
      expect(first.email).toBe("super@troski.test");
    }

    const stored = await User.findOne({ email: "super@troski.test" }).select(
      "+password",
    );
    expect(stored).not.toBeNull();
    expect(stored!.role).toBe("admin");
    expect(stored!.adminRole).toBe("SUPER_ADMIN");
    expect(stored!.accountStatus).toBe("active");
    expect(stored!.password).not.toBe(SUPER_ADMIN_PASSWORD);
    expect(await bcrypt.compare(SUPER_ADMIN_PASSWORD, stored!.password!)).toBe(
      true,
    );

    const second = await bootstrapSuperAdmin({
      name: "Second Super Admin",
      email: "other-super@troski.test",
      password: SUPER_ADMIN_PASSWORD,
    });

    expect(second.created).toBe(false);
    expect(await User.countDocuments({ role: "admin" })).toBe(1);
  });

  it("generates unique, collision-safe admin IDs under concurrency", async () => {
    const ids = await Promise.all(
      Array.from({ length: 10 }, () => generateAdminId()),
    );
    expect(new Set(ids).size).toBe(10);
    for (const id of ids) {
      expect(id).toMatch(/^TSK-ADM-\d{6}$/);
    }
  });
});

describe("Admin Auth — invitation, acceptance, RBAC, and email rollback", () => {
  let superAdminToken = "";
  let superAdminId = "";

  beforeEach(async () => {
    const boot = await bootstrapSuperAdmin({
      name: "Root Super Admin",
      email: "super@troski.test",
      password: SUPER_ADMIN_PASSWORD,
    });
    expect(boot.created).toBe(true);
    const { result, accessToken } = await loginViaService(
      "super@troski.test",
      SUPER_ADMIN_PASSWORD,
    );
    expect(result.status).toBe(StatusCodes.OK);
    superAdminToken = accessToken;
    superAdminId = result.data.admin._id;
  });

  it("allows SUPER_ADMIN to invite another admin, stores only token hash, and sends email", async () => {
    const inviteRes = await request(app)
      .post("/api/v1/auth/admin/register")
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({
        name: "Ops Lead",
        email: "  OPS@Troski.Test ",
        adminRole: "OPERATIONS_ADMIN",
        role: "passenger",
      });

    expect(inviteRes.status).toBe(StatusCodes.CREATED);
    expect(inviteRes.body.data.admin.adminId).toMatch(/^TSK-ADM-\d{6}$/);
    expect(inviteRes.body.data.admin.email).toBe("ops@troski.test");
    expect(inviteRes.body.data.admin.role).toBe("admin");
    expect(inviteRes.body.data.admin.adminRole).toBe("OPERATIONS_ADMIN");
    expect(inviteRes.body.data.admin.accountStatus).toBe("pending");
    expect(inviteRes.body.accessToken).toBeUndefined();
    expect(inviteRes.body.refreshToken).toBeUndefined();
    expect(inviteRes.headers["set-cookie"]).toBeUndefined();

    expect(lastEmailTo).toBe("ops@troski.test");
    const rawToken = extractTokenFromEmail("/admin/accept-invitation");
    expect(lastEmailHtml).toContain(
      "https://admin.troski.test/admin/accept-invitation?token=",
    );
    expect(lastEmailHtml).toContain(inviteRes.body.data.admin.adminId);
    expect(lastEmailHtml).toContain("OPERATIONS_ADMIN");

    const stored = await User.findOne({ email: "ops@troski.test" }).select(
      "+password +invitationTokenHash +invitationExpiresAt",
    );
    expect(stored).not.toBeNull();
    expect(stored!.password).toBeUndefined();
    expect(stored!.invitationTokenHash).not.toBe(rawToken);
    expect(stored!.invitationTokenHash).toBe(
      crypto.createHash("sha256").update(rawToken).digest("hex"),
    );
  });

  it("rejects duplicate email invitations and invalid admin roles", async () => {
    const badRoleRes = await request(app)
      .post("/api/v1/auth/admin/register")
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({
        name: "Bad Role",
        email: "bad@troski.test",
        adminRole: "GOD_MODE",
      });
    expect(badRoleRes.status).toBe(StatusCodes.BAD_REQUEST);

    const first = await registerAdminService(
      {
        name: "Finance One",
        email: "finance@troski.test",
        adminRole: "FINANCE_ADMIN",
      },
      superAdminId,
    );
    expect(first.status).toBe(StatusCodes.CREATED);

    const dup = await registerAdminService(
      {
        name: "Finance Dup",
        email: "FINANCE@troski.test",
        adminRole: "SUPPORT_ADMIN",
      },
      superAdminId,
    );
    expect(dup.status).toBe(StatusCodes.CONFLICT);
  });

  it("rolls back the pending admin record when invitation email delivery fails", async () => {
    mockEmailFailure();

    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      const res = await registerAdminService(
        {
          name: "Ghost Admin",
          email: "ghost@troski.test",
          adminRole: "SUPPORT_ADMIN",
        },
        superAdminId,
      );
      expect(res.status).toBe(StatusCodes.INTERNAL_SERVER_ERROR);
    } finally {
      consoleSpy.mockRestore();
    }

    const stored = await User.findOne({ email: "ghost@troski.test" });
    expect(stored).toBeNull();
  });

  it("accepts a valid invitation atomically, rejects reuse and expired/invalid tokens, and blocks non-SUPER_ADMIN invites", async () => {
    await registerAdminService(
      {
        name: "Ops Lead",
        email: "ops@troski.test",
        adminRole: "OPERATIONS_ADMIN",
      },
      superAdminId,
    );
    const rawToken = extractTokenFromEmail("/admin/accept-invitation");

    // Pending account cannot log in
    const pendingLogin = await loginAdminService(
      { email: "ops@troski.test", password: ADMIN_PASSWORD },
      "127.0.0.1",
      "jest",
    );
    expect(pendingLogin.status).toBe(StatusCodes.UNAUTHORIZED);

    // Invalid token rejected
    const invalidAccept = await acceptAdminInvitationService({
      token: "invalid-token",
      password: ADMIN_PASSWORD,
    });
    expect(invalidAccept.status).toBe(StatusCodes.BAD_REQUEST);

    // Concurrent acceptance — only one succeeds
    const [r1, r2] = await Promise.all([
      acceptAdminInvitationService({
        token: rawToken,
        password: ADMIN_PASSWORD,
      }),
      acceptAdminInvitationService({
        token: rawToken,
        password: ADMIN_PASSWORD,
      }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([StatusCodes.OK, StatusCodes.BAD_REQUEST]);

    // Reuse rejected
    const reuse = await acceptAdminInvitationService({
      token: rawToken,
      password: ADMIN_PASSWORD,
    });
    expect(reuse.status).toBe(StatusCodes.BAD_REQUEST);

    // Stored token cleared and password hashed
    const stored = await User.findOne({ email: "ops@troski.test" }).select(
      "+password +invitationTokenHash +invitationExpiresAt",
    );
    expect(stored!.accountStatus).toBe("active");
    expect(stored!.adminRole).toBe("OPERATIONS_ADMIN");
    expect(stored!.invitationTokenHash).toBeUndefined();
    expect(stored!.invitationExpiresAt).toBeUndefined();
    expect(await bcrypt.compare(ADMIN_PASSWORD, stored!.password!)).toBe(true);

    // Newly activated OPERATIONS_ADMIN can log in and hit /admin/me
    const opsLogin = await loginViaApi("ops@troski.test", ADMIN_PASSWORD);
    expect(opsLogin.status).toBe(StatusCodes.OK);
    expect(opsLogin.body.data.admin.adminRole).toBe("OPERATIONS_ADMIN");
    const opsToken = opsLogin.body.accessToken;

    const meRes = await request(app)
      .get("/api/v1/auth/admin/me")
      .set("Authorization", `Bearer ${opsToken}`);
    expect(meRes.status).toBe(StatusCodes.OK);
    expect(meRes.body.data.admin.email).toBe("ops@troski.test");
    expect(meRes.body.data.admin.password).toBeUndefined();

    // OPERATIONS_ADMIN cannot invite another admin
    const forbiddenInvite = await request(app)
      .post("/api/v1/auth/admin/register")
      .set("Authorization", `Bearer ${opsToken}`)
      .send({
        name: "Unauthorized Invite",
        email: "unauth@troski.test",
        adminRole: "SUPPORT_ADMIN",
      });
    expect(forbiddenInvite.status).toBe(StatusCodes.FORBIDDEN);

    // Expired token rejected
    await registerAdminService(
      {
        name: "Expired Admin",
        email: "expired@troski.test",
        adminRole: "SUPPORT_ADMIN",
      },
      superAdminId,
    );
    const expiredToken = extractTokenFromEmail("/admin/accept-invitation");
    await User.updateOne(
      { email: "expired@troski.test" },
      { $set: { invitationExpiresAt: new Date(Date.now() - 1000) } },
    );
    const expiredAccept = await acceptAdminInvitationService({
      token: expiredToken,
      password: ADMIN_PASSWORD,
    });
    expect(expiredAccept.status).toBe(StatusCodes.BAD_REQUEST);
  });

  it("blocks FINANCE_ADMIN and SUPPORT_ADMIN from inviting admins", async () => {
    for (const adminRole of ["FINANCE_ADMIN", "SUPPORT_ADMIN"] as const) {
      const email = `${adminRole.toLowerCase()}@troski.test`;
      await registerAdminService(
        { name: adminRole, email, adminRole },
        superAdminId,
      );
      const token = extractTokenFromEmail("/admin/accept-invitation");
      await acceptAdminInvitationService({ token, password: ADMIN_PASSWORD });
      const login = await loginViaService(email, ADMIN_PASSWORD);
      expect(login.result.status).toBe(StatusCodes.OK);

      const res = await request(app)
        .post("/api/v1/auth/admin/register")
        .set("Authorization", `Bearer ${login.accessToken}`)
        .send({
          name: "Another",
          email: `target-${adminRole.toLowerCase()}@troski.test`,
          adminRole: "SUPPORT_ADMIN",
        });
      expect(res.status).toBe(StatusCodes.FORBIDDEN);
    }
  });
});

describe("Admin Auth — login restrictions, logout, and password recovery", () => {
  beforeEach(async () => {
    await bootstrapSuperAdmin({
      name: "Root Super Admin",
      email: "super@troski.test",
      password: SUPER_ADMIN_PASSWORD,
    });
  });

  it("rejects wrong password, deactivated admin, and passenger/driver emails on admin login", async () => {
    const wrong = await loginViaApi("super@troski.test", "WrongPass!1");
    expect(wrong.status).toBe(StatusCodes.UNAUTHORIZED);

    await User.create({
      name: "Passenger User",
      email: "passenger@troski.test",
      phoneNumber: "+233240000111",
      pinHash: "123456",
      role: "passenger",
      phoneVerified: true,
    });

    const passengerAttempt = await loginAdminService(
      { email: "passenger@troski.test", password: "AnyPassword!1" },
      "127.0.0.1",
      "jest",
    );
    expect(passengerAttempt.status).toBe(StatusCodes.UNAUTHORIZED);

    // Log in first, then deactivate admin and ensure both login and existing token fail
    const { accessToken: activeToken } = await loginViaService(
      "super@troski.test",
      SUPER_ADMIN_PASSWORD,
    );

    await User.updateOne(
      { email: "super@troski.test" },
      { $set: { accountStatus: "deactivated" } },
    );

    const meAfterDeactivate = await request(app)
      .get("/api/v1/auth/admin/me")
      .set("Authorization", `Bearer ${activeToken}`);
    expect(meAfterDeactivate.status).toBe(StatusCodes.FORBIDDEN);

    const loginAfterDeactivate = await loginAdminService(
      { email: "super@troski.test", password: SUPER_ADMIN_PASSWORD },
      "127.0.0.1",
      "jest",
    );
    expect(loginAfterDeactivate.status).toBe(StatusCodes.FORBIDDEN);
  });

  it("revokes session tokens on logout so existing bearer tokens stop working", async () => {
    const { accessToken: token } = await loginViaService(
      "super@troski.test",
      SUPER_ADMIN_PASSWORD,
    );

    const logoutRes = await request(app)
      .delete("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${token}`);
    expect(logoutRes.status).toBe(StatusCodes.OK);

    const afterLogout = await request(app)
      .get("/api/v1/auth/admin/me")
      .set("Authorization", `Bearer ${token}`);
    expect(afterLogout.status).toBe(StatusCodes.UNAUTHORIZED);
  });

  it("handles forgot/reset password with generic responses, expiry, single-use atomicity, and session revocation", async () => {
    const { accessToken: oldAccessToken, refreshToken: oldRefreshToken } =
      await loginViaService("super@troski.test", SUPER_ADMIN_PASSWORD);

    // Nonexistent email gets same generic 200 response
    const unknownRes = await forgotAdminPasswordService({
      email: "nobody@troski.test",
    });
    expect(unknownRes.status).toBe(StatusCodes.OK);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Eligible admin gets same generic message and receives reset email
    const knownRes = await forgotAdminPasswordService({
      email: "super@troski.test",
    });
    expect(knownRes.status).toBe(StatusCodes.OK);
    expect(knownRes.message).toBe(unknownRes.message);
    expect(lastEmailTo).toBe("super@troski.test");
    const rawResetToken = extractTokenFromEmail("/admin/reset-password");

    // Token stored hashed only
    const storedBefore = await User.findOne({
      email: "super@troski.test",
    }).select("+passwordResetTokenHash");
    expect(storedBefore!.passwordResetTokenHash).toBe(
      crypto.createHash("sha256").update(rawResetToken).digest("hex"),
    );

    // Invalid token rejected
    const badReset = await resetAdminPasswordService({
      token: "bogus-token",
      password: NEW_ADMIN_PASSWORD,
    });
    expect(badReset.status).toBe(StatusCodes.BAD_REQUEST);

    // Expired token rejected (temporarily backdate)
    await User.updateOne(
      { email: "super@troski.test" },
      { $set: { passwordResetExpiresAt: new Date(Date.now() - 1000) } },
    );
    const expiredReset = await resetAdminPasswordService({
      token: rawResetToken,
      password: NEW_ADMIN_PASSWORD,
    });
    expect(expiredReset.status).toBe(StatusCodes.BAD_REQUEST);

    // Restore future expiry and consume atomically in parallel
    await User.updateOne(
      { email: "super@troski.test" },
      { $set: { passwordResetExpiresAt: new Date(Date.now() + 60_000) } },
    );
    const [r1, r2] = await Promise.all([
      resetAdminPasswordService({
        token: rawResetToken,
        password: NEW_ADMIN_PASSWORD,
      }),
      resetAdminPasswordService({
        token: rawResetToken,
        password: NEW_ADMIN_PASSWORD,
      }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([
      StatusCodes.OK,
      StatusCodes.BAD_REQUEST,
    ]);

    // All previous sessions invalidated
    expect(await Token.countDocuments({})).toBe(0);

    const oldMe = await request(app)
      .get("/api/v1/auth/admin/me")
      .set("Authorization", `Bearer ${oldAccessToken}`);
    expect(oldMe.status).toBe(StatusCodes.UNAUTHORIZED);

    const oldRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: oldRefreshToken });
    expect(oldRefresh.status).toBe(StatusCodes.UNAUTHORIZED);

    // Old password rejected, new password succeeds
    const oldPwLogin = await loginViaApi(
      "super@troski.test",
      SUPER_ADMIN_PASSWORD,
    );
    expect(oldPwLogin.status).toBe(StatusCodes.UNAUTHORIZED);

    const newPwLogin = await loginViaApi(
      "super@troski.test",
      NEW_ADMIN_PASSWORD,
    );
    expect(newPwLogin.status).toBe(StatusCodes.OK);

    // Even after a NEW login creates a Token row, old accessToken stays invalid due to adminTokenVersion bump
    const staleAfterRelogin = await request(app)
      .get("/api/v1/auth/admin/me")
      .set("Authorization", `Bearer ${oldAccessToken}`);
    expect(staleAfterRelogin.status).toBe(StatusCodes.UNAUTHORIZED);
  });
});
