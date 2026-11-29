"use server";

import { BlogApiError, privateBlogRequest } from "@/lib/blog-api";

interface ActionResult {
  ok: boolean;
  message: string;
}

function errorMessage(error: unknown): string {
  if (error instanceof BlogApiError) {
    return error.message;
  }
  console.error("Admin blog action failed");
  return "We could not review this blog. Please try again.";
}

export async function reviewBlog(
  id: number,
  action: "publish" | "reject",
  reason = ""
): Promise<ActionResult> {
  try {
    await privateBlogRequest(
      "admin",
      `/api/blogs/${id}/${action}`,
      {
        method: "POST",
        ...(action === "reject" ? { body: JSON.stringify({ reason }) } : {}),
      }
    );
    return {
      ok: true,
      message: action === "publish" ? "Blog published." : "Blog rejected with feedback.",
    };
  } catch (error) {
    return { ok: false, message: errorMessage(error) };
  }
}
