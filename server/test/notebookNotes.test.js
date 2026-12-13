// Owner's notebook notes (Dec 2026): goal rep ranges, fitness-only interests, exercise
// pictures and how-to cards, the 1RM guide, and the Weight + Body nav merge.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../../client/lib/progression');
const A = require('../../client/lib/activities');
const G = require('../../client/lib/exerciseGuide');
const M = require('../../client/lib/exerciseMedia');
const SRC = require('../../data/exercise-image-sources.json');
const { seedExercises } = require('../../data/seed-exercises');
const { PROGRAMS } = require('../routes/workouts');

G.setMedia(M.IMAGES, M.META);
const root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const app = read('client/app.js');
const html = read('client/index.html');
const info = read('client/exerciseInfo.js');
const workouts = read('server/routes/workouts.js');

// ---------- 1. Rep ranges by goal ----------
test('goal rep ranges live in one config with the owner\'s numbers', () => {
  assert.deepEqual(P.GOAL_REP_RANGES, { power: [2, 4], strength: [4, 6], hypertrophy: [8, 12], endurance: [15, 20] });
  for (const [k, [lo, hi]] of Object.entries(P.GOAL_REP_RANGES)) {
    assert.equal(P.TRAINING_GOALS[k].low, lo);
    assert.equal(P.TRAINING_GOALS[k].high, hi);
    assert.equal(P.TRAINING_GOALS[k].repLabel, `${lo}–${hi} reps`);
    assert.match(P.TRAINING_GOALS[k].summary, new RegExp(`^${lo}–${hi} reps on most exercises`));
  }
  // The UI reads the labels from the config instead of hard-coding them.
  assert.match(app, /window\.Progression\.TRAINING_GOALS\[k\]/);
  assert.doesNotMatch(app, /hint: '6–12 reps'/);
});

test('most exercises follow the goal; Olympic lifts, jumps, conditioning, core, and carries keep their own range', () => {
  const lift = (name) => seedExercises.find((e) => e.name === name);
  for (const goal of P.TRAINING_GOAL_KEYS) {
    const [lo, hi] = P.GOAL_REP_RANGES[goal];
    for (const n of ['Back Squat', 'Bench Press', 'Lat Pulldown', 'Leg Curl', 'Barbell Curl', 'Chest Press Machine']) {
      const r = P.rangeFor({ focus: goal, exercise: lift(n) });
      assert.deepEqual([r.low, r.high], [lo, hi], `${goal} ${n}`);
      assert.equal(r.exception, null);
    }
  }
  assert.equal(P.rangeFor({ focus: 'endurance', exercise: lift('Power Clean') }).exception, 'olympic');
  assert.deepEqual([P.rangeFor({ focus: 'endurance', exercise: lift('Power Clean') }).low, P.rangeFor({ focus: 'endurance', exercise: lift('Power Clean') }).high], [2, 4]);
  assert.equal(P.rangeFor({ focus: 'hypertrophy', exercise: lift('Box Jump') }).exception, 'plyometric');
  assert.equal(P.rangeFor({ focus: 'strength', exercise: lift('Plank') }).exception, 'core');
  assert.equal(P.rangeFor({ focus: 'strength', exercise: lift('Farmer Carry') }).exception, 'carry');
  assert.equal(P.rangeFor({ focus: 'strength', exercise: lift('Sled Push') }).exception, 'conditioning');
  // Olympic lifts and jumps get at least 2 minutes of rest even on endurance.
  assert.ok(P.rangeFor({ focus: 'endurance', exercise: lift('Snatch') }).restSec >= 120);
  // Share of the library that follows the goal range ("most exercises").
  const follows = seedExercises.filter((e) => !P.repExceptionKey(e)).length;
  assert.ok(follows / seedExercises.length > 0.75, `${follows}/${seedExercises.length}`);
});

test('no goal set keeps the old defaults, and explicit routine numbers still win', () => {
  const r = P.rangeFor({ exercise: { pattern: 'plyometric' } });
  assert.deepEqual([r.low, r.high, r.exception], [8, 12, null]);
  const s = P.rangeFor({ focus: 'strength', repMin: 8, repMax: 10, exercise: { pattern: 'core' } });
  assert.deepEqual([s.low, s.high], [8, 10]);
});

test('plan generation and load suggestions apply goal ranges per exercise', () => {
  assert.match(workouts, /function goalReps\(doc, defaults, name\)/);
  assert.match(workouts, /focus: range\.goal \? range\.focus : null/);
  assert.match(workouts, /exercise: exLib/);
  assert.match(app, /secondary: woSecondary\(\), repMin, repMax, exercise: info \}\)/);
  assert.match(app, /class="wx-range"/);
  assert.match(html, /id="training-goal-ranges"/);
});

test('secondary goal is stored on Settings (default none)', () => {
  const Settings = require('../models/Settings');
  assert.ok(Settings.schema.path('secondaryGoal'));
  assert.equal(Settings.schema.path('secondaryGoal').defaultValue, null);
});

// ---------- 2. Fitness-only interests ----------
test('interest picker lists only fitness and sport activities', () => {
  const all = A.GROUPS.flatMap((g) => g.items.map((i) => i[0]));
  for (const gone of ['Hunting', 'Fishing', 'Gardening', 'Dog walking', 'Playing with kids', 'Coaching', 'Weight loss']) {
    assert.ok(!all.includes(gone), gone);
    assert.equal(A.lookup(gone), null);
  }
  assert.ok(!A.GROUPS.some((g) => g.label === 'Everyday & recreation'));
  for (const kept of ['General fitness', 'Hiking', 'Running', 'Brazilian jiu-jitsu', 'Yoga']) assert.ok(all.includes(kept), kept);
});

