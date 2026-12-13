// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (`actions` field
// of the manifest). The resolved message is shown under the button; a thrown
// error shows its message instead.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { conditionLabel, conditionOf } from './conditions.js';
import { hourAt } from './forecast.js';
import { userError } from './messages.js';
import { round } from './units.js';

const logger = createLogger({ name: 'actions' });

export const FREE_PLAN_DAILY_REQUESTS = 50;

/** "Berlin, Deutschland": the name, then the region and country not already in it. */
export function placeName(location) {
  if (!location) {
    return '';
  }
  const parts = [];
  for (const part of [location.name, location.description, location.country]) {
    if (part && !parts.some((p) => p.toLowerCase() === part.toLowerCase())) {
      parts.push(part);
    }
  }
  return parts.join(', ');
}

export const ACTIONS = {
  // Download the forecast now (at most once every 5 minutes, to spare the
  // quota) and tell which place DasWetter resolved: with a postal code shared
  // by several countries, this is where the user sees the result.
  async test_connection(ctx) {
    logger.info('Action test_connection');
    try {
      await ctx.service.refresh({ force: true });
    } catch (err) {
      throw userError(err);
    }
    const snapshot = ctx.service.snapshot();
    const place = placeName(snapshot.location);
    const hour = hourAt(snapshot.hours, ctx.now()) ?? snapshot.hours[0];
    const label = conditionLabel(hour ? conditionOf(hour, snapshot.symbols) : 'unknown');
    const temperature = hour ? `${round(hour.temperature)} °C` : '?';
    const count = ctx.service.requestsToday();
    const max = FREE_PLAN_DAILY_REQUESTS;
    return {
      en: `Connected: ${place}. Now ${temperature}, ${label.en}. ${count} DasWetter requests today (${max} a day on the free plan).`,
      fr: `Connecté : ${place}. Actuellement ${temperature}, ${label.fr}. ${count} requêtes DasWetter aujourd’hui (${max} par jour avec l’offre gratuite).`,
      de: `Verbunden: ${place}. Aktuell ${temperature}, ${label.de}. ${count} DasWetter-Anfragen heute (${max} pro Tag im kostenlosen Tarif).`,
      es: `Conectado: ${place}. Ahora ${temperature}, ${label.es}. ${count} peticiones a DasWetter hoy (${max} al día en el plan gratuito).`,
    };
  },
};
