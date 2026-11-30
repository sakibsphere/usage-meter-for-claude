// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = { self: {}, Date, Math, Number, Object, WeakSet, String, Array, console };
vm.createContext(sandbox);
for (const f of ['usage.js', 'shared.js', 'pets.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
const U = sandbox.self.ClaudeUsage;
const S = sandbox.self.CUW;
const plain = (x) => JSON.parse(JSON.stringify(x)); // values built inside the vm have another realm's prototypes
const pcts = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.round(v.pct * 10) / 10]));

test('usage endpoint: session, weekly and per-model parsed; extra_usage skipped', () => {
  const m = U.extract({
    five_hour: { utilization: 45.0, resets_at: '2026-11-30T18:00:00.000+00:00' },
    seven_day: { utilization: 12.0, resets_at: '2026-12-04T09:00:00.000+00:00' },
    seven_day_opus: null,
    seven_day_sonnet: { utilization: 3.0, resets_at: '2026-12-04T09:00:00.000+00:00' },
    extra_usage: { is_enabled: false, monthly_limit: null, used_credits: null, utilization: null },
  }, 'percent');
  assert.deepEqual(pcts(m), { five_hour: 45, seven_day: 12, seven_day_sonnet: 3 });
});

test('percent scale keeps 0.5% as 0.5%', () => {
  const m = U.extract({ five_hour: { utilization: 0.5 }, seven_day: { utilization: 0 } }, 'percent');
  assert.equal(m.five_hour.pct, 0.5);
});

test('windows scale (non-usage JSON) keeps percent values but converts "windows" fractions', () => {
  const plain = U.extract({ five_hour: { utilization: 0.5 }, seven_day: { utilization: 0.2 } }, 'windows');
  assert.deepEqual(pcts(plain), { five_hour: 0.5, seven_day: 0.2 });
  const win = U.extract({ windows: { '5h': { utilization: 0.45 }, '7d': { utilization: 0.12 } } }, 'windows');
  assert.deepEqual(pcts(win), { five_hour: 45, seven_day: 12 });
});

test('chat stream message_limit windows are fractions with unix-second resets', () => {
  const m = U.extract({ type: 'message_limit', message_limit: { windows: { '5h': { utilization: 0.45, resets_at: 1796062800 }, '7d': { utilization: 0.12, resets_at: 1796374800 } } } }, 'auto');
  assert.equal(Math.round(m.five_hour.pct), 45);
  assert.equal(m.five_hour.resetsAt, 1796062800 * 1000);
});

test('REGRESSION: an unknown seven_day_* window never overwrites the real weekly number', () => {
  const m = U.extract({
    five_hour: { utilization: 20, resets_at: '2026-11-30T18:00:00Z' },
    seven_day: { utilization: 60, resets_at: '2026-12-04T09:00:00Z' },
    seven_day_omelette: { utilization: 5, resets_at: '2026-12-04T09:00:00Z' },
  }, 'percent');
  assert.equal(m.seven_day.pct, 60);
  assert.equal(m.seven_day_omelette.pct, 5);
});

test('"highest" ignores unknown windows when known ones exist', () => {
  const m = U.extract({ five_hour: { utilization: 20 }, seven_day: { utilization: 30 }, seven_day_promo: { utilization: 99 } }, 'percent');
  assert.equal(U.pickMetric(m, 'highest').key, 'seven_day');
  assert.equal(U.pickMetric(m, 'seven_day_promo').key, 'seven_day_promo');
});

test('clamps to 0..100 and treats null windows as 0', () => {
  const a = U.extract({ five_hour: { utilization: 100 }, seven_day: { utilization: 140 } }, 'percent');
  assert.equal(a.five_hour.pct, 100); assert.equal(a.seven_day.pct, 100);
  const b = U.extract({ five_hour: null, seven_day: null }, 'percent');
  assert.equal(b.five_hour.pct, 0); assert.equal(b.seven_day.pct, 0);
});

test('garbage and circular input never throws', () => {
  const c = {}; c.self = c;
  assert.doesNotThrow(() => { U.extract(null); U.extract('x'); U.extract([1, 2, { a: { b: {} } }]); U.extract(c); });
});

