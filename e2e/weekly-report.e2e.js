#!/usr/bin/env node
// End-to-end check for the Dec 13 feature batch, run against a LOCAL server seeded with
// scripts/seed-local-demo.js (never production): secondary goals (picker, onboarding step,
// workout card tags), the new exercise photos and illustrations, Recipes merged into Food,
// and the weekly progress report (Dashboard card, full view, week start, empty week, coach
// read-only view, teen facts-only). Saves screenshots as fc-wk-*.png when SHOTS is set.
//
//   BASE=http://127.0.0.1:4012 SHOTS=/workspace node e2e/weekly-report.e2e.js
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
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, `fc-wk-${name}.png`), ...opts });
}
async function login(page, username, { keepOnboarding = false } = {}) {
  await page.goto(BASE + '/');
  await page.waitForSelector('#landing', { state: 'visible' });
  await page.click('.landing-top [data-auth-open="login-form"]');
  await page.fill('#login-username', username);
  await page.fill('#login-password', PW);
  await page.click('#login-form button[type=submit]');
  await page.waitForSelector('#app', { state: 'visible' });
  await page.waitForTimeout(900);
  if (keepOnboarding) return;
  for (const sel of ['[data-ob-skip]', '#onboarding-sheet [data-ob-close]']) { const b = await page.$(sel); if (b && await b.isVisible()) await b.click().catch(() => {}); }
}
async function go(page, slug) {
  await page.evaluate((s) => { location.hash = '#/' + s; }, slug);
  await page.waitForTimeout(600);
}
const text = (page, sel) => page.textContent(sel).then((t) => (t || '').replace(/\s+/g, ' '));
async function imagesLoaded(page, sel) {
  return page.$$eval(sel, (imgs) => imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0));
}
async function api(page, url, method = 'GET', body) {
  return page.evaluate(async ([u, m, b]) => {
    const r = await fetch('/api' + u, { method: m, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, [url, method, body]);
}
async function openLibrary(page, query) {
  await go(page, 'workouts');
  await page.click('[data-ex-library]');
  await page.fill('#exi-search', query);
  await page.click('#exi-lib .exi-lib-item:not([hidden])');
  await page.waitForSelector('#exi-sheet .exi-sec');
  await page.waitForTimeout(500);
}

async function adultFlow(browser, device, tag) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  track(page, `demo-${tag}`);
  await login(page, 'demo');

  // ---- 4. Weekly report: Dashboard card ----
  await go(page, 'dashboard');
  await page.waitForSelector('#week-card:not([hidden]) .wk-stats');
  const cardTxt = await text(page, '#week-card');
  for (const t of ['This week', 'Workouts', 'Volume', 'New PRs', 'Weight change', 'See full report']) assert.ok(cardTxt.includes(t), `card has ${t}`);
  await page.$eval('#week-card', (el) => el.scrollIntoView({ block: 'start' }));
  await page.evaluate(() => window.scrollBy(0, -70));
  await shot(page, `dashboard-card-${tag}`);

  // Full view.
  await page.click('#week-card [data-wk-open]');
  await page.waitForSelector('#wk-sheet:not([hidden]) [data-wk-sec="volume"]');
  const rep = await text(page, '#wk-sheet');
  for (const t of ['This week', 'New PRs', 'Back Squat', 'Est. 1RM', 'Total volume', 'Legs', 'vs last week', 'Workouts', 'planned', 'Streak', 'Bodyweight', 'average vs last week', 'Nutrition', 'days within 10%']) assert.ok(rep.includes(t), `report has ${t}`);
  assert.equal(await page.$$eval('#wk-sheet .wk-dot', (d) => d.length), 7);
  await shot(page, `report-top-${tag}`);
  await page.$eval('#wk-sheet [data-wk-sec="streak"]', (el) => el.scrollIntoView({ block: 'start' }));
  await shot(page, `report-bottom-${tag}`);

  // Previous week, then back.
  await page.click('#wk-sheet [data-wk-prev]');
  await page.waitForFunction(() => window.WeeklyReport.view.data && window.WeeklyReport.view.offset === -1);
  assert.match(await text(page, '#wk-title'), /Last week/);
  assert.ok(await page.$eval('#wk-sheet [data-wk-next]', (b) => !b.disabled));
  await page.click('#wk-sheet [data-wk-next]');
  await page.waitForFunction(() => window.WeeklyReport.view.data && window.WeeklyReport.view.offset === 0);
  assert.ok(await page.$eval('#wk-sheet [data-wk-next]', (b) => b.disabled), 'no future weeks');

  // Week start: Sunday, then back to Monday (the default).
  await page.selectOption('#wk-start', '0');
  await page.waitForFunction(() => window.WeeklyReport.view.data && window.WeeklyReport.view.data.range.weekStartsOn === 0);
  const sunStart = await page.evaluate(() => window.WeeklyReport.view.data.range.start);
  assert.equal(new Date(sunStart + 'T12:00:00').getDay(), 0);
  await page.selectOption('#wk-start', '1');
  await page.waitForFunction(() => window.WeeklyReport.view.data && window.WeeklyReport.view.data.range.weekStartsOn === 1);
  await page.click('#wk-sheet [data-wk-close]');

  // Empty week (before any seeded data).
  await page.evaluate(() => window.WeeklyReport.open({ offset: -10 }));
  await page.waitForSelector('#wk-sheet .wk-empty-week');
  assert.match(await text(page, '#wk-sheet'), /Nothing logged this week/);
  assert.match(await text(page, '#wk-sheet'), /No new PRs this week/);
  await shot(page, `report-empty-${tag}`);
  await page.click('#wk-sheet [data-wk-close]');

  // ---- 1. Secondary goal ----
  await go(page, 'goals');
  await page.click('#goal-training-focus input[value="strength"]');
  await page.waitForTimeout(700);
  assert.ok(await page.$eval('#goal-secondary-goal input[value="strength"]', (i) => i.disabled), "secondary can't match main");
  assert.ok(await page.$eval('#goal-secondary-goal input[value=""]', (i) => i.checked), 'default None');
  await page.click('#goal-secondary-goal input[value="hypertrophy"]');
  await page.waitForTimeout(700);
  const s1 = await api(page, '/settings');
  assert.equal(s1.body.secondaryGoal, 'hypertrophy');
  assert.match(await text(page, '#training-goal-card .secondary-goal-hint'), /Accessories .* follow Hypertrophy/);
  await page.$eval('#goal-secondary-goal', (el) => el.scrollIntoView({ block: 'center' }));
  await shot(page, `secondary-goal-${tag}`);
  // Server refuses a secondary equal to the main goal.
  const bad = await api(page, '/settings', 'PUT', { secondaryGoal: 'strength' });
  assert.equal(bad.status, 400);

  // Workout card tags: compound lift -> main goal; accessory -> secondary goal; exception wins.
  await go(page, 'workouts');
  for (const name of ['Back Squat', 'Leg Extension', 'Plank']) {
    await page.fill('#wo-ex-search', name);
    await page.waitForSelector(`#wo-ex-results.open .search-item-ex[data-name="${name}"]`);
    await page.click(`#wo-ex-results .search-item-ex[data-name="${name}"]`);
    await page.waitForTimeout(400);
  }
  const cards = await page.$$eval('.wx-card', (els) => els.map((el) => ({ title: el.querySelector('.wx-name, h3, strong')?.textContent || '', tag: el.querySelector('.wx-goal-tag')?.textContent || '', range: el.querySelector('.wx-range')?.textContent || '' })));
  const find = (n) => cards.find((c) => c.title.includes(n)) || {};
  assert.equal(find('Back Squat').tag, 'Main: Strength');
  assert.match(find('Back Squat').range, /4–6 reps/);
  assert.equal(find('Leg Extension').tag, 'Accessory: Hypertrophy');
  assert.match(find('Leg Extension').range, /8–12 reps/);
  assert.match(find('Plank').tag, /Own range/);
  await page.$$eval('.wx-card', (els) => { els[1].scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); });
  await shot(page, `workout-tags-${tag}`);
  await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} });

  // ---- 2. New photos and illustrations ----
  await openLibrary(page, 'burpee');
  await page.waitForSelector('#exi-sheet .exi-pic img');
  assert.ok(await imagesLoaded(page, '#exi-sheet .exi-pic img'));
  const burpee = await text(page, '#exi-sheet');
  assert.match(burpee, /Taco Fleur/);
  assert.match(burpee, /CC BY-SA 4\.0/);
  await shot(page, `photo-card-${tag}`);
  await page.keyboard.press('Escape');
  await openLibrary(page, 'pendulum squat');
  await page.waitForSelector('#exi-sheet .exi-pic img');
  assert.ok(await imagesLoaded(page, '#exi-sheet .exi-pic img'));
  assert.match(await text(page, '#exi-sheet'), /Illustration/);
  assert.ok(!(await text(page, '#exi-sheet')).includes('No photo yet'));
  await shot(page, `illustration-card-${tag}`);
  await page.keyboard.press('Escape');

  // ---- 3. Recipes inside Food ----
  await go(page, 'food');
  await page.waitForSelector('#food.active .food-seg-tabs');
  assert.equal(await page.getAttribute('[data-food-seg="log"]', 'aria-selected'), 'true');
  assert.ok(await page.isVisible('#food-log-list'));
  assert.ok(!(await page.isVisible('#recipes')));
  await page.click('[data-food-seg="recipes"]');
  await page.waitForTimeout(600);
  assert.ok(await page.isVisible('#recipes'));
  assert.ok(!(await page.isVisible('#food-log-list')));
  assert.equal(await page.evaluate(() => location.hash), '#/recipes');
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, `food-recipes-${tag}`);
  // An old #recipes link still opens the recipes segment inside Food.
  await go(page, 'dashboard');
  await page.evaluate(() => { location.hash = '#recipes'; });
  await page.waitForTimeout(700);
  assert.ok(await page.$eval('#food', (el) => el.classList.contains('active') && el.classList.contains('seg-recipes')));
  await page.click('[data-food-seg="log"]');
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => location.hash), '#/food');

  // ---- 4b. Coach view: read-only weekly report within share permissions ----
  await go(page, 'coach');
  await page.waitForSelector('#coach-list [data-coach-week]');
  await page.click('#coach-list [data-coach-week][data-coach-name="Sam Rivera"]');
  await page.waitForSelector('#wk-sheet:not([hidden]) [data-wk-sec="workouts"]');
  const sam = await text(page, '#wk-sheet');
  assert.match(sam, /read-only/);
  assert.ok(!(await page.$('#wk-start')), 'coach cannot change the week start');
  assert.ok(!(await page.$('#wk-sheet [data-wk-sec="nutrition"]')), 'food not shared -> no nutrition');
  assert.ok(await page.$('#wk-sheet [data-wk-sec="streak"]'));
  await shot(page, `coach-report-${tag}`);
  await page.click('#wk-sheet [data-wk-close]');
  await page.click('#coach-list [data-coach-week][data-coach-name="Jordan (teen)"]');
  await page.waitForSelector('#wk-sheet:not([hidden]) [data-wk-sec="workouts"]');
  assert.match(await text(page, '#wk-sheet'), /Under 18 · facts only/);
  assert.ok(!(await page.$('#wk-sheet [data-wk-sec="bodyweight"]')), 'teen body not shared with coach');
  await page.click('#wk-sheet [data-wk-close]');
  await page.click('#coach-list [data-coach-week][data-coach-name="Riley Chen"]');
  await page.waitForSelector('#wk-sheet:not([hidden]) [data-wk-sec="bodyweight"]');
  assert.equal(await page.$$eval('#wk-sheet [data-wk-sec]', (s) => s.length), 1, 'weight-only share shows only bodyweight');
  await page.click('#wk-sheet [data-wk-close]');
  const post = await api(page, `/coach/${await page.getAttribute('#coach-list [data-coach-week][data-coach-name="Sam Rivera"]', 'data-coach-week')}/week`, 'POST', {});
  assert.equal(post.status, 405);
  errors.splice(0, errors.length, ...errors.filter((e) => !/http 4(00|05)|status of 4(00|05)/.test(e))); // the two refusals above are expected

  // Reset the goals for later runs.
  await api(page, '/settings', 'PUT', { trainingFocus: [], secondaryGoal: null });
  await ctx.close();
}

