import type { BlogStatus } from "@/lib/blog-types";

const labels: Record<BlogStatus, string> = {
  draft: "Draft",
  pending_review: "Pending review",
  published: "Published",
  rejected: "Rejected",
};

export default function BlogStatusBadge({ status }: { status: BlogStatus }) {
  return (
    <span className="inline-flex w-fit rounded-full bg-[#F8E7A1] px-3 py-1 text-xs font-semibold text-[#574714]">
      {labels[status]}
    </span>
  );
}
