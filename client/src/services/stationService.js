// Popular major junctions seeded for instant zero-latency rendering before full catalog fetch
export const POPULAR_STATION_CODES = [
  'NDLS', 'DLI', 'ANVT', 'MMCT', 'CSMT', 'GZB', 'BGP', 'HWH',
  'MAS', 'SBC', 'CNB', 'PRYJ', 'PNBE', 'LKO', 'ASR', 'JP',
  'BSB', 'KOTA', 'PUNE', 'HYB', 'SC', 'ADI', 'BPL', 'SVDK',
];

const SEED_STATIONS = [
  { code: 'NDLS', name: 'New Delhi', city: 'New Delhi', state: 'Delhi', zone: 'NR', lat: 28.6429, lng: 77.2191 },
  { code: 'DLI', name: 'Old Delhi Junction', city: 'Delhi', state: 'Delhi', zone: 'NR', lat: 28.6619, lng: 77.2274 },
  { code: 'ANVT', name: 'Anand Vihar Terminal', city: 'Delhi', state: 'Delhi', zone: 'NR', lat: 28.6486, lng: 77.3156 },
  { code: 'GZB', name: 'Ghaziabad Junction', city: 'Ghaziabad', state: 'Uttar Pradesh', zone: 'NR', lat: 28.6502, lng: 77.4289 },
  { code: 'BGP', name: 'Bhagalpur Junction', city: 'Bhagalpur', state: 'Bihar', zone: 'ER', lat: 25.2425, lng: 86.9842 },
  { code: 'MMCT', name: 'Mumbai Central', city: 'Mumbai', state: 'Maharashtra', zone: 'WR', lat: 18.969, lng: 72.8193 },
  { code: 'CSMT', name: 'Mumbai CSMT', city: 'Mumbai', state: 'Maharashtra', zone: 'CR', lat: 18.9398, lng: 72.8355 },
  { code: 'HWH', name: 'Howrah Junction', city: 'Howrah', state: 'West Bengal', zone: 'ER', lat: 22.5839, lng: 88.3426 },
  { code: 'MAS', name: 'MGR Chennai Central', city: 'Chennai', state: 'Tamil Nadu', zone: 'SR', lat: 13.0827, lng: 80.2755 },
  { code: 'SBC', name: 'KSR Bengaluru City', city: 'Bengaluru', state: 'Karnataka', zone: 'SWR', lat: 12.9781, lng: 77.5695 },
  { code: 'CNB', name: 'Kanpur Central', city: 'Kanpur', state: 'Uttar Pradesh', zone: 'NCR', lat: 26.4539, lng: 80.3507 },
  { code: 'PRYJ', name: 'Prayagraj Junction', city: 'Prayagraj', state: 'Uttar Pradesh', zone: 'NCR', lat: 25.4448, lng: 81.8256 },
  { code: 'PNBE', name: 'Patna Junction', city: 'Patna', state: 'Bihar', zone: 'ECR', lat: 25.6039, lng: 85.1376 },
  { code: 'LKO', name: 'Lucknow Charbagh', city: 'Lucknow', state: 'Uttar Pradesh', zone: 'NR', lat: 26.8318, lng: 80.9191 },
  { code: 'ASR', name: 'Amritsar Junction', city: 'Amritsar', state: 'Punjab', zone: 'NR', lat: 31.6331, lng: 74.8673 },
  { code: 'JP', name: 'Jaipur Junction', city: 'Jaipur', state: 'Rajasthan', zone: 'NWR', lat: 26.9197, lng: 75.7878 },
  { code: 'BSB', name: 'Varanasi Junction', city: 'Varanasi', state: 'Uttar Pradesh', zone: 'NR', lat: 25.327, lng: 82.9866 },
  { code: 'KOTA', name: 'Kota Junction', city: 'Kota', state: 'Rajasthan', zone: 'WCR', lat: 25.2233, lng: 75.88 },
  { code: 'PUNE', name: 'Pune Junction', city: 'Pune', state: 'Maharashtra', zone: 'CR', lat: 18.5289, lng: 73.8744 },
  { code: 'HYB', name: 'Hyderabad Deccan', city: 'Hyderabad', state: 'Telangana', zone: 'SCR', lat: 17.392, lng: 78.4673 },
  { code: 'SC', name: 'Secunderabad Junction', city: 'Secunderabad', state: 'Telangana', zone: 'SCR', lat: 17.4344, lng: 78.5013 },
  { code: 'ADI', name: 'Ahmedabad Junction', city: 'Ahmedabad', state: 'Gujarat', zone: 'WR', lat: 23.0268, lng: 72.6009 },
  { code: 'BPL', name: 'Bhopal Junction', city: 'Bhopal', state: 'Madhya Pradesh', zone: 'WCR', lat: 23.2683, lng: 77.4126 },
  { code: 'SVDK', name: 'SMVD Katra', city: 'Katra', state: 'Jammu & Kashmir', zone: 'NR', lat: 32.9822, lng: 74.9377 },
  { code: 'RTM', name: 'Ratlam Junction', city: 'Ratlam', state: 'Madhya Pradesh', zone: 'WR', lat: 23.3407, lng: 75.0504 },
  { code: 'BRC', name: 'Vadodara Junction', city: 'Vadodara', state: 'Gujarat', zone: 'WR', lat: 22.3106, lng: 73.1808 },
  { code: 'MAO', name: 'Madgaon Junction', city: 'Madgaon', state: 'Goa', zone: 'KR', lat: 15.2704, lng: 73.9686 },
  { code: 'AGC', name: 'Agra Cantt', city: 'Agra', state: 'Uttar Pradesh', zone: 'NCR', lat: 27.1578, lng: 77.9912 },
];

