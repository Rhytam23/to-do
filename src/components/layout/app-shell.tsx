import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/session";
import { getUserProfile } from "@/services/user.service";
import { AppShellClient } from "./app-shell-client";
import { UserPrefsProvider } from "./user-prefs";

/**
 * Server half of the app shell. It loads the signed-in user's profile and preferences once per request,
 * then hands them to the client shell. The protected layout calls this with `user`; the profile loaded
 * here is the source of truth, so the `user` prop is kept only for that call signature.
 */
export async function AppShell({ children }: { user?: { email: string; name: string | null }; children: ReactNode }) {
  const current = await getCurrentUser();
  if (!current) redirect("/login");
  const profile = await getUserProfile(current.id);

  return (
    <UserPrefsProvider value={{ defaultView: profile.defaultView, defaultSort: profile.defaultSort }}>
      <AppShellClient user={{ email: profile.email, name: profile.name, avatarUrl: profile.avatarUrl }}>{children}</AppShellClient>
    </UserPrefsProvider>
  );
}
