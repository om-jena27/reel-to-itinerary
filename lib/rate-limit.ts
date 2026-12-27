// Lightweight sliding-window rate limiter for public Vercel deployments.
// Tracks requests per client IP within the current serverless instance.
// For strict global limits across all regions/instances, swap this for
// Upstash Redis (@upstash/ratelimit).

type Bucket = {
  timestamps: number[];
};

const buckets = new Map<string, Bucket>();

// Periodic cleanup to keep memory bounded
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup(now: number, maxWindowMs: number) {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  const cutoff = now - maxWindowMs;
  buckets.forEach((bucket, key) => {
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
    if (bucket.timestamps.length === 0) buckets.delete(key);
  });
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(args: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  cleanup(now, Math.max(args.windowMs, 60 * 60 * 1000));

  const cutoff = now - args.windowMs;
  const existing = buckets.get(args.key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((t) => t > cutoff);

  if (existing.timestamps.length >= args.limit) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + args.windowMs - now) / 1000),
    );
    buckets.set(args.key, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.timestamps.push(now);
  buckets.set(args.key, existing);

  return {
    allowed: true,
    remaining: Math.max(0, args.limit - existing.timestamps.length),
    retryAfterSeconds: 0,
  };
}
