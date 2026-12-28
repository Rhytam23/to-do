"use client";

import { useCallback, useSyncExternalStore } from "react";

const fallback = new Map<string, string>();
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("preferences:changed", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("preferences:changed", listener);
  };
}

export function usePreference(key: string, defaultValue: string) {
  const value = useSyncExternalStore(subscribe, () => {
    if (fallback.has(key)) return fallback.get(key)!;
    try { return localStorage.getItem(key) ?? defaultValue; }
    catch { return defaultValue; }
  }, () => defaultValue);
  const save = useCallback((next: string) => {
    try {
      localStorage.setItem(key, next);
      fallback.delete(key);
    } catch { fallback.set(key, next); }
    window.dispatchEvent(new Event("preferences:changed"));
  }, [key]);
  return [value, save] as const;
}
