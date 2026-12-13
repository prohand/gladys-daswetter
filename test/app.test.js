import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../src/app.js';
import { CONFIG, HOUR_MS, MIDNIGHT, clock, memoryStore, mockApi, rawHours } from './helpers.js';

async function start(t, { config = CONFIG, api } = {}) {
  const gladys = createFakeGladys({ config });
  const now = clock();
  const app = createApp(gladys, { store: memoryStore(), now });
  t.after(() => app.stop());
  await gladys.connect();
  return { gladys, app, now, api };
}

test('on connection the forecast is downloaded and the status set to connected', async (t) => {
  const api = mockApi(t);
  const { gladys } = await start(t);
  assert.equal(api.count('hourly'), 1);
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.deepEqual(gladys.fake.widgetRefreshes.slice(-1), ['forecast']);
});

test('an unconfigured integration says what to fill in, without calling the API', async (t) => {
  const api = mockApi(t);
  const { gladys } = await start(t, { config: {} });
  assert.equal(api.calls.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /API key and the city/);
  assert.ok(gladys.fake.connectionStatus.message.de, 'the status speaks German too');
});

test('a refused API key shows in the connection status', async (t) => {
  const api = mockApi(t);
  api.routes.postalcode = () => ({ status: 401 });
  const { gladys } = await start(t);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /refuse la clé/);
});

test('Gladys gets the weather from the cache, in the unit system it asks', async (t) => {
  const api = mockApi(t);
  const { gladys } = await start(t);
  const metric = await gladys.fake.weatherGet({
    latitude: 52.5,
    longitude: 13.4,
    language: 'en',
    units: 'metric',
  });
  assert.equal(metric.success, true);
  assert.equal(metric.data.weather.temperature, 8.5);
  const us = await gladys.fake.weatherGet({
    latitude: 52.5,
    longitude: 13.4,
    language: 'en',
    units: 'us',
  });
  assert.equal(us.data.weather.temperature, 47.3);
  assert.equal(api.count('hourly'), 1, 'served from the cache');
});

test('the weather request fails when DasWetter cannot answer, so Gladys falls back', async (t) => {
  const api = mockApi(t);
  api.routes.postalcode = () => ({ status: 429 });
  const { gladys } = await start(t);
  const ack = await gladys.fake.weatherGet({
    latitude: 0,
    longitude: 0,
    language: 'en',
    units: 'metric',
  });
  assert.equal(ack.success, false);
});

test('the test_connection action names the place found and the requests spent', async (t) => {
  mockApi(t);
  const { gladys, now } = await start(t);
  now.advance(10 * 60_000);
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(
    ack.data.message.en,
    /^Connected: Berlin, Deutschland\. Now 8\.5 °C, Partly cloudy\. 6 DasWetter requests today/,
  );
  for (const language of ['fr', 'de', 'es']) {
    assert.ok(ack.data.message[language], `the message speaks ${language}`);
  }
});

test('the scene actions and the widget are registered', async (t) => {
  mockApi(t);
  const { gladys } = await start(t);
  const scene = await gladys.fake.sceneAction('get_forecast', { day: '2' });
  assert.equal(scene.success, true);
  assert.equal(scene.data.outputs.condition, 'thunderstorm');
  const widget = await gladys.fake.widgetGet('forecast', {
    settings: {},
    language: 'en',
    units: 'metric',
  });
  assert.equal(widget.success, true);
  const tap = await gladys.fake.widgetAction('forecast', 'refresh', {}, { settings: {} });
  assert.equal(tap.success, true);
});

test('the tick fires weather_expected when rain enters the look-ahead window', async (t) => {
  const api = mockApi(t);
  const { gladys, app, now } = await start(t);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first look is a baseline');

  // The next download forecasts rain from 11:00.
  const rainy = rawHours(MIDNIGHT, {
    11: { symbol: { value: 6, night: false }, precipitation: { total: 3, probability: 90 } },
  });
  api.routes.hourly = () => ({ body: { ok: true, data: { hours: rainy } } });
  now.advance(HOUR_MS);
  await app.tick();
  assert.equal(gladys.fake.sceneEvents.length, 1);
  const [event] = gladys.fake.sceneEvents;
  assert.equal(event.key, 'weather_expected');
  assert.equal(event.data.phenomenon, 'rain');

  now.advance(5 * 60_000);
  await app.tick();
  assert.equal(gladys.fake.sceneEvents.length, 1, 'no second event while it stays expected');
});

test('a new place in the configuration downloads its forecast at once', async (t) => {
  const api = mockApi(t);
  const { gladys } = await start(t);
  await gladys.fake.configUpdated({ ...CONFIG, region: 'New Hampshire' });
  assert.equal(api.count('hourly'), 2);
  assert.ok(
    api.calls.at(-1).url.includes('hash-berlin-us') ||
      api.calls.at(-2).url.includes('hash-berlin-us'),
  );
});

test('the tick runs every 5 minutes once connected, and stops on disconnection', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const api = mockApi(t);
  const { gladys, now } = await start(t);
  now.advance(HOUR_MS);
  t.mock.timers.tick(5 * 60_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(api.count('hourly'), 2);
  await gladys.disconnect();
  now.advance(HOUR_MS);
  t.mock.timers.tick(5 * 60_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(api.count('hourly'), 2);
});
