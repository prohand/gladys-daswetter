# DasWetter

The [DasWetter.com](https://www.daswetter.com) weather forecasts in Gladys: the current weather, the next hours and the next 5 days. DasWetter becomes the weather provider of Gladys: the dashboard weather widget, the assistant and the weather scenes use its forecasts.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **DasWetter** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Get an API key

DasWetter.com belongs to Meteored, whose API serves the forecasts.

1. Create a free account on the [Meteored dashboard](https://dashboard.meteored.com/de/login).
2. Enable the API and copy the API key it shows.

The free plan allows 50 requests a day (20 of them place searches), 10 places a month, 5 days of daily forecast and 24 hours of hourly forecast. The integration keeps the forecast in cache and remembers the place found: with the default settings it sends about 32 requests a day.

## Configuration

In the **Configuration** tab of the integration:

- **API key**: the key of the Meteored dashboard.
- **City**: the place of the forecast, for example `Berlin`.
- **Postal code** (optional): narrows the search.
- **Region or country** (optional): tells apart places sharing a name or a postal code, for example `Bavaria` or `Germany`.
- **Refresh interval**: minutes between two downloads of the hourly forecast (60 by default, 30 at least). The daily forecast is downloaded three times less often.
- **Alert horizon** and **rain probability threshold**: tune the "Weather expected" trigger (see below).

Save, then click **Test the connection**: the message shows the place found, the current weather and the requests spent today. If the place is not the right one, add the postal code or the region.

DasWetter forecasts for a named place: the coordinates of your houses in Gladys are not used, all of them get the forecast of the configured place.

## Scenes and dashboards

- **Trigger "Weather expected (DasWetter)"**: fires when rain, snow, a thunderstorm or frost is forecast within the next hours (the alert horizon, 3 hours by default). Filter on the weather you want. Variables: the weather (`rain`, `snow`, `thunderstorm`, `frost`), the expected time, the delay in hours, the precipitation probability, the temperature, the precipitation and the place. One event is sent when the weather enters the horizon, not on every check; after a restart, the first check fires nothing.
- **Action "Get the DasWetter forecast"**: the forecast of one day (today to 4 days ahead) for the next actions of the scene: condition, description, minimum and maximum temperatures (°C), precipitation (mm), precipitation probability (%), wind and gusts (km/h), UV index, place. For example: skip the watering when today's rain probability is above 60 %.
- **Action "Refresh the DasWetter forecast"**: downloads the forecast now (at most once every 5 minutes).
- **Widget "DasWetter forecast"**: the current temperature, today's rain probability and the wind, the curve of the next hours, the next 5 days, a **Refresh** button and a link to the DasWetter.com page of the place.

The Gladys weather widget and the Gladys weather actions and triggers use DasWetter too as soon as the integration is installed.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-daswetter/issues).
