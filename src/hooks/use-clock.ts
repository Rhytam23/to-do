"use client";

import { useEffect, useState } from "react";

/** Sample the browser clock on minute boundaries and immediately after sleep. */
export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      if (document.visibilityState !== "hidden") setNow(new Date());
      timer = window.setTimeout(refresh, 60_000 - Date.now() % 60_000);
    }
    timer = window.setTimeout(refresh, 60_000 - Date.now() % 60_000);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return now;
}
