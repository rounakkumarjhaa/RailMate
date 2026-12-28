import test from 'node:test';
import assert from 'node:assert/strict';
import stationService, { searchStations, getStationByCode, initStationData } from '../services/stationService.js';

test('stationService loads full catalog and ranks exact station codes first', async () => {
  const all = await initStationData();
  assert.ok(all.length > 8500, `Expected >8500 stations, got ${all.length}`);

  const gzb = searchStations('GZB', 5);
  assert.equal(gzb[0].code, 'GZB');

  const ndls = getStationByCode('ndls');
  assert.ok(ndls && ndls.name.toLowerCase().includes('delhi'));

  const empty = searchStations('', 10);
  assert.equal(empty.length, 10);
  assert.equal(stationService.POPULAR_STATION_CODES[0], 'NDLS');
});

test('stationService returns dynamic fallback for unknown 3-5 letter code', () => {
  const res = searchStations('ZZQX', 5);
  assert.equal(res.length, 1);
  assert.equal(res[0].code, 'ZZQX');
});
