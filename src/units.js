// -----------------------------------------------------------------------------
// Unit conversions. DasWetter answers in °C, km/h, mm and hPa; Gladys asks for
// the unit system of the user: 'metric' (°C, m/s, hPa, mm) or 'us' (°F, mph,
// in). Pressure stays in hPa: the Gladys weather contract names no other unit.
// -----------------------------------------------------------------------------

const KMH_PER_MPH = 1.609344;
const MM_PER_INCH = 25.4;

/** Round to `decimals` decimals; undefined stays undefined. */
export function round(value, decimals = 1) {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return undefined;
  }
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function temperature(celsius, units) {
  if (celsius === undefined) {
    return undefined;
  }
  return round(units === 'us' ? (celsius * 9) / 5 + 32 : celsius);
}

/** Wind speed for the Gladys weather contract: m/s (metric) or mph (us). */
export function windSpeed(kmh, units) {
  if (kmh === undefined) {
    return undefined;
  }
  return round(units === 'us' ? kmh / KMH_PER_MPH : kmh / 3.6);
}

/** Wind speed as people read it: km/h (metric) or mph (us). */
export function displayWindSpeed(kmh, units) {
  if (kmh === undefined) {
    return undefined;
  }
  return Math.round(units === 'us' ? kmh / KMH_PER_MPH : kmh);
}

export function precipitation(mm, units) {
  if (mm === undefined) {
    return undefined;
  }
  return round(units === 'us' ? mm / MM_PER_INCH : mm, units === 'us' ? 2 : 1);
}

export function temperatureUnit(units) {
  return units === 'us' ? '°F' : '°C';
}

export function windUnit(units) {
  return units === 'us' ? 'mph' : 'km/h';
}
