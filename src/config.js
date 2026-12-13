// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of
// `gladys-assistant-integration.json`; the SDK fetches it (`gladys.getConfig()`)
// and notifies every change (`gladys.onConfigUpdated()`). This module provides
// the defaults and normalizes the received object, so the rest of the code
// never deals with `undefined` or numbers typed as strings.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  api_key: '',
  city: '',
  postcode: '',
  region: '',
  // Minutes between two downloads of the hourly forecast. The free DasWetter
  // (Meteored) plan allows 50 requests a day: one hourly and one daily
  // download every hour stays around 32 a day (the daily forecast is
  // downloaded three times less often, see src/forecast.js).
  refresh_interval: 60,
  // How far ahead the "weather expected" scene trigger looks, in hours.
  alert_lookahead_hours: 3,
  // Precipitation probability (%) from which an hour counts as rainy.
  rain_probability_threshold: 60,
};

// Bounds of the numeric fields, mirroring the manifest `min`/`max`: a value
// outside them (an old config, a hand-edited one) is clamped instead of
// burning the daily request quota.
const BOUNDS = {
  refresh_interval: [30, 720],
  alert_lookahead_hours: [1, 24],
  rain_probability_threshold: [1, 100],
};

function toNumber(value, key) {
  const number = Number(value);
  if (value === undefined || value === null || value === '' || !Number.isFinite(number)) {
    return DEFAULT_CONFIG[key];
  }
  const [min, max] = BOUNDS[key];
  return Math.min(max, Math.max(min, number));
}

function toText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    api_key: toText(raw.api_key),
    city: toText(raw.city),
    postcode: toText(raw.postcode),
    region: toText(raw.region),
    refresh_interval: toNumber(raw.refresh_interval, 'refresh_interval'),
    alert_lookahead_hours: toNumber(raw.alert_lookahead_hours, 'alert_lookahead_hours'),
    rain_probability_threshold: toNumber(
      raw.rain_probability_threshold,
      'rain_probability_threshold',
    ),
  };
}

/** True when the fields the API needs are filled in. */
export function isConfigured(config) {
  return config.api_key !== '' && (config.city !== '' || config.postcode !== '');
}
