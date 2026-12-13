import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  AlertTracker,
  PHENOMENA,
  WEATHER_EXPECTED_TRIGGER,
  expectedPhenomena,
  phenomenaOf,
} from '../src/alerts.js';
import { normalizeConfig } from '../src/config.js';
import { parseHour } from '../src/meteored.js';
import { HOUR_MS, MIDNIGHT, NOW, rawHours } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const symbols = {
  2: 'Partly cloudy',
  6: 'Moderate rain with cloudy sky',
  9: 'Thunderstorm with partly cloudy sky',
  12: 'Snow with cloudy sky',
};
const config = normalizeConfig({ alert_lookahead_hours: 3, rain_probability_threshold: 60 });
const rain = { symbol: { value: 6, night: false }, precipitation: { total: 2, probability: 80 } };

const snapshotWith = (overrides) => ({
  hours: rawHours(MIDNIGHT, overrides).map(parseHour),
  symbols,
  location: { name: 'Berlin' },
});

test('each phenomenon is recognised in an hour', () => {
  const opts = { rainProbabilityThreshold: 60 };
  const hour = (fields) => ({ temperature: 5, precipitation: 0, ...fields });
  assert.deepEqual(phenomenaOf(hour({ symbol: 6, precipitationProbability: 80 }), symbols, opts), [
    PHENOMENA.RAIN,
  ]);
  assert.deepEqual(phenomenaOf(hour({ symbol: 9 }), symbols, opts), [PHENOMENA.THUNDERSTORM]);
  assert.deepEqual(phenomenaOf(hour({ symbol: 12, temperature: -1 }), symbols, opts), [
    PHENOMENA.SNOW,
    PHENOMENA.FROST,
  ]);
  assert.deepEqual(phenomenaOf(hour({ symbol: 2, temperature: 0 }), symbols, opts), [
    PHENOMENA.FROST,
  ]);
  // Rain below the probability threshold is not expected.
  assert.deepEqual(
    phenomenaOf(hour({ symbol: 6, precipitationProbability: 30 }), symbols, opts),
    [],
  );
  // Without a symbol text, an amount of rain with a high probability counts.
  assert.deepEqual(
    phenomenaOf(hour({ symbol: 99, precipitation: 1, precipitationProbability: 90 }), {}, opts),
    [PHENOMENA.RAIN],
  );
});

test('only the hours of the look-ahead window count', () => {
  const { hours } = snapshotWith({ 13: rain }); // 13:00-14:00, 3.5 h after 09:30
  const look = (lookaheadHours) =>
    expectedPhenomena(hours, symbols, { now: NOW, lookaheadHours, rainProbabilityThreshold: 60 });
  assert.equal(look(3).size, 0);
  assert.equal(look(4).get(PHENOMENA.RAIN).start, MIDNIGHT + 13 * HOUR_MS);
});

test('the first look after a start only records what is expected', () => {
  const tracker = new AlertTracker();
  assert.deepEqual(tracker.evaluate(snapshotWith({ 10: rain }), { now: NOW, config }), []);
});

test('one event when a phenomenon appears, none while it stays', () => {
  const tracker = new AlertTracker();
  tracker.evaluate(snapshotWith({}), { now: NOW, config });
  const events = tracker.evaluate(snapshotWith({ 11: rain }), { now: NOW, config });
  assert.equal(events.length, 1);
  assert.equal(events[0].key, WEATHER_EXPECTED_TRIGGER);
  assert.deepEqual(events[0].data, {
    phenomenon: 'rain',
    starts_at: new Date(MIDNIGHT + 11 * HOUR_MS).toISOString(),
    in_hours: 2,
    probability: 80,
    temperature: 9.5,
    precipitation: 2,
    location: 'Berlin',
  });
  assert.deepEqual(tracker.evaluate(snapshotWith({ 11: rain }), { now: NOW, config }), []);
});

test('a phenomenon that left the window fires again when it comes back', () => {
  const tracker = new AlertTracker();
  tracker.evaluate(snapshotWith({}), { now: NOW, config });
  assert.equal(tracker.evaluate(snapshotWith({ 10: rain }), { now: NOW, config }).length, 1);
  assert.equal(tracker.evaluate(snapshotWith({}), { now: NOW, config }).length, 0);
  assert.equal(tracker.evaluate(snapshotWith({ 10: rain }), { now: NOW, config }).length, 1);
});

test('reset makes the next look a baseline again', () => {
  const tracker = new AlertTracker();
  tracker.evaluate(snapshotWith({}), { now: NOW, config });
  tracker.reset();
  assert.deepEqual(tracker.evaluate(snapshotWith({ 10: rain }), { now: NOW, config }), []);
});

test('the event data only carries keys the trigger declares, as primitives', () => {
  const tracker = new AlertTracker();
  tracker.evaluate(snapshotWith({}), { now: NOW, config });
  const [{ data }] = tracker.evaluate(snapshotWith({ 10: rain }), { now: NOW, config });
  const trigger = manifest.scene_triggers.find((entry) => entry.key === WEATHER_EXPECTED_TRIGGER);
  const declared = [...trigger.fields, ...trigger.variables].map((field) => field.key);
  for (const [key, value] of Object.entries(data)) {
    assert.ok(declared.includes(key), `data.${key} is not declared, the core would drop it`);
    assert.ok(value === null || typeof value !== 'object', `data.${key} must be a primitive`);
  }
  const options = trigger.fields.find((field) => field.key === 'phenomenon').options;
  for (const phenomenon of Object.values(PHENOMENA)) {
    assert.ok(
      options.some((o) => o.value === phenomenon),
      `filter option ${phenomenon} missing`,
    );
  }
});
