/**
 * Snapshot version: the latest timestamp among the given dates, as ISO text.
 * Clients use it as a cheap change marker; they still apply the whole snapshot.
 */
export function latestVersion(dates: Date[], fallback: Date): string {
  let latest = fallback.getTime();
  for (const d of dates) {
    if (d.getTime() > latest) latest = d.getTime();
  }
  return new Date(latest).toISOString();
}