test('Settings page scraper', () => {
  const m = U.scrapeUsagePage('Plan usage limits\nCurrent session\nResets in 2 hr 30 min\n45% used\nWeekly limits\nAll models\nResets Thu 9:00 AM\n12% used\nSonnet only\n3% used');
  assert.equal(m.five_hour.pct, 45);
  assert.ok(Math.abs((m.five_hour.resetsAt - Date.now()) / 60000 - 150) < 2);
});

test('reset countdown formatting and level thresholds', () => {
  const now = Date.now();
  assert.equal(U.resetIn(now + 25 * 60000 + 500), 'in 25m');
  assert.equal(U.resetIn(now + (3 * 60 + 5) * 60000 + 500), 'in 3h 5m');
  assert.equal(U.resetIn(now + 50 * 3600e3), 'in 2d 2h');
  assert.equal(U.resetIn(now - 1000), 'now');
  assert.equal(U.level(59.9), 'low'); assert.equal(U.level(60), 'mid'); assert.equal(U.level(85), 'high');
  assert.equal(U.level(40, 30, 50), 'mid'); assert.equal(U.level(50, 30, 50), 'high');
});

// ---------- shared.js ----------
test('model parsing: known families, versions, legacy defaults', () => {
  assert.equal(S.modelKey('Opus 5.5 High'), 'opus 5.5');
  assert.equal(S.modelKey('Claude Sonnet 4.5'), 'sonnet 4.5');
  assert.equal(S.sceneFor({ scene: 'auto' }, 'Opus 5.5 High'), 'rain');
  assert.equal(S.sceneFor({ scene: 'auto' }, 'Sonnet 4.5'), 'snow');
  assert.equal(S.sceneFor({ scene: 'auto' }, 'Haiku 5.5'), 'spring');
  assert.equal(S.sceneFor({ scene: 'auto' }, 'Fable 5.2'), 'summer');
});

test('REGRESSION: an unknown model family gets its own key instead of locking every model', () => {
  assert.equal(S.modelKey('Mythos 5 Extended'), 'mythos 5');
  assert.equal(S.sceneFor({ scene: 'auto', modelScenes: { 'mythos 5': 'autumn' } }, 'Mythos 5 Extended'), 'autumn');
  assert.equal(S.sceneFor({ scene: 'auto', modelScenes: { 'mythos 5': 'autumn' } }, 'Opus 5.5'), 'rain');
  assert.equal(S.sceneFor({ scene: 'auto' }, 'Mythos 5'), S.SCENE_MAP.other);
  // non-strict parsing (a random button) must not invent families
  assert.equal(S.parseModel('Extended thinking 3').family, '');
});

test('global lock and per-model choice precedence', () => {
  assert.equal(S.sceneFor({ scene: 'night', modelScenes: { 'opus 5.5': 'snow' } }, 'Opus 5.5'), 'night');
  assert.equal(S.sceneFor({ scene: 'auto', modelScenes: { 'opus 5.5': 'snow' } }, 'Opus 5.5'), 'snow');
  assert.equal(S.sceneFor({ scene: 'auto', sceneMap: { opus: 'water' } }, 'Opus 5.5'), 'water');
});

test('threshold cleaning keeps amber below red and in range', () => {
  assert.deepEqual({ ...S.cleanThresholds(60, 85) }, { warn: 60, danger: 85 });
  assert.deepEqual({ ...S.cleanThresholds(90, 50) }, { warn: 90, danger: 91 });
  assert.deepEqual({ ...S.cleanThresholds('abc', null) }, { warn: 60, danger: 85 });
  assert.deepEqual({ ...S.cleanThresholds(0, 500) }, { warn: 5, danger: 100 });
});

