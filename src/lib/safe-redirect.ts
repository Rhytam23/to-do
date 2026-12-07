/**
 * Returns `next` only when it is a same-site path, otherwise `fallback`.
 * Browsers treat "\" as "/", so "/\evil.example" would leave the site. The check therefore
 * rejects backslashes and control characters, then confirms the URL keeps the same origin.
 */
const PROBE_ORIGIN = "https://same-site.invalid";

export function safeNextPath(next: string | null | undefined, fallback = "/home"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  if (next.includes("\\") || /[\u0000-\u001f\u007f]/.test(next)) return fallback;
  try {
    return new URL(next, PROBE_ORIGIN).origin === PROBE_ORIGIN ? next : fallback;
  } catch {
    return fallback;
  }
}
