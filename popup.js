const U = self.ClaudeUsage;
const S = self.CUW;
const $ = (id) => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';

const BASE_MODELS = ['opus 5.5', 'sonnet 5.5', 'haiku 5.5', 'fable 5.2'];
const FAMILY_ROWS = [
  ['opus', 'Opus 5.x'], ['sonnet', 'Sonnet 5.x'], ['haiku', 'Haiku'], ['fable', 'Fable'],
  ['legacyOpus', 'Older Opus (4.x)'], ['legacySonnet', 'Older Sonnet (4.x)'], ['other', 'Anything else'],
];

let settings = { ...S.DEFAULTS };
let usage = null;
let history = {};
let seenModels = [];
let modelSig = '';
let place = null;        // chosen location
let weather = null;      // latest real-weather reading
let weatherError = null;
let liveMessage = '';    // transient status next to the live card (permission denied, searching...)

function ago(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

const sceneOptions = (sel, defaultLabel) => {
  sel.replaceChildren();
  if (defaultLabel != null) sel.append(new Option(defaultLabel, ''));
  for (const sc of S.SCENES) sel.append(new Option(sc.name, sc.key));
};

// Only touch a control the person is not using right now
const idle = (el) => document.activeElement !== el;

// ---------- sparkline ----------
function sparkline(samples, key) {
  const span = key === 'five_hour' ? 24 * 3600e3 : 7 * 24 * 3600e3;
  const now = Date.now();
  const pts = (samples || []).filter((s) => now - s[0] <= span);
  if (pts.length < 3) return null;
  const W = 84, H = 22;
  const x = (t) => (((t - (now - span)) / span) * W).toFixed(1);
  const y = (p) => (H - 1.5 - (Math.min(100, Math.max(0, p)) / 100) * (H - 3)).toFixed(1);
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'spark');
  svg.setAttribute('aria-hidden', 'true');
  const base = document.createElementNS(SVGNS, 'line');
  base.setAttribute('x1', '0'); base.setAttribute('x2', String(W));
  base.setAttribute('y1', String(H - 1)); base.setAttribute('y2', String(H - 1));
  base.setAttribute('stroke', 'currentColor'); base.setAttribute('stroke-opacity', '.25');
  const line = document.createElementNS(SVGNS, 'polyline');
  line.setAttribute('points', pts.map((s) => `${x(s[0])},${y(s[1])}`).join(' '));
  line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'currentColor');
  line.setAttribute('stroke-width', '1.6'); line.setAttribute('stroke-linejoin', 'round'); line.setAttribute('stroke-linecap', 'round');
  svg.append(base, line);
  return svg;
}

// ---------- limits ----------
const shownBars = new Set();
function renderUsage() {
  const box = $('metrics');
  const focusKey = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.key;
  box.replaceChildren();
  const list = usage ? U.sortedMetrics(usage.metrics || {}) : [];
  const th = S.cleanThresholds(settings.warnAt, settings.dangerAt);

  if (!list.length) {
    const n = document.createElement('div');
    n.className = 'note';
    n.textContent = usage && usage.error
      ? `Could not read usage (${usage.error}). Open Settings, then Usage, on claude.ai once so the extension can learn where your usage comes from, then press refresh. If it still fails, copy the diagnostics from the Data and help section.`
      : 'Open claude.ai in a tab to load your usage.';
    box.append(n);
  }

  const driving = U.pickMetric(usage ? usage.metrics || {} : {}, settings.metric);
  for (const m of list) {
    const lvl = U.level(m.pct, th.warn, th.danger);
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'metric';
    row.dataset.level = lvl;
    row.dataset.key = m.key;
    row.setAttribute('aria-pressed', String(settings.metric === m.key));
    row.title = 'Make the water follow this limit';
    const reset = U.resetIn(m.resetsAt, m.resetText);
    const pace = S.forecastText(S.forecast(history[m.key], m.key, m.resetsAt));
    row.innerHTML = '<div class="r1"><span class="name"><span class="drop"></span><span class="n"></span></span><span class="pct"></span></div>' +
      '<div class="bar"><span></span><i></i><i></i></div><div class="r3"><div class="meta"><span class="reset"></span><span class="pace"></span></div></div>';
    row.querySelector('.n').textContent = m.label;
    if (driving && driving.key === m.key) row.querySelector('.drop').innerHTML = S.ICONS.water;
    row.querySelector('.pct').textContent = `${Math.round(m.pct)}%`;
    const ticks = row.querySelectorAll('.bar > i');
    ticks[0].style.left = `${th.warn}%`;
    ticks[1].style.left = `${th.danger}%`;
    row.querySelector('.reset').textContent = reset ? `Resets ${reset}` : '';
    row.querySelector('.pace').textContent = pace;
    const sp = sparkline(history[m.key], m.key);
    if (sp) row.querySelector('.r3').append(sp);
    row.addEventListener('click', () => chrome.storage.sync.set({ metric: m.key }));
    box.append(row);
    const fill = row.querySelector('.bar > span');
    const width = `${Math.max(m.pct, 1.5)}%`;
    // Animate the first time a bar appears, not on every background refresh
    if (shownBars.has(m.key)) fill.style.width = width;
    else requestAnimationFrame(() => { fill.style.width = width; shownBars.add(m.key); });
  }
  if (focusKey) { const again = box.querySelector(`[data-key="${CSS.escape(focusKey)}"]`); if (again) again.focus(); }

  if (usage && usage.error && list.length) {
    const n = document.createElement('div');
    n.className = 'note warn';
    n.textContent = `Showing the last known numbers. Latest refresh failed: ${usage.error}`;
    box.append(n);
  }
  $('followHighest').setAttribute('aria-pressed', String(settings.metric === 'highest' || !list.some((m) => m.key === settings.metric)));
  $('metricHint').hidden = list.length < 2;
  $('updated').textContent = usage && usage.fetchedAt ? `Updated ${ago(usage.fetchedAt)}. Refreshes every minute while claude.ai is open.` : '';
}

