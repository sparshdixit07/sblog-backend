import "server-only";
import { auth } from "@/auth";
import type { UserRole } from "./blog-types";

interface ApiErrorBody {
  message?: unknown;
}

export class BlogApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "BlogApiError";
  }
}

function isRecord(value: unknown): value is ApiErrorBody {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getApiUrl(): string {
  const url = process.env.EXPRESS_API_URL;
  if (!url) {
    throw new BlogApiError("The blog service is not configured.", 503);
  }
  return url.replace(/\/+$/, "");
}

export async function privateBlogRequest<T>(
  role: UserRole,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new BlogApiError("Please sign in to continue.", 401);
  }
  if (session.user.role !== role) {
    throw new BlogApiError("You are not allowed to perform this action.", 403);
  }

  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) {
    throw new BlogApiError("The blog service is not configured.", 503);
  }

  const headers = new Headers(init.headers);
  headers.set("x-internal-api-secret", secret);
  headers.set("x-authenticated-user-id", session.user.id);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${getApiUrl()}${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch {
    console.error("Blog API could not be reached");
    throw new BlogApiError("The blog service is temporarily unavailable.", 503);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.message === "string"
        ? payload.message
        : "The request could not be completed.";
    throw new BlogApiError(message, response.status);
  }
  return payload as T;
}

export async function publicBlogRequest<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${getApiUrl()}${path}`, { cache: "no-store" });
  } catch {
    console.error("Public blog API could not be reached");
    throw new BlogApiError("Published blogs are temporarily unavailable.", 503);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.message === "string"
        ? payload.message
        : "The request could not be completed.";
    throw new BlogApiError(message, response.status);
  }
  return payload as T;
}