test('history sampling: dedupes, prunes old data, caps length', () => {
  const t0 = 1_800_000_000_000;
  const m = (pct) => ({ five_hour: { key: 'five_hour', pct } });
  let h = S.addSamples({}, m(10), t0);
  h = S.addSamples(h, m(10.2), t0 + 60e3);          // too soon, tiny change: skipped
  assert.equal(h.five_hour.length, 1);
  h = S.addSamples(h, m(12), t0 + 70e3);            // big change: kept
  assert.equal(h.five_hour.length, 2);
  h = S.addSamples(h, m(12), t0 + 9 * 86400e3);     // 9 days later: old samples pruned
  assert.equal(h.five_hour.length, 1);
  let big = {};
  for (let i = 0; i < 900; i++) big = S.addSamples(big, m(i % 100), t0 + i * 5 * 60e3);
  assert.ok(big.five_hour.length <= 700);
});

test('pace forecast: needs signal, detects fast burn, ignores resets', () => {
  const now = 1_800_000_000_000, min = 60e3;
  const s = (offsetMin, pct) => [now - offsetMin * min, pct];
  assert.equal(S.forecast([s(0, 10)], 'five_hour', null, now), null);
  assert.equal(S.forecast([s(30, 40), s(0, 40)], 'five_hour', null, now), null); // flat
  // 20% -> 50% in 30 minutes: 1%/min, so 50 minutes to full
  const f = S.forecast([s(30, 20), s(15, 35), s(0, 50)], 'five_hour', now + 4 * 3600e3, now);
  assert.equal(f.minutesToFull, 50);
  assert.equal(f.beforeReset, true);
  assert.match(S.forecastText(f), /Full in ~50m/);
  // reset in 20 minutes: will last until reset
  const g = S.forecast([s(30, 20), s(15, 35), s(0, 50)], 'five_hour', now + 20 * min, now);
  assert.equal(g.beforeReset, false);
  assert.match(S.forecastText(g), /Lasts until reset/);
  // usage dropped (a reset) 20 minutes ago: only the new window counts (1 point in 20 minutes)
  const h = S.forecast([s(60, 90), s(40, 95), s(20, 2), s(0, 3)], 'five_hour', null, now);
  assert.equal(h.minutesToFull, 1940);
  // a pace slower than three days to full is not worth showing
  assert.equal(S.forecast([s(60, 1), s(0, 1.5)], 'five_hour', null, now), null);
});

test('alerts fire once per window at 80 and 95, and announce a reset', () => {
  const reset = 1_800_000_000_000;
  const mk = (pct, r = reset) => ({ five_hour: { key: 'five_hour', pct, resetsAt: r } });
  let a = S.checkAlerts({}, mk(50));
  assert.equal(a.events.length, 0);
  a = S.checkAlerts(a.state, mk(82));
  assert.deepEqual(plain(a.events.map((e) => [e.kind, e.level])), [['cross', 80]]);
  a = S.checkAlerts(a.state, mk(83));
  assert.equal(a.events.length, 0);                       // no repeat
  a = S.checkAlerts(a.state, mk(96));
  assert.deepEqual(plain(a.events.map((e) => [e.kind, e.level])), [['cross', 95]]);
  a = S.checkAlerts(a.state, mk(96, reset + 1500));       // timestamp jitter: same window
  assert.equal(a.events.length, 0);
  a = S.checkAlerts(a.state, mk(3, reset + 5 * 3600e3));  // new window
  assert.deepEqual(plain(a.events.map((e) => e.kind)), ['reset']);
  const jump = S.checkAlerts({}, mk(97));                 // first sight already above both: one alert, the higher one
  assert.deepEqual(plain(jump.events.map((e) => [e.kind, e.level])), [['cross', 95]]);
});

// ---------- live weather ----------
const W = (o) => ({ code: 0, tempC: 25, windKmh: 5, isDay: true, ...o });

test('weather to scene: rain, snow, fog win over temperature', () => {
  assert.equal(S.sceneFromWeather(W({ code: 61 })), 'rain');
  assert.equal(S.sceneFromWeather(W({ code: 80, tempC: 30 })), 'rain');
  assert.equal(S.sceneFromWeather(W({ code: 95 })), 'rain');
  assert.equal(S.sceneFromWeather(W({ code: 71, tempC: 10 })), 'snow');
  assert.equal(S.sceneFromWeather(W({ code: 45 })), 'fog');
  assert.equal(S.sceneFromWeather(W({ code: 61, tempC: -5 })), 'rain'); // it is actually raining
});

