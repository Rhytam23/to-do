import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { AppShell } from "@/components/layout/app-shell";

/** Protected area. The proxy redirects by cookie; this re-checks the session in the database. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <AppShell user={{ email: user.email, name: user.name }}>{children}</AppShell>;
}
