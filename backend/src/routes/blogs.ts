import { timingSafeEqual } from "node:crypto";
import { Router, type Request, type RequestHandler } from "express";
import { pool } from "../db.js";

type UserRole = "writer" | "admin";

interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

interface BlogInput {
  title: string;
  content: string;
}

declare global {
  namespace Express {
    interface Request {
      authenticatedUser?: AuthenticatedUser;
    }
  }
}

const blogsRouter = Router();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBlogInput(value: unknown): BlogInput | null {
  if (
    !isRecord(value) ||
    typeof value.title !== "string" ||
    typeof value.content !== "string"
  ) {
    return null;
  }

  const title = value.title.trim();
  if (!title || title.length > 200 || !value.content.trim() || value.content.length > 500_000) {
    return null;
  }
  return { title, content: value.content };
}

function parseBlogId(request: Request): number | null {
  const rawId = request.params.id;
  if (typeof rawId !== "string" || !/^[1-9]\d{0,9}$/.test(rawId)) {
    return null;
  }
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : null;
}

const requireInternalUser: RequestHandler = async (req, res, next) => {
  const configuredSecret = process.env.INTERNAL_API_SECRET;
  if (!configuredSecret || configuredSecret.length < 32) {
    return res.status(503).json({ message: "Internal API authentication is not configured" });
  }

  const providedSecret = req.get("x-internal-api-secret");
  if (!providedSecret) {
    return res.status(401).json({ message: "Authentication required" });
  }
  const expected = Buffer.from(configuredSecret);
  const actual = Buffer.from(providedSecret);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return res.status(401).json({ message: "Authentication required" });
  }

  const userId = req.get("x-authenticated-user-id");
  if (
    !userId ||
    !/^[1-9]\d{0,9}$/.test(userId) ||
    Number(userId) > 2_147_483_647
  ) {
    return res.status(401).json({ message: "Authentication required" });
  }

  const result = await pool.query<AuthenticatedUser>(
    "SELECT id, name, email, role FROM users WHERE id = $1",
    [Number(userId)]
  );
  const user = result.rows[0];
  if (!user) {
    return res.status(401).json({ message: "Authentication required" });
  }

  req.authenticatedUser = user;
  return next();
};

function requireRole(role: UserRole): RequestHandler {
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

function getAuthenticatedUser(req: Request): AuthenticatedUser {
  if (!req.authenticatedUser) {
    throw new Error("Authenticated user missing after authorization middleware");
  }
  return req.authenticatedUser;
}

async function respondWithBlogStatusConflict(
  blogId: number,
  res: Parameters<RequestHandler>[1],
  allowedStatus: string
) {
  const result = await pool.query<{ status: string }>(
    "SELECT status FROM blogs WHERE id = $1",
    [blogId]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ message: "Blog not found" });
  }
  return res.status(409).json({ message: `Only ${allowedStatus} blogs can be reviewed` });
}

blogsRouter.get("/published", async (_req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.title, b.created_at, b.published_at, u.name AS author_name
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.status = 'published'
     ORDER BY b.published_at DESC`
  );
  return res.status(200).json({ blogs: result.rows });
});

blogsRouter.get("/published/:id", async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }

  const result = await pool.query(
    `SELECT b.id, b.title, b.content, b.created_at, b.published_at, u.name AS author_name
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.id = $1 AND b.status = 'published'`,
    [blogId]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ message: "Published blog not found" });
  }
  return res.status(200).json({ blog: result.rows[0] });
});

blogsRouter.use(requireInternalUser);

blogsRouter.get("/my", requireRole("writer"), async (req, res) => {
  const user = getAuthenticatedUser(req);
  const result = await pool.query(
    `SELECT id, title, status, review_note, created_at, updated_at, submitted_at, published_at, reviewed_at
     FROM blogs
     WHERE author_id = $1
     ORDER BY updated_at DESC`,
    [user.id]
  );
  return res.status(200).json({ blogs: result.rows });
});

blogsRouter.get("/my/stats", requireRole("writer"), async (req, res) => {
  const user = getAuthenticatedUser(req);
  const result = await pool.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'draft')::int AS draft,
       COUNT(*) FILTER (WHERE status = 'pending_review')::int AS pending_review,
       COUNT(*) FILTER (WHERE status = 'published')::int AS published,
       COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected
     FROM blogs
     WHERE author_id = $1`,
    [user.id]
  );
  return res.status(200).json({ stats: result.rows[0] });
});

blogsRouter.get("/admin/stats", requireRole("admin"), async (_req, res) => {
  const result = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE status != 'draft')::int AS total_submitted,
       COUNT(*) FILTER (WHERE status = 'pending_review')::int AS pending_review,
       COUNT(*) FILTER (WHERE status = 'published')::int AS published,
       COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected
     FROM blogs`
  );
  return res.status(200).json({ stats: result.rows[0] });
});

blogsRouter.get("/pending", requireRole("admin"), async (_req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.title, b.status, b.created_at, b.submitted_at,
            u.name AS author_name, u.email AS author_email
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.status = 'pending_review'
     ORDER BY b.submitted_at ASC`
  );
  return res.status(200).json({ blogs: result.rows });
});

