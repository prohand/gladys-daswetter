// -----------------------------------------------------------------------------
// The Gladys weather provider (manifest `type: "weather"`).
//
// Gladys asks for the weather through `onWeatherGet` (dashboard weather
// widget, chat assistant, weather scene actions and triggers) and expects its
// pivot format: current conditions, up to 24 hours and 8 days, in the unit
// system of the user. The answer is built from the cached forecast
// (src/forecast.js): asking often costs no API request.
//
// The coordinates Gladys sends (those of the house) are not used: DasWetter
// forecasts for a named place, the one the user configured.
// -----------------------------------------------------------------------------

import { conditionOf } from './conditions.js';
import { hourAt, upcomingHours } from './forecast.js';
import * as units from './units.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

// Drop the keys whose value the provider lacks: the core wants finite numbers.
function compact(object) {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined && value !== null),
  );
}

function iso(time) {
  return time === null || time === undefined ? undefined : new Date(time).toISOString();
}

function hourPayload(hour, symbols, system) {
  return compact({
    datetime: iso(hour.start),
    temperature: units.temperature(hour.temperature, system),
    weather: conditionOf(hour, symbols),
    apparent_temperature: units.temperature(hour.feelsLike, system),
    humidity: hour.humidity,
    pressure: hour.pressure,
    wind_speed: units.windSpeed(hour.windSpeed, system),
    wind_direction: hour.windDirection,
    wind_gust: units.windSpeed(hour.windGust, system),
    cloud_cover: hour.clouds,
    precipitation: units.precipitation(hour.precipitation, system),
    precipitation_probability: hour.precipitationProbability,
    uv_index: hour.uvIndex,
    is_day: !hour.night,
  });
}

function dayPayload(day, symbols, system) {
  const weather = conditionOf(day, symbols);
  return compact({
    datetime: iso(day.start),
    temperature_min: units.temperature(day.temperatureMin, system),
    temperature_max: units.temperature(day.temperatureMax, system),
    weather: weather === 'unknown' ? undefined : weather,
    humidity: day.humidity,
    wind_speed: units.windSpeed(day.windSpeed, system),
    wind_direction: day.windDirection,
    wind_gust: units.windSpeed(day.windGust, system),
    precipitation: units.precipitation(day.precipitation, system),
    precipitation_probability: day.precipitationProbability,
    uv_index: day.uvIndex,
    sunrise: iso(day.sunrise),
    sunset: iso(day.sunset),
  });
}

/**
 * Build the pivot weather payload from a forecast snapshot.
 * @param {ReturnType<import('./forecast.js').ForecastService['snapshot']>} snapshot
 * @param {{ units?: 'metric' | 'us', now: number }} options
 */
export function buildWeatherPayload(snapshot, { units: system = 'metric', now }) {
  const { hours, days, symbols } = snapshot;
  const upcoming = upcomingHours(hours, now);
  // The hour covering now; past the end of the hourly forecast (late at
  // night, before the next download), the last known hour.
  const current = hourAt(hours, now) ?? upcoming[0] ?? hours.at(-1);
  if (!current) {
    throw new Error('No DasWetter forecast available yet');
  }
  const today = days.find((d) => d.start <= now && now < d.start + DAY_MS);

  return compact({
    ...hourPayload(current, symbols, system),
    datetime: new Date(now).toISOString(),
    sunrise: iso(today?.sunrise),
    sunset: iso(today?.sunset),
    hours: upcoming.map((hour) => hourPayload(hour, symbols, system)),
    days: days
      .filter((d) => d.start + DAY_MS > now && d.temperatureMin !== undefined)
      .filter((d) => d.temperatureMax !== undefined)
      .slice(0, 8)
      .map((day) => dayPayload(day, symbols, system)),
  });
}
