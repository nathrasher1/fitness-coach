#!/usr/bin/env node
// Records client/demo/fixtures.json (the guest demo's sample data) from a LOCAL server
// seeded with scripts/seed-local-demo.js. It signs in as the fake "demo" account, opens
// every section, and saves the GET /api responses the app made. Dates in request paths
// are stored relative to the recording day ({d-3}); demo.js shifts dates to "today".
//
//   BASE=http://127.0.0.1:4011 node scripts/record-demo-fixtures.js
// Needs playwright-core and Chrome (PLAYWRIGHT_CORE / CHROME_PATH to override).
const path = require('path');
const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const BASE = process.env.BASE || 'http://127.0.0.1:4011';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) { console.error('Refusing: BASE must be a local server.'); process.exit(2); }
const OUT = path.join(__dirname, '../client/demo/fixtures.json');
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = key(new Date());
const toUtc = (k) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
const rel = (k) => Math.round((toUtc(k) - toUtc(TODAY)) / 86400000);
const months = (m) => (+m.slice(0, 4) - +TODAY.slice(0, 4)) * 12 + (+m.slice(5, 7) - +TODAY.slice(5, 7));
function normalizePath(p) {
  return p.replace(/\d{4}-\d{2}-\d{2}/g, (m) => `{d${rel(m) >= 0 ? '+' : ''}${rel(m)}}`).replace(/(month=)(\d{4}-\d{2})(?!-)/g, (_, a, m) => `${a}{m${months(m)}}`);
}
// Never keep anything that looks private even though the accounts are fake.
function scrub(v) {
  if (Array.isArray(v)) return v.map(scrub);
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) { if (['passwordHash', 'sessionId'].includes(k)) continue; o[k] = scrub(x); } return o; }
  return v;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const routes = {};
  let user = null;
  page.on('response', async (r) => {
    const u = new URL(r.url());
    if (!u.pathname.startsWith('/api/') || r.status() !== 200) return;
    const p = u.pathname.slice(4) + u.search;
    if (r.request().method() !== 'GET' && p !== '/auth/login') return;
    try {
      const body = await r.json();
      if (p === '/auth/login') { if (body.user) user = body.user; return; }
      if (p === '/auth/status' || p === '/auth/me') { if (body.user) user = body.user; return; }
      routes[normalizePath(p)] = scrub(body);
    } catch (_) { /* not JSON */ }
  });
  await page.goto(BASE + '/');
  await page.click('.landing-top [data-auth-open="login-form"]');
  await page.fill('#login-username', 'demo');
  await page.fill('#login-password', process.env.DEMO_PASSWORD || 'local-demo-only-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForSelector('#app', { state: 'visible' });
  await page.waitForTimeout(1500);
  const panels = ['dashboard', 'calendar', 'food', 'nutrition', 'recipes', 'weight', 'body', 'workouts', 'goals', 'people', 'coach', 'settings', 'dashboard'];
  for (const p of panels) { await page.evaluate((x) => window.FCNav.open(x), p); await page.waitForTimeout(900); }
  // Previous days on the Food log, and the shared views from the Coach page.
  await page.evaluate(() => window.FCNav.open('food'));
  for (let i = 0; i < 3; i++) { await page.evaluate(() => typeof shiftLogDate === 'function' && shiftLogDate(-1)); await page.waitForTimeout(500); }
  for (const u of ['sam', 'riley', 'jordan']) { await page.evaluate((x) => { window.FCNav.open('people'); window.Social.openShared(x); }, u); await page.waitForTimeout(900); }
  // Weekly report: this week and the two before it, for you and for each person who shares.
  await page.evaluate(() => window.FCNav.open('coach'));
  await page.waitForTimeout(900);
  const sharers = await page.evaluate(() => ((window.Coach && window.Coach.data && window.Coach.data.clients) || []).map((c) => c.id));
  for (const who of [null, ...sharers]) {
    for (const offset of [0, -1, -2]) { await page.evaluate(([id, o]) => window.WeeklyReport.open({ userId: id, offset: o }), [who, offset]); await page.waitForTimeout(600); }
  }
  await page.evaluate(() => window.WeeklyReport.close());
  await browser.close();
  if (!user) { console.error('Did not see the signed-in user'); process.exit(1); }
  const out = { recordedToday: TODAY, note: 'Sample data from a local test account (scripts/seed-local-demo.js). Not real people.', user: { ...scrub(user), email: 'demo@example.test' }, routes };
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`Wrote ${Object.keys(routes).length} routes to ${path.relative(process.cwd(), OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
})().catch((e) => { console.error(e); process.exit(1); });
