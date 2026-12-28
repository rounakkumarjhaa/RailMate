import express from 'express';
import cors from 'cors';
import { loadEnvFile, SERVICE_PORTS } from '../shared/config.js';
import { createLogger, requestLogger } from '../shared/logger.js';
import { attachRequestId, securityHeaders, buildCorsOptions } from '../shared/security.js';
import { createRateLimiter } from '../shared/rateLimit.js';
import { notFoundHandler, errorHandler } from '../shared/errors.js';

loadEnvFile();

const logger = createLogger('api-gateway');
const app = express();
const PORT = process.env.PORT || SERVICE_PORTS.gateway;
const PROXY_TIMEOUT_MS = Number(process.env.PROXY_TIMEOUT_MS || 10_000);

app.set('trust proxy', 1);
app.use(attachRequestId);
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger(logger));
app.use(createRateLimiter({ keyPrefix: 'gateway' }));

// Service registry driven by centralized port config
const SERVICES = {
  auth: { url: process.env.AUTH_SVC_URL || `http://127.0.0.1:${SERVICE_PORTS.auth}`, name: 'Auth & User Service' },
  railway: { url: process.env.RAILWAY_SVC_URL || `http://127.0.0.1:${SERVICE_PORTS.railway}`, name: 'Railway & Schedule Service' },
  booking: { url: process.env.BOOKING_SVC_URL || `http://127.0.0.1:${SERVICE_PORTS.booking}`, name: 'Booking & UPI Test Service' },
  food: { url: process.env.FOOD_SVC_URL || `http://127.0.0.1:${SERVICE_PORTS.food}`, name: 'Food & e-Catering Service' },
  destinations: { url: process.env.DESTINATION_SVC_URL || `http://127.0.0.1:${SERVICE_PORTS.destinations}`, name: 'Destination & Amenities Service' },
  journey: { url: process.env.JOURNEY_SVC_URL || `http://127.0.0.1:${SERVICE_PORTS.journey}`, name: 'Journey Sharing & SOS Info Service' },
  'voice-ai': { url: process.env.VOICE_AI_SVC_URL || `http://127.0.0.1:${SERVICE_PORTS['voice-ai']}`, name: 'Voice & AI Assistant Service' },
};

// Generic proxy forwarding helper with timeout and request ID propagation
async function proxyRequest(serviceKey, targetBaseUrl, req, res) {
  const targetUrl = `${targetBaseUrl}${req.url}`;

  try {
    const fetchOptions = {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': req.requestId || '',
        ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
      },
      signal: AbortSignal.timeout(PROXY_TIMEOUT_MS),
    };

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      fetchOptions.body = JSON.stringify(req.body);
    }

    const response = await fetch(targetUrl, fetchOptions);
    const contentType = response.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const data = await response.json();
      return res.status(response.status).json(data);
    }
    const text = await response.text();
    return res.status(response.status).send(text);
  } catch (err) {
    const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    logger.error('gateway_proxy_failed', {
      requestId: req.requestId,
      service: serviceKey,
      method: req.method,
      path: req.url,
      timeout: isTimeout,
      error: err.message,
    });

    res.status(isTimeout ? 504 : 503).json({
      success: false,
      error: isTimeout
        ? `Upstream service '${serviceKey}' timed out after ${PROXY_TIMEOUT_MS}ms.`
        : `Upstream service '${serviceKey}' is currently unreachable.`,
      code: isTimeout ? 'GATEWAY_TIMEOUT' : 'SERVICE_UNAVAILABLE',
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    });
  }
}

// Microservice routes
for (const [key, svc] of Object.entries(SERVICES)) {
  app.use(`/api/${key}`, (req, res) => proxyRequest(key, svc.url, req, res));
}

// Aggregated real health check (parallel probes with latency)
app.get('/api/health', async (_req, res) => {
  const healthResults = {};
  let overallHealthy = true;

  await Promise.all(
    Object.entries(SERVICES).map(async ([key, svc]) => {
      const startTime = Date.now();
      try {
        const response = await fetch(`${svc.url}/health`, {
          signal: AbortSignal.timeout(1500),
        });
        const latencyMs = Date.now() - startTime;
        if (response.ok) {
          const details = await response.json();
          healthResults[key] = {
            name: svc.name,
            status: 'UP',
            latencyMs,
            details,
          };
        } else {
          overallHealthy = false;
          healthResults[key] = {
            name: svc.name,
            status: 'DEGRADED',
            latencyMs,
            httpStatus: response.status,
          };
        }
      } catch (e) {
        overallHealthy = false;
        healthResults[key] = {
          name: svc.name,
          status: 'DOWN',
          latencyMs: Date.now() - startTime,
          error: e.message,
        };
      }
    })
  );

  res.status(overallHealthy ? 200 : 207).json({
    gateway: 'RailMate API Gateway v2.0',
    overallStatus: overallHealthy ? 'ALL_SERVICES_OPERATIONAL' : 'PARTIAL_OUTAGE',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    services: healthResults,
  });
});

app.use(notFoundHandler);
app.use(errorHandler(logger));

app.listen(PORT, () => {
  logger.info('service_started', {
    port: PORT,
    services: Object.keys(SERVICES),
    timeoutMs: PROXY_TIMEOUT_MS,
  });
});
