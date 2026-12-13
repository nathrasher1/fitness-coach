// Weekly progress report: week boundaries, PRs, volume, adherence, empty weeks, under-18
// rules and the coach share permissions. Pure functions and fake loaders; no database.
const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const W = require('../services/weeklyReport');
const C = require('../services/coach');

const TODAY = '2026-12-13'; // a Sunday
const set = (weight, reps, type = 'working') => ({ weight, reps, type });
const log = (date, exercises) => ({ date, exercises });
const ex = (name, sets) => ({ exerciseName: name, sets });

describe('weekRange', () => {
  test('defaults to Monday–Sunday in local dates', () => {
    const r = W.weekRange(TODAY);
    assert.deepStrictEqual([r.start, r.end, r.prevStart, r.prevEnd, r.weekStartsOn, r.current], ['2026-12-07', '2026-12-13', '2026-11-30', '2026-12-06', 1, true]);
  });
  test('Sunday and Saturday starts', () => {
    assert.deepStrictEqual([W.weekRange(TODAY, 0).start, W.weekRange(TODAY, 0).end], ['2026-12-13', '2026-12-19']);
    assert.deepStrictEqual([W.weekRange(TODAY, 6).start, W.weekRange(TODAY, 6).end], ['2026-12-12', '2026-12-18']);
  });
  test('offset moves whole weeks and marks past weeks', () => {
    const r = W.weekRange(TODAY, 1, -1);
    assert.deepStrictEqual([r.start, r.end, r.current], ['2026-11-30', '2026-12-06', false]);
  });
  test('bad week starts fall back to Monday', () => {
    for (const bad of [undefined, null, 7, -1, 'x', 2.5]) assert.strictEqual(W.normalizeWeekStart(bad), 1);
    assert.strictEqual(W.normalizeWeekStart('0'), 0);
  });
  test('crosses month and year ends', () => {
    const r = W.weekRange('2027-01-02', 1);
    assert.deepStrictEqual([r.start, r.end], ['2026-12-28', '2027-01-03']);
  });
});

describe('PRs', () => {
  const prior = [log('2026-11-20', [ex('Back Squat', [set(220, 5), set(220, 5)]), ex('Curl', [set(30, 12)])])];
  test('weight and estimated 1RM PRs against earlier weeks', () => {
    const prs = W.findPRs([log('2026-12-08', [ex('Back Squat', [set(225, 5)])])], prior);
    assert.strictEqual(prs.length, 1);
    assert.deepStrictEqual(prs[0].records.map((r) => r.kind), ['weight', 'e1rm']);
    assert.strictEqual(prs[0].records[0].previous, 220);
  });
  test('more reps at the same weight is an e1RM PR only', () => {
    const prs = W.findPRs([log('2026-12-08', [ex('Back Squat', [set(220, 8)])])], prior);
    assert.deepStrictEqual(prs[0].records.map((r) => r.kind), ['e1rm']);
  });
  test('first-time exercises, warm-ups and high-rep sets for e1RM do not count', () => {
    assert.deepStrictEqual(W.findPRs([log('2026-12-08', [ex('Deadlift', [set(400, 3)])])], prior), []);
    assert.deepStrictEqual(W.findPRs([log('2026-12-08', [ex('Back Squat', [set(300, 3, 'warmup')])])], prior), []);
    const curl = W.findPRs([log('2026-12-08', [ex('Curl', [set(30, 15)])])], prior);
    assert.deepStrictEqual(curl, [], 'same weight, reps above 10: no PR');
  });
  test('names match case-insensitively', () => {
    assert.strictEqual(W.findPRs([log('2026-12-08', [ex('back squat', [set(230, 3)])])], prior).length, 1);
  });
});

describe('volume', () => {
  test('working sets only, by muscle group from exercise info', () => {
    const info = { 'bench press': { primaryMuscles: ['chest'] }, 'leg press': { primaryMuscles: ['quads'] } };
    const v = W.volumeOf([log('2026-12-08', [ex('Bench Press', [set(100, 10), set(45, 10, 'warmup')]), ex('Leg Press', [set(200, 10)])])], (e) => info[e.exerciseName.toLowerCase()]);
    assert.strictEqual(v.total, 3000);
    assert.deepStrictEqual(v.groups, { Chest: 1000, Legs: 2000 });
  });
  test('name fallback when there is no exercise info', () => {
    assert.strictEqual(W.muscleGroupOf(null, 'Lateral Raise'), 'Shoulders');
    assert.strictEqual(W.muscleGroupOf(null, 'Lat Pulldown'), 'Back');
    assert.strictEqual(W.muscleGroupOf(null, 'Goblet Squat'), 'Legs');
    assert.strictEqual(W.muscleGroupOf(null, 'Mystery Move'), 'Other');
  });
});

