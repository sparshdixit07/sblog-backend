import Link from "next/link";
import { signOut } from "@/auth";
import type { UserRole } from "@/lib/blog-types";

export default function BlogHeader({ role }: { role?: UserRole }) {
  return (
    <header className="page-nav-enter flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EAE8E0] bg-white px-5 py-4 shadow-sm sm:px-6">
      <Link className="inline-flex items-center gap-3" href="/">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F8E7A1] text-lg font-bold text-[#30312D]">
          B
        </span>
        <span className="text-sm font-bold tracking-tight text-[#30312D]">baseauth</span>
      </Link>
      <nav aria-label="Blog navigation" className="flex items-center gap-3">
        <Link
          className="rounded-lg px-2 py-2 text-sm font-semibold text-[#77766F] hover:text-[#30312D]"
          href="/blogs"
        >
          Published blogs
        </Link>
        {role && (
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button
              className="motion-button rounded-xl border border-[#EAE8E0] bg-white px-4 py-2.5 text-sm font-semibold text-[#30312D] transition hover:border-[#D6A72C] hover:bg-[#FAF9F5] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F8E7A1]"
              type="submit"
            >
              Sign out
            </button>
          </form>
        )}
      </nav>
    </header>
  );
}
