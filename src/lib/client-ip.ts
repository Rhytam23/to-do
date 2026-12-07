/**
 * The address a request came from, for rate limiting. Uses the last entry of X-Forwarded-For, which is the
 * one added by the proxy closest to the server; earlier entries can be set by the client. Falls back to a
 * shared "unknown" key when no header is present.
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const last = forwarded.split(",").map((s) => s.trim()).filter(Boolean).pop();
    if (last) return last;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}
