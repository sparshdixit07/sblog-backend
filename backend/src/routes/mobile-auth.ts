import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import { Router } from "express";
import { isUsablePasswordResetToken } from "../auth/password-reset.js";
import { pool } from "../db.js";
import {
  createPasswordResetUrl,
  transactionalEmailService,
} from "../email/service.js";
import {
  accessTokenLifetimeSeconds,
  createAccessToken,
  createOpaqueRefreshToken,
  hashRefreshToken,
  refreshTokenLifetimeMs,
} from "../auth/mobile-tokens.js";
import {
  getAuthenticatedUser,
  requireMobileUser,
} from "../middleware/authentication.js";
import requireAuthenticatedUser from "../middleware/authentication.js";
import { databaseRateLimit } from "../middleware/database-rate-limit.js";

interface MobileUser {
  id: number;
  name: string;
  email: string;
  role: "writer" | "admin";
  created_at: Date;
}

interface LoginRow extends MobileUser {
  password: string;
  is_active: boolean;
}

interface RefreshSessionRow {
  id: number;
  session_id: string;
  user_id: number;
  name: string;
  email: string;
  role: "writer" | "admin";
  is_active: boolean;
  token_expires_at: Date;
  token_used_at: Date | null;
  token_revoked_at: Date | null;
  session_expires_at: Date;
  session_revoked_at: Date | null;
}

interface PasswordResetRow {
  user_id: number;
  role: string;
  is_active: boolean;
  used_at: Date | null;
  expires_at: Date;
}

const mobileAuthRouter = Router();
const dummyPasswordHash = bcrypt.hash("unavailable-account-password", 12);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidEmail(email: string): boolean {
  return email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function passwordIsValid(password: string): boolean {
  return password.length >= 8 && Buffer.byteLength(password, "utf8") <= 72;
}

function mobileTokenSecretConfigured(): boolean {
  const secret = process.env.MOBILE_ACCESS_TOKEN_SECRET;
  return Boolean(secret && Buffer.byteLength(secret, "utf8") >= 32);
}

function publicUser(user: MobileUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.created_at,
  };
}

