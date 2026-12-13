// -----------------------------------------------------------------------------
// DasWetter.com API client.
//
// DasWetter.com belongs to Meteored, and its forecasts are served by the
// Meteored API (https://dashboard.meteored.com, where a user creates the API
// key). Every request carries the key in the `x-api-key` header and answers
// `{ ok, expiracion, data }`: `expiracion` is the epoch (ms) until which the
// server will not have newer data, `data` the payload.
//
// Endpoints used (the same as the ioBroker DasWetter adapter v4):
//   - location/v1/search/postalcode/<postcode>  -> data.locations[]
//   - location/v1/search/txt/<text>             -> data.locations[]
//   - forecast/v2/daily/<location hash>         -> data.days[] (5 days, free plan)
//   - forecast/v2/hourly/<location hash>        -> data.hours[] (24 h, free plan)
//   - doc/v1/forecast/symbol                    -> data.symbols[] (texts of the codes)
//
// This module only talks HTTP and turns the raw JSON into plain objects with
// stable names and units: °C, km/h, mm, hPa, %, epoch milliseconds. Caching
// and quota live in src/forecast.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { windDirectionToDegrees } from './conditions.js';

const logger = createLogger({ name: 'meteored' });

export const API_BASE_URL = 'https://api.meteored.com/api';

const REQUEST_TIMEOUT_MS = 10_000;

/** An error answered by the API, with its HTTP status (0 = network error). */
export class MeteoredError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'MeteoredError';
    this.status = status;
  }

  /** The key is missing, wrong or not enabled for the API. */
  get isAuthError() {
    return this.status === 401 || this.status === 403;
  }

  /** The daily quota of the plan is used up. */
  get isQuotaError() {
    return this.status === 429;
  }
}

/**
 * GET an API path. Never logs the key.
 * @returns {Promise<{ data: any, expires: number | null }>}
 */