test('weather to scene: very cold is snowfall, cold is wind, strong wind is wind', () => {
  assert.equal(S.sceneFromWeather(W({ tempC: 2 })), 'snow');
  assert.equal(S.sceneFromWeather(W({ tempC: -8, code: 3 })), 'snow');
  assert.equal(S.sceneFromWeather(W({ tempC: 2.1 })), 'wind');
  assert.equal(S.sceneFromWeather(W({ tempC: 12 })), 'wind');
  assert.equal(S.sceneFromWeather(W({ tempC: 12.1 })), 'summer');
  assert.equal(S.sceneFromWeather(W({ tempC: 28, windKmh: 30 })), 'wind');
  assert.equal(S.sceneFromWeather(W({ tempC: 28, windKmh: 29.9 })), 'summer');
});

test('weather to scene: clouds, sun and clear night', () => {
  assert.equal(S.sceneFromWeather(W({ code: 2 })), 'cloudy');
  assert.equal(S.sceneFromWeather(W({ code: 3 })), 'cloudy');
  assert.equal(S.sceneFromWeather(W({ code: 0, isDay: true })), 'summer');
  assert.equal(S.sceneFromWeather(W({ code: 1, isDay: true })), 'summer');
  assert.equal(S.sceneFromWeather(W({ code: 0, isDay: false })), 'night');
});

test('every scene the weather can pick exists in the scene list and has an icon', () => {
  const keys = S.SCENES.map((s) => s.key);
  for (const code of [0, 1, 2, 3, 45, 51, 61, 65, 71, 80, 95]) for (const tempC of [-10, 5, 20]) for (const windKmh of [0, 50]) {
    const sc = S.sceneFromWeather(W({ code, tempC, windKmh }));
    assert.ok(keys.includes(sc), `unknown scene ${sc}`);
  }
  for (const k of keys) assert.ok(S.ICONS[k], `no icon for ${k}`);
});

test('parseWeather reads an Open-Meteo response (real shape)', () => {
  const json = {
    timezone: 'Asia/Dhaka',
    current: { time: '2026-11-30T03:15', temperature_2m: 19.7, apparent_temperature: 18.9, weather_code: 0, wind_speed_10m: 5.6, is_day: 0 },
    daily: { temperature_2m_max: [27.1], temperature_2m_min: [17.4] },
  };
  const w = S.parseWeather(json, 1000);
  assert.equal(w.scene, 'night');    // 19.7C is mild and the sky is clear after dark
  assert.equal(w.tempC, 19.7);
  assert.equal(w.hiC, 27.1); assert.equal(w.loC, 17.4); assert.equal(w.tz, 'Asia/Dhaka'); assert.equal(w.fetchedAt, 1000);
});

test('parseWeather: clear night at 19.7C is a night scene, and bad data is rejected', () => {
  const ok = S.parseWeather({ timezone: 'Asia/Dhaka', current: { temperature_2m: 19.7, weather_code: 0, wind_speed_10m: 5.6, is_day: 0 } }, 1000);
  assert.equal(ok.scene, 'night');
  assert.equal(ok.text, 'Clear sky');
  assert.equal(ok.hiC, null);
  assert.equal(S.parseWeather(null), null);
  assert.equal(S.parseWeather({ current: {} }), null);
  assert.equal(S.parseWeather({ current: { temperature_2m: 'hot' } }), null);
  const storm = S.parseWeather({ current: { temperature_2m: 30, weather_code: 95, wind_speed_10m: 10, is_day: 1 } });
  assert.equal(storm.storm, true); assert.equal(storm.scene, 'rain');
});

test('live scene only counts while the reading is fresh', () => {
  const w = { scene: 'rain', fetchedAt: 1_000_000 };
  assert.equal(S.liveScene(w, 1_000_000 + 60e3), 'rain');
  assert.equal(S.liveScene(w, 1_000_000 + 4 * 3600e3), null);
  assert.equal(S.liveScene(null), null);
});

