/**
 * Zero-dependency in-memory sliding-window rate limiter middleware.
 * Suitable for single-instance deployments and API gateway protection.
 */
export function createRateLimiter({
  windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
  max = Number(process.env.RATE_LIMIT_MAX || 120),
  keyPrefix = 'global',
} = {}) {
  const buckets = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (now >= entry.resetAt) buckets.delete(key);
    }
  }, Math.max(windowMs, 30_000));
  if (cleanupTimer.unref) cleanupTimer.unref();

  return (req, res, next) => {
    if (req.path === '/health') return next();

    const ip =
      (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: `Too many requests. Please retry in ${retryAfterSec}s.`,
        code: 'RATE_LIMITED',
      });
    }

    next();
  };
}
