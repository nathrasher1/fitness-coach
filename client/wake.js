// Cold start helper. The free Render server sleeps when idle and takes up to a minute
// to wake. The page itself is static, so it shows right away; API calls go through
// Wake.fetch, which shows "Waking up the server…" when a call is slow and retries
// while the server answers 502/503/504 or the network drops.
// No keep-alive pings: nothing here runs unless the app makes a request.
(function () {
  const SLOW_MS = 2500;        // show the message after this long
  const GIVE_UP_MS = 120000;   // stop retrying after two minutes
  const RETRY_STATUS = new Set([502, 503, 504]);
  let pending = 0;
  let slowTimer = null;
  let waking = false;

  const $ = (id) => document.getElementById(id);
  const bootVisible = () => { const b = $('boot-screen'); return b && !b.hidden; };

  function setWaking(on, text) {
    waking = on;
    document.documentElement.classList.toggle('is-waking', on);
    const title = $('boot-title'), sub = $('boot-sub'), demo = $('boot-demo');
    if (bootVisible()) {
      if (title) title.textContent = on ? (text || 'Waking up the server…') : 'Loading Fitness Coach…';
      if (sub) sub.hidden = !on;
      if (demo) demo.hidden = !on;
    }
    const banner = $('wake-banner');
    if (banner) {
      banner.hidden = !on || bootVisible();
      const t = $('wake-banner-text');
      if (t && on) t.textContent = text || 'Waking up the server…';
    }
  }

  function begin() {
    pending++;
    if (pending === 1) slowTimer = setTimeout(() => setWaking(true), SLOW_MS);
  }
  function end() {
    pending = Math.max(0, pending - 1);
    if (!pending) { clearTimeout(slowTimer); slowTimer = null; if (waking) setWaking(false); }
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Only safe to repeat: GETs, or anything the server rejected before handling
  // (503 "waking" from our own gate, or 502/504 from the proxy while the app boots).
  async function wakeFetch(url, opts = {}) {
    const method = String(opts.method || 'GET').toUpperCase();
    const started = Date.now();
    let attempt = 0;
    begin();
    try {
      for (;;) {
        let res = null, netErr = null;
        try { res = await fetch(url, opts); } catch (e) { netErr = e; }
        const elapsed = Date.now() - started;
        const retryable = netErr ? method === 'GET' : RETRY_STATUS.has(res.status);
        if (!retryable || elapsed > GIVE_UP_MS) {
          if (netErr) throw netErr;
          return res;
        }
        attempt++;
        setWaking(true, attempt > 6 ? 'Still waking up the server… almost there' : 'Waking up the server…');
        const retryAfter = res && Number(res.headers.get('Retry-After'));
        await sleep(retryAfter > 0 ? Math.min(retryAfter * 1000, 5000) : Math.min(1000 * attempt, 5000));
      }
    } finally { end(); }
  }

  // Cache the static shell so repeat visits paint instantly even while the server sleeps.
  // Never in the native app shell, and never for /api (see sw.js).
  function registerShell() {
    if (!('serviceWorker' in navigator) || window.Capacitor) return;
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (location.protocol !== 'https:' && !local) return;
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  }
  registerShell();

  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('#boot-demo') && window.Demo) window.Demo.start();
  });

  window.Wake = { fetch: wakeFetch, isWaking: () => waking, setWaking, SLOW_MS, GIVE_UP_MS };
})();
