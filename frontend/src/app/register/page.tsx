"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { registerUser } from "./actions";
import PasswordField from "@/components/auth/password-field";

export default function Register() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const input = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    };

    setMessage("");
    startTransition(async () => {
      const result = await registerUser(input);
      if (result.ok) {
        router.replace("/login?registered=1");
        return;
      }
      setMessage(result.message);
    });
  }

  return (
    <main className="page-enter auth-screen relative grid min-h-screen place-items-center overflow-hidden px-5 py-12">
      <div
        aria-hidden="true"
        className="auth-glow pointer-events-none absolute inset-0"
      />
      <section
        aria-labelledby="register-title"
        className="auth-card-enter relative w-full max-w-110 rounded-[30px] border border-[#EAE8E0] bg-white/95 p-7 shadow-[0_28px_80px_rgba(48,49,45,0.10)] backdrop-blur-xl sm:p-10"
      >
        <Link className="mb-9 inline-flex items-center gap-3" href="/">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F8E7A1] text-lg font-bold text-[#30312D] shadow-sm">
            B
          </span>
          <span className="text-sm font-bold tracking-tight text-[#30312D]">baseauth</span>
        </Link>

        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
          Get started
        </p>
        <h1 className="font-serif text-3xl font-medium tracking-tight text-[#30312D]">
          Create your account
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#77766F]">
          A secure place for everything you do with Base Auth.
        </p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-[#30312D]" htmlFor="name">
              Full name
            </label>
            <input
              autoComplete="name"
              className="w-full rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3.5 text-sm text-[#30312D] outline-none transition duration-200 placeholder:text-[#77766F] hover:border-[#D6A72C] focus:border-[#D6A72C] focus:ring-4 focus:ring-[#F8E7A1]/70"
              id="name"
              maxLength={100}
              name="name"
              placeholder="Your name"
              required
            />
          </div>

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
            autoComplete="new-password"
            id="password"
            label="Password"
            minLength={8}
            name="password"
            placeholder="At least 8 characters"
          />
          <p className="-mt-3 text-xs leading-5 text-[#77766F]">
            Use 8–72 bytes. Your password is protected with bcrypt.
          </p>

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
            {isPending ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-[#77766F]">
          Already have an account?{" "}
          <Link className="font-semibold text-[#745A13] transition-colors hover:text-[#30312D]" href="/login">
            Sign in
          </Link>
        </p>
      </section>
    </main>
  );
}