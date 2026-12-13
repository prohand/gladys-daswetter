import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeConfig } from '../src/config.js';
import {
  ForecastService,
  NotConfiguredError,
  dayAt,
  normalizeName,
  pickLocation,
} from '../src/forecast.js';
import { createStore } from '../src/store.js';
import {
  CONFIG,
  DAY_MS,
  HOUR_MS,
  LOCATIONS,
  MIDNIGHT,
  NOW,
  clock,
  memoryStore,
  mockApi,
  rawDays,
  rawHours,
} from './helpers.js';

const MINUTE_MS = 60_000;
const candidates = LOCATIONS.map((l) => ({ ...l, country: l.country_name }));

function service(now = clock(), store = memoryStore(), config = CONFIG) {
  const forecast = new ForecastService({ store, now });
  forecast.configure(normalizeConfig(config));
  return forecast;
}

test('normalizeName ignores case, accents and spaces', () => {
  assert.equal(normalizeName(' Köln '), 'koln');
  assert.equal(normalizeName('Besançon'), 'besancon');
});

test('pickLocation tells apart places sharing a name by region or country', () => {
  assert.equal(
    pickLocation(candidates, { city: 'Berlin', region: 'New Hampshire' }).hash,
    'hash-berlin-us',
  );
  assert.equal(
    pickLocation(candidates, { city: 'Berlin', region: 'deutschland' }).hash,
    'hash-berlin-de',
  );
  // No hint: the first result, the API's best one.
  assert.equal(pickLocation(candidates, { city: 'Berlin' }).hash, 'hash-berlin-de');
  assert.equal(pickLocation([], { city: 'Berlin' }), null);
});

test('the first refresh resolves the place, the symbols and both forecasts', async (t) => {
  const api = mockApi(t);
  const forecast = service();
  assert.deepEqual(await forecast.refresh(), { refreshed: true });
  assert.equal(api.count('postalcode'), 1);
  assert.equal(api.count('txt'), 0, 'the postal code found the place');
  assert.equal(api.count('symbol'), 1);
  assert.equal(api.count('hourly'), 1);
  assert.equal(api.count('daily'), 1);
  assert.equal(forecast.requestsToday(), 4);
  const snapshot = forecast.snapshot();
  assert.equal(snapshot.location.hash, 'hash-berlin-de');
  assert.equal(snapshot.hours.length, 24);
  assert.equal(snapshot.days.length, 5);
});

test('without a postal code, the city is searched as text', async (t) => {
  const api = mockApi(t);
  const forecast = service(clock(), memoryStore(), { ...CONFIG, postcode: '' });
  await forecast.refresh();
  assert.equal(api.count('postalcode'), 0);
  assert.equal(api.count('txt'), 1);
});

test('a place found nowhere is a 404 error', async (t) => {
  const api = mockApi(t);
  api.routes.postalcode = () => ({ body: { ok: true, data: { locations: [] } } });
  api.routes.txt = () => ({ body: { ok: true, data: { locations: [] } } });
  const err = await service()
    .refresh()
    .catch((e) => e);
  assert.equal(err.status, 404);
});

test('nothing is downloaded again before the refresh interval', async (t) => {
  const api = mockApi(t);
  const now = clock();
  const forecast = service(now);
  await forecast.refresh();
  now.advance(59 * MINUTE_MS);
  assert.deepEqual(await forecast.refresh(), { refreshed: false });
  assert.equal(api.count('hourly'), 1);
});

test('after the interval only the hourly forecast is downloaded; the daily one 3 times less often', async (t) => {
  const api = mockApi(t);
  const now = clock();
  const forecast = service(now);
  await forecast.refresh();
  now.advance(60 * MINUTE_MS);
  await forecast.refresh();
  assert.equal(api.count('hourly'), 2);
  assert.equal(api.count('daily'), 1);
  now.advance(120 * MINUTE_MS);
  await forecast.refresh();
  assert.equal(api.count('hourly'), 3);
  assert.equal(api.count('daily'), 2);
  assert.equal(api.count('symbol'), 1, 'the symbol texts are kept');
  assert.equal(api.count('postalcode'), 1, 'the place is kept');
});

test('the server expiry date is honoured on top of the interval', async (t) => {
  const api = mockApi(t, { expires: NOW + 90 * MINUTE_MS });
  const now = clock();
  const forecast = service(now);
  await forecast.refresh();
  now.advance(60 * MINUTE_MS);
  assert.deepEqual(await forecast.refresh(), { refreshed: false }, 'not expired yet');
  now.advance(30 * MINUTE_MS);
  assert.deepEqual(await forecast.refresh(), { refreshed: true });
  assert.equal(api.count('hourly'), 2);
});

test('a forecast with nothing ahead any more is downloaded again early, every 30 minutes at most', async (t) => {
  // After midnight, the hours of the day before are all over.
  const api = mockApi(t, { expires: NOW + DAY_MS });
  const now = clock(MIDNIGHT + 23.9 * HOUR_MS);
  const forecast = service(now);
  await forecast.refresh();
  now.advance(10 * MINUTE_MS);
  await forecast.refresh();
  assert.equal(api.count('hourly'), 1, 'the server may still be publishing the new day');
  now.advance(20 * MINUTE_MS);
  await forecast.refresh();
  assert.equal(api.count('hourly'), 2);
  assert.equal(api.count('daily'), 1, 'the daily forecast still holds the next days');
});