test('people who saved a removed interest keep it and it still steers programs', () => {
  assert.deepEqual(A.archetypesFor('Hunting'), ['outdoor']);
  assert.deepEqual(A.archetypesFor('weight loss'), ['general', 'conditioning']);
  assert.deepEqual(A.archetypesFor('Guitar'), []);
  // Settings shows saved values that are no longer in the catalog under "Your other interests".
  assert.match(app, /saved\.filter\(\(n\) => !ACT\.lookup\(n\)\)/);
  assert.match(app, /Your other interests/);
});

// ---------- 3. Pictures ----------
test('every mapped picture is self-hosted, small, and from the public-domain source', () => {
  assert.match(SRC._about, /Unlicense/);
  assert.match(SRC._about, /1932bd844ae839ec2d9bcdc95be43f49636ee0d4/);
  const names = new Set(seedExercises.map((e) => e.name));
  for (const [name, [id, match]] of Object.entries(SRC.map)) {
    assert.ok(names.has(name), `unknown exercise ${name}`);
    assert.ok(['exact', 'similar'].includes(match));
    for (const n of [0, 1]) {
      const f = path.join(root, 'client/img/exercises', `${id}-${n}.webp`);
      assert.ok(fs.existsSync(f), f);
      assert.ok(fs.statSync(f).size < 60 * 1024, `${f} is too big`);
    }
  }
  for (const [name, [id, match]] of Object.entries(SRC.map)) assert.deepEqual(M.IMAGES[name].slice(0, 2), [id, match], 'run node scripts/build-exercise-images.js');
  assert.ok(!/https?:\/\/(raw\.githubusercontent|wger)/.test(info + app), 'no hotlinked pictures');
  assert.match(read('client/credits.html'), /Unlicense/);
  assert.match(html, /credits\.html/);
});

test('exercises without any picture still get a clean placeholder', () => {
  assert.equal(G.imagesFor('My Custom Exercise'), null);
  assert.match(info, /function placeholder\(/);
  assert.match(info, /No photo yet/);
});

// ---------- 4. How-to cards ----------
test('every library exercise and every plan exercise has a complete how-to card', () => {
  const planNames = new Set(PROGRAMS.flatMap((p) => p.days.flatMap((d) => d.exercises)));
  for (const n of [...seedExercises.map((e) => e.name), ...planNames]) {
    const c = G.lookup(n);
    assert.ok(c, `missing card for ${n}`);
    for (const f of ['setup', 'steps', 'cues', 'mistakes', 'safety']) {
      assert.ok(Array.isArray(c[f]) && c[f].length > 0, `${n}: ${f}`);
      c[f].forEach((t) => assert.ok(typeof t === 'string' && t.length > 3 && t.length < 400, `${n}: ${f}: ${t}`));
    }
  }
  assert.equal(G.lookup('deadlift').name, 'Conventional Deadlift');
});

test('info buttons open the card from workouts and plan days', () => {
  assert.match(app, /function exInfoBtn\(/);
  assert.ok((app.match(/exInfoBtn\(/g) || []).length >= 3);
  assert.match(info, /data-ex-info/);
  assert.match(info, /Common mistakes/);
  assert.match(html, /lib\/exerciseGuide\.js/);
  assert.match(html, /lib\/exerciseMedia\.js/);
  assert.match(html, /exerciseInfo\.js/);
});

// ---------- 5. 1RM ----------
test('estimate1rm uses Epley and Brzycki and flags high-rep estimates', () => {
  const e = P.estimate1rm(200, 5);
  assert.equal(Math.round(e.epley), 233);
  assert.equal(Math.round(e.brzycki), 225);
  assert.equal(e.reliable, true);
  assert.equal(P.estimate1rm(100, 1).average, 100);
  assert.equal(P.estimate1rm(100, 12).reliable, false);
  assert.equal(P.estimate1rm(0, 5), null);
  assert.equal(P.estimate1rm(100, 0), null);
  assert.equal(P.estimate1rm(100, 25), null);
});

test('1RM guide covers the safe-testing essentials and is linked from 1RM features', () => {
  for (const must of [/Warm-up sets/, /Rest 3–5 minutes/, /3–5 heavy attempts/, /spotter/i, /safety bars/i, /Stop the test if/, /Use an estimate instead if/, /Epley/, /Brzycki/, /Not medical advice/]) {
    assert.match(info, must);
  }
  assert.match(app, /class="wx-1rm-help" data-1rm-guide/);
  assert.match(html, /data-1rm-guide/);
});

test('members under 18 never see the max-testing protocol', () => {
  const teenBranch = info.slice(info.indexOf('if (isTeen()) {'), info.indexOf("show(`${head('Strength guide', 'How to test your 1RM safely')}"));
  assert.match(teenBranch, /Estimate your 1RM/);
  assert.match(teenBranch, /calcHtml\(\)/);
  assert.doesNotMatch(teenBranch, /Warm-up sets|attempt|opener/i);
  assert.match(info, /HEAVY\.test\(title\) && !isTeen\(\)/);
  assert.match(app, /currentUser\.ageGroup === 'teen' \? 'How it’s estimated' : 'How to test'/);
});