test('sceneFor: live weather beats model defaults, falls back when unknown, never leaks "live" as a scene', () => {
  assert.equal(S.sceneFor({ scene: 'live' }, 'Opus 5.5', 'snow'), 'snow');
  assert.equal(S.sceneFor({ scene: 'live' }, 'Opus 5.5', null), 'rain');       // model default
  assert.equal(S.sceneFor({ scene: 'live' }, 'Sonnet 5.5', undefined), 'ship');
  assert.equal(S.sceneFor({ scene: 'night' }, 'Opus 5.5', 'snow'), 'night');   // a locked scene wins over a stale live value
  assert.equal(S.sceneFor({ scene: 'auto' }, 'Opus 5.5', 'snow'), 'rain');     // live is not selected
});

test('weather and geocoding URLs: rounded coordinates, encoded names, nothing else', () => {
  const u = new URL(S.weatherUrl(23.81049, 90.41234));
  assert.equal(u.hostname, 'api.open-meteo.com');
  assert.equal(u.searchParams.get('latitude'), '23.81');
  assert.equal(u.searchParams.get('longitude'), '90.41');
  assert.deepEqual([...u.searchParams.keys()].sort(), ['current', 'daily', 'forecast_days', 'latitude', 'longitude', 'timezone']);
  const g = new URL(S.geocodeUrl('  New York & Co '));
  assert.equal(g.hostname, 'geocoding-api.open-meteo.com');
  assert.equal(g.searchParams.get('name'), 'New York & Co');
});

test('geocoding results are cleaned', () => {
  const list = S.parseGeocode({ results: [
    { name: 'Dhaka', admin1: 'Dhaka', country: 'Bangladesh', latitude: 23.7104, longitude: 90.40744 },
    { name: 'Broken', latitude: 'x', longitude: 1 },
    { latitude: 1, longitude: 2 },
  ] });
  assert.deepEqual(plain(list), [{ name: 'Dhaka', region: 'Dhaka', country: 'Bangladesh', lat: 23.71, lon: 90.41 }]);
  assert.deepEqual(plain(S.parseGeocode({})), []);
  assert.deepEqual(plain(S.parseGeocode(null)), []);
});

test('temperature units and place labels', () => {
  assert.equal(S.formatTemp(19.7), '20°C');
  assert.equal(S.formatTemp(0, 'f'), '32°F');
  assert.equal(S.formatTemp(37, 'f'), '99°F');
  assert.equal(S.formatTemp(null), '');
  assert.equal(S.placeLabel({ mode: 'city', name: 'Dhaka', country: 'Bangladesh' }), 'Dhaka, Bangladesh');
  assert.equal(S.placeLabel({ mode: 'device' }, 'Asia/Ho_Chi_Minh'), 'Near Ho Chi Minh');
  assert.equal(S.placeLabel({ mode: 'device' }, ''), 'Your location');
  assert.equal(S.placeLabel(null), '');
});

// ---------- background worker (run with a fake chrome and fetch) ----------
function loadWorker({ scene = 'live', location = { lat: 23.81, lon: 90.41 }, fetchImpl }) {
  const store = { local: { location }, sync: { scene } };
  const calls = { fetch: [], alarms: [] };
  const listeners = { message: null, alarm: null, installed: null, changed: null };
  const area = (name) => ({
    get: async (d) => ({ ...d, ...store[name] }),
    set: async (o) => { Object.assign(store[name], o); },
  });
  const sb = {
    console, Date, Math, Number, Object, WeakSet, String, Array, Promise, JSON, Error,
    importScripts: (f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sb, { filename: f }),
    fetch: async (url, opts) => { calls.fetch.push(url); return fetchImpl(url, opts); },
    chrome: {
      storage: { local: area('local'), sync: area('sync'), onChanged: { addListener: (f) => { listeners.changed = f; } } },
      alarms: { get: (n, cb) => cb(null), create: (n, o) => calls.alarms.push([n, o]), onAlarm: { addListener: (f) => { listeners.alarm = f; } } },
      runtime: { onInstalled: { addListener: (f) => { listeners.installed = f; } }, onStartup: { addListener() {} }, onMessage: { addListener: (f) => { listeners.message = f; } } },
    },
  };
  sb.self = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(root, 'background.js'), 'utf8'), sb, { filename: 'background.js' });
  const ask = (msg) => new Promise((resolve) => listeners.message(msg, {}, resolve));
  return { store, calls, listeners, ask };
}
const okFetch = (body) => async () => ({ ok: true, status: 200, json: async () => body });
const SAMPLE = { timezone: 'Asia/Dhaka', current: { temperature_2m: 31, weather_code: 61, wind_speed_10m: 12, is_day: 1 }, daily: { temperature_2m_max: [33], temperature_2m_min: [26] } };