// ---------- weather ----------
let sceneGridBuilt = false;
function buildSceneGrid() {
  const grid = $('sceneGrid');
  const tiles = [{ key: 'auto', name: 'Auto by model' }, { key: 'live', name: 'Live weather' }, ...S.SCENES];
  for (const t of tiles) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.dataset.scene = t.key;
    b.setAttribute('role', 'radio');
    b.innerHTML = `${S.ICONS[t.key] || ''}<span></span>`;
    b.lastElementChild.textContent = t.name;
    b.addEventListener('click', () => { chrome.storage.sync.set({ scene: t.key }); preview(t.key); });
    b.addEventListener('mouseenter', () => preview(t.key));
    b.addEventListener('focus', () => preview(t.key));
    grid.append(b);
  }
  sceneGridBuilt = true;
}

// ---------- weather preview: the real scene artwork in a small chat box ----------
let stage = null;
let previewPct = 35;
let previewTheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
let stageKey = null;

// The scene a tile stands for ("Auto" shows the default for Sonnet, "Live" today's weather)
function sceneOf(key) {
  if (key === 'auto') return S.sceneFor({ ...settings, scene: 'auto', modelScenes: {} }, 'Sonnet 5.5', null);
  if (key === 'live') return S.liveScene(weather) || 'summer';
  return key;
}

function preview(key) {
  if (!stage) {
    const box = $('miniBox');
    const ov = document.createElement('div'); ov.className = 'cuw-overlay'; ov.innerHTML = S.waterMarkup();
    const dc = document.createElement('div'); dc.className = 'cuw-deco'; dc.innerHTML = S.decoMarkup();
    box.prepend(ov, dc);
    stage = { box, ov, dc };
  }
  stageKey = key;
  const scene = sceneOf(key);
  const th = S.cleanThresholds(settings.warnAt, settings.dangerAt);
  stage.box.dataset.theme = previewTheme;
  S.applyScene(stage.ov, stage.dc, { scene, pct: previewPct, warn: th.warn, danger: th.danger, theme: previewTheme, intensity: settings.intensity });
  const label = key === 'auto' ? `Auto: ${S.sceneName(scene)}` : key === 'live' ? `Live: ${S.sceneName(scene)}` : S.sceneName(scene);
  $('stageName').textContent = label;
  for (const b of $('stageLevel').children) b.classList.toggle('on', Number(b.dataset.v) === previewPct);
  for (const b of $('stageTheme').children) b.classList.toggle('on', b.dataset.v === previewTheme);
}
$('sceneGrid').addEventListener('mouseleave', () => preview(settings.scene || 'auto'));
$('stageLevel').addEventListener('click', (e) => { const v = e.target.dataset && e.target.dataset.v; if (v) { previewPct = Number(v); preview(stageKey || settings.scene || 'auto'); } });
$('stageTheme').addEventListener('click', (e) => { const v = e.target.dataset && e.target.dataset.v; if (v) { previewTheme = v; preview(stageKey || settings.scene || 'auto'); } });

