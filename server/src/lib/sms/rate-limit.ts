export interface SmsRateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfterMs: number;
}

const buckets = new Map<string, number[]>();

/**
 * Sliding-window per-phone rate limiter for inbound SMS commands.
 */
export function checkSmsRateLimit(
  phoneE164: string,
  options: { max: number; windowMs: number; nowMs?: number },
): SmsRateLimitResult {
  const now = options.nowMs ?? Date.now();
  const windowStart = now - options.windowMs;
  const max = Math.max(1, options.max);

  const existing = (buckets.get(phoneE164) ?? []).filter((ts) => ts > windowStart);
  if (existing.length >= max) {
    buckets.set(phoneE164, existing);
    const oldest = existing[0] ?? now;
    return {
      allowed: false,
      remaining: 0,
      resetAfterMs: Math.max(1000, oldest + options.windowMs - now),
    };
  }

  existing.push(now);
  buckets.set(phoneE164, existing);

  // Prevent unbounded growth under synthetic traffic
  if (buckets.size > 10_000) {
    for (const [key, list] of buckets.entries()) {
      if (list.every((ts) => ts <= windowStart)) buckets.delete(key);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, max - existing.length),
    resetAfterMs: options.windowMs,
  };
}

export function resetSmsRateLimit(phoneE164?: string): void {
  if (phoneE164) {
    buckets.delete(phoneE164);
  } else {
    buckets.clear();
  }
}
