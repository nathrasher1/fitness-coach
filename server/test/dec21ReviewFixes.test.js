// Review fixes for the Dec 21 notes features: Apple Health parsing, rest days, recipe macros,
// teen-safe assigned plans, access after a share is revoked, complementary suppression.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const path = require('path');
const zlib = require('zlib');
const P = require('../services/appleHealthParser');
const PDF = require('../services/pdfExport');
const AN = require('../services/analytics');

const REALISTIC = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<!DOCTYPE HealthData [<!ELEMENT HealthData (ExportDate,Me,(Record|Workout)*)>]>',
  '<HealthData locale="en_US">',
  ' <ExportDate value="2026-12-20 08:00:00 -0500"/>',
  ' <Me HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexMale"/>',
  ' <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Watch" unit="count/min" value="72" startDate="2026-12-10 07:00:00 -0500" endDate="2026-12-10 07:00:00 -0500">',
  '  <MetadataEntry key="HKMetadataKeyHeartRateMotionContext" value="1"/>',
  ' </Record>',
  ' <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Fitdays" unit="lb" value="181.4" startDate="2026-12-10 07:00:00 -0500" endDate="2026-12-10 07:00:00 -0500">',
  '  <MetadataEntry key="HKMetadataKeySyncIdentifier" value="abc"/>',
  ' </Record>',
  ' <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Scale" unit="kg" value="80.0" startDate="2026-12-11 07:00:00 -0500" endDate="2026-12-11 07:00:00 -0500"/>',
  ' <Record type="HKQuantityTypeIdentifierBodyFatPercentage" sourceName="Fitdays" unit="%" value="0.175" startDate="2026-12-10 07:00:00 -0500" endDate="2026-12-10 07:00:00 -0500">',
  '  <MetadataEntry key="HKMetadataKeySyncVersion" value="2"/>',
  ' </Record>',
  ' <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30.5" durationUnit="min" sourceName="Apple Watch" startDate="2026-12-11 18:00:00 -0500" endDate="2026-12-11 18:30:30 -0500">',
  '  <MetadataEntry key="HKIndoorWorkout" value="0"/>',
  '  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-12-11 18:00:00 -0500" endDate="2026-12-11 18:30:30 -0500" sum="361.2" unit="kcal"/>',
  '  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="2026-12-11 18:00:00 -0500" endDate="2026-12-11 18:30:30 -0500" sum="5.0" unit="km"/>',
  '  <WorkoutRoute sourceName="Apple Watch"></WorkoutRoute>',
  ' </Workout>',
  ' <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="2700" durationUnit="sec" totalEnergyBurned="1338.9" totalEnergyBurnedUnit="kJ" sourceName="EGYM &amp; Co" startDate="2026-12-12 17:00:00 -0500" endDate="2026-12-12 17:45:00 -0500">',
  '  <WorkoutEvent type="HKWorkoutEventTypePause" date="2026-12-12 17:20:00 -0500"/>',
  ' </Workout>',
  ' <Workout workoutActivityType="HKWorkoutActivityTypeCycling" duration="40" durationUnit="min" totalEnergyBurned="400" totalEnergyBurnedUnit="kcal" totalDistance="12" totalDistanceUnit="mi" sourceName="YMCA" startDate="2026-12-13 09:00:00 -0500" endDate="2026-12-13 09:40:00 -0500"/>',
  '</HealthData>'
].join('\n');

function chunked(text, size) {
  const p = P.createAppleHealthParser();
  for (let i = 0; i < text.length; i += size) p.write(text.slice(i, i + size));
  return p.end();
}

