// Memory-bounded in-process sliding-window rate limiter.
// Protects auth, signup, password reset, public token mutations, and admin endpoints
// against brute-force, credential stuffing, password spraying, and spam.

const MAX_BUCKETS = 10_000;
const buckets = new Map();

function pruneExpired(now) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
  // If still above cap under extreme flood, evict oldest entries.
  while (buckets.size >= MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

/**
 * Consume one token from the rate-limit bucket.
 * Returns { allowed, remaining, retryAfterSeconds }.
 */
export function checkRateLimit(bucketKey, { max = 30, windowMs = 60_000, now = Date.now() } = {}) {
  if (!bucketKey || (process.env.NODE_ENV === "test" && process.env.KOVAQUOTE_TEST_RATELIMIT !== "1")) {
    return { allowed: true, remaining: max, retryAfterSeconds: 0 };
  }
  pruneExpired(now);
  let entry = buckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(bucketKey, entry);
  }
  entry.count += 1;
  if (entry.count > max) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  return { allowed: true, remaining: Math.max(0, max - entry.count), retryAfterSeconds: 0 };
}

export function clearRateLimits() {
  buckets.clear();
}
