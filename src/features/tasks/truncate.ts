/** Result of capping a list at a maximum size. */
export interface TruncatedList<T> {
  items: T[];
  truncated: boolean;
}

/**
 * Returns at most `limit` items and whether the input exceeded the limit.
 * Pure: used by task list queries so the UI can warn when results are cut off.
 */
export function truncateList<T>(rows: T[], limit: number): TruncatedList<T> {
  if (rows.length > limit) {
    return { items: rows.slice(0, limit), truncated: true };
  }
  return { items: rows, truncated: false };
}
