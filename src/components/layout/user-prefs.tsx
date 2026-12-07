"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_PREFS, type UserPrefs } from "@/types/user";

export type { UserPrefs } from "@/types/user";

const UserPrefsContext = createContext<UserPrefs>(DEFAULT_PREFS);

/**
 * Provides the signed-in user's saved preferences. The server loads them (see app-shell.tsx) and passes
 * them in as props. After a change, the settings modal calls router.refresh() to update this value.
 */
export function UserPrefsProvider({ value, children }: { value: UserPrefs; children: ReactNode }) {
  return <UserPrefsContext.Provider value={value}>{children}</UserPrefsContext.Provider>;
}

export function useUserPrefs(): UserPrefs {
  return useContext(UserPrefsContext);
}
