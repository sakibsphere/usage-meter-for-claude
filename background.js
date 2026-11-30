// Service worker: keeps the live weather reading fresh.
// It only calls Open-Meteo while "Live weather" is the chosen weather (or when the
// popup asks for a reading right after you pick a place), and it sends nothing but
// a latitude and longitude rounded to about 1 km.
importScripts('shared.js');

const S = self.CUW;
const ALARM = 'cuw-weather';
const EVERY_MINUTES = 20;

function schedule() {
  chrome.alarms.get(ALARM, (a) => {
    if (!a) chrome.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: EVERY_MINUTES });
  });
}

let inflight = null;

// force: fetch even when Live weather is not selected (used by the popup preview)
function refreshWeather(force = false) {
  if (inflight) return inflight;
  inflight = (async () => {
    const { location } = await chrome.storage.local.get({ location: null });
    if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lon)) return { ok: false, reason: 'no-location' };
    const { scene } = await chrome.storage.sync.get({ scene: 'auto' });
    if (!force && scene !== 'live') return { ok: false, reason: 'not-live' };
    try {
      const res = await fetch(S.weatherUrl(location.lat, location.lon), { cache: 'no-store' });
      if (!res.ok) throw new Error(`weather service returned ${res.status}`);
      const weather = S.parseWeather(await res.json());
      if (!weather) throw new Error('unreadable weather response');
      await chrome.storage.local.set({ weather, weatherError: null });
      return { ok: true, weather };
    } catch (e) {
      const error = String((e && e.message) || e);
      await chrome.storage.local.set({ weatherError: { message: error, at: Date.now() } });
      return { ok: false, reason: 'error', error };
    }
  })().finally(() => { inflight = null; });
  return inflight;
}

chrome.runtime.onInstalled.addListener(() => { schedule(); refreshWeather(); });
chrome.runtime.onStartup.addListener(() => { schedule(); refreshWeather(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) refreshWeather(); });

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'cuw-weather-refresh') {
    refreshWeather(!!msg.force).then(sendResponse);
    return true; // keep the channel open for the async answer
  }
});

// Choosing Live weather or a new place gets a reading straight away
chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === 'local' && changes.location) || (area === 'sync' && changes.scene)) refreshWeather();
});

schedule();
