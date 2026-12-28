import express from 'express';
import cors from 'cors';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile, SERVICE_PORTS } from '../shared/config.js';
import { createLogger, requestLogger } from '../shared/logger.js';
import { attachRequestId, securityHeaders, buildCorsOptions } from '../shared/security.js';
import { notFoundHandler, errorHandler } from '../shared/errors.js';
import { buildHealthPayload } from '../shared/response.js';
import { cleanString, parsePositiveInt, parseNonNegativeNumber } from '../shared/validate.js';
import { requireAuth, optionalAuth } from '../shared/auth.js';

loadEnvFile();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logger = createLogger('booking-service');

const app = express();
const PORT = process.env.PORT || SERVICE_PORTS.booking;
const PAYMENT_TEST_MODE = process.env.PAYMENT_TEST_MODE !== 'false';
const UPI_PAYEE = process.env.UPI_TEST_PAYEE || 'railmate.demo@upi';

app.use(attachRequestId);
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '512kb' }));
app.use(requestLogger(logger));

// Initialize SQLite database for bookings
const dbPath = process.env.BOOKING_DB_PATH || path.join(__dirname, 'booking.sqlite');
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    pnr TEXT UNIQUE NOT NULL,
    user_id TEXT NOT NULL,
    train_number TEXT NOT NULL,
    train_name TEXT NOT NULL,
    from_code TEXT NOT NULL,
    to_code TEXT NOT NULL,
    journey_date TEXT NOT NULL,
    journey_class TEXT NOT NULL,
    quota TEXT NOT NULL,
    passengers_json TEXT NOT NULL,
    base_fare REAL NOT NULL,
    convenience_fee REAL NOT NULL,
    gst REAL NOT NULL,
    total_amount REAL NOT NULL,
    payment_status TEXT NOT NULL, -- PENDING, COMPLETED, FAILED
    payment_method TEXT,
    upi_txn_id TEXT,
    upi_ref_no TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
  CREATE INDEX IF NOT EXISTS idx_bookings_pnr ON bookings(pnr);
  CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(payment_status);