test('worker: schedules a 20 minute alarm and fetches only while Live weather is on', async () => {
  const live = loadWorker({ fetchImpl: okFetch(SAMPLE) });
  assert.equal(live.calls.alarms.length, 1);
  assert.equal(live.calls.alarms[0][1].periodInMinutes, 20);
  const res = await live.ask({ type: 'cuw-weather-refresh' });
  assert.equal(res.ok, true);
  assert.equal(live.calls.fetch.length, 1);
  assert.equal(live.store.local.weather.scene, 'rain');
  assert.equal(live.store.local.weather.tempC, 31);

  const off = loadWorker({ scene: 'auto', fetchImpl: okFetch(SAMPLE) });
  const res2 = await off.ask({ type: 'cuw-weather-refresh' });
  assert.equal(res2.reason, 'not-live');
  assert.equal(off.calls.fetch.length, 0, 'no network call when Live weather is off');
  const res3 = await off.ask({ type: 'cuw-weather-refresh', force: true });
  assert.equal(res3.ok, true, 'the popup can force a preview');
  assert.equal(off.calls.fetch.length, 1);
});

test('worker: no location means no request', async () => {
  const w = loadWorker({ location: null, fetchImpl: okFetch(SAMPLE) });
  const res = await w.ask({ type: 'cuw-weather-refresh', force: true });
  assert.equal(res.reason, 'no-location');
  assert.equal(w.calls.fetch.length, 0);
});

test('worker: failures keep the last good reading and record the error', async () => {
  const w = loadWorker({ fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }) });
  w.store.local.weather = { scene: 'summer', fetchedAt: Date.now() };
  const res = await w.ask({ type: 'cuw-weather-refresh' });
  assert.equal(res.ok, false);
  assert.match(w.store.local.weatherError.message, /503/);
  assert.equal(w.store.local.weather.scene, 'summer');
  const bad = loadWorker({ fetchImpl: okFetch({ nonsense: true }) });
  assert.equal((await bad.ask({ type: 'cuw-weather-refresh' })).ok, false);
  const boom = loadWorker({ fetchImpl: async () => { throw new Error('offline'); } });
  assert.match((await boom.ask({ type: 'cuw-weather-refresh' })).error, /offline/);
});

test('worker: concurrent refreshes share one request', async () => {
  const w = loadWorker({ fetchImpl: okFetch(SAMPLE) });
  await Promise.all([w.ask({ type: 'cuw-weather-refresh' }), w.ask({ type: 'cuw-weather-refresh' })]);
  assert.equal(w.calls.fetch.length, 1);
});

// ---------- pets ----------
test('pet mood follows Claude\'s own work: idle sleeps, light replies stroll, heavy work runs', () => {
  assert.equal(S.petMood({}), 'sleep');
  assert.equal(S.petMood({ idleSecs: 600 }), 'sleep');
  assert.equal(S.petMood({ streamSecs: 5 }), 'walk');                        // a light reply streaming
  assert.equal(S.petMood({ streamSecs: 5, heavyAgo: 2 }), 'run');            // thinking, searching or using tools
  assert.equal(S.petMood({ streamSecs: 31 }), 'run');                        // a long piece of work
  assert.equal(S.petMood({ streamSecs: 5, busySecs: 130 }), 'run');          // lots of work in the last minutes
  assert.equal(S.petMood({ streamSecs: 5, heavyAgo: 60 }), 'walk');          // heavy work was a while ago
  assert.equal(S.petMood({ idleSecs: 10 }), 'walk');                         // just finished
  assert.equal(S.petMood({ idleSecs: 90, heavyAgo: 20 }), 'walk');           // winding down after research
  assert.equal(S.petMood({ idleSecs: 90, busySecs: 130 }), 'walk');
  assert.equal(S.petMood({ idleSecs: 200, busySecs: 130 }), 'sleep');
});

