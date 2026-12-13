import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEATHER_CONDITIONS } from '@gladysassistant/integration-sdk';
import { buildWeatherPayload } from '../src/weatherProvider.js';
import { parseDay, parseHour } from '../src/meteored.js';
import { DAY_MS, HOUR_MS, MIDNIGHT, NOW, rawDays, rawHours } from './helpers.js';

const symbols = { 1: 'Clear sky', 2: 'Partly cloudy', 6: 'Moderate rain with cloudy sky' };
const snapshot = (overrides = {}) => ({
  hours: rawHours(MIDNIGHT, { 9: { symbol: { value: 6, night: false } } }).map(parseHour),
  days: rawDays().map(parseDay),
  symbols,
  location: { name: 'Berlin' },
  ...overrides,
});

test('the current conditions are those of the hour covering now', () => {
  const payload = buildWeatherPayload(snapshot(), { units: 'metric', now: NOW });
  // 09:30 is in the 09:00-10:00 hour: 4 + 9 / 2 = 8.5 °C, rain symbol.
  assert.equal(payload.temperature, 8.5);
  assert.equal(payload.weather, WEATHER_CONDITIONS.RAIN);
  assert.equal(payload.datetime, new Date(NOW).toISOString());
  assert.equal(payload.apparent_temperature, 6.5);
  assert.equal(payload.humidity, 80);
  assert.equal(payload.pressure, 1015);
  assert.equal(payload.wind_direction, 225);
  assert.equal(payload.is_day, true);
  assert.equal(payload.sunrise, new Date(MIDNIGHT + 7 * HOUR_MS).toISOString());
});

test('metric wind speeds are in m/s, precipitation in mm', () => {
  const payload = buildWeatherPayload(snapshot(), { units: 'metric', now: NOW });
  assert.equal(payload.wind_speed, 5, '18 km/h = 5 m/s');
  assert.equal(payload.wind_gust, 10, '36 km/h = 10 m/s');
  assert.equal(payload.days[1].precipitation, 6.5);
});

test('the us unit system gets °F, mph and inches', () => {
  const payload = buildWeatherPayload(snapshot(), { units: 'us', now: NOW });
  assert.equal(payload.temperature, 47.3, '8.5 °C = 47.3 °F');
  assert.equal(payload.wind_speed, 11.2, '18 km/h = 11.2 mph');
  assert.equal(payload.days[1].precipitation, 0.26, '6.5 mm = 0.26 in');
  assert.equal(payload.days[0].temperature_max, 48.2);
});

test('the hours start with the current one, the days with today', () => {
  const payload = buildWeatherPayload(snapshot(), { units: 'metric', now: NOW });
  assert.equal(payload.hours.length, 15, '09:00 to 23:00');
  assert.equal(payload.hours[0].datetime, new Date(MIDNIGHT + 9 * HOUR_MS).toISOString());
  assert.equal(payload.hours[0].weather, 'rain');
  assert.equal(payload.hours.at(-1).is_day, false);
  assert.equal(payload.days.length, 5);
  assert.equal(payload.days[0].datetime, new Date(MIDNIGHT).toISOString());
  assert.equal(payload.days[1].weather, 'rain');
  assert.equal(payload.days[1].precipitation_probability, 80);
});

test('the payload holds only finite numbers, strings and booleans', () => {
  const payload = buildWeatherPayload(snapshot(), { units: 'metric', now: NOW });
  const check = (object, path) => {
    for (const [key, value] of Object.entries(object)) {
      if (Array.isArray(value)) {
        value.forEach((entry, i) => check(entry, `${path}.${key}[${i}]`));
      } else if (typeof value === 'number') {
        assert.ok(Number.isFinite(value), `${path}.${key} is not finite`);
      } else {
        assert.ok(['string', 'boolean'].includes(typeof value), `${path}.${key}: ${typeof value}`);
      }
    }
  };
  check(payload, 'payload');
});

test('late at night, after the last hour, the last known hour is used', () => {
  const payload = buildWeatherPayload(snapshot(), {
    units: 'metric',
    now: MIDNIGHT + DAY_MS + 10 * 60_000,
  });
  assert.equal(payload.temperature, 15.5);
  assert.deepEqual(payload.hours, []);
  assert.equal(payload.days[0].datetime, new Date(MIDNIGHT + DAY_MS).toISOString());
});

test('without any hourly forecast, it throws so Gladys tries another provider', () => {
  assert.throws(
    () => buildWeatherPayload(snapshot({ hours: [] }), { now: NOW }),
    /No DasWetter forecast/,
  );
});
