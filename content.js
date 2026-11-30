// Draws usage as water inside the claude.ai chat box.
(() => {
  const U = self.ClaudeUsage;
  const S = self.CUW;
  const { DEFAULTS, SCENES } = S;
  const POLL_MS = 60_000;

  let settings = { ...DEFAULTS };
  let metrics = {};
  let error = null;
  let box = null, overlay = null, water = null, badge = null, deco = null;
  let model = '';
  let lastPct = null, lastKey = null;
  let histCache = {}; // usage history per limit, mirrored from chrome.storage.local
  let petEl = null, petWalker = null, petFlip = null, petKey = '';
  let weather = null; // latest real-weather reading from the background worker
  let place = null;   // chosen location (for the label tooltip)
  let dead = false; // set when the extension was reloaded or updated under this page

  // After an extension reload the old content script keeps running without
  // access to chrome.*; stop quietly instead of throwing every minute.
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (_) { return false; } };
  const timers = [];
  const observers = [];
  function every(fn, ms) {
    timers.push(setInterval(() => { if (dead) return; if (!alive()) return shutdown(); fn(); }, ms));
  }
  function shutdown() {
    dead = true;
    timers.forEach(clearInterval);
    observers.forEach((o) => o.disconnect());
    bumpTimers.forEach(clearTimeout);
    detach();
    document.querySelector('.cuw-toast')?.remove();
  }

  // ---------- data ----------
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
  const DEFAULT_ENDPOINT = '/api/organizations/{org}/usage';
  let endpoint = null; // learned from the app's own traffic, e.g. when you open Settings > Usage
  let diag = [];

  function note(entry) {
    diag = [...diag, { at: Date.now(), ...entry }].slice(-15);
    chrome.storage.local.set({ diag });
  }

  function orgFromCookie() {
    const m = document.cookie.match(/(?:^|;\s*)lastActiveOrg=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }

  // Requests go through the page itself (sniff.js), so they are identical to
  // the app's own calls: same origin, same cookies.
  const pending = new Map();
  let seq = 0;
  function pageFetch(url) {
    return new Promise((resolve) => {
      const id = ++seq;
      const timer = setTimeout(() => { pending.delete(id); resolve({ status: 0, json: null, error: 'timeout' }); }, 15000);
      pending.set(id, (r) => { clearTimeout(timer); resolve(r); });
      window.postMessage({ __cuw: 'fetch', id, url }, location.origin);
    });
  }

  async function orgCandidates() {
    const list = [];
    const fromCookie = orgFromCookie();
    if (fromCookie) list.push(fromCookie);
    const r = await pageFetch('/api/organizations');
    note({ path: '/api/organizations', status: r.status, count: Array.isArray(r.json) ? r.json.length : undefined, error: r.error });
    if (r.status === 401 || r.status === 403) {
      if (!list.length) throw new Error(`Not signed in (organizations ${r.status})`);
      return list;
    }
    const arr = Array.isArray(r.json) ? r.json : (r.json && r.json.organizations) || [];
    const score = (o) => {
      const caps = o.capabilities || [];
      return (caps.includes('chat') ? 2 : 0) + (caps.some((c) => /claude_(pro|max|team|enterprise)|raven/i.test(c)) ? 1 : 0);
    };
    [...arr].sort((a, b) => score(b) - score(a)).forEach((o) => { if (o.uuid && !list.includes(o.uuid)) list.push(o.uuid); });
    return list;
  }

  async function usageFor(tpl, org) {
    const url = tpl.replace('{org}', org);
    const r = await pageFetch(url);
    const m = r.json ? U.extract(r.json, /\/usage(\?|$)/.test(url) ? 'percent' : 'windows') : {};
    note({
      path: tpl, status: r.status, error: r.error,
      keys: r.json && typeof r.json === 'object' ? Object.keys(r.json).slice(0, 20) : undefined,
      parsed: Object.keys(m),
    });
    if (r.json && !Object.keys(m).length) console.warn('[Usage Water] Unrecognized usage response from', url, r.json);
    return { status: r.status, metrics: m };
  }

  let orgId = null;
  async function fetchUsage() {
    const templates = [...new Set([endpoint, DEFAULT_ENDPOINT].filter(Boolean))];
    if (orgId) {
      for (const t of templates) {
        const res = await usageFor(t, orgId);
        if (Object.keys(res.metrics).length) return res.metrics;
      }
    }
    const tried = [];
    for (const id of await orgCandidates()) {
      for (const t of templates) {
        const res = await usageFor(t, id);
        tried.push(res.status || 'no response');
        if (Object.keys(res.metrics).length) { orgId = id; return res.metrics; }
      }
    }
    orgId = null;
    if (!tried.length) throw new Error('No organization found for this account');
    throw new Error(`usage request returned ${tried.join(', ')}`);
  }

  function accept(m, source) {
    if (!Object.keys(m).length) return false;
    metrics = { ...metrics, ...m };
    error = null;
    chrome.storage.local.set({ usage: { metrics, error, fetchedAt: Date.now(), source } });
    track();
    render();
    return true;
  }

  // Keep a short usage history (for the pace forecast and the popup charts) and
  // raise an alert when a limit crosses 80% or 95%.
  let tracking = false;
  function track() {
    if (tracking) return;
    tracking = true;
    chrome.storage.local.get({ history: {}, alerts: {} }, (l) => {
      tracking = false;
      if (chrome.runtime.lastError) return;
      histCache = S.addSamples(l.history, metrics);
      chrome.storage.local.set({ history: histCache });
      const res = S.checkAlerts(l.alerts, metrics);
      chrome.storage.local.set({ alerts: res.state });
      if (settings.enabled && settings.alerts) res.events.forEach(announce);
    });
  }

  function announce(ev) {
    const m = metrics[ev.key];
    if (!m) return;
    if (ev.kind === 'reset') return toast('check', `${m.label} limit reset`, 'Your usage window started over.');
    const reset = U.resetIn(m.resetsAt, m.resetText);
    toast('warn', `${m.label} at ${Math.round(m.pct)}%`, reset ? `Resets ${reset}.` : 'You are close to this limit.', ev.level >= 95);
  }

  let inflight = null;
  async function refresh() {
    if (inflight) return inflight;
    inflight = (async () => {
      try {
        const m = await fetchUsage();
        metrics = {}; // fresh full snapshot
        accept(m, 'api');
      } catch (e) {
        error = String(e.message || e);
        // Keep showing the last good numbers from sniffing/scraping if we have them
        chrome.storage.local.set({ usage: { metrics, error, fetchedAt: Date.now(), source: 'error' } });
        render();
      }
    })().finally(() => { inflight = null; });
    return inflight;
  }

  // Messages from the page script
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || !e.data.__cuw) return;
    const d = e.data;
    if (d.__cuw === 'fetched' && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); return; }
    if (d.__cuw === 'activity') { onActivity(d); return; }
    if (d.__cuw !== 'sniff') return;
    let path = '';
    try { path = new URL(d.url, location.origin).pathname; } catch (_) {}
    const scale = d.kind === 'json' ? (/\/usage$/.test(path) ? 'percent' : 'windows') : 'auto';
    const m = U.extract(d.data, scale);
    if (!Object.keys(m).length) return;
    // Only an endpoint whose last segment is about usage may become the polled address
    if (d.kind === 'json' && path && !/completion/.test(path) && /usage/i.test(path.split('/').pop() || '')) {
      const tpl = path.replace(UUID, '{org}');
      if (tpl !== endpoint) { endpoint = tpl; chrome.storage.local.set({ endpoint }); }
      const org = (path.match(UUID) || [])[0];
      if (org) orgId = org;
    }
    note({ path: path.replace(UUID, '{org}'), status: 200, via: d.kind === 'stream' ? 'chat stream' : 'app request', parsed: Object.keys(m) });
    accept(m, d.kind);
  });

  // On Settings > Usage, read the numbers straight off the page as a fallback
  setInterval(() => {
    if (!/^\/settings\/usage/.test(location.pathname)) return;
    const m = U.scrapeUsagePage((document.body && document.body.innerText) || '');
    if (Object.keys(m).length && (error || !Object.keys(metrics).length)) accept(m, 'page');
  }, 3000);

  // ---------- DOM ----------
  function findEditor() {
    return document.querySelector('div.ProseMirror[contenteditable="true"]') ||
           document.querySelector('[contenteditable="true"][role="textbox"]') ||
           document.querySelector('fieldset [contenteditable="true"]') ||
           document.querySelector('main textarea, fieldset textarea');
  }

  const transparent = (c) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);

  // The chat box is the nearest rounded ancestor that has a background or border.
  function findBox(editor) {
    let el = editor.parentElement, fallback = null;
    for (let i = 0; el && i < 12 && el !== document.body; i++, el = el.parentElement) {
      const cs = getComputedStyle(el);
      const radius = parseFloat(cs.borderTopLeftRadius) || 0;
      const w = el.getBoundingClientRect().width;
      if (radius < 8 || w < 260) continue;
      if (!transparent(cs.backgroundColor)) return el;
      if (!fallback && (parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none')) fallback = el;
    }
    return fallback || editor.parentElement;
  }

  function luminance(color) {
    const m = color.match(/[\d.]+/g);
    if (!m) return 1;
    const [r, g, b] = m.map(Number);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }

  function isDark(el) {
    for (let n = el; n; n = n.parentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      if (!transparent(bg)) return luminance(bg) < 0.45;
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'cuw-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = `
      <div class="cuw-water">
        <div class="cuw-wave cuw-w1"></div>
        <div class="cuw-wave cuw-w2"></div>
        <div class="cuw-body"></div>
        <div class="cuw-bubbles"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      </div>`;
    water = overlay.firstElementChild;

    // Decorations drawn normally (no blending) above the water: ship and snow
    deco = document.createElement('div');
    deco.className = 'cuw-deco';
    deco.setAttribute('aria-hidden', 'true');
    const r = (a, b) => a + Math.random() * (b - a);
    const f1 = (n) => n.toFixed(1);

    // Snow
    const flakes = Array.from({ length: 34 }, (_, i) => {
      const big = i % 5 === 0;
      const size = big ? r(9, 15) : r(2, 5.5);
      return `<i class="${big ? 'big' : ''}" style="--x:${f1(r(0, 100))}%;--s:${f1(size)}px;` +
        `--d:${f1(r(5, 12))}s;--delay:-${f1(r(0, 12))}s;--dx:${Math.round(r(-20, 20))}px"></i>`;
    }).join('');

    // Spring: leaves and blossom petals drifting down from the branch (top right)
    const leaves = Array.from({ length: 26 }, (_, i) => {
      const kind = i % 3 === 0 ? 'petal' : i % 3 === 1 ? 'leaf' : 'leaf light';
      return `<i style="--x:${f1(r(38, 96))}%;--s:${f1(r(7, 12))}px;--d:${f1(r(6, 11))}s;--delay:-${f1(r(0, 11))}s;` +
        `--dx:${Math.round(r(-160, -30))}px;--sw:${f1(r(1.6, 3))}s;--rot:${Math.round(r(90, 320))}deg"><b class="${kind}"></b></i>`;
    }).join('');
    const flowers = [12, 31, 55, 74, 90].map((x, i) =>
      `<span class="cuw-flower" style="--x:${x}%;--h:${f1(r(8, 14))}px;--c:${['#f4a7c0', '#ffd166', '#ffffff', '#f7b5d0', '#ffe08a'][i]};--delay:-${f1(r(0, 3))}s"></span>`).join('');

    // Rain
    const drops = Array.from({ length: 56 }, () =>
      `<i style="--x:${f1(r(-5, 105))}%;--l:${f1(r(10, 20))}px;--d:${f1(r(0.55, 1.05))}s;--delay:-${f1(r(0, 1.2))}s"></i>`).join('');
    const splashes = Array.from({ length: 10 }, () =>
      `<span style="--x:${f1(r(4, 96))}%;--d:${f1(r(0.8, 1.6))}s;--delay:-${f1(r(0, 1.6))}s"></span>`).join('');

    // Night
    const stars = Array.from({ length: 40 }, () =>
      `<i style="--x:${f1(r(1, 99))}%;--y:${f1(r(2, 92))}%;--s:${f1(r(1, 2.6))}px;--d:${f1(r(1.8, 4.5))}s;--delay:-${f1(r(0, 4))}s"></i>`).join('');

    // Wind: long streaks racing across, and a few leaves tumbling along with them
    const gusts = Array.from({ length: 22 }, () =>
      `<i style="--y:${f1(r(6, 86))}%;--w:${Math.round(r(34, 110))}px;--d:${f1(r(1.1, 2.6))}s;--delay:-${f1(r(0, 2.6))}s"></i>`).join('');
    const blown = Array.from({ length: 9 }, (_, i) =>
      `<i style="--y:${f1(r(10, 70))}%;--s:${f1(r(6, 10))}px;--d:${f1(r(2.4, 4.6))}s;--delay:-${f1(r(0, 4.6))}s;--dy:${Math.round(r(-18, 26))}px">` +
      `<b class="${i % 2 ? 'light' : ''}"></b></i>`).join('');

    deco.innerHTML = `
      <div class="cuw-ship-track"><div class="cuw-ship-sail"><div class="cuw-ship-bob">
        <svg viewBox="0 0 48 40" width="56" height="47" class="cuw-ship">
          <path class="flag" d="M24.6 2.2 L31.5 4.4 L24.6 6.6 Z"/>
          <rect class="mast" x="23.2" y="2.2" width="1.6" height="26"/>
          <path class="sail" d="M25.4 6.2 C31 11 35 18 36.6 26 L25.4 26 Z"/>
          <path class="sail2" d="M22.6 9 C18.5 14 14.5 20 12.4 26 L22.6 26 Z"/>
          <path class="hull" d="M5 27.5 H43 C41.5 32 38.5 35 34 35.5 H14 C9.5 35 6.5 32 5 27.5 Z"/>
          <path class="stripe" d="M7.2 30 H40.8 C40.4 30.9 40 31.6 39.5 32.2 H8.5 C8 31.6 7.6 30.9 7.2 30 Z"/>
          <circle class="port" cx="17" cy="33" r="0.9"/><circle class="port" cx="24" cy="33.3" r="0.9"/><circle class="port" cx="31" cy="33" r="0.9"/>
        </svg>
      </div></div></div>

      <div class="cuw-snow cuw-particles">${flakes}</div>

      <div class="cuw-spring">
        <svg class="cuw-branch" viewBox="0 0 160 70" width="170" height="74">
          <path class="wood" d="M160 6 C130 8 112 14 92 24 C78 31 64 34 46 33 C60 30 74 26 86 19 C70 22 58 20 48 14 C62 17 76 17 90 14 C112 8 134 2 160 0 Z"/>
          <path class="wood" d="M104 18 C100 30 94 40 84 48 C92 38 96 28 98 20 Z"/>
          <g class="lv"><ellipse cx="52" cy="30" rx="9" ry="4" transform="rotate(-25 52 30)"/><ellipse cx="66" cy="36" rx="8" ry="3.6" transform="rotate(20 66 36)"/>
            <ellipse cx="86" cy="50" rx="8" ry="3.6" transform="rotate(-50 86 50)"/><ellipse cx="120" cy="20" rx="9" ry="4" transform="rotate(15 120 20)"/>
            <ellipse cx="140" cy="12" rx="8" ry="3.5" transform="rotate(-10 140 12)"/></g>
          <g class="lv2"><ellipse cx="60" cy="18" rx="8" ry="3.4" transform="rotate(-40 60 18)"/><ellipse cx="98" cy="36" rx="7" ry="3.2" transform="rotate(60 98 36)"/>
            <ellipse cx="128" cy="6" rx="7" ry="3" transform="rotate(-20 128 6)"/></g>
          <g class="bl"><circle cx="74" cy="24" r="4.4"/><circle cx="108" cy="12" r="4"/><circle cx="92" cy="44" r="3.8"/><circle cx="46" cy="22" r="3.4"/><circle cx="150" cy="8" r="3.6"/></g>
          <g class="blc"><circle cx="74" cy="24" r="1.5"/><circle cx="108" cy="12" r="1.4"/><circle cx="92" cy="44" r="1.3"/><circle cx="46" cy="22" r="1.2"/><circle cx="150" cy="8" r="1.2"/></g>
        </svg>
        <div class="cuw-leaves cuw-particles">${leaves}</div>
        <div class="cuw-surface">${flowers}</div>
      </div>

      <div class="cuw-rain">
        <div class="cuw-clouds"><span></span><span></span><span></span></div>
        <div class="cuw-drops cuw-particles">${drops}</div>
        <div class="cuw-surface">${splashes}</div>
        <div class="cuw-flash"></div>
      </div>

      <div class="cuw-summer">
        <div class="cuw-sun"><i></i></div>
        <svg class="cuw-gull g1" viewBox="0 0 20 8" width="18" height="7"><path d="M1 6 Q5 0 10 5 Q15 0 19 6"/></svg>
        <svg class="cuw-gull g2" viewBox="0 0 20 8" width="13" height="5"><path d="M1 6 Q5 0 10 5 Q15 0 19 6"/></svg>
        <div class="cuw-surface">${Array.from({ length: 9 }, () => `<span style="--x:${f1(r(4, 96))}%;--d:${f1(r(1.6, 3.2))}s;--delay:-${f1(r(0, 3))}s"></span>`).join('')}</div>
      </div>

      <div class="cuw-night">
        <div class="cuw-sky">${stars}<b class="cuw-shoot"></b></div>
        <div class="cuw-moon"></div>
        <div class="cuw-surface"><span class="cuw-glow"></span></div>
      </div>

      <div class="cuw-wind">
        <div class="cuw-gusts cuw-particles">${gusts}</div>
        <div class="cuw-blown cuw-particles">${blown}</div>
      </div>

      <div class="cuw-fog"><span></span><span></span><span></span></div>

      <div class="cuw-cloudy">
        <div class="cuw-clouds cuw-clouds--soft"><span></span><span></span><span></span><span></span></div>
      </div>
`;

    badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'cuw-badge';
    badge.innerHTML = '<span class="cuw-badge-i"></span><span class="cuw-badge-t"></span>';
    badge.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleMenu(); });
    badge.setAttribute('aria-haspopup', 'menu');
    badge.addEventListener('mousedown', (e) => e.stopPropagation());
  }

  function attach() {
    if (!settings.enabled) return detach();
    const editor = findEditor();
    if (!editor) return;
    // Cheap exit while the box is still in place (this runs on every page mutation)
    if (box && box.isConnected && box.contains(editor) && overlay && box.contains(overlay)) return;
    const b = findBox(editor);
    if (!b) return;
    if (b === box && b.contains(overlay)) return;
    detach();
    if (!overlay) build();
    box = b;
    box.classList.add('cuw-host');
    if (getComputedStyle(box).position === 'static') box.classList.add('cuw-relative');
    // The water is drawn behind the text, so inner wrappers must not paint over it
    for (let el = editor.parentElement; el && el !== box; el = el.parentElement) {
      if (!transparent(getComputedStyle(el).backgroundColor)) { el.classList.add('cuw-clear'); cleared.push(el); }
    }
    box.prepend(overlay, deco);
    // Re-fit the scene when the chat box grows or shrinks (e.g. the compact Cowork box)
    if (!self.__cuwRO) self.__cuwRO = new ResizeObserver(() => render());
    self.__cuwRO.disconnect();
    self.__cuwRO.observe(box);
    // Badge sits just above the box, unless the box clips its overflow
    const clips = getComputedStyle(box).overflow !== 'visible';
    badge.classList.toggle('cuw-inside', clips);
    box.append(badge);
    lastPct = null;
    render();
  }

  const cleared = []; // inner wrappers made transparent while the water is on
  function detach() {
    overlay?.remove(); badge?.remove(); deco?.remove(); menu?.remove();
    box?.classList.remove('cuw-host', 'cuw-relative');
    cleared.splice(0).forEach((el) => el.classList.remove('cuw-clear'));
    box = null;
    hidePet();
  }

  // Which model is picked in the composer (e.g. "Sonnet 5.5 Medium")
  const FAMILY_RE = new RegExp(`\\b(${S.FAMILIES.join('|')})\\b[^\\n]{0,12}`, 'i');
  function detectModel() {
    const roots = [box, document.querySelector('fieldset'), box && box.parentElement].filter(Boolean);
    // 1. Elements that are clearly the model picker: any "Name 5.5" text counts,
    //    so a model family this extension has never heard of still gets its own key.
    const pickerSel = '[data-testid*="model" i], button[aria-label*="model" i]';
    for (const root of roots) {
      for (const el of root.querySelectorAll(pickerSel)) {
        const t = (el.textContent || '').trim();
        if (t && t.length < 60 && S.modelKey(t, true)) return t;
      }
    }
    // 2. Any button that names a known family
    for (const root of roots) {
      for (const el of root.querySelectorAll('button')) {
        const t = (el.textContent || '').trim();
        const m = FAMILY_RE.exec(t);
        if (m && t.length < 60) return m[0].trim();
      }
    }
    return '';
  }

  // With the weather scene switched off the water stays plain (the pet may still be on)
  const sceneFor = () => (S.cleanShow(settings.weatherOn, settings.petOn).weatherOn
    ? S.sceneFor(settings, model, S.liveScene(weather))
    : 'water');

  // ---------- pet ----------
  // How busy Claude is: the page script reports when a reply is streaming
  const act = { since: null, lastAt: 0, runs: [] }; // runs: finished streams as [start, end] in ms
  const pet = { x: 12, dir: 1, speed: 0, target: 0, raf: 0, last: 0, turnAt: 0, mood: '', max: 300 };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function onActivity(d) {
    const now = Date.now();
    if (d.phase === 'start') act.since = now;
    else if (d.phase === 'end') { if (act.since) act.runs.push([act.since, now]); act.since = null; }
    act.lastAt = now;
    act.runs = act.runs.filter((r) => now - r[1] < 6 * 60e3);
    updateMood();
  }

  // Seconds spent streaming in the last five minutes, counting the reply in progress
  function busySecs(now) {
    const from = now - 5 * 60e3;
    let ms = 0;
    for (const [a, b] of act.runs) ms += Math.max(0, b - Math.max(a, from));
    if (act.since) ms += now - Math.max(act.since, from);
    return ms / 1000;
  }

  function currentMood() {
    const now = Date.now();
    return S.petMood({
      streamSecs: act.since ? (now - act.since) / 1000 : 0,
      busySecs: busySecs(now),
      idleSecs: act.lastAt ? (now - act.lastAt) / 1000 : Infinity,
      burnPerHour: S.burnRate(histCache.five_hour, now),
    });
  }

  // The pet lives in its own layer on the page, not inside the chat box. It stands on the
  // box's top edge, so it is never clipped and never covers what you are typing.
  let petLayer = null, petShown = false;
  const petScale = () => (petWalker ? petWalker.offsetWidth || 78 : 78) / 78;

  function ensurePetLayer() {
    if (petLayer && petLayer.isConnected) return;
    petLayer = document.createElement('div');
    petLayer.className = 'cuw-pet-layer';
    petLayer.setAttribute('aria-hidden', 'true');
    petLayer.innerHTML = '<div class="cuw-pet" data-mood="sleep"><div class="cuw-pet-walker">' +
      '<div class="cuw-pet-flip"></div><i class="cuw-z">z</i><i class="cuw-z">z</i><i class="cuw-z">z</i></div></div>';
    petEl = petLayer.firstElementChild;
    petWalker = petEl.firstElementChild;
    petFlip = petWalker.firstElementChild;
    petKey = '';
    (document.body || document.documentElement).append(petLayer);
  }

  function hidePet() {
    petShown = false;
    if (pet.raf) cancelAnimationFrame(pet.raf);
    pet.raf = 0;
    if (petLayer) petLayer.remove();
    petLayer = petEl = petWalker = petFlip = null;
    petKey = '';
  }

  // Sit the layer on the box's top edge and work out how far the pet may roam
  // (it keeps clear of the usage label at the right).
  function placePet() {
    if (!petShown || !petLayer || !box) return;
    const r = box.getBoundingClientRect();
    const h = petWalker.offsetHeight;
    const fits = r.width > 120 && r.top > h * 0.8 && r.top < innerHeight - 20;
    petLayer.style.visibility = fits ? 'visible' : 'hidden';
    petLayer.style.transform = `translate(${r.left.toFixed(1)}px, ${(r.top + 1).toFixed(1)}px)`;
    let right = r.width;
    if (badge && !badge.hidden && !badge.classList.contains('cuw-inside')) {
      const b = badge.getBoundingClientRect();
      if (b.width) right = Math.min(right, b.left - r.left - 8);
    }
    pet.max = Math.max(8, right - petWalker.offsetWidth);
    if (pet.x > pet.max) pet.x = pet.max;
  }

  let placeQueued = false;
  function placeSoon() {
    if (placeQueued) return;
    placeQueued = true;
    requestAnimationFrame(() => { placeQueued = false; placePet(); });
  }

  function petApply() {
    petWalker.style.transform = `translateX(${pet.x.toFixed(1)}px)`;
    petFlip.style.transform = `scaleX(${pet.dir})`;
  }

  function petLoop(ts) {
    pet.raf = 0;
    if (dead || !petShown || !petEl) return;
    placePet();
    const dt = Math.min(0.1, (ts - (pet.last || ts)) / 1000);
    pet.last = ts;
    pet.speed += (pet.target - pet.speed) * Math.min(1, dt * 4);
    if (pet.target === 0 && pet.speed < 0.6) { pet.speed = 0; pet.last = 0; petApply(); return; }
    pet.x += pet.dir * pet.speed * petScale() * dt;
    if (pet.x >= pet.max) { pet.x = pet.max; pet.dir = -1; } else if (pet.x <= 4) { pet.x = 4; pet.dir = 1; }
    // A strolling pet changes its mind now and then
    if (pet.mood === 'walk' && ts > pet.turnAt) {
      if (pet.turnAt && Math.random() < 0.5) pet.dir *= -1;
      pet.turnAt = ts + 2500 + Math.random() * 4500;
    }
    petApply();
    pet.raf = requestAnimationFrame(petLoop);
  }

  function setMood(mood) {
    if (!petEl) return;
    if (reducedMotion.matches) mood = 'sleep'; // no roaming for people who asked for less motion
    petEl.dataset.mood = mood;
    pet.mood = mood;
    pet.target = mood === 'run' ? 120 : mood === 'walk' ? 20 : 0;
    if (!pet.raf && petShown) pet.raf = requestAnimationFrame(petLoop);
  }

  function updateMood() {
    if (petShown) setMood(currentMood());
  }

  // Called from render(): show or hide the pet and keep its look current
  function applyPet() {
    const show = settings.enabled && S.cleanShow(settings.weatherOn, settings.petOn).petOn && !!S.PETS[settings.petType];
    if (!show) { if (petShown) hidePet(); return; }
    petShown = true;
    ensurePetLayer();
    const type = S.PETS[settings.petType] ? settings.petType : 'cat';
    const variant = S.PETS[type].variants[settings.petVariant] ? settings.petVariant : S.firstVariant(type);
    const key = `${type}/${variant}`;
    if (key !== petKey) { petKey = key; petFlip.innerHTML = S.petMarkup(type, variant); }
    petEl.dataset.type = type;
    petLayer.dataset.theme = isDark(box) ? 'dark' : 'light';
    placePet();
    petApply();
    setMood(currentMood());
  }
  const SCENE_NAMES = Object.fromEntries(SCENES.map((s) => [s.key, s.name.toLowerCase()]));

  // Is there text in the box? The scene calms down while you type so the words stay clear.
  function updateTyping() {
    if (!box || !overlay) return;
    const ed = box.querySelector('[contenteditable="true"], textarea');
    const text = ed ? (ed.value !== undefined && ed.tagName === 'TEXTAREA' ? ed.value : ed.textContent) : '';
    const typing = String(text || '').trim().length > 0 ? 'true' : 'false';
    if (deco.dataset.typing !== typing) { deco.dataset.typing = typing; overlay.dataset.typing = typing; }
  }

  function updateScene() {
    if (!box) return;
    updateTyping();
    const m = detectModel();
    if (m !== model) {
      model = m; render(); if (menu && !menu.hidden) fillMenu();
      const key = S.modelKey(m);
      if (key) chrome.storage.local.get({ seenModels: [] }, (l) => {
        if (!l.seenModels.includes(key)) chrome.storage.local.set({ seenModels: [...l.seenModels, key].slice(-20) });
      });
    }
  }

  function setBadge(text, icon) {
    if (!badge) return;
    if (badge.dataset.icon !== icon) { badge.dataset.icon = icon; badge.firstElementChild.innerHTML = S.ICONS[icon] || ''; }
    badge.lastElementChild.textContent = text;
  }

  function render() {
    if (!box || !overlay) return;
    const scene = sceneFor();
    overlay.dataset.scene = scene;
    deco.dataset.scene = scene;
    badge.dataset.scene = scene;
    // Thunderstorms in the real weather bring lightning to the rain scene
    const live = settings.scene === 'live' && S.liveScene(weather) && S.cleanShow(settings.weatherOn, settings.petOn).weatherOn;
    deco.dataset.storm = live && weather.storm ? 'true' : 'false';
    const current = U.pickMetric(metrics, settings.metric);
    const dark = isDark(box);
    const th = S.cleanThresholds(settings.warnAt, settings.dangerAt);
    applyPet();
    // Short, single-line chat boxes (like Cowork's) get a scaled-down scene
    const h = box.getBoundingClientRect().height;
    const size = h < 70 ? 'tiny' : h < 110 ? 'compact' : 'normal';
    deco.dataset.size = size;
    overlay.dataset.size = size;
    overlay.dataset.theme = dark ? 'dark' : 'light';
    overlay.dataset.intensity = settings.intensity;
    deco.dataset.theme = dark ? 'dark' : 'light';
    deco.dataset.intensity = settings.intensity;
    badge.dataset.theme = dark ? 'dark' : 'light';

    if (!current) {
      overlay.dataset.state = 'empty';
      deco.dataset.state = 'empty';
      water.style.setProperty('--cuw-fill', '0');
      badge.hidden = !settings.showBadge;
      badge.dataset.level = 'none';
      badge.dataset.stale = 'false';
      setBadge(error ? 'Usage unavailable · retry' : 'Loading usage…', error ? 'warn' : 'water');
      badge.title = error ? `Could not read usage: ${error}\nClick to try again.` : '';
      return;
    }

    const pct = current.pct;
    const lvl = U.level(pct, th.warn, th.danger);
    // A failed refresh keeps the last numbers on screen, but says so
    const stale = !!error;
    overlay.dataset.state = 'ok';
    deco.dataset.state = 'ok';
    overlay.dataset.level = lvl;
    deco.dataset.level = lvl;
    for (const el of [water, deco]) {
      el.style.setProperty('--cuw-fill', String(pct / 100));
      // Choppier, faster waves (and a rockier ship, heavier snow) near the limit
      el.style.setProperty('--cuw-speed', `${Math.max(2.8, 9 - pct * 0.06)}s`);
      el.style.setProperty('--cuw-amp', String(0.7 + pct / 100));
    }
    // Heavier weather the more you have used
    deco.querySelectorAll('.cuw-particles').forEach((group) => {
      const all = group.children, base = Math.ceil(all.length * 0.35);
      const count = base + (all.length - base) * (pct / 100);
      for (let i = 0; i < all.length; i++) all[i].classList.toggle('off', i >= count);
    });

    // Pour only when the same limit goes up (not when you switch which limit is shown)
    if (lastPct != null && lastKey === current.key && pct > lastPct + 0.5) {
      overlay.classList.remove('cuw-pour'); void overlay.offsetWidth; overlay.classList.add('cuw-pour');
      setTimeout(() => overlay.classList.remove('cuw-pour'), 2600);
    }
    lastPct = pct; lastKey = current.key;

    badge.hidden = !settings.showBadge;
    badge.dataset.level = lvl;
    badge.dataset.stale = stale ? 'true' : 'false';
    const reset = U.resetIn(current.resetsAt, current.resetText);
    setBadge(`${current.label} ${Math.round(pct)}%${reset ? ` · resets ${reset}` : ''}${stale ? ' · not updated' : ''}`, stale ? 'warn' : scene);
    const pace = S.forecastText(S.forecast(histCache[current.key], current.key, current.resetsAt));
    badge.title = U.sortedMetrics(metrics)
      .map((m) => { const r = U.resetIn(m.resetsAt, m.resetText); return `${m.label}: ${Math.round(m.pct)}%${r ? ` (resets ${r})` : ''}`; })
      .join('\n') + (pace ? `\n\n${pace}` : '') + (model ? `\n\nModel: ${model} · ${SCENE_NAMES[scene] || scene}` : '') +
      (live ? `\n\nLive weather: ${weatherSummary()}` : '') +
      (petShown ? `\n\n${S.petName(settings.petType, settings.petVariant)}: ${pet.mood === 'run' ? 'running, Claude is busy' : pet.mood === 'walk' ? 'strolling' : 'asleep'}` : '') +
      '\n\nClick to change the weather' +
      (stale ? `\n\nLast refresh failed: ${error}` : '');
  }

  // "Dhaka, Bangladesh: 29°C, Light rain"
  function weatherSummary() {
    if (!weather) return '';
    const where = S.placeLabel(place, weather.tz);
    return `${where ? where + ': ' : ''}${S.formatTemp(weather.tempC, settings.tempUnit)}, ${weather.text}`;
  }

  // ---------- in-page alert ----------
  function toast(icon, title, text, strong) {
    document.querySelector('.cuw-toast')?.remove();
    const el = document.createElement('div');
    el.className = 'cuw-toast';
    el.setAttribute('role', 'status');
    el.dataset.theme = box && isDark(box) ? 'dark' : 'light';
    if (strong) el.dataset.strong = 'true';
    el.innerHTML = `<span class="cuw-toast-i">${S.ICONS[icon] || ''}</span><div class="cuw-toast-b"><b></b><span></span></div>` +
      `<button type="button" class="cuw-toast-x" aria-label="Dismiss">${S.ICONS.close}</button>`;
    el.querySelector('b').textContent = title;
    el.querySelector('.cuw-toast-b span').textContent = text;
    el.querySelector('button').addEventListener('click', () => el.remove());
    (document.body || document.documentElement).append(el);
    setTimeout(() => el.remove(), 10_000);
  }

  // ---------- in-chat weather menu ----------
  let menu = null;
  function buildMenu() {
    menu = document.createElement('div');
    menu.className = 'cuw-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    menu.addEventListener('click', (e) => e.stopPropagation());
    menu.addEventListener('mousedown', (e) => e.stopPropagation());
    document.addEventListener('mousedown', () => { if (menu && !menu.hidden) menu.hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu && !menu.hidden) menu.hidden = true; });
  }

  function fillMenu() {
    const key = S.modelKey(model);
    const own = (settings.modelScenes || {})[key];
    const locked = settings.scene && settings.scene !== 'auto' && settings.scene !== 'live';
    const active = sceneFor();
    const cur = U.pickMetric(metrics, settings.metric);
    menu.dataset.theme = badge.dataset.theme || 'light';
    menu.replaceChildren();
    const h = document.createElement('div');
    h.className = 'cuw-menu-h';
    h.textContent = key ? `Weather for ${S.prettyModel(key)}` : 'Weather';
    menu.append(h);
    const pace = cur ? S.forecastText(S.forecast(histCache[cur.key], cur.key, cur.resetsAt)) : '';
    if (pace) {
      const p = document.createElement('div');
      p.className = 'cuw-menu-p';
      p.textContent = `${cur.label}: ${pace.charAt(0).toLowerCase()}${pace.slice(1)}`;
      menu.append(p);
    }
    // Live weather: one button that follows the real sky at the chosen place
    const isLive = settings.scene === 'live';
    const liveBtn = document.createElement('button');
    liveBtn.type = 'button';
    liveBtn.className = 'cuw-menu-item cuw-menu-live' + (isLive ? ' on' : '');
    liveBtn.setAttribute('role', 'menuitemradio');
    liveBtn.setAttribute('aria-checked', String(isLive));
    liveBtn.innerHTML = `<span class="i">${S.ICONS.live}</span><span class="n"></span>`;
    liveBtn.querySelector('.n').textContent = !place ? 'Live weather (set a place in the popup)'
      : S.liveScene(weather) ? `Live weather: ${weatherSummary()}` : 'Live weather (waiting for a reading)';
    liveBtn.addEventListener('click', () => chrome.storage.sync.set({ scene: isLive ? 'auto' : 'live' }));
    menu.append(liveBtn);
    const grid = document.createElement('div');
    grid.className = 'cuw-menu-grid';
    for (const sc of SCENES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(sc.key === active));
      b.className = 'cuw-menu-item' + (sc.key === active ? ' on' : '');
      b.innerHTML = `<span class="i">${S.ICONS[sc.key]}</span><span class="n"></span>`;
      b.querySelector('.n').textContent = sc.name;
      b.addEventListener('click', () => chooseScene(key, sc.key));
      grid.append(b);
    }
    menu.append(grid);
    const foot = document.createElement('div');
    foot.className = 'cuw-menu-foot';
    if (isLive) {
      foot.append('Following the real weather. ');
      const u = document.createElement('button'); u.type = 'button'; u.textContent = 'Turn off';
      u.addEventListener('click', () => chrome.storage.sync.set({ scene: 'auto' }));
      foot.append(u);
    } else if (locked) {
      foot.append('One weather is locked for all models. ');
      const u = document.createElement('button'); u.type = 'button'; u.textContent = 'Unlock';
      u.addEventListener('click', () => chrome.storage.sync.set({ scene: 'auto' }));
      foot.append(u);
    } else {
      if (own) {
        const d = document.createElement('button'); d.type = 'button'; d.textContent = 'Use default';
        d.title = 'Go back to the default weather for this model';
        d.addEventListener('click', () => chooseScene(key, null));
        foot.append(d);
      }
      const all = document.createElement('button'); all.type = 'button'; all.textContent = 'Use for all models';
      all.addEventListener('click', () => chrome.storage.sync.set({ scene: active }));
      foot.append(all);
    }
    // Pet on or off (the weather scene and the pet cannot both be off)
    const show = S.cleanShow(settings.weatherOn, settings.petOn);
    const pb = document.createElement('button'); pb.type = 'button';
    pb.textContent = show.petOn ? `Pet: ${S.petName(settings.petType, settings.petVariant) || 'on'} (hide)` : 'Show a pet';
    if (show.petOn && !show.weatherOn) { pb.disabled = true; pb.title = 'Turn the weather scene on in the popup to hide the pet'; }
    pb.addEventListener('click', () => chrome.storage.sync.set({ petOn: !show.petOn }));
    foot.append(pb);
    const m = document.createElement('button'); m.type = 'button'; m.className = 'cuw-cycle';
    m.innerHTML = `<span class="cuw-mi">${S.ICONS.refresh}</span>`;
    m.append(`Showing: ${settings.metric === 'highest' ? 'highest limit' : cur ? cur.label : settings.metric}`);
    m.title = 'Switch which usage limit fills the chat box';
    m.addEventListener('click', cycleMetric);
    foot.append(m);
    menu.append(foot);
  }

  function chooseScene(key, scene) {
    const next = { ...(settings.modelScenes || {}) };
    if (!key) { chrome.storage.sync.set({ scene: scene || 'auto' }); return; } // model unknown: apply to all
    if (scene) next[key] = scene; else delete next[key];
    chrome.storage.sync.set({ modelScenes: next, scene: 'auto' });
  }

  function toggleMenu() {
    if (!Object.keys(metrics).length && error) { setBadge('Loading usage…', 'water'); orgId = null; refresh(); return; }
    if (!menu) buildMenu();
    if (menu.parentElement !== box) box.append(menu);
    menu.classList.toggle('cuw-inside', badge.classList.contains('cuw-inside'));
    if (menu.hidden) {
      fillMenu();
      menu.classList.remove('cuw-below');
      menu.hidden = false;
      // Not enough room above the chat box: open it below instead
      if (menu.getBoundingClientRect().top < 8) menu.classList.add('cuw-below');
    } else menu.hidden = true;
  }

  function cycleMetric() {
    if (!Object.keys(metrics).length) { setBadge('Loading usage…', 'water'); orgId = null; refresh(); return; }
    const keys = ['highest', ...U.sortedMetrics(metrics).map((m) => m.key)];
    const i = keys.indexOf(settings.metric);
    chrome.storage.sync.set({ metric: keys[(i + 1) % keys.length] });
  }

  // ---------- triggers ----------
  let bumpTimers = [];
  function refreshSoon() {
    bumpTimers.forEach(clearTimeout);
    bumpTimers = [4000, 15000, 45000].map((t) => setTimeout(refresh, t));
  }

  document.addEventListener('keydown', (e) => {
    if (dead) return;
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && box && box.contains(e.target)) { act.lastAt = Date.now(); updateMood(); refreshSoon(); }
    // Alt+Shift+W turns the water on or off
    if (e.altKey && e.shiftKey && e.code === 'KeyW' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      chrome.storage.sync.set({ enabled: !settings.enabled });
    }
  }, true);
  document.addEventListener('click', (e) => {
    if (dead) return;
    const btn = e.target.closest && e.target.closest('button');
    if (btn && /send/i.test(btn.getAttribute('aria-label') || '')) { act.lastAt = Date.now(); updateMood(); refreshSoon(); }
  }, true);
  document.addEventListener('visibilitychange', () => { if (!dead && !document.hidden) refresh(); });
  every(() => { if (!document.hidden) refresh(); }, POLL_MS);
  every(render, 30_000); // keep the reset countdown fresh
  every(updateMood, 2000); // the pet falls asleep when nothing has happened for a while
  every(placePet, 250);    // keep the pet on the box's edge when the page layout moves
  addEventListener('scroll', placeSoon, { capture: true, passive: true });
  addEventListener('resize', placeSoon, { passive: true });

  // Work requested during a frame runs once at the next frame. Each kind of work is queued
  // separately, so a theme repaint is never swallowed by a DOM update in the same frame.
  let scheduled = false;
  const queued = new Set();
  function later(fn) {
    queued.add(fn);
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      const work = [...queued];
      queued.clear();
      if (!dead) work.forEach((f) => f());
    });
  }
  const onDomChange = () => { attach(); updateScene(); };
  const domObserver = new MutationObserver(() => later(onDomChange));
  domObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  observers.push(domObserver);

  // Light/dark switches change attributes (class, data-theme) rather than the DOM tree,
  // so watch those too: the water recolours straight away instead of at the next tick.
  // Sites often fade their colours over a few hundred milliseconds when the theme changes, so
  // the box can still look dark on the next frame. Check again once the fade is over.
  let themeTimers = [];
  const onThemeChange = () => {
    later(render);
    themeTimers.forEach(clearTimeout);
    themeTimers = [350, 800, 1600].map((ms) => setTimeout(() => { if (!dead) render(); }, ms));
  };
  const themeObserver = new MutationObserver(onThemeChange);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-mode', 'data-color-scheme', 'style'] });
  const watchBody = () => {
    if (!document.body) return requestAnimationFrame(watchBody);
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-mode', 'style'] });
  };
  watchBody();
  observers.push(themeObserver);
  const mq = matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', onThemeChange);

  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (dead) return;
    if (msg?.type === 'cuw-refresh') { refresh().then(() => sendResponse({ ok: !error, error })); return true; }
    if (msg?.type === 'cuw-toast-test') {
      toast('warn', 'Session at 80%', 'This is how a usage alert looks.');
      sendResponse({ ok: true });
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (dead) return;
    if (area === 'local' && changes.history) { histCache = changes.history.newValue || {}; return; }
    if (area === 'local' && (changes.weather || changes.location)) {
      if (changes.weather) weather = changes.weather.newValue || null;
      if (changes.location) place = changes.location.newValue || null;
      render(); if (menu && !menu.hidden) fillMenu();
      return;
    }
    if (area !== 'sync') return;
    for (const [k, v] of Object.entries(changes)) settings[k] = v.newValue ?? DEFAULTS[k];
    if (!settings.enabled) detach(); else { attach(); render(); if (menu && !menu.hidden) fillMenu(); }
  });

  chrome.storage.local.get({ endpoint: null, usage: null, history: {}, weather: null, location: null }, (l) => {
    endpoint = l.endpoint;
    histCache = l.history || {};
    weather = l.weather;
    place = l.location;
    // Show the last known numbers right away (if recent) while we refresh
    if (l.usage && l.usage.metrics && Date.now() - (l.usage.fetchedAt || 0) < 6 * 3600e3) metrics = l.usage.metrics;
    chrome.storage.sync.get(DEFAULTS, (s) => {
      settings = s;
      attach();
      updateScene();
      refresh();
    });
  });
})();
