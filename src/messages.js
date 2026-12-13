// -----------------------------------------------------------------------------
// Texts shown to the user, in the four languages of the manifest.
// -----------------------------------------------------------------------------

import { NotConfiguredError } from './forecast.js';

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

/** The text of a multi-language object in `language`, English otherwise. */
export function translate(texts, language) {
  const short = String(language ?? 'en')
    .slice(0, 2)
    .toLowerCase();
  return texts[short] ?? texts.en;
}

/** Why the forecast cannot be fetched, as a multi-language object. */
export function describeError(err) {
  if (err instanceof NotConfiguredError) {
    return {
      en: 'Fill in the DasWetter API key and the city in the configuration.',
      fr: 'Renseignez la clé d’API DasWetter et la ville dans la configuration.',
      de: 'Tragen Sie den DasWetter-API-Schlüssel und den Ort in der Konfiguration ein.',
      es: 'Indique la clave de API de DasWetter y la ciudad en la configuración.',
    };
  }
  if (err?.isAuthError) {
    return {
      en: 'DasWetter refused the API key: check it, and that the API is enabled on your Meteored dashboard.',
      fr: 'DasWetter refuse la clé d’API : vérifiez-la, et que l’API est activée dans votre tableau de bord Meteored.',
      de: 'DasWetter lehnt den API-Schlüssel ab: Prüfen Sie ihn und ob die API im Meteored-Dashboard aktiviert ist.',
      es: 'DasWetter rechaza la clave de API: compruébela y que la API esté activada en su panel de Meteored.',
    };
  }
  if (err?.isQuotaError) {
    return {
      en: 'Daily DasWetter request quota reached: the last forecast is kept until tomorrow.',
      fr: 'Quota quotidien de requêtes DasWetter atteint : la dernière prévision est gardée jusqu’à demain.',
      de: 'Tägliches DasWetter-Anfragelimit erreicht: Die letzte Vorhersage bleibt bis morgen erhalten.',
      es: 'Cuota diaria de peticiones de DasWetter alcanzada: se conserva la última previsión hasta mañana.',
    };
  }
  if (err?.status === 404) {
    return {
      en: 'DasWetter found no place for this city or postal code: check them in the configuration.',
      fr: 'DasWetter ne trouve aucun lieu pour cette ville ou ce code postal : vérifiez-les dans la configuration.',
      de: 'DasWetter findet keinen Ort für diesen Ort oder diese Postleitzahl: Prüfen Sie die Konfiguration.',
      es: 'DasWetter no encuentra ningún lugar para esta ciudad o código postal: revise la configuración.',
    };
  }
  return {
    en: 'DasWetter is unreachable for now: the integration retries in a few minutes.',
    fr: 'DasWetter est injoignable pour le moment : l’intégration réessaie dans quelques minutes.',
    de: 'DasWetter ist derzeit nicht erreichbar: Die Integration versucht es in einigen Minuten erneut.',
    es: 'DasWetter no está disponible por ahora: la integración lo reintenta en unos minutos.',
  };
}

/** An Error whose message is the English text of `describeError`. */
export function userError(err) {
  const error = new Error(describeError(err).en);
  error.cause = err;
  return error;
}