blogsRouter.get("/reviewed", requireRole("admin"), async (_req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.title, b.status, b.review_note, b.submitted_at,
            b.reviewed_at, b.updated_at,
            u.name AS author_name, u.email AS author_email
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.status IN ('published', 'rejected')
     ORDER BY COALESCE(b.reviewed_at, b.updated_at) DESC`
  );
  return res.status(200).json({ blogs: result.rows });
});

blogsRouter.post("/", requireRole("writer"), async (req, res) => {
  const input = parseBlogInput(req.body);
  if (!input) {
    return res.status(400).json({
      message: "A title of 1–200 characters and blog content are required",
    });
  }

  const user = getAuthenticatedUser(req);
  const result = await pool.query(
    `INSERT INTO blogs (title, content, author_id)
     VALUES ($1, $2, $3)
     RETURNING id, title, content, status, created_at, updated_at`,
    [input.title, input.content, user.id]
  );
  return res.status(201).json({ blog: result.rows[0] });
});

blogsRouter.get("/:id", async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }

  const result = await pool.query(
    `SELECT b.id, b.title, b.content, b.author_id, b.reviewer_id, b.status,
            b.review_note, b.created_at, b.updated_at, b.submitted_at, b.published_at,
            b.reviewed_at, u.name AS author_name, u.email AS author_email
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.id = $1`,
    [blogId]
  );
  const blog = result.rows[0];
  if (!blog) {
    return res.status(404).json({ message: "Blog not found" });
  }

  const user = getAuthenticatedUser(req);
  if (user.role === "writer" && blog.author_id !== user.id) {
    return res.status(403).json({ message: "You cannot access another writer’s blog" });
  }
  if (user.role === "admin" && blog.status === "draft") {
    return res.status(403).json({ message: "You are not allowed to access this blog" });
  }
  return res.status(200).json({ blog });
});

blogsRouter.patch("/:id", requireRole("writer"), async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }
  const input = parseBlogInput(req.body);
  if (!input) {
    return res.status(400).json({
      message: "A title of 1–200 characters and blog content are required",
    });
  }

  const user = getAuthenticatedUser(req);
  const updated = await pool.query(
    `UPDATE blogs
     SET title = $1, content = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $3 AND author_id = $4 AND status IN ('draft', 'rejected')
     RETURNING id, title, content, status, review_note, updated_at`,
    [input.title, input.content, blogId, user.id]
  );
  if (updated.rows.length > 0) {
    return res.status(200).json({ blog: updated.rows[0] });
  }

  const existing = await pool.query<{ author_id: number; status: string }>(
    "SELECT author_id, status FROM blogs WHERE id = $1",
    [blogId]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ message: "Blog not found" });
  }
  const existingBlog = existing.rows[0];
  if (!existingBlog) {
    return res.status(404).json({ message: "Blog not found" });
  }
  if (existingBlog.author_id !== user.id) {
    return res.status(403).json({ message: "You cannot edit another writer’s blog" });
  }
  return res.status(409).json({ message: "Only your draft or rejected blogs can be edited" });
});

blogsRouter.post("/:id/submit", requireRole("writer"), async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }

  const user = getAuthenticatedUser(req);
  const result = await pool.query(
    `UPDATE blogs
     SET status = 'pending_review', review_note = NULL, reviewer_id = NULL,
         submitted_at = CURRENT_TIMESTAMP, reviewed_at = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND author_id = $2 AND status IN ('draft', 'rejected')
     RETURNING id, title, status, submitted_at, updated_at`,
    [blogId, user.id]
  );
  if (result.rows.length > 0) {
    return res.status(200).json({ blog: result.rows[0] });
  }

  const existing = await pool.query<{ author_id: number; status: string }>(
    "SELECT author_id, status FROM blogs WHERE id = $1",
    [blogId]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ message: "Blog not found" });
  }
  const existingBlog = existing.rows[0];
  if (!existingBlog) {
    return res.status(404).json({ message: "Blog not found" });
  }
  if (existingBlog.author_id !== user.id) {
    return res.status(403).json({ message: "You cannot submit another writer’s blog" });
  }
  return res.status(409).json({ message: "Only your draft or rejected blogs can be submitted" });
});

blogsRouter.post("/:id/publish", requireRole("admin"), async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }

  const admin = getAuthenticatedUser(req);
  const result = await pool.query(
    `UPDATE blogs
     SET status = 'published', reviewer_id = $1, published_at = CURRENT_TIMESTAMP,
         reviewed_at = CURRENT_TIMESTAMP, review_note = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND status = 'pending_review'
     RETURNING id, title, status, published_at, updated_at`,
    [admin.id, blogId]
  );
  if (result.rows.length === 0) {
    return respondWithBlogStatusConflict(blogId, res, "pending review");
  }
  return res.status(200).json({ blog: result.rows[0] });
});

blogsRouter.post("/:id/reject", requireRole("admin"), async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }
  if (!isRecord(req.body) || typeof req.body.reason !== "string" || !req.body.reason.trim()) {
    return res.status(400).json({ message: "A rejection reason is required" });
  }
  const reason = req.body.reason.trim();
  if (reason.length > 5_000) {
    return res.status(400).json({ message: "Rejection reason must be 5,000 characters or fewer" });
  }

  const admin = getAuthenticatedUser(req);
  const result = await pool.query(
    `UPDATE blogs
     SET status = 'rejected', reviewer_id = $1, review_note = $2,
         published_at = NULL, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = $3 AND status = 'pending_review'
     RETURNING id, title, status, review_note, updated_at`,
    [admin.id, reason, blogId]
  );
  if (result.rows.length === 0) {
    return respondWithBlogStatusConflict(blogId, res, "pending review");
  }
  return res.status(200).json({ blog: result.rows[0] });
});

export default blogsRouter;
