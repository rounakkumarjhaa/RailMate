const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_DIGITS_RE = /^[6-9]\d{9}$/;
const PNR_RE = /^\d{10}$/;
const TRAIN_NUM_RE = /^\d{4,5}$/;
const STATION_CODE_RE = /^[A-Z0-9]{1,6}$/;
const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function cleanString(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function normalizePhone(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const digits = String(value).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_RE.test(value.trim()) && value.trim().length <= 160;
}

export function isValidIndianPhone(value) {
  return PHONE_DIGITS_RE.test(normalizePhone(value));
}

export function isValidPnr(value) {
  return PNR_RE.test(String(value || '').replace(/\D/g, ''));
}

export function isValidTrainNumber(value) {
  return TRAIN_NUM_RE.test(String(value || '').trim());
}

export function isValidStationCode(value) {
  return STATION_CODE_RE.test(String(value || '').trim().toUpperCase());
}

export function isValidIsoDate(value) {
  if (!DATE_ISO_RE.test(String(value || '').trim())) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}

export function parsePositiveInt(value, fallback = 1, { min = 1, max = 1000 } = {}) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function parseNonNegativeNumber(value, fallback = 0, { min = 0, max = 1000000 } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
