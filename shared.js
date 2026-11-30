// Shared by the content script and the popup: scenes, icons, defaults, model
// parsing, usage history and the pace forecast. Pure functions, no DOM access.
(() => {
  const svg = (body) =>
    `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

  const ICONS = {
    ship: svg('<path d="M12 3v10"/><path d="M12 4.5c3 1.8 5 4.7 5.5 8.5H12"/><path d="M11 6.5C8.5 8.4 6.6 10.8 6 13h5"/><path d="M4 15.5h16l-2.2 4H6.2z"/>'),
    rain: svg('<path d="M6.5 14A3.5 3.5 0 0 1 7 7a5 5 0 0 1 9.6 1.3A3.2 3.2 0 0 1 17 14z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>'),
    spring: svg('<circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="6.4" r="2.6"/><circle cx="17.3" cy="10.3" r="2.6"/><circle cx="15.3" cy="16.5" r="2.6"/><circle cx="8.7" cy="16.5" r="2.6"/><circle cx="6.7" cy="10.3" r="2.6"/>'),
    summer: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>'),
    autumn: svg('<path d="M20 4C10 4 5 9 5 15c0 1 .2 2 .5 3C7 19.2 8.5 20 10 20c6 0 10-6 10-16z"/><path d="M5.5 18.5L13 11"/>'),
    snow: svg('<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M9.6 4.6L12 7l2.4-2.4M9.6 19.4L12 17l2.4 2.4"/>'),
    night: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    water: svg('<path d="M12 3.5c3.5 4.2 6 7.2 6 10.5a6 6 0 0 1-12 0c0-3.3 2.5-6.3 6-10.5z"/>'),
    auto: svg('<path d="M4 7h10"/><path d="M4 12h16"/><path d="M4 17h7"/><circle cx="17" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>'),
    warn: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17.2v.1"/>'),
    refresh: svg('<path d="M20 11a8 8 0 0 0-14.5-4.2L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.2L20 15.5"/><path d="M20 20v-4.5h-4.5"/>'),
    bell: svg('<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    external: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    wind: svg('<path d="M3 8h10.5a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h15.5a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h7"/>'),
    fog: svg('<path d="M5 8h14"/><path d="M3 12h18"/><path d="M6 16h12"/><path d="M9 20h6"/>'),
    cloudy: svg('<path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 9.5a3.8 3.8 0 0 1 .5 8.5z"/>'),
    live: svg('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.4-4.4"/>'),
    locate: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>'),
    facebook: svg('<path d="M14.5 21v-7.5H17l.5-3h-3V8.8c0-.9.4-1.3 1.3-1.3h1.8V4.7c-.4 0-1.4-.2-2.6-.2-2.5 0-4 1.5-4 4.1v1.9H8.5v3h2.5V21"/>'),
    instagram: svg('<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17.2" cy="6.8" r=".6"/>'),
    linkedin: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16M8 7.8v.1M11.5 16v-3.2a2.4 2.4 0 0 1 4.8 0V16M11.5 10.5V16"/>'),
    github: svg('<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>'),
  };

  // Every atmosphere you can pick, in menu order
  const SCENES = [
    { key: 'ship', name: 'Ship on the sea' },
    { key: 'rain', name: 'Rain' },
    { key: 'spring', name: 'Spring' },
    { key: 'summer', name: 'Summer sun' },
    { key: 'autumn', name: 'Autumn' },
    { key: 'snow', name: 'Snow' },
    { key: 'night', name: 'Starry night' },
    { key: 'water', name: 'Plain water' },
    { key: 'wind', name: 'Windy' },
    { key: 'fog', name: 'Fog' },
    { key: 'cloudy', name: 'Cloudy' },
  ];
  const sceneName = (k) => (SCENES.find((s) => s.key === k) || { name: k }).name;

  // Default weather per model family. Add a family here and it is picked up everywhere.
  const SCENE_MAP = { opus: 'rain', sonnet: 'ship', haiku: 'spring', fable: 'summer', legacyOpus: 'night', legacySonnet: 'snow', other: 'ship' };
  const FAMILIES = ['opus', 'sonnet', 'haiku', 'fable'];

  const DEFAULTS = {
    enabled: true,
    metric: 'highest',
    intensity: 'normal',
    showBadge: true,
    scene: 'auto',
    sceneMap: SCENE_MAP,
    modelScenes: {},
    warnAt: 60,
    dangerAt: 85,
    alerts: true,
    tempUnit: 'c',
    weatherOn: true,
    petOn: false,
    petType: 'cat',
    petVariant: 'tabby',
  };

  // ---------- models ----------
  const KNOWN = new RegExp(`\\b(${FAMILIES.join('|')})\\b\\s*(\\d+(?:\\.\\d+)?)?`, 'i');
  const GENERIC = /^(?:claude\s+)?([a-z][a-z-]{2,})\s+(\d+(?:\.\d+)?)\b/i;

  // "Sonnet 5.5 Medium" -> { family: 'sonnet', version: 5.5 }.
  // With `strict` (text of an element known to be the model picker) an unknown
  // family such as "Mythos 5" is accepted too, so new models get their own key.
  function parseModel(text, strict = false) {
    const t = String(text || '').trim();
    const m = KNOWN.exec(t);
    if (m) return { family: m[1].toLowerCase(), version: m[2] ? parseFloat(m[2]) : null };
    if (strict) {
      const g = GENERIC.exec(t);
      if (g) return { family: g[1].toLowerCase(), version: parseFloat(g[2]) };
    }
    return { family: '', version: null };
  }

  // "Opus 5.5 Medium" -> "opus 5.5" (the key a per-model choice is saved under)
  function modelKey(text, strict = true) {
    const { family, version } = parseModel(text, strict);
    return family ? `${family}${version != null ? ' ' + version : ''}` : '';
  }
  const prettyModel = (key) => String(key).replace(/^\w/, (c) => c.toUpperCase());

  // Default weather for a model key such as "opus 5.5" or "mythos 5"
  function familyDefault(key, map) {
    const { family, version } = parseModel(key, true);
    const legacy = version != null && version < 5;
    if (family === 'opus') return legacy ? map.legacyOpus : map.opus;
    if (family === 'sonnet') return legacy ? map.legacySonnet : map.sonnet;
    if (family === 'haiku') return map.haiku;
    if (family === 'fable') return map.fable || map.other;
    return map.other;
  }

  // Scene for a model text, honouring live weather, a global lock and per-model choices.
  // `live` is the scene derived from real weather (or null when unknown or stale).
  function sceneFor(settings, modelText, live) {
    if (settings.scene === 'live' && live) return live;
    if (settings.scene && settings.scene !== 'auto' && settings.scene !== 'live') return settings.scene;
    const own = (settings.modelScenes || {})[modelKey(modelText)];
    if (own) return own;
    return familyDefault(modelKey(modelText), { ...SCENE_MAP, ...(settings.sceneMap || {}) });
  }

  // ---------- thresholds ----------
  function cleanThresholds(warn, danger) {
    const n = (v) => (v === null || v === undefined || v === '' ? NaN : Math.round(Number(v)));
    let w = n(warn);
    let d = n(danger);
    if (!Number.isFinite(w)) w = DEFAULTS.warnAt;
    if (!Number.isFinite(d)) d = DEFAULTS.dangerAt;
    w = Math.min(95, Math.max(5, w));
    d = Math.min(100, Math.max(w + 1, d));
    return { warn: w, danger: d };
  }

  // ---------- history and pace forecast ----------
  const DAY = 86400e3;
  const MAX_AGE = 8 * DAY;
  const MAX_SAMPLES = 700;
  const MIN_GAP = 4 * 60e3;

  // hist: { key: [[t, pct], ...] } (oldest first). Returns a new object.
  function addSamples(hist, metrics, now = Date.now()) {
    const next = {};
    for (const [k, v] of Object.entries(hist || {})) {
      const fresh = (v || []).filter((s) => Array.isArray(s) && now - s[0] <= MAX_AGE);
      if (fresh.length) next[k] = fresh;
    }
    for (const m of Object.values(metrics || {})) {
      const list = (next[m.key] = next[m.key] || []);
      const last = list[list.length - 1];
      const pct = Math.round(m.pct * 10) / 10;
      if (last && now - last[0] < MIN_GAP && Math.abs(pct - last[1]) < 1) continue;
      if (last && last[0] > now) continue; // clock went backwards
      list.push([now, pct]);
      if (list.length > MAX_SAMPLES) list.splice(0, list.length - MAX_SAMPLES);
    }
    return next;
  }

  // Estimate when a limit fills up at the recent pace.
  // Returns null when there is not enough signal, else
  // { minutesToFull, beforeReset } where beforeReset is null if the reset time is unknown.
  function forecast(samples, key, resetsAt, now = Date.now()) {
    if (!samples || samples.length < 2) return null;
    const lookback = key === 'five_hour' ? 90 * 60e3 : DAY;
    // Walk back from the newest sample while usage only goes up (same window)
    const tail = [];
    for (let i = samples.length - 1; i >= 0; i--) {
      const s = samples[i];
      if (now - s[0] > lookback) break;
      if (tail.length && s[1] > tail[tail.length - 1][1]) break; // usage dropped here: a reset
      tail.push(s);
    }
    if (tail.length < 2) return null;
    const first = tail[tail.length - 1], last = tail[0];
    const dt = last[0] - first[0], dp = last[1] - first[1];
    if (dt < 10 * 60e3 || dp < 1) return null;
    const perMs = dp / dt;
    const msToFull = (100 - last[1]) / perMs;
    if (!Number.isFinite(msToFull) || msToFull < 0) return null;
    const minutesToFull = Math.max(1, Math.round(msToFull / 60e3));
    if (minutesToFull > 3 * 24 * 60) return null; // too slow to be a useful warning
    const beforeReset = resetsAt ? now + msToFull < resetsAt : null;
    return { minutesToFull, beforeReset };
  }

  function formatMinutes(min) {
    if (min < 60) return `${min}m`;
    const h = Math.floor(min / 60), r = min % 60;
    if (h < 24) return r ? `${h}h ${r}m` : `${h}h`;
    const d = Math.floor(h / 24), hh = h % 24;
    return hh ? `${d}d ${hh}h` : `${d}d`;
  }

  function forecastText(f) {
    if (!f) return '';
    if (f.beforeReset === false) return 'Lasts until reset at this pace';
    return `Full in ~${formatMinutes(f.minutesToFull)} at this pace`;
  }

  // ---------- alerts ----------
  const ALERT_LEVELS = [80, 95];
  // Round the reset time so tiny jitter does not look like a new window
  const windowId = (resetsAt) => (resetsAt ? Math.round(resetsAt / 600e3) : 0);

  // state: { key: { w: windowId, fired: [80, 95] } }.
  // Returns { state, events: [{ key, kind: 'cross'|'reset', level? }] }
  function checkAlerts(state, metrics) {
    const next = { ...(state || {}) };
    const events = [];
    for (const m of Object.values(metrics || {})) {
      if (!m.resetsAt) continue; // cannot tell windows apart
      const w = windowId(m.resetsAt);
      let cur = next[m.key];
      if (!cur || cur.w !== w) {
        if (cur && cur.fired.length && m.pct < 20) events.push({ key: m.key, kind: 'reset' });
        cur = { w, fired: [] };
      }
      const fired = [...cur.fired];
      for (const lvl of ALERT_LEVELS) {
        if (m.pct >= lvl && !fired.includes(lvl)) fired.push(lvl);
      }
      const crossed = fired.filter((l) => !cur.fired.includes(l));
      if (crossed.length) events.push({ key: m.key, kind: 'cross', level: Math.max(...crossed) });
      next[m.key] = { w, fired };
    }
    return { state: next, events };
  }

  // ---------- live weather (Open-Meteo: free, no key) ----------
  const WMO = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Rain showers', 81: 'Rain showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Heavy snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail',
  };
  const SNOW_CODES = [71, 73, 75, 77, 85, 86];
  const RAIN_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];
  const FOG_CODES = [45, 48];
  const STORM_CODES = [95, 96, 99];
  // Temperatures (degrees C) and wind (km/h) where the scene changes
  const WEATHER_LIMITS = { snowC: 2, coldC: 12, windKmh: 30 };
  const LIVE_MAX_AGE = 3 * 3600e3;

  const weatherText = (code) => WMO[code] || 'Unknown conditions';

  // w: { code, tempC, windKmh, isDay } -> a scene key.
  // Falling rain or snow wins, then fog, then cold (very cold: snowfall, cold: wind),
  // then strong wind, then clouds, then a clear sun or a clear night.
  function sceneFromWeather(w) {
    const { code, tempC, windKmh, isDay } = w;
    if (SNOW_CODES.includes(code)) return 'snow';
    if (RAIN_CODES.includes(code)) return 'rain';
    if (FOG_CODES.includes(code)) return 'fog';
    if (tempC <= WEATHER_LIMITS.snowC) return 'snow';
    if (tempC <= WEATHER_LIMITS.coldC || windKmh >= WEATHER_LIMITS.windKmh) return 'wind';
    if (code === 2 || code === 3) return 'cloudy';
    return isDay ? 'summer' : 'night';
  }

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  // Open-Meteo forecast response -> the record the page and popup use
  function parseWeather(json, now = Date.now()) {
    const c = json && json.current;
    if (!c || num(c.temperature_2m) == null) return null;
    const d = json.daily || {};
    const w = {
      code: Number(c.weather_code),
      tempC: c.temperature_2m,
      feelsC: num(c.apparent_temperature) != null ? c.apparent_temperature : c.temperature_2m,
      windKmh: num(c.wind_speed_10m) || 0,
      isDay: c.is_day === 1,
      hiC: d.temperature_2m_max ? num(d.temperature_2m_max[0]) : null,
      loC: d.temperature_2m_min ? num(d.temperature_2m_min[0]) : null,
      tz: typeof json.timezone === 'string' ? json.timezone : '',
      fetchedAt: now,
    };
    w.scene = sceneFromWeather(w);
    w.text = weatherText(w.code);
    w.storm = STORM_CODES.includes(w.code);
    return w;
  }

  // The live scene, or null when there is no fresh reading
  const liveScene = (weather, now = Date.now()) =>
    weather && weather.scene && now - weather.fetchedAt < LIVE_MAX_AGE ? weather.scene : null;

  // About 1 km precision is plenty for weather and keeps the exact spot private
  const roundCoord = (n) => Math.round(Number(n) * 100) / 100;

  function weatherUrl(lat, lon) {
    return 'https://api.open-meteo.com/v1/forecast' +
      `?latitude=${roundCoord(lat)}&longitude=${roundCoord(lon)}` +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
      '&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto';
  }

  const geocodeUrl = (name) =>
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(String(name).trim())}&count=6&language=en&format=json`;

  function parseGeocode(json) {
    const list = (json && Array.isArray(json.results) ? json.results : []);
    return list
      .filter((r) => num(r.latitude) != null && num(r.longitude) != null && r.name)
      .map((r) => ({
        name: String(r.name),
        region: r.admin1 ? String(r.admin1) : '',
        country: r.country ? String(r.country) : '',
        lat: roundCoord(r.latitude),
        lon: roundCoord(r.longitude),
      }));
  }

  function formatTemp(c, unit = 'c') {
    if (num(c) == null) return '';
    return unit === 'f' ? `${Math.round((c * 9) / 5 + 32)}°F` : `${Math.round(c)}°C`;
  }

  // "Dhaka, Bangladesh" for a chosen city; "Near Dhaka" for the device location
  function placeLabel(loc, tz) {
    if (!loc) return '';
    if (loc.mode === 'device') {
      const city = String(tz || '').split('/').pop().replace(/_/g, ' ');
      return city ? `Near ${city}` : 'Your location';
    }
    return [loc.name, loc.country].filter(Boolean).join(', ');
  }

  // ---------- pet and weather together ----------
  // Weather scene and pet can both be on, or either one alone, but never neither.
  function cleanShow(weatherOn, petOn) {
    const p = !!petOn;
    const w = weatherOn !== false || !p; // if both would be off, the weather stays on
    return { weatherOn: w, petOn: p };
  }

  // How hard Claude seems to be working, from streaming activity in the page.
  //   streamSecs: how long the current reply has been streaming (0 when none)
  //   busySecs:   total streaming time in the last five minutes
  //   idleSecs:   seconds since anything happened
  //   burnPerHour: how fast the usage percentage is climbing
  // sleep: nothing going on. walk: a light reply or just finished. run: a long, heavy task.
  function petMood({ streamSecs = 0, busySecs = 0, idleSecs = Infinity, burnPerHour = 0 } = {}) {
    if (streamSecs > 0) {
      return streamSecs >= 25 || busySecs >= 100 || burnPerHour >= 30 ? 'run' : 'walk';
    }
    if (idleSecs < 40) return 'walk';                      // just stopped: settling down
    if (idleSecs < 150 && busySecs >= 100) return 'walk';  // cooling off after heavy work
    return 'sleep';
  }

  // Percentage points per hour over the last quarter hour (0 when flat or too little data)
  function burnRate(samples, now = Date.now()) {
    if (!samples || samples.length < 2) return 0;
    const recent = samples.filter((s) => now - s[0] <= 15 * 60e3);
    if (recent.length < 2) return 0;
    const first = recent[0], last = recent[recent.length - 1];
    const dt = last[0] - first[0], dp = last[1] - first[1];
    if (dt < 4 * 60e3 || dp <= 0) return 0;
    return (dp / dt) * 3600e3;
  }

  // ---------- credits ----------
  const CREDITS = {
    creator: {
      name: 'Naimur Rahman Saim',
      role: 'Created the concept and first prototype',
      title: 'Team Lead, Chrominian',
      links: {},
    },
    contributor: {
      name: 'Nazrul Huda Sakib',
      role: 'Rebuilt, fixed and extended it',
      title: "Sakib's Sphere",
      links: {
        linkedin: 'https://www.linkedin.com/in/sakibsphere',
        github: 'https://github.com/sakibsphere',
        site: 'https://sakibsphere.com',
      },
    },
  };

  self.CUW = {
    ICONS, SCENES, sceneName, SCENE_MAP, FAMILIES, DEFAULTS,
    parseModel, modelKey, prettyModel, familyDefault, sceneFor,
    cleanThresholds, addSamples, forecast, forecastText, formatMinutes,
    ALERT_LEVELS, checkAlerts,
    WEATHER_LIMITS, LIVE_MAX_AGE, weatherText, sceneFromWeather, parseWeather, liveScene,
    roundCoord, weatherUrl, geocodeUrl, parseGeocode, formatTemp, placeLabel,
    cleanShow, petMood, burnRate,
    CREDITS,
  };
})();