async function teenFlow(browser) {
  const ctx = await browser.newContext(IPHONE);
  const page = await ctx.newPage();
  track(page, 'teen');
  await login(page, 'jordan');
  await go(page, 'dashboard');
  await page.waitForSelector('#week-card:not([hidden]) .wk-stats');
  await page.click('#week-card [data-wk-open]');
  await page.waitForSelector('#wk-sheet:not([hidden]) [data-wk-sec="workouts"]');
  const t = await text(page, '#wk-sheet');
  assert.ok(!/days within 10%|target/i.test(t), 'no calorie target for under-18s');
  await shot(page, 'report-teen-iphone');
  await ctx.close();
}

// Guest demo (sample data in the browser, never the server): report, Recipes inside Food, coach report.
async function demoFlow(browser) {
  const ctx = await browser.newContext(IPHONE);
  const page = await ctx.newPage();
  track(page, 'guest-demo');
  const writes = [];
  page.on('request', (r) => { if (r.url().includes('/api/') && r.method() !== 'GET') writes.push(r.url()); });
  await page.goto(BASE + '/');
  await page.click('#landing-demo');
  await page.waitForSelector('#demo-banner:not([hidden])');
  await page.waitForSelector('#week-card:not([hidden]) .wk-stats');
  await page.click('#week-card [data-wk-open]');
  await page.waitForSelector('#wk-sheet:not([hidden]) [data-wk-sec="prs"]');
  assert.match(await text(page, '#wk-sheet'), /Back Squat/);
  await page.click('#wk-sheet [data-wk-prev]');
  await page.waitForFunction(() => window.WeeklyReport.view.data && window.WeeklyReport.view.offset === -1);
  await page.click('#wk-sheet [data-wk-close]');
  await go(page, 'recipes');
  assert.ok(await page.$eval('#food', (el) => el.classList.contains('active') && el.classList.contains('seg-recipes')));
  assert.ok(await page.isVisible('#recipes'));
  await shot(page, 'demo-recipes-iphone');
  await go(page, 'coach');
  await page.click('#coach-list [data-coach-week][data-coach-name="Sam Rivera"]');
  await page.waitForSelector('#wk-sheet:not([hidden]) [data-wk-sec="workouts"]');
  assert.match(await text(page, '#wk-sheet'), /read-only/);
  assert.deepStrictEqual(writes, [], 'guest demo never writes to the server');
  await ctx.close();
}

