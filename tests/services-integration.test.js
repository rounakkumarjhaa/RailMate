import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'railmate-test-'));

async function startService(script, port, extraEnv = {}) {
  const proc = spawn(process.execPath, [path.join(ROOT, script)], {
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      ALLOW_DEV_OTP: 'true',
      LOG_LEVEL: 'error',
      ...extraEnv,
    },
    stdio: 'ignore',
  });

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 6000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return { proc, url };
    } catch {}
    await new Promise((r) => setTimeout(r, 120));
  }
  proc.kill('SIGTERM');
  throw new Error(`Service ${script} failed to start on port ${port}`);
}

test('auth, booking, food, journey, voice-ai, and destination API integration', async (t) => {
  const authSvc = await startService('services/auth-service/server.js', 15001, {
    AUTH_DB_PATH: path.join(tmpDir, 'auth.sqlite'),
  });
  const bookingSvc = await startService('services/booking-service/server.js', 15003, {
    BOOKING_DB_PATH: path.join(tmpDir, 'booking.sqlite'),
  });
  const foodSvc = await startService('services/food-service/server.js', 15004, {
    FOOD_DB_PATH: path.join(tmpDir, 'food.sqlite'),
  });
  const destSvc = await startService('services/destination-service/server.js', 15005);
  const journeySvc = await startService('services/journey-service/server.js', 15006);
  const voiceSvc = await startService('services/voice-ai-service/server.js', 15007);

  t.after(() => {
    for (const s of [authSvc, bookingSvc, foodSvc, destSvc, journeySvc, voiceSvc]) {
      s.proc.kill('SIGTERM');
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await t.test('auth enforces credentials, blocks OTP bypass, and protects profile CRUD', async () => {
    // Missing password must return 400 (no silent bypass)
    const missingPwd = await fetch(`${authSvc.url}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrPhone: 'rajesh.sharma@railmate.in' }),
    });
    assert.equal(missingPwd.status, 400);

    // Register a new user
    const reg = await fetch(`${authSvc.url}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Traveler',
        email: 'test.traveler@railmate.in',
        phone: '9123456789',
        password: 'StrongPassword123',
      }),
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    assert.ok(reg.token);

    // Unauthenticated /me must return 401
    const unauth = await fetch(`${authSvc.url}/me`);
    assert.equal(unauth.status, 401);

    // Authenticated passenger add & delete
    const addPass = await fetch(`${authSvc.url}/passengers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` },
      body: JSON.stringify({ name: 'Co Traveler', age: 29, gender: 'Female', berthPreference: 'Lower' }),
    }).then((r) => r.json());
    assert.equal(addPass.success, true);

    const delPass = await fetch(`${authSvc.url}/passengers/${addPass.passenger.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${reg.token}` },
    }).then((r) => r.json());
    assert.equal(delPass.success, true);

    // Hardcoded 123456 OTP bypass must fail
    const sendOtp = await fetch(`${authSvc.url}/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888877777' }),
    }).then((r) => r.json());
    assert.equal(sendOtp.success, true);
    assert.ok(sendOtp.devOtp);

    const badOtp = await fetch(`${authSvc.url}/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888877777', otp: '123456' }),
    });
    assert.equal(badOtp.status, 400);

    const goodOtp = await fetch(`${authSvc.url}/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888877777', otp: sendOtp.devOtp }),
    }).then((r) => r.json());
    assert.equal(goodOtp.success, true);
  });

  await t.test('booking returns transparent WL factors, test-mode checkout, and cancellation', async () => {
    const prob = await fetch(`${bookingSvc.url}/predict-probability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wlNumber: 15, bookingClass: '3A', daysUntilJourney: 6, quota: 'GN' }),
    }).then((r) => r.json());
    assert.equal(prob.success, true);
    assert.equal(prob.isHeuristicEstimate, true);
    assert.ok(Array.isArray(prob.factors) && prob.factors.length >= 4);
    assert.ok(prob.formula);

    const bkg = await fetch(`${bookingSvc.url}/create-booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'usr_test',
        trainNumber: '12952',
        fromCode: 'NDLS',
        toCode: 'MMCT',
        passengers: [{ name: 'Asha', age: 27, gender: 'Female', berth: 'Lower' }],
        baseFare: 1750,
      }),
    }).then((r) => r.json());
    assert.equal(bkg.success, true);
    assert.equal(bkg.testMode, true);
    assert.ok(bkg.pnr.startsWith('99'));

    const verified = await fetch(`${bookingSvc.url}/upi/verify-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId: bkg.bookingId }),
    }).then((r) => r.json());
    assert.equal(verified.isSimulatedPayment, true);

    const cancelled = await fetch(`${bookingSvc.url}/cancel/${bkg.bookingId}`, {
      method: 'POST',
    }).then((r) => r.json());
    assert.equal(cancelled.paymentStatus, 'CANCELLED');
  });

  await t.test('food returns real 404 for unknown order and validates required fields', async () => {
    const missing = await fetch(`${foodSvc.url}/order/DOES_NOT_EXIST`);
    assert.equal(missing.status, 404);

    const badOrder = await fetch(`${foodSvc.url}/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [] }),
    });
    assert.equal(badOrder.status, 400);

    const created = await fetch(`${foodSvc.url}/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pnr: '9912345678',
        trainNumber: '12952',
        stationCode: 'KOTA',
        restaurantName: "Haldiram's",
        items: [{ name: 'Veg Thali', price: 280, qty: 1 }],
        totalAmount: 305,
        coachBerth: 'B4 - 21',
      }),
    }).then((r) => r.json());
    assert.equal(created.testMode, true);

    const found = await fetch(`${foodSvc.url}/order/${created.order.orderId}`);
    assert.equal(found.status, 200);
  });

  await t.test('journey serves emergency directory and marks SOS as simulated', async () => {
    const dir = await fetch(`${journeySvc.url}/emergency-contacts`).then((r) => r.json());
    assert.equal(dir.success, true);
    assert.ok(dir.contacts.some((c) => c.number === '139'));

    const sos = await fetch(`${journeySvc.url}/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locationDesc: 'Test' }),
    }).then((r) => r.json());
    assert.equal(sos.simulated, true);
    assert.equal(sos.dispatchedToAuthorities, false);
  });

  await t.test('voice-ai does not fabricate PNR confirmation and reports fallback engine', async () => {
    const res = await fetch(`${voiceSvc.url}/process-query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Check PNR 2849102941', languageCode: 'en-IN' }),
    }).then((r) => r.json());
    assert.equal(res.intent, 'CHECK_PNR_STATUS');
    assert.equal(res.isLiveLlm, false);
    assert.ok(!res.spokenResponse.toLowerCase().includes('coach b4'));

    const emergency = await fetch(`${voiceSvc.url}/process-query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'emergency help 139', languageCode: 'en-IN' }),
    }).then((r) => r.json());
    assert.equal(emergency.intent, 'EMERGENCY_ASSISTANCE');
  });

  await t.test('destination labels curated amenities honestly', async () => {
    const res = await fetch(`${destSvc.url}/google-places-search?stationCode=NDLS`).then((r) => r.json());
    assert.equal(res.source, 'curated');
    assert.equal(res.isLiveData, false);
  });
});
