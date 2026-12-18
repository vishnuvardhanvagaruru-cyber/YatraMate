/**
 * Per-process sliding-window rate limiter and query sanitization helpers.
 *
 * Note: Because this state lives in memory inside a single Node.js process,
 * it enforces per-client burst throttling only within one warm server isolate.
 * Across multi-process or serverless deployments, a shared external store
 * (e.g., Redis/KV or Postgres RPC) is required for global coordination.
 */

interface RateBucket {
  timestamps: number[];
}

const MAX_TRACKED_KEYS = 1000;
const buckets = new Map<string, RateBucket>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function getClientRateLimitKey(
  request: Request,
  scope: string
): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const rawIp =
    (forwarded ? forwarded.split(",")[0]?.trim() : "") ||
    realIp?.trim() ||
    "anonymous";
  const safeIp = rawIp.slice(0, 64);
  return `${scope}:${safeIp}`;
}

export function checkPerProcessRateLimit(
  key: string,
  options: { maxRequests: number; windowMs: number }
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - options.windowMs;

  if (!buckets.has(key) && buckets.size >= MAX_TRACKED_KEYS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey) {
      buckets.delete(oldestKey);
    }
  }

  const bucket = buckets.get(key) ?? { timestamps: [] };
  const recent = bucket.timestamps.filter((ts) => ts > windowStart);

  if (recent.length >= options.maxRequests) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + options.windowMs - now) / 1000)
    );
    bucket.timestamps = recent;
    buckets.set(key, bucket);
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  bucket.timestamps = recent;
  buckets.set(key, bucket);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function sanitizeSearchInput(
  raw: string,
  maxLength: number
): string | null {
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return null;
  }
  const collapsed = raw.trim().replace(/\s+/g, " ");
  if (collapsed.length < 2 || collapsed.length > maxLength) {
    return null;
  }
  return collapsed;
}
