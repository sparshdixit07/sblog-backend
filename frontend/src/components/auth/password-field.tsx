"use client";

import { useState } from "react";

interface PasswordFieldProps {
  id: string;
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  placeholder: string;
  minLength?: number;
  required?: boolean;
}

export default function PasswordField({
  id,
  label,
  name,
  autoComplete,
  placeholder,
  minLength,
  required = true,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-[#30312D]" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          autoComplete={autoComplete}
          className="w-full rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3.5 pr-12 text-sm text-[#30312D] outline-none transition duration-200 placeholder:text-[#77766F] hover:border-[#D6A72C] focus:border-[#D6A72C] focus:ring-4 focus:ring-[#F8E7A1]/70"
          id={id}
          minLength={minLength}
          name={name}
          placeholder={placeholder}
          required={required}
          type={visible ? "text" : "password"}
        />
        <button
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center text-[#77766F] transition-colors duration-200 hover:text-[#745A13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D6A72C]"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
            viewBox="0 0 24 24"
          >
            {visible ? (
              <>
                <path d="M3 3l18 18" />
                <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                <path d="M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 8.5 4.8 9.5 7-.4.9-1.3 2.4-2.7 3.8" />
                <path d="M6.2 6.2C4.3 7.5 3.2 9.3 2.5 12c.5 1.1 1.7 3 3.7 4.5A10 10 0 0012 19c.8 0 1.6-.1 2.3-.3" />
              </>
            ) : (
              <>
                <path d="M2.5 12s3.2-7 9.5-7 9.5 7 9.5 7-3.2 7-9.5 7-9.5-7-9.5-7z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
        </button>
      </div>
    </div>
  );
}
