"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { TaskEditor, type EditorTarget } from "./task-editor";

interface EditorApi {
  openEditor: (target?: EditorTarget) => void;
}

const EditorContext = createContext<EditorApi | null>(null);

/** Lets any view open the task editor without owning its state. */
export function EditorProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<EditorTarget | null>(null);
  const openEditor = useCallback((t?: EditorTarget) => setTarget(t ?? {}), []);
  const close = useCallback(() => setTarget(null), []);
  const api = useMemo(() => ({ openEditor }), [openEditor]);

  return (
    <EditorContext.Provider value={api}>
      {children}
      {target && <TaskEditor key={target.task?.id ?? "new"} target={target} onClose={close} />}
    </EditorContext.Provider>
  );
}

export function useEditor(): EditorApi {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useEditor must be used inside <EditorProvider>");
  return ctx;
}
