import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, isConfigured } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values over the defaults, trimmed', () => {
  const config = normalizeConfig({ api_key: ' key ', city: 'Köln', postcode: '50667 ' });
  assert.equal(config.api_key, 'key');
  assert.equal(config.city, 'Köln');
  assert.equal(config.postcode, '50667');
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ refresh_interval: '120', rain_probability_threshold: '50' });
  assert.equal(config.refresh_interval, 120);
  assert.equal(config.rain_probability_threshold, 50);
});

test('normalizeConfig clamps the numbers to the manifest bounds', () => {
  // A 1-minute interval would burn the 50 daily requests before noon.
  assert.equal(normalizeConfig({ refresh_interval: 1 }).refresh_interval, 30);
  assert.equal(normalizeConfig({ alert_lookahead_hours: 99 }).alert_lookahead_hours, 24);
});

test('normalizeConfig falls back to the default for a missing or invalid number', () => {
  assert.equal(normalizeConfig({ refresh_interval: '' }).refresh_interval, 60);
  assert.equal(normalizeConfig({ refresh_interval: 'abc' }).refresh_interval, 60);
});

test('isConfigured needs the API key and a city or a postal code', () => {
  assert.equal(isConfigured(normalizeConfig()), false);
  assert.equal(isConfigured(normalizeConfig({ api_key: 'k' })), false);
  assert.equal(isConfigured(normalizeConfig({ api_key: 'k', city: 'Berlin' })), true);
  assert.equal(isConfigured(normalizeConfig({ api_key: 'k', postcode: '10115' })), true);
});
