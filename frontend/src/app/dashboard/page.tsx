import Link from "next/link";
import { auth, signOut } from "@/auth";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Dashboard",
};

export default async function Dashboard() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login");
  }

  const name = session.user.name?.trim() || "Your account";
  const initials = name.slice(0, 1).toUpperCase();

  return (
    <main className="page-enter relative min-h-screen overflow-hidden bg-[#FAF9F5] px-5 py-8 text-[#30312D] sm:px-8 sm:py-12">
      <div
        aria-hidden="true"
        className="ambient-background pointer-events-none absolute inset-0"
      />
      <section className="dashboard-stagger relative z-10 mx-auto w-full max-w-4xl">
        <header className="page-nav-enter flex items-center justify-between rounded-2xl border border-[#EAE8E0] bg-white px-5 py-4 shadow-sm sm:px-6">
          <Link className="inline-flex items-center gap-3" href="/">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F8E7A1] text-lg font-bold text-[#30312D]">
              B
            </span>
            <span className="text-sm font-bold tracking-tight text-[#30312D]">baseauth</span>
          </Link>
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
        </header>

        <div className="dashboard-panel-enter mt-8 overflow-hidden rounded-[28px] border border-[#EAE8E0] bg-white shadow-[0_24px_70px_rgba(48,49,45,0.08)] sm:mt-12">
          <div className="h-2 bg-[#F8E7A1]" />
          <div className="p-7 sm:p-11">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
              Account overview
            </p>
            <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-[#30312D] sm:text-4xl">
              Welcome, {name}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#77766F]">
              You’re signed in. Your account information is available only to you.
            </p>

            <div className="dashboard-detail-enter mt-9 flex flex-col gap-5 rounded-2xl border border-[#EAE8E0] bg-[#FAF9F5] p-5 sm:flex-row sm:items-center sm:p-6">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#F8E7A1] text-lg font-bold text-[#574714]">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-[#30312D]">{name}</p>
                <p className="mt-1 break-all text-sm text-[#77766F]">{session.user.email}</p>
              </div>
              <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[#F8E7A1] px-3 py-1.5 text-xs font-semibold text-[#574714] sm:ml-auto">
                <span className="h-2 w-2 rounded-full bg-[#D6A72C]" />
                Authenticated
              </span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
