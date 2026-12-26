import { jest } from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import app from "../app";
import User from "../models/User";
import Token from "../models/Token";
import AuditLog from "../models/AuditLog";
import MessageLog from "../models/MessageLog";
import { createJWT } from "../utils/token.utils";
import { ADMIN_PERMISSIONS, ROLE_PERMISSIONS } from "../types/admin.types";
import { hasAdminPermission } from "../middleware/auth.middleware";
import { sanitizeAuditPayload } from "../services/admin/audit.service";
import {
  maskEmail,
  maskPhone,
  maskRecipient,
  escapeRegex,
  buildDateRangeFilter,
} from "../utils/admin.utils";
import { AdminRoleType } from "../types/user.types";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key";

const makeAdminJwt = (
  adminRole: AdminRoleType,
  id = new mongoose.Types.ObjectId(),
) => {
  const token = createJWT({
    payload: {
      user: {
        _id: id,
        name: `Test ${adminRole}`,
        role: "admin",
        accountStatus: "active",
        adminRole,
        adminId: "TSK-ADM-000001",
        adminTokenVersion: 0,
      },
    },
    expiresIn: "15m",
  });
  return { id, token };
};

const mockAuthenticatedAdmin = (
  adminRole: AdminRoleType,
  accountStatus: "active" | "pending" | "suspended" | "deactivated" = "active",
) => {
  const { id, token } = makeAdminJwt(adminRole);

  jest.spyOn(User, "findById").mockReturnValue({
    select: (jest.fn() as any).mockResolvedValue({
      _id: id,
      name: `Test ${adminRole}`,
      role: "admin",
      adminRole,
      adminId: "TSK-ADM-000001",
      accountStatus,
      adminTokenVersion: 0,
    } as any),
  } as any);

  jest
    .spyOn(Token, "exists")
    .mockResolvedValue({ _id: new mongoose.Types.ObjectId() } as any);

  return { id, token };
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Phase 1 Main Admin — permission matrix", () => {
  it("grants SUPER_ADMIN every Phase 1 permission", () => {
    for (const permission of ADMIN_PERMISSIONS) {
      expect(hasAdminPermission("SUPER_ADMIN", permission)).toBe(true);
    }
  });

  it("grants OPERATIONS_ADMIN onboarding & ops permissions without admin management", () => {
    expect(hasAdminPermission("OPERATIONS_ADMIN", "overview.read")).toBe(true);
    expect(hasAdminPermission("OPERATIONS_ADMIN", "applications.read")).toBe(
      true,
    );
    expect(hasAdminPermission("OPERATIONS_ADMIN", "applications.approve")).toBe(
      true,
    );
    expect(hasAdminPermission("OPERATIONS_ADMIN", "applications.reject")).toBe(
      true,
    );
    expect(hasAdminPermission("OPERATIONS_ADMIN", "users.status.update")).toBe(
      false,
    );
    expect(hasAdminPermission("OPERATIONS_ADMIN", "drivers.read")).toBe(true);
    expect(hasAdminPermission("OPERATIONS_ADMIN", "drivers.details.read")).toBe(
      true,
    );
    expect(hasAdminPermission("OPERATIONS_ADMIN", "passengers.read")).toBe(
      true,
    );
    expect(
      hasAdminPermission("OPERATIONS_ADMIN", "passengers.details.read"),
    ).toBe(false);
    expect(hasAdminPermission("OPERATIONS_ADMIN", "audit.read")).toBe(true);
    expect(hasAdminPermission("OPERATIONS_ADMIN", "communications.read")).toBe(
      true,
    );
    expect(hasAdminPermission("OPERATIONS_ADMIN", "administrators.read")).toBe(
      false,
    );
    expect(
      hasAdminPermission("OPERATIONS_ADMIN", "administrators.manage"),
    ).toBe(false);
  });

  it("restricts FINANCE_ADMIN strictly to general overview", () => {
    expect(ROLE_PERMISSIONS.FINANCE_ADMIN).toEqual(["overview.read"]);
    for (const permission of ADMIN_PERMISSIONS) {
      expect(hasAdminPermission("FINANCE_ADMIN", permission)).toBe(
        permission === "overview.read",
      );
    }
  });

  it("grants SUPPORT_ADMIN passenger/support read access without applications or admin mgmt", () => {
    expect(hasAdminPermission("SUPPORT_ADMIN", "overview.read")).toBe(true);
    expect(hasAdminPermission("SUPPORT_ADMIN", "passengers.read")).toBe(true);
    expect(hasAdminPermission("SUPPORT_ADMIN", "passengers.details.read")).toBe(
      true,
    );
    expect(hasAdminPermission("SUPPORT_ADMIN", "drivers.read")).toBe(true);
    expect(hasAdminPermission("SUPPORT_ADMIN", "drivers.details.read")).toBe(
      false,
    );
    expect(hasAdminPermission("SUPPORT_ADMIN", "communications.read")).toBe(
      true,
    );
    expect(hasAdminPermission("SUPPORT_ADMIN", "audit.read")).toBe(true);
    expect(hasAdminPermission("SUPPORT_ADMIN", "applications.read")).toBe(
      false,
    );
    expect(hasAdminPermission("SUPPORT_ADMIN", "applications.approve")).toBe(
      false,
    );
    expect(hasAdminPermission("SUPPORT_ADMIN", "users.status.update")).toBe(
      false,
    );
    expect(hasAdminPermission("SUPPORT_ADMIN", "administrators.read")).toBe(
      false,
    );
    expect(hasAdminPermission("SUPPORT_ADMIN", "administrators.manage")).toBe(
      false,
    );
  });
});

