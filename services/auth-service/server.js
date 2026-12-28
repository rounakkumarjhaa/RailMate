import express from 'express';
import cors from 'cors';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile, SERVICE_PORTS, isProduction } from '../shared/config.js';
import { createLogger, requestLogger } from '../shared/logger.js';
import { attachRequestId, securityHeaders, buildCorsOptions } from '../shared/security.js';
import { createRateLimiter } from '../shared/rateLimit.js';
import { notFoundHandler, errorHandler } from '../shared/errors.js';
import { buildHealthPayload } from '../shared/response.js';
import { hashPassword, verifyPassword, signToken, requireAuth } from '../shared/auth.js';
import { cleanString, isValidEmail, isValidIndianPhone, normalizePhone } from '../shared/validate.js';

loadEnvFile();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logger = createLogger('auth-service');

const app = express();
const PORT = process.env.PORT || SERVICE_PORTS.auth;
const ALLOW_DEV_OTP = process.env.ALLOW_DEV_OTP === 'true' || !isProduction();

app.use(attachRequestId);
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '512kb' }));
app.use(requestLogger(logger));
app.use(createRateLimiter({ windowMs: 60_000, max: 60, keyPrefix: 'auth' }));

// Initialize SQLite database
const dbPath = process.env.AUTH_DB_PATH || path.join(__dirname, 'auth.sqlite');
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    rail_coins INTEGER DEFAULT 250,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS saved_passengers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL,
    berth_preference TEXT DEFAULT 'No Preference',
    food_preference TEXT DEFAULT 'Veg',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS otp_store (
    phone TEXT PRIMARY KEY,
    otp_hash TEXT NOT NULL,
    attempts INTEGER DEFAULT 0,
    expires_at INTEGER NOT NULL
  );
`);

// Migrate legacy otp_store schema if it lacks otp_hash
try { db.exec('ALTER TABLE otp_store ADD COLUMN otp_hash TEXT;'); } catch (_) {}
try { db.exec('ALTER TABLE otp_store ADD COLUMN attempts INTEGER DEFAULT 0;'); } catch (_) {}

// Performance & lookup indexes
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
  CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
  CREATE INDEX IF NOT EXISTS idx_saved_passengers_user ON saved_passengers(user_id);
`);

// Seed default demo user only if empty
const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
if (userCount.count === 0) {
  const demoUserId = 'usr_demo_101';
  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, rail_coins)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    demoUserId,
    'Rajesh Kumar Sharma',
    'rajesh.sharma@railmate.in',
    '+91 98765 43210',
    hashPassword('password123'),
    450
  );

  const insertPassenger = db.prepare(`
    INSERT INTO saved_passengers (id, user_id, name, age, gender, berth_preference, food_preference)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertPassenger.run('pass_1', demoUserId, 'Rajesh Kumar Sharma', 34, 'Male', 'Lower', 'Veg');
  insertPassenger.run('pass_2', demoUserId, 'Pooja Sharma', 31, 'Female', 'Lower', 'Veg');
  insertPassenger.run('pass_3', demoUserId, 'Aarav Sharma', 6, 'Male', 'No Preference', 'Veg');
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

function formatUser(row, passengers = undefined) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    railCoins: row.rail_coins ?? 250,
    ...(passengers !== undefined ? { passengers } : {}),
  };
}

function findUserByPhone(rawPhone) {
  const digits = normalizePhone(rawPhone);
  const direct = db.prepare('SELECT * FROM users WHERE phone = ? OR phone = ?').get(rawPhone, digits);
  if (direct) return direct;
  const formatted = digits.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : rawPhone;
  return db.prepare('SELECT * FROM users WHERE phone = ? OR phone = ?').get(formatted, `+91${digits}`);
}

// Health check
app.get('/health', (_req, res) => {
  res.json(
    buildHealthPayload('auth-service', PORT, {
      passwordKdf: 'scrypt',
      tokenAlgorithm: 'HS256',
      devOtpAllowed: ALLOW_DEV_OTP,
    })
  );
});

// Register
app.post('/register', (req, res) => {
  const name = cleanString(req.body?.name, 80);
  const email = cleanString(req.body?.email, 160).toLowerCase();
  const phone = normalizePhone(req.body?.phone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || name.length < 2) {
    return res.status(400).json({ success: false, error: 'Name must be at least 2 characters.', code: 'INVALID_NAME' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ success: false, error: 'A valid email address is required.', code: 'INVALID_EMAIL' });
  }
  if (!isValidIndianPhone(phone)) {
    return res.status(400).json({ success: false, error: 'A valid 10-digit Indian mobile number is required.', code: 'INVALID_PHONE' });
  }
  if (password.length < 8) {
    return res.status(400).json({ success: false, error: 'Password must be at least 8 characters long.', code: 'WEAK_PASSWORD' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ? OR phone = ?').get(email, phone);
  if (existing) {
    return res.status(409).json({ success: false, error: 'An account with this email or mobile number already exists.', code: 'USER_EXISTS' });
  }

  const userId = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const pwdHash = hashPassword(password);

  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, rail_coins)
    VALUES (?, ?, ?, ?, ?, 250)
  `).run(userId, name, email, phone, pwdHash);

  const token = signToken({ sub: userId, email, name });
  const user = { id: userId, name, email, phone, railCoins: 250, passengers: [] };

  res.status(201).json({
    success: true,
    message: 'Account created successfully! +250 RailCoins welcome reward credited.',
    token,
    user,
  });
});