describe('Apple Health parser', () => {
  test('reads Records and Workouts that have child elements, including WorkoutStatistics', () => {
    const out = P.parseAppleHealthXml(REALISTIC);
    assert.strictEqual(out.sawHealthData, true);
    assert.deepStrictEqual(out.weights.map((w) => w.weight), [181.4, 176.4]);
    assert.strictEqual(out.bodyMetrics.length, 1);
    assert.strictEqual(out.bodyMetrics[0].bodyFatPct, 17.5);
    assert.strictEqual(out.workouts.length, 3);
    const run = out.workouts[0];
    assert.strictEqual(run.activeKcal, 361); // from WorkoutStatistics
    assert.strictEqual(run.distanceM, 5000); // 5 km from WorkoutStatistics
    assert.strictEqual(run.durationMin, 30.5);
    assert.strictEqual(run.start, '2026-12-11T23:00:00.000Z');
    const lift = out.workouts[1];
    assert.strictEqual(lift.durationMin, 45); // seconds -> minutes
    assert.strictEqual(lift.activeKcal, 320); // kJ -> kcal
    assert.strictEqual(lift.app, 'EGYM & Co');
    const ride = out.workouts[2];
    assert.strictEqual(ride.distanceM, 19312);
    assert.strictEqual(ride.activeKcal, 400);
  });

  test('gives the same result when the file arrives in tiny chunks', () => {
    const whole = P.parseAppleHealthXml(REALISTIC);
    for (const size of [1, 3, 7, 64]) {
      const c = chunked(REALISTIC, size);
      assert.deepStrictEqual(c.weights, whole.weights, 'weights chunk ' + size);
      assert.deepStrictEqual(c.bodyMetrics, whole.bodyMetrics, 'body chunk ' + size);
      assert.deepStrictEqual(c.workouts, whole.workouts, 'workouts chunk ' + size);
    }
  });

  test('when capped, keeps the most recent entries, not the oldest', () => {
    const rows = [];
    for (let i = 0; i < 50; i++) {
      const day = String(1 + (i % 28)).padStart(2, '0');
      const month = String(1 + Math.floor(i / 28)).padStart(2, '0');
      rows.push(' <Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="' + (150 + i) + '" startDate="2026-' + month + '-' + day + ' 07:00:00 -0500"><MetadataEntry key="k" value="v"/></Record>');
    }
    const p = P.createAppleHealthParser({ cap: 10 });
    p.write('<HealthData>\n' + rows.join('\n') + '\n</HealthData>');
    const out = p.end();
    assert.strictEqual(out.weights.length, 10);
    assert.strictEqual(out.capped, true);
    assert.strictEqual(out.found.weights, 50);
    assert.strictEqual(out.weights[out.weights.length - 1].weight, 199);
    assert.strictEqual(out.weights[0].weight, 190);
  });
});

describe('recipe card nutrition line', () => {
  test('does not print zeros for carbs/fat that were never entered', () => {
    const plan = { days: [{ dayIndex: 0, meals: [{ title: 'Bowl', calories: 560, protein: 48, carbs: 0, fat: 0 }] }] };
    const buf = PDF.buildRecipeCardsPdf(plan).toString('latin1');
    assert.ok(buf.includes('560 kcal'));
    assert.ok(!buf.includes('Carbs 0g'));
    assert.ok(!buf.includes('Fat 0g'));
    const plan2 = { days: [{ dayIndex: 0, meals: [{ title: 'Bowl', calories: 560, protein: 48, carbs: null, fat: null }] }] };
    const buf2 = PDF.buildRecipeCardsPdf(plan2).toString('latin1');
    assert.ok(!buf2.includes('Carbs') && !buf2.includes('Fat'));
  });
  test('prints entered carbs and fat, including a real zero next to a non-zero value', () => {
    const plan = { days: [{ dayIndex: 0, meals: [{ title: 'Bowl', calories: 560, protein: 48, carbs: 62, fat: 0 }] }] };
    const buf = PDF.buildRecipeCardsPdf(plan).toString('latin1');
    assert.ok(buf.includes('Carbs 62g'));
    assert.ok(buf.includes('Fat 0g'));
  });
  test('teen-safe recipe cards omit calorie and macro numbers', () => {
    const plan = { days: [{ dayIndex: 0, meals: [{ title: 'Bowl', calories: 560, protein: 48, carbs: 62, fat: 14 }] }] };
    const buf = PDF.buildRecipeCardsPdf(plan, { teenSafe: true }).toString('latin1');
    assert.ok(!/kcal|Protein|Carbs|Fat \d/.test(buf));
    assert.ok(buf.includes('Bowl'));
  });
});

describe('analytics complementary suppression', () => {
  test('with total 4, male 3 and female 1, male is also hidden', () => {
    const out = AN.suppressBuckets({ male: 3, female: 1 });
    assert.ok(out.every((b) => b.suppressed && b.count === null));
    assert.strictEqual(out.find((b) => b.label === 'male').complementary, true);
  });
  test('two small buckets do not need a complement', () => {
    const out = AN.suppressBuckets({ a: 10, b: 2, c: 1 });
    assert.strictEqual(out.find((b) => b.label === 'a').suppressed, false);
  });
  test('a single small bucket holding everyone is flagged', () => {
    const out = AN.suppressBuckets({ male: 2 });
    assert.strictEqual(out[0].soleBucket, true);
  });
});

