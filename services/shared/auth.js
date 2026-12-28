import crypto from 'node:crypto';

const DEFAULT_DEV_SECRET = 'railmate-dev-only-secret-change-in-production';

function getAuthSecret() {
  const configured = process.env.RAILMATE_AUTH_SECRET;
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('RAILMATE_AUTH_SECRET (16+ chars) is required in production');
  }
  return DEFAULT_DEV_SECRET;
}

/**
 * Hash a password using salted scrypt (OWASP-recommended KDF built into Node).
 * Format: scrypt$<saltHex>$<hashHex>
 */
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password must be a non-empty string');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verify password against either scrypt$<salt>$<hash> or legacy unsalted SHA-256 hex.
 * Returns { valid: boolean, needsRehash: boolean }.
 */
export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') {
    return { valid: false, needsRehash: false };
  }

  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, salt, hashHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return { valid: false, needsRehash: false };
    return { valid: crypto.timingSafeEqual(derived, expected), needsRehash: false };
  }

  // Legacy SHA-256 compatibility (automatically migrated to scrypt on login)
  const legacyHex = crypto.createHash('sha256').update(password).digest('hex');
  const a = Buffer.from(legacyHex, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return { valid: false, needsRehash: false };
  const valid = crypto.timingSafeEqual(a, b);
  return { valid, needsRehash: valid };
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

/**
 * Sign a compact HMAC-SHA256 JWT-like token (header.payload.signature).
 */
export function signToken(payload, { expiresInSeconds = 60 * 60 * 24 * 7 } = {}) {
  const secret = getAuthSecret();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: nowSec,
      exp: nowSec + expiresInSeconds,
    })
  );
  const data = `${header}.${fullPayload}`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

/**
 * Verify a token's HMAC signature and expiration.
 * Returns decoded payload or null if invalid/expired.
 */
export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const data = `${header}.${payload}`;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    if (decoded.exp && Math.floor(Date.now() / 1000) > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in.',
      code: 'UNAUTHORIZED',
    });
  }
  req.user = payload;
  next();
}

export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  req.user = token ? verifyToken(token) : null;
  next();
}