describe("Phase 1 Main Admin — route protection & role enforcement (no DB)", () => {
  const routes: Array<{
    method: "get" | "patch" | "post";
    path: string;
    body?: object;
  }> = [
    { method: "get", path: "/api/v1/admin/overview" },
    { method: "get", path: "/api/v1/admin/applications" },
    {
      method: "get",
      path: "/api/v1/admin/applications/507f1f77bcf86cd799439011",
    },
    {
      method: "patch",
      path: "/api/v1/admin/applications/507f1f77bcf86cd799439011/approve",
    },
    {
      method: "patch",
      path: "/api/v1/admin/applications/507f1f77bcf86cd799439011/reject",
      body: { rejectionReason: "Blurry license photo" },
    },
    { method: "get", path: "/api/v1/admin/drivers" },
    { method: "get", path: "/api/v1/admin/drivers/507f1f77bcf86cd799439011" },
    { method: "get", path: "/api/v1/admin/passengers" },
    {
      method: "get",
      path: "/api/v1/admin/passengers/507f1f77bcf86cd799439011",
    },
    { method: "get", path: "/api/v1/admin/audit-logs" },
    {
      method: "get",
      path: "/api/v1/admin/audit-logs/507f1f77bcf86cd799439011",
    },
    { method: "get", path: "/api/v1/admin/messages" },
    { method: "get", path: "/api/v1/admin/messages/507f1f77bcf86cd799439011" },
    { method: "get", path: "/api/v1/admin/administrators" },
    {
      method: "patch",
      path: "/api/v1/admin/users/507f1f77bcf86cd799439011/status",
      body: { accountStatus: "suspended" },
    },
    {
      method: "get",
      path: "/api/v1/admin/administrators/507f1f77bcf86cd799439011",
    },
    {
      method: "patch",
      path: "/api/v1/admin/administrators/507f1f77bcf86cd799439011/role",
      body: { adminRole: "SUPPORT_ADMIN" },
    },
    {
      method: "patch",
      path: "/api/v1/admin/administrators/507f1f77bcf86cd799439011/status",
      body: { accountStatus: "deactivated" },
    },
    {
      method: "patch",
      path: "/api/v1/admin/users/507f1f77bcf86cd799439011/status",
      body: { accountStatus: "suspended" },
    },
    {
      method: "post",
      path: "/api/v1/admin/administrators/507f1f77bcf86cd799439011/resend-invitation",
    },
  ];

  it("rejects unauthenticated requests on every Phase 1 admin route with 401", async () => {
    for (const r of routes) {
      const res = await request(app)[r.method](r.path).send(r.body);
      expect(res.status).toBe(401);
    }
  });

  it("rejects passengers and drivers from admin endpoints with 403 even with forged adminRole in body", async () => {
    for (const role of ["passenger", "driver"] as const) {
      const token = createJWT({
        payload: {
          user: {
            _id: new mongoose.Types.ObjectId(),
            name: `Test ${role}`,
            role,
            accountStatus: "active",
          },
        },
      });

      const res = await request(app)
        .patch("/api/v1/admin/applications/507f1f77bcf86cd799439011/approve")
        .set("Authorization", `Bearer ${token}`)
        .send({ adminRole: "SUPER_ADMIN", role: "admin" });

      expect(res.status).toBe(403);
    }
  });

  it("blocks FINANCE_ADMIN from operational, governance, and communication endpoints", async () => {
    const { token } = mockAuthenticatedAdmin("FINANCE_ADMIN");
    const forbiddenPaths: Array<{
      method: "get" | "patch" | "post";
      path: string;
      body?: object;
    }> = [
      { method: "get", path: "/api/v1/admin/applications" },
      { method: "get", path: "/api/v1/admin/drivers" },
      { method: "get", path: "/api/v1/admin/passengers" },
      { method: "get", path: "/api/v1/admin/audit-logs" },
      { method: "get", path: "/api/v1/admin/messages" },
      { method: "get", path: "/api/v1/admin/administrators" },
      {
        method: "patch",
        path: "/api/v1/admin/users/507f1f77bcf86cd799439011/status",
        body: { accountStatus: "suspended" },
      },
      { method: "post", path: "/api/v1/admin/payouts/run" },
    ];

    for (const r of forbiddenPaths) {
      const res = await request(app)
        [r.method](r.path)
        .set("Authorization", `Bearer ${token}`)
        .send(r.body);
      expect(res.status).toBe(403);
    }
  });

  it("blocks OPERATIONS_ADMIN from administrator management, passenger detail, and payout sweep", async () => {
    const { token } = mockAuthenticatedAdmin("OPERATIONS_ADMIN");
    const checks: Array<{
      method: "get" | "patch" | "post";
      path: string;
      body?: object;
    }> = [
      { method: "get", path: "/api/v1/admin/administrators" },
      {
        method: "patch",
        path: "/api/v1/admin/administrators/507f1f77bcf86cd799439011/role",
        body: { adminRole: "SUPER_ADMIN" },
      },
      {
        method: "patch",
        path: "/api/v1/admin/administrators/507f1f77bcf86cd799439011/status",
        body: { accountStatus: "deactivated" },
      },
      {
        method: "post",
        path: "/api/v1/admin/administrators/507f1f77bcf86cd799439011/resend-invitation",
      },
      {
        method: "get",
        path: "/api/v1/admin/passengers/507f1f77bcf86cd799439011",
      },
      { method: "post", path: "/api/v1/admin/payouts/run" },
    ];

    for (const r of checks) {
      const res = await request(app)
        [r.method](r.path)
        .set("Authorization", `Bearer ${token}`)
        .send(r.body);
      expect(res.status).toBe(403);
    }
  });

  it("blocks SUPPORT_ADMIN from applications, driver details, and administrator management", async () => {
    const { token } = mockAuthenticatedAdmin("SUPPORT_ADMIN");
    const checks: Array<{
      method: "get" | "patch" | "post";
      path: string;
      body?: object;
    }> = [
      { method: "get", path: "/api/v1/admin/applications" },
      {
        method: "patch",
        path: "/api/v1/admin/applications/507f1f77bcf86cd799439011/approve",
      },
      { method: "get", path: "/api/v1/admin/drivers/507f1f77bcf86cd799439011" },
      { method: "get", path: "/api/v1/admin/administrators" },
      { method: "post", path: "/api/v1/admin/payouts/run" },
    ];

    for (const r of checks) {
      const res = await request(app)
        [r.method](r.path)
        .set("Authorization", `Bearer ${token}`)
        .send(r.body);
      expect(res.status).toBe(403);
    }
  });

  it("validates reject reason and administrator role/status payloads", async () => {
    const { token } = mockAuthenticatedAdmin("SUPER_ADMIN");

    const badReject = await request(app)
      .patch("/api/v1/admin/applications/507f1f77bcf86cd799439011/reject")
      .set("Authorization", `Bearer ${token}`)
      .send({ rejectionReason: "x" });
    expect(badReject.status).toBe(400);

    const badRole = await request(app)
      .patch("/api/v1/admin/administrators/507f1f77bcf86cd799439011/role")
      .set("Authorization", `Bearer ${token}`)
      .send({ adminRole: "ROOT_GOD" });
    expect(badRole.status).toBe(400);

    const badStatus = await request(app)
      .patch("/api/v1/admin/administrators/507f1f77bcf86cd799439011/status")
      .set("Authorization", `Bearer ${token}`)
      .send({ accountStatus: "pending" });
    expect(badStatus.status).toBe(400);

    const badUserStatus = await request(app)
      .patch("/api/v1/admin/users/507f1f77bcf86cd799439011/status")
      .set("Authorization", `Bearer ${token}`)
      .send({ accountStatus: "pending" });
    expect(badUserStatus.status).toBe(400);
  });

  it("does not expose edit or delete endpoints for Audit Logs or Message Logs", async () => {
    const { token } = mockAuthenticatedAdmin("SUPER_ADMIN");
    const id = "507f1f77bcf86cd799439011";

    for (const path of [
      `/api/v1/admin/audit-logs/${id}`,
      `/api/v1/admin/messages/${id}`,
    ]) {
      const patchRes = await request(app)
        .patch(path)
        .set("Authorization", `Bearer ${token}`)
        .send({ action: "tampered" });
      const deleteRes = await request(app)
        .delete(path)
        .set("Authorization", `Bearer ${token}`);

      expect(patchRes.status).toBe(404);
      expect(deleteRes.status).toBe(404);
    }
  });

  it("returns 404 for deferred admin modules (not implemented prematurely)", async () => {
    const { token } = mockAuthenticatedAdmin("SUPER_ADMIN");
    const deferredPaths = [
      "/api/v1/admin/bookings",
      "/api/v1/admin/trips",
      "/api/v1/admin/demand",
      "/api/v1/admin/routes",
      "/api/v1/admin/support-cases",
      "/api/v1/admin/payments",
      "/api/v1/admin/refunds",
      "/api/v1/admin/reports",
      "/api/v1/admin/settings",
      "/api/v1/admin/passenger-history",
      "/api/v1/admin/driver-history",
    ];

    for (const path of deferredPaths) {
      const res = await request(app)
        .get(path)
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(404);
    }
  });

  it("enforces append-only / read-only mutation guards on AuditLog and MessageLog models", async () => {
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/append-only/i);
    await expect(
      AuditLog.updateOne({}, { $set: { reason: "x" } }),
    ).rejects.toThrow(/append-only/i);
    await expect(MessageLog.deleteMany({})).rejects.toThrow(/read-only/i);
    await expect(
      MessageLog.updateOne({}, { $set: { status: "sent" } }),
    ).rejects.toThrow(/read-only/i);
  });
});

