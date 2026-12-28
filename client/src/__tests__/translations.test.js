import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSLATIONS } from '../data/translations.js';

const EXPECTED_LANGS = ['hi-IN', 'en-IN', 'ta-IN', 'te-IN', 'bn-IN', 'mr-IN', 'gu-IN'];
const EXPECTED_NAV_KEYS = ['tracking', 'pnr', 'booking', 'predictor', 'food', 'stations', 'destinations', 'emergency', 'dashboard'];

test('all 7 regional languages contain complete navigation keys', () => {
  for (const lang of EXPECTED_LANGS) {
    assert.ok(TRANSLATIONS[lang], `Missing language ${lang}`);
    assert.ok(TRANSLATIONS[lang].appName, `Missing appName for ${lang}`);
    for (const key of EXPECTED_NAV_KEYS) {
      assert.ok(TRANSLATIONS[lang].nav?.[key], `Missing nav.${key} for ${lang}`);
    }
  }
});
