import BlogEditor from "@/components/blogs/blog-editor";
import BlogHeader from "@/components/blogs/blog-header";
import Link from "next/link";
import { BlogApiError, privateBlogRequest } from "@/lib/blog-api";
import type { Blog } from "@/lib/blog-types";
import { requireRole } from "@/lib/require-role";

export const metadata = { title: "Edit Blog" };

export default async function EditBlogPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("writer");
  const { id } = await params;
  let blog: Blog | undefined;
  let error = "";
  try {
    const result = await privateBlogRequest<{ blog: Blog }>("writer", `/api/blogs/${id}`);
    blog = result.blog;
    if (blog.status !== "draft" && blog.status !== "rejected") {
      error = "Only draft or rejected blogs can be edited.";
      blog = undefined;
    }
  } catch (caught) {
    error =
      caught instanceof BlogApiError
        ? caught.message
        : "This blog could not be loaded. Please try again.";
  }

  return (
    <main className="page-enter min-h-screen bg-[#FAF9F5] px-5 py-8 text-[#30312D] sm:px-8 sm:py-12">
      <section className="mx-auto w-full max-w-4xl">
        <BlogHeader role="writer" />
        <div className="mt-8 rounded-[28px] border border-[#EAE8E0] bg-white p-6 shadow-[0_24px_70px_rgba(48,49,45,0.08)] sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
            Writer workspace
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight">Edit Blog</h1>
          {blog ? (
            <BlogEditor blog={blog} />
          ) : (
            <div className="mt-6">
              <p className="rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3 text-sm text-[#873F34]" role="alert">
                {error}
              </p>
              <Link className="mt-5 inline-block text-sm font-semibold text-[#745A13] underline underline-offset-4" href="/writer/dashboard">
                Back to My Blogs
              </Link>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
