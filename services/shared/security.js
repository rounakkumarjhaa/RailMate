import crypto from 'node:crypto';
import { getAllowedOrigins } from './config.js';

export function attachRequestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && incoming.trim().length > 0 && incoming.length <= 64
      ? incoming.trim()
      : crypto.randomUUID().slice(0, 12);
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(self), microphone=(self)');
  res.removeHeader('X-Powered-By');
  next();
}

export function buildCorsOptions() {
  const allowed = getAllowedOrigins();
  if (allowed.includes('*')) {
    return { origin: true, credentials: true };
  }

  return {
    origin(origin, callback) {
      // Allow non-browser clients (curl, server-to-server, tests)
      if (!origin) return callback(null, true);
      if (allowed.includes(origin)) return callback(null, true);
      // In local development, allow localhost variants
      if (
        process.env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  };
}