function renderWeather() {
  if (!sceneGridBuilt) buildSceneGrid();
  const current = settings.scene || 'auto';
  if (!document.querySelector('#sceneGrid:hover')) preview(current);
  for (const b of $('sceneGrid').children) b.setAttribute('aria-checked', String(b.dataset.scene === current));

  const own = settings.modelScenes || {};
  const map = { ...S.SCENE_MAP, ...(settings.sceneMap || {}) };
  const keys = [...new Set([...BASE_MODELS, ...seenModels, ...Object.keys(own)])];
  const sig = keys.join('|');
  const list = $('modelList');
  if (sig !== modelSig) {
    modelSig = sig;
    list.replaceChildren();
    for (const key of keys) {
      const label = document.createElement('label');
      label.className = 'field';
      label.innerHTML = '<span></span><select></select>';
      label.firstElementChild.textContent = S.prettyModel(key);
      const sel = label.lastElementChild;
      sel.dataset.model = key;
      sel.addEventListener('change', async () => {
        const cur = (await chrome.storage.sync.get({ modelScenes: {} })).modelScenes;
        const next = { ...cur };
        if (sel.value) next[key] = sel.value; else delete next[key];
        chrome.storage.sync.set({ modelScenes: next, scene: 'auto' });
      });
      list.append(label);
    }
  }
  for (const sel of list.querySelectorAll('select')) {
    const key = sel.dataset.model;
    const def = S.sceneName(S.familyDefault(key, map));
    if (idle(sel)) { sceneOptions(sel, `Default (${def})`); sel.value = own[key] || ''; }
  }
  list.style.opacity = current === 'auto' ? '1' : '.55';
  $('modelLock').hidden = current === 'auto';
  renderLive();

  const fam = $('familyList');
  if (!fam.children.length) {
    for (const [k, name] of FAMILY_ROWS) {
      const label = document.createElement('label');
      label.className = 'field';
      label.innerHTML = '<span></span><select></select>';
      label.firstElementChild.textContent = name;
      const sel = label.lastElementChild;
      sel.dataset.map = k;
      sceneOptions(sel, null);
      sel.addEventListener('change', async () => {
        const { sceneMap } = await chrome.storage.sync.get({ sceneMap: S.SCENE_MAP });
        chrome.storage.sync.set({ sceneMap: { ...S.SCENE_MAP, ...sceneMap, [k]: sel.value }, scene: 'auto' });
      });
      fam.append(label);
    }
  }
  for (const sel of fam.querySelectorAll('select')) if (idle(sel)) sel.value = map[sel.dataset.map] || S.SCENE_MAP.other;
}

// ---------- live weather ----------
function renderLive() {
  const box = $('liveNow');
  box.replaceChildren();
  const unit = settings.tempUnit || 'c';
  for (const b of $('tempUnit').children) b.classList.toggle('on', b.dataset.v === unit);
  const add = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; box.append(d); };

  if (liveMessage) { add('empty', liveMessage); return; }
  if (!place) { add('empty', 'No place yet. Use your location or choose a city, then pick the Live weather tile.'); return; }
  if (!weather) {
    if (weatherError) add('err', `Could not get the weather (${weatherError.message}).`);
    else add('empty', `${S.placeLabel(place, '')}. Waiting for the first reading.`);
    return;
  }
  const scene = weather.scene;
  const fresh = !!S.liveScene(weather);
  const ico = document.createElement('span');
  ico.className = 'scene-ico';
  ico.innerHTML = S.ICONS[scene] || '';
  const big = document.createElement('div');
  big.className = 'big';
  big.textContent = S.formatTemp(weather.tempC, unit);
  const what = document.createElement('div');
  what.className = 'what';
  const hiLo = weather.hiC != null && weather.loC != null ? ` · ${S.formatTemp(weather.loC, unit)} to ${S.formatTemp(weather.hiC, unit)} today` : '';
  const b = document.createElement('b');
  b.textContent = `${weather.text}`;
  const l1 = document.createElement('span');
  l1.textContent = `${S.placeLabel(place, weather.tz)} · wind ${Math.round(weather.windKmh)} km/h${hiLo}`;
  const l2 = document.createElement('span');
  l2.textContent = `Weather scene: ${S.sceneName(scene)} · ${fresh ? `updated ${ago(weather.fetchedAt)}` : 'reading is old'}${weatherError ? ' · last refresh failed' : ''}`;
  what.append(b, l1, l2);
  box.append(ico, big, what);
}

