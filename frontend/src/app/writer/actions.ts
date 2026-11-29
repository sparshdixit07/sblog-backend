"use server";

import { BlogApiError, privateBlogRequest } from "@/lib/blog-api";

interface ActionResult {
  ok: boolean;
  message: string;
  id?: number;
}

interface BlogResponse {
  blog: { id: number };
}

function errorMessage(error: unknown): string {
  if (error instanceof BlogApiError) {
    return error.message;
  }
  console.error("Writer blog action failed");
  return "We could not save your blog. Please try again.";
}

export async function saveWriterBlog(input: {
  id?: number;
  title: string;
  content: string;
  submitForReview: boolean;
}): Promise<ActionResult> {
  try {
    const result = await privateBlogRequest<BlogResponse>(
      "writer",
      input.id === undefined ? "/api/blogs" : `/api/blogs/${input.id}`,
      {
        method: input.id === undefined ? "POST" : "PATCH",
        body: JSON.stringify({ title: input.title, content: input.content }),
      }
    );

    if (input.submitForReview) {
      await privateBlogRequest(
        "writer",
        `/api/blogs/${result.blog.id}/submit`,
        { method: "POST" }
      );
    }

    return {
      ok: true,
      message: input.submitForReview ? "Blog submitted for review." : "Draft saved.",
      id: result.blog.id,
    };
  } catch (error) {
    return { ok: false, message: errorMessage(error) };
  }
}

export async function submitWriterBlog(id: number): Promise<ActionResult> {
  try {
    await privateBlogRequest("writer", `/api/blogs/${id}/submit`, { method: "POST" });
    return { ok: true, message: "Blog submitted for review." };
  } catch (error) {
    return { ok: false, message: errorMessage(error) };
  }
}
