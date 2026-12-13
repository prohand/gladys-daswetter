// -----------------------------------------------------------------------------
// Test fixtures: DasWetter (Meteored) API answers and a fetch mock, so the
// tests never touch the network.
// -----------------------------------------------------------------------------

import { createStore } from '../src/store.js';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

// Monday 14 December 2026, 09:30 UTC.
export const MIDNIGHT = Date.UTC(2026, 11, 14);
export const NOW = MIDNIGHT + 9.5 * HOUR_MS;

export const LOCATIONS = [
  { hash: 'hash-berlin-de', name: 'Berlin', description: 'Berlin', country_name: 'Deutschland' },
  {
    hash: 'hash-berlin-us',
    name: 'Berlin',
    description: 'New Hampshire',
    country_name: 'United States',
  },
];

export const SYMBOLS = [
  { id: 1, day: { short: 'Clear', long: 'Clear sky' } },
  { id: 2, day: { short: 'Partly cloudy', long: 'Partly cloudy' } },
  { id: 4, day: { short: 'Overcast', long: 'Overcast' } },
  { id: 6, day: { short: 'Rain', long: 'Moderate rain with cloudy sky' } },
  { id: 9, day: { short: 'Storm', long: 'Thunderstorm with partly cloudy sky' } },
  { id: 12, day: { short: 'Snow', long: 'Snow with cloudy sky' } },
];

/**
 * 24 hourly entries of the day of `midnight`, dated by their END like the
 * API. `overrides[i]` replaces fields of hour i (00:00-01:00 is hour 0).
 */
export function rawHours(midnight = MIDNIGHT, overrides = {}) {
  return Array.from({ length: 24 }, (_, i) => ({
    end: midnight + (i + 1) * HOUR_MS,
    symbol: { value: 2, night: i < 7 || i > 16 },
    temperature: { value: 4 + i / 2, feels_like: 2 + i / 2 },
    wind: { speed: 18, gust: 36, direction: 'SW' },
    precipitation: { total: 0, probability: 10 },
    humidity: 80,
    pressure: 1015,
    clouds: 40,
    uv_index_max: 1,
    ...overrides[i],
  }));
}

/** 5 daily entries starting with the day of `midnight`. */
export function rawDays(midnight = MIDNIGHT) {
  return Array.from({ length: 5 }, (_, i) => ({
    start: midnight + i * DAY_MS,
    symbol: [2, 6, 9, 12, 1][i],
    temperature: { min: 2 + i, max: 9 + i },
    wind: { speed: 15, gust: 40, direction: 'W' },
    precipitation: { total: [0, 6.5, 12, 3, 0][i], probability: [10, 80, 90, 70, 0][i] },
    humidity: 75,
    pressure: 1012,
    uv_index_max: 2,
    sun: {
      in: midnight + i * DAY_MS + 7 * HOUR_MS,
      mid: 0,
      out: midnight + i * DAY_MS + 15 * HOUR_MS,
    },
  }));
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

/**
 * Replace the global fetch with a router over the API paths. Each route is
 * `(url) => ({ status?, body })`; the calls are recorded in `api.calls`.
 * Override a route at any time: `api.routes.hourly = () => ({ status: 429 })`.
 */
export function mockApi(t, { hours = rawHours(), days = rawDays(), expires = null } = {}) {
  const api = {
    calls: [],
    routes: {
      postalcode: () => ({ body: { ok: true, data: { locations: LOCATIONS } } }),
      txt: () => ({ body: { ok: true, data: { locations: LOCATIONS } } }),
      daily: () => ({
        body: {
          ok: true,
          expiracion: expires,
          data: {
            url: 'https://www.daswetter.com/wetter_Berlin-Europa-Deutschland-Berlin--1-26301.html',
            days,
          },
        },
      }),
      hourly: () => ({ body: { ok: true, expiracion: expires, data: { hours } } }),
      symbol: () => ({ body: { ok: true, data: { symbols: SYMBOLS } } }),
    },
    count(route) {
      return api.calls.filter((call) => call.route === route).length;
    },
  };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const route = ['postalcode', 'txt', 'daily', 'hourly', 'symbol'].find((name) =>
      url.includes(`/${name}`),
    );
    api.calls.push({ url, route, headers: options?.headers });
    if (!route) {
      return jsonResponse({ ok: false, info: { message: 'Unknown request' } }, 404);
    }
    const { status = 200, body = {} } = api.routes[route](url);
    return jsonResponse(body, status);
  });
  return api;
}

/** A controllable clock. */
export function clock(start = NOW) {
  let time = start;
  const now = () => time;
  now.advance = (ms) => {
    time += ms;
  };
  now.set = (value) => {
    time = value;
  };
  return now;
}

/** An in-memory store (nothing written to disk). */
export function memoryStore() {
  return createStore(null);
}

export const CONFIG = {
  api_key: 'test-key',
  city: 'Berlin',
  postcode: '10115',
  region: 'Deutschland',
};
