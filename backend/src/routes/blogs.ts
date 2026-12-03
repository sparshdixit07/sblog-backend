import { Router, type Request, type RequestHandler } from "express";
import { pool } from "../db.js";
import {
  paginationInfo,
  parsePagination,
  parseSearch,
} from "../http/pagination.js";
import { enqueueStoryEmail } from "../email/outbox.js";
import requireAuthenticatedUser, {
  getAuthenticatedUser,
  requireRole,
} from "../middleware/authentication.js";

interface BlogInput {
  title: string;
  content: string;
  category: string;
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
  const category = typeof value.category === "string" ? value.category.trim() : "General";
  if (
    !title ||
    title.length > 200 ||
    !value.content.trim() ||
    value.content.length > 500_000 ||
    !category ||
    category.length > 60
  ) {
    return null;
  }
  return { title, content: value.content, category };
}

function parseBlogId(request: Request): number | null {
  const rawId = request.params.id;
  if (typeof rawId !== "string" || !/^[1-9]\d{0,9}$/.test(rawId)) {
    return null;
  }
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : null;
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

blogsRouter.get("/published", async (req, res) => {
  const pagination = parsePagination(req);
  const search = parseSearch(req);
  const category = req.query.category;
  if (
    !pagination ||
    search === null ||
    (category !== undefined && (typeof category !== "string" || category.length > 60))
  ) {
    return res.status(400).json({ message: "Invalid page, page size, search, or category filter" });
  }
  const whereValues: string[] = [];
  const conditions = ["b.status = 'published'"];
  if (search) {
    whereValues.push(`%${search}%`);
    conditions.push(`(b.title ILIKE $${whereValues.length} OR b.content ILIKE $${whereValues.length} OR b.category ILIKE $${whereValues.length})`);
  }
  if (typeof category === "string" && category.trim() && category !== "all") {
    whereValues.push(category.trim());
    conditions.push(`b.category = $${whereValues.length}`);
  }
  const whereClause = conditions.join(" AND ");
  const count = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
     FROM blogs b
     WHERE ${whereClause}`,
    whereValues
  );
  const result = await pool.query(
    `SELECT b.id, b.title, b.category, LEFT(b.content, 220) AS excerpt,
            b.created_at, b.published_at, u.name AS author_name
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE ${whereClause}
     ORDER BY b.published_at DESC
     LIMIT $${whereValues.length + 1} OFFSET $${whereValues.length + 2}`,
    [...whereValues, pagination.limit, pagination.offset]
  );
  const total = count.rows[0]?.total ?? 0;
  return res.status(200).json({
    blogs: result.rows,
    pagination: paginationInfo(pagination, total),
  });
});

blogsRouter.get("/published/:id", async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }

  const result = await pool.query(
    `SELECT b.id, b.title, b.content, b.category, b.created_at, b.published_at,
            u.name AS author_name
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

blogsRouter.use(requireAuthenticatedUser);

blogsRouter.get("/my", requireRole("writer"), async (req, res) => {
  const user = getAuthenticatedUser(req);
  const pagination = parsePagination(req);
  const search = parseSearch(req);
  const requestedStatus = req.query.status;
  const statuses = ["draft", "pending_review", "published", "rejected"];
  if (
    !pagination ||
    search === null ||
    (requestedStatus !== undefined &&
      (typeof requestedStatus !== "string" || !statuses.includes(requestedStatus)))
  ) {
    return res.status(400).json({ message: "Invalid page, page size, search, or status filter" });
  }
  const values: Array<string | number> = [user.id];
  let where = "author_id = $1";
  if (requestedStatus) {
    values.push(requestedStatus);
    where += ` AND status = $${values.length}`;
  }
  if (search) {
    values.push(`%${search}%`);
    where += ` AND (title ILIKE $${values.length} OR content ILIKE $${values.length})`;
  }
  const count = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM blogs WHERE ${where}`,
    values
  );
  const limitParameter = values.length + 1;
  const offsetParameter = values.length + 2;
  const result = await pool.query(
    `SELECT id, title, category, LEFT(content, 220) AS excerpt, status, review_note, created_at, updated_at,
            submitted_at, published_at, reviewed_at
     FROM blogs WHERE ${where}
     ORDER BY updated_at DESC
     LIMIT $${limitParameter} OFFSET $${offsetParameter}`,
    [...values, pagination.limit, pagination.offset]
  );
  const total = count.rows[0]?.total ?? 0;
  return res.status(200).json({
    blogs: result.rows,
    pagination: paginationInfo(pagination, total),
  });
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

blogsRouter.get("/pending", requireRole("admin"), async (req, res) => {
  const pagination = parsePagination(req);
  const search = parseSearch(req);
  if (!pagination || search === null) {
    return res.status(400).json({ message: "Invalid page, page size, or search query" });
  }
  const values: string[] = [];
  let searchClause = "";
  if (search) {
    values.push(`%${search}%`);
    searchClause = `AND (b.title ILIKE $1 OR u.name ILIKE $1 OR u.email ILIKE $1)`;
  }
  const count = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.status = 'pending_review' ${searchClause}`,
    values
  );
  const result = await pool.query(
    `SELECT b.id, b.title, b.category, LEFT(b.content, 220) AS excerpt,
            b.status, b.created_at, b.submitted_at,
            u.name AS author_name, u.email AS author_email
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.status = 'pending_review' ${searchClause}
     ORDER BY b.submitted_at ASC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, pagination.limit, pagination.offset]
  );
  const total = count.rows[0]?.total ?? 0;
  return res.status(200).json({
    blogs: result.rows,
    pagination: paginationInfo(pagination, total),
  });
});

blogsRouter.get("/reviewed", requireRole("admin"), async (req, res) => {
  const pagination = parsePagination(req);
  const search = parseSearch(req);
  if (!pagination || search === null) {
    return res.status(400).json({ message: "Invalid page, page size, or search query" });
  }
  const values: string[] = [];
  let searchClause = "";
  if (search) {
    values.push(`%${search}%`);
    searchClause = `AND (b.title ILIKE $1 OR u.name ILIKE $1 OR u.email ILIKE $1)`;
  }
  const count = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.status IN ('published', 'rejected') ${searchClause}`,
    values
  );
  const result = await pool.query(
    `SELECT b.id, b.title, b.category, LEFT(b.content, 220) AS excerpt,
            b.status, b.review_note, b.submitted_at,
            b.reviewed_at, b.updated_at,
            u.name AS author_name, u.email AS author_email
     FROM blogs b
     JOIN users u ON u.id = b.author_id
     WHERE b.status IN ('published', 'rejected')
     ${searchClause}
     ORDER BY COALESCE(b.reviewed_at, b.updated_at) DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, pagination.limit, pagination.offset]
  );
  const total = count.rows[0]?.total ?? 0;
  return res.status(200).json({
    blogs: result.rows,
    pagination: paginationInfo(pagination, total),
  });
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
    `INSERT INTO blogs (title, content, category, author_id)
     VALUES ($1, $2, $3, $4)
     RETURNING id, title, content, category, status, created_at, updated_at`,
    [input.title, input.content, input.category, user.id]
  );
  return res.status(201).json({ blog: result.rows[0] });
});

blogsRouter.get("/:id", async (req, res) => {
  const blogId = parseBlogId(req);
  if (blogId === null) {
    return res.status(400).json({ message: "Invalid blog ID" });
  }

  const result = await pool.query(
    `SELECT b.id, b.title, b.content, b.category, b.author_id, b.reviewer_id, b.status,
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
     SET title = $1, content = $2, category = $3, updated_at = CURRENT_TIMESTAMP
     WHERE id = $4 AND author_id = $5 AND status IN ('draft', 'rejected')
     RETURNING id, title, content, category, status, review_note, updated_at`,
    [input.title, input.content, input.category, blogId, user.id]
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
  const client = await pool.connect();
  let submitted: {
    id: number;
    title: string;
    status: string;
    submitted_at: Date;
    updated_at: Date;
  } | undefined;
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE blogs
       SET status = 'pending_review', review_note = NULL, reviewer_id = NULL,
           submitted_at = CURRENT_TIMESTAMP, reviewed_at = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND author_id = $2 AND status IN ('draft', 'rejected')
       RETURNING id, title, status, submitted_at, updated_at`,
      [blogId, user.id]
    );
    submitted = result.rows[0];
    if (submitted) {
      await client.query(
        `INSERT INTO notifications (user_id, blog_id, type, title, body)
         SELECT u.id, $1, 'blog_submitted', 'New story ready for review', $2
         FROM users u
         LEFT JOIN user_preferences p ON p.user_id = u.id
         WHERE u.role = 'admin' AND u.is_active = TRUE
           AND COALESCE(p.notifications_enabled, TRUE) = TRUE
           AND COALESCE(p.story_updates, TRUE) = TRUE`,
        [submitted.id, submitted.title]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  if (submitted) {
    return res.status(200).json({ blog: submitted });
  }
  const existing = await pool.query<{ author_id: number }>(
    "SELECT author_id FROM blogs WHERE id = $1",
    [blogId]
  );
  if (!existing.rows[0]) {
    return res.status(404).json({ message: "Blog not found" });
  }
  if (existing.rows[0].author_id !== user.id) {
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
  const client = await pool.connect();
  let published: {
    id: number;
    title: string;
    status: string;
    author_id: number;
    published_at: Date;
    updated_at: Date;
  } | undefined;
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE blogs
       SET status = 'published', reviewer_id = $1, published_at = CURRENT_TIMESTAMP,
           reviewed_at = CURRENT_TIMESTAMP, review_note = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND status = 'pending_review'
       RETURNING id, title, status, author_id, published_at, updated_at`,
      [admin.id, blogId]
    );
    published = result.rows[0];
    if (published) {
      await client.query(
        `INSERT INTO admin_activity (admin_id, blog_id, action)
         VALUES ($1, $2, 'published')`,
        [admin.id, published.id]
      );
      await client.query(
        `INSERT INTO notifications (user_id, blog_id, type, title, body)
         SELECT b.author_id, b.id, 'blog_published', 'Your story is published', b.title
         FROM blogs b
         LEFT JOIN user_preferences p ON p.user_id = b.author_id
         WHERE b.id = $1 AND COALESCE(p.notifications_enabled, TRUE) = TRUE
           AND COALESCE(p.story_updates, TRUE) = TRUE`,
        [published.id]
      );
      await enqueueStoryEmail(client, {
        eventType: "story_published",
        blogId: published.id,
      });
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  if (!published) {
    return respondWithBlogStatusConflict(blogId, res, "pending review");
  }
  return res.status(200).json({
    blog: {
      id: published.id,
      title: published.title,
      status: published.status,
      published_at: published.published_at,
      updated_at: published.updated_at,
    },
  });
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
  const client = await pool.connect();
  let rejected: {
    id: number;
    title: string;
    status: string;
    author_id: number;
    review_note: string;
    updated_at: Date;
  } | undefined;
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE blogs
       SET status = 'rejected', reviewer_id = $1, review_note = $2,
           published_at = NULL, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3 AND status = 'pending_review'
       RETURNING id, title, status, author_id, review_note, updated_at`,
      [admin.id, reason, blogId]
    );
    rejected = result.rows[0];
    if (rejected) {
      await client.query(
        `INSERT INTO admin_activity (admin_id, blog_id, action, reason)
         VALUES ($1, $2, 'rejected', $3)`,
        [admin.id, rejected.id, reason]
      );
      await client.query(
        `INSERT INTO notifications (user_id, blog_id, type, title, body)
         SELECT b.author_id, b.id, 'blog_rejected', 'Editorial feedback is ready',
                LEFT(b.title || ': ' || b.review_note, 500)
         FROM blogs b
         LEFT JOIN user_preferences p ON p.user_id = b.author_id
         WHERE b.id = $1 AND COALESCE(p.notifications_enabled, TRUE) = TRUE
           AND COALESCE(p.editorial_feedback, TRUE) = TRUE`,
        [rejected.id]
      );
      await enqueueStoryEmail(client, {
        eventType: "story_rejected",
        blogId: rejected.id,
      });
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  if (!rejected) {
    return respondWithBlogStatusConflict(blogId, res, "pending review");
  }
  return res.status(200).json({
    blog: {
      id: rejected.id,
      title: rejected.title,
      status: rejected.status,
      review_note: rejected.review_note,
      updated_at: rejected.updated_at,
    },
  });
});

export default blogsRouter;