let stationsList = [...SEED_STATIONS];
let stationsByCode = new Map(stationsList.map((s) => [s.code.toUpperCase(), s]));
let loadPromise = null;
let loadedFullCatalog = false;

function indexStations(list) {
  stationsList = list;
  const map = new Map();
  for (const s of list) {
    if (s && s.code) {
      map.set(s.code.toUpperCase(), s);
    }
  }
  stationsByCode = map;
}

/**
 * Lazily load the full 9,000+ Indian Railways station catalog without bloating
 * the initial JavaScript bundle.
 */
export function initStationData() {
  if (loadedFullCatalog) {
    return Promise.resolve(stationsList);
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    try {
      if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
        const res = await fetch('/stations.json');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            indexStations(data);
            loadedFullCatalog = true;
            return stationsList;
          }
        }
      } else {
        // Node.js fallback (tests / CLI scripts)
        const fs = await import('node:fs');
        const path = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const dir = path.dirname(fileURLToPath(import.meta.url));
        const candidate = path.resolve(dir, '../../public/stations.json');
        if (fs.existsSync(candidate)) {
          const data = JSON.parse(fs.readFileSync(candidate, 'utf8'));
          if (Array.isArray(data) && data.length > 0) {
            indexStations(data);
            loadedFullCatalog = true;
            return stationsList;
          }
        }
      }
    } catch (err) {
      console.warn('[stationService] Using seed station list:', err.message);
    } finally {
      loadPromise = null;
    }
    return stationsList;
  })();

  return loadPromise;
}

export function isFullCatalogLoaded() {
  return loadedFullCatalog;
}

export function getStationByCode(code) {
  if (!code) return null;
  return stationsByCode.get(code.trim().toUpperCase()) || null;
}

export function getAllStations() {
  return stationsList;
}

/**
 * Multi-tiered intelligent station search & ranking.
 */
export function searchStations(query, limit = 15) {
  const q = (query || '').trim().toLowerCase();

  if (!q) {
    return POPULAR_STATION_CODES
      .map((code) => stationsByCode.get(code))
      .filter(Boolean)
      .slice(0, limit);
  }

  const scored = [];

  for (const s of stationsList) {
    const code = s.code.toLowerCase();
    const name = s.name.toLowerCase();
    const city = (s.city || '').toLowerCase();
    const state = (s.state || '').toLowerCase();

    let score = -1;

    if (code === q) score = 2500;
    else if (code.startsWith(q)) score = 1500 + (10 - code.length) * 10;
    else if (name === q) score = 1300;
    else if (name.split(/[\s,.-]+/).some((w) => w === q)) score = 1100;
    else if (name.startsWith(q)) score = 1000;
    else if (name.split(/[\s,.-]+/).some((w) => w.startsWith(q))) score = 900;
    else if (city === q || city.split(/[\s,.-]+/).some((w) => w === q)) score = 800;
    else if (city.startsWith(q)) score = 700;
    else if (name.includes(q)) score = 500;
    else if (code.includes(q)) score = 400;
    else if (state.includes(q)) score = 200;

    if (score > 0) {
      if (POPULAR_STATION_CODES.includes(s.code)) {
        score += 80;
      }
      scored.push({ station: s, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.station.name.length - b.station.name.length);
  const results = scored.slice(0, limit).map((item) => item.station);

  if (results.length === 0 && q.length >= 2 && q.length <= 5) {
    const customCode = q.toUpperCase();
    results.push({
      code: customCode,
      name: `${customCode} Station`,
      city: customCode,
      state: 'Indian Railways',
      zone: 'IR',
    });
  }

  return results;
}

export default {
  getAllStations,
  getStationByCode,
  searchStations,
  initStationData,
  isFullCatalogLoaded,
  POPULAR_STATION_CODES,
};
