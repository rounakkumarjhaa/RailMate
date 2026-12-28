import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import { loadEnvFile, SERVICE_PORTS } from '../shared/config.js';
import { createLogger, requestLogger } from '../shared/logger.js';
import { attachRequestId, securityHeaders, buildCorsOptions } from '../shared/security.js';
import { notFoundHandler, errorHandler } from '../shared/errors.js';
import { buildHealthPayload } from '../shared/response.js';
import { cleanString } from '../shared/validate.js';

loadEnvFile();

const logger = createLogger('journey-service');
const app = express();
const PORT = process.env.PORT || SERVICE_PORTS.journey;

app.use(attachRequestId);
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '256kb' }));
app.use(requestLogger(logger));

// Verified Indian Railways & national emergency helplines (static reference data)
const EMERGENCY_DIRECTORY = [
  {
    id: 'railmadad',
    name: 'RailMadad & Railway Helpline',
    number: '139',
    category: 'Railway Assistance',
    available: '24x7 (Multi-lingual)',
    description: 'Single integrated helpline for security, medical assistance, cleanliness, catering, and train inquiries.',
    portal: 'https://railmadad.indianrailways.gov.in/',
  },
  {
    id: 'national_emergency',
    name: 'National Emergency Response (ERSS)',
    number: '112',
    category: 'Police / Fire / Medical',
    available: '24x7 Nationwide',
    description: 'All-in-one national emergency dispatch number across India.',
    portal: 'https://112.gov.in/',
  },
  {
    id: 'rpf_security',
    name: 'RPF Security Helpline',
    number: '182',
    category: 'Security',
    available: '24x7',
    description: 'Railway Protection Force security complaints (merged with 139 in many zones; 182 still widely referenced).',
    portal: 'https://rpf.indianrailways.gov.in/',
  },
  {
    id: 'women_helpline',
    name: 'Women Helpline (All India)',
    number: '1091',
    category: 'Women Safety',
    available: '24x7',
    description: 'Emergency support for women passengers in distress.',
    portal: null,
  },
  {
    id: 'ambulance',
    name: 'Medical Emergency / Ambulance',
    number: '108',
    category: 'Medical',
    available: '24x7',
    description: 'Emergency ambulance services at the nearest station exit.',
    portal: null,
  },
  {
    id: 'cyber_crime',
    name: 'Ticket / UPI Fraud Helpline',
    number: '1930',
    category: 'Fraud & Safety',
    available: '24x7',
    description: 'Report online payment or fake ticket scams immediately.',
    portal: 'https://cybercrime.gov.in/',
  },
];

// In-memory active journey shares
const activeJourneys = new Map();

// Seed demo share token (explicitly labeled as simulated)
const demoShareToken = 'RJ-DEMO-9921';
activeJourneys.set(demoShareToken, {
  shareToken: demoShareToken,
  passengerName: 'Demo Traveler',
  phone: '+91 98765 00000',
  trainNumber: '12952',
  trainName: 'New Delhi - Mumbai Central Tejas Rajdhani Express',
  pnr: '2849102941',
  coach: 'B4',
  berth: '21 (Lower)',
  sourceStation: 'NDLS',
  destStation: 'MMCT',
  currentLocationName: 'Demo Telemetry — Near Vadodara Junction (BRC)',
  currentSpeedKmh: 112,
  batteryLevel: 78,
  isSimulated: true,
  status: 'DEMO_TRACKING_ACTIVE',
  delayMinutes: 5,
  nextStation: {
    name: 'Vadodara Junction',
    code: 'BRC',
    platform: '3',
    eta: 'Estimated',
  },
  emergencyContacts: [
    { name: 'RPF Security RailMadad', phone: '139' },
    { name: 'National Emergency', phone: '112' },
  ],
  sosActive: false,
  updatedAt: new Date().toISOString(),
});

// Health
app.get('/health', (_req, res) => {
  res.json(
    buildHealthPayload('journey-service', PORT, {
      activeShares: activeJourneys.size,
      telemetryMode: 'simulated',
      sosDispatchMode: 'simulation_only',
    })
  );
});

// Official emergency helpline directory
app.get('/emergency-contacts', (_req, res) => {
  res.json({
    success: true,
    note: 'Dial directly from your phone in a real emergency. RailMate does not automatically contact emergency services.',
    contacts: EMERGENCY_DIRECTORY,
  });
});

