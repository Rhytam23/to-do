"use client";

// STUB (owner: shell slice). Keep these exported names. Provides the signed-in user's saved preferences.
import { createContext, useContext, type ReactNode } from "react";
import type { TaskSort } from "@/types/task";

export interface UserPrefs {
  defaultView: "today" | "upcoming" | "all" | "inbox";
  defaultSort: TaskSort;
}

const DEFAULTS: UserPrefs = { defaultView: "today", defaultSort: "manual" };
const UserPrefsContext = createContext<UserPrefs>(DEFAULTS);

export function UserPrefsProvider({ value, children }: { value: UserPrefs; children: ReactNode }) {
  return <UserPrefsContext.Provider value={value}>{children}</UserPrefsContext.Provider>;
}

export function useUserPrefs(): UserPrefs {
  return useContext(UserPrefsContext);
}
