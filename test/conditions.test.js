import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEATHER_CONDITIONS } from '@gladysassistant/integration-sdk';
import {
  CONDITION_LABELS,
  conditionFromText,
  conditionFromValues,
  conditionOf,
  windDirectionToDegrees,
} from '../src/conditions.js';

test('the DasWetter symbol texts map to the Gladys conditions', () => {
  const cases = {
    'Clear sky': WEATHER_CONDITIONS.CLEAR,
    'High clouds': WEATHER_CONDITIONS.PARTLY_CLOUDY,
    'Partly cloudy': WEATHER_CONDITIONS.PARTLY_CLOUDY,
    Overcast: WEATHER_CONDITIONS.CLOUD,
    Mist: WEATHER_CONDITIONS.FOG,
    'Light rain with partly cloudy sky': WEATHER_CONDITIONS.RAIN,
    'Heavy rain with cloudy sky': WEATHER_CONDITIONS.POURING,
    'Freezing rain': WEATHER_CONDITIONS.FREEZING_RAIN,
    'Rain and snow with cloudy sky': WEATHER_CONDITIONS.SLEET,
    'Snow with partly cloudy sky': WEATHER_CONDITIONS.SNOW,
    Blizzard: WEATHER_CONDITIONS.SNOW,
    'Dry thunderstorm with cloudy sky': WEATHER_CONDITIONS.THUNDERSTORM,
    'Thunderstorm with hail and cloudy sky': WEATHER_CONDITIONS.THUNDERSTORM,
    'Thunderstorm with snow': WEATHER_CONDITIONS.SNOW_THUNDERSTORM,
    'Hail with partly cloudy sky': WEATHER_CONDITIONS.HAIL,
  };
  for (const [text, condition] of Object.entries(cases)) {
    assert.equal(conditionFromText(text), condition, text);
  }
});

test('an unknown or missing text gives no condition', () => {
  assert.equal(conditionFromText('Something new'), null);
  assert.equal(conditionFromText(undefined), null);
});

test('without a known text, the values of the hour give the condition', () => {
  assert.equal(conditionFromValues({ precipitation: 1, temperature: 5 }), 'rain');
  assert.equal(conditionFromValues({ precipitation: 6, temperature: 5 }), 'pouring');
  assert.equal(conditionFromValues({ precipitation: 1, temperature: -2 }), 'snow');
  assert.equal(conditionFromValues({ precipitation: 0, clouds: 90 }), 'cloud');
  assert.equal(conditionFromValues({ precipitation: 0, clouds: 40 }), 'partly-cloudy');
  assert.equal(conditionFromValues({ precipitation: 0, clouds: 5 }), 'clear');
  assert.equal(conditionFromValues({}), 'unknown');
  assert.equal(conditionOf({ symbol: 99, clouds: 5 }, { 1: 'Clear sky' }), 'clear');
});

test('compass directions become degrees, the German "O" included', () => {
  assert.equal(windDirectionToDegrees('N'), 0);
  assert.equal(windDirectionToDegrees('E'), 90);
  assert.equal(windDirectionToDegrees('NO'), 45);
  assert.equal(windDirectionToDegrees('sw'), 225);
  assert.equal(windDirectionToDegrees('NNW'), 337.5);
  assert.equal(windDirectionToDegrees(370), 10);
  assert.equal(windDirectionToDegrees('?'), undefined);
  assert.equal(windDirectionToDegrees(''), undefined);
});

test('every Gladys condition has a label in the four languages', () => {
  for (const condition of Object.values(WEATHER_CONDITIONS)) {
    const label = CONDITION_LABELS[condition];
    assert.ok(label, `no label for ${condition}`);
    for (const language of ['en', 'fr', 'de', 'es']) {
      assert.ok(label[language], `${condition}: no ${language} label`);
    }
  }
});
