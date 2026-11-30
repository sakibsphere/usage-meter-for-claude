# Changelog

## 2.2.0

### Changed
- New name: **Usage Meter for Claude** (was Usage Water for Claude), with a new logo: a meter filling with water.
- Pets redrawn from real animal proportions: a cat with a small head, short muzzle, upright ears, a long tapering tail and jointed hind legs; dogs with breed-true ears, tails and legs (the corgi's are short). Sleeping poses redrawn too.
- The pet now follows Claude's own work, not your usage level. It runs (or flies) while Claude is thinking, searching the web, using tools or doing long research, with speed lines behind it, and winds down afterwards. A nearly full plan with an idle Claude means a sleeping pet.
- Credits corrected: created by Naimur Rahman Sayem, Team Lead at Growminion.

### Added
- Weather preview in the popup: point at any weather (or Auto and Live) to see it in a small chat box, at three usage levels, in light and dark.
- Scene artwork moved to a shared `scene-art.js`, used by the chat box, the popup and the website.

## 2.1.0

### Added
- **Live weather:** choose the Live weather tile and the scene follows the real conditions at your place (rain, snow, fog, wind, clouds, sun, clear night). Set the place with your browser location or by searching a city. Very cold air brings snow and cold air brings wind. Weather comes from Open-Meteo (free, no key) through a background worker that refreshes every 20 minutes.
- Three new scenes: Windy, Fog and Cloudy. Thunderstorms add lightning to the rain scene.
- **Pets:** a cat (Persian, Tabby, Black, Siamese, Grey), dog (Golden retriever, Corgi, Husky, Pug, Dalmatian) or bird (Parrot, Canary, Bluebird, Sparrow, Cockatiel) lives in the chat box. It sleeps when Claude is idle, strolls during light replies and runs, or flies, during long heavy work.
- Weather scene and pet can both be on, or either one alone; at least one stays on.
- Temperature unit (Celsius or Fahrenheit).
- Credits: Naimur Rahman Sayem created the concept and first prototype; Nazrul Huda Sakib rebuilt and extended it.

### Changed
- Readability: the water and every weather effect are now drawn behind the text, caret and buttons of the chat box instead of on top, and they fade back while there is text in the box.
- Pets sit on the top edge of the chat box in their own layer, keep clear of the usage label, and are drawn in a natural, shaded style with jointed legs. Dark coats get a soft rim light on dark pages.
- The weather picker grid is balanced so no row is left half empty.
- The page script now reports when a reply starts, streams and ends (timing and size only, never the text) so the pet can tell how busy Claude is.
- New permissions: `alarms`, `geolocation` (only for the "Use my location" button) and access to the two Open-Meteo hosts.

## 2.0.0

### Fixed
- An unknown future limit window (for example a new `seven_day_something`) could overwrite the real Weekly number. Unknown windows now stay separate, and "Water follows highest" only compares limits it recognises.
- Switching between light and dark mode now recolours the water immediately. Before, it took up to 30 seconds.
- New model families (anything that is not Opus, Sonnet or Haiku, such as Fable) now get their own per-model weather. Before, picking a weather on an unknown model locked it for every model.
- The popup no longer shows stale controls. Choosing a weather for one model used to leave the global weather selector showing the old, locked value.
- Very low usage (for example 0.5%) on a non-standard response could be read as 50%. Only chat stream events are now guessed; everything else uses an explicit scale.
- A failed refresh used to hide behind old numbers. The label now says "not updated".
- The pour animation no longer plays when you switch which limit is shown.
- Only an endpoint whose name is about usage can be learned as the polled address.
- Old tabs no longer log errors after the extension is reloaded or updated.
- `minimum_chrome_version` is now declared (111, needed for page-world scripts).

### Added
- Pace forecast per limit, shown in the popup, the label tooltip and the weather menu.
- Usage history with a chart for each limit in the popup.
- Alerts at 80% and 95% and when a limit resets, with a preview button.
- Adjustable amber and red points.
- Fable scene default and a cleaner way to add new model families.
- Alt+Shift+W shortcut to turn the water on or off.
- Clear history and Reset settings (both ask for a second click).
- Credits and author link.

### Changed
- Rebuilt popup: limit cards with ticks at your amber and red points, a weather picker grid, collapsible sections, light and dark themes.
- Emoji replaced by SVG icons everywhere (label, menu, popup, snowflakes).
- Menu and label restyled to match claude.ai's warm palette.
- Scene, model and default logic moved into one shared module used by both the page and the popup.
- Cheaper page checks while a reply is streaming.

## 1.4.0
Original release: weather scenes per model, usage label, popup.
