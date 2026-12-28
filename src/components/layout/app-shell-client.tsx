"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ProjectsProvider, emitTasksChanged, useProjects } from "@/hooks/use-projects";
import { api } from "@/lib/http";
import { useToast } from "@/components/ui/toast";
import { EditorProvider } from "@/components/tasks/editor-context";
import { ReminderWatcher } from "@/components/tasks/reminder-watcher";
import { InvitationBell } from "@/components/teams/invitation-bell";
import { SettingsModal } from "@/components/settings/settings-modal";
import { Modal } from "@/components/ui/modal";
import { TextInput } from "@/components/ui/field";
import { btnDanger, btnGhost, btnPrimary, btnSecondary } from "@/components/ui/styles";
import { ApiError } from "@/lib/http";
import type { Project } from "@/types/project";
import { useUserPrefs } from "./user-prefs";
import { UserMenu, type ShellUser } from "./user-menu";

const COLLAPSED_KEY = "todo-sidebar-collapsed";

/** Sidebar links, in the order the spec lists them. Teams, Calendar, Analytics and Import are owned by other slices. */
const VIEWS = [
  { href: "/teams", label: "Teams", icon: "\u25ce" },
  { href: "/home", label: "My dashboard", icon: "⌂" },
  { href: "/needs-attention", label: "Needs attention", icon: "!" },
  { href: "/today", label: "Today", icon: "☀" },
  { href: "/upcoming", label: "Upcoming", icon: "▦" },
  { href: "/all", label: "My tasks", icon: "≡" },
  { href: "/completed", label: "Completed", icon: "✓" },
  { href: "/inbox", label: "Inbox", icon: "◻" },
  { href: "/archived", label: "Archived", icon: "▣" },
  { href: "/calendar", label: "Calendar", icon: "▤" },
  { href: "/analytics", label: "Analytics", icon: "↗" },
  { href: "/import", label: "Import", icon: "↥" },
];

/** Client half of the app shell. The server AppShell (app-shell.tsx) loads the user and preferences. */
export function AppShellClient({ user, children }: { user: ShellUser; children: ReactNode }) {
  return (
    <ProjectsProvider>
      <EditorProvider>
        <Shell user={user}>{children}</Shell>
        <ReminderWatcher />
      </EditorProvider>
    </ProjectsProvider>
  );
}

function Shell({ user, children }: { user: ShellUser; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // The hamburger is visible on mobile, so focus can return to it when the dialog closes.
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const prefs = useUserPrefs();

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "1");
    } catch {
      /* storage blocked: default to expanded */
    }
  }, []);

  useEffect(() => setDrawerOpen(false), [pathname]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      const next = !c;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  function openSettingsFromDrawer() {
    menuButtonRef.current?.focus();
    setDrawerOpen(false);
    setSettingsOpen(true);
  }

  return (
    <div className="flex min-h-dvh bg-paper text-ink dark:bg-paper dark:text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow dark:focus:bg-paper-2">
        Skip to content
      </a>

      {drawerOpen && <div className="fixed inset-0 z-30 bg-paper/40 md:hidden" onClick={() => setDrawerOpen(false)} aria-hidden="true" />}

      <aside
        aria-label="Sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-rule bg-surface transition-transform duration-200 dark:border-rule dark:bg-surface md:sticky md:top-0 md:h-dvh md:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "md:w-16" : "md:w-64"}`}
      >
        <SidebarBody collapsed={collapsed} pathname={pathname} onNavigate={() => setDrawerOpen(false)} />
        <div className="border-t border-rule p-3 md:hidden">
          <button type="button" onClick={openSettingsFromDrawer} className={`${btnGhost} w-full justify-start`}>
            <span aria-hidden="true" className="w-5 text-center">⚙</span>
            Settings
          </button>
        </div>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`${btnGhost} m-2 hidden md:inline-flex`}
        >
          {collapsed ? "»" : "« Collapse"}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-rule bg-surface/80 px-4 py-3 backdrop-blur dark:border-rule dark:bg-surface/80">
          <div className="flex items-center gap-2">
            <div className="md:hidden">
              <button ref={menuButtonRef} type="button" onClick={() => setDrawerOpen(true)} aria-label="Open menu" className={btnGhost}>
                ☰
              </button>
            </div>
            <Link href={`/${prefs.defaultView}`} title="Go to your default view" className="rounded-md px-1 font-semibold focus-visible:outline-2 focus-visible:outline-accent">
              To-Do
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <InvitationBell />
            <UserMenu user={user} onOpenSettings={() => setSettingsOpen(true)} />
          </div>
        </header>
        <main id="main" className="flex-1 px-4 py-6 sm:px-8">
          {children}
        </main>
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} name={user.name} email={user.email} />
    </div>
  );
}

