// Runs in the claude.ai page (MAIN world). Watches the app's own network
// traffic for usage / rate-limit information so the extension keeps working
// even if the internal endpoint moves:
//   - JSON responses from any /api/... URL that mentions usage or limits
//   - "message_limit" events inside chat completion streams
(() => {
  if (window.__cuwSniff) return;
  window.__cuwSniff = true;
  const TAG = '__cuw';
  const INTERESTING = /\/api\/.*(usage|limit|quota)/i;
  const STREAM = /\/completion|\/retry_completion|\/chat_conversations\/[^/]+\/(completion|stream)/i;

  const post = (kind, url, data) => {
    try { window.postMessage({ [TAG]: 'sniff', kind, url: String(url), data }, location.origin); } catch (_) {}
  };

  // Tells the extension when a reply is streaming, so the pet knows how hard Claude is working.
  // Only timing and a byte count are reported, never the text.
  const activity = (phase, bytes) => {
    try { window.postMessage({ [TAG]: 'activity', phase, bytes }, location.origin); } catch (_) {}
  };

  const HEAVY = /"type"\s*:\s*"(thinking|redacted_thinking|tool_use|server_tool_use|tool_result|web_search_tool_result|web_fetch_tool_result|mcp_tool_use|code_execution_tool_result)"|"(research|deep_research|web_search|web_fetch)"/;

  async function readStream(res, url) {
    activity('start', 0);
    let total = 0, lastTick = 0, lastHeavy = 0;
    try {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value ? value.length : 0;
        const now = Date.now();
        if (now - lastTick > 800) { lastTick = now; activity('tick', total); }
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          // Heavy work: Claude is thinking, searching the web, running tools or doing research.
          // Only the kind of block is noticed, never its content.
          if (HEAVY.test(line) && Date.now() - lastHeavy > 1500) { lastHeavy = Date.now(); activity('heavy', total); }
          if (!line.startsWith('data:') || !/limit/i.test(line)) continue;
          try {
            const ev = JSON.parse(line.slice(5).trim());
            if (ev && (ev.type === 'message_limit' || ev.message_limit)) post('stream', url, ev.message_limit || ev);
          } catch (_) {}
        }
        if (buf.length > 1e6) buf = buf.slice(-1e5);
      }
    } catch (_) {
      // a stopped or failed stream just ends the activity below
    } finally {
      activity('end', total);
    }
  }

  const origFetch = window.fetch;
  window.fetch = async function (input, init) {
    const res = await origFetch.apply(this, arguments);
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const type = res.headers.get('content-type') || '';
      if (res.ok && INTERESTING.test(url) && /json/i.test(type)) {
        res.clone().json().then((j) => post('json', url, j)).catch(() => {});
      } else if (res.ok && STREAM.test(url) && /event-stream/i.test(type) && res.body) {
        readStream(res.clone(), url);
      }
    } catch (_) {}
    return res;
  };

  // Requests on behalf of the extension, made exactly like the app's own
  window.addEventListener('message', async (e) => {
    if (e.source !== window || !e.data || e.data[TAG] !== 'fetch') return;
    const { id, url } = e.data;
    let reply = { [TAG]: 'fetched', id, status: 0, json: null };
    try {
      const r = await origFetch.call(window, url, { credentials: 'include', headers: { accept: 'application/json' } });
      reply.status = r.status;
      const text = await r.text();
      try { reply.json = JSON.parse(text); } catch (_) { reply.error = 'not JSON'; }
    } catch (err) {
      reply.error = String(err && err.message || err);
    }
    window.postMessage(reply, location.origin);
  });
})();
