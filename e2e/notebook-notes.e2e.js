#!/usr/bin/env node
// End-to-end check for the owner's notebook notes, run against a LOCAL server seeded with
// scripts/seed-local-demo.js (never production). Covers goal rep ranges, the fitness-only
// interest list, exercise photos, the how-to card, the 1RM guide (adult and teen), the
// exercise library, and the Weight & body nav merge. Saves screenshots when SHOTS is set.
//
//   BASE=http://127.0.0.1:4012 SHOTS=/workspace node e2e/notebook-notes.e2e.js
// Needs playwright-core and Chrome (PLAYWRIGHT_CORE / CHROME_PATH to override).
const path = require('path');
const assert = require('assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const BASE = process.env.BASE || 'http://127.0.0.1:4012';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) { console.error('Refusing: BASE must be a local server.'); process.exit(2); }
const SHOTS = process.env.SHOTS || '';
const PW = process.env.DEMO_PASSWORD || 'local-demo-only-123';
const IPHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
const DESKTOP = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };

const errors = [];
function track(page, label) {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${label}] pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/api/auth/me')) errors.push(`[${label}] http ${r.status()}: ${r.url()}`); });
}
async function shot(page, name, opts = {}) {
  if (!SHOTS) return;
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, `fc-notes-${name}.png`), ...opts });
}
async function login(page, username) {
  await page.goto(BASE + '/');
  await page.waitForSelector('#landing', { state: 'visible' });
  await page.click('.landing-top [data-auth-open="login-form"]');
  await page.fill('#login-username', username);
  await page.fill('#login-password', PW);
  await page.click('#login-form button[type=submit]');
  await page.waitForSelector('#app', { state: 'visible' });
  await page.waitForTimeout(800);
  // Dismiss day-one setup or other sheets if they appear.
  for (const sel of ['[data-ob-skip]', '#onboarding [data-ob-close]']) { const b = await page.$(sel); if (b && await b.isVisible()) await b.click().catch(() => {}); }
}
async function go(page, slug) {
  await page.evaluate((s) => { location.hash = '#/' + s; }, slug);
  await page.waitForTimeout(600);
}
async function imagesLoaded(page, sel) {
  return page.$$eval(sel, (imgs) => imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0));
}