function SidebarBody({ collapsed, pathname, onNavigate }: { collapsed: boolean; pathname: string; onNavigate: () => void }) {
  const { projects, tags } = useProjects();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);

  return (
    <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-6 overflow-y-auto p-3">
      <ul className="space-y-1">
        {VIEWS.map((v) => {
          const active = pathname === v.href || (v.href === "/teams" && pathname.startsWith("/teams/"));
          return (
            <li key={v.href}>
              <Link
                href={v.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={collapsed ? v.label : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                  active
                    ? "bg-accent-soft font-medium text-accent dark:bg-accent-soft/60 dark:text-accent"
                    : "text-ink hover:bg-paper-2 dark:text-muted dark:hover:bg-paper-2"
                } ${collapsed ? "md:justify-center md:px-0" : ""}`}
              >
                <span aria-hidden="true" className="w-5 text-center">{v.icon}</span>
                <span className={collapsed ? "md:sr-only" : ""}>{v.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div>
        <div className={`mb-2 flex items-center justify-between px-3 text-sm font-medium text-muted ${collapsed ? "md:sr-only" : ""}`}>
          <span>Lists</span>
          <button type="button" onClick={() => setCreating(true)} className="rounded px-1 text-base leading-none hover:text-ink dark:hover:text-ink" aria-label="New list">
            +
          </button>
        </div>
        <ul className="space-y-1">
          {projects.map((p) => {
            const href = `/project/${p.id}`;
            const active = pathname === href;
            return (
              <li key={p.id} className="group flex items-center">
                <Link
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? p.name : undefined}
                  className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-accent ${
                    active ? "bg-accent-soft font-medium text-accent dark:bg-accent-soft/60 dark:text-accent" : "text-ink hover:bg-paper-2 dark:text-muted dark:hover:bg-paper-2"
                  } ${collapsed ? "md:justify-center md:px-0" : ""}`}
                >
                  <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
                  <span className={`truncate ${collapsed ? "md:sr-only" : ""}`}>{p.name}</span>
                  {p.openCount > 0 && <span className={`ml-auto text-xs text-muted ${collapsed ? "md:hidden" : ""}`}>{p.openCount}</span>}
                </Link>
                {!collapsed && (
                  <button type="button" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} className="mr-1 hidden rounded p-1 text-xs text-muted hover:text-ink group-hover:block focus-visible:block dark:hover:text-ink">
                    ✎
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {projects.length === 0 && (
          <p className={`px-3 text-xs text-muted ${collapsed ? "md:hidden" : ""}`}>No lists yet. Create one with +.</p>
        )}
      </div>

      {tags.length > 0 && (
        <div className={collapsed ? "md:hidden" : ""}>
          <p className="mb-2 px-3 text-sm font-medium text-muted">Tags</p>
          <ul className="flex flex-wrap gap-1.5 px-3">
            {tags.slice(0, 12).map((t) => (
              <li key={t.name}>
                <Link
                  href={`/all?tag=${encodeURIComponent(t.name)}`}
                  onClick={onNavigate}
                  className="rounded-full bg-paper-2 px-2 py-0.5 text-xs text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent dark:bg-paper-2 dark:text-muted dark:hover:text-ink"
                >
                  #{t.name} <span className="text-muted">{t.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {creating && <ProjectDialog onClose={() => setCreating(false)} />}
      {editing && <ProjectDialog project={editing} onClose={() => setEditing(null)} />}
    </nav>
  );
}

function ProjectDialog({ project, onClose }: { project?: Project; onClose: () => void }) {
  const [name, setName] = useState(project?.name ?? "");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const { refresh } = useProjects();
  const router = useRouter();
  const toast = useToast();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      if (project) await api(`/api/projects/${project.id}`, { method: "PATCH", body: { name } });
      else await api("/api/projects", { method: "POST", body: { name } });
      await refresh();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields?.name ?? err.message) : "Could not save the list.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!project) return;
    setBusy(true);
    try {
      await api(`/api/projects/${project.id}`, { method: "DELETE" });
      await refresh();
      emitTasksChanged();
      toast.show("List deleted. Its tasks moved to Inbox.");
      onClose();
      router.push("/inbox");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={project ? "Edit list" : "New list"}
      footer={
        <>
          {project ? (
            <button type="button" onClick={remove} disabled={busy} className={btnDanger}>
              Delete list
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
            <button type="submit" form="project-form" disabled={busy || !name.trim()} className={btnPrimary}>Save</button>
          </div>
        </>
      }
    >
      <form id="project-form" onSubmit={save} noValidate>
        <TextInput label="Name" data-autofocus value={name} onChange={(e) => setName(e.target.value)} error={error} maxLength={60} placeholder="e.g. Home, Work, Reading" />
      </form>
    </Modal>
  );
}