// Login (password required; auto-upgrades legacy SHA-256 hashes to scrypt)
app.post('/login', (req, res) => {
  const emailOrPhone = cleanString(req.body?.emailOrPhone, 160);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!emailOrPhone || !password) {
    return res.status(400).json({
      success: false,
      error: 'Both email/phone and password are required.',
      code: 'CREDENTIALS_REQUIRED',
    });
  }

  let user = db
    .prepare('SELECT * FROM users WHERE lower(email) = ? OR phone = ?')
    .get(emailOrPhone.toLowerCase(), emailOrPhone);
  if (!user) {
    user = findUserByPhone(emailOrPhone);
  }

  if (!user || !user.password_hash) {
    return res.status(401).json({
      success: false,
      error: 'Invalid credentials.',
      code: 'INVALID_CREDENTIALS',
    });
  }

  const { valid, needsRehash } = verifyPassword(password, user.password_hash);
  if (!valid) {
    return res.status(401).json({
      success: false,
      error: 'Invalid credentials.',
      code: 'INVALID_CREDENTIALS',
    });
  }

  if (needsRehash) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), user.id);
    logger.info('password_hash_upgraded', { userId: user.id });
  }

  const passengers = db.prepare('SELECT * FROM saved_passengers WHERE user_id = ?').all(user.id);
  const token = signToken({ sub: user.id, email: user.email, name: user.name });

  res.json({
    success: true,
    token,
    user: formatUser(user, passengers),
  });
});

// Send OTP (stored hashed, never returns devOtp in production)
app.post('/send-otp', (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  if (!isValidIndianPhone(phone)) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a valid 10-digit Indian mobile number.',
      code: 'INVALID_PHONE',
    });
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 5 * 60 * 1000;

  db.prepare(`
    INSERT INTO otp_store (phone, otp_hash, attempts, expires_at)
    VALUES (?, ?, 0, ?)
    ON CONFLICT(phone) DO UPDATE SET otp_hash = excluded.otp_hash, attempts = 0, expires_at = excluded.expires_at
  `).run(phone, hashOtp(otp), expiresAt);

  logger.info('otp_generated', { phoneLast4: phone.slice(-4), mode: ALLOW_DEV_OTP ? 'dev' : 'sms_not_configured' });

  res.json({
    success: true,
    message: ALLOW_DEV_OTP
      ? `Test OTP generated for +91 ${phone} (SMS gateway not configured in dev mode).`
      : `OTP request accepted for +91 ${phone}.`,
    ...(ALLOW_DEV_OTP ? { devOtp: otp } : {}),
    isSimulatedSms: true,
    expiresInSeconds: 300,
  });
});

// Verify OTP (NO universal bypass; rate-limited attempts; single-use)
app.post('/verify-otp', (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  const otp = cleanString(String(req.body?.otp || ''), 6);

  if (!isValidIndianPhone(phone) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      success: false,
      error: 'Valid 10-digit mobile number and 6-digit OTP are required.',
      code: 'INVALID_OTP_INPUT',
    });
  }

  const row = db.prepare('SELECT phone, otp_hash, attempts, expires_at FROM otp_store WHERE phone = ?').get(phone);
  if (!row || !row.otp_hash) {
    return res.status(400).json({ success: false, error: 'No active OTP found. Please request a new OTP.', code: 'OTP_NOT_FOUND' });
  }

  if (Date.now() > row.expires_at) {
    db.prepare('DELETE FROM otp_store WHERE phone = ?').run(phone);
    return res.status(400).json({ success: false, error: 'OTP has expired. Please request a new one.', code: 'OTP_EXPIRED' });
  }

  if (row.attempts >= 5) {
    db.prepare('DELETE FROM otp_store WHERE phone = ?').run(phone);
    return res.status(429).json({ success: false, error: 'Too many invalid OTP attempts. Please request a new OTP.', code: 'OTP_LOCKED' });
  }

  const suppliedBuf = Buffer.from(hashOtp(otp), 'hex');
  const storedBuf = Buffer.from(row.otp_hash, 'hex');
  const matched = suppliedBuf.length === storedBuf.length && crypto.timingSafeEqual(suppliedBuf, storedBuf);

  if (!matched) {
    db.prepare('UPDATE otp_store SET attempts = attempts + 1 WHERE phone = ?').run(phone);
    return res.status(400).json({ success: false, error: 'Invalid OTP. Please try again.', code: 'OTP_INVALID' });
  }

  // Single-use OTP: remove immediately upon success
  db.prepare('DELETE FROM otp_store WHERE phone = ?').run(phone);

  let user = findUserByPhone(phone);
  if (!user) {
    const newId = `usr_${crypto.randomUUID().slice(0, 8)}`;
    const email = `traveler_${newId}@railmate.in`;
    const name = `Passenger ${phone.slice(-4)}`;
    db.prepare(`
      INSERT INTO users (id, name, email, phone, rail_coins)
      VALUES (?, ?, ?, ?, 250)
    `).run(newId, name, email, phone);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(newId);
  }

  const passengers = db.prepare('SELECT * FROM saved_passengers WHERE user_id = ?').all(user.id);
  const token = signToken({ sub: user.id, email: user.email, name: user.name });

  res.json({
    success: true,
    message: 'Mobile number verified successfully.',
    token,
    user: formatUser(user, passengers),
  });
});

