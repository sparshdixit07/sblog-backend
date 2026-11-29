"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reviewBlog } from "@/app/admin/actions";

export default function AdminActions({ id }: { id: number }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");

  function review(action: "publish" | "reject") {
    if (action === "reject" && !reason.trim()) {
      setMessage("Enter a reason before rejecting this blog.");
      return;
    }
    setMessage("");
    startTransition(async () => {
      const result = await reviewBlog(id, action, reason);
      setMessage(result.message);
      if (result.ok) {
        router.replace("/admin/dashboard");
        router.refresh();
      }
    });
  }

  return (
    <div className="mt-8 space-y-5 border-t border-[#EAE8E0] pt-6">
      <div className="space-y-2">
        <label className="block text-sm font-semibold text-[#30312D]" htmlFor="reason">
          Rejection reason
        </label>
        <textarea
          className="min-h-28 w-full rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3 text-sm leading-6 text-[#30312D] outline-none focus:border-[#D6A72C] focus:ring-4 focus:ring-[#F8E7A1]/70"
          maxLength={5000}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Share clear, constructive feedback"
          value={reason}
        />
      </div>
      {message && (
        <p aria-live="polite" className="rounded-xl border border-[#EAE8E0] bg-[#FAF9F5] px-4 py-3 text-sm" role="status">
          {message}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <button
          className="motion-button min-h-11 rounded-xl border border-[#EBC9C1] bg-[#FFF8F6] px-5 text-sm font-semibold text-[#873F34] disabled:cursor-wait disabled:opacity-70"
          disabled={isPending}
          onClick={() => review("reject")}
          type="button"
        >
          {isPending ? "Processing…" : "Reject"}
        </button>
        <button
          className="motion-button min-h-11 rounded-xl bg-[#D6A72C] px-5 text-sm font-semibold text-[#30312D] hover:bg-[#C49A24] disabled:cursor-wait disabled:opacity-70"
          disabled={isPending}
          onClick={() => review("publish")}
          type="button"
        >
          {isPending ? "Processing…" : "Publish"}
        </button>
      </div>
    </div>
  );
}
