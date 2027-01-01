import { ApiError } from "./http";

type Bucket = { count: number; resetAt: number };

const globalForLimiter = globalThis as unknown as { waitroomRateBuckets?: Map<string, Bucket> };
const buckets = globalForLimiter.waitroomRateBuckets ?? new Map<string, Bucket>();
globalForLimiter.waitroomRateBuckets = buckets;

/**
 * Tiny fixed-window in-memory rate limiter (single-node, good enough for a local SQLite app).
 */
export function rateLimit(key: string, limit: number, windowMs: number, message = "Too many requests. Please wait a moment.") {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit) throw new ApiError(429, message);
}