// Current authenticated user
app.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, name, email, phone, rail_coins FROM users WHERE id = ?').get(req.user.sub);
  if (!user) {
    return res.status(404).json({ success: false, error: 'User not found.', code: 'USER_NOT_FOUND' });
  }
  const passengers = db.prepare('SELECT * FROM saved_passengers WHERE user_id = ?').all(user.id);
  res.json({ success: true, user: formatUser(user, passengers) });
});

// Profile (authenticated owner only)
app.get('/profile/:id', requireAuth, (req, res) => {
  if (req.user.sub !== req.params.id) {
    return res.status(403).json({ success: false, error: 'Forbidden: cannot access another user profile.', code: 'FORBIDDEN' });
  }
  const user = db.prepare('SELECT id, name, email, phone, rail_coins FROM users WHERE id = ?').get(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, error: 'User not found.', code: 'USER_NOT_FOUND' });
  }
  const passengers = db.prepare('SELECT * FROM saved_passengers WHERE user_id = ?').all(user.id);
  res.json({ success: true, user: formatUser(user, passengers) });
});

// Update profile display name (authenticated owner only)
app.put('/profile/:id', requireAuth, (req, res) => {
  if (req.user.sub !== req.params.id) {
    return res.status(403).json({ success: false, error: 'Forbidden: cannot modify another user profile.', code: 'FORBIDDEN' });
  }
  const name = cleanString(req.body?.name, 80);
  if (!name || name.length < 2) {
    return res.status(400).json({ success: false, error: 'Name must be at least 2 characters.', code: 'INVALID_NAME' });
  }
  const info = db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.params.id);
  if (info.changes === 0) {
    return res.status(404).json({ success: false, error: 'User not found.', code: 'USER_NOT_FOUND' });
  }
  const user = db.prepare('SELECT id, name, email, phone, rail_coins FROM users WHERE id = ?').get(req.params.id);
  const passengers = db.prepare('SELECT * FROM saved_passengers WHERE user_id = ?').all(user.id);
  res.json({ success: true, user: formatUser(user, passengers) });
});

// Save passenger (authenticated)
app.post('/passengers', requireAuth, (req, res) => {
  const userId = req.user.sub;
  const name = cleanString(req.body?.name, 80);
  const age = Number.parseInt(req.body?.age, 10);
  const gender = cleanString(req.body?.gender, 20);
  const berthPreference = cleanString(req.body?.berthPreference || 'No Preference', 30);
  const foodPreference = cleanString(req.body?.foodPreference || 'Veg', 20);

  if (!name || Number.isNaN(age) || age < 1 || age > 120 || !gender) {
    return res.status(400).json({
      success: false,
      error: 'Valid passenger name, age (1-120), and gender are required.',
      code: 'INVALID_PASSENGER',
    });
  }

  const id = `pass_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO saved_passengers (id, user_id, name, age, gender, berth_preference, food_preference)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, name, age, gender, berthPreference, foodPreference);

  res.status(201).json({
    success: true,
    passenger: {
      id,
      user_id: userId,
      name,
      age,
      gender,
      berth_preference: berthPreference,
      food_preference: foodPreference,
    },
  });
});

// Delete saved passenger (authenticated owner only)
app.delete('/passengers/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT id, user_id FROM saved_passengers WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Saved passenger not found.', code: 'PASSENGER_NOT_FOUND' });
  }
  if (existing.user_id !== req.user.sub) {
    return res.status(403).json({ success: false, error: 'Forbidden: cannot delete another user passenger.', code: 'FORBIDDEN' });
  }
  db.prepare('DELETE FROM saved_passengers WHERE id = ?').run(req.params.id);
  res.json({ success: true, deletedId: req.params.id });
});

app.use(notFoundHandler);
app.use(errorHandler(logger));

app.listen(PORT, () => {
  logger.info('service_started', { port: PORT, devOtpAllowed: ALLOW_DEV_OTP });
});
