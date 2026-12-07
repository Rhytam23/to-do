"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/http";
import { Avatar } from "./avatar";

export interface ShellUser {
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

const ITEM = "flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50";

/**
 * Account button in the top bar. The name is shown next to the photo; the email appears only inside
 * the menu, in smaller muted text. Users without a name see just the photo or initials.
 */
export function UserMenu({ user, onOpenSettings }: { user: ShellUser; onOpenSettings: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Close the menu and put focus back on the trigger first, so the dialog returns focus to the trigger.
  function openSettings() {
    setOpen(false);
    triggerRef.current?.focus();
    onOpenSettings();
  }

  async function logout() {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full p-0.5 transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Avatar name={user.name} email={user.email} avatarUrl={user.avatarUrl} />
        {user.name && <span className="hidden max-w-40 truncate pr-1 text-sm text-ink sm:inline">{user.name}</span>}
      </button>

      {open && (
        <div id={panelId} className="absolute right-0 z-30 mt-2 w-64 rounded-md border border-rule bg-surface p-1.5 shadow-lg dark:border-rule dark:bg-surface">
          <div className="flex items-center gap-3 px-3 py-2">
            <Avatar name={user.name} email={user.email} avatarUrl={user.avatarUrl} size={36} />
            <div className="min-w-0">
              {user.name && <p className="truncate text-sm font-medium text-ink">{user.name}</p>}
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-rule" />
          <button type="button" onClick={openSettings} className={ITEM}>
            Settings
          </button>
          <button type="button" onClick={logout} disabled={busy} className={ITEM}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
