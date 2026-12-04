type Bucket = {
  count: number;
  resetAt: number;
};

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetAt: number;
};

// In-process fixed-window limiter. Suitable for a single app instance (T-02 notes
// the single-instance limitation). It is intentionally simple and has no
// external dependency; replace with a shared store if multi-instance is added.
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxBuckets = 10_000,
  ) {}

  check(key: string, now = Date.now()): RateLimitResult {
    this.prune(now);
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      const bucket = { count: 1, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
      return { ok: true, remaining: Math.max(0, this.limit - 1), resetAt: bucket.resetAt };
    }
    if (existing.count >= this.limit) {
      return { ok: false, remaining: 0, resetAt: existing.resetAt };
    }
    existing.count += 1;
    return { ok: true, remaining: Math.max(0, this.limit - existing.count), resetAt: existing.resetAt };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  clear(): void {
    this.buckets.clear();
  }

  private prune(now: number): void {
    if (this.buckets.size < this.maxBuckets) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;

export const teamLoginIpLimiter = new InMemoryRateLimiter(10, FIFTEEN_MINUTES);
export const teamLoginDigestLimiter = new InMemoryRateLimiter(5, FIFTEEN_MINUTES);
export const staffLoginIpLimiter = new InMemoryRateLimiter(10, FIFTEEN_MINUTES);
export const staffLoginEmailLimiter = new InMemoryRateLimiter(5, FIFTEEN_MINUTES);

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
