"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import { TextInput } from "@/components/ui/field";
import { btnPrimary, inputClass, labelClass } from "@/components/ui/styles";
import { useTheme, type ThemeChoice } from "@/hooks/use-theme";
import { ApiError, api } from "@/lib/http";
import { useUserPrefs } from "@/components/layout/user-prefs";
import { DEFAULT_SORTS, DEFAULT_VIEWS, NAME_MAX, type DefaultSort, type DefaultView } from "@/types/user";
import { CategoriesSection } from "./categories-section";
import { SettingsSection } from "./settings-section";
import { ConnectSection } from "./connect-section";
import { YourDataSection } from "./your-data-section";

const VIEW_LABELS: Record<DefaultView, string> = { today: "Today", upcoming: "Upcoming", all: "All tasks", inbox: "Inbox" };
const SORT_LABELS: Record<DefaultSort, string> = { manual: "Manual order", due: "Due date", priority: "Priority", created: "Date created", title: "Title" };
const THEME_OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/**
 * Settings dialog, opened from the user menu and the mobile sidebar. It uses the shared Modal, which
 * provides dialog semantics, Escape to close and focus return. The body mounts only while open, so
 * each opening starts from the saved values.
 */
export function SettingsModal({ open, onClose, name, email }: { open: boolean; onClose: () => void; name: string | null; email: string }) {
  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className="space-y-8">
        <SettingsSection title="Appearance">
          <ThemeChoices />
        </SettingsSection>
        <SettingsSection title="Views and lists">
          <ViewPrefs />
        </SettingsSection>
        <SettingsSection title="Account">
          <AccountForm name={name} email={email} />
        </SettingsSection>
        <SettingsSection title="Connect">
          <ConnectSection email={email} />
        </SettingsSection>
        <SettingsSection title="Your data">
          <YourDataSection />
        </SettingsSection>
        <CategoriesSection />
      </div>
    </Modal>
  );
}

function ThemeChoices() {
  const { theme, choose } = useTheme();
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="sr-only">Theme</legend>
      {THEME_OPTIONS.map((o) => (
        <label key={o.value} className="relative cursor-pointer">
          <input
            type="radio"
            name="theme"
            value={o.value}
            checked={theme === o.value}
            onChange={() => choose(o.value)}
            className="peer sr-only"
          />
          <span
            className={`block rounded-md border px-3.5 py-2 text-sm font-medium transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
              theme === o.value ? "border-accent bg-accent-soft text-accent" : "border-rule bg-surface text-ink hover:bg-paper-2"
            }`}
          >
            {o.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function ViewPrefs() {
  const prefs = useUserPrefs();
  const router = useRouter();
  const [view, setView] = useState<DefaultView>(prefs.defaultView);
  const [sort, setSort] = useState<DefaultSort>(prefs.defaultSort);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(patch: { defaultView: DefaultView } | { defaultSort: DefaultSort }) {
    setSaving(true);
    setError(null);
    try {
      await api("/api/me", { method: "PATCH", body: patch });
      router.refresh();
    } catch (err) {
      // Put the controls back to the last saved values.
      setView(prefs.defaultView);
      setSort(prefs.defaultSort);
      setError(err instanceof ApiError ? err.message : "Could not save your preference.");
    } finally {
      setSaving(false);
    }
  }

  return (
    // Selects are not disabled while saving: a disabled control drops focus. aria-busy signals the save instead.
    <div className="space-y-4" aria-busy={saving}>
      <div>
        <label htmlFor="pref-view" className={labelClass}>Default view</label>
        <p className="mb-1.5 text-xs text-muted">Opened by the To-Do link in the top bar.</p>
        <select
          id="pref-view"
          value={view}
          onChange={(e) => {
            const next = e.target.value as DefaultView;
            setView(next);
            void save({ defaultView: next });
          }}
          className={inputClass}
        >
          {DEFAULT_VIEWS.map((v) => (
            <option key={v} value={v}>{VIEW_LABELS[v]}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="pref-sort" className={labelClass}>Default sort</label>
        <select
          id="pref-sort"
          value={sort}
          onChange={(e) => {
            const next = e.target.value as DefaultSort;
            setSort(next);
            void save({ defaultSort: next });
          }}
          className={inputClass}
        >
          {DEFAULT_SORTS.map((s) => (
            <option key={s} value={s}>{SORT_LABELS[s]}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="text-sm text-danger dark:text-danger">{error}</p>}
    </div>
  );
}

function AccountForm({ name: initialName, email }: { name: string | null; email: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName ?? "");
  const [error, setError] = useState<string | undefined>();
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    setStatus(null);
    try {
      await api("/api/me", { method: "PATCH", body: { name } });
      setStatus("Saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields?.name ?? err.message) : "Could not save your name.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <TextInput
        label="Name"
        value={name}
        maxLength={NAME_MAX}
        autoComplete="name"
        onChange={(e) => setName(e.target.value)}
        error={error}
        hint="Shown in the top bar. Leave empty to clear it."
      />
      <p className="text-xs text-muted">Email: {email}</p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Saving…" : "Save name"}
        </button>
        {status && <span role="status" className="text-sm text-muted">{status}</span>}
      </div>
    </form>
  );
}
