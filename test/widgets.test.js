import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { ForecastService } from '../src/forecast.js';
import { FORECAST_WIDGET, WIDGETS, WIDGET_ACTIONS, refreshWidgets } from '../src/widgets.js';
import { CONFIG, clock, memoryStore, mockApi } from './helpers.js';

const widget = WIDGETS[FORECAST_WIDGET];

function context(config = CONFIG) {
  const now = clock();
  const service = new ForecastService({ store: memoryStore(), now });
  service.configure(normalizeConfig(config));
  return { service, now };
}

const get = (ctx, request = {}) =>
  widget.get(ctx, { settings: {}, language: 'en', units: 'metric', ...request });

test('the forecast content is rendered exactly as sent, in every language and unit system', async (t) => {
  mockApi(t);
  const ctx = context();
  for (const language of ['en', 'fr', 'de', 'es', 'it']) {
    for (const units of ['metric', 'us']) {
      // [] = nothing the core would drop, truncate or trim to the content budget.
      assert.deepEqual(
        validateWidgetContent(await get(ctx, { language, units })),
        [],
        `${language}/${units}`,
      );
    }
  }
});

test('the content shows the current values, the next hours and the 5 days', async (t) => {
  mockApi(t);
  const content = await get(context());
  const byType = (type) => content.components.filter((c) => c.type === type);
  const [temperature, rain, wind] = byType('value');
  assert.equal(temperature.value, 8.5);
  assert.equal(temperature.unit, '°C');
  assert.equal(rain.value, 10);
  assert.equal(wind.value, 18);
  assert.equal(wind.unit, 'km/h');
  assert.equal(byType('chart')[0].series[0].points.length, 15);
  const [status] = byType('status');
  assert.equal(status.items.length, 5);
  assert.equal(status.items[1].value, '3° / 10° · 80 %');
  assert.equal(status.items[1].icon, 'cloud-rain');
  assert.equal(status.items[1].color, 'info', 'rain above the threshold');
  assert.equal(status.items[2].color, 'warning', 'thunderstorm');
  assert.match(byType('text')[0].text, /^Berlin, Deutschland · Partly cloudy$/);
  const buttons = byType('button');
  assert.equal(buttons[0].action.key, WIDGET_ACTIONS.REFRESH);
  assert.match(buttons[1].link.url, /^https:\/\/www\.daswetter\.com\//);
});

test('the days are labelled in the language of the user', async (t) => {
  mockApi(t);
  const content = await get(context(), { language: 'de' });
  const [status] = content.components.filter((c) => c.type === 'status');
  assert.equal(status.items[0].label, 'Mo., 14.');
});

test('the us unit system gets °F and mph', async (t) => {
  mockApi(t);
  const content = await get(context(), { units: 'us' });
  const [temperature, , wind] = content.components.filter((c) => c.type === 'value');
  assert.equal(temperature.unit, '°F');
  assert.equal(wind.unit, 'mph');
  assert.equal(wind.value, 11);
});

test('an unconfigured integration shows how to configure it', async (t) => {
  const api = mockApi(t);
  const content = await get(context({}), { language: 'fr' });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[1].text, /clé d’API/);
  assert.equal(api.calls.length, 0);
});

test('an API error is shown in the widget', async (t) => {
  const api = mockApi(t);
  api.routes.postalcode = () => ({ status: 401 });
  const content = await get(context());
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[1].text, /refused the API key/);
});

test('the refresh button answers a short toast', async (t) => {
  const api = mockApi(t);
  const ctx = context();
  await get(ctx);
  ctx.now.advance(6 * 60_000);
  const toast = await widget.action(ctx, { actionKey: WIDGET_ACTIONS.REFRESH, params: {} });
  assert.equal(toast.en, 'Forecast refreshed.');
  assert.equal(api.count('hourly'), 2);
  const again = await widget.action(ctx, { actionKey: WIDGET_ACTIONS.REFRESH, params: {} });
  assert.match(again.en, /Already up to date/);
  for (const message of [toast, again]) {
    for (const language of ['en', 'fr', 'de', 'es']) {
      assert.ok(message[language].length <= 200, 'toasts are capped at 200 characters');
    }
  }
});

test('an unknown widget action fails, so the user sees the error', async () => {
  await assert.rejects(
    widget.action(context(), { actionKey: 'unknown', params: {} }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
