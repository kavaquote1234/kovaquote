// Memory-bounded in-process sliding-window rate limiter.
// Protects auth, signup, password reset, public token lookups/mutations, and admin endpoints
// against brute-force, credential stuffing, password spraying, and burst floods.

export const MAX_RATE_LIMIT_BUCKETS = 10_000;
const SWEEP_EVERY = 500;
const buckets = new Map();
let checkCounter = 0;

function pruneExpired(now, force = false) {
  if (!force && buckets.size < MAX_RATE_LIMIT_BUCKETS) return;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
  // If still above cap under extreme flood, evict oldest entries.
  while (buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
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
  checkCounter += 1;
  pruneExpired(now, checkCounter % SWEEP_EVERY === 0);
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
  checkCounter = 0;
}

export function getRateLimitStats() {
  return { size: buckets.size, max: MAX_RATE_LIMIT_BUCKETS };
}
