import { Router } from "express";
import validate from "../middleware/validation.middleware";
import { requireAdminPermission } from "../middleware/auth.middleware";
import {
  approveDriverApplicationSchema,
  rejectDriverApplicationSchema,
  rejectVehicleDetailsSchema,
  updateAdministratorRoleSchema,
  updateUserAccountStatusSchema,
} from "../validators/admin.validator";
import {
  getOverview,
  listApplications,
  getApplicationById,
  approveDriverApplication,
  rejectDriverApplication,
  listDrivers,
  getDriverDetail,
  listPassengers,
  getPassengerById,
  listAuditLogs,
  getAuditLogById,
  listMessageLogs,
  getMessageLogById,
  listAdministrators,
  getAdministratorById,
  updateAdministratorRole,
  updateUserAccountStatus,
  resendAdministratorInvitation,
  listVehicles,
  approveVehicleDetails,
  rejectVehicleDetails,
} from "../controllers/admin.controller";

const router = Router();

// Overview (role-scoped real platform stats)
router.get("/overview", requireAdminPermission("overview.read"), getOverview);

// Driver Applications
router.get(
  "/driver/applications",
  requireAdminPermission("applications.read"),
  listApplications,
);
router.get(
  "/driver/applications/:id",
  requireAdminPermission("applications.read"),
  getApplicationById,
);
router.patch(
  "/driver/applications/:id/approve",
  requireAdminPermission("applications.review", "applications.approve"),
  validate(approveDriverApplicationSchema),
  approveDriverApplication,
);
router.patch(
  "/driver/applications/:id/reject",
  requireAdminPermission("applications.review", "applications.reject"),
  validate(rejectDriverApplicationSchema),
  rejectDriverApplication,
);

// Drivers
router.get("/drivers", requireAdminPermission("drivers.read"), listDrivers);
router.get(
  "/drivers/:driverId",
  requireAdminPermission("drivers.details.read"),
  getDriverDetail,
);

// Passengers
router.get(
  "/passengers",
  requireAdminPermission("passengers.read"),
  listPassengers,
);
router.get(
  "/passengers/:id",
  requireAdminPermission("passengers.details.read"),
  getPassengerById,
);

// Audit Logs (append-only, read-only via API)
router.get("/audit-logs", requireAdminPermission("audit.read"), listAuditLogs);
router.get(
  "/audit-logs/:id",
  requireAdminPermission("audit.read"),
  getAuditLogById,
);

// Message Logs (read-only via API)
router.get(
  "/messages",
  requireAdminPermission("communications.read"),
  listMessageLogs,
);
router.get(
  "/messages/:id",
  requireAdminPermission("communications.read"),
  getMessageLogById,
);

// Administrator Management (SUPER_ADMIN only)
router.get(
  "/administrators",
  requireAdminPermission("administrators.read"),
  listAdministrators,
);
router.get(
  "/administrators/:id",
  requireAdminPermission("administrators.read"),
  getAdministratorById,
);
router.patch(
  "/administrators/:id/role",
  requireAdminPermission("administrators.manage", "administrators.role.update"),
  validate(updateAdministratorRoleSchema),
  updateAdministratorRole,
);
router.patch(
  "/users/:id/status",
  requireAdminPermission("users.status.update"),
  validate(updateUserAccountStatusSchema),
  updateUserAccountStatus,
);
router.post(
  "/administrators/:id/resend-invitation",
  requireAdminPermission(
    "administrators.manage",
    "administrators.invitation.resend",
  ),
  resendAdministratorInvitation,
);

// Vehicles
router.get(
  "/vehicles",
  requireAdminPermission("applications.read"),
  listVehicles,
);

router.patch(
  "/vehicle/:vehicleId/approve",
  requireAdminPermission("applications.review", "applications.approve"),
  approveVehicleDetails,
);
router.patch(
  "/vehicle/:vehicleId/reject",
  requireAdminPermission("applications.review", "applications.reject"),
  validate(rejectVehicleDetailsSchema),
  rejectVehicleDetails,
);

export default router;