// Create journey share link
app.post('/share-journey', (req, res) => {
  const passengerName = cleanString(req.body?.passengerName || 'Traveler', 80);
  const phone = cleanString(req.body?.phone || '', 20);
  const trainNumber = cleanString(String(req.body?.trainNumber || '12952'), 10);
  const trainName = cleanString(req.body?.trainName || `Train ${trainNumber}`, 120);
  const pnr = cleanString(String(req.body?.pnr || ''), 10);
  const coach = cleanString(req.body?.coach || 'N/A', 10);
  const berth = cleanString(String(req.body?.berth || 'N/A'), 20);
  const source = cleanString(req.body?.source || 'NDLS', 10).toUpperCase();
  const destination = cleanString(req.body?.destination || 'MMCT', 10).toUpperCase();
  const batteryLevel = Math.max(0, Math.min(100, Number(req.body?.batteryLevel) || 85));

  const shareToken = `RM-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  const journeyData = {
    shareToken,
    passengerName,
    phone,
    trainNumber,
    trainName,
    pnr,
    coach,
    berth,
    sourceStation: source,
    destStation: destination,
    currentLocationName: 'Simulated preview (connect device GPS for real tracking)',
    currentSpeedKmh: null,
    batteryLevel,
    isSimulated: true,
    status: 'SHARE_LINK_CREATED',
    emergencyContacts: [
      ...(phone ? [{ name: 'Primary Contact', phone }] : []),
      { name: 'RailMadad Helpline', phone: '139' },
      { name: 'National Emergency', phone: '112' },
    ],
    sosActive: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  activeJourneys.set(shareToken, journeyData);

  const baseUrl = process.env.PUBLIC_APP_URL || 'http://localhost:3000';
  const shareUrl = `${baseUrl}/#tracker?share=${shareToken}`;
  const messageText = `Sharing my train details: ${trainName} (${trainNumber})${pnr ? `, PNR ${pnr}` : ''}, Coach ${coach}, Berth ${berth}. Route: ${source} to ${destination}. Reference: ${shareUrl}`;
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(messageText)}`;

  res.status(201).json({
    success: true,
    shareToken,
    shareUrl,
    whatsappUrl,
    smsText: messageText,
    isSimulated: true,
    journey: journeyData,
  });
});

// Get journey share status
app.get('/live/:shareToken', (req, res) => {
  const { shareToken } = req.params;
  const journey = activeJourneys.get(shareToken);

  if (!journey) {
    return res.status(404).json({
      success: false,
      error: 'Journey share token not found or expired.',
      code: 'SHARE_NOT_FOUND',
    });
  }

  res.json({
    success: true,
    isSimulated: true,
    disclaimer: 'Telemetry shown in this demo service is simulated. Real GPS tracking requires browser/device location permissions.',
    journey: {
      ...journey,
      updatedAt: new Date().toISOString(),
    },
  });
});

// Simulated SOS logger (NEVER falsely claims RPF 139 was actually dispatched)
app.post('/sos', (req, res) => {
  const shareToken = cleanString(req.body?.shareToken || '', 40);
  const locationDesc = cleanString(req.body?.locationDesc || 'Location not specified', 200);
  const journey = shareToken ? activeJourneys.get(shareToken) : null;

  if (journey) {
    journey.sosActive = true;
    journey.status = 'DEMO_SOS_LOGGED';
    journey.sosTriggeredAt = new Date().toISOString();
    activeJourneys.set(shareToken, journey);
  }

  logger.warn('sos_simulation_triggered', { shareToken: shareToken || 'none', locationDesc });

  res.json({
    success: true,
    simulated: true,
    dispatchedToAuthorities: false,
    message:
      'Simulation logged locally only. In a real emergency, please call 139 (RailMadad) or 112 (National Emergency) directly.',
    rpfHelpline: '139',
    nationalEmergency: '112',
    location: locationDesc,
    coachBerth: journey ? `${journey.coach} - Berth ${journey.berth}` : 'Not provided',
  });
});

app.use(notFoundHandler);
app.use(errorHandler(logger));

app.listen(PORT, () => {
  logger.info('service_started', { port: PORT });
});
