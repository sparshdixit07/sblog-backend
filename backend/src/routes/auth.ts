import bcrypt from "bcryptjs";
import { Router } from "express";
import { pool } from "../db.js";
import { databaseRateLimit } from "../middleware/database-rate-limit.js";

interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: "writer" | "admin";
  created_at: Date;
}

interface LoginUser extends PublicUser {
  password: string;
}

const authRouter = Router();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidEmail(email: string): boolean {
  return email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

authRouter.post(
  "/register",
  databaseRateLimit("web-register", 5, 60 * 60 * 1000),
  async (req, res) => {
  const body: unknown = req.body;
  if (
    !isRecord(body) ||
    typeof body.name !== "string" ||
    typeof body.email !== "string" ||
    typeof body.password !== "string"
  ) {
    return res.status(400).json({ message: "Name, email, and password are required" });
  }

  const name = body.name.trim();
  const email = body.email.trim().toLowerCase();
  const { password } = body;

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail && email === adminEmail) {
    return res.status(403).json({ message: "This reserved Admin email cannot be used for public registration" });
  }

  if (!name || !email || !password) {
    return res.status(400).json({ message: "Name, email, and password are required" });
  }
  if (name.length > 100) {
    return res.status(400).json({ message: "Name must be 100 characters or fewer" });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: "Enter a valid email address" });
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ message: "Password must be 8–72 bytes long" });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query<PublicUser>(
      `INSERT INTO users (name, email, password)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role, created_at`,
      [name, email, passwordHash]
    );

    return res.status(201).json({
      message: "Registration successful",
      user: result.rows[0],
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ message: "Email already registered" });
    }

    console.error("Registration request failed");
    return res.status(500).json({ message: "Internal server error" });
  }
  }
);

authRouter.post(
  "/login",
  databaseRateLimit("web-login", 10, 15 * 60 * 1000),
  async (req, res) => {
  const body: unknown = req.body;
  if (
    !isRecord(body) ||
    typeof body.email !== "string" ||
    typeof body.password !== "string" ||
    (body.requestedRole !== "writer" && body.requestedRole !== "admin")
  ) {
    return res.status(400).json({ message: "Email, password, and a valid login role are required" });
  }

  const email = body.email.trim().toLowerCase();
  const { password } = body;
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    const result = await pool.query<LoginUser & { is_active: boolean }>(
      "SELECT id, name, email, password, role, created_at, is_active FROM users WHERE email = $1",
      [email]
    );
    const user = result.rows[0];

    if (
      !user ||
      !user.is_active ||
      Buffer.byteLength(password, "utf8") > 72 ||
      !(await bcrypt.compare(password, user.password))
    ) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.role !== body.requestedRole) {
      return res.status(403).json({ message: "This account does not have the selected login role" });
    }

    return res.status(200).json({
      message: "Login successful",
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      }
    );
  } catch {
    console.error("Login request failed");
    return res.status(500).json({ message: "Internal server error" });
  }
});

export default authRouter;