function input(extra = {}) {
  return {
    range: W.weekRange(TODAY), today: TODAY,
    weekLogs: [log('2026-12-08', [ex('Back Squat', [set(225, 5), set(225, 5)])])],
    prevLogs: [log('2026-12-01', [ex('Back Squat', [set(220, 5), set(220, 5)])])],
    priorLogs: [log('2026-12-01', [ex('Back Squat', [set(220, 5)])])],
    trainingDates: ['2026-12-01', '2026-12-03', '2026-12-08', '2026-12-10', '2026-12-12'],
    schedule: { mode: 'weekdays', days: [1, 3, 5] },
    streak: { streak: 4 },
    weights: [{ date: '2026-12-02', weight: 180 }, { date: '2026-12-04', weight: 180 }, { date: '2026-12-08', weight: 179 }, { date: '2026-12-12', weight: 178 }],
    foodLogs: [{ date: '2026-12-08', calories: 2000, protein: 150 }, { date: '2026-12-09', calories: 1500, protein: 100 }, { date: '2026-12-09', calories: 200, protein: 10 }],
    targets: { calories: 2000, protein: 160 },
    ...extra
  };
}

describe('buildReport', () => {
  test('full week', () => {
    const r = W.buildReport(input());
    assert.strictEqual(r.empty, false);
    assert.strictEqual(r.prs.length, 1);
    assert.strictEqual(r.volume.total, 2250);
    assert.strictEqual(r.volume.previous, 2200);
    assert.strictEqual(r.volume.changePct, 2);
    assert.deepStrictEqual(r.workouts.dates, ['2026-12-08', '2026-12-10', '2026-12-12']);
    assert.strictEqual(r.workouts.planned, 3);
    assert.strictEqual(r.streak.current, 4);
    assert.strictEqual(r.streak.trend.length, W.TREND_WEEKS);
    assert.deepStrictEqual(r.streak.trend.slice(-2).map((t) => t.trainingDays), [2, 3]);
    assert.strictEqual(r.bodyweight.change, -1.5, 'average vs last week');
    assert.strictEqual(r.nutrition.daysLogged, 2);
    assert.strictEqual(r.nutrition.daysOnTarget, 1, 'within ±10% of target');
    assert.strictEqual(r.nutrition.daysProteinMet, 1, 'protein ≥ 90% of target');
  });
  test('empty week is flagged and every section still renders', () => {
    const r = W.buildReport(input({ weekLogs: [], prevLogs: [], trainingDates: [], weights: [], foodLogs: [] }));
    assert.strictEqual(r.empty, true);
    assert.deepStrictEqual(r.prs, []);
    assert.strictEqual(r.volume.total, 0);
    assert.strictEqual(r.volume.changePct, null);
    assert.strictEqual(r.workouts.trainingDays, 0);
    assert.strictEqual(r.bodyweight, null);
    assert.strictEqual(r.nutrition, null);
    assert.strictEqual(r.streak.direction, 'steady');
  });
  test('only requested sections are included', () => {
    const r = W.buildReport(input({ sections: ['bodyweight'] }));
    assert.deepStrictEqual(Object.keys(r).sort(), ['bodyweight', 'empty', 'range', 'sections']);
  });
  test('under-18: facts only, no calorie target or adherence', () => {
    const r = W.buildReport(input({ teen: true }));
    assert.strictEqual(r.nutrition.target, null);
    assert.strictEqual(r.nutrition.daysOnTarget, null);
    assert.strictEqual(r.nutrition.factsOnly, true);
    assert.strictEqual(r.bodyweight.factsOnly, true);
  });
  test('flex schedule plans 7 minus rest days; first-to-last weigh-in without last week', () => {
    const r = W.buildReport(input({ schedule: { mode: 'flex', rest: 2 }, weights: [{ date: '2026-12-08', weight: 179 }, { date: '2026-12-12', weight: 178 }] }));
    assert.strictEqual(r.workouts.planned, 5);
    assert.strictEqual(r.bodyweight.change, -1);
    assert.match(r.bodyweight.changeBasis, /first to last/);
  });
});

