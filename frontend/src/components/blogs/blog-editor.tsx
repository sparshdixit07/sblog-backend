"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { saveWriterBlog } from "@/app/writer/actions";

export default function BlogEditor({
  blog,
}: {
  blog?: { id: number; title: string; content: string };
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function save(submitForReview: boolean) {
    const form = formRef.current;
    if (!form?.reportValidity()) {
      return;
    }
    const formData = new FormData(form);
    setMessage("");
    startTransition(async () => {
      const result = await saveWriterBlog({
        ...(blog ? { id: blog.id } : {}),
        title: String(formData.get("title") ?? ""),
        content: String(formData.get("content") ?? ""),
        submitForReview,
      });
      setMessage(result.message);
      if (result.ok) {
        router.replace("/writer/dashboard");
        router.refresh();
      }
    });
  }

  return (
    <form className="mt-8 space-y-5" ref={formRef}>
      <div className="space-y-2">
        <label className="block text-sm font-semibold text-[#30312D]" htmlFor="title">
          Title
        </label>
        <input
          className="w-full rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3.5 text-sm text-[#30312D] outline-none focus:border-[#D6A72C] focus:ring-4 focus:ring-[#F8E7A1]/70"
          defaultValue={blog?.title}
          id="title"
          maxLength={200}
          name="title"
          required
        />
      </div>
      <div className="space-y-2">
        <label className="block text-sm font-semibold text-[#30312D]" htmlFor="content">
          Blog content
        </label>
        <textarea
          className="min-h-72 w-full resize-y rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3.5 text-sm leading-7 text-[#30312D] outline-none focus:border-[#D6A72C] focus:ring-4 focus:ring-[#F8E7A1]/70"
          defaultValue={blog?.content}
          id="content"
          maxLength={500_000}
          name="content"
          required
          rows={14}
        />
      </div>
      {message && (
        <p aria-live="polite" className="rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3 text-sm text-[#30312D]" role="status">
          {message}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Link
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#EAE8E0] bg-white px-5 text-sm font-semibold text-[#30312D] hover:bg-[#FAF9F5]"
          href="/writer/dashboard"
        >
          Cancel
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            className="motion-button min-h-11 rounded-xl border border-[#EAE8E0] bg-white px-5 text-sm font-semibold text-[#30312D] hover:border-[#D6A72C] disabled:cursor-wait disabled:opacity-70"
            disabled={isPending}
            onClick={() => save(false)}
            type="button"
          >
            {isPending ? "Saving…" : "Save Draft"}
          </button>
          <button
            className="motion-button min-h-11 rounded-xl bg-[#D6A72C] px-5 text-sm font-semibold text-[#30312D] hover:bg-[#C49A24] disabled:cursor-wait disabled:opacity-70"
            disabled={isPending}
            onClick={() => save(true)}
            type="button"
          >
            {isPending ? "Submitting…" : "Submit for Review"}
          </button>
        </div>
      </div>
    </form>
  );
}
