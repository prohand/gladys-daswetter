// -----------------------------------------------------------------------------
// Dashboard widget `forecast` (manifest `widgets`), registered by src/app.js
// with `gladys.onWidgetGet` / `gladys.onWidgetAction`.
//
// The content is declarative (the core renders it with its theme, dark mode
// and translations): the current temperature, today's rain probability and
// the wind as tiles, the next hours as a chart, the days of the forecast as a
// status list, and two buttons — refresh now, open the DasWetter.com page of
// the place. It is built from the cached forecast: showing it costs no API
// request.
// -----------------------------------------------------------------------------

import { createLogger, WEATHER_CONDITIONS, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { conditionLabel, conditionOf } from './conditions.js';
import { NotConfiguredError, dayAt, hourAt, upcomingHours } from './forecast.js';
import { isConfigured } from './config.js';
import { describeError, translate, userError } from './messages.js';
import { placeName } from './actions.js';
import * as units from './units.js';
import { dateFormatter } from './dateFormatter.js';

const logger = createLogger({ name: 'widgets' });

export const FORECAST_WIDGET = 'forecast';
export const WIDGET_ACTIONS = { REFRESH: 'refresh' };

const DAY_MS = 86_400_000;
const STATUS_DAYS = 5;
const CAPTION_MAX = 80;

function truncate(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

// Feather icon of each condition, for the rows of the days.
const CONDITION_ICONS = {
  [WEATHER_CONDITIONS.CLEAR]: 'sun',
  [WEATHER_CONDITIONS.PARTLY_CLOUDY]: 'cloud',
  [WEATHER_CONDITIONS.CLOUD]: 'cloud',
  [WEATHER_CONDITIONS.FOG]: 'align-justify',
  [WEATHER_CONDITIONS.FREEZING_FOG]: 'align-justify',
  [WEATHER_CONDITIONS.DRIZZLE]: 'cloud-drizzle',
  [WEATHER_CONDITIONS.RAIN]: 'cloud-rain',
  [WEATHER_CONDITIONS.POURING]: 'cloud-rain',
  [WEATHER_CONDITIONS.FREEZING_RAIN]: 'cloud-rain',
  [WEATHER_CONDITIONS.SLEET]: 'cloud-snow',
  [WEATHER_CONDITIONS.SNOW]: 'cloud-snow',
  [WEATHER_CONDITIONS.HAIL]: 'cloud-snow',
  [WEATHER_CONDITIONS.THUNDERSTORM]: 'cloud-lightning',
  [WEATHER_CONDITIONS.SNOW_THUNDERSTORM]: 'cloud-lightning',
  [WEATHER_CONDITIONS.WIND]: 'wind',
  [WEATHER_CONDITIONS.SANDSTORM]: 'wind',
  [WEATHER_CONDITIONS.TORNADO]: 'wind',
  [WEATHER_CONDITIONS.HURRICANE]: 'wind',
};

const SEVERE = new Set([
  WEATHER_CONDITIONS.THUNDERSTORM,
  WEATHER_CONDITIONS.SNOW_THUNDERSTORM,
  WEATHER_CONDITIONS.HAIL,
  WEATHER_CONDITIONS.FREEZING_RAIN,
  WEATHER_CONDITIONS.TORNADO,
  WEATHER_CONDITIONS.HURRICANE,
]);

const TEXTS = {
  title: { en: 'DasWetter', fr: 'DasWetter', de: 'DasWetter', es: 'DasWetter' },
  now: { en: 'Now', fr: 'Maintenant', de: 'Jetzt', es: 'Ahora' },
  rainToday: { en: 'Rain today', fr: 'Pluie aujourd’hui', de: 'Regen heute', es: 'Lluvia hoy' },
  wind: { en: 'Wind', fr: 'Vent', de: 'Wind', es: 'Viento' },
  nextHours: {
    en: 'Next hours',
    fr: 'Prochaines heures',
    de: 'Nächste Stunden',
    es: 'Próximas horas',
  },
  temperature: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  refreshed: {
    en: 'Forecast refreshed.',
    fr: 'Prévisions actualisées.',
    de: 'Vorhersage aktualisiert.',
    es: 'Previsión actualizada.',
  },
  upToDate: {
    en: 'Already up to date (refreshed less than 5 minutes ago).',
    fr: 'Déjà à jour (actualisé il y a moins de 5 minutes).',
    de: 'Bereits aktuell (vor weniger als 5 Minuten aktualisiert).',
    es: 'Ya está al día (actualizado hace menos de 5 minutos).',
  },
  noForecast: {
    en: 'No forecast yet.',
    fr: 'Pas encore de prévisions.',
    de: 'Noch keine Vorhersage.',
    es: 'Aún no hay previsión.',
  },
};

function dayLabel(day, language) {
  // Noon of the day: the label stays right whatever the container time zone.
  const date = new Date(day.start + DAY_MS / 2);
  try {
    return dateFormatter(language, { weekday: 'short', day: 'numeric' }).format(date);
  } catch {
    return dateFormatter('en', { weekday: 'short', day: 'numeric' }).format(date);
  }
}

function dayRow(day, snapshot, { language, units: system, config }) {
  const condition = conditionOf(day, snapshot.symbols);
  const min = units.temperature(day.temperatureMin, system);
  const max = units.temperature(day.temperatureMax, system);
  const rainy = (day.precipitationProbability ?? 0) >= config.rain_probability_threshold;
  let color = WIDGET_COLORS.NEUTRAL;
  if (SEVERE.has(condition)) {
    color = WIDGET_COLORS.WARNING;
  } else if (rainy) {
    color = WIDGET_COLORS.INFO;
  }
  const rain =
    day.precipitationProbability === undefined ? '' : ` · ${day.precipitationProbability} %`;
  return {
    label: dayLabel(day, language),
    icon: CONDITION_ICONS[condition] ?? 'cloud',
    value: `${min}° / ${max}°${rain}`,
    color,
  };
}

function messageContent(text, language) {
  return {
    ttl_seconds: 300,
    components: [
      { type: 'text', variant: 'heading', text: translate(TEXTS.title, language) },
      { type: 'text', variant: 'body', text: translate(text, language) },
    ],
  };
}

/** The content of the `forecast` widget. */
export async function buildForecastContent(ctx, { language = 'en', units: system = 'metric' }) {
  const config = ctx.service.config;
  if (!isConfigured(config)) {
    return messageContent(describeError(new NotConfiguredError()), language);
  }
  let snapshot;
  try {
    snapshot = await ctx.service.getForecast();
  } catch (err) {
    return messageContent(describeError(err), language);
  }
  const now = ctx.now();
  const current = hourAt(snapshot.hours, now) ?? snapshot.hours.at(-1);
  if (!current) {
    return messageContent(TEXTS.noForecast, language);
  }
  const today = dayAt(snapshot.days, 0, now);
  const condition = conditionOf(current, snapshot.symbols);
  const components = [
    {
      type: 'text',
      variant: 'caption',
      text: truncate(
        `${placeName(snapshot.location)} · ${translate(conditionLabel(condition), language)}`,
        CAPTION_MAX,
      ),
    },
    {
      type: 'value',
      label: translate(TEXTS.now, language),
      icon: 'thermometer',
      value: units.temperature(current.temperature, system),
      unit: units.temperatureUnit(system),
    },
  ];
  if (today?.precipitationProbability !== undefined) {
    components.push({
      type: 'value',
      label: translate(TEXTS.rainToday, language),
      icon: 'umbrella',
      value: today.precipitationProbability,
      unit: '%',
    });
  }
  if (current.windSpeed !== undefined) {
    components.push({
      type: 'value',
      label: translate(TEXTS.wind, language),
      icon: 'wind',
      value: units.displayWindSpeed(current.windSpeed, system),
      unit: units.windUnit(system),
    });
  }
  const points = upcomingHours(snapshot.hours, now).map((hour) => ({
    t: new Date(hour.start).toISOString(),
    v: units.temperature(hour.temperature, system),
  }));
  if (points.length >= 2) {
    components.push({
      type: 'chart',
      chart_type: 'line',
      title: translate(TEXTS.nextHours, language),
      unit: units.temperatureUnit(system),
      series: [{ name: translate(TEXTS.temperature, language), points }],
    });
  }
  const days = snapshot.days.filter((d) => d.start + DAY_MS > now).slice(0, STATUS_DAYS);
  if (days.length > 0) {
    components.push({
      type: 'status',
      items: days.map((day) => dayRow(day, snapshot, { language, units: system, config })),
    });
  }
  components.push({
    type: 'button',
    label: translate(TEXTS.refresh, language),
    icon: 'refresh-cw',
    style: 'secondary',
    action: { key: WIDGET_ACTIONS.REFRESH },
  });
  if (typeof snapshot.url === 'string' && snapshot.url.startsWith('https://')) {
    components.push({
      type: 'button',
      label: 'DasWetter.com',
      icon: 'external-link',
      style: 'secondary',
      link: { url: snapshot.url },
    });
  }
  // The data moves every hour at most, and src/app.js nudges the widget
  // after each download: the TTL is only a safety net.
  return { ttl_seconds: 900, components };
}

export const WIDGETS = {
  [FORECAST_WIDGET]: {
    async get(ctx, request) {
      logger.debug(`onWidgetGet <- ${FORECAST_WIDGET}`);
      return buildForecastContent(ctx, request);
    },

    // A successful action makes the core refetch the content: no nudge needed.
    async action(ctx, { actionKey }) {
      logger.info(`onWidgetAction <- ${FORECAST_WIDGET}.${actionKey}`);
      if (actionKey !== WIDGET_ACTIONS.REFRESH) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      let result;
      try {
        result = await ctx.service.refresh({ force: true });
      } catch (err) {
        throw userError(err);
      }
      return result.refreshed ? TEXTS.refreshed : TEXTS.upToDate;
    },
  },
};

/** Ask the core to re-pull every widget now (fire-and-forget, rate-limited). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
