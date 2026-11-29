import bcrypt from "bcryptjs";
import "dotenv/config";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL must be configured");
}

export const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false,
  },
  connectionTimeoutMillis: 10_000,
});

export async function initializeDatabase(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'writer',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'writer'
  `);
  await pool.query("UPDATE users SET role = 'writer' WHERE role IS NULL");
  await pool.query(`
    ALTER TABLE users
      ALTER COLUMN role SET DEFAULT 'writer',
      ALTER COLUMN role SET NOT NULL
  `);
  await pool.query(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check
  `);
  await pool.query("UPDATE users SET role = 'admin' WHERE role = 'reviewer'");
  await pool.query("UPDATE users SET role = 'writer' WHERE role NOT IN ('writer', 'admin')");
  await pool.query(`
    ALTER TABLE users
      ADD CONSTRAINT users_role_check CHECK (role IN ('writer', 'admin'))
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS blogs (
      id SERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      content TEXT NOT NULL,
      author_id INTEGER NOT NULL REFERENCES users(id),
      reviewer_id INTEGER REFERENCES users(id),
      status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'pending_review', 'published', 'rejected')),
      review_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      submitted_at TIMESTAMPTZ,
      published_at TIMESTAMPTZ,
      reviewed_at TIMESTAMPTZ
    )
  `);
  await pool.query(`
    ALTER TABLE blogs
      ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS blogs_author_updated_at_idx
      ON blogs (author_id, updated_at DESC)
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS blogs_status_submitted_at_idx
      ON blogs (status, submitted_at DESC)
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS blogs_reviewer_status_idx
      ON blogs (reviewer_id, status)
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS blogs_status_published_at_idx
      ON blogs (status, published_at DESC)
  `);

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be configured");
  }

  const existingAdmin = await pool.query<{ id: number }>(
    "SELECT id FROM users WHERE email = $1",
    [adminEmail]
  );
  if (existingAdmin.rows.length === 0) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await pool.query(
      `INSERT INTO users (name, email, password, role)
       VALUES ('Base Auth Admin', $1, $2, 'admin')`,
      [adminEmail, passwordHash]
    );
  } else {
    await pool.query(
      "UPDATE users SET role = 'admin' WHERE id = $1",
      [existingAdmin.rows[0]?.id]
    );
  }
}