test('REGRESSION: the usage level never makes the pet run', () => {
  assert.equal(S.petMood({ streamSecs: 5, burnPerHour: 999, pct: 99 }), 'walk');
  assert.equal(S.petMood({ idleSecs: 600, pct: 99 }), 'sleep');
  assert.equal(S.burnRate, undefined, 'no usage-based pet speed remains');
});

test('heavy-work detector in the page script matches thinking, tools and research, not plain text', () => {
  const src = fs.readFileSync(path.join(root, 'sniff.js'), 'utf8');
  const HEAVY = new Function(`${src.match(/const HEAVY = (\/.*\/);/)[0]} return HEAVY;`)();
  for (const line of [
    'data: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}',
    'data: {"type":"content_block_start","content_block":{"type":"tool_use","name":"x"}}',
    'data: {"type":"content_block_start","content_block":{"type":"server_tool_use","name":"web_search"}}',
    'data: {"type":"content_block_start","content_block":{"type":"web_search_tool_result"}}',
  ]) assert.ok(HEAVY.test(line), line);
  for (const line of ['data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"I was thinking about it"}}', 'event: completion']) {
    assert.ok(!HEAVY.test(line), line);
  }
});

test('weather and pet switches: both, or either, never neither', () => {
  assert.deepEqual(plain(S.cleanShow(true, true)), { weatherOn: true, petOn: true });
  assert.deepEqual(plain(S.cleanShow(true, false)), { weatherOn: true, petOn: false });
  assert.deepEqual(plain(S.cleanShow(false, true)), { weatherOn: false, petOn: true });
  assert.deepEqual(plain(S.cleanShow(false, false)), { weatherOn: true, petOn: false });
  assert.deepEqual(plain(S.cleanShow(undefined, undefined)), { weatherOn: true, petOn: false });
});

test('pet catalog: three species, five looks each, every look draws both poses', () => {
  assert.deepEqual(Object.keys(S.PETS), ['cat', 'dog', 'bird']);
  for (const [type, t] of Object.entries(S.PETS)) {
    assert.equal(Object.keys(t.variants).length, 5, `${type} should have five looks`);
    for (const key of Object.keys(t.variants)) {
      const svg = S.petMarkup(type, key);
      assert.match(svg, /^<svg class="cuw-pet-svg"/, `${type}/${key}`);
      assert.ok(svg.includes('class="stand"') && svg.includes('class="curl"'), `${type}/${key} needs standing and curled poses`);
      assert.ok(svg.includes('class="leg'), `${type}/${key} needs legs to animate`);
      assert.ok(S.petName(type, key), `${type}/${key} needs a name`);
      assert.doesNotMatch(svg, /undefined|NaN|\[object/, `${type}/${key} has a broken value`);
    }
  }
  assert.equal(S.petMarkup('dragon', 'red'), '');
  assert.equal(S.petMarkup('cat', 'nope'), '');
  assert.equal(S.petName('cat', 'persian'), 'Persian cat');
  assert.equal(S.petName('cat', 'black'), 'Black cat');
  assert.equal(S.firstVariant('dog'), 'golden');
  assert.ok(S.PETS.cat.variants.persian && S.PETS.cat.variants.siamese, 'cats include Persian and Siamese');
});

test('pet colours are valid hex values', () => {
  const hex = /^#[0-9a-f]{6}$/i;
  for (const t of Object.values(S.PETS)) for (const v of Object.values(t.variants)) {
    for (const k of ['p1', 'p2', 'p3', 'pt', 'eye', 'lid', 'stripe', 'ear', 'mask', 'spots', 'wing', 'hd', 'ck', 'crest', 'beak']) {
      if (v[k] !== undefined) assert.match(v[k], hex, `${v.name}.${k}`);
    }
  }
});

test('readability: water and weather sit behind the text and calm down while typing', () => {
  const css = fs.readFileSync(path.join(root, 'content.css'), 'utf8');
  assert.match(css, /\.cuw-host\s*\{\s*isolation:\s*isolate;/, 'the chat box must become its own stacking context');
  const block = (sel) => (css.match(new RegExp(`\\n${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`)) || [])[1] || '';
  assert.match(block('.cuw-overlay'), /z-index:\s*-1/, 'water must be behind the text');
  assert.match(block('.cuw-deco'), /z-index:\s*-1/, 'weather must be behind the text');
  assert.match(css, /\.cuw-deco\[data-typing="true"\]\s*\{\s*opacity:\s*\.3/, 'scene dims while typing');
  const pets = fs.readFileSync(path.join(root, 'pets.css'), 'utf8');
  assert.match(pets, /\.cuw-pet-layer\s*\{[^}]*position:\s*fixed[^}]*pointer-events:\s*none/s, 'the pet lives in its own non-clickable layer');
});

test('pet CSS covers every mood and every scene class exists', () => {
  const css = fs.readFileSync(path.join(root, 'pets.css'), 'utf8');
  for (const mood of ['sleep', 'walk', 'run']) assert.ok(css.includes(`[data-mood="${mood}"]`), `no styles for ${mood}`);
  assert.ok(css.includes('prefers-reduced-motion'), 'pets must respect reduced motion');
});

// ---------- package hygiene ----------
test('manifest references only files that exist and versions line up', () => {
  const man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const files = [...man.content_scripts.flatMap((c) => [...(c.js || []), ...(c.css || [])]), man.action.default_popup, man.background.service_worker, ...Object.values(man.icons)];
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), `missing ${f}`);
  assert.equal(man.manifest_version, 3);
  assert.deepEqual([...man.permissions].sort(), ['alarms', 'geolocation', 'storage']);
  assert.deepEqual([...man.host_permissions].sort(), ['https://api.open-meteo.com/*', 'https://claude.ai/*', 'https://geocoding-api.open-meteo.com/*']);
  assert.ok(Number(man.minimum_chrome_version) >= 111);
  assert.match(man.version, /^\d+\.\d+\.\d+$/);
});

test('credits name both people with the right roles', () => {
  assert.equal(S.CREDITS.creator.name, 'Naimur Rahman Sayem');
  assert.match(S.CREDITS.creator.title, /Growminion/);
  assert.equal(S.CREDITS.contributor.name, 'Nazrul Huda Sakib');
  for (const p of [S.CREDITS.creator, S.CREDITS.contributor]) for (const url of Object.values(p.links)) assert.match(url, /^https:\/\//);
});

test('no network host other than claude.ai and Open-Meteo is referenced by the code', () => {
  const allowed = /^(claude\.ai|api\.open-meteo\.com|geocoding-api\.open-meteo\.com|www\.w3\.org|sakibsphere\.com|www\.linkedin\.com|github\.com)$/;
  for (const f of ['content.js', 'usage.js', 'shared.js', 'scene-art.js', 'pets.js', 'sniff.js', 'popup.js', 'background.js', 'popup.html', 'content.css', 'scenes.css', 'pets.css', 'popup.css']) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) assert.match(m[1], allowed, `${f} references ${m[1]}`);
  }
});

test('house rules: no em dashes and no emoji in shipped source', () => {
  const emoji = /[\u{1F300}-\u{1FAFF}☀-➿⭐⬆⏰-⏿]/u;
  for (const f of ['content.js', 'usage.js', 'shared.js', 'scene-art.js', 'pets.js', 'pets.css', 'sniff.js', 'background.js', 'popup.js', 'popup.html', 'popup.css', 'content.css', 'scenes.css', 'README.md', 'CHANGELOG.md']) {
    const p = path.join(root, f);
    if (!fs.existsSync(p)) continue;
    const text = fs.readFileSync(p, 'utf8');
    assert.ok(!text.includes('—'), `${f} contains an em dash`);
    assert.ok(!emoji.test(text), `${f} contains an emoji`);
  }
});
