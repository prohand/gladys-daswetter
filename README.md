# DasWetter

[DasWetter.com](https://www.daswetter.com) weather forecasts for Gladys Assistant: current weather, next 24 hours and 5 days, through the Meteored API (free API key). DasWetter becomes the Gladys weather provider, with a "weather expected" scene trigger, forecast scene actions and a dashboard widget.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-daswetter/issues).

## Install

From Gladys: **Integrations** → external integrations store → **DasWetter** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-daswetter · Open in a codespace: https://codespaces.new/prohand/gladys-daswetter

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-daswetter:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
