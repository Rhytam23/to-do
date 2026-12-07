/**
 * Shared class strings. Colors come from the tokens in globals.css, so both modes stay in sync.
 * Radius rule (see docs/DESIGN.md): controls and panels use 4px (rounded-sm); floating layers
 * (menus, toasts, modals) use 6px (rounded-md). Nothing uses larger radii.
 */
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export const btnPrimary = `inline-flex items-center justify-center gap-2 rounded-sm bg-accent px-3.5 py-2 text-sm font-medium text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;

export const btnSecondary = `inline-flex items-center justify-center gap-2 rounded-sm border border-edge bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-2 disabled:opacity-50 ${focus}`;

export const btnGhost = `inline-flex items-center justify-center gap-2 rounded-sm px-2.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-paper-2 hover:text-ink disabled:opacity-50 ${focus}`;

export const btnDanger = `inline-flex items-center justify-center gap-2 rounded-sm px-2.5 py-2 text-sm font-medium text-danger transition-colors hover:bg-paper-2 disabled:opacity-50 ${focus}`;

/** Text-style input: a field with a visible edge and a clear focus ring. */
export const inputClass = `w-full rounded-sm border border-edge bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 aria-[invalid=true]:border-danger`;

export const labelClass = "mb-1.5 block text-sm font-medium text-ink";

/** A bordered panel. No shadow: the hairline does the separating. */
export const cardClass = "rounded-sm border border-rule bg-surface";
