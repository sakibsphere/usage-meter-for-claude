# Usage Meter for Claude

Your Claude plan usage, drawn as animated water inside the claude.ai chat box. The water rises as you use more and changes colour as you near a limit. On top of it you can have a weather scene that matches the real sky at your place, a pet that reacts to how hard Claude is working, or both.

**Website:** [claudeusagemeter.vercel.app](https://claudeusagemeter.vercel.app) · **Download:** [usage-meter-for-claude.zip](https://claudeusagemeter.vercel.app/download/usage-meter-for-claude.zip)

## Install

1. Download and unzip this folder somewhere permanent. Chrome loads the extension from this folder, so do not delete it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder.
4. Reload any open claude.ai tabs.

Works in Chrome 111 or newer and in other Chromium browsers such as Edge and Brave.

## What it does

- **Water level:** fills with your usage. It turns amber at 60% and red at 85% (you can change both points), and the waves get choppier near the limit. When usage goes up after you send a message, the water pours in with a few bubbles.
- **Label above the chat box:** shows the percentage and time until reset. Hover for every limit, or click to open the weather menu. If a refresh fails, the label says "not updated" and shows the last known numbers.
- **Pace forecast:** from your recent usage it estimates when a limit would fill ("Full in ~1h 20m at this pace") or tells you that you will last until the reset.
- **Alerts:** a small notice appears once when a limit passes 80% and again at 95%, and when a limit resets. Turn it off or preview it in the popup.
- **History:** the popup draws a small chart for each limit (last 24 hours for the session, last 7 days for weekly).
- **Shortcut:** Alt+Shift+W turns the water on or off on claude.ai.
- **Always readable:** the water and the weather are drawn behind your text, caret and buttons, never on top of them. While there is text in the box, the scene fades back so every word stays clear.
- **Light and dark:** everything follows claude.ai's theme (or your device theme) and switches the moment you change it.

## Live weather

Choose the **Live weather** tile in the popup and the scene follows the real conditions where you are.

1. Set a place: press **Use my location** (your browser shares it) or **Choose a city** and search, for example Dhaka, Chittagong or Delhi.
2. The extension reads the current conditions from [Open-Meteo](https://open-meteo.com), a free weather service that needs no account or key, and refreshes them every 20 minutes.

| Real conditions | Scene |
|---|---|
| Rain, drizzle, showers, thunderstorm | Rain (lightning in a thunderstorm) |
| Snowfall | Snow |
| Fog | Fog |
| 2 degrees C or colder | Snow |
| 12 degrees C or colder | Windy |
| Wind of 30 km/h or more | Windy |
| Cloudy or overcast | Cloudy |
| Clear by day | Summer sun |
| Clear at night | Starry night |

The popup shows the temperature (Celsius or Fahrenheit), the conditions, today's low and high, and the scene it picked. If a reading is more than three hours old, the scene falls back to your model's weather.

Only your location, rounded to about 1 km, is sent to Open-Meteo, and only while Live weather is on or while you are setting a place.

## Pets

Turn on a pet and it lives on the top edge of the chat box, outside the box, so it never covers what you type. It is drawn in a natural, softly shaded style and shows how hard Claude is working:

- **Sleeping:** nothing is happening.
- **Strolling:** a light reply is streaming, or Claude just finished.
- **Running:** Claude is working hard: thinking, searching the web, using tools, doing research, or on a long reply. Speed lines trail behind it, and birds fly instead of running.

The mood comes only from Claude's own work. Your usage level never makes the pet run.

Pick a **Cat** (Persian, Tabby, Black, Siamese, Grey), a **Dog** (Golden retriever, Corgi, Husky, Pug, Dalmatian) or a **Bird** (Parrot, Canary, Bluebird, Sparrow, Cockatiel). The popup has a preview where you can see each mood.

Weather scene and pet can both be on, or either one alone. At least one stays on. With the weather scene off, the water stays plain and the pet takes the stage. The extension only looks at when a reply is streaming and how long it lasts, never at what is said.

## Weather scenes

Pick any atmosphere for any model. Click the label above the chat box for a menu, or use the popup. Your choice is saved per model, so switching models switches the weather. "Use for all models" locks one weather everywhere.

The popup has a preview: point at any weather to see it in a small chat box before you choose, at three usage levels, in light and dark.

| Scene | Near the limit |
|---|---|
| Ship on the sea | Rough waves, the ship rocks, red flag |
| Rain | Storm clouds and lightning |
| Spring | Leaves turn autumn orange |
| Summer sun | The sun sets, deep orange |
| Autumn | The branch goes almost bare |
| Snow | Heavier snowfall |
| Starry night | Blood-red moon |
| Plain water | Darker, choppier water |
| Windy | Faster gusts, more flying leaves |
| Fog | Heavier mist |
| Cloudy | Warmer, heavier sky |

Defaults: Sonnet 5.x ship, Opus 5.x rain, Haiku spring, Fable summer, older Sonnet snow, older Opus night, anything else ship. A model family the extension has never seen still gets its own saved choice.

## The popup

- **Limits:** every limit as a bar with its reset time, forecast and chart. Click a limit to make the water follow it, or choose "Water follows highest".
- **Appearance:** water on or off, label on or off, intensity, and the amber and red points.
- **Weather:** one weather for everything (including Live weather and its place), a weather for each model, and defaults by model family.
- **Pet:** weather scene and pet switches, the kind of pet, its look and a mood preview.
- **Alerts:** switch and preview.
- **Data and help:** copy diagnostics, clear history, reset settings.

## If it says "Usage unavailable"

Open **Settings, then Usage** on claude.ai once. The extension watches the app's own requests there, learns where your usage numbers come from, and uses that address from then on. It also reads the numbers directly from that page and picks up limit updates from your chats as you send messages.

If it still fails, open the popup, go to **Data and help**, press **Copy diagnostics** and send the result to whoever set this up. It contains only request statuses and field names, not your messages or account details.

## Privacy and permissions

- `storage`: your settings, usage history and weather reading stay in your browser.
- `https://claude.ai/*`: to read the same usage numbers that Settings, Usage shows, with your existing login.
- `https://api.open-meteo.com/*` and `https://geocoding-api.open-meteo.com/*`: live weather and city search. Nothing else is ever contacted.
- `alarms`: refresh the weather every 20 minutes.
- `geolocation`: only for the "Use my location" button.

No analytics, no accounts, no remote code. Nothing from your chats leaves the page.

This relies on an internal, undocumented claude.ai endpoint, `/api/organizations/{id}/usage`. If Anthropic changes it, the label will say "Usage unavailable" until the extension is updated.

## Development

```
node --test tests/
```

The tests cover usage parsing, model detection, thresholds, history, forecasts, alerts, the weather mapping and background worker, the pets and their moods, and package rules (manifest files exist, only the expected hosts are referenced, no em dashes, no emoji in source).

## Credits

- **Created by Naimur Rahman Sayem**, Team Lead at Growminion. He came up with the concept and built the first prototype.
- **Rebuilt and extended by [Nazrul Huda Sakib](https://www.linkedin.com/in/sakibsphere)** at [Sakib's Sphere](https://sakibsphere.com): bug fixes, the new popup, pace forecasts, alerts, live weather and pets.

Unofficial. Not affiliated with Anthropic.
