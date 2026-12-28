"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/http";
import type { Project, TagInfo } from "@/types/project";

/** Shared sidebar data: projects (with open counts) and tags. Refreshed after task changes. */
interface ProjectsState {
  projects: Project[];
  tags: TagInfo[];
  loading: boolean;
  refresh: () => Promise<void>;
}

const ProjectsContext = createContext<ProjectsState | null>(null);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tags, setTags] = useState<TagInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([
        api<{ projects: Project[] }>("/api/projects"),
        api<{ tags: TagInfo[] }>("/api/tags"),
      ]);
      setProjects(p.projects);
      setTags(t.tags);
    } catch {
      /* keep the last good data; the sidebar is not critical */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const onChange = () => void refresh();
    window.addEventListener("tasks:changed", onChange);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("tasks:changed", onChange);
    };
  }, [refresh]);

  const value = useMemo(() => ({ projects, tags, loading, refresh }), [projects, tags, loading, refresh]);
  return createElement(ProjectsContext.Provider, { value }, children);
}

export function useProjects(): ProjectsState {
  const ctx = useContext(ProjectsContext);
  if (!ctx) throw new Error("useProjects must be used inside <ProjectsProvider>");
  return ctx;
}

/** Notifies every listener that tasks changed, so lists and sidebar counts refresh. */
export function emitTasksChanged() {
  window.dispatchEvent(new Event("tasks:changed"));
}
