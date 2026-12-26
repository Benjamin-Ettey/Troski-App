import { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import * as adminService from "../services/admin/admin.service";
import * as overviewService from "../services/admin/overview.service";
import * as applicationsService from "../services/admin/applications.service";
import * as driversService from "../services/admin/drivers.service";
import * as passengersService from "../services/admin/passengers.service";
import * as auditService from "../services/admin/audit.service";
import * as messagesService from "../services/admin/messages.service";
import * as administratorsService from "../services/admin/administrators.service";
import { AdminActor } from "../types/admin.types";
import {
  overviewQuerySchema,
  listApplicationsQuerySchema,
  listAdminDriversQuerySchema,
  listPassengersQuerySchema,
  listAuditLogsQuerySchema,
  listMessageLogsQuerySchema,
  listAdministratorsQuerySchema,
  updateUserAccountStatusSchema,
} from "../validators/admin.validator";

const getAdminActor = (req: Request): AdminActor => {
  const user = req.user!;
  const requestIdHeader = req.headers["x-request-id"];
  return {
    _id: user._id,
    name: user.name,
    adminId: user.adminId,
    adminRole: user.adminRole!,
    requestId:
      typeof requestIdHeader === "string" ? requestIdHeader : undefined,
    ip: req.ip || undefined,
    userAgent:
      typeof req.headers["user-agent"] === "string"
        ? req.headers["user-agent"]
        : undefined,
  };
};

const parseQuery = <T extends z.ZodTypeAny>(
  schema: T,
  req: Request,
  res: Response,
): z.infer<T> | null => {
  const result = schema.safeParse(req.query);
  if (!result.success) {
    res.status(StatusCodes.BAD_REQUEST).json({
      msg: "Validation failed",
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return null;
  }
  return result.data;
};

// --- Overview ---
export const getOverview = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = parseQuery(overviewQuerySchema, req, res);
  if (!query) return;

  const result = await overviewService.getOverviewService(
    getAdminActor(req),
    query,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

// --- Driver Applications ---
export const listApplications = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = parseQuery(listApplicationsQuerySchema, req, res);
  if (!query) return;

  const result = await applicationsService.listApplicationsService(query);
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const getApplicationById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await applicationsService.getApplicationByIdService(
    String(req.params.id),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const approveDriverApplication = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await applicationsService.approveDriverApplicationService(
    getAdminActor(req),
    String(req.params.id),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const rejectDriverApplication = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await applicationsService.rejectDriverApplicationService(
    getAdminActor(req),
    String(req.params.id),
    req.body,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

// --- Drivers ---
export const listDrivers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = parseQuery(listAdminDriversQuerySchema, req, res);
  if (!query) return;

  const result = await driversService.listAdminDriversService(
    getAdminActor(req),
    query,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const getDriverDetail = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await driversService.getAdminDriverByIdService(
    getAdminActor(req),
    String(req.params.driverId),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

// --- Passengers ---
export const listPassengers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = parseQuery(listPassengersQuerySchema, req, res);
  if (!query) return;

  const result = await passengersService.listPassengersService(
    getAdminActor(req),
    query,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const getPassengerById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await passengersService.getPassengerByIdService(
    getAdminActor(req),
    String(req.params.id),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

// --- Audit Logs ---
export const listAuditLogs = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = parseQuery(listAuditLogsQuerySchema, req, res);
  if (!query) return;

  const result = await auditService.listAuditLogsService(
    getAdminActor(req),
    query,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const getAuditLogById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await auditService.getAuditLogByIdService(
    getAdminActor(req),
    String(req.params.id),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

// --- Message Logs ---
export const listMessageLogs = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = parseQuery(listMessageLogsQuerySchema, req, res);
  if (!query) return;

  const result = await messagesService.listMessageLogsService(
    getAdminActor(req),
    query,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const getMessageLogById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await messagesService.getMessageLogByIdService(
    getAdminActor(req),
    String(req.params.id),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

// --- Administrator Management ---
export const listAdministrators = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = parseQuery(listAdministratorsQuerySchema, req, res);
  if (!query) return;

  const result = await administratorsService.listAdministratorsService(query);
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const getAdministratorById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await administratorsService.getAdministratorByIdService(
    String(req.params.id),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const updateAdministratorRole = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await administratorsService.updateAdministratorRoleService(
    getAdminActor(req),
    String(req.params.id),
    req.body,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const updateUserAccountStatus = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await adminService.updateUserAccountStatusService(
    getAdminActor(req),
    String(req.params.id),
    req.body,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const resendAdministratorInvitation = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result =
    await administratorsService.resendAdministratorInvitationService(
      getAdminActor(req),
      String(req.params.id),
    );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const listVehicles = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await adminService.listVehiclesService({
    status: req.query.status as string | undefined,
    page: req.query.page ? Number(req.query.page) : undefined,
    limit: req.query.limit ? Number(req.query.limit) : undefined,
  });
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const approveVehicleDetails = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await applicationsService.approveVehicleDetailsService(
    getAdminActor(req),
    String(req.params.vehicleId),
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};

export const rejectVehicleDetails = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await applicationsService.rejectVehicleDetailsService(
    getAdminActor(req),
    String(req.params.vehicleId),
    req.body,
  );
  res
    .status(result.status)
    .json({ message: result.message, data: result.data });
};
