import crypto from "node:crypto";

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

/**
 * Checks `Authorization: Bearer <secret>` in constant time. Both values are hashed first so
 * the comparison always runs on equal-length buffers and leaks no length information.
 * An unset secret never authorizes anything.
 */
export function isCronRequestAuthorized(authorization: string | null, secret: string | undefined): boolean {
  if (!secret) return false;
  if (!authorization || !authorization.startsWith("Bearer ")) return false;
  const presented = authorization.slice("Bearer ".length);
  return crypto.timingSafeEqual(sha256(presented), sha256(secret));
}