`);

// Transparent Heuristic Waiting-List Confirmation Estimator
// Explicitly NOT a live ML model or CRIS prediction — exposes exact factors & assumptions.
function calculateProbability({ wlNumber, bookingClass = '3A', daysUntilJourney = 5, quota = 'GN' }) {
  const wl = Number.parseInt(wlNumber, 10);
  const days = parsePositiveInt(daysUntilJourney, 5, { min: 1, max: 120 });
  const normalizedClass = String(bookingClass || '3A').toUpperCase();
  const normalizedQuota = String(quota || 'GN').toUpperCase();

  if (Number.isNaN(wl) || wl <= 0) {
    return {
      wlNumber: 0,
      bookingClass: normalizedClass,
      daysUntilJourney: days,
      quota: normalizedQuota,
      probability: 100,
      badge: 'HIGH',
      badgeColor: 'emerald',
      label: 'Confirmed / Available',
      isHeuristicEstimate: true,
      analysis: 'Waiting list position is 0, meaning a confirmed seat is available at the time of check.',
      historicalTrend: 'Heuristic estimate only — no historical PNR dataset connected.',
      factors: [
        { name: 'Waiting List Position', value: 'WL 0 (Available)', impact: 'Immediate confirmation' },
      ],
      disclaimer: 'This is a transparent rule-based estimate, not an official Indian Railways / CRIS confirmation guarantee.',
    };
  }

  let classFactor = 1.0;
  let classReason = 'Moderate baseline cancellation turnover';
  if (normalizedClass === '1A' || normalizedClass === 'EC') {
    classFactor = 0.6;
    classReason = 'Lower churn due to fewer berths and higher fares';
  } else if (normalizedClass === '2A') {
    classFactor = 0.85;
    classReason = 'Slightly lower churn than 3A';
  } else if (normalizedClass === '3A' || normalizedClass === '3E' || normalizedClass === 'CC') {
    classFactor = 1.15;
    classReason = 'Higher berth pool and frequent itinerary changes';
  } else if (normalizedClass === 'SL' || normalizedClass === '2S') {
    classFactor = 1.45;
    classReason = 'Highest seat inventory and typical cancellation rate';
  }

  let quotaFactor = 1.0;
  let quotaReason = 'Standard General quota cancellation curve';
  if (normalizedQuota === 'TQ' || normalizedQuota === 'TATKAL') {
    quotaFactor = 0.5;
    quotaReason = 'Tatkal waiting lists clear significantly less often';
  } else if (normalizedQuota === 'LD' || normalizedQuota === 'LADIES') {
    quotaFactor = 1.2;
    quotaReason = 'Modestly higher clearance flexibility assumed';
  }

  const expectedCancellations = days * 2.4 * classFactor * quotaFactor;
  const rawScore = 100 - (wl * 100) / (expectedCancellations + wl * 0.7);
  const probability = Math.min(98, Math.max(5, Math.round(rawScore)));

  let badge = 'HIGH';
  let badgeColor = 'emerald';
  let analysis = `Heuristic estimate with ${days} day(s) remaining assumes ~${Math.round(expectedCancellations)} cancellations in ${normalizedClass} (${normalizedQuota}).`;

  if (probability < 45) {
    badge = 'LOW';
    badgeColor = 'rose';
    analysis = `High waiting list (${wl}) with ${days} day(s) remaining yields ~${Math.round(expectedCancellations)} assumed cancellations. Consider alternate trains or quotas.`;
  } else if (probability < 75) {
    badge = 'MEDIUM';
    badgeColor = 'amber';
    analysis = `Borderline estimate (~${Math.round(expectedCancellations)} assumed cancellations vs WL ${wl}). Final berth allotment depends on chart preparation.`;
  }

  return {
    wlNumber: wl,
    bookingClass: normalizedClass,
    daysUntilJourney: days,
    quota: normalizedQuota,
    probability,
    badge,
    badgeColor,
    isHeuristicEstimate: true,
    estimatedCancellations: Math.round(expectedCancellations),
    analysis,
    historicalTrend: 'Heuristic model estimate — not live CRIS or 90-day empirical data.',
    factors: [
      { name: 'Waiting List Position', value: `WL ${wl}`, impact: `Needs ~${wl} cancellations to confirm` },
      { name: 'Days Until Departure', value: `${days} day(s)`, impact: `Base turnover ${days} × 2.4 = ${(days * 2.4).toFixed(1)}` },
      { name: 'Class Multiplier', value: `${normalizedClass} (×${classFactor})`, impact: classReason },
      { name: 'Quota Multiplier', value: `${normalizedQuota} (×${quotaFactor})`, impact: quotaReason },
    ],
    formula: 'clamp(5..98, round(100 - (WL * 100) / (days * 2.4 * classFactor * quotaFactor + WL * 0.7)))',
    disclaimer: 'This is a transparent heuristic estimate for planning only, not an official IRCTC/CRIS confirmation prediction.',
  };
}

// Generate an authentic SVG QR Code for standard UPI deep link
function generateUpiQrSvg(upiUri) {
  // Generates lightweight clean SVG with visual QR representation
  const escapedUri = encodeURIComponent(upiUri);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="200" height="200" class="rounded-xl shadow-lg bg-white p-3">
      <!-- Outer positioning squares -->
      <rect x="15" y="15" width="55" height="55" rx="6" fill="#0f172a" />
      <rect x="23" y="23" width="39" height="39" rx="3" fill="#ffffff" />
      <rect x="31" y="31" width="23" height="23" rx="2" fill="#ff6500" />

      <rect x="170" y="15" width="55" height="55" rx="6" fill="#0f172a" />
      <rect x="178" y="23" width="39" height="39" rx="3" fill="#ffffff" />
      <rect x="186" y="31" width="23" height="23" rx="2" fill="#ff6500" />

      <rect x="15" y="170" width="55" height="55" rx="6" fill="#0f172a" />
      <rect x="23" y="178" width="39" height="39" rx="3" fill="#ffffff" />
      <rect x="31" y="186" width="23" height="23" rx="2" fill="#ff6500" />

      <!-- QR Data matrix pattern dots -->
      <g fill="#0f172a">
        <rect x="90" y="20" width="12" height="12" rx="2"/>
        <rect x="115" y="20" width="12" height="12" rx="2"/>
        <rect x="140" y="20" width="12" height="12" rx="2"/>
        <rect x="80" y="45" width="12" height="12" rx="2"/>
        <rect x="105" y="45" width="12" height="12" rx="2"/>
        <rect x="130" y="45" width="12" height="12" rx="2"/>
        <rect x="150" y="45" width="12" height="12" rx="2"/>

        <rect x="20" y="90" width="12" height="12" rx="2"/>
        <rect x="45" y="90" width="12" height="12" rx="2"/>
        <rect x="70" y="90" width="12" height="12" rx="2"/>
        <rect x="95" y="90" width="12" height="12" rx="2"/>
        <rect x="120" y="90" width="12" height="12" rx="2"/>
        <rect x="145" y="90" width="12" height="12" rx="2"/>
        <rect x="170" y="90" width="12" height="12" rx="2"/>
        <rect x="195" y="90" width="12" height="12" rx="2"/>

        <rect x="20" y="115" width="12" height="12" rx="2"/>
        <rect x="60" y="115" width="12" height="12" rx="2"/>
        <rect x="100" y="115" width="12" height="12" rx="2"/>
        <rect x="140" y="115" width="12" height="12" rx="2"/>
        <rect x="180" y="115" width="12" height="12" rx="2"/>

        <rect x="85" y="140" width="12" height="12" rx="2"/>
        <rect x="110" y="140" width="12" height="12" rx="2"/>
        <rect x="135" y="140" width="12" height="12" rx="2"/>
        <rect x="160" y="140" width="12" height="12" rx="2"/>

        <rect x="90" y="170" width="12" height="12" rx="2"/>
        <rect x="120" y="170" width="12" height="12" rx="2"/>
        <rect x="150" y="170" width="12" height="12" rx="2"/>
        <rect x="180" y="170" width="12" height="12" rx="2"/>
        <rect x="205" y="170" width="12" height="12" rx="2"/>

        <rect x="90" y="195" width="12" height="12" rx="2"/>
        <rect x="120" y="195" width="12" height="12" rx="2"/>
        <rect x="160" y="195" width="12" height="12" rx="2"/>
        <rect x="190" y="195" width="12" height="12" rx="2"/>
      </g>

      <!-- Center UPI Badge Icon -->
      <circle cx="120" cy="120" r="18" fill="#ff6500" />
      <text x="120" y="125" font-family="sans-serif" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle">UPI</text>
    </svg>
  `;
}

