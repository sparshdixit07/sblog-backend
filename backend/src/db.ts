import "dotenv/config";
import { Pool } from "pg";

const configuredConnectionString = process.env.DATABASE_URL;

if (!configuredConnectionString) {
  throw new Error("DATABASE_URL must be configured");
}

const databaseUrl = new URL(configuredConnectionString);
const sslMode = databaseUrl.searchParams.get("sslmode")?.toLowerCase();
const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const isLocalDatabase = localHosts.has(databaseUrl.hostname.toLowerCase());
if (sslMode === "disable" && !isLocalDatabase) {
  throw new Error("TLS may only be disabled for a local development database");
}
if (
  sslMode &&
  !["disable", "require", "verify-ca", "verify-full"].includes(sslMode)
) {
  throw new Error("DATABASE_URL must require TLS for remote databases");
}
databaseUrl.searchParams.delete("sslmode");

export const pool = new Pool({
  connectionString: databaseUrl.toString(),
  ssl: isLocalDatabase && (!sslMode || sslMode === "disable")
    ? false
    : { rejectUnauthorized: true },
  connectionTimeoutMillis: 10_000,
});

export async function verifyDatabaseSchema(): Promise<void> {
  const result = await pool.query<{ ready: boolean }>(`
    SELECT
      to_regclass('public.users') IS NOT NULL
      AND to_regclass('public.blogs') IS NOT NULL
      AND to_regclass('public.mobile_sessions') IS NOT NULL
      AND to_regclass('public.mobile_refresh_tokens') IS NOT NULL
      AND to_regclass('public.password_reset_tokens') IS NOT NULL
      AND to_regclass('public.user_preferences') IS NOT NULL
      AND to_regclass('public.notifications') IS NOT NULL
      AND to_regclass('public.admin_activity') IS NOT NULL
      AND to_regclass('public.api_rate_limits') IS NOT NULL
      AND to_regclass('public.email_outbox') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'is_active'
      )
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'blogs' AND column_name = 'category'
      ) AS ready
  `);
  if (!result.rows[0]?.ready) {
    throw new Error("Required database migrations are not applied");
  }
}