import Link from "next/link";
import BlogHeader from "@/components/blogs/blog-header";
import BlogStatusBadge from "@/components/blogs/blog-status";
import { BlogApiError, privateBlogRequest } from "@/lib/blog-api";
import { formatDate } from "@/lib/format-date";
import type { Blog } from "@/lib/blog-types";
import { requireRole } from "@/lib/require-role";

export const metadata = { title: "View Blog" };

export default async function WriterBlogPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("writer");
  const { id } = await params;
  let blog: Blog | undefined;
  let error = "";
  try {
    const result = await privateBlogRequest<{ blog: Blog }>("writer", `/api/blogs/${id}`);
    blog = result.blog;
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
        <article className="mt-8 rounded-[28px] border border-[#EAE8E0] bg-white p-6 shadow-[0_24px_70px_rgba(48,49,45,0.08)] sm:p-10">
          {blog ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">Your blog</p>
                <BlogStatusBadge status={blog.status} />
              </div>
              <h1 className="mt-4 font-serif text-3xl font-medium tracking-tight sm:text-4xl">{blog.title}</h1>
              <p className="mt-3 text-sm text-[#77766F]">
                Created {formatDate(blog.created_at)}
                {` · Updated ${formatDate(blog.updated_at)}`}
                {blog.submitted_at && ` · Submitted ${formatDate(blog.submitted_at)}`}
              </p>
              <div className="mt-8 whitespace-pre-wrap border-t border-[#EAE8E0] pt-7 text-sm leading-7 text-[#454640]">
                {blog.content}
              </div>
              {blog.status === "rejected" && blog.review_note && (
                <div className="mt-6 rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#873F34]">Admin feedback</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#5D3933]">{blog.review_note}</p>
                </div>
              )}
              {(blog.status === "draft" || blog.status === "rejected") && (
                <Link
                  className="mt-8 inline-flex rounded-xl border border-[#EAE8E0] px-5 py-3 text-sm font-semibold text-[#30312D] hover:border-[#D6A72C]"
                  href={`/writer/blogs/${blog.id}/edit`}
                >
                  Edit Blog
                </Link>
              )}
            </>
          ) : (
            <p className="rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3 text-sm text-[#873F34]" role="alert">
              {error}
            </p>
          )}
          <Link className="mt-8 block text-sm font-semibold text-[#745A13] underline underline-offset-4" href="/writer/dashboard">
            Back to My Blogs
          </Link>
        </article>
      </section>
    </main>
  );
}