async function createSession(user: MobileUser) {
  const sessionId = randomUUID();
  const refreshToken = createOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(Date.now() + refreshTokenLifetimeMs);
  const accessToken = await createAccessToken(user.id, sessionId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO mobile_sessions (id, user_id, expires_at)
       VALUES ($1, $2, $3)`,
      [sessionId, user.id, expiresAt]
    );
    await client.query(
      `INSERT INTO mobile_refresh_tokens (session_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [sessionId, tokenHash, expiresAt]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return {
    accessToken,
    refreshToken,
    expiresIn: accessTokenLifetimeSeconds,
    user: publicUser(user),
  };
}

mobileAuthRouter.post(
  "/mobile/login",
  databaseRateLimit("mobile-login", 10, 15 * 60 * 1000),
  async (req, res) => {
    const body: unknown = req.body;
    if (
      !isRecord(body) ||
      typeof body.email !== "string" ||
      typeof body.password !== "string"
    ) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    const email = body.email.trim().toLowerCase();
    const password = body.password;
    if (!isValidEmail(email) || password.length === 0 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (!mobileTokenSecretConfigured()) {
      return res.status(503).json({ message: "Mobile authentication is not configured" });
    }

    const result = await pool.query<LoginRow>(
      `SELECT id, name, email, password, role, created_at, is_active
       FROM users WHERE email = $1`,
      [email]
    );
    const user = result.rows[0];
    const passwordHash = user?.password ?? (await dummyPasswordHash);
    const passwordMatches = await bcrypt.compare(password, passwordHash);
    if (!user || !user.is_active || !passwordMatches) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    return res.status(200).json(await createSession(user));
  }
);

mobileAuthRouter.post(
  "/mobile/refresh",
  databaseRateLimit("mobile-refresh", 30, 15 * 60 * 1000, false),
  async (req, res) => {
    const body: unknown = req.body;
    if (!isRecord(body) || typeof body.refreshToken !== "string" || body.refreshToken.length > 128) {
      return res.status(400).json({ message: "A valid refresh token is required" });
    }
    if (!mobileTokenSecretConfigured()) {
      return res.status(503).json({ message: "Mobile authentication is not configured" });
    }

    const currentHash = hashRefreshToken(body.refreshToken);
    const client = await pool.connect();
    let response: Awaited<ReturnType<typeof createSession>> | null = null;
    let authFailure = false;
    try {
      await client.query("BEGIN");
      const current = await client.query<RefreshSessionRow>(
        `SELECT t.id, t.session_id, s.user_id, u.name, u.email, u.role, u.is_active,
                t.expires_at AS token_expires_at, t.used_at AS token_used_at,
                t.revoked_at AS token_revoked_at, s.expires_at AS session_expires_at,
                s.revoked_at AS session_revoked_at
         FROM mobile_refresh_tokens t
         JOIN mobile_sessions s ON s.id = t.session_id
         JOIN users u ON u.id = s.user_id
         WHERE t.token_hash = $1
         FOR UPDATE OF t, s`,
        [currentHash]
      );
      const row = current.rows[0];
      if (!row) {
        authFailure = true;
        await client.query("COMMIT");
      } else if (row.token_used_at) {
        await client.query(
          `UPDATE mobile_sessions SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
           WHERE id = $1`,
          [row.session_id]
        );
        await client.query(
          `UPDATE mobile_refresh_tokens SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
           WHERE session_id = $1`,
          [row.session_id]
        );
        authFailure = true;
        await client.query("COMMIT");
      } else if (
        row.token_revoked_at ||
        row.session_revoked_at ||
        new Date(row.token_expires_at).getTime() <= Date.now() ||
        new Date(row.session_expires_at).getTime() <= Date.now() ||
        !row.is_active
      ) {
        authFailure = true;
        await client.query("COMMIT");
      } else {
        const nextToken = createOpaqueRefreshToken();
        const nextHash = hashRefreshToken(nextToken);
        const nextExpiresAt = new Date(Date.now() + refreshTokenLifetimeMs);
        const nextSession = await client.query(
          `UPDATE mobile_sessions SET last_used_at = CURRENT_TIMESTAMP, expires_at = $2
           WHERE id = $1 AND revoked_at IS NULL`,
          [row.session_id, nextExpiresAt]
        );
        if (nextSession.rowCount !== 1) {
          authFailure = true;
          await client.query("COMMIT");
        } else {
          const accessToken = await createAccessToken(row.user_id, row.session_id);
          await client.query(
            `UPDATE mobile_refresh_tokens
             SET used_at = CURRENT_TIMESTAMP, replaced_by_hash = $2
             WHERE id = $1 AND used_at IS NULL AND revoked_at IS NULL`,
            [row.id, nextHash]
          );
          await client.query(
            `INSERT INTO mobile_refresh_tokens (session_id, token_hash, expires_at)
             VALUES ($1, $2, $3)`,
            [row.session_id, nextHash, nextExpiresAt]
          );
          await client.query("COMMIT");
          response = {
            accessToken,
            refreshToken: nextToken,
            expiresIn: accessTokenLifetimeSeconds,
            user: publicUser({
              id: row.user_id,
              name: row.name,
              email: row.email,
              role: row.role,
              created_at: new Date(),
            }),
          };
        }
      }
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    if (authFailure || !response) {
      return res.status(401).json({ message: "Session expired or revoked" });
    }
    return res.status(200).json(response);
  }
);

mobileAuthRouter.post(
  "/mobile/logout",
  requireAuthenticatedUser,
  requireMobileUser,
  async (req, res) => {
    const user = getAuthenticatedUser(req);
    const sessionId = req.authenticatedSessionId;
    if (!sessionId) {
      return res.status(401).json({ message: "Authentication required" });
    }
    await pool.query(
      `UPDATE mobile_sessions SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
       WHERE id = $1 AND user_id = $2`,
      [sessionId, user.id]
    );
    await pool.query(
      `UPDATE mobile_refresh_tokens SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
       WHERE session_id = $1`,
      [sessionId]
    );
    return res.status(200).json({ message: "Signed out" });
  }
);

mobileAuthRouter.post(
  "/mobile/logout-all",
  requireAuthenticatedUser,
  requireMobileUser,
  async (req, res) => {
    const user = getAuthenticatedUser(req);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE mobile_sessions SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
         WHERE user_id = $1`,
        [user.id]
      );
      await client.query(
        `UPDATE mobile_refresh_tokens SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
         WHERE session_id IN (SELECT id FROM mobile_sessions WHERE user_id = $1)`,
        [user.id]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return res.status(200).json({ message: "All mobile sessions signed out" });
  }
);

mobileAuthRouter.get(
  "/mobile/me",
  requireAuthenticatedUser,
  requireMobileUser,
  async (req, res) => {
    const user = getAuthenticatedUser(req);
    const result = await pool.query<MobileUser>(
      "SELECT id, name, email, role, created_at FROM users WHERE id = $1",
      [user.id]
    );
    const currentUser = result.rows[0];
    if (!currentUser) {
      return res.status(401).json({ message: "Authentication required" });
    }
    return res.status(200).json({ user: publicUser(currentUser) });
  }
);

mobileAuthRouter.patch(
  "/mobile/me",
  requireAuthenticatedUser,
  requireMobileUser,
  async (req, res) => {
    const user = getAuthenticatedUser(req);
    const body: unknown = req.body;
    if (!isRecord(body) || typeof body.name !== "string") {
      return res.status(400).json({ message: "A display name is required" });
    }
    const name = body.name.trim();
    if (!name || name.length > 100) {
      return res.status(400).json({ message: "Name must be between 1 and 100 characters" });
    }
    const result = await pool.query<MobileUser>(
      `UPDATE users SET name = $1
       WHERE id = $2 AND is_active = TRUE
       RETURNING id, name, email, role, created_at`,
      [name, user.id]
    );
    const updatedUser = result.rows[0];
    if (!updatedUser) {
      return res.status(401).json({ message: "Authentication required" });
    }
    return res.status(200).json({ user: publicUser(updatedUser) });
  }
);

mobileAuthRouter.get(
  "/mobile/preferences",
  requireAuthenticatedUser,
  requireMobileUser,
  async (req, res) => {
    const user = getAuthenticatedUser(req);
    await pool.query(
      `INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [user.id]
    );
    const result = await pool.query(
      `SELECT notifications_enabled, story_updates, editorial_feedback
       FROM user_preferences WHERE user_id = $1`,
      [user.id]
    );
    return res.status(200).json({ preferences: result.rows[0] });
  }
);

mobileAuthRouter.patch(
  "/mobile/preferences",
  requireAuthenticatedUser,
  requireMobileUser,
  async (req, res) => {
    const user = getAuthenticatedUser(req);
    const body: unknown = req.body;
    const allowedFields = new Set([
      "notificationsEnabled",
      "storyUpdates",
      "editorialFeedback",
    ]);
    if (!isRecord(body)) {
      return res.status(400).json({ message: "Invalid preferences" });
    }
    const updates: Array<[string, boolean]> = [];
    for (const [inputField, column] of [
      ["notificationsEnabled", "notifications_enabled"],
      ["storyUpdates", "story_updates"],
      ["editorialFeedback", "editorial_feedback"],
    ] as const) {
      const value = body[inputField];
      if (value !== undefined) {
        if (typeof value !== "boolean") {
          return res.status(400).json({ message: "Preference values must be boolean" });
        }
        updates.push([column, value]);
      }
    }
    if (updates.length === 0 || Object.keys(body).some((key) => !allowedFields.has(key))) {
      return res.status(400).json({ message: "Provide at least one supported preference" });
    }
    await pool.query(
      `INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [user.id]
    );
    for (const [column, value] of updates) {
      await pool.query(
        `UPDATE user_preferences SET ${column} = $1, updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $2`,
        [value, user.id]
      );
    }
    const result = await pool.query(
      `SELECT notifications_enabled, story_updates, editorial_feedback
       FROM user_preferences WHERE user_id = $1`,
      [user.id]
    );
    return res.status(200).json({ preferences: result.rows[0] });
  }
);

mobileAuthRouter.post(
  "/password/forgot",
  databaseRateLimit("password-recovery", 5, 60 * 60 * 1000),
  async (req, res) => {
    const genericResponse = {
      message: "If an account matches that email, a reset link will be sent.",
    };
    const body: unknown = req.body;
    if (!isRecord(body) || typeof body.email !== "string") {
      return res.status(400).json({ message: "A valid email address is required" });
    }
    const email = body.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "A valid email address is required" });
    }
    if (!transactionalEmailService.isConfigured) {
      console.error("Password-reset email requested while Resend is not configured");
      return res.status(202).json(genericResponse);
    }

    const userResult = await pool.query<
      Pick<MobileUser, "id" | "name" | "email" | "role"> & { is_active: boolean }
    >(
      `SELECT id, name, email, role, is_active FROM users
       WHERE email = $1 AND role = 'writer' AND is_active = TRUE`,
      [email]
    );
    const user = userResult.rows[0];
    if (!user) {
      return res.status(202).json(genericResponse);
    }
    const resetToken = randomBytes(32).toString("base64url");
    const tokenHash = hashRefreshToken(resetToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
         WHERE user_id = $1 AND used_at IS NULL`,
        [user.id]
      );
      await client.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [user.id, tokenHash, expiresAt]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    const delivered = await transactionalEmailService.sendPasswordReset(
      user,
      createPasswordResetUrl(resetToken),
    );
    if (!delivered) {
      try {
        await pool.query(
        `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
         WHERE token_hash = $1 AND used_at IS NULL`,
        [tokenHash]
        );
      } catch (error) {
        console.error("Could not invalidate an unsent password-reset token", {
          error: error instanceof Error ? error.name : "UnknownError",
        });
      }
    }
    return res.status(202).json(genericResponse);
  }
);

mobileAuthRouter.post(
  "/password/reset",
  databaseRateLimit("password-reset", 5, 60 * 60 * 1000, false),
  async (req, res) => {
    const body: unknown = req.body;
    if (
      !isRecord(body) ||
      typeof body.token !== "string" ||
      typeof body.password !== "string" ||
      body.token.length > 128 ||
      !passwordIsValid(body.password)
    ) {
      return res.status(400).json({ message: "Provide a valid reset token and an 8–72 byte password" });
    }
    const passwordHash = await bcrypt.hash(body.password, 12);
    const tokenHash = hashRefreshToken(body.token);
    const client = await pool.connect();
    let updated = false;
    try {
      await client.query("BEGIN");
      const token = await client.query<PasswordResetRow>(
        `SELECT t.user_id, u.role, u.is_active, t.used_at, t.expires_at
         FROM password_reset_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = $1
         FOR UPDATE OF t, u`,
        [tokenHash]
      );
      const reset = token.rows[0];
      if (!isUsablePasswordResetToken(reset)) {
        await client.query("ROLLBACK");
      } else {
        const userUpdate = await client.query(
          `UPDATE users SET password = $1
           WHERE id = $2 AND role = 'writer' AND is_active = TRUE`,
          [passwordHash, reset.user_id]
        );
        if (userUpdate.rowCount === 1) {
          await client.query(
            `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
             WHERE user_id = $1 AND used_at IS NULL`,
            [reset.user_id]
          );
          await client.query(
            `UPDATE mobile_sessions SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
             WHERE user_id = $1`,
            [reset.user_id]
          );
          await client.query(
            `UPDATE mobile_refresh_tokens SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
             WHERE session_id IN (SELECT id FROM mobile_sessions WHERE user_id = $1)`,
            [reset.user_id]
          );
          updated = true;
          await client.query("COMMIT");
        } else {
          await client.query("ROLLBACK");
        }
      }
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    if (!updated) {
      return res.status(400).json({ message: "This reset link is invalid or has expired" });
    }
    return res.status(200).json({
      message: "Password reset successful. Sign in with your new password.",
    });
  }
);

export default mobileAuthRouter;