async function requestWeather(force) {
  try { return await chrome.runtime.sendMessage({ type: 'cuw-weather-refresh', force: !!force }); } catch (_) { return null; }
}

// Save a place, get a reading, and switch Live weather on if nothing else was chosen
async function savePlace(loc) {
  liveMessage = 'Checking the weather...';
  renderLive();
  await chrome.storage.local.set({ location: loc, weather: null, weatherError: null });
  if ((settings.scene || 'auto') === 'auto') await chrome.storage.sync.set({ scene: 'live' });
  const res = await requestWeather(true);
  liveMessage = res && res.ok === false && res.reason === 'error' ? `Could not get the weather (${res.error}).` : '';
  await load();
}

$('useDevice').addEventListener('click', () => {
  if (!navigator.geolocation) { liveMessage = 'This browser cannot share a location.'; renderLive(); return; }
  liveMessage = 'Waiting for your browser to share the location...';
  renderLive();
  navigator.geolocation.getCurrentPosition(
    (pos) => savePlace({ mode: 'device', name: '', lat: S.roundCoord(pos.coords.latitude), lon: S.roundCoord(pos.coords.longitude) }),
    (err) => {
      liveMessage = err && err.code === 1
        ? 'Location was blocked. Allow it for this extension, or choose a city instead.'
        : 'Could not get your location. Choose a city instead.';
      renderLive();
    },
    { timeout: 12000, maximumAge: 600000 },
  );
});

$('toggleCity').addEventListener('click', () => {
  const box = $('cityBox');
  box.hidden = !box.hidden;
  $('toggleCity').setAttribute('aria-expanded', String(!box.hidden));
  if (!box.hidden) $('cityInput').focus();
});

$('cityForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('cityInput').value.trim();
  const out = $('cityResults');
  out.replaceChildren();
  const note = (t) => { const d = document.createElement('div'); d.className = 'none'; d.textContent = t; out.append(d); };
  if (q.length < 2) { note('Type at least two letters.'); return; }
  note('Searching...');
  let list = [];
  try {
    const res = await fetch(S.geocodeUrl(q));
    if (!res.ok) throw new Error(`service returned ${res.status}`);
    list = S.parseGeocode(await res.json());
  } catch (err) {
    out.replaceChildren(); note(`Search failed (${err.message || err}).`); return;
  }
  out.replaceChildren();
  if (!list.length) { note('No matching city. Try another spelling.'); return; }
  for (const r of list) {
    const b = document.createElement('button');
    b.type = 'button';
    const t = document.createElement('div'); t.textContent = r.name;
    const sub = document.createElement('span'); sub.textContent = [r.region, r.country].filter(Boolean).join(', ');
    b.append(t, sub);
    b.addEventListener('click', () => {
      out.replaceChildren(); $('cityBox').hidden = true; $('toggleCity').setAttribute('aria-expanded', 'false'); $('cityInput').value = '';
      savePlace({ mode: 'city', name: r.name, region: r.region, country: r.country, lat: r.lat, lon: r.lon });
    });
    out.append(b);
  }
});

$('tempUnit').addEventListener('click', (e) => { const v = e.target.dataset && e.target.dataset.v; if (v) chrome.storage.sync.set({ tempUnit: v }); });

// ---------- pet ----------
let previewMood = 'walk';
let petSig = '';
let previewKey = '';

function renderPet() {
  const show = S.cleanShow(settings.weatherOn, settings.petOn);
  $('weatherOn').checked = show.weatherOn;
  $('petOn').checked = show.petOn;
  $('petBox').classList.toggle('off', !show.petOn);
  const type = S.PETS[settings.petType] ? settings.petType : 'cat';
  const variant = S.PETS[type].variants[settings.petVariant] ? settings.petVariant : S.firstVariant(type);
  for (const b of $('petType').children) b.classList.toggle('on', b.dataset.v === type);
  for (const b of $('petMood').children) b.classList.toggle('on', b.dataset.v === previewMood);

  const sig = `${type}/${variant}`;
  if (sig !== petSig) {
    petSig = sig;
    const wrap = $('petVariants');
    wrap.replaceChildren();
    for (const [key, v] of Object.entries(S.PETS[type].variants)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'variant';
      b.dataset.key = key;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(key === variant));
      b.innerHTML = '<span class="sw"></span><span></span>';
      b.firstElementChild.style.background = `linear-gradient(135deg, ${v.p1} 0 50%, ${v.p2 || v.pt || v.p1} 50% 100%)`;
      b.lastElementChild.textContent = v.name;
      b.addEventListener('click', () => chrome.storage.sync.set({ petVariant: key, petOn: true }));
      wrap.append(b);
    }
  }
  const pv = $('petPreview');
  if (previewKey !== sig) {
    previewKey = sig;
    pv.querySelector('.cuw-pet-flip').innerHTML = S.petMarkup(type, variant);
    pv.dataset.type = type;
  }
  pv.dataset.mood = previewMood;
}

