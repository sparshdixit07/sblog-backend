import { auth } from "@/auth";
import type { UserRole } from "./blog-types";
import { redirect } from "next/navigation";

export async function requireRole(role: UserRole) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.role !== role) {
    redirect(
      session.user.role === "writer"
        ? "/writer/dashboard"
        : session.user.role === "admin"
          ? "/admin/dashboard"
          : "/login"
    );
  }
  return session.user;
}
