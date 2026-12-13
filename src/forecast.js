// -----------------------------------------------------------------------------
// The forecast of the configured location, cached under the quota.
//
// The free DasWetter (Meteored) plan allows 50 requests a day, 20 of them
// searches. Gladys may ask for the weather far more often (dashboard, chat,
// its 30-minute alert check), so every consumer reads this cache and only the
// rules below decide when the API is called:
//   - the hourly forecast is downloaded again once `refresh_interval` minutes
//     have passed AND the server's own `expiracion` date is reached;
//   - the daily forecast, which moves slowly, three times less often (3 h
//     minimum);
//   - either is downloaded earlier when it holds nothing ahead any more
//     (after midnight), at most every 30 minutes: the server may need a while
//     to publish the new day, and every early try costs quota;
//   - a forced refresh (button, scene action) never downloads twice within
//     5 minutes;
//   - after an error, the API is left alone for 5 minutes, and the last good
//     forecast keeps being served;
//   - the location is searched once, then remembered in /data (src/store.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { isConfigured, normalizeConfig } from './config.js';
import {
  MeteoredError,
  fetchDaily,
  fetchHourly,
  fetchSymbols,
  searchByPostcode,
  searchByText,
} from './meteored.js';

const logger = createLogger({ name: 'forecast' });

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const MIN_REFRESH_GAP_MS = 5 * MINUTE_MS;
export const UNCOVERED_RETRY_MS = 30 * MINUTE_MS;
export const RETRY_AFTER_ERROR_MS = 5 * MINUTE_MS;
const DAILY_INTERVAL_FACTOR = 3;
const MIN_DAILY_INTERVAL_MS = 3 * HOUR_MS;
// The symbol texts almost never change: download them again monthly.
const SYMBOLS_MAX_AGE_MS = 30 * DAY_MS;

/** The integration is not configured yet (no API key or no location). */
export class NotConfiguredError extends Error {
  constructor() {
    super('DasWetter is not configured: fill in the API key and the city');
    this.name = 'NotConfiguredError';
  }
}

