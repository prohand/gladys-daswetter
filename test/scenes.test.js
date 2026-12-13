import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeConfig } from '../src/config.js';
import { ForecastService } from '../src/forecast.js';
import {
  FORECAST_DAYS,
  GET_FORECAST_ACTION,
  REFRESH_FORECAST_ACTION,
  SCENE_ACTIONS,
} from '../src/scenes.js';
import { CONFIG, clock, memoryStore, mockApi } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declarationOf = (key) => manifest.scene_actions.find((entry) => entry.key === key);
const outputKeys = (key) => declarationOf(key).outputs.map((output) => output.key);

function context(config = CONFIG) {
  const now = clock();
  const service = new ForecastService({ store: memoryStore(), now });
  service.configure(normalizeConfig(config));
  return {
    service,
    now,
    refreshed: 0,
    onForecastRefreshed() {
      this.refreshed += 1;
    },
  };
}

test('get_forecast returns the declared outputs of tomorrow', async (t) => {
  mockApi(t);
  const outputs = await SCENE_ACTIONS[GET_FORECAST_ACTION](context(), { fields: { day: '1' } });
  assert.deepEqual(outputs, {
    condition: 'rain',
    description: 'Moderate rain with cloudy sky',
    temperature_min: 3,
    temperature_max: 10,
    precipitation: 6.5,
    precipitation_probability: 80,
    wind_speed: 15,
    wind_gust: 40,
    uv_index: 2,
    location: 'Berlin, Deutschland',
  });
  assert.deepEqual(Object.keys(outputs).sort(), outputKeys(GET_FORECAST_ACTION).sort());
});

test('get_forecast defaults to today and offers the 5 days of the free plan', async (t) => {
  mockApi(t);
  const outputs = await SCENE_ACTIONS[GET_FORECAST_ACTION](context(), { fields: {} });
  assert.equal(outputs.temperature_max, 9);
  const options = declarationOf(GET_FORECAST_ACTION).fields[0].options.map((o) => o.value);
  assert.deepEqual(options, FORECAST_DAYS);
});

test('get_forecast fails this action only when the day is not forecast', async (t) => {
  mockApi(t);
  await assert.rejects(
    SCENE_ACTIONS[GET_FORECAST_ACTION](context(), { fields: { day: '7' } }),
    /no forecast for day \+7/,
  );
});

test('get_forecast explains a missing configuration', async (t) => {
  mockApi(t);
  await assert.rejects(
    SCENE_ACTIONS[GET_FORECAST_ACTION](context({}), { fields: { day: '0' } }),
    /API key and the city/,
  );
});

test('refresh_forecast downloads now, then reports it was already fresh', async (t) => {
  const api = mockApi(t);
  const ctx = context();
  const first = await SCENE_ACTIONS[REFRESH_FORECAST_ACTION](ctx, { fields: {} });
  assert.equal(first.refreshed, true);
  assert.equal(first.location, 'Berlin, Deutschland');
  assert.equal(first.updated_at, new Date(ctx.now()).toISOString());
  assert.deepEqual(Object.keys(first).sort(), outputKeys(REFRESH_FORECAST_ACTION).sort());
  assert.equal(ctx.refreshed, 1, 'the widget is nudged');

  const second = await SCENE_ACTIONS[REFRESH_FORECAST_ACTION](ctx, { fields: {} });
  assert.equal(second.refreshed, false, 'never twice within 5 minutes');
  assert.equal(api.count('hourly'), 1);
});

test('refresh_forecast explains a refused API key', async (t) => {
  const api = mockApi(t);
  api.routes.postalcode = () => ({ status: 403 });
  await assert.rejects(
    SCENE_ACTIONS[REFRESH_FORECAST_ACTION](context(), { fields: {} }),
    /refused the API key/,
  );
});
