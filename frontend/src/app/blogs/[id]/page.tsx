import Link from "next/link";
import BlogHeader from "@/components/blogs/blog-header";
import { BlogApiError, publicBlogRequest } from "@/lib/blog-api";
import { formatDate } from "@/lib/format-date";
import type { PublishedBlog } from "@/lib/blog-types";

export const metadata = { title: "Published Blog" };
export const dynamic = "force-dynamic";

export default async function PublishedBlogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let blog: PublishedBlog | undefined;
  let error = "";
  try {
    const result = await publicBlogRequest<{ blog: PublishedBlog }>(`/api/blogs/published/${id}`);
    blog = result.blog;
  } catch (caught) {
    error =
      caught instanceof BlogApiError
        ? caught.message
        : "This published blog could not be loaded.";
  }

  return (
    <main className="page-enter min-h-screen bg-[#FAF9F5] px-5 py-8 text-[#30312D] sm:px-8 sm:py-12">
      <section className="mx-auto w-full max-w-4xl">
        <BlogHeader />
        <article className="mt-8 rounded-[28px] border border-[#EAE8E0] bg-white p-6 shadow-[0_24px_70px_rgba(48,49,45,0.08)] sm:p-10">
          {blog ? (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">Published story</p>
              <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight sm:text-4xl">{blog.title}</h1>
              <p className="mt-3 text-sm text-[#77766F]">
                By {blog.author_name} · Published {formatDate(blog.published_at)}
              </p>
              <div className="mt-8 whitespace-pre-wrap border-t border-[#EAE8E0] pt-7 text-sm leading-7 text-[#454640]">
                {blog.content}
              </div>
            </>
          ) : (
            <p className="rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3 text-sm text-[#873F34]" role="alert">
              {error}
            </p>
          )}
          <Link className="mt-8 inline-block text-sm font-semibold text-[#745A13] underline underline-offset-4" href="/blogs">
            All published blogs
          </Link>
        </article>
      </section>
    </main>
  );
}
