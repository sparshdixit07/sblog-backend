import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { pool, verifyDatabaseSchema } from "./db.js";
import adminRouter from "./routes/admin.js";
import authRouter from "./routes/auth.js";
import mobileAuthRouter from "./routes/mobile-auth.js";
import blogsRouter from "./routes/blogs.js";
import notificationsRouter from "./routes/notifications.js";
import { startEmailOutboxWorker } from "./email/outbox.js";

const app = express();
const port = Number(process.env.PORT ?? 5000);
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be a valid TCP port");
}
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) {
  throw new Error("TRUST_PROXY_HOPS must be an integer from 0 to 5");
}
app.disable("x-powered-by");
app.set("trust proxy", trustProxyHops);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: frontendUrl,
    methods: ["GET", "POST", "PATCH"],
    allowedHeaders: [
      "Content-Type",
      "X-Internal-Api-Secret",
      "X-Authenticated-User-Id",
      "Authorization",
    ],
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    return res.status(200).json({ status: "ok" });
  } catch {
    console.error("Health check could not reach the database");
    return res.status(503).json({ status: "unavailable" });
  }
});

app.use("/api/auth", authRouter);
app.use("/api/auth", mobileAuthRouter);
app.use("/api/blogs", blogsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/notifications", notificationsRouter);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : undefined;

  if (status === 400 || status === 413) {
    return res.status(status).json({
      message: status === 400 ? "Invalid JSON request body" : "Request body too large",
    });
  }
  if (status === 503) {
    return res.status(503).json({ message: "Service temporarily unavailable" });
  }

  console.error("Unhandled API error");
  return res.status(500).json({ message: "Internal server error" });
};

app.use(errorHandler);

async function startServer(): Promise<void> {
  try {
    await verifyDatabaseSchema();
    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
      startEmailOutboxWorker(pool);
    });
  } catch {
    console.error("Server startup failed; check DATABASE_URL and database availability");
    await pool.end();
    process.exitCode = 1;
  }
}

void startServer();
