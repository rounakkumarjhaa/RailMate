import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

let envLoaded = false;

/**
 * Lightweight zero-dependency .env loader.
 * Does not override variables that are already set in process.env.
 */
export function loadEnvFile(customPath) {
  if (envLoaded && !customPath) return;
  const envPath = customPath || path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) {
    envLoaded = true;
    return;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
  envLoaded = true;
}

export function isProduction() {
  return process.env.NODE_ENV === 'production';
}

export function getAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000';
  if (raw.trim() === '*') return ['*'];
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

export const SERVICE_PORTS = {
  gateway: Number(process.env.GATEWAY_PORT || 5050),
  auth: Number(process.env.AUTH_PORT || 5001),
  railway: Number(process.env.RAILWAY_PORT || 5002),
  booking: Number(process.env.BOOKING_PORT || 5003),
  food: Number(process.env.FOOD_PORT || 5004),
  destinations: Number(process.env.DESTINATION_PORT || 5005),
  journey: Number(process.env.JOURNEY_PORT || 5006),
  'voice-ai': Number(process.env.VOICE_AI_PORT || 5007),
};
