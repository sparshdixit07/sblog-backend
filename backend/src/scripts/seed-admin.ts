import bcrypt from "bcryptjs";
import "dotenv/config";
import { pool } from "../db.js";

async function seedAdmin(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (
    !email ||
    !password ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error("A valid ADMIN_EMAIL and an 8–72 byte ADMIN_PASSWORD must be configured");
  }

  const existing = await pool.query<{ id: number }>(
    "SELECT id FROM users WHERE email = $1",
    [email]
  );
  if (existing.rows[0]) {
    await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [
      existing.rows[0].id,
    ]);
    console.log("Configured admin account verified; existing password was preserved.");
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ('Base Auth Admin', $1, $2, 'admin')`,
    [email, passwordHash]
  );
  console.log("Configured admin account created.");
}

void seedAdmin()
  .catch(() => {
    console.error("Admin account setup failed; check the local environment and database.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
