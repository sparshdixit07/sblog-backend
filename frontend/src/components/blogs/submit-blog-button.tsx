"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitWriterBlog } from "@/app/writer/actions";

export default function SubmitBlogButton({ id }: { id: number }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function submit() {
    setMessage("");
    startTransition(async () => {
      const result = await submitWriterBlog(id);
      setMessage(result.message);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        className="text-sm font-semibold text-[#745A13] underline decoration-[#D6A72C] underline-offset-4 disabled:opacity-60"
        disabled={isPending}
        onClick={submit}
        type="button"
      >
        {isPending ? "Submitting…" : "Submit for review"}
      </button>
      {message && <span aria-live="polite" className="text-xs text-[#77766F]" role="status">{message}</span>}
    </span>
  );
}
