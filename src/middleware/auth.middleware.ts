import Token from "../models/Token";
import User from "../models/User";
import { isTokenValid, attachCookiesToResponse } from "../utils/token.utils";
import { StatusCodes } from "http-status-codes";
import { Request, Response, NextFunction } from "express";
import { TokenUser, RoleType, AdminRoleType } from "../types/user.types";
import { AdminPermission, ROLE_PERMISSIONS } from "../types/admin.types";

type AuthPayload = {
  user: TokenUser;
  refreshToken?: string;
};

const verifyActiveAdmin = async (
  tokenUser: TokenUser,
): Promise<
  { ok: true; user: TokenUser } | { ok: false; status: number; msg: string }
> => {
  const admin = await User.findById(tokenUser._id).select(
    "name role adminRole adminId accountStatus +adminTokenVersion",
  );

  if (!admin || admin.role !== "admin") {
    return {
      ok: false,
      status: StatusCodes.UNAUTHORIZED,
      msg: "Authentication Invalid",
    };
  }

  if (admin.accountStatus !== "active") {
    const msg =
      admin.accountStatus === "deactivated"
        ? "Account has been deactivated"
        : admin.accountStatus === "suspended"
          ? "Account is suspended"
          : "Account is not active";
    return { ok: false, status: StatusCodes.FORBIDDEN, msg };
  }

  if ((tokenUser.adminTokenVersion ?? -1) !== (admin.adminTokenVersion ?? 0)) {
    return {
      ok: false,
      status: StatusCodes.UNAUTHORIZED,
      msg: "Authentication Invalid",
    };
  }

  return {
    ok: true,
    user: {
      _id: admin._id,
      name: admin.name,
      role: admin.role as RoleType,
      accountStatus: admin.accountStatus,
      adminRole: admin.adminRole as AdminRoleType,
      adminId: admin.adminId ?? undefined,
      adminTokenVersion: admin.adminTokenVersion ?? 0,
    },
  };
};

export const authenticateUser = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  let { accessToken, refreshToken } = req.signedCookies;

  // Mobile App Fallback: Check for Bearer token in headers
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    accessToken = authHeader.split(" ")[1];
  }

  try {
    if (accessToken) {
      const payload = isTokenValid(accessToken) as AuthPayload;

      if (payload.user.role === "admin") {
        const verified = await verifyActiveAdmin(payload.user);
        if (!verified.ok) {
          res.status(verified.status).json({ msg: verified.msg });
          return;
        }
        const activeSession = await Token.exists({
          user: verified.user._id,
          isValid: true,
        });
        if (!activeSession) {
          res
            .status(StatusCodes.UNAUTHORIZED)
            .json({ msg: "Authentication Invalid" });
          return;
        }
        req.user = verified.user;
        return next();
      }

      req.user = payload.user;
      return next();
    }

    // Web flow auto-refresh via cookies
    if (!refreshToken) {
      res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ msg: "Authentication Invalid" });
      return;
    }

    const payload = isTokenValid(refreshToken) as AuthPayload;

    const existingToken = await Token.findOne({
      user: payload.user._id,
      refreshToken: payload.refreshToken,
    });

    if (!existingToken || !existingToken.isValid) {
      res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ msg: "Authentication Invalid" });
      return;
    }

    let resolvedUser = payload.user;
    if (payload.user.role === "admin") {
      const verified = await verifyActiveAdmin(payload.user);
      if (!verified.ok) {
        res.status(verified.status).json({ msg: verified.msg });
        return;
      }
      resolvedUser = verified.user;
    }

    attachCookiesToResponse({
      res,
      user: resolvedUser,
      refreshToken: existingToken.refreshToken,
    });

    req.user = resolvedUser;
    next();
  } catch (error) {
    res
      .status(StatusCodes.UNAUTHORIZED)
      .json({ msg: "Authentication Invalid" });
  }
};

export const authorizeRoles = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(StatusCodes.FORBIDDEN).json({
        msg: "Unauthorized to access this route",
      });
      return;
    }
    next();
  };
};

export const authorizeAdminRoles = (...adminRoles: AdminRoleType[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || req.user.role !== "admin") {
      res.status(StatusCodes.FORBIDDEN).json({
        msg: "Unauthorized to access this route",
      });
      return;
    }

    if (!req.user.adminRole || !adminRoles.includes(req.user.adminRole)) {
      res.status(StatusCodes.FORBIDDEN).json({
        msg: "Insufficient administrator permissions to access this route",
      });
      return;
    }

    next();
  };
};

export const hasAdminPermission = (
  adminRole: AdminRoleType | undefined,
  permission: AdminPermission,
): boolean => {
  if (!adminRole) return false;
  return ROLE_PERMISSIONS[adminRole].includes(permission);
};

export const requireAdminPermission = (...permissions: AdminPermission[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || req.user.role !== "admin" || !req.user.adminRole) {
      res.status(StatusCodes.FORBIDDEN).json({
        msg: "Unauthorized to access this route",
      });
      return;
    }

    const allowed = permissions.every((permission) =>
      hasAdminPermission(req.user!.adminRole, permission),
    );

    if (!allowed) {
      res.status(StatusCodes.FORBIDDEN).json({
        msg: "Insufficient administrator permissions to access this route",
      });
      return;
    }

    next();
  };
};
