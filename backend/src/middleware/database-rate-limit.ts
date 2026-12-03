import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { pool } from "../db.js";

interface RateLimitRow {
  hits: number;
  reset_at: Date;
}

function emailFromBody(value: unknown): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return "";
  }
  const email = (value as Record<string, unknown>).email;
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 255) : "";
}

export function databaseRateLimit(
  namespace: string,
  maxHits: number,
  windowMs: number,
  includeEmail = true
): RequestHandler {
  return async (req, res, next) => {
    const identity = [
      namespace,
      req.ip ?? req.socket.remoteAddress ?? "unknown",
      ...(includeEmail ? [emailFromBody(req.body)] : []),
    ].join(":");
    const keyHash = createHash("sha256").update(identity, "utf8").digest("hex");

    try {
      const result = await pool.query<RateLimitRow>(
        `INSERT INTO api_rate_limits (key_hash, hits, reset_at)
         VALUES ($1, 1, CURRENT_TIMESTAMP + ($2 * INTERVAL '1 millisecond'))
         ON CONFLICT (key_hash) DO UPDATE SET
           hits = CASE
             WHEN api_rate_limits.reset_at <= CURRENT_TIMESTAMP THEN 1
             ELSE api_rate_limits.hits + 1
           END,
           reset_at = CASE
             WHEN api_rate_limits.reset_at <= CURRENT_TIMESTAMP
               THEN CURRENT_TIMESTAMP + ($2 * INTERVAL '1 millisecond')
             ELSE api_rate_limits.reset_at
           END
         RETURNING hits, reset_at`,
        [keyHash, windowMs]
      );
      const row = result.rows[0];
      if (!row) {
        return next(new Error("Rate-limit storage did not return a result"));
      }
      if (row.hits > maxHits) {
        const retryAfter = Math.max(
          1,
          Math.ceil((new Date(row.reset_at).getTime() - Date.now()) / 1000)
        );
        res.setHeader("Retry-After", String(retryAfter));
        return res.status(429).json({ message: "Too many requests. Try again later." });
      }
      return next();
    } catch {
      const error = new Error("Authentication rate limiting is unavailable") as Error & {
        status: number;
      };
      error.status = 503;
      return next(error);
    }
  };
}