describe('coach: weekly report sections follow share permissions', () => {
  test('section mapping', () => {
    assert.deepStrictEqual(C.reportSections({ permissions: { workouts: true }, group: 'adult' }), ['prs', 'volume', 'workouts']);
    assert.deepStrictEqual(C.reportSections({ permissions: { workouts: true }, group: 'adult', profileVisibility: { streak: true } }), ['prs', 'volume', 'workouts', 'streak']);
    assert.deepStrictEqual(C.reportSections({ permissions: { weight: true }, group: 'adult' }), ['bodyweight']);
    assert.deepStrictEqual(C.reportSections({ permissions: { food: true }, group: 'adult' }), ['nutrition']);
    assert.deepStrictEqual(C.reportSections({ permissions: { weight: true }, group: 'teen', teenSharesBody: false }), [], 'teen body needs their switch');
    assert.deepStrictEqual(C.reportSections({ permissions: { weight: true }, group: 'teen', teenSharesBody: true }), ['bodyweight']);
    assert.deepStrictEqual(C.reportSections({ permissions: { goals: true, body: true }, group: 'adult' }), []);
  });

  function deps({ permissions = { workouts: true }, group = 'adult', blocked = [], paused = false, owner = 'aaaaaaaaaaaaaaaaaaaaaaaa' } = {}) {
    const seen = [];
    return {
      seen,
      receivedShares: async () => [{ owner: { _id: owner, username: 'sam', displayName: 'Sam' }, permissions }],
      blockedIds: async () => blocked,
      canConnect: async () => !paused,
      groupOf: async () => group,
      profile: async () => ({ visibility: {} }),
      teenSharesBody: async () => false,
      personCard: (u) => ({ id: String(u._id), username: u.username, displayName: u.displayName, avatar: '' }),
      weeklyReport: async (id, today, opts) => { seen.push({ id, today, opts }); return { sections: opts.sections }; }
    };
  }
  const OWNER = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  test('loads only allowed sections for a shared person', async () => {
    const d = deps({ permissions: { workouts: true, food: true } });
    const out = await C.coachWeek('viewer', OWNER, TODAY, { offset: -1 }, d);
    assert.deepStrictEqual(d.seen[0].opts.sections, ['prs', 'volume', 'workouts', 'nutrition']);
    assert.strictEqual(d.seen[0].opts.offset, -1);
    assert.strictEqual(out.readOnly, true);
  });
  test('teen: facts only flag passed through', async () => {
    const d = deps({ group: 'teen' });
    const out = await C.coachWeek('viewer', OWNER, TODAY, {}, d);
    assert.strictEqual(out.factsOnly, true);
    assert.strictEqual(d.seen[0].opts.teen, true);
  });
  test('no share, blocked, paused, nothing allowed, or self -> null and nothing loaded', async () => {
    for (const d of [deps({ owner: 'bbbbbbbbbbbbbbbbbbbbbbbb' }), deps({ blocked: [OWNER] }), deps({ paused: true }), deps({ permissions: { goals: true } })]) {
      assert.strictEqual(await C.coachWeek('viewer', OWNER, TODAY, {}, d), null);
      assert.strictEqual(d.seen.length, 0);
    }
    assert.strictEqual(await C.coachWeek(OWNER, OWNER, TODAY, {}, deps()), null);
  });
});

describe('wiring', () => {
  const root = path.join(__dirname, '..', '..');
  const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
  test('routes are read-only GETs and mounted', () => {
    assert.match(read('server/index.js'), /app\.use\('\/api\/reports', require\('\.\/routes\/reports'\)\)/);
    const r = read('server/routes/reports.js');
    assert.match(r, /router\.get\('\/week'/);
    assert.ok(!/router\.(post|put|patch|delete)/.test(r));
    const c = read('server/routes/coach.js');
    assert.match(c, /router\.get\('\/:userId\/week'/);
    assert.match(c, /router\.all\('\/:userId\/week'[\s\S]*405/);
  });
  test('week start is a setting (default Monday) with its own validated route', () => {
    const Settings = require('../models/Settings');
    assert.strictEqual(Settings.schema.path('weekStartsOn').defaultValue, 1);
    assert.match(read('server/routes/settings.js'), /router\.put\('\/week-start'[\s\S]*v >= 0 && v <= 6/);
  });
  test('no emails or push notifications from the report', () => {
    for (const f of ['server/services/weeklyReport.js', 'server/routes/reports.js', 'client/weeklyReport.js']) {
      assert.ok(!/sendMail|nodemailer|webpush|Notification\(|pushManager/i.test(read(f)), f);
    }
  });
  test('client: dashboard card, full view, coach button', () => {
    const html = read('client/index.html');
    assert.match(html, /id="week-card"/);
    assert.match(html, /<script src="weeklyReport\.js"><\/script>/);
    assert.match(read('client/app.js'), /window\.WeeklyReport\.loadCard\(\)/);
    assert.match(read('client/coach.js'), /data-coach-week/);
  });
});
