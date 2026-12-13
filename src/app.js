// -----------------------------------------------------------------------------
// Wiring of the integration on a Gladys client (a real `GladysIntegration` in
// index.js, the SDK's fake Gladys in the tests).
//
// DasWetter is a weather provider (manifest `type: "weather"`): no devices,
// Gladys asks for the weather through `onWeatherGet`. On top of it:
//   - a tick every 5 minutes keeps the forecast fresh (within the quota rules
//     of src/forecast.js), fires the `weather_expected` scene trigger and
//     nudges the dashboard widget after each download;
//   - the Configuration screen action, the scene actions and the widget read
//     the same cached forecast.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ACTIONS } from './actions.js';
import { AlertTracker } from './alerts.js';
import { isConfigured, normalizeConfig } from './config.js';
import { ForecastService, NotConfiguredError } from './forecast.js';
import { describeError, userError } from './messages.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';
import { buildWeatherPayload } from './weatherProvider.js';

const logger = createLogger({ name: 'daswetter' });

export const TICK_MS = 5 * 60_000;

/**
 * Register every handler on `gladys` (before `connect()`).
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ store: ReturnType<import('./store.js').createStore>, now?: () => number }} options
 */
export function createApp(gladys, { store, now = Date.now }) {
  const service = new ForecastService({ store, now });
  const tracker = new AlertTracker();
  let timer = null;
  let lastStatus = null;

  // What every handler receives.
  const ctx = {
    gladys,
    service,
    now,
    onForecastRefreshed: () => refreshWidgets(gladys),
  };

  // The status of the Configuration screen, sent only when it changes.
  async function setStatus(connected, message) {
    const key = JSON.stringify([connected, message?.en ?? null]);
    if (key === lastStatus) {
      return;
    }
    lastStatus = key;
    await gladys.setConnectionStatus(connected, message).catch((err) => {
      lastStatus = null;
      logger.warn(`Connection status not sent: ${err.message}`);
    });
  }

  async function publishEvents(snapshot) {
    for (const event of tracker.evaluate(snapshot, { now: now(), config: service.config })) {
      logger.info(`Scene event ${event.key}: ${event.data.phenomenon} at ${event.data.starts_at}`);
      try {
        await gladys.publishSceneEvent(event.key, event.data);
      } catch (err) {
        logger.error(`Scene event ${event.key} not published`, err);
      }
    }
  }

  /** Refresh the forecast when due, then fire the triggers and update the status. */
  async function tick() {
    if (!isConfigured(service.config)) {
      await setStatus(false, describeError(new NotConfiguredError()));
      return;
    }
    let error = null;
    try {
      const { refreshed } = await service.refresh();
      if (refreshed) {
        refreshWidgets(gladys);
      }
    } catch (err) {
      error = err;
      logger.warn(`Forecast refresh failed: ${err.message}`);
    }
    const snapshot = service.snapshot();
    if (snapshot.hours.length > 0) {
      await publishEvents(snapshot);
    }
    await setStatus(error === null, error === null ? undefined : describeError(error));
  }

  function start() {
    stop();
    timer = setInterval(() => {
      tick().catch((err) => logger.error('Tick failed', err));
    }, TICK_MS);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  async function applyConfig(raw) {
    if (service.configure(normalizeConfig(raw))) {
      // Another place: what was expected at the previous one means nothing.
      tracker.reset();
    }
  }

  // --- Weather provider ------------------------------------------------------
  // Awaited under 15 s by Gladys. Throwing makes Gladys fall back to its next
  // weather provider.
  gladys.onWeatherGet(async ({ units }) => {
    let snapshot;
    try {
      snapshot = await service.getForecast();
    } catch (err) {
      throw userError(err);
    }
    return buildWeatherPayload(snapshot, { units, now: now() });
  });

  // --- Configuration screen actions ------------------------------------------
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(ctx, { fields }));
  }

  // --- Scene actions ---------------------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(ctx, { fields }));
  }

  // --- Dashboard widgets -----------------------------------------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(ctx, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
      widget.action(ctx, { actionKey, params, settings }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('Configuration updated');
    await applyConfig(newConfig);
    await tick();
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle --------------------------------------------------
  gladys.on('connected', async () => {
    try {
      await applyConfig(await gladys.getConfig());
      // The status Gladys shows may be stale after a reconnection: send it again.
      lastStatus = null;
      await tick();
      refreshWidgets(gladys);
      start();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
    }
  });

  gladys.on('disconnected', stop);

  return { service, tracker, tick, stop, ctx };
}
