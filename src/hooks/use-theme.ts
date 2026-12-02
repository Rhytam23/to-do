"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeChoice = "light" | "dark" | "system";

const STORAGE_KEY = "todo-theme";

function readStored(): ThemeChoice {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/** Light / dark / system. The class is also set by an inline script before paint (see layout.tsx). */
export function useTheme() {
  const [theme, setTheme] = useState<ThemeChoice>("system");

  useEffect(() => {
    const initial = readStored();
    setTheme(initial);
    apply(initial);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readStored() === "system") apply("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const choose = useCallback((next: ThemeChoice) => {
    setTheme(next);
    apply(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage can be blocked; the choice still applies for this page */
    }
  }, []);

  const cycle = useCallback(() => {
    choose(theme === "system" ? "dark" : theme === "dark" ? "light" : "system");
  }, [theme, choose]);

  return { theme, choose, cycle };
}