// Weather scene and pet: both, or either one, never neither
function setShow(weatherOn, petOn, changed) {
  const next = S.cleanShow(weatherOn, petOn);
  if (next.weatherOn !== weatherOn || next.petOn !== !!petOn) {
    const keep = changed === 'weatherOn' ? 'petOn' : 'weatherOn';
    const card = $(keep).closest('.show-card');
    card.classList.remove('nudge'); void card.offsetWidth; card.classList.add('nudge');
    setTimeout(() => card.classList.remove('nudge'), 900);
    $('showHint').classList.add('warn');
    setTimeout(() => $('showHint').classList.remove('warn'), 2200);
    renderPet();
    return;
  }
  chrome.storage.sync.set({ weatherOn: next.weatherOn, petOn: next.petOn });
}
$('weatherOn').addEventListener('change', (e) => setShow(e.target.checked, settings.petOn, 'weatherOn'));
$('petOn').addEventListener('change', (e) => setShow(settings.weatherOn !== false, e.target.checked, 'petOn'));

$('petType').addEventListener('click', (e) => {
  const v = e.target.dataset && e.target.dataset.v;
  if (!v || !S.PETS[v]) return;
  chrome.storage.sync.set({ petType: v, petVariant: S.firstVariant(v), petOn: true });
});
$('petMood').addEventListener('click', (e) => {
  const v = e.target.dataset && e.target.dataset.v;
  if (!v) return;
  previewMood = v;
  renderPet();
});

