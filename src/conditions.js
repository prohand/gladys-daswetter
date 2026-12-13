// -----------------------------------------------------------------------------
// From the DasWetter vocabulary to the Gladys one.
//
// DasWetter dates its weather with numeric symbol codes, whose texts the API
// serves in English ("Light rain with partly cloudy sky", "Thunderstorm with
// hail"...). Mapping the TEXT rather than the code keeps working if Meteored
// adds codes; when a text is not known, the hour itself (precipitation,
// clouds, temperature) gives the condition.
// -----------------------------------------------------------------------------

import { WEATHER_CONDITIONS } from '@gladysassistant/integration-sdk';

// First match wins: the most specific phenomena come first ("thunderstorm
// with snow" is not plain snow, "rain and snow" is sleet, not rain).
const TEXT_RULES = [
  [/tornado/, WEATHER_CONDITIONS.TORNADO],
  [/hurricane|cyclone/, WEATHER_CONDITIONS.HURRICANE],
  [/sand|dust storm/, WEATHER_CONDITIONS.SANDSTORM],
  [/(thunder|storm).*snow|snow.*(thunder|storm)/, WEATHER_CONDITIONS.SNOW_THUNDERSTORM],
  [/thunder|storm/, WEATHER_CONDITIONS.THUNDERSTORM],
  [/hail/, WEATHER_CONDITIONS.HAIL],
  [/freezing (rain|drizzle)/, WEATHER_CONDITIONS.FREEZING_RAIN],
  [/freezing fog/, WEATHER_CONDITIONS.FREEZING_FOG],
  [/sleet|rain and snow|snow and rain/, WEATHER_CONDITIONS.SLEET],
  [/snow|blizzard/, WEATHER_CONDITIONS.SNOW],
  [/heavy rain|torrential|downpour/, WEATHER_CONDITIONS.POURING],
  [/drizzle/, WEATHER_CONDITIONS.DRIZZLE],
  [/rain|shower/, WEATHER_CONDITIONS.RAIN],
  [/fog|mist|haze/, WEATHER_CONDITIONS.FOG],
  [/wind/, WEATHER_CONDITIONS.WIND],
  [/overcast|cloudy sky|^cloudy|very cloudy/, WEATHER_CONDITIONS.CLOUD],
  [/partly|scattered|high clouds|few clouds|cloud/, WEATHER_CONDITIONS.PARTLY_CLOUDY],
  [/clear|sunny|fair/, WEATHER_CONDITIONS.CLEAR],
];

/** Condition of a DasWetter symbol text, or `null` when the text says nothing known. */
export function conditionFromText(text) {
  if (typeof text !== 'string' || text.trim() === '') {
    return null;
  }
  const lower = text.toLowerCase();
  for (const [pattern, condition] of TEXT_RULES) {
    if (pattern.test(lower)) {
      return condition;
    }
  }
  return null;
}

/** Condition derived from the measured values of an hour (fallback). */
export function conditionFromValues({ precipitation, temperature, clouds }) {
  if (precipitation !== undefined && precipitation >= 0.1) {
    if (temperature !== undefined && temperature <= 0) {
      return WEATHER_CONDITIONS.SNOW;
    }
    return precipitation >= 4 ? WEATHER_CONDITIONS.POURING : WEATHER_CONDITIONS.RAIN;
  }
  if (clouds === undefined) {
    return WEATHER_CONDITIONS.UNKNOWN;
  }
  if (clouds >= 85) {
    return WEATHER_CONDITIONS.CLOUD;
  }
  return clouds >= 25 ? WEATHER_CONDITIONS.PARTLY_CLOUDY : WEATHER_CONDITIONS.CLEAR;
}

/**
 * Condition of a forecast entry (hour or day), from its symbol text when the
 * symbol table knows it, else from its values.
 */
export function conditionOf(entry, symbols = {}) {
  const fromText = conditionFromText(symbols[entry.symbol]);
  if (fromText) {
    return fromText;
  }
  return conditionFromValues(entry);
}

// Compass points the API uses ("N", "NE"...), plus the German "O" (Ost) some
// DasWetter feeds used for east.
// prettier-ignore
const COMPASS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

/** Degrees (0-360) of a compass direction such as "NE", or undefined. */
export function windDirectionToDegrees(direction) {
  if (typeof direction === 'number' && Number.isFinite(direction)) {
    return ((direction % 360) + 360) % 360;
  }
  if (typeof direction !== 'string') {
    return undefined;
  }
  const point = direction.trim().toUpperCase().replace(/O/g, 'E');
  const index = COMPASS.indexOf(point);
  return index === -1 ? undefined : index * 22.5;
}

// Labels of the conditions, shown by the widget and returned by the scene
// action: the user's language when known, English otherwise.
export const CONDITION_LABELS = {
  clear: { en: 'Clear', fr: 'Dégagé', de: 'Klar', es: 'Despejado' },
  'partly-cloudy': {
    en: 'Partly cloudy',
    fr: 'Partiellement nuageux',
    de: 'Teilweise bewölkt',
    es: 'Parcialmente nublado',
  },
  cloud: { en: 'Cloudy', fr: 'Nuageux', de: 'Bewölkt', es: 'Nublado' },
  fog: { en: 'Fog', fr: 'Brouillard', de: 'Nebel', es: 'Niebla' },
  drizzle: { en: 'Drizzle', fr: 'Bruine', de: 'Nieselregen', es: 'Llovizna' },
  rain: { en: 'Rain', fr: 'Pluie', de: 'Regen', es: 'Lluvia' },
  pouring: { en: 'Heavy rain', fr: 'Forte pluie', de: 'Starkregen', es: 'Lluvia fuerte' },
  sleet: { en: 'Sleet', fr: 'Pluie et neige', de: 'Schneeregen', es: 'Aguanieve' },
  hail: { en: 'Hail', fr: 'Grêle', de: 'Hagel', es: 'Granizo' },
  snow: { en: 'Snow', fr: 'Neige', de: 'Schnee', es: 'Nieve' },
  thunderstorm: { en: 'Thunderstorm', fr: 'Orage', de: 'Gewitter', es: 'Tormenta' },
  wind: { en: 'Windy', fr: 'Venteux', de: 'Windig', es: 'Ventoso' },
  'freezing-rain': {
    en: 'Freezing rain',
    fr: 'Pluie verglaçante',
    de: 'Gefrierender Regen',
    es: 'Lluvia helada',
  },
  'freezing-fog': {
    en: 'Freezing fog',
    fr: 'Brouillard givrant',
    de: 'Gefrierender Nebel',
    es: 'Niebla helada',
  },
  'snow-thunderstorm': {
    en: 'Thundersnow',
    fr: 'Orage de neige',
    de: 'Schneegewitter',
    es: 'Tormenta de nieve',
  },
  sandstorm: {
    en: 'Sandstorm',
    fr: 'Tempête de sable',
    de: 'Sandsturm',
    es: 'Tormenta de arena',
  },
  tornado: { en: 'Tornado', fr: 'Tornade', de: 'Tornado', es: 'Tornado' },
  hurricane: { en: 'Hurricane', fr: 'Ouragan', de: 'Orkan', es: 'Huracán' },
  night: { en: 'Night', fr: 'Nuit', de: 'Nacht', es: 'Noche' },
  unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
};

/** Multi-language label of a condition. */
export function conditionLabel(condition) {
  return CONDITION_LABELS[condition] ?? CONDITION_LABELS.unknown;
}
