import { timingSafeEqual } from "crypto";

/**
 * Shared-secret check for every /api/cats/* endpoint.
 * `Authorization: Bearer <CATS_SYNC_SECRET>` — timing-safe, fails closed when unset.
 */
export function checkCatsSecret(req: Request): boolean {
  const expected = process.env.CATS_SYNC_SECRET;
  if (!expected) return false;
  const auth = req.headers.get("authorization") ?? "";
  const provided = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
