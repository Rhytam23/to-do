"use client";

import { useCallback, useEffect } from "react";
import { usePreference } from "./use-preference";

export type ThemeChoice = "light" | "dark" | "system";

const STORAGE_KEY = "todo-theme";

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/** Light / dark / system. The class is also set by an inline script before paint (see layout.tsx). */
export function useTheme() {
  const [choice, setChoice] = usePreference(STORAGE_KEY, "system");
  const theme: ThemeChoice = choice === "dark" || choice === "light" ? choice : "system";
  useEffect(() => {
    apply(theme);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);
  const choose = useCallback((next: ThemeChoice) => setChoice(next), [setChoice]);

  const cycle = useCallback(() => {
    choose(theme === "system" ? "dark" : theme === "dark" ? "light" : "system");
  }, [theme, choose]);

  return { theme, choose, cycle };
}
