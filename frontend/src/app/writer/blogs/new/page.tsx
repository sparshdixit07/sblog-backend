import BlogEditor from "@/components/blogs/blog-editor";
import BlogHeader from "@/components/blogs/blog-header";
import { requireRole } from "@/lib/require-role";

export const metadata = { title: "Create Blog" };

export default async function NewBlogPage() {
  await requireRole("writer");
  return (
    <main className="page-enter min-h-screen bg-[#FAF9F5] px-5 py-8 text-[#30312D] sm:px-8 sm:py-12">
      <section className="mx-auto w-full max-w-4xl">
        <BlogHeader role="writer" />
        <div className="mt-8 rounded-[28px] border border-[#EAE8E0] bg-white p-6 shadow-[0_24px_70px_rgba(48,49,45,0.08)] sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8D7019]">
            New story
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight">Create Blog</h1>
          <p className="mt-3 text-sm leading-6 text-[#77766F]">
            Save a draft to keep working later, or submit it for Admin feedback.
          </p>
          <BlogEditor />
        </div>
      </section>
    </main>
  );
}
