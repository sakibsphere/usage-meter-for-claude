// Shared helpers: turn whatever claude.ai returns about limits into
// { key: { key, label, pct (0-100), resetsAt (ms|null), resetText } }.
// Handles the Settings > Usage endpoint, the message_limit events in chat
// streams, and older/alternative shapes, without depending on one exact schema.
(() => {
  const LABELS = {
    five_hour: 'Session',
    seven_day: 'Weekly',
    seven_day_opus: 'Weekly · Opus',
    seven_day_sonnet: 'Weekly · Sonnet',
    seven_day_cowork: 'Weekly · Cowork',
    seven_day_oauth_apps: 'Weekly · Apps',
  };
  const ORDER = Object.keys(LABELS);
  const SKIP = /extra|overage|credit|spend|billing|cost/i;

  const pretty = (k) => LABELS[k] || k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  function classify(name) {
    const s = String(name || '').toLowerCase();
    if (!s) return null;
    if (Object.prototype.hasOwnProperty.call(LABELS, s)) return s;
    if (/opus/.test(s)) return 'seven_day_opus';
    if (/sonnet/.test(s)) return 'seven_day_sonnet';
    if (/cowork/.test(s)) return 'seven_day_cowork';
    if (/oauth|apps/.test(s)) return 'seven_day_oauth_apps';
    // A window name we do not know (e.g. a new "seven_day_something") must stay
    // its own metric instead of overwriting the real weekly or session number.
    if (/^(seven_?day|five_?hour)_/.test(s)) return null;
    if (/five_?hour|^5h$|5_?hour|session|rolling/.test(s)) return 'five_hour';
    if (/seven_?day|^7d$|7_?day|week/.test(s)) return 'seven_day';
    return null;
  }

  function toMs(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
    const n = Number(v);
    if (!Number.isNaN(n) && /^\d+(\.\d+)?$/.test(String(v))) return n < 1e12 ? n * 1000 : n;
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }

  const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(+v) ? +v : null);

  function readLimit(o) {
    let raw = null, fraction = false;
    if ('utilization' in o) { raw = num(o.utilization); if (o.utilization == null) raw = 0; }
    else if ('percent_used' in o) raw = num(o.percent_used);
    else if ('percentUsed' in o) raw = num(o.percentUsed);
    else if ('used_fraction' in o) { raw = num(o.used_fraction); fraction = true; }
    else if (num(o.limit) && num(o.remaining) != null) { raw = (num(o.limit) - num(o.remaining)) / num(o.limit); fraction = true; }
    else if (num(o.total_tokens) && num(o.remaining_tokens) != null) { raw = (num(o.total_tokens) - num(o.remaining_tokens)) / num(o.total_tokens); fraction = true; }
    else if (num(o.limit) && num(o.used) != null) { raw = num(o.used) / num(o.limit); fraction = true; }
    if (raw == null) return null;
    return {
      raw, fraction,
      resetsAt: toMs(o.resets_at ?? o.reset_at ?? o.resetsAt ?? o.resetAt ?? o.reset_time ?? null),
    };
  }

  /**
   * @param json  any parsed JSON
   * @param scale 'percent' (values are 0-100, used for the usage endpoint)
   *              'windows' (percent, except entries inside a "windows" object, which are fractions)
   *              'fraction' (everything is 0-1)
   *              'auto' (guess; only used for chat stream events)
   */
  function extract(json, scale = 'auto') {
    const found = [];
    const seen = new WeakSet();
    (function walk(node, name, parent, depth) {
      if (!node || typeof node !== 'object' || depth > 7 || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) {
        node.forEach((c, i) => walk(c, c && (c.name || c.type || c.window || c.key || c.id) || `${name}_${i}`, name, depth + 1));
        return;
      }
      const lim = readLimit(node);
      if (lim && !SKIP.test(name || '')) {
        const key = classify(name) || classify(node.name || node.type || node.window) || classify(parent) || String(name || 'limit');
        found.push({ key, inWindows: /window/i.test(parent || ''), ...lim });
        return;
      }
      for (const [k, v] of Object.entries(node)) {
        if (SKIP.test(k)) continue;
        // Known windows reported as null mean nothing used yet
        if (v == null && (k === 'five_hour' || k === 'seven_day')) { found.push({ key: k, raw: 0, fraction: false, resetsAt: null }); continue; }
        walk(v, k, name, depth + 1);
      }
    })(json, '', '', 0);

    const nonZero = found.filter((f) => !f.fraction && f.raw > 0);
    const looksFractional = scale === 'fraction' ||
      (scale === 'auto' && nonZero.length > 0 && nonZero.every((f) => f.raw <= 1) && nonZero.some((f) => f.raw < 1));

    const metrics = {};
    for (const f of found) {
      const asFraction = f.fraction || looksFractional || (scale !== 'percent' && f.inWindows && f.raw <= 1);      const pct = Math.max(0, Math.min(100, asFraction ? f.raw * 100 : f.raw));
      if (Number.isNaN(pct)) continue;
      const prev = metrics[f.key];
      if (!prev || f.resetsAt) metrics[f.key] = { key: f.key, label: pretty(f.key), pct, resetsAt: f.resetsAt, resetText: '' };
    }
    return metrics;
  }

  // Parse the visible text of claude.ai/settings/usage as a last resort.
  function scrapeUsagePage(text) {
    const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
    const metrics = {};
    lines.forEach((line, i) => {
      const m = /(\d{1,3}(?:\.\d+)?)\s*%\s*used/i.exec(line);
      if (!m) return;
      let label = '', resetText = '';
      for (let j = i; j >= Math.max(0, i - 4); j--) {
        const l = lines[j];
        if (!resetText && /^resets?\b/i.test(l)) { resetText = l; continue; }
        if (j !== i && !/%|^resets?\b/i.test(l) && l.length < 60) { label = l; break; }
      }
      for (let j = i + 1; !resetText && j <= Math.min(lines.length - 1, i + 2); j++) if (/^resets?\b/i.test(lines[j])) resetText = lines[j];
      const key = classify(label) || (Object.keys(metrics).length ? classify('seven_day') : 'five_hour');
      if (metrics[key]) return;
      metrics[key] = { key, label: pretty(key), pct: Math.min(100, +m[1]), resetsAt: parseResetText(resetText), resetText };
    });
    return metrics;
  }

  function parseResetText(t) {
    if (!t) return null;
    const d = /(\d+)\s*d(ay)?s?/i.exec(t), h = /(\d+)\s*h(ou)?r?s?/i.exec(t), mm = /(\d+)\s*m(in)?(ute)?s?/i.exec(t);
    if (/\bin\b/i.test(t) && (d || h || mm)) {
      return Date.now() + ((+(d?.[1] || 0)) * 1440 + (+(h?.[1] || 0)) * 60 + (+(mm?.[1] || 0))) * 60000;
    }
    return null;
  }

  function sortedMetrics(metrics) {
    return Object.values(metrics).sort((a, b) => {
      const ia = ORDER.indexOf(a.key), ib = ORDER.indexOf(b.key);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  }

  function pickMetric(metrics, choice) {
    const list = sortedMetrics(metrics);
    if (!list.length) return null;
    if (choice && choice !== 'highest' && metrics[choice]) return metrics[choice];
    // "Highest" compares the limits we recognise; an unknown extra window only
    // counts when nothing else is available.
    const known = list.filter((m) => ORDER.includes(m.key));
    return (known.length ? known : list).reduce((a, b) => (b.pct > a.pct ? b : a));
  }

  function resetIn(at, fallbackText) {
    if (!at) return fallbackText ? fallbackText.replace(/^resets?\s*/i, '') : '';
    const ms = at - Date.now();
    if (!(ms > 0)) return 'now';
    const m = Math.round(ms / 60000);
    if (m < 60) return `in ${m}m`;
    const h = Math.floor(m / 60), r = m % 60;
    if (h < 24) return r ? `in ${h}h ${r}m` : `in ${h}h`;
    const d = Math.floor(h / 24), hh = h % 24;
    return hh ? `in ${d}d ${hh}h` : `in ${d}d`;
  }

  function level(pct, warn = 60, danger = 85) {
    if (pct >= danger) return 'high';
    if (pct >= warn) return 'mid';
    return 'low';
  }

  // Back-compat name
  const normalize = (json) => extract(json, 'percent');

  self.ClaudeUsage = { extract, normalize, scrapeUsagePage, sortedMetrics, pickMetric, resetIn, level, pretty, classify };
})();