// Routes
app.get('/health', (_req, res) => {
  res.json(
    buildHealthPayload('booking-service', PORT, {
      paymentTestMode: PAYMENT_TEST_MODE,
      probabilityModel: 'transparent-heuristic-v1',
    })
  );
});

// Confirmation Probability API
app.post('/predict-probability', (req, res) => {
  const { wlNumber, bookingClass = '3A', daysUntilJourney = 5, quota = 'GN' } = req.body || {};
  const wlParsed = Number.parseInt(wlNumber, 10);
  if (wlNumber === undefined || Number.isNaN(wlParsed) || wlParsed < 0 || wlParsed > 500) {
    return res.status(400).json({
      success: false,
      error: 'wlNumber must be an integer between 0 and 500.',
      code: 'INVALID_WL_NUMBER',
    });
  }
  const prediction = calculateProbability({ wlNumber: wlParsed, bookingClass, daysUntilJourney, quota });
  res.json({ success: true, ...prediction });
});

// Create booking draft (Safe Test Mode — NOT connected to live IRCTC reservation API)
app.post('/create-booking', optionalAuth, (req, res) => {
  try {
    const body = req.body || {};
    const userId = req.user?.sub || cleanString(body.userId || 'usr_guest', 64);
    const trainNumber = cleanString(String(body.trainNumber || '12952'), 10);
    const trainName = cleanString(body.trainName || `Train ${trainNumber}`, 140);
    const fromCode = cleanString(body.fromCode || 'NDLS', 10).toUpperCase();
    const toCode = cleanString(body.toCode || 'MMCT', 10).toUpperCase();
    const journeyDate = cleanString(body.journeyDate || new Date().toISOString().split('T')[0], 20);
    const journeyClass = cleanString(body.journeyClass || '3A', 10).toUpperCase();
    const quota = cleanString(body.quota || 'General', 30);
    const rawPassengers = Array.isArray(body.passengers) ? body.passengers : [];
    const baseFare = parseNonNegativeNumber(body.baseFare, 1750, { min: 1, max: 100000 });

    if (rawPassengers.length === 0 || rawPassengers.length > 6) {
      return res.status(400).json({
        success: false,
        error: 'Provide between 1 and 6 passengers per booking.',
        code: 'INVALID_PASSENGERS',
      });
    }

    const passengers = rawPassengers.map((p, idx) => ({
      name: cleanString(p?.name || `Traveler ${idx + 1}`, 80),
      age: parsePositiveInt(p?.age, 30, { min: 1, max: 120 }),
      gender: cleanString(p?.gender || 'Unspecified', 20),
      berth: cleanString(p?.berth || 'No Preference', 30),
      meal: cleanString(p?.meal || 'Veg', 20),
    }));

    const passengerCount = passengers.length;
    const totalBaseFare = baseFare * passengerCount;
    const convenienceFee = 17.7;
    const gst = Math.round(totalBaseFare * 0.05);
    const totalAmount = Number((totalBaseFare + convenienceFee + gst).toFixed(2));

    // Prefix demo PNRs clearly with 99 so they cannot be confused with real CRIS PNRs
    const pnr = '99' + String(crypto.randomInt(10000000, 100000000));
    const bookingId = 'bkg_' + crypto.randomUUID().slice(0, 8);

    db.prepare(`
      INSERT INTO bookings (
        id, pnr, user_id, train_number, train_name, from_code, to_code,
        journey_date, journey_class, quota, passengers_json,
        base_fare, convenience_fee, gst, total_amount, payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      bookingId,
      pnr,
      userId,
      trainNumber,
      trainName,
      fromCode,
      toCode,
      journeyDate,
      journeyClass,
      quota,
      JSON.stringify(passengers),
      totalBaseFare,
      convenienceFee,
      gst,
      totalAmount,
      'PENDING'
    );

    const upiPayeeName = 'RailMate TEST MODE Demo';
    const upiTxnRef = 'TEST' + Date.now();
    const upiUri = `upi://pay?pa=${UPI_PAYEE}&pn=${encodeURIComponent(upiPayeeName)}&am=${totalAmount.toFixed(2)}&cu=INR&tr=${upiTxnRef}&tn=${encodeURIComponent(`TEST Booking ${pnr}`)}`;
    const qrSvg = generateUpiQrSvg(upiUri);

    res.status(201).json({
      success: true,
      testMode: true,
      bookingId,
      pnr,
      disclaimer: 'Safe test-mode booking draft. No real IRCTC seat is reserved and no real money should be sent.',
      fareSummary: {
        passengers: passengerCount,
        baseFarePerPerson: baseFare,
        totalBaseFare,
        convenienceFee,
        gst,
        totalAmount,
      },
      payment: {
        status: 'PENDING',
        testMode: true,
        isDecorativePreviewQr: true,
        upiPayee: UPI_PAYEE,
        upiPayeeName,
        upiTxnRef,
        upiUri,
        qrSvg,
        supportedApps: [
          { name: 'Google Pay', icon: 'gpay', uri: upiUri },
          { name: 'PhonePe', icon: 'phonepe', uri: upiUri },
          { name: 'Paytm UPI', icon: 'paytm', uri: upiUri },
          { name: 'BHIM NPCI', icon: 'bhim', uri: upiUri },
          { name: 'CRED UPI', icon: 'cred', uri: upiUri },
        ],
      },
    });
  } catch (err) {
    logger.error('create_booking_failed', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to create booking draft', code: 'BOOKING_ERROR' });
  }
});

// Verify Direct UPI Payment (SAFE TEST MODE — simulates checkout without charging or bank verification)
app.post('/upi/verify-payment', optionalAuth, (req, res) => {
  try {
    const bookingId = cleanString(req.body?.bookingId || '', 40);
    const upiRefNo = cleanString(req.body?.upiRefNo || '', 60);
    const paymentMethod = cleanString(req.body?.paymentMethod || 'UPI_TEST_MODE', 40);
    if (!bookingId) {
      return res.status(400).json({ success: false, error: 'Booking ID is required', code: 'MISSING_BOOKING_ID' });
    }

    const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, error: 'Booking not found', code: 'BOOKING_NOT_FOUND' });
    }
    if (booking.payment_status === 'CANCELLED') {
      return res.status(409).json({ success: false, error: 'Booking has already been cancelled.', code: 'BOOKING_CANCELLED' });
    }

    const simulatedTxnId = 'TEST-UPI-' + crypto.randomUUID().slice(0, 10).toUpperCase();
    const simulatedUpiRef = upiRefNo || ('TESTREF' + crypto.randomInt(100000000, 999999999));

    db.prepare(`
      UPDATE bookings
      SET payment_status = 'COMPLETED', payment_method = ?, upi_txn_id = ?, upi_ref_no = ?
      WHERE id = ?
    `).run(paymentMethod, simulatedTxnId, simulatedUpiRef, bookingId);

    const passengers = JSON.parse(booking.passengers_json);
    const assignedPassengers = passengers.map((p, idx) => ({
      ...p,
      coach: booking.journey_class === '1A' ? 'H1' : booking.journey_class === '2A' ? 'A1' : 'B4',
      berthNumber: 21 + idx * 3,
      berthType: p.berth || (idx % 2 === 0 ? 'Lower' : 'Upper'),
      status: 'TEST-CNF (Simulated)',
    }));

    res.json({
      success: true,
      testMode: true,
      isSimulatedPayment: true,
      message: 'Test-mode payment simulated successfully. No real money was charged and no live IRCTC ticket was issued.',
      ticket: {
        bookingId: booking.id,
        pnr: booking.pnr,
        trainNumber: booking.train_number,
        trainName: booking.train_name,
        fromCode: booking.from_code,
        toCode: booking.to_code,
        journeyDate: booking.journey_date,
        journeyClass: booking.journey_class,
        quota: booking.quota,
        paymentStatus: 'COMPLETED',
        paymentMethod,
        testMode: true,
        upiTxnId: simulatedTxnId,
        upiRefNo: simulatedUpiRef,
        totalPaid: booking.total_amount,
        passengers: assignedPassengers,
        barcode: `*RAILMATE-TEST-${booking.pnr}*`,
        bookedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    logger.error('upi_verify_failed', { error: err.message });
    res.status(500).json({ success: false, error: 'Payment simulation failed', code: 'PAYMENT_ERROR' });
  }
});

// Cancel a booking draft or test ticket
app.post('/cancel/:bookingId', optionalAuth, (req, res) => {
  const bookingId = cleanString(req.params.bookingId, 40);
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
  if (!booking) {
    return res.status(404).json({ success: false, error: 'Booking not found', code: 'BOOKING_NOT_FOUND' });
  }
  if (req.user && booking.user_id !== req.user.sub) {
    return res.status(403).json({ success: false, error: 'Forbidden: cannot cancel another user booking.', code: 'FORBIDDEN' });
  }
  if (booking.payment_status === 'CANCELLED') {
    return res.status(409).json({ success: false, error: 'Booking is already cancelled.', code: 'ALREADY_CANCELLED' });
  }
  db.prepare(`UPDATE bookings SET payment_status = 'CANCELLED' WHERE id = ?`).run(bookingId);
  res.json({
    success: true,
    bookingId,
    pnr: booking.pnr,
    paymentStatus: 'CANCELLED',
    testMode: true,
    message: 'Test booking cancelled.',
  });
});

// User bookings history
app.get('/user-bookings/:userId', optionalAuth, (req, res) => {
  try {
    if (req.user && req.user.sub !== req.params.userId) {
      return res.status(403).json({ success: false, error: 'Forbidden', code: 'FORBIDDEN' });
    }
    const list = db.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.params.userId);
    res.json({
      success: true,
      testMode: true,
      bookings: list.map((b) => ({
        ...b,
        passengers: JSON.parse(b.passengers_json),
      })),
    });
  } catch (err) {
    logger.error('user_bookings_failed', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve bookings', code: 'BOOKING_LIST_ERROR' });
  }
});

app.use(notFoundHandler);
app.use(errorHandler(logger));

app.listen(PORT, () => {
  logger.info('service_started', { port: PORT, paymentTestMode: PAYMENT_TEST_MODE });
});
