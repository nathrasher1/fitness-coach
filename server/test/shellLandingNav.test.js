// Landing page, meta tags, grouped navigation, icons, guest demo, and cold-start handling.
const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('client/index.html');

describe('meta and social tags', () => {
  test('description, Open Graph, and Twitter tags', () => {
    assert.match(html, /<meta name="description" content="[^"]{60,}"/);
    for (const p of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']) assert.match(html, new RegExp(`property="${p}" content="[^"]+"`), p);
    assert.match(html, /name="twitter:card" content="summary_large_image"/);
    assert.match(html, /name="twitter:image" content="https:\/\/[^"]+social-preview\.png"/);
  });
  test('the social preview image and icon exist at 1200x630 / 192x192', () => {
    const png = fs.readFileSync(path.join(root, 'client/img/social-preview.png'));
    assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    const icon = fs.readFileSync(path.join(root, 'client/img/icon-192.png'));
    assert.deepStrictEqual([icon.readUInt32BE(16), icon.readUInt32BE(20)], [192, 192]);
  });
});

describe('logged-out landing page', () => {
  test('pitch, three features with real screenshots, and auth buttons', () => {
    assert.match(html, /id="landing"/);
    assert.match(html, /Weight, nutrition, and training in one place/);
    const figs = html.match(/<figure class="feature">/g) || [];
    assert.strictEqual(figs.length, 3);
    for (const img of ['landing-dashboard.webp', 'landing-training.webp', 'landing-events.webp']) {
      assert.ok(html.includes(`img/${img}`), img);
      assert.ok(fs.existsSync(path.join(root, 'client/img', img)), `${img} committed`);
    }
    assert.match(html, /data-auth-open="register-form"/);
    assert.match(html, /data-auth-open="login-form"/);
    assert.match(html, /id="landing-demo"/);
  });
  test('privacy messaging stays', () => {
    assert.match(html, /Private by default/);
    assert.match(html, /never shown to anyone/);
    assert.match(html, /under 18 never get calorie-deficit advice/i);
  });
  test('feature images have alt text and fixed sizes', () => {
    for (const tag of html.match(/<img [^>]*landing-[a-z]+\.webp[^>]*>/g)) {
      assert.match(tag, /alt="[^"]{10,}"/);
      assert.match(tag, /width="\d+" height="\d+"/);
    }
  });
});

describe('grouped navigation', () => {
  const nav = html.slice(html.indexOf('id="main-nav"'), html.indexOf('</nav>', html.indexOf('id="main-nav"')));
  const PANELS = ['dashboard', 'calendar', 'food', 'nutrition', 'body', 'workouts', 'goals', 'people', 'settings'];
  test('every section is reachable; Weight now lives inside Weight & body', () => {
    for (const p of PANELS) {
      assert.match(nav, new RegExp(`data-panel="${p}"`), p);
      assert.match(html, new RegExp(`<section id="${p}" class="panel`), `section ${p}`);
    }
  });
  test('collapsed into 5 top-level groups', () => {
    const groups = (nav.match(/class="nav-group"/g) || []).length;
    assert.strictEqual(groups, 3, 'Log, Train, People groups (plus Dashboard and Settings buttons)');
    for (const g of ['log', 'train', 'people']) assert.match(nav, new RegExp(`data-group="${g}"`));
    const tabs = html.match(/data-tab="(home|log|train|people|settings)"/g) || [];
    assert.strictEqual(tabs.length, 5);
  });
  test('Weight merged into Body: one "Weight & body" section, old #/weight links still land there', () => {
    assert.doesNotMatch(nav, /data-panel="weight"/);
    assert.doesNotMatch(html, /<section id="weight" class="panel/);
    const body = html.slice(html.indexOf('<section id="body" class="panel'), html.indexOf('</section>', html.indexOf('<section id="body" class="panel')));
    assert.match(body, /id="weight-date"/);
    assert.match(body, /id="weight-history"/);
    assert.match(body, /id="bm-date"/);
    assert.match(nav, /Weight &amp; body/);
    const navJs = fs.readFileSync(path.join(__dirname, '../../client/nav.js'), 'utf8');
    assert.match(navJs, /weight: 'body'/);
  });
  test('Log holds Diary, Food, Nutrition, Weight & body; Train holds Workouts and Goals', () => {
    const groupOf = (p) => (nav.match(new RegExp(`data-panel="${p}"[^>]*data-group="([a-z]+)"`)) || nav.match(new RegExp(`data-group="([a-z]+)"[^>]*data-panel="${p}"`)) || [])[1];
    for (const p of ['calendar', 'food', 'nutrition', 'body']) assert.strictEqual(groupOf(p), 'log', p);
    for (const p of ['workouts', 'goals']) assert.strictEqual(groupOf(p), 'train', p);
  });
  test('Recipes merged into Food as a segment; old #/recipes links open Food → Recipes', () => {
    assert.doesNotMatch(nav, /data-panel="recipes"/);
    assert.doesNotMatch(html, /<section id="recipes" class="panel/);
    const food = html.slice(html.indexOf('<section id="food" class="panel'), html.indexOf('<section id="nutrition"'));
    assert.match(food, /data-food-seg="log"/);
    assert.match(food, /data-food-seg="recipes"/);
    assert.match(food, /<div id="recipes" class="food-recipes"/);
    for (const id of ['recipe-name', 'btn-save-recipe', 'my-recipes', 'public-recipes']) assert.match(food, new RegExp(`id="${id}"`), id);
    const navJs = read('client/nav.js');
    assert.match(navJs, /recipes: \{ panel: 'food', seg: 'recipes' \}/);
    const app = read('client/app.js');
    assert.match(app, /function showFoodSeg\(seg\)/);
    assert.match(app, /if \(recipes\) loadRecipes\(\);/);
  });
  test('group toggles expose aria-expanded', () => {
    const toggles = nav.match(/<button[^>]*class="nav-group-toggle"[^>]*>/g) || [];
    assert.strictEqual(toggles.length, 3);
    for (const t of toggles) assert.match(t, /aria-expanded="(true|false)"/);
  });
  test('app.js only treats buttons with data-panel as panel switches', () => {
    assert.match(read('client/app.js'), /closest\('button\[data-panel\]'\)/);
  });
  test('hash deep links and aliases', () => {
    const src = read('client/nav.js');
    assert.match(src, /#\//);
    assert.match(src, /diary: 'calendar'/);
    assert.match(src, /hashchange/);
  });
});

describe('icons', () => {
  test('nav uses inline SVG icons, not Unicode glyphs', () => {
    const nav = html.slice(html.indexOf('id="main-nav"'), html.indexOf('id="tab-bar"') > 0 ? html.indexOf('</nav>', html.indexOf('id="tab-bar"')) : undefined);
    assert.ok(!/[☰✕💬⚙🏠]/u.test(nav), 'no emoji or dingbats in navigation');
    const uses = nav.match(/<svg[^>]*>\s*<use href="#i-[a-z-]+"/g) || [];
    assert.ok(uses.length >= 16, `found ${uses.length}`);
  });
  test('every decorative SVG is aria-hidden and the sprite defines what is used', () => {
    const svgs = html.match(/<svg[^>]*>/g) || [];
    assert.ok(svgs.length >= 25);
    for (const s of svgs) assert.match(s, /aria-hidden="true"/);
    for (const id of new Set((html.match(/href="#(i-[a-z-]+)"/g) || []).map((m) => m.slice(7, -1)))) assert.match(html, new RegExp(`<symbol id="${id}"`), id);
  });
  test('icon-only buttons have aria-labels', () => {
    for (const id of ['nav-toggle', 'comments-btn']) {
      const tag = (html.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`)) || [''])[0];
      if (tag) assert.match(tag, /aria-label="[^"]+"/, id);
    }
  });
});

describe('guest demo mode', () => {
  const src = read('client/demo.js');
  function load() {
    const sandbox = { window: {}, document: { addEventListener() {}, getElementById: () => null, documentElement: { classList: { add() {} } } }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: {}, fetch: () => { throw new Error('no network in tests'); } };
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox);
    return sandbox.window.Demo;
  }
  test('api() goes to the demo before any network call', () => {
    const app = read('client/app.js');
    const fn = app.slice(app.indexOf('async function api('), app.indexOf('\n}', app.indexOf('async function api(')));
    assert.ok(fn.indexOf('Demo.handle') > -1 && fn.indexOf('Demo.handle') < fn.indexOf('Wake.fetch'));
  });
  test('demo never calls the server except for its own sample data file', () => {
    const fetches = src.match(/fetch\(([^)]*)\)/g) || [];
    assert.deepStrictEqual(fetches, ["fetch('/demo/fixtures.json', { credentials: 'omit' })"]);
  });
  test('paths are stored relative to the recording day', () => {
    const D = load();
    assert.strictEqual(D._normalizePath('/food-logs?date=2026-12-01', '2026-12-04'), '/food-logs?date={d-3}');
    assert.strictEqual(D._normalizePath('/events?from=2026-12-01&to=2027-01-03', '2026-12-04'), '/events?from={d-3}&to={d+30}');
    assert.strictEqual(D._normalizePath('/calendar?month=2026-11', '2026-12-04'), '/calendar?month={m-1}');
  });
  test('response dates shift to today, other strings untouched', () => {
    const D = load();
    const out = D._shift({ date: '2026-12-04', at: '2026-12-04T09:00:00.000Z', name: 'Winter Open', list: [{ date: '2026-11-30' }], n: 5 }, 3);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(out)), { date: '2026-12-07', at: '2026-12-07T09:00:00.000Z', name: 'Winter Open', list: [{ date: '2026-12-03' }], n: 5 });
  });
  test('sample data file comes from the local seed, has no secrets', () => {
    const fx = JSON.parse(read('client/demo/fixtures.json'));
    assert.match(fx.recordedToday, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Object.keys(fx.routes).length > 20);
    assert.strictEqual(fx.user.username, 'demo');
    const raw = JSON.stringify(fx);
    assert.ok(!/passwordHash|mongodb(\+srv)?:\/\/|sessionId|grok_share/i.test(raw));
    for (const m of raw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []) assert.match(m, /@example\.test$/, m);
  });
});

describe('local seed script', () => {
  const { isLocalUri } = require('../../scripts/seed-local-demo');
  test('only runs against a local MongoDB', () => {
    assert.strictEqual(isLocalUri('mongodb://127.0.0.1:27017/fc'), true);
    assert.strictEqual(isLocalUri('mongodb://localhost/fc'), true);
    // Hosts are joined at runtime so a credential-bearing Atlas URI never appears in source.
    const atlas = ['cluster0', 'abcde', 'mongodb.net'].join('.');
    assert.strictEqual(isLocalUri('mongodb+srv://' + atlas + '/fc'), false);
    assert.strictEqual(isLocalUri('mongodb://' + ['cluster0-shard-00-00', 'abcde', 'mongodb.net'].join('.') + ':27017/fc'), false);
    assert.strictEqual(isLocalUri('mongodb://127.0.0.1.evil.example/fc'), false);
    assert.strictEqual(isLocalUri(''), false);
    assert.strictEqual(isLocalUri(undefined), false);
  });
});

describe('cold start', () => {
  const { makeWakingGate } = require('../middleware/waking');
  const res = () => { const r = { headers: {}, code: 200, body: null }; r.set = (k, v) => { r.headers[k] = v; return r; }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
  test('API answers 503 "waking" with Retry-After until the database is ready', () => {
    let ready = false; let nexted = 0;
    const gate = makeWakingGate(() => ready);
    const r1 = res(); gate({}, r1, () => nexted++);
    assert.strictEqual(r1.code, 503);
    assert.strictEqual(r1.body.code, 'waking');
    assert.strictEqual(r1.headers['Retry-After'], '3');
    assert.strictEqual(nexted, 0);
    ready = true;
    const r2 = res(); gate({}, r2, () => nexted++);
    assert.strictEqual(nexted, 1);
  });
  test('server listens before connecting to MongoDB, and static files skip the DB', () => {
    const idx = read('server/index.js');
    assert.ok(idx.indexOf('app.listen(') < idx.indexOf('mongoose.connect('));
    assert.ok(idx.indexOf('express.static(') < idx.indexOf('session('));
    assert.ok(idx.indexOf("app.use('/api', W.wakingGate)") > -1);
  });
  test('client shows the waking message and retries; no keep-alive pinger', () => {
    const w = read('client/wake.js');
    assert.match(w, /Waking up the server/);
    assert.match(w, /Retry-After/);
    assert.ok(!/setInterval\([^)]*ping/i.test(w), 'no keep-alive');
    assert.match(html, /id="boot-screen"/);
  });
  test('service worker never caches API calls', () => {
    const sw = read('client/sw.js');
    assert.match(sw, /!url\.pathname\.startsWith\('\/api\/'\)/);
  });
});
