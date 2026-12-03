import { timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { pool } from "../db.js";
import { verifyAccessToken } from "../auth/mobile-tokens.js";

export type UserRole = "writer" | "admin";

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      authenticatedUser?: AuthenticatedUser;
      authenticatedSessionId?: string;
      authMethod?: "mobile" | "internal";
    }
  }
}

function isValidUserId(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d{0,9}$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : null;
}

async function loadActiveUser(userId: number): Promise<AuthenticatedUser | null> {
  const result = await pool.query<AuthenticatedUser & { is_active: boolean }>(
    `SELECT id, name, email, role, is_active FROM users WHERE id = $1`,
    [userId]
  );
  const user = result.rows[0];
  return user?.is_active ? user : null;
}

const requireAuthenticatedUser: RequestHandler = async (req, res, next) => {
  const authorization = req.get("authorization");
  if (authorization) {
    const match = /^Bearer ([^\s]+)$/i.exec(authorization);
    if (!match?.[1]) {
      return res.status(401).json({ message: "Authentication required" });
    }
    const claims = await verifyAccessToken(match[1]);
    if (!claims) {
      return res.status(401).json({ message: "Session expired or revoked" });
    }

    const result = await pool.query<
      AuthenticatedUser & { is_active: boolean; session_active: boolean }
    >(
      `SELECT u.id, u.name, u.email, u.role, u.is_active,
              (s.revoked_at IS NULL AND s.expires_at > CURRENT_TIMESTAMP) AS session_active
       FROM mobile_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.user_id = $2`,
      [claims.sessionId, claims.userId]
    );
    const user = result.rows[0];
    if (!user?.is_active || !user.session_active) {
      return res.status(401).json({ message: "Session expired or revoked" });
    }
    req.authenticatedUser = user;
    req.authenticatedSessionId = claims.sessionId;
    req.authMethod = "mobile";
    return next();
  }

  const configuredSecret = process.env.INTERNAL_API_SECRET;
  if (!configuredSecret || Buffer.byteLength(configuredSecret, "utf8") < 32) {
    return res.status(503).json({ message: "Internal API authentication is not configured" });
  }
  const providedSecret = req.get("x-internal-api-secret");
  if (!providedSecret) {
    return res.status(401).json({ message: "Authentication required" });
  }
  const expected = Buffer.from(configuredSecret, "utf8");
  const actual = Buffer.from(providedSecret, "utf8");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return res.status(401).json({ message: "Authentication required" });
  }

  const userId = isValidUserId(req.get("x-authenticated-user-id"));
  if (userId === null) {
    return res.status(401).json({ message: "Authentication required" });
  }
  const user = await loadActiveUser(userId);
  if (!user) {
    return res.status(401).json({ message: "Authentication required" });
  }
  req.authenticatedUser = user;
  req.authMethod = "internal";
  return next();
};

export const requireMobileUser: RequestHandler = (req, res, next) => {
  if (req.authMethod !== "mobile") {
    return res.status(403).json({ message: "This action requires a mobile session" });
  }
  return next();
};

export function requireRole(role: UserRole): RequestHandler {
  return (req, res, next) => {
    if (!req.authenticatedUser) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (req.authenticatedUser.role !== role) {
      return res.status(403).json({ message: "You are not allowed to perform this action" });
    }
    return next();
  };
}

export function getAuthenticatedUser(req: Request): AuthenticatedUser {
  if (!req.authenticatedUser) {
    throw new Error("Authenticated user missing after authorization middleware");
  }
  return req.authenticatedUser;
}

export default requireAuthenticatedUser;