/** Lower case, no accents, no surrounding spaces: "Köln " -> "koln". */
export function normalizeName(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Pick the location the user meant among the search results. A postal code
 * matches places of several countries: the city name, then the region
 * (state, department...) or the country tell them apart. Without any match,
 * the first result — the API's best one — is kept.
 */
export function pickLocation(candidates, { city = '', region = '' } = {}) {
  const wantedCity = normalizeName(city);
  const wantedRegion = normalizeName(region);
  let best = null;
  let bestScore = -1;
  for (const candidate of candidates) {
    const name = normalizeName(candidate.name);
    let score = 0;
    if (wantedCity) {
      if (name === wantedCity) {
        score += 4;
      } else if (name.startsWith(wantedCity) || wantedCity.startsWith(name)) {
        score += 2;
      }
    }
    if (wantedRegion) {
      const area = `${normalizeName(candidate.description)} ${normalizeName(candidate.country)}`;
      if (area.includes(wantedRegion)) {
        score += 3;
      }
    }
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

function locationKey(config) {
  return [config.postcode, config.city, config.region].map(normalizeName).join('|');
}

function localDay(time) {
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export class ForecastService {
  /**
   * @param {{ store: ReturnType<import('./store.js').createStore>, now?: () => number }} options
   */
  constructor({ store, now = Date.now }) {
    this.store = store;
    this.now = now;
    this.config = normalizeConfig();
    this.location = null;
    this.daily = null; // { days, expires, fetchedAt, url }
    this.hourly = null; // { hours, expires, fetchedAt }
    this.symbols = null; // { [id]: text }
    this.symbolsRetryAt = 0;
    this.lastAttemptAt = 0;
    this.lastError = null;
    this.inflight = null;
    this.requestCount = { day: '', count: 0 };
  }

  /**
   * Apply a new configuration. A change of key or location drops everything
   * learned for the previous one. Resolves `true` when the location changed.
   */
  configure(config) {
    const previous = this.config;
    this.config = config;
    const changed =
      previous.api_key !== config.api_key || locationKey(previous) !== locationKey(config);
    if (changed) {
      this.location = null;
      this.daily = null;
      this.hourly = null;
      this.lastError = null;
      this.lastAttemptAt = 0;
    }
    return changed;
  }

  /** API requests sent today (the free plan allows 50 a day). */
  requestsToday() {
    return this.requestCount.day === localDay(this.now()) ? this.requestCount.count : 0;
  }

  // Every API call goes through here, to count it against the daily quota.
  async call(fn, ...args) {
    const day = localDay(this.now());
    if (this.requestCount.day !== day) {
      this.requestCount = { day, count: 0 };
    }
    this.requestCount.count += 1;
    return fn(this.config.api_key, ...args);
  }

  async ensureLocation() {
    if (this.location) {
      return this.location;
    }
    const key = locationKey(this.config);
    const known = (await this.store.get('locations')) ?? {};
    if (known[key]?.hash) {
      this.location = known[key];
      return this.location;
    }
    const { city, postcode, region } = this.config;
    let candidates = [];
    if (postcode) {
      candidates = await this.call(searchByPostcode, postcode);
    }
    if (candidates.length === 0 && city) {
      candidates = await this.call(searchByText, city);
    }
    const location = pickLocation(candidates, { city, region });
    if (!location) {
      throw new MeteoredError(404, `No DasWetter location matches "${postcode || city}"`);
    }
    logger.info(`Location resolved: ${location.name} (${location.description})`);
    this.location = location;
    await this.store.set('locations', { ...known, [key]: location });
    return location;
  }

  async ensureSymbols() {
    const t = this.now();
    if (this.symbols && t < this.symbolsRetryAt) {
      return;
    }
    const cached = await this.store.get('symbols');
    if (cached?.texts && t - cached.fetchedAt < SYMBOLS_MAX_AGE_MS) {
      this.symbols = cached.texts;
      this.symbolsRetryAt = cached.fetchedAt + SYMBOLS_MAX_AGE_MS;
      return;
    }
    try {
      const texts = await this.call(fetchSymbols);
      this.symbols = texts;
      this.symbolsRetryAt = t + SYMBOLS_MAX_AGE_MS;
      await this.store.set('symbols', { texts, fetchedAt: t });
    } catch (err) {
      // Not fatal: the conditions are then derived from the values.
      logger.warn(`Weather symbol texts unavailable: ${err.message}`);
      this.symbols = cached?.texts ?? this.symbols ?? {};
      this.symbolsRetryAt = t + DAY_MS;
    }
  }

  hourlyInterval() {
    return this.config.refresh_interval * MINUTE_MS;
  }

  dailyInterval() {
    return Math.max(MIN_DAILY_INTERVAL_MS, DAILY_INTERVAL_FACTOR * this.hourlyInterval());
  }

  isStale(cache, interval, covers, t) {
    if (!cache) {
      return true;
    }
    const age = t - cache.fetchedAt;
    if (age >= interval && (cache.expires === null || t >= cache.expires)) {
      return true;
    }
    return !covers && age >= UNCOVERED_RETRY_MS;
  }

  /**
   * Download what is stale (everything with `force`, at most once every 5
   * minutes). Resolves `{ refreshed }`; rejects when the API fails.
   */
  refresh({ force = false } = {}) {
    if (!this.inflight) {
      this.inflight = this.doRefresh(force).finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  async doRefresh(force) {
    if (!isConfigured(this.config)) {
      throw new NotConfiguredError();
    }
    const t = this.now();
    if (!force && this.lastError && t - this.lastAttemptAt < RETRY_AFTER_ERROR_MS) {
      throw this.lastError;
    }
    const gapOk = (cache) => !cache || t - cache.fetchedAt >= MIN_REFRESH_GAP_MS;
    const needHourly = force
      ? gapOk(this.hourly)
      : this.isStale(this.hourly, this.hourlyInterval(), hasAhead(this.hourly?.hours, t, 0), t);
    const needDaily = force
      ? gapOk(this.daily)
      : this.isStale(this.daily, this.dailyInterval(), hasAhead(this.daily?.days, t, DAY_MS), t);
    if (!needHourly && !needDaily) {
      return { refreshed: false };
    }

    this.lastAttemptAt = t;
    try {
      const location = await this.ensureLocation();
      await this.ensureSymbols();
      const [hourly, daily] = await Promise.all([
        needHourly ? this.call(fetchHourly, location.hash) : null,
        needDaily ? this.call(fetchDaily, location.hash) : null,
      ]);
      if (hourly) {
        this.hourly = { ...hourly, fetchedAt: t };
      }
      if (daily) {
        this.daily = { ...daily, fetchedAt: t };
      }
      this.lastError = null;
      logger.info(
        `Forecast downloaded (${[hourly && 'hourly', daily && 'daily'].filter(Boolean).join(' + ')}), ` +
          `${this.requestsToday()} API requests today`,
      );
      return { refreshed: true };
    } catch (err) {
      this.lastError = err;
      throw err;
    }
  }

  /**
   * The forecast, refreshed when stale. When the API fails, the last good
   * forecast is served (and the error logged); without one, it rejects.
   */
  async getForecast() {
    try {
      await this.refresh();
    } catch (err) {
      if (!this.hourly) {
        throw err;
      }
      logger.warn(`Serving the cached forecast: ${err.message}`);
    }
    return this.snapshot();
  }

  snapshot() {
    return {
      location: this.location,
      hours: this.hourly?.hours ?? [],
      days: this.daily?.days ?? [],
      symbols: this.symbols ?? {},
      updatedAt: this.hourly?.fetchedAt ?? this.daily?.fetchedAt ?? null,
      url: this.daily?.url ?? null,
      error: this.lastError,
    };
  }

  currentHour(t = this.now()) {
    return hourAt(this.hourly?.hours ?? [], t);
  }

  dayAt(offset, t = this.now()) {
    return dayAt(this.daily?.days ?? [], offset, t);
  }
}

// True when `entries` (hours or days) still hold one not over at `t`.
function hasAhead(entries, t, length) {
  return (entries ?? []).some((entry) => (entry.end ?? entry.start + length) > t);
}

/** The hour of `hours` covering `t`, or null. */
export function hourAt(hours, t) {
  return hours.find((h) => h.start <= t && t < h.end) ?? null;
}

/** The day `offset` days after the one of `days` covering `t` (0 = today), or null. */
export function dayAt(days, offset, t) {
  const today = days.findIndex((d) => t < d.start + DAY_MS);
  if (today === -1 || days[today].start > t) {
    return null;
  }
  return days[today + offset] ?? null;
}

/** The hours of `hours` not over yet at `t`, the current one first. */
export function upcomingHours(hours, t, count = 24) {
  return hours.filter((h) => h.end > t).slice(0, count);
}
