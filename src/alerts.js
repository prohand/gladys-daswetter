// -----------------------------------------------------------------------------
// Scene trigger `weather_expected`: rain, snow, a thunderstorm or frost is
// forecast within the next hours.
//
// The integration looks at the hourly forecast every few minutes (index.js
// ticks), within the `alert_lookahead_hours` window of the config. One event
// is fired per TRANSITION: when a phenomenon appears in the window, never
// again while it stays there; once it has left the window, a new appearance
// fires again. The first look after a (re)start only records what is
// expected: a restart never repeats an event a scene already received.
// -----------------------------------------------------------------------------

import { WEATHER_CONDITIONS } from '@gladysassistant/integration-sdk';
import { conditionOf } from './conditions.js';
import { round } from './units.js';

export const WEATHER_EXPECTED_TRIGGER = 'weather_expected';

export const PHENOMENA = {
  RAIN: 'rain',
  SNOW: 'snow',
  THUNDERSTORM: 'thunderstorm',
  FROST: 'frost',
};

const HOUR_MS = 3_600_000;

const RAINY = new Set([
  WEATHER_CONDITIONS.DRIZZLE,
  WEATHER_CONDITIONS.RAIN,
  WEATHER_CONDITIONS.POURING,
  WEATHER_CONDITIONS.FREEZING_RAIN,
  WEATHER_CONDITIONS.SLEET,
  WEATHER_CONDITIONS.HAIL,
]);
const SNOWY = new Set([
  WEATHER_CONDITIONS.SNOW,
  WEATHER_CONDITIONS.SLEET,
  WEATHER_CONDITIONS.SNOW_THUNDERSTORM,
]);
const STORMY = new Set([WEATHER_CONDITIONS.THUNDERSTORM, WEATHER_CONDITIONS.SNOW_THUNDERSTORM]);

/** The phenomena one forecast hour carries. */
export function phenomenaOf(hour, symbols, { rainProbabilityThreshold }) {
  const condition = conditionOf(hour, symbols);
  const found = [];
  // Precipitation counts once its probability reaches the user's threshold
  // (an hour without probability is judged on its symbol and amount alone).
  const likely =
    hour.precipitationProbability === undefined ||
    hour.precipitationProbability >= rainProbabilityThreshold;
  const wet = (hour.precipitation ?? 0) > 0;
  const freezing = hour.temperature !== undefined && hour.temperature <= 0;
  if (likely && (RAINY.has(condition) || (wet && !freezing && !SNOWY.has(condition)))) {
    found.push(PHENOMENA.RAIN);
  }
  if (likely && (SNOWY.has(condition) || (wet && freezing))) {
    found.push(PHENOMENA.SNOW);
  }
  if (STORMY.has(condition)) {
    found.push(PHENOMENA.THUNDERSTORM);
  }
  if (freezing) {
    found.push(PHENOMENA.FROST);
  }
  return found;
}

/**
 * The first hour of each phenomenon expected between `now` and
 * `now + lookaheadHours`, as a Map phenomenon -> hour.
 */
export function expectedPhenomena(
  hours,
  symbols,
  { now, lookaheadHours, rainProbabilityThreshold },
) {
  const horizon = now + lookaheadHours * HOUR_MS;
  const expected = new Map();
  for (const hour of hours) {
    if (hour.end <= now || hour.start >= horizon) {
      continue;
    }
    for (const phenomenon of phenomenaOf(hour, symbols, { rainProbabilityThreshold })) {
      if (!expected.has(phenomenon)) {
        expected.set(phenomenon, hour);
      }
    }
  }
  return expected;
}

/** The flat `data` of a `weather_expected` event (keys declared in the manifest). */
export function eventData(phenomenon, hour, { now, location }) {
  return {
    phenomenon,
    starts_at: new Date(Math.max(hour.start, now)).toISOString(),
    in_hours: Math.max(0, Math.round((hour.start - now) / HOUR_MS)),
    probability: hour.precipitationProbability ?? null,
    temperature: round(hour.temperature) ?? null,
    precipitation: round(hour.precipitation) ?? null,
    location: location?.name ?? null,
  };
}

/** Remembers what was expected at the previous look, to fire on transitions only. */
export class AlertTracker {
  constructor() {
    this.previous = null; // null = no look yet since the start
  }

  /** Forget the previous look (another location was configured). */
  reset() {
    this.previous = null;
  }

  /**
   * Look at the forecast; resolve the events to fire (`{ key, data }`).
   * @param {ReturnType<import('./forecast.js').ForecastService['snapshot']>} snapshot
   */
  evaluate(snapshot, { now, config }) {
    const expected = expectedPhenomena(snapshot.hours, snapshot.symbols, {
      now,
      lookaheadHours: config.alert_lookahead_hours,
      rainProbabilityThreshold: config.rain_probability_threshold,
    });
    const firstLook = this.previous === null;
    const previous = this.previous ?? new Set();
    this.previous = new Set(expected.keys());
    if (firstLook) {
      return [];
    }
    const events = [];
    for (const [phenomenon, hour] of expected) {
      if (!previous.has(phenomenon)) {
        events.push({
          key: WEATHER_EXPECTED_TRIGGER,
          data: eventData(phenomenon, hour, { now, location: snapshot.location }),
        });
      }
    }
    return events;
  }
}