async function adultFlow(browser, device, tag) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  track(page, `demo-${tag}`);
  await login(page, 'demo');

  // 1. Goal rep ranges: pick Hypertrophy on Goals & events.
  await go(page, 'goals');
  await page.click('#goal-training-focus input[value="hypertrophy"]');
  await page.waitForTimeout(700);
  const tiles = (await page.textContent('#goal-training-focus')).replace(/\s+/g, '');
  for (const t of ['Power2–4reps', 'Strength4–6reps', 'Hypertrophy8–12reps', 'Endurance15–20reps']) assert.ok(tiles.includes(t), `goal tiles show ${t}`);
  assert.match(await page.textContent('#training-goal-ranges'), /keep their own ranges/);
  assert.match(await page.textContent('#training-goal-hint'), /8–12 reps on most exercises/);
  await page.$eval('#training-goal-card', (el) => el.scrollIntoView({ block: 'start' }));
  await shot(page, `goal-ranges-${tag}`);

  // 2. Interests: removed items are gone from the catalog; a saved removed item still shows.
  const saved = await page.evaluate(async () => {
    const cur = await (await fetch('/api/settings', { credentials: 'include' })).json();
    const interests = [...new Set([...(cur.interests || []), 'Gardening'])];
    const r = await fetch('/api/settings', { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ interests }) });
    return r.status;
  });
  assert.equal(saved, 200);
  await page.reload();
  await page.waitForSelector('#app', { state: 'visible' });
  await go(page, 'settings');
  const other = await page.$$eval('#interest-groups details', (ds) => {
    const d = ds.find((x) => /Your other interests/.test(x.textContent.slice(0, 80)));
    return d ? [...d.querySelectorAll('.interest-check')].map((c) => [c.value, c.checked]) : null;
  });
  assert.ok(other && other.some(([v, c]) => v === 'Gardening' && c), 'saved retired interest stays visible and checked');
  const catalog = await page.$$eval('#interest-groups details', (ds) => ds.filter((d) => !/Your other interests/.test(d.textContent.slice(0, 80))).flatMap((d) => [...d.querySelectorAll('.interest-check')].map((e) => e.value)));
  for (const gone of ['Gardening', 'Dog walking', 'Playing with kids', 'Fishing', 'Coaching']) assert.ok(!catalog.includes(gone) || gone === 'Hunting', `${gone} removed`);
  const groups = await page.$$eval('#interest-groups .interest-group-name', (els) => els.map((e) => e.textContent));
  assert.ok(!groups.includes('Everyday & recreation'));
  await page.$eval('#interest-groups', (el) => {
    el.querySelectorAll('details').forEach((d) => { d.open = /General fitness|Your other interests|Strength/.test(d.textContent.slice(0, 60)); });
    el.closest('.card').scrollIntoView({ block: 'start' });
  });
  await shot(page, `hobbies-${tag}`);

  // 3. Exercise with its picture, in a live workout.
  await go(page, 'workouts');
  await page.fill('#wo-ex-search', 'Back Squat');
  await page.waitForSelector('#wo-ex-results.open .search-item-ex');
  assert.ok(await imagesLoaded(page, '#wo-ex-results .ex-thumb-photo'), 'search results show photos');
  await page.click('#wo-ex-results .search-item-ex[data-name="Back Squat"]');
  await page.waitForSelector('.wx-card .ex-thumb-photo');
  assert.match(await page.textContent('.wx-card .wx-range'), /8–12 reps/);
  await page.waitForTimeout(400);
  assert.ok(await imagesLoaded(page, '.wx-card .ex-thumb-photo'));
  await page.$eval('.wx-card', (el) => el.scrollIntoView({ block: 'center' }));
  await shot(page, `exercise-picture-${tag}`);

  // 4. Info card.
  await page.click('.wx-card .ex-info-btn');
  await page.waitForSelector('#exi-sheet:not([hidden]) .exi-pics img');
  await page.waitForTimeout(500);
  assert.ok(await imagesLoaded(page, '#exi-sheet .exi-pic img'), 'card photos load');
  const card = await page.textContent('#exi-sheet');
  for (const t of ['Setup', 'How to do it', 'Key cues', 'Common mistakes', 'Safety', 'Your target', '8–12 reps', 'not medical advice', 'Barbell', 'Testing your max?']) assert.ok(card.includes(t), `card has ${t}`);
  await shot(page, `info-card-${tag}`);
  // 5. 1RM guide (linked from the card).
  await page.click('#exi-sheet [data-1rm-guide]');
  await page.waitForSelector('#exi-sheet .exi-table');
  const guide = await page.textContent('#exi-sheet');
  for (const t of ['Use an estimate instead if', 'Warm-up sets', 'Max attempts', 'Rest 3–5 minutes', 'Spotters and safety bars', 'Stop the test if', 'Epley', 'Brzycki', 'Not medical advice']) assert.ok(guide.includes(t), `guide has ${t}`);
  await page.fill('#exi-calc-w', '185');
  await page.fill('#exi-calc-r', '5');
  assert.match(await page.textContent('#exi-calc-out'), /≈ 212 lb/);
  await shot(page, `1rm-guide-${tag}`);
  await page.click('#exi-sheet [data-exi-close]');
  assert.ok(await page.$eval('#exi-sheet', (el) => el.hidden));
  // The workout card links the guide from the 1RM line too.
  assert.ok(await page.$('.wx-card [data-1rm-guide]'));

  // Library: exercises with no free photo now show a self-hosted illustration, labelled as one.
  await page.click('[data-ex-library]');
  await page.fill('#exi-search', 'landmine');
  await page.click('#exi-lib .exi-lib-item:not([hidden])');
  await page.waitForSelector('#exi-sheet .exi-pic-row img');
  assert.match(await page.textContent('#exi-sheet'), /Illustration/);
  assert.ok(!(await page.textContent('#exi-sheet')).includes('No photo yet'));
  await page.keyboard.press('Escape');

  // Plan day view rows have info buttons too.
  // 6. Nav: Weight merged into Body; old #/weight link still lands there.
  await go(page, 'weight');
  assert.ok(await page.$eval('#body', (el) => el.classList.contains('active')));
  assert.ok(await page.isVisible('#weight-date'));
  if (tag === 'iphone') {
    const chips = await page.$$eval('#sub-nav .sub-chip', (els) => els.map((e) => e.textContent.trim()));
    assert.deepEqual(chips, ['Diary', 'Food', 'Nutrition', 'Weight & body']);
  } else {
    const items = await page.$$eval('#ng-log-items button[data-panel]', (els) => els.filter((e) => !e.hidden).map((e) => e.textContent.trim()));
    assert.deepEqual(items, ['Diary', 'Food', 'Nutrition', 'Weight & body']);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, `nav-${tag}`);

  // Clean up: discard the in-progress workout so later runs start fresh.
  await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });
  await ctx.close();
}

async function teenFlow(browser) {
  const ctx = await browser.newContext(IPHONE);
  const page = await ctx.newPage();
  track(page, 'teen');
  await login(page, 'jordan');
  await go(page, 'workouts');
  await page.click('[data-1rm-guide]');
  await page.waitForSelector('#exi-sheet:not([hidden])');
  const txt = await page.textContent('#exi-sheet');
  assert.match(txt, /Estimate your 1RM/);
  assert.ok(!/Warm-up sets|Max attempts|opener/i.test(txt), 'teen sees no max-testing steps');
  await page.keyboard.press('Escape');
  await page.click('[data-ex-library]');
  await page.fill('#exi-search', 'bench press');
  await page.click('#exi-lib .exi-lib-item[data-name="bench press"]');
  await page.waitForSelector('#exi-sheet .exi-sec');
  assert.ok(!(await page.textContent('#exi-sheet')).includes('Testing your max?'), 'no max prompt on cards for teens');
  await shot(page, '1rm-guide-teen-iphone');
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  let failed = false;
  try {
    await adultFlow(browser, IPHONE, 'iphone');
    await adultFlow(browser, DESKTOP, 'desktop');
    await teenFlow(browser);
  } catch (err) {
    failed = true;
    console.error('FAIL', err && err.stack || err);
  }
  await browser.close();
  const real = errors.filter((e) => !/unpkg\.com|html5-qrcode/.test(e));
  if (real.length) { console.error('Browser errors:\n' + real.join('\n')); failed = true; }
  console.log(failed ? 'E2E FAILED' : 'E2E PASSED');
  process.exit(failed ? 1 : 0);
})();
