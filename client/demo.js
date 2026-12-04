// Guest / demo mode. Runs the real app on sample data that ships with the site
// (demo/fixtures.json, recorded from a local test account, never from production).
// While the demo is on, api() never calls the server: reads come from the sample data
// (dates shifted to today), and changes stay in this tab only and are thrown away
// when you leave. Nothing is ever written to the production database.
(function () {
  const FLAG = 'fc-demo';
  const DATE_RE = /^(\d{4}-\d{2}-\d{2})(T.*)?$/;
  let fixtures = null;
  let shiftDays = 0;
  let toldNotSaved = false;
  const local = new Map(); // in-tab writes (e.g. a weigh-in), so the UI reacts during the visit

  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => keyOf(new Date());
  const toUtc = (k) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
  const diffDays = (a, b) => Math.round((toUtc(b) - toUtc(a)) / 86400000);
  function addDays(k, n) { const d = new Date(toUtc(k) + n * 86400000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }

  // "/food-logs?date=2026-12-04" -> "/food-logs?date={d+0}" relative to `base`.
  function normalizePath(path, base) {
    return String(path).replace(/\d{4}-\d{2}-\d{2}/g, (m) => `{d${diffDays(base, m) >= 0 ? '+' : ''}${diffDays(base, m)}}`)
      .replace(/(month=)(\d{4}-\d{2})(?!-)/g, (_, p, m) => `${p}{m${monthsBetween(base.slice(0, 7), m)}}`);
  }
  function monthsBetween(a, b) { return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)); }

  function shift(value) {
    if (!shiftDays) return value;
    if (typeof value === 'string') {
      const m = value.match(DATE_RE);
      if (!m) return value;
      const d = addDays(m[1], shiftDays);
      return m[2] ? d + m[2] : d;
    }
    if (Array.isArray(value)) return value.map(shift);
    if (value && typeof value === 'object') { const o = {}; for (const k of Object.keys(value)) o[k] = shift(value[k]); return o; }
    return value;
  }
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

  function lookup(path) {
    const routes = fixtures.routes;
    const key = normalizePath(path, today());
    if (key in routes) return { hit: true, value: routes[key] };
    const pathname = key.split('?')[0];
    if (pathname in routes) return { hit: true, value: routes[pathname] };
    const sibling = Object.keys(routes).find((k) => k.split('?')[0] === pathname);
    if (sibling) return { hit: true, value: Array.isArray(routes[sibling]) ? [] : routes[sibling] };
    return { hit: false, value: null };
  }

  function notSaved() {
    if (toldNotSaved || typeof toast !== 'function') return;
    toldNotSaved = true;
    toast("Demo mode: changes aren't saved");
  }

  async function handle(path, options = {}) {
    if (!fixtures) await loadFixtures();
    const method = String(options.method || 'GET').toUpperCase();
    const p = String(path);
    if (p === '/auth/me' || p === '/auth/status') return { user: clone(fixtures.user) };
    if (p.startsWith('/auth/')) { if (p === '/auth/logout') exit(); return {}; }
    if (p === '/onboarding') return { needed: false, done: true, missing: [], group: 'adult', goals: [], values: {} };
    if (method !== 'GET') {
      notSaved();
      let body = {};
      try { body = options.body ? JSON.parse(options.body) : {}; } catch (_) { body = {}; }
      if (p === '/weights' && method === 'POST' && body.date && body.weight) local.set('weight:' + body.date, { _id: 'demo-' + body.date, date: body.date, weight: body.weight, note: body.note || '' });
      return { ok: true, demo: true, ...body };
    }
    const r = lookup(p);
    let value = r.hit ? shift(clone(r.value)) : (/s(\?|$)/.test(p.split('?')[0]) ? [] : {});
    if (p.startsWith('/weights') && Array.isArray(value)) {
      for (const [k, w] of local) if (k.startsWith('weight:') && !value.some((x) => x.date === w.date)) value.push(w);
      value.sort((a, b) => (a.date < b.date ? 1 : -1));
    }
    return value;
  }

  async function loadFixtures() {
    const res = await fetch('/demo/fixtures.json', { credentials: 'omit' });
    if (!res.ok) throw new Error('Demo data is not available right now');
    fixtures = await res.json();
    shiftDays = diffDays(fixtures.recordedToday, today());
  }

  async function start() {
    try { await loadFixtures(); } catch (e) { if (typeof toast === 'function') toast(e.message); return; }
    sessionStorage.setItem(FLAG, '1');
    window.Demo.active = true;
    document.documentElement.classList.add('demo-mode');
    const banner = document.getElementById('demo-banner');
    if (banner) banner.hidden = false;
    if (window.Wake) window.Wake.setWaking(false);
    if (typeof enterApp === 'function') await enterApp(clone(fixtures.user));
  }

  // Leaving the demo reloads the page, which drops every in-tab change.
  function exit(next) {
    sessionStorage.removeItem(FLAG);
    window.Demo.active = false;
    if (next === 'signup') { location.href = '/#signup'; location.reload(); return; }
    location.href = '/';
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-demo-exit]')) exit();
    if (e.target.closest('[data-demo-signup]')) exit('signup');
  });

  window.Demo = {
    active: false,
    start,
    exit,
    handle,
    resumeRequested: () => sessionStorage.getItem(FLAG) === '1',
    _normalizePath: normalizePath,
    _shift: (v, n) => { const s = shiftDays; shiftDays = n; try { return shift(v); } finally { shiftDays = s; } }
  };
})();