export async function apiGet(apiKey, path) {
  const url = `${API_BASE_URL}/${path}`;
  logger.debug(`GET ${url}`);
  let response;
  try {
    response = await fetch(url, {
      headers: { accept: 'application/json', 'x-api-key': apiKey },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new MeteoredError(0, `DasWetter API unreachable: ${err.message}`);
  }
  if (!response.ok) {
    throw new MeteoredError(response.status, describeStatus(response.status));
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new MeteoredError(response.status, 'DasWetter API answered an invalid JSON body');
  }
  if (body?.ok === false) {
    throw new MeteoredError(
      response.status,
      `DasWetter API error: ${body.info?.message ?? 'unknown error'}`,
    );
  }
  return { data: body?.data ?? {}, expires: toEpochMs(body?.expiracion) };
}

function describeStatus(status) {
  switch (status) {
    case 401:
    case 403:
      return `DasWetter API key refused (HTTP ${status})`;
    case 404:
      return 'DasWetter location not found (HTTP 404)';
    case 429:
      return 'DasWetter daily request quota reached (HTTP 429)';
    default:
      return `DasWetter API error (HTTP ${status})`;
  }
}

/**
 * A timestamp of the API in epoch milliseconds. The API sends milliseconds;
 * a value small enough to be seconds is converted, in case it ever does.
 */
export function toEpochMs(value) {
  const number = Number(value);
  if (value === null || value === undefined || !Number.isFinite(number) || number <= 0) {
    return null;
  }
  return number < 10_000_000_000 ? number * 1000 : number;
}

function num(value) {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function parseLocation(raw) {
  return {
    hash: String(raw?.hash ?? ''),
    name: String(raw?.name ?? ''),
    description: String(raw?.description ?? ''),
    country: String(raw?.country_name ?? ''),
  };
}

/** Search the locations matching a postal code. */
export async function searchByPostcode(apiKey, postcode) {
  const { data } = await apiGet(
    apiKey,
    `location/v1/search/postalcode/${encodeURIComponent(postcode)}`,
  );
  return (Array.isArray(data.locations) ? data.locations : [])
    .map(parseLocation)
    .filter((l) => l.hash);
}

/** Search the locations matching a free text (a city name). */
export async function searchByText(apiKey, text) {
  const { data } = await apiGet(apiKey, `location/v1/search/txt/${encodeURIComponent(text)}`);
  return (Array.isArray(data.locations) ? data.locations : [])
    .map(parseLocation)
    .filter((l) => l.hash);
}

/** Turn one raw `days[]` entry into a day of the forecast. */
export function parseDay(raw) {
  return {
    start: toEpochMs(raw?.start),
    symbol: num(raw?.symbol),
    temperatureMin: num(raw?.temperature?.min),
    temperatureMax: num(raw?.temperature?.max),
    windSpeed: num(raw?.wind?.speed),
    windGust: num(raw?.wind?.gust),
    windDirection: windDirectionToDegrees(raw?.wind?.direction),
    precipitation: num(raw?.precipitation?.total),
    precipitationProbability: num(raw?.precipitation?.probability),
    humidity: num(raw?.humidity),
    pressure: num(raw?.pressure),
    uvIndex: num(raw?.uv_index_max),
    sunrise: toEpochMs(raw?.sun?.in),
    sunset: toEpochMs(raw?.sun?.out),
  };
}

/**
 * Turn one raw `hours[]` entry into an hour of the forecast. The API dates an
 * hour by its END (01:00 covers 00:00-01:00): `start` is derived from it.
 */
export function parseHour(raw) {
  const end = toEpochMs(raw?.end);
  return {
    start: end === null ? null : end - 3_600_000,
    end,
    symbol: num(raw?.symbol?.value),
    night: raw?.symbol?.night === true || raw?.symbol?.night === 'true',
    temperature: num(raw?.temperature?.value),
    feelsLike: num(raw?.temperature?.feels_like),
    windSpeed: num(raw?.wind?.speed),
    windGust: num(raw?.wind?.gust),
    windDirection: windDirectionToDegrees(raw?.wind?.direction),
    precipitation: num(raw?.precipitation?.total),
    precipitationProbability: num(raw?.precipitation?.probability),
    humidity: num(raw?.humidity),
    pressure: num(raw?.pressure),
    clouds: num(raw?.clouds),
    uvIndex: num(raw?.uv_index_max),
  };
}

/** Daily forecast of a location (5 days on the free plan). */
export async function fetchDaily(apiKey, hash) {
  const { data, expires } = await apiGet(apiKey, `forecast/v2/daily/${encodeURIComponent(hash)}`);
  const days = (Array.isArray(data.days) ? data.days : [])
    .map(parseDay)
    .filter((d) => d.start !== null);
  return { days, expires, url: typeof data.url === 'string' ? data.url : null };
}

/** Hourly forecast of a location (24 hours on the free plan). */
export async function fetchHourly(apiKey, hash) {
  const { data, expires } = await apiGet(apiKey, `forecast/v2/hourly/${encodeURIComponent(hash)}`);
  const hours = (Array.isArray(data.hours) ? data.hours : [])
    .map(parseHour)
    .filter((h) => h.end !== null && h.temperature !== undefined);
  return { hours, expires };
}

/**
 * Texts of the weather symbol codes, `{ [id]: 'long description' }` (day
 * texts, in English: src/conditions.js maps them to the Gladys conditions).
 */
export async function fetchSymbols(apiKey) {
  const { data } = await apiGet(apiKey, 'doc/v1/forecast/symbol');
  const symbols = {};
  for (const raw of Array.isArray(data.symbols) ? data.symbols : []) {
    const id = num(raw?.id);
    const text = raw?.day?.long ?? raw?.day?.short;
    if (id !== undefined && typeof text === 'string' && text !== '') {
      symbols[id] = text;
    }
  }
  return symbols;
}
