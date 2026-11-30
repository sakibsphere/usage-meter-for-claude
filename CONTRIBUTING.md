# Contributing

Thanks for helping with Usage Meter for Claude.

## Getting started

1. Fork the repository and clone your fork.
2. Load the folder in Chrome: open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the folder.
3. Make your change, then reload the extension and any open claude.ai tabs.

There is no build step. The extension is plain JavaScript, HTML and CSS.

## Before you open a pull request

- Run the tests: `node --test tests/` (Node 20 or newer). They must all pass.
- Keep permissions minimal. Do not add hosts or permissions without explaining why in the pull request.
- Never send chat content anywhere. The extension only reads usage numbers and streaming timing.
- Keep text in the UI short and plain. No em dashes and no emoji in source files (the tests check this).
- Effects inside the chat box must stay behind the text and must not reduce readability.

## Project layout

| File | What it does |
|---|---|
| `manifest.json` | Extension manifest (MV3) |
| `sniff.js` | Runs in the page; watches claude.ai's own usage requests and reply streams |
| `usage.js` | Turns any usage response into percentages and reset times |
| `shared.js` | Scenes, icons, model detection, forecasts, alerts, weather mapping, pet moods |
| `pets.js` / `pets.css` | Pet drawings and their animations |
| `content.js` / `content.css` / `scenes.css` | The water, weather scenes, label, menu and pet on claude.ai |
| `background.js` | Service worker that refreshes live weather from Open-Meteo |
| `popup.html` / `popup.css` / `popup.js` | The toolbar popup |
| `tests/` | Unit tests (`node --test tests/`) |

## Reporting bugs

Open an issue with your browser version, what you expected and what happened. If usage does not load, include the output of **Copy diagnostics** from the popup (it contains no messages or account details).
