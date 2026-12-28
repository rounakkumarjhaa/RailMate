import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { hashPassword, verifyPassword, signToken, verifyToken } from '../services/shared/auth.js';

test('hashPassword uses salted scrypt and generates unique hashes', () => {
  const h1 = hashPassword('RailMate@2026');
  const h2 = hashPassword('RailMate@2026');
  assert.ok(h1.startsWith('scrypt$'));
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('RailMate@2026', h1).valid, true);
  assert.equal(verifyPassword('RailMate@2026', h1).needsRehash, false);
  assert.equal(verifyPassword('WrongPassword', h1).valid, false);
});

test('verifyPassword supports legacy SHA-256 and flags needsRehash', () => {
  const legacyHash = crypto.createHash('sha256').update('password123').digest('hex');
  const ok = verifyPassword('password123', legacyHash);
  assert.equal(ok.valid, true);
  assert.equal(ok.needsRehash, true);

  const bad = verifyPassword('nope', legacyHash);
  assert.equal(bad.valid, false);
  assert.equal(bad.needsRehash, false);
});

test('signToken and verifyToken validate signature and expiry', () => {
  const token = signToken({ sub: 'usr_abc', name: 'Test User' }, { expiresInSeconds: 60 });
  const payload = verifyToken(token);
  assert.equal(payload.sub, 'usr_abc');
  assert.equal(payload.name, 'Test User');

  // Tamper payload
  const parts = token.split('.');
  const tampered = `${parts[0]}.${Buffer.from('{"sub":"admin","exp":9999999999}').toString('base64url')}.${parts[2]}`;
  assert.equal(verifyToken(tampered), null);

  // Expired token
  const expired = signToken({ sub: 'usr_old' }, { expiresInSeconds: -10 });
  assert.equal(verifyToken(expired), null);
});
