import Link from "next/link";
import BlogHeader from "@/components/blogs/blog-header";
import BlogStatusBadge from "@/components/blogs/blog-status";
import { BlogApiError, privateBlogRequest } from "@/lib/blog-api";
import { formatDate } from "@/lib/format-date";
import type { BlogListItem } from "@/lib/blog-types";
import { requireRole } from "@/lib/require-role";

export const metadata = { title: "Admin Dashboard" };

export default async function AdminDashboard() {
  const user = await requireRole("admin");
  let pending: BlogListItem[] = [];
  let reviewed: BlogListItem[] = [];
  let stats = { total_submitted: 0, pending_review: 0, published: 0, rejected: 0 };
  let error = "";

  try {
    const [pendingResult, reviewedResult, statsResult] = await Promise.all([
      privateBlogRequest<{ blogs: BlogListItem[] }>("admin", "/api/blogs/pending"),
      privateBlogRequest<{ blogs: BlogListItem[] }>("admin", "/api/blogs/reviewed"),
      privateBlogRequest<{ stats: typeof stats }>("admin", "/api/blogs/admin/stats"),
    ]);
    pending = pendingResult.blogs;
    reviewed = reviewedResult.blogs;
    stats = statsResult.stats;
  } catch (caught) {
    error =
      caught instanceof BlogApiError
        ? caught.message
        : "Reviews could not be loaded. Please try again.";
  }

  const adminName = user.name?.trim() || "Admin";
  const recentSubmissions = [...pending, ...reviewed]
    .sort((a, b) => {
      const aDate = new Date(a.submitted_at ?? a.reviewed_at ?? a.updated_at ?? "").getTime();
      const bDate = new Date(b.submitted_at ?? b.reviewed_at ?? b.updated_at ?? "").getTime();
      return bDate - aDate;
    })
    .slice(0, 6);
  const publishingActivity = reviewed
    .filter((blog) => blog.status === "published")
    .sort((a, b) =>
      new Date(b.reviewed_at ?? b.updated_at ?? "").getTime() -
      new Date(a.reviewed_at ?? a.updated_at ?? "").getTime()
    )
    .slice(0, 4);

  const statCards = [
    { label: "Total Submissions", value: stats.total_submitted, accent: "bg-[#F8E7A1]" },
    { label: "Pending Reviews", value: stats.pending_review, accent: "bg-[#F8E7A1]" },
    { label: "Published", value: stats.published, accent: "bg-[#F8E7A1]" },
    { label: "Rejected", value: stats.rejected, accent: "bg-[#FFF8F6]" },
  ];

  return (
    <main className="page-enter relative min-h-screen overflow-hidden bg-[#FAF9F5] px-5 py-8 text-[#30312D] sm:px-8 sm:py-12">
      <div aria-hidden="true" className="ambient-background pointer-events-none absolute inset-0" />
      <section className="relative z-10 mx-auto w-full max-w-5xl">
        <BlogHeader role="admin" />
        <div className="dashboard-panel-enter mt-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
              Welcome back, {adminName}
            </p>
            <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              Content Overview
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#77766F]">
              Review submissions, manage publishing decisions, and keep the content queue moving.
            </p>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statCards.map((card) => (
              <div
                className="group relative overflow-hidden rounded-2xl border border-[#EAE8E0] bg-white p-5 shadow-[0_12px_35px_rgba(48,49,45,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D6A72C]/60"
                key={card.label}
              >
                <div className={`absolute inset-x-0 top-0 h-1 ${card.accent}`} />
                <p className="mt-1 text-xs font-semibold text-[#77766F]">{card.label}</p>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-[#30312D]">{card.value}</p>
              </div>
            ))}
          </div>

          {error && (
            <p className="mt-6 rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3 text-sm text-[#873F34]" role="alert">
              {error}
            </p>
          )}

          <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,0.75fr)]">
            <section className="rounded-3xl border border-[#EAE8E0] bg-white p-5 shadow-[0_12px_35px_rgba(48,49,45,0.05)] sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8D7019]">Action queue</p>
                  <h2 className="mt-1 font-serif text-2xl font-medium">Pending Reviews</h2>
                </div>
                {pending[0] && (
                  <Link
                    className="motion-button inline-flex min-h-11 items-center justify-center rounded-xl bg-[#D6A72C] px-5 text-sm font-semibold text-[#30312D] shadow-sm hover:bg-[#C49A24]"
                    href={`/admin/blogs/${pending[0].id}`}
                  >
                    Review Now
                  </Link>
                )}
              </div>

              {!error && pending.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-[#D8D5CC] bg-[#FAF9F5] px-5 py-10 text-center">
                  <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[#F8E7A1] text-[#574714]" aria-hidden="true">✓</span>
                  <p className="mt-3 font-semibold">The review queue is clear</p>
                  <p className="mt-1 text-sm text-[#77766F]">New submissions will appear here.</p>
                </div>
              ) : (
                <ul className="mt-5 divide-y divide-[#EAE8E0]">
                  {pending.slice(0, 5).map((blog) => (
                    <li className="flex flex-col gap-3 py-5 first:pt-0 sm:flex-row sm:items-center sm:justify-between" key={blog.id}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{blog.title}</h3>
                          <BlogStatusBadge status={blog.status} />
                        </div>
                        <p className="mt-2 text-sm text-[#77766F]">
                          {blog.author_name} · {blog.author_email}
                        </p>
                        <p className="mt-1 text-xs text-[#77766F]">
                          Submitted {formatDate(blog.submitted_at)}
                        </p>
                      </div>
                      <Link
                        className="w-fit rounded-xl border border-[#EAE8E0] px-4 py-2.5 text-sm font-semibold text-[#30312D] transition hover:border-[#D6A72C] hover:bg-[#FAF9F5]"
                        href={`/admin/blogs/${blog.id}`}
                      >
                        Quick Review
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <aside className="space-y-5">
              <section className="rounded-3xl border border-[#EAE8E0] bg-[#FAF9F5] p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8D7019]">Recent Submissions</p>
                {recentSubmissions.length === 0 ? (
                  <p className="mt-4 text-sm text-[#77766F]">No content activity yet.</p>
                ) : (
                  <ul className="mt-4 space-y-4">
                    {recentSubmissions.slice(0, 5).map((blog) => (
                      <li className="border-b border-[#EAE8E0] pb-4 last:border-0 last:pb-0" key={blog.id}>
                        <Link className="block" href={`/admin/blogs/${blog.id}`}>
                          <p className="truncate text-sm font-semibold text-[#30312D] hover:text-[#745A13]">{blog.title}</p>
                          <p className="mt-1 text-xs text-[#77766F]">
                            {blog.author_name} · {formatDate(blog.submitted_at ?? blog.reviewed_at)}
                          </p>
                          <div className="mt-2"><BlogStatusBadge status={blog.status} /></div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-3xl border border-[#EAE8E0] bg-white p-5 shadow-[0_12px_35px_rgba(48,49,45,0.05)] sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8D7019]">Recent Publishing Activity</p>
                {publishingActivity.length === 0 ? (
                  <p className="mt-4 text-sm text-[#77766F]">Published content will appear here.</p>
                ) : (
                  <ul className="mt-4 space-y-4">
                    {publishingActivity.map((blog) => (
                      <li className="flex gap-3" key={blog.id}>
                        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#D6A72C] ring-4 ring-[#F8E7A1]/60" />
                        <div className="min-w-0">
                          <Link className="block truncate text-sm font-semibold hover:text-[#745A13]" href={`/admin/blogs/${blog.id}`}>
                            {blog.title}
                          </Link>
                          <p className="mt-1 text-xs text-[#77766F]">
                            {blog.author_name} · {formatDate(blog.reviewed_at ?? blog.updated_at)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
