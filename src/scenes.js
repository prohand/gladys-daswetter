// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by src/app.js with
// `gladys.onSceneAction(key, ...)`.
//
// `fields` arrive resolved and validated by the core; the handler resolves
// the declared `outputs` (scalars), readable by the following actions of the
// scene. Throwing fails this action only: the scene logs it and continues.
// Never fire a scene event from here: a scene bound to it would loop.
//
// The outputs are in metric units (°C, mm, km/h, %), the units of DasWetter:
// a scene action does not know the unit system of the user.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { conditionOf } from './conditions.js';
import { dayAt } from './forecast.js';
import { userError } from './messages.js';
import { placeName } from './actions.js';
import { round } from './units.js';

const logger = createLogger({ name: 'scenes' });

export const GET_FORECAST_ACTION = 'get_forecast';
export const REFRESH_FORECAST_ACTION = 'refresh_forecast';

// The free plan forecasts 5 days: today and the 4 next ones.
export const FORECAST_DAYS = ['0', '1', '2', '3', '4'];

export const SCENE_ACTIONS = {
  // The forecast of one day, to gate a scene on it ("no watering when rain is
  // likely today", "close the shutters when tomorrow is hot").
  async [GET_FORECAST_ACTION](ctx, { fields }) {
    const offset = Number(fields.day ?? 0);
    logger.info(`Scene action ${GET_FORECAST_ACTION} <- day +${offset}`);
    let snapshot;
    try {
      snapshot = await ctx.service.getForecast();
    } catch (err) {
      throw userError(err);
    }
    const day = dayAt(snapshot.days, offset, ctx.now());
    if (!day) {
      throw new Error(`DasWetter has no forecast for day +${offset} yet`);
    }
    return {
      condition: conditionOf(day, snapshot.symbols),
      description: snapshot.symbols[day.symbol] ?? '',
      temperature_min: round(day.temperatureMin) ?? null,
      temperature_max: round(day.temperatureMax) ?? null,
      precipitation: round(day.precipitation) ?? null,
      precipitation_probability: day.precipitationProbability ?? null,
      wind_speed: round(day.windSpeed) ?? null,
      wind_gust: round(day.windGust) ?? null,
      uv_index: day.uvIndex ?? null,
      location: placeName(snapshot.location),
    };
  },

  // Download the forecast now instead of at the next interval, e.g. before a
  // morning routine. At most once every 5 minutes, to spare the daily quota.
  async [REFRESH_FORECAST_ACTION](ctx) {
    logger.info(`Scene action ${REFRESH_FORECAST_ACTION}`);
    let result;
    try {
      result = await ctx.service.refresh({ force: true });
    } catch (err) {
      throw userError(err);
    }
    const snapshot = ctx.service.snapshot();
    if (result.refreshed) {
      ctx.onForecastRefreshed?.();
    }
    return {
      refreshed: result.refreshed,
      updated_at: snapshot.updatedAt ? new Date(snapshot.updatedAt).toISOString() : '',
      location: placeName(snapshot.location),
    };
  },
};
