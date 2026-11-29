import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function Home() {
  const session = await auth();
  if (session?.user?.email) {
    redirect("/dashboard");
  }

  return (
    <main className="page-enter relative min-h-screen overflow-hidden bg-white text-[#30312D]">
      <div
        aria-hidden="true"
        className="ambient-background pointer-events-none absolute inset-0"
      />
      <div className="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col px-6">
        <header className="page-nav-enter flex items-center justify-between py-7">
          <Link className="inline-flex items-center gap-3" href="/">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F8E7A1] text-lg font-bold text-[#30312D] shadow-sm">
              B
            </span>
            <span className="text-sm font-bold tracking-tight text-[#30312D]">baseauth</span>
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-3">
            <Link
              className="rounded-lg px-2 py-2.5 text-sm font-semibold text-[#77766F] transition-colors hover:text-[#30312D]"
              href="/blogs"
            >
              Published blogs
            </Link>
            <Link
              className="rounded-lg px-4 py-2.5 text-sm font-semibold text-[#77766F] transition-colors hover:text-[#30312D]"
              href="/login"
            >
              Sign in
            </Link>
            <Link
              className="motion-button rounded-lg bg-[#D6A72C] px-4 py-2.5 text-sm font-semibold text-[#30312D] shadow-sm transition hover:bg-[#C49A24] hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F8E7A1]"
              href="/register"
            >
              Get started
            </Link>
          </nav>
        </header>

        <section className="grid flex-1 items-center gap-14 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div className="max-w-2xl">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#EAE8E0] bg-[#FAF9F5] px-3.5 py-2 text-xs font-semibold text-[#685727] shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#D6A72C]" />
              Authentication built for peace of mind
            </p>
            <h1 className="font-serif text-5xl font-medium leading-[1.04] tracking-[-0.045em] text-[#30312D] sm:text-6xl lg:text-7xl">
              A secure start
              <span className="mt-2 block w-fit rounded-xl bg-[#F8E7A1] px-3 py-1 text-[#30312D]">
                for every journey.
              </span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#77766F]">
              A simple, dependable way to create your account and access your personal dashboard.
              Your credentials stay protected at every step.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                className="motion-button inline-flex min-h-12 items-center justify-center rounded-xl bg-[#D6A72C] px-6 text-sm font-semibold text-[#30312D] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#C49A24] hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F8E7A1]"
                href="/register"
              >
                Create your account
                <span aria-hidden="true" className="ml-2">→</span>
              </Link>
              <Link
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EAE8E0] bg-white px-6 text-sm font-semibold text-[#30312D] transition-colors hover:border-[#D6A72C] hover:bg-[#FAF9F5]"
                href="/login"
              >
                I already have an account
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs font-medium text-[#77766F]">
              <span className="inline-flex items-center gap-2">
                <span className="text-[#A98216]">✓</span> Encrypted sessions
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="text-[#A98216]">✓</span> Hashed passwords
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="text-[#A98216]">✓</span> Private dashboard
              </span>
            </div>
          </div>

          <div className="landing-card-enter relative mx-auto w-full max-w-md">
            <div
              aria-hidden="true"
              className="absolute -inset-5 rounded-[36px] bg-linear-to-br from-[#F8E7A1]/70 via-white/40 to-[#FAF9F5] blur-2xl"
            />
            <div className="relative rounded-[28px] border border-[#EAE8E0] bg-white/95 p-7 shadow-[0_30px_90px_rgba(48,49,45,0.10)] backdrop-blur-xl sm:p-9">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#77766F]">
                    Your workspace
                  </p>
                  <p className="mt-2 text-lg font-semibold text-[#30312D]">Everything in one place</p>
                </div>
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#F8E7A1] text-[#6D5717]">
                  <svg aria-hidden="true" className="h-6 w-6" fill="none" viewBox="0 0 24 24">
                    <path
                      d="M12 3.5l7 3v5.1c0 4.2-2.8 7.5-7 9.1-4.2-1.6-7-4.9-7-9.1V6.5l7-3z"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M9 12l2 2 4-4"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                    />
                  </svg>
                </span>
              </div>
              <div className="stagger-list mt-8 space-y-4">
                <div className="flex items-center gap-4 rounded-2xl border border-[#EAE8E0] bg-[#FAF9F5] p-4">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-[#F8E7A1] text-sm font-bold text-[#574714]">
                    U
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#30312D]">Your account</p>
                    <p className="mt-1 truncate text-xs text-[#77766F]">A private space, just for you</p>
                  </div>
                  <span className="ml-auto h-2.5 w-2.5 rounded-full bg-[#D6A72C] ring-4 ring-[#F8E7A1]" />
                </div>
                <div className="rounded-2xl border border-[#EAE8E0] bg-[#FAF9F5] p-5 text-[#30312D]">
                  <p className="text-xs font-medium tracking-wide text-[#77766F]">SECURITY STATUS</p>
                  <p className="mt-3 text-xl font-semibold tracking-tight">Protected by design</p>
                  <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#EAE8E0]">
                    <div className="h-full w-4/5 rounded-full bg-[#D6A72C]" />
                  </div>
                  <p className="mt-3 text-xs text-[#77766F]">Secure sign-in. Private sessions.</p>
                </div>
              </div>
            </div>
          </div>
        </section>
        <footer className="flex flex-col gap-2 border-t border-[#EAE8E0] py-6 text-xs text-[#77766F] sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Base Auth</span>
          <span>Simple, secure access to your account.</span>
        </footer>
      </div>
    </main>
  );
}
