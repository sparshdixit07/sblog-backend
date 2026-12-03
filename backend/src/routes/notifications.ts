import { Router } from "express";
import { pool } from "../db.js";
import { paginationInfo, parsePagination } from "../http/pagination.js";
import requireAuthenticatedUser, {
  getAuthenticatedUser,
} from "../middleware/authentication.js";

const notificationsRouter = Router();

notificationsRouter.use(requireAuthenticatedUser);

notificationsRouter.get("/unread-count", async (req, res) => {
  const user = getAuthenticatedUser(req);
  const result = await pool.query<{ unread: number }>(
    `SELECT COUNT(*)::int AS unread FROM notifications
     WHERE user_id = $1 AND read_at IS NULL`,
    [user.id]
  );
  return res.status(200).json({ unread: result.rows[0]?.unread ?? 0 });
});

notificationsRouter.get("/", async (req, res) => {
  const user = getAuthenticatedUser(req);
  const pagination = parsePagination(req);
  if (!pagination) {
    return res.status(400).json({ message: "Invalid page or page size" });
  }
  const [countResult, result] = await Promise.all([
    pool.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM notifications WHERE user_id = $1",
      [user.id]
    ),
    pool.query(
      `SELECT id, blog_id, type, title, body, created_at, read_at
       FROM notifications WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [user.id, pagination.limit, pagination.offset]
    ),
  ]);
  const total = countResult.rows[0]?.total ?? 0;
  return res.status(200).json({
    notifications: result.rows,
    pagination: paginationInfo(pagination, total),
  });
});

notificationsRouter.patch("/:id/read", async (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!/^[1-9]\d{0,9}$/.test(req.params.id)) {
    return res.status(400).json({ message: "Invalid notification ID" });
  }
  const result = await pool.query(
    `UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
     WHERE id = $1 AND user_id = $2
     RETURNING id, read_at`,
    [Number(req.params.id), user.id]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ message: "Notification not found" });
  }
  return res.status(200).json({ notification: result.rows[0] });
});

notificationsRouter.post("/read-all", async (req, res) => {
  const user = getAuthenticatedUser(req);
  const result = await pool.query(
    `UPDATE notifications SET read_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND read_at IS NULL`,
    [user.id]
  );
  return res.status(200).json({ updated: result.rowCount ?? 0 });
});

export default notificationsRouter;