// ---- Route-level checks against an in-memory database ----
let mongod, srv, mongoose, base;
const PORT = 3297;

async function api(pathname, { method = 'GET', body, cookie } = {}) {
  const r = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('pdf') ? Buffer.from(await r.arrayBuffer()) : await r.json().catch(() => null);
  return { status: r.status, data, setCookie: r.headers.get('set-cookie') };
}

async function login(username) {
  const r = await api('/api/auth/login', { method: 'POST', body: { username, password: 'TestPass123!' } });
  assert.strictEqual(r.status, 200, 'login ' + username);
  return r.setCookie.split(';')[0];
}

describe('coach tools routes (in-memory DB)', () => {
  const ids = {};
  let coachCk, adultCk, teenCk;
  before(async () => {
    let MMS;
    try { MMS = require('mongodb-memory-server'); } catch { MMS = require('/workspace/pw/node_modules/mongodb-memory-server'); }
    mongod = await MMS.MongoMemoryServer.create();
    const uri = mongod.getUri();
    base = 'http://127.0.0.1:' + PORT;
    srv = spawn('node', ['server/index.js'], {
      cwd: path.join(__dirname, '..', '..'),
      env: { ...process.env, PORT: String(PORT), MONGODB_URI: uri, SESSION_SECRET: 'test-only-secret-for-review-fixes', COACH_TIER_USERNAMES: 'coachrev', NODE_ENV: 'development' },
      stdio: 'ignore'
    });
    for (let i = 0; i < 80; i++) {
      try { const r = await fetch(base + '/api/ping'); if ((await r.json()).ready) break; } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    mongoose = require('mongoose');
    await mongoose.connect(uri);
    const User = require('../models/User');
    const Share = require('../models/Share');
    const ParentLink = require('../models/ParentLink');
    const hash = await User.hashPassword('TestPass123!');
    const mk = async (username, dob) => (await User.create({ username, email: username + '@example.test', dob, passwordHash: hash }))._id;
    ids.coach = await mk('coachrev', '1985-01-01');
    ids.adult = await mk('adultrev', '1990-01-01');
    ids.teen = await mk('teenrev', '2011-01-01');
    ids.other = await mk('otherrev', '1980-01-01');
    await Share.create({ owner: ids.adult, viewer: ids.coach });
    await Share.create({ owner: ids.teen, viewer: ids.coach });
    await ParentLink.create({ parent: ids.coach, teen: ids.teen, requestedBy: ids.coach, status: 'active', valid: true });
    coachCk = await login('coachrev');
    adultCk = await login('adultrev');
    teenCk = await login('teenrev');
  });
  after(async () => {
    if (srv) srv.kill('SIGTERM');
    if (mongoose) await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  test('training plan: empty days are saved as rest days', async () => {
    const r = await api('/api/coach-tools/training-plans', { method: 'POST', cookie: coachCk, body: {
      title: 'Two day', client: String(ids.adult),
      schedule: [
        { dayOfWeek: 0, label: 'Mon', restDay: false, workoutTitle: 'Upper', exercises: [{ name: 'Bench', sets: 4, reps: '6-8' }] },
        { dayOfWeek: 1, label: 'Tue', restDay: false, workoutTitle: 'Lower', exercises: [] },
        { dayOfWeek: 2, label: 'Wed', restDay: false, workoutTitle: '', exercises: [] },
        { dayOfWeek: 3, label: 'Thu', restDay: false }
      ]
    } });
    assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    const sched = r.data.plan.schedule;
    assert.strictEqual(sched.length, 7);
    assert.deepStrictEqual(sched.map((d) => d.restDay), [false, false, true, true, true, true, true]);
  });

  test('meal plan keeps blank macros as null and PDFs open for the assigned client', async () => {
    const r = await api('/api/coach-tools/meal-plans', { method: 'POST', cookie: coachCk, body: {
      title: 'Week', client: String(ids.adult),
      days: [{ dayIndex: 0, meals: [{ title: 'Chicken bowl', calories: 560, protein: 48, carbs: '', fat: null, ingredients: [{ name: 'Rice', amount: 150, unit: 'g' }] }] }]
    } });
    assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    assert.strictEqual(r.data.plan.days[0].meals[0].carbs, null);
    assert.strictEqual(r.data.plan.days[0].meals[0].fat, null);
    ids.adultPlan = r.data.plan._id;
    const pdf = await api('/api/coach-tools/meal-plans/' + ids.adultPlan + '/recipe-cards.pdf', { cookie: adultCk });
    assert.strictEqual(pdf.status, 200);
    assert.ok(!pdf.data.toString('latin1').includes('Carbs 0g'));
    const stranger = await login('otherrev');
    const denied = await api('/api/coach-tools/meal-plans/' + ids.adultPlan + '/recipe-cards.pdf', { cookie: stranger });
    assert.strictEqual(denied.status, 403);
  });

  test('teen client: assigned meal plan and PDFs hide calories, macros and cutting notes', async () => {
    const r = await api('/api/coach-tools/meal-plans', { method: 'POST', cookie: coachCk, body: {
      title: 'Teen week', notes: 'Aim for a 500 calorie deficit', client: String(ids.teen),
      days: [{ dayIndex: 0, meals: [{ title: 'Oats', calories: 400, protein: 20, carbs: 60, fat: 8, instructions: 'Keep it under 1500 kcal' }] }]
    } });
    assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    ids.teenPlan = r.data.plan._id;
    const a = await api('/api/coach-tools/assigned', { cookie: teenCk });
    assert.strictEqual(a.status, 200);
    assert.strictEqual(a.data.teenSafe, true);
    const mp = a.data.mealPlans.find((p) => p._id === ids.teenPlan);
    assert.ok(mp);
    assert.strictEqual(mp.notes, '');
    const meal = mp.days[0].meals[0];
    assert.deepStrictEqual([meal.calories, meal.protein, meal.carbs, meal.fat], [null, null, null, null]);
    assert.strictEqual(meal.instructions, '');
    const pdf = await api('/api/coach-tools/meal-plans/' + ids.teenPlan + '/recipe-cards.pdf', { cookie: teenCk });
    assert.strictEqual(pdf.status, 200);
    const txt = pdf.data.toString('latin1');
    assert.ok(txt.includes('Oats'));
    assert.ok(!/kcal|Protein \d|Carbs \d|Fat \d/.test(txt), txt);
    const coachPdf = await api('/api/coach-tools/meal-plans/' + ids.teenPlan + '/recipe-cards.pdf', { cookie: coachCk });
    assert.ok(!/kcal/.test(coachPdf.data.toString('latin1')));
    // Adult client still sees numbers
    const adultAssigned = await api('/api/coach-tools/assigned', { cookie: adultCk });
    const ap = adultAssigned.data.mealPlans.find((p) => p._id === ids.adultPlan);
    assert.strictEqual(ap.days[0].meals[0].calories, 560);
  });

  test('client loses assigned plans and PDF access when the share is revoked', async () => {
    const Share = require('../models/Share');
    await Share.deleteOne({ owner: ids.adult, viewer: ids.coach });
    const a = await api('/api/coach-tools/assigned', { cookie: adultCk });
    assert.strictEqual(a.data.mealPlans.length, 0);
    assert.strictEqual(a.data.trainingPlans.length, 0);
    const pdf = await api('/api/coach-tools/meal-plans/' + ids.adultPlan + '/shopping-list.pdf', { cookie: adultCk });
    assert.strictEqual(pdf.status, 403);
    const reassign = await api('/api/coach-tools/meal-plans/' + ids.adultPlan, { method: 'PUT', cookie: coachCk, body: { title: 'Week', client: String(ids.adult), days: [] } });
    assert.strictEqual(reassign.status, 403);
  });

  test('teen loses access when the parent link ends, even if a share row remains', async () => {
    const ParentLink = require('../models/ParentLink');
    await ParentLink.deleteMany({ parent: ids.coach, teen: ids.teen });
    const a = await api('/api/coach-tools/assigned', { cookie: teenCk });
    assert.strictEqual(a.data.mealPlans.length, 0);
    const pdf = await api('/api/coach-tools/meal-plans/' + ids.teenPlan + '/recipe-cards.pdf', { cookie: teenCk });
    assert.strictEqual(pdf.status, 403);
  });
});
