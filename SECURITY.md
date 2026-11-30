# Security and privacy

## What the extension can access

| Permission | Why |
|---|---|
| `https://claude.ai/*` | Read the same usage numbers that claude.ai's Settings, Usage page shows, with your existing login |
| `storage` | Keep your settings, usage history and the latest weather reading in your browser |
| `alarms` | Refresh live weather every 20 minutes |
| `geolocation` | Only used when you press "Use my location" in the popup |
| `https://api.open-meteo.com/*`, `https://geocoding-api.open-meteo.com/*` | Live weather and city search |

## What it never does

- It never reads, stores or sends your messages. For the pet it only notices when a reply starts and stops streaming.
- It sends nothing to any server of its own. There are no analytics and no accounts.
- It sends your location to Open-Meteo only while Live weather is on, rounded to about 1 km.
- It loads no remote code.

## Reporting a vulnerability

Please report security issues privately through GitHub's "Report a vulnerability" button on this repository (Security tab), rather than in a public issue. You will get a reply within a few days.
