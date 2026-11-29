"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import PasswordField from "@/components/auth/password-field";

function subscribeToPopState(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function getRegisteredQueryParam() {
  return new URLSearchParams(window.location.search).get("registered") === "1";
}

export default function Login() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [requestedRole, setRequestedRole] = useState<"writer" | "admin">("writer");
  const registered = useSyncExternalStore(subscribeToPopState, getRegisteredQueryParam, () => false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    setMessage("");
    startTransition(async () => {
      try {
        const result = await signIn("credentials", {
          email,
          password,
          requestedRole,
          redirect: false,
          redirectTo: requestedRole === "writer" ? "/dashboard" : "/admin/dashboard",
        });

        if (result?.error) {
          const errorCode = result.url
            ? new URL(result.url, window.location.origin).searchParams.get("code")
            : null;
          if (errorCode === "role_mismatch") {
            setMessage(`This account is not registered as a ${requestedRole}. Choose the correct login option.`);
            return;
          }
          setMessage("The email or password is incorrect. Please try again.");
          return;
        }

        router.replace(requestedRole === "writer" ? "/dashboard" : "/admin/dashboard");
        router.refresh();
      } catch {
        setMessage("We could not reach the sign-in service. Please try again.");
      }
    });
  }

  return (
    <main className="page-enter auth-screen relative grid min-h-screen place-items-center overflow-hidden px-5 py-12">
      <div
        aria-hidden="true"
        className="auth-glow pointer-events-none absolute inset-0"
      />
      <section
        aria-labelledby="login-title"
        className="auth-card-enter relative w-full max-w-110 rounded-[30px] border border-[#EAE8E0] bg-white/95 p-7 shadow-[0_28px_80px_rgba(48,49,45,0.10)] backdrop-blur-xl sm:p-10"
      >
        <Link className="mb-9 inline-flex items-center gap-3" href="/">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F8E7A1] text-lg font-bold text-[#30312D] shadow-sm">
            B
          </span>
          <span className="text-sm font-bold tracking-tight text-[#30312D]">baseauth</span>
        </Link>

        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
          Welcome back
        </p>
        <h1 className="font-serif text-3xl font-medium tracking-tight text-[#30312D]">
          Sign in to your account
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#77766F]">
          Enter your details to securely continue to your dashboard.
        </p>

        {registered && (
          <p
            aria-live="polite"
            className="success-notice mt-6 flex items-center gap-3 rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3 text-sm font-medium text-[#30312D]"
            role="status"
          >
            <span
              aria-hidden="true"
              className="success-check grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#F8E7A1] text-[#574714]"
            >
              ✓
            </span>
            Account created successfully. Please sign in.
          </p>
        )}

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <fieldset className="space-y-2">
            <legend className="block text-sm font-semibold text-[#30312D]">Sign in as</legend>
            <div className="grid grid-cols-2 gap-3">
              {([
                ["writer", "Writer Login"],
                ["admin", "Admin Login"],
              ] as const).map(([role, label]) => (
                <label
                  className={`cursor-pointer rounded-xl border px-4 py-3 text-center text-sm font-semibold transition ${
                    requestedRole === role
                      ? "border-[#D6A72C] bg-[#F8E7A1]/50 text-[#30312D]"
                      : "border-[#EAE8E0] bg-white text-[#77766F] hover:border-[#D6A72C]"
                  }`}
                  key={role}
                >
                  <input
                    checked={requestedRole === role}
                    className="sr-only"
                    name="requestedRole"
                    onChange={() => setRequestedRole(role)}
                    type="radio"
                    value={role}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label className="block text-sm font-semibold text-[#30312D]" htmlFor="email">
              Email address
            </label>
            <input
              autoComplete="email"
              className="w-full rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3.5 text-sm text-[#30312D] outline-none transition duration-200 placeholder:text-[#77766F] hover:border-[#D6A72C] focus:border-[#D6A72C] focus:ring-4 focus:ring-[#F8E7A1]/70"
              id="email"
              maxLength={255}
              name="email"
              placeholder="you@example.com"
              required
              type="email"
            />
          </div>

          <PasswordField
            autoComplete="current-password"
            id="password"
            label="Password"
            name="password"
            placeholder="Enter your password"
          />

          {message && (
            <p
              aria-live="polite"
              className="message-enter rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-4 py-3 text-sm text-[#873F34]"
              role="alert"
            >
              {message}
            </p>
          )}

          <button
            aria-busy={isPending}
            className="motion-button inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D6A72C] px-4 py-3.5 text-sm font-semibold text-[#30312D] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#C49A24] hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F8E7A1] disabled:cursor-wait disabled:opacity-70"
            disabled={isPending}
            type="submit"
          >
            {isPending && (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-[#30312D]/30 border-t-[#30312D]"
              />
            )}
            {isPending ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-[#77766F]">
          New to Base Auth?{" "}
          <Link className="font-semibold text-[#745A13] transition-colors hover:text-[#30312D]" href="/register">
            Create an account
          </Link>
        </p>
      </section>
    </main>
  );
}