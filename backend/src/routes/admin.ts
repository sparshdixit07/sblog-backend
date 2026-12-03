import { Router } from "express";
import { pool } from "../db.js";
import {
  paginationInfo,
  parsePagination,
  parseSearch,
} from "../http/pagination.js";
import requireAuthenticatedUser, {
  requireRole,
} from "../middleware/authentication.js";

const adminRouter = Router();
adminRouter.use(requireAuthenticatedUser, requireRole("admin"));

adminRouter.get("/users", async (req, res) => {
  const pagination = parsePagination(req);
  const search = parseSearch(req);
  if (!pagination || search === null) {
    return res.status(400).json({ message: "Invalid page, page size, or search query" });
  }
  const values: Array<string | number> = [];
  let where = "";
  if (search) {
    values.push(`%${search}%`);
    where = `WHERE name ILIKE $1 OR email ILIKE $1`;
  }
  const count = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM users ${where}`,
    values
  );
  const limitParameter = values.length + 1;
  const offsetParameter = values.length + 2;
  const result = await pool.query(
    `SELECT id, name, email, role, is_active, created_at
     FROM users ${where}
     ORDER BY created_at DESC
     LIMIT $${limitParameter} OFFSET $${offsetParameter}`,
    [...values, pagination.limit, pagination.offset]
  );
  const total = count.rows[0]?.total ?? 0;
  return res.status(200).json({
    users: result.rows,
    pagination: paginationInfo(pagination, total),
  });
});

adminRouter.get("/activity", async (req, res) => {
  const pagination = parsePagination(req);
  const search = parseSearch(req);
  if (!pagination || search === null) {
    return res.status(400).json({ message: "Invalid page, page size, or search query" });
  }
  const values: Array<string | number> = [];
  let where = "";
  if (search) {
    values.push(`%${search}%`);
    where = `WHERE b.title ILIKE $1 OR u.name ILIKE $1`;
  }
  const count = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
     FROM admin_activity a
     JOIN users u ON u.id = a.admin_id
     LEFT JOIN blogs b ON b.id = a.blog_id
     ${where}`,
    values
  );
  const limitParameter = values.length + 1;
  const offsetParameter = values.length + 2;
  const result = await pool.query(
    `SELECT a.id, a.action, a.reason, a.created_at, a.blog_id,
            b.title AS blog_title, u.name AS admin_name, u.email AS admin_email
     FROM admin_activity a
     JOIN users u ON u.id = a.admin_id
     LEFT JOIN blogs b ON b.id = a.blog_id
     ${where}
     ORDER BY a.created_at DESC
     LIMIT $${limitParameter} OFFSET $${offsetParameter}`,
    [...values, pagination.limit, pagination.offset]
  );
  const total = count.rows[0]?.total ?? 0;
  return res.status(200).json({
    activity: result.rows,
    pagination: paginationInfo(pagination, total),
  });
});

export default adminRouter;
