import Link from "next/link";
import BlogHeader from "@/components/blogs/blog-header";
import BlogStatusBadge from "@/components/blogs/blog-status";
import SubmitBlogButton from "@/components/blogs/submit-blog-button";
import { BlogApiError, privateBlogRequest } from "@/lib/blog-api";
import { formatDate } from "@/lib/format-date";
import type { BlogListItem } from "@/lib/blog-types";
import { requireRole } from "@/lib/require-role";

export const metadata = { title: "Writer Dashboard" };

export default async function WriterDashboard() {
  const user = await requireRole("writer");
  let blogs: BlogListItem[] = [];
  let stats = { total: 0, draft: 0, pending_review: 0, published: 0, rejected: 0 };
  let error = "";
  try {
    const [result, statsResult] = await Promise.all([
      privateBlogRequest<{ blogs: BlogListItem[] }>("writer", "/api/blogs/my"),
      privateBlogRequest<{ stats: typeof stats }>("writer", "/api/blogs/my/stats"),
    ]);
    blogs = result.blogs;
    stats = statsResult.stats;
  } catch (caught) {
    error =
      caught instanceof BlogApiError
        ? caught.message
        : "Your blogs could not be loaded. Please try again.";
  }

  const writerName = user.name?.trim() || "Writer";
  const recentBlogs = [...blogs]
    .sort((a, b) => {
      const aDate = new Date(a.updated_at ?? a.created_at ?? "").getTime();
      const bDate = new Date(b.updated_at ?? b.created_at ?? "").getTime();
      return bDate - aDate;
    })
    .slice(0, 5);
  const activity = recentBlogs.slice(0, 4);

  const statCards = [
    { label: "Total Blogs", value: stats.total, accent: "bg-[#F8E7A1]" },
    { label: "Drafts", value: stats.draft, accent: "bg-[#FAF9F5]" },
    { label: "Pending Reviews", value: stats.pending_review, accent: "bg-[#F8E7A1]" },
    { label: "Published", value: stats.published, accent: "bg-[#F8E7A1]" },
    { label: "Rejected", value: stats.rejected, accent: "bg-[#FFF8F6]" },
  ];

  return (
    <main className="page-enter relative min-h-screen overflow-hidden bg-[#FAF9F5] px-5 py-8 text-[#30312D] sm:px-8 sm:py-12">
      <div aria-hidden="true" className="ambient-background pointer-events-none absolute inset-0" />
      <section className="relative z-10 mx-auto w-full max-w-5xl">
        <BlogHeader role="writer" />
        <div className="dashboard-panel-enter mt-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
                Welcome back, {writerName}
              </p>
              <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
                Your ideas deserve to be published.
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[#77766F]">
                Manage drafts, follow submissions, and turn every published piece into progress.
              </p>
            </div>
            <Link
              className="motion-button inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D6A72C] px-5 text-sm font-semibold text-[#30312D] shadow-sm hover:bg-[#C49A24]"
              href="/writer/blogs/new"
            >
              <span aria-hidden="true" className="text-lg leading-none">+</span>
              Create New Blog
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-5">
            {statCards.map((card) => (
              <div
                className="group relative overflow-hidden rounded-2xl border border-[#EAE8E0] bg-white p-5 shadow-[0_12px_35px_rgba(48,49,45,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D6A72C]/60 hover:shadow-[0_16px_40px_rgba(48,49,45,0.08)]"
                key={card.label}
              >
                <div className={`absolute inset-x-0 top-0 h-1 ${card.accent}`} />
                <p className="mt-1 text-xs font-semibold text-[#77766F]">{card.label}</p>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-[#30312D]">{card.value}</p>
              </div>
            ))}
          </div>

          {error ? (
              <p className="mt-7 rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3 text-sm text-[#873F34]" role="alert">
                {error}
              </p>
            ) : blogs.length === 0 ? (
              <div className="mt-7 rounded-3xl border border-dashed border-[#D8D5CC] bg-white px-6 py-14 text-center shadow-[0_12px_35px_rgba(48,49,45,0.04)]">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#F8E7A1] text-xl text-[#574714]" aria-hidden="true">+</span>
                <h2 className="mt-4 font-serif text-xl font-medium">Start your first blog</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#77766F]">
                  Create a draft, refine your ideas, and submit it when you are ready for review.
                </p>
                <Link className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#D6A72C] px-5 text-sm font-semibold text-[#30312D]" href="/writer/blogs/new">
                  Create New Blog
                </Link>
              </div>
            ) : (
              <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,0.75fr)]">
                <section className="rounded-3xl border border-[#EAE8E0] bg-white p-5 shadow-[0_12px_35px_rgba(48,49,45,0.05)] sm:p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8D7019]">My library</p>
                      <h2 className="mt-1 font-serif text-2xl font-medium">My Recent Blogs</h2>
                    </div>
                    <Link className="text-xs font-semibold text-[#745A13] underline decoration-[#D6A72C] underline-offset-4" href="/writer/dashboard">
                      All blogs
                    </Link>
                  </div>
                  <ul className="mt-5 divide-y divide-[#EAE8E0]">
                    {recentBlogs.map((blog) => (
                      <li className="py-5 first:pt-0 last:pb-0" key={blog.id}>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-3">
                              <h3 className="font-semibold leading-6">{blog.title}</h3>
                              <BlogStatusBadge status={blog.status} />
                            </div>
                            <p className="mt-2 text-xs text-[#77766F]">
                              Updated {formatDate(blog.updated_at)}
                              {blog.submitted_at && ` · Submitted ${formatDate(blog.submitted_at)}`}
                            </p>
                            {blog.status === "rejected" && blog.review_note && (
                              <div className="mt-3 rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3">
                                <p className="text-[11px] font-bold uppercase tracking-wide text-[#873F34]">Rejection feedback</p>
                                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-[#5D3933]">
                                  {blog.review_note}
                                </p>
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-3 sm:justify-end">
                            <Link className="text-sm font-semibold text-[#745A13] underline decoration-[#D6A72C] underline-offset-4" href={`/writer/blogs/${blog.id}`}>
                              View
                            </Link>
                            {(blog.status === "draft" || blog.status === "rejected") && (
                              <>
                                <Link className="text-sm font-semibold text-[#745A13] underline decoration-[#D6A72C] underline-offset-4" href={`/writer/blogs/${blog.id}/edit`}>
                                  Edit
                                </Link>
                                <SubmitBlogButton id={blog.id} />
                              </>
                            )}
                            {blog.status === "published" && (
                              <Link className="text-sm font-semibold text-[#745A13] underline decoration-[#D6A72C] underline-offset-4" href={`/blogs/${blog.id}`}>
                                Read
                              </Link>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>

                <aside className="h-fit rounded-3xl border border-[#EAE8E0] bg-[#FAF9F5] p-5 sm:p-6">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8D7019]">Recent Activity</p>
                  {activity.length === 0 ? (
                    <p className="mt-4 text-sm text-[#77766F]">Your latest updates will appear here.</p>
                  ) : (
                    <ul className="mt-5 space-y-4">
                      {activity.map((blog) => (
                        <li className="flex gap-3" key={blog.id}>
                          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#D6A72C] ring-4 ring-[#F8E7A1]/60" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{blog.title}</p>
                            <p className="mt-1 text-xs text-[#77766F]">
                              {blog.status.replace("_", " ")} · {formatDate(blog.updated_at)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </aside>
              </div>
            )}
        </div>
      </section>
    </main>
  );
}
