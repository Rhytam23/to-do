/** What each CSV column means. "ignore" keeps the column out of the import. */

export const ROLES = ["title", "dueDate", "priority", "list", "tags", "status", "id", "ignore"] as const;
export type ColumnRole = (typeof ROLES)[number];

export const ROLE_LABELS: Record<ColumnRole, string> = {
  title: "Title (required)",
  dueDate: "Due date",
  priority: "Priority",
  list: "List",
  tags: "Tags",
  status: "Status",
  id: "ID (duplicate key)",
  ignore: "Ignore",
};

/** Header names that map to a role, compared after normalising case and separators. */
const HEADER_HINTS: Partial<Record<ColumnRole, string[]>> = {
  title: ["title", "task", "name", "summary", "todo", "item"],
  dueDate: ["due", "due date", "duedate", "due at", "deadline", "date"],
  priority: ["priority", "prio"],
  list: ["list", "project"],
  tags: ["tags", "tag", "labels", "label"],
  status: ["status", "state"],
  id: ["id", "external id", "key", "uid"],
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
}

/** Guesses a role for each column from its header. Each role is suggested at most once. */
export function suggestRoles(headers: string[]): ColumnRole[] {
  const used = new Set<ColumnRole>();
  return headers.map((header) => {
    const name = normalizeHeader(header);
    for (const role of Object.keys(HEADER_HINTS) as ColumnRole[]) {
      if (used.has(role)) continue;
      if (HEADER_HINTS[role]?.includes(name)) {
        used.add(role);
        return role;
      }
    }
    return "ignore";
  });
}

/**
 * Checks a column mapping against the file. Returns an error message, or null when valid.
 * Rules: one role per column count, exactly one title column, and each other field used at most once.
 */
export function checkRoles(roles: ColumnRole[], columnCount: number): string | null {
  if (roles.length !== columnCount) {
    return "The column mapping does not match the file's columns. Reload the file and try again.";
  }
  const counts = new Map<ColumnRole, number>();
  for (const role of roles) counts.set(role, (counts.get(role) ?? 0) + 1);
  if ((counts.get("title") ?? 0) !== 1) {
    return "Map exactly one column to Title.";
  }
  for (const role of ROLES) {
    if (role === "ignore" || role === "title") continue;
    if ((counts.get(role) ?? 0) > 1) {
      return `Map at most one column to ${ROLE_LABELS[role]}.`;
    }
  }
  return null;
}

/** Index of the column with a given role, or -1. */
export function indexOfRole(roles: ColumnRole[], role: ColumnRole): number {
  return roles.indexOf(role);
}
