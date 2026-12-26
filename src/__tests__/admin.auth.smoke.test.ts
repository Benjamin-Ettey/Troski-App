import request from "supertest";
import mongoose from "mongoose";
import app from "../app";
import { createJWT } from "../utils/token.utils";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key";

describe("Admin Auth — route wiring & authorization (no DB)", () => {
  it("POST /admin/register requires authentication", async () => {
    const res = await request(app).post("/api/v1/auth/admin/register").send({
      name: "Ops Admin",
      email: "ops@troski.test",
      adminRole: "OPERATIONS_ADMIN",
    });
    expect(res.status).toBe(401);
  });

  it("GET /admin/me requires authentication", async () => {
    const res = await request(app).get("/api/v1/auth/admin/me");
    expect(res.status).toBe(401);
  });

  it("rejects passengers from POST /admin/register", async () => {
    const passengerToken = createJWT({
      payload: {
        user: {
          _id: new mongoose.Types.ObjectId(),
          name: "Ama Passenger",
          role: "passenger",
          accountStatus: "active",
        },
      },
    });

    const res = await request(app)
      .post("/api/v1/auth/admin/register")
      .set("Authorization", `Bearer ${passengerToken}`)
      .send({
        name: "Ops Admin",
        email: "ops@troski.test",
        adminRole: "OPERATIONS_ADMIN",
      });

    expect(res.status).toBe(403);
  });

  it("rejects drivers from POST /admin/register", async () => {
    const driverToken = createJWT({
      payload: {
        user: {
          _id: new mongoose.Types.ObjectId(),
          name: "Kojo Driver",
          role: "driver",
          accountStatus: "active",
        },
      },
    });

    const res = await request(app)
      .post("/api/v1/auth/admin/register")
      .set("Authorization", `Bearer ${driverToken}`)
      .send({
        name: "Ops Admin",
        email: "ops@troski.test",
        adminRole: "OPERATIONS_ADMIN",
      });

    expect(res.status).toBe(403);
  });

  it("rejects passengers and drivers from GET /admin/me", async () => {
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
        .get("/api/v1/auth/admin/me")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(403);
    }
  });

  it("validates POST /admin/login requires email and password", async () => {
    const res = await request(app).post("/api/v1/auth/admin/login").send({
      adminId: "TSK-ADM-000001",
      password: "Password!123",
    });

    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Validation failed");
  });

  it("validates POST /admin/accept-invitation enforces password match and strength", async () => {
    const weakRes = await request(app)
      .post("/api/v1/auth/admin/accept-invitation")
      .send({
        token: "some-token",
        password: "weak",
        confirmPassword: "weak",
      });
    expect(weakRes.status).toBe(400);

    const mismatchRes = await request(app)
      .post("/api/v1/auth/admin/accept-invitation")
      .send({
        token: "some-token",
        password: "StrongPassword!1",
        confirmPassword: "StrongPassword!2",
      });
    expect(mismatchRes.status).toBe(400);
  });

  it("validates POST /admin/reset-password enforces password match and strength", async () => {
    const res = await request(app)
      .post("/api/v1/auth/admin/reset-password")
      .send({
        token: "reset-token",
        password: "Password1",
        confirmPassword: "Password1",
      });
    expect(res.status).toBe(400);
  });
});