test('concurrent calls share one download', async (t) => {
  const api = mockApi(t);
  const forecast = service();
  await Promise.all([forecast.refresh(), forecast.getForecast(), forecast.refresh()]);
  assert.equal(api.count('hourly'), 1);
});

test('a forced refresh downloads again, but never twice within 5 minutes', async (t) => {
  const api = mockApi(t);
  const now = clock();
  const forecast = service(now);
  await forecast.refresh();
  now.advance(2 * MINUTE_MS);
  assert.deepEqual(await forecast.refresh({ force: true }), { refreshed: false });
  now.advance(3 * MINUTE_MS);
  assert.deepEqual(await forecast.refresh({ force: true }), { refreshed: true });
  assert.equal(api.count('hourly'), 2);
  assert.equal(api.count('daily'), 2);
});

test('after an error, the last forecast is served and the API left alone for 5 minutes', async (t) => {
  const api = mockApi(t);
  const now = clock();
  const forecast = service(now);
  await forecast.refresh();
  api.routes.hourly = () => ({ status: 429 });
  now.advance(60 * MINUTE_MS);
  const snapshot = await forecast.getForecast();
  assert.equal(snapshot.hours.length, 24, 'the cached forecast is served');
  assert.equal(snapshot.error.isQuotaError, true);
  now.advance(MINUTE_MS);
  await forecast.getForecast();
  assert.equal(api.count('hourly'), 2, 'no retry within 5 minutes');
  api.routes.hourly = () => ({ body: { ok: true, data: { hours: rawHours() } } });
  now.advance(5 * MINUTE_MS);
  await forecast.getForecast();
  assert.equal(api.count('hourly'), 3);
  assert.equal(forecast.snapshot().error, null);
});

test('without any cached forecast, an error rejects', async (t) => {
  const api = mockApi(t);
  api.routes.postalcode = () => ({ status: 401 });
  await assert.rejects(service().getForecast(), (err) => err.isAuthError);
});

test('an unconfigured service rejects with NotConfiguredError', async (t) => {
  const api = mockApi(t);
  const forecast = service(clock(), memoryStore(), {});
  await assert.rejects(forecast.refresh(), NotConfiguredError);
  assert.equal(api.calls.length, 0);
});

test('missing symbol texts are not fatal', async (t) => {
  const api = mockApi(t);
  api.routes.symbol = () => ({ status: 500 });
  const forecast = service();
  await forecast.refresh();
  assert.deepEqual(forecast.snapshot().symbols, {});
  assert.equal(forecast.snapshot().hours.length, 24);
});

test('the place and the symbols are remembered in /data across restarts', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'daswetter-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const api = mockApi(t);
  await service(clock(), createStore(dir)).refresh();
  const saved = JSON.parse(await readFile(join(dir, 'daswetter-cache.json'), 'utf8'));
  assert.ok(Object.values(saved.locations).some((l) => l.hash === 'hash-berlin-de'));
  assert.ok(!JSON.stringify(saved).includes(CONFIG.api_key), 'the API key is never written');

  // A restart: a new service on the same directory searches nothing.
  await service(clock(), createStore(dir)).refresh();
  assert.equal(api.count('postalcode'), 1);
  assert.equal(api.count('symbol'), 1);
});

test('an unwritable data directory only costs requests', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'daswetter-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  // A file where the directory should be: every write fails with ENOTDIR.
  await writeFile(join(dir, 'file'), '');
  mockApi(t);
  const forecast = service(clock(), createStore(join(dir, 'file')));
  assert.deepEqual(await forecast.refresh(), { refreshed: true });
});

test('changing the place drops the cached forecast', async (t) => {
  const api = mockApi(t);
  const forecast = service();
  await forecast.refresh();
  assert.equal(forecast.configure(normalizeConfig({ ...CONFIG, region: 'New Hampshire' })), true);
  assert.equal(forecast.snapshot().hours.length, 0);
  await forecast.refresh();
  assert.equal(forecast.snapshot().location.hash, 'hash-berlin-us');
  assert.equal(api.count('hourly'), 2);
  assert.equal(
    forecast.configure(
      normalizeConfig({ ...CONFIG, region: 'New Hampshire', refresh_interval: 90 }),
    ),
    false,
  );
});

test('the request counter restarts every day', async (t) => {
  mockApi(t);
  const now = clock();
  const forecast = service(now);
  await forecast.refresh();
  assert.equal(forecast.requestsToday(), 4);
  now.advance(DAY_MS);
  assert.equal(forecast.requestsToday(), 0);
});

test('dayAt finds today and the next days', () => {
  const days = rawDays().map((d) => ({ start: d.start }));
  assert.equal(dayAt(days, 0, NOW).start, MIDNIGHT);
  assert.equal(dayAt(days, 1, NOW).start, MIDNIGHT + DAY_MS);
  assert.equal(dayAt(days, 5, NOW), null);
  assert.equal(dayAt(days, 0, MIDNIGHT - HOUR_MS), null, 'the forecast starts tomorrow');
});
