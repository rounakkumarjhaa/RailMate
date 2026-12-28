import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile, SERVICE_PORTS } from './services/shared/config.js';

loadEnvFile();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVICES = [
  { name: 'AUTH-SVC   ', port: SERVICE_PORTS.auth, script: 'services/auth-service/server.js', color: '\x1b[36m' },
  { name: 'RAILWAY-SVC', port: SERVICE_PORTS.railway, script: 'services/railway-service/server.js', color: '\x1b[32m' },
  { name: 'BOOKING-SVC', port: SERVICE_PORTS.booking, script: 'services/booking-service/server.js', color: '\x1b[33m' },
  { name: 'FOOD-SVC   ', port: SERVICE_PORTS.food, script: 'services/food-service/server.js', color: '\x1b[35m' },
  { name: 'DEST-SVC   ', port: SERVICE_PORTS.destinations, script: 'services/destination-service/server.js', color: '\x1b[34m' },
  { name: 'JOURNEY-SVC', port: SERVICE_PORTS.journey, script: 'services/journey-service/server.js', color: '\x1b[96m' },
  { name: 'VOICE-SVC  ', port: SERVICE_PORTS['voice-ai'], script: 'services/voice-ai-service/server.js', color: '\x1b[92m' },
  { name: 'API-GATEWAY', port: SERVICE_PORTS.gateway, script: 'services/api-gateway/server.js', color: '\x1b[31m' },
];

const processes = [];
let shuttingDown = false;

console.log('\x1b[1m\x1b[35m===============================================================\x1b[0m');
console.log('\x1b[1m\x1b[35m       RAILMATE MICROSERVICES ORCHESTRATOR STARTING            \x1b[0m');
console.log('\x1b[1m\x1b[35m===============================================================\x1b[0m\n');

for (const svc of SERVICES) {
  const fullPath = path.join(__dirname, svc.script);
  const proc = spawn(process.execPath, [fullPath], {
    env: { ...process.env, PORT: String(svc.port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  proc.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    for (const line of lines) {
      if (line) console.log(`${svc.color}[${svc.name}:${svc.port}]\x1b[0m ${line}`);
    }
  });

  proc.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    for (const line of lines) {
      if (line) console.error(`${svc.color}[${svc.name}:${svc.port} ERR]\x1b[0m ${line}`);
    }
  });

  proc.on('close', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`${svc.color}[${svc.name}:${svc.port}]\x1b[0m Crashed unexpectedly with exit code ${code}`);
    } else {
      console.log(`${svc.color}[${svc.name}:${svc.port}]\x1b[0m Stopped (code ${code})`);
    }
  });

  processes.push({ name: svc.name.trim(), port: svc.port, proc });
}

async function checkClusterReadiness(timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  const gatewayUrl = `http://127.0.0.1:${SERVICE_PORTS.gateway}/api/health`;

  while (Date.now() < deadline && !shuttingDown) {
    try {
      const res = await fetch(gatewayUrl, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        const body = await res.json();
        if (body.overallStatus === 'ALL_SERVICES_OPERATIONAL') {
          console.log(`\n\x1b[32m✓ All ${SERVICES.length - 1} microservices + API Gateway are healthy on port ${SERVICE_PORTS.gateway}\x1b[0m\n`);
          return;
        }
      }
    } catch {
      // Wait and retry until deadline
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  if (!shuttingDown) {
    console.warn('\n\x1b[33m! Readiness check timed out — inspect logs above for any degraded service.\x1b[0m\n');
  }
}

function shutdown(signal = 'SIGTERM') {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n\x1b[33mReceived ${signal}. Gracefully shutting down all microservices...\x1b[0m`);

  const exitPromises = processes.map(
    ({ proc }) =>
      new Promise((resolve) => {
        if (proc.exitCode !== null) return resolve();
        proc.once('exit', resolve);
        try {
          proc.kill('SIGTERM');
        } catch {
          resolve();
        }
      })
  );

  Promise.race([
    Promise.all(exitPromises),
    new Promise((resolve) => setTimeout(resolve, 4000)),
  ]).then(() => {
    for (const { proc } of processes) {
      if (proc.exitCode === null) {
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
      }
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

checkClusterReadiness();