async function onboardingFlow(browser, device, tag) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  track(page, `newbie-${tag}`);
  await login(page, 'newbie', { keepOnboarding: true });
  await page.waitForSelector('#onboarding-sheet [data-goal]');
  await page.click('#onboarding-sheet [data-goal]');
  await page.click('#onboarding-sheet [data-ob-next]'); // -> days
  await page.click('#onboarding-sheet [data-ob-next]'); // -> training
  await page.waitForSelector('#onboarding-sheet [data-tgoal]');
  assert.ok(await page.$eval('#onboarding-sheet [data-sgoal="hypertrophy"]', (b) => b.disabled), 'secondary needs a main goal');
  await page.click('#onboarding-sheet [data-tgoal="strength"]');
  assert.ok(await page.$eval('#onboarding-sheet [data-sgoal="strength"]', (b) => b.disabled));
  await page.click('#onboarding-sheet [data-sgoal="hypertrophy"]');
  assert.equal(await page.getAttribute('#onboarding-sheet [data-sgoal="hypertrophy"]', 'aria-checked'), 'true');
  await shot(page, `onboarding-training-${tag}`);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  let failed = false;
  try {
    await adultFlow(browser, IPHONE, 'iphone');
    await adultFlow(browser, DESKTOP, 'desktop');
    await teenFlow(browser);
    await demoFlow(browser);
    await onboardingFlow(browser, IPHONE, 'iphone');
    await onboardingFlow(browser, DESKTOP, 'desktop');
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
