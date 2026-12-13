import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  API_BASE_URL,
  MeteoredError,
  apiGet,
  fetchDaily,
  fetchHourly,
  fetchSymbols,
  parseHour,
  searchByPostcode,
  searchByText,
  toEpochMs,
} from '../src/meteored.js';
import { HOUR_MS, MIDNIGHT, mockApi } from './helpers.js';

test('every request carries the API key in the x-api-key header', async (t) => {
  const api = mockApi(t);
  await searchByPostcode('secret-key', '10115');
  const [call] = api.calls;
  assert.equal(call.url, `${API_BASE_URL}/location/v1/search/postalcode/10115`);
  assert.equal(call.headers['x-api-key'], 'secret-key');
  assert.ok(!call.url.includes('secret-key'), 'the key never travels in the URL');
});

test('the city searched is URL-encoded', async (t) => {
  const api = mockApi(t);
  await searchByText('k', 'Frankfurt am Main');
  assert.equal(api.calls[0].url, `${API_BASE_URL}/location/v1/search/txt/Frankfurt%20am%20Main`);
});

test('the search results keep the hash, name, region and country', async (t) => {
  mockApi(t);
  const [first] = await searchByText('k', 'Berlin');
  assert.deepEqual(first, {
    hash: 'hash-berlin-de',
    name: 'Berlin',
    description: 'Berlin',
    country: 'Deutschland',
  });
});

test('HTTP errors become MeteoredError with their meaning', async (t) => {
  const api = mockApi(t);
  api.routes.txt = () => ({ status: 401 });
  const refused = await searchByText('bad', 'Berlin').catch((err) => err);
  assert.ok(refused instanceof MeteoredError);
  assert.equal(refused.isAuthError, true);

  api.routes.txt = () => ({ status: 429 });
  const quota = await searchByText('k', 'Berlin').catch((err) => err);
  assert.equal(quota.isQuotaError, true);
  assert.match(quota.message, /quota/);
});

test('an `ok: false` body is an error too', async (t) => {
  const api = mockApi(t);
  api.routes.hourly = () => ({ body: { ok: false, info: { message: 'Invalid hash' } } });
  await assert.rejects(fetchHourly('k', 'x'), /Invalid hash/);
});

test('a network failure is a MeteoredError with status 0', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('getaddrinfo ENOTFOUND');
  });
  const err = await apiGet('k', 'forecast/v2/daily/x').catch((e) => e);
  assert.equal(err.status, 0);
  assert.match(err.message, /unreachable/);
});

test('the hourly forecast is parsed, each hour starting one hour before its end', async (t) => {
  mockApi(t, { expires: MIDNIGHT + 10 * HOUR_MS });
  const { hours, expires } = await fetchHourly('k', 'hash-berlin-de');
  assert.equal(hours.length, 24);
  assert.equal(expires, MIDNIGHT + 10 * HOUR_MS);
  const [first] = hours;
  assert.equal(first.start, MIDNIGHT);
  assert.equal(first.end, MIDNIGHT + HOUR_MS);
  assert.equal(first.temperature, 4);
  assert.equal(first.feelsLike, 2);
  assert.equal(first.windSpeed, 18);
  assert.equal(first.windDirection, 225, 'SW is 225°');
  assert.equal(first.night, true);
  assert.equal(first.clouds, 40);
});

test('the daily forecast is parsed with its sun times and the place URL', async (t) => {
  mockApi(t);
  const { days, url } = await fetchDaily('k', 'hash-berlin-de');
  assert.equal(days.length, 5);
  assert.equal(days[1].temperatureMax, 10);
  assert.equal(days[1].precipitationProbability, 80);
  assert.equal(days[0].sunrise, MIDNIGHT + 7 * HOUR_MS);
  assert.match(url, /^https:\/\/www\.daswetter\.com\//);
});

test('the symbol texts are indexed by code', async (t) => {
  mockApi(t);
  const symbols = await fetchSymbols('k');
  assert.equal(symbols[6], 'Moderate rain with cloudy sky');
});

test('timestamps in seconds are converted to milliseconds', () => {
  assert.equal(toEpochMs(1_797_000_000), 1_797_000_000_000);
  assert.equal(toEpochMs(1_797_000_000_000), 1_797_000_000_000);
  assert.equal(toEpochMs(null), null);
  assert.equal(toEpochMs('garbage'), null);
});

test('an hour with missing values keeps them undefined, never 0', () => {
  const hour = parseHour({ end: MIDNIGHT, temperature: { value: 3 } });
  assert.equal(hour.temperature, 3);
  assert.equal(hour.precipitation, undefined);
  assert.equal(hour.windDirection, undefined);
});