describe("Phase 1 Main Admin — sanitization & masking utilities", () => {
  it("redacts sensitive fields recursively from audit payloads", () => {
    const sanitized = sanitizeAuditPayload({
      status: "approved",
      password: "secret",
      invitationTokenHash: "abc",
      nested: {
        pinHash: "123",
        apiKey: "key",
        ghanaCardImage: "https://example.com/card.png",
        safeNote: "verified",
      },
    }) as any;

    expect(sanitized.status).toBe("approved");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.invitationTokenHash).toBe("[REDACTED]");
    expect(sanitized.nested.pinHash).toBe("[REDACTED]");
    expect(sanitized.nested.apiKey).toBe("[REDACTED]");
    expect(sanitized.nested.ghanaCardImage).toBe("[REDACTED]");
    expect(sanitized.nested.safeNote).toBe("verified");
  });

  it("masks email/phone recipients and escapes regex input", () => {
    expect(maskEmail("kwame.mensah@troski.com")).toBe("kw***@troski.com");
    expect(maskPhone("+233241234567")).toBe("+233****567");
    expect(maskRecipient("ama@troski.com", "email")).toBe("am***@troski.com");
    expect(maskRecipient("+233201234567", "sms")).toBe("+233****567");
    expect(escapeRegex("a+b*(c)?")).toBe("a\\+b\\*\\(c\\)\\?");

    const dateRange = buildDateRangeFilter("2026-12-01", "2026-12-25");
    expect(dateRange?.$gte.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(dateRange?.$lte.toISOString()).toBe("2026-12-25T23:59:59.999Z");
  });
});
