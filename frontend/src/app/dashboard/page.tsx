import { auth } from "@/auth";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Dashboard",
};

export default async function Dashboard() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login");
  }
  if (session.user.role === "writer") {
    redirect("/writer/dashboard");
  }
  if (session.user.role === "admin") {
    redirect("/admin/dashboard");
  }
  redirect("/login");
}
