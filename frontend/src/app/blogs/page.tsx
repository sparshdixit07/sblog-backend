import Link from "next/link";
import BlogHeader from "@/components/blogs/blog-header";
import { BlogApiError, publicBlogRequest } from "@/lib/blog-api";
import { formatDate } from "@/lib/format-date";
import type { PublishedBlog } from "@/lib/blog-types";

export const metadata = { title: "Published Blogs" };
export const dynamic = "force-dynamic";

export default async function PublishedBlogsPage() {
  let blogs: PublishedBlog[] = [];
  let error = "";
  try {
    const result = await publicBlogRequest<{ blogs: PublishedBlog[] }>("/api/blogs/published");
    blogs = result.blogs;
  } catch (caught) {
    error =
      caught instanceof BlogApiError
        ? caught.message
        : "Published blogs are temporarily unavailable.";
  }

  return (
    <main className="page-enter min-h-screen bg-[#FAF9F5] px-5 py-8 text-[#30312D] sm:px-8 sm:py-12">
      <section className="mx-auto w-full max-w-5xl">
        <BlogHeader />
        <div className="mt-8 rounded-[28px] border border-[#EAE8E0] bg-white p-6 shadow-[0_24px_70px_rgba(48,49,45,0.08)] sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
            From our writers
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
            Published Blogs
          </h1>
          {error ? (
            <p className="mt-6 rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3 text-sm text-[#873F34]" role="alert">
              {error}
            </p>
          ) : blogs.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-[#D8D5CC] bg-[#FAF9F5] px-5 py-10 text-center text-sm text-[#77766F]">
              No published blogs yet.
            </p>
          ) : (
            <ul className="mt-7 divide-y divide-[#EAE8E0]">
              {blogs.map((blog) => (
                <li className="py-5 first:pt-0 last:pb-0" key={blog.id}>
                  <Link className="group block" href={`/blogs/${blog.id}`}>
                    <h2 className="font-serif text-2xl font-medium group-hover:text-[#745A13]">
                      {blog.title}
                    </h2>
                    <p className="mt-2 text-sm text-[#77766F]">
                      By {blog.author_name} · Published {formatDate(blog.published_at)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