// ---------- credits ----------
function renderCredits() {
  const box = $('credits');
  const LINKS = [['linkedin', 'LinkedIn'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['github', 'GitHub'], ['site', 'Website']];
  const ICON = { site: 'globe' };
  const person = (kicker, p) => {
    const d = document.createElement('div');
    d.className = 'person';
    d.innerHTML = '<span class="kicker"></span><span class="nm"></span><span class="tt"></span><div class="links"></div>';
    d.querySelector('.kicker').textContent = kicker;
    d.querySelector('.nm').textContent = p.name;
    d.querySelector('.tt').textContent = p.title;
    const links = d.querySelector('.links');
    for (const [k, label] of LINKS) {
      if (!p.links[k]) continue;
      const a = document.createElement('a');
      a.href = p.links[k]; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.title = k === 'site' ? `${p.title} website` : `${p.name} on ${label}`; a.setAttribute('aria-label', a.title);
      a.innerHTML = S.ICONS[ICON[k] || k] || '';
      links.append(a);
    }
    if (!links.children.length) links.remove();
    return d;
  };
  box.replaceChildren(person('Created by', S.CREDITS.creator), person('Rebuilt by', S.CREDITS.contributor));
}

// ---------- settings ----------
function renderSettings() {
  $('enabled').checked = settings.enabled;
  $('showBadge').checked = settings.showBadge;
  $('alerts').checked = settings.alerts;
  for (const b of $('intensity').children) b.classList.toggle('on', b.dataset.v === settings.intensity);
  const th = S.cleanThresholds(settings.warnAt, settings.dangerAt);
  if (idle($('warnAt'))) $('warnAt').value = th.warn;
  if (idle($('dangerAt'))) $('dangerAt').value = th.danger;
}

async function load() {
  settings = await chrome.storage.sync.get(S.DEFAULTS);
  const l = await chrome.storage.local.get({ usage: null, history: {}, seenModels: [], location: null, weather: null, weatherError: null });
  usage = l.usage; history = l.history || {}; seenModels = l.seenModels || [];
  place = l.location; weather = l.weather; weatherError = l.weatherError;
  renderSettings();
  renderUsage();
  renderWeather();
  renderPet();
}

// ---------- events ----------
$('enabled').addEventListener('change', (e) => chrome.storage.sync.set({ enabled: e.target.checked }));
$('showBadge').addEventListener('change', (e) => chrome.storage.sync.set({ showBadge: e.target.checked }));
$('alerts').addEventListener('change', (e) => chrome.storage.sync.set({ alerts: e.target.checked }));
$('intensity').addEventListener('click', (e) => { const v = e.target.dataset && e.target.dataset.v; if (v) chrome.storage.sync.set({ intensity: v }); });
$('followHighest').addEventListener('click', () => chrome.storage.sync.set({ metric: 'highest' }));

function saveThresholds() {
  const th = S.cleanThresholds($('warnAt').value, $('dangerAt').value);
  $('warnAt').value = th.warn;
  $('dangerAt').value = th.danger;
  chrome.storage.sync.set({ warnAt: th.warn, dangerAt: th.danger });
}
$('warnAt').addEventListener('change', saveThresholds);
$('dangerAt').addEventListener('change', saveThresholds);

async function claudeTabs() { return chrome.tabs.query({ url: 'https://claude.ai/*' }); }

$('refresh').addEventListener('click', async () => {
  const btn = $('refresh');
  btn.disabled = true; btn.classList.add('spin');
  const tabs = await claudeTabs();
  if (!tabs.length) $('updated').textContent = 'Open claude.ai in a tab to refresh.';
  await Promise.all(tabs.map((t) => chrome.tabs.sendMessage(t.id, { type: 'cuw-refresh' }).catch(() => null)));
  btn.disabled = false; btn.classList.remove('spin');
  if (tabs.length) load();
});

$('previewAlert').addEventListener('click', async () => {
  const tabs = await claudeTabs();
  if (!tabs.length) { $('updated').textContent = 'Open claude.ai in a tab to preview the alert.'; return; }
  await Promise.all(tabs.map((t) => chrome.tabs.sendMessage(t.id, { type: 'cuw-toast-test' }).catch(() => null)));
});

// Two-step buttons: the first click arms them, the second one does it
function confirmButton(id, label, action) {
  const btn = $(id);
  let timer = null;
  btn.addEventListener('click', async () => {
    if (!btn.classList.contains('confirm')) {
      btn.classList.add('confirm'); btn.textContent = 'Click again to confirm';
      timer = setTimeout(() => { btn.classList.remove('confirm'); btn.textContent = label; }, 3000);
      return;
    }
    clearTimeout(timer);
    btn.classList.remove('confirm'); btn.textContent = label;
    await action();
    load();
  });
}
confirmButton('clearHistory', 'Clear history', () => chrome.storage.local.set({ history: {}, alerts: {} }));
confirmButton('resetAll', 'Reset settings', () => chrome.storage.sync.clear());

$('copyDiag').addEventListener('click', async () => {
  const { diag = [], endpoint = null, usage: u = null, history: h = {} } = await chrome.storage.local.get(['diag', 'endpoint', 'usage', 'history']);
  const report = {
    extension: chrome.runtime.getManifest().version,
    browser: navigator.userAgent,
    learnedEndpoint: endpoint,
    lastError: (u && u.error) || null,
    parsedKeys: u && u.metrics ? Object.keys(u.metrics) : [],
    historySamples: Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v.length])),
    attempts: diag.map((d) => ({ ...d, at: new Date(d.at).toISOString() })),
  };
  const btn = $('copyDiag');
  try {
    await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    btn.textContent = 'Copied';
  } catch (_) {
    btn.textContent = 'Copy failed';
  }
  setTimeout(() => { btn.textContent = 'Copy diagnostics'; }, 1500);
});

chrome.storage.onChanged.addListener((changes, area) => {
  // The page logs request diagnostics every minute; that never changes what the popup shows
  if (area === 'local' && Object.keys(changes).every((k) => k === 'diag' || k === 'endpoint')) return;
  load();
});

// Remember which sections are open (a convenience only: fine if storage is blocked)
document.querySelectorAll('details.group').forEach((d) => {
  try { const v = localStorage.getItem(`open:${d.id}`); if (v !== null) d.open = v === '1'; } catch (_) { /* ignore */ }
  d.addEventListener('toggle', () => { try { localStorage.setItem(`open:${d.id}`, d.open ? '1' : '0'); } catch (_) { /* ignore */ } });
});

document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = S.ICONS[el.dataset.icon] || ''; });
$('version').textContent = `v${chrome.runtime.getManifest().version}`;
renderCredits();
load();
