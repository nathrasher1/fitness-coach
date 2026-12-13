#!/usr/bin/env node
// Seeds a LOCAL test database with sample people for screenshots, the demo recording,
// and manual testing. Refuses to run against anything but a local MongoDB, so it can
// never write to production (MongoDB Atlas).
//
//   MONGODB_URI=mongodb://127.0.0.1:27017/fc-local DEMO_PASSWORD=... node scripts/seed-local-demo.js
//
// Accounts (all fake): demo (adult athlete, also a coach), sam + riley (adults who share
// with demo), jordan (teen linked to demo as parent), newbie (empty, for day-one setup).
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const URI = process.env.MONGODB_URI || '';
function isLocalUri(uri) {
  const s = String(uri || '');
  if (!/^mongodb:\/\//.test(s)) return false; // mongodb+srv:// is always a hosted cluster
  let host = '';
  try { host = new URL(s.replace(/^mongodb:/, 'http:')).hostname; } catch (_) { return false; }
  return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host);
}
function assertLocal(uri) {
  if (!isLocalUri(uri)) {
    console.error('Refusing to seed: MONGODB_URI must point to a local mongodb:// server (127.0.0.1 or localhost).');
    process.exit(2);
  }
}

const M = (n) => require(`../server/models/${n}`);
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = key(new Date());
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return key(d); };
const yearsAgo = (y, extraDays = 0) => { const d = new Date(); d.setFullYear(d.getFullYear() - y); d.setDate(d.getDate() - extraDays); return key(d); };
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

async function user(username, displayName, dob, extra = {}) {
  const pw = process.env.DEMO_PASSWORD || 'local-demo-only-123';
  return M('User').create({ username, displayName, dob, email: `${username}@example.test`, passwordHash: await bcrypt.hash(pw, 10), ...extra });
}

async function weights(u, start, perDay, days, noise = 0.6) {
  const rows = [];
  for (let i = days; i >= 0; i--) {
    if (i % 3 === 1 && i > 6) continue; // a few skipped mornings
    rows.push({ user: u._id, date: day(-i), weight: Math.round((start - perDay * (days - i) + (rnd() - 0.5) * noise) * 10) / 10 });
  }
  await M('Weight').insertMany(rows);
}

const MEALS = [
  ['breakfast', 'Greek yogurt with berries and granola', 380, 28, 48, 9],
  ['breakfast', 'Oatmeal with banana and peanut butter', 450, 15, 70, 14],
  ['lunch', 'Chicken rice bowl', 640, 48, 72, 16],
  ['lunch', 'Turkey sandwich and apple', 520, 34, 62, 13],
  ['dinner', 'Salmon, potatoes, and green beans', 620, 42, 55, 24],
  ['dinner', 'Lean beef tacos', 680, 45, 60, 26],
  ['snack', 'Protein shake', 160, 30, 4, 2],
  ['snack', 'Apple and string cheese', 180, 8, 22, 6]
];
async function food(u, days) {
  const rows = [];
  for (let i = days; i >= 0; i--) {
    const pick = i === 0 ? [0, 2, 6] : [i % 2 ? 0 : 1, i % 2 ? 2 : 3, i % 2 ? 4 : 5, 6 + (i % 2)];
    for (const p of pick) { const [meal, foodName, calories, protein, carbs, fat] = MEALS[p]; rows.push({ user: u._id, date: day(-i), meal, foodName, servings: 1, calories, protein, carbs, fat }); }
  }
  await M('FoodLog').insertMany(rows);
}

function lift(name, sets) { return { exerciseName: name, equipment: 'barbell', sets: sets.map(([reps, weight]) => ({ reps, weight, type: 'working' })) }; }
async function workouts(u, dates) {
  const plans = [
    ['Lower A', [lift('Back Squat', [[5, 225], [5, 225], [5, 225]]), lift('Romanian Deadlift', [[8, 185], [8, 185], [8, 185]])]],
    ['Upper A', [lift('Bench Press', [[5, 185], [5, 185], [5, 185]]), lift('Barbell Row', [[8, 155], [8, 155], [8, 155]])]],
    ['Lower B', [lift('Deadlift', [[3, 315], [3, 315], [3, 315]]), lift('Front Squat', [[6, 165], [6, 165]])]],
    ['Upper B', [lift('Overhead Press', [[5, 115], [5, 115], [5, 115]]), lift('Pull-Up', [[8, 0], [8, 0], [6, 0]])]]
  ];
  // Small steady progression (+5 lb per 4-session cycle) so the weekly report has PRs to show.
  const bump = (ex, n) => ex.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, weight: s.weight > 0 ? s.weight + 5 * n : s.weight })) }));
  const cycles = Math.ceil(dates.length / 4);
  await M('WorkoutLog').insertMany(dates.map((d, i) => ({ user: u._id, date: d, name: plans[i % 4][0], durationMin: 55 + (i % 3) * 5, exercises: bump(plans[i % 4][1], Math.floor(i / 4) - (cycles - 1)) })));
}

async function main() {
  assertLocal(URI);
  await mongoose.connect(URI);
  await mongoose.connection.db.dropDatabase();

  const demo = await user('demo', 'Alex (demo)', yearsAgo(29), { heightCm: 178 });
  const sam = await user('sam', 'Sam Rivera', yearsAgo(24), { avatar: '#4a7656' });
  const riley = await user('riley', 'Riley Chen', yearsAgo(33), { avatar: '#6b8aa3' });
  const jordan = await user('jordan', 'Jordan (teen)', yearsAgo(16, 40));
  await user('newbie', 'New member', yearsAgo(27));

  // Demo athlete: wrestler who lifts, cutting slowly toward a weight class.
  await weights(demo, 182.4, 0.12, 45);
  await food(demo, 10);
  const trainDays = []; for (let i = 27; i >= 0; i--) { const wd = new Date(); wd.setDate(wd.getDate() - i); if ([1, 2, 4, 5].includes(wd.getDay())) trainDays.push(day(-i)); }
  await workouts(demo, trainDays);
  const practice = []; for (let i = 27; i >= 1; i--) { const wd = new Date(); wd.setDate(wd.getDate() - i); if ([3, 6].includes(wd.getDay())) practice.push(day(-i)); }
  await M('SportSession').insertMany(practice.map((d, i) => ({ user: demo._id, date: d, sport: 'Wrestling', durationMin: 90, effort: 7 + (i % 2), activeKcal: 620 })));
  await M('Settings').create({ user: demo._id, unit: 'lbs', trainingDays: [1, 2, 4, 5], practiceDays: [3, 6], interests: ['Wrestling', 'Strength training'], onboarding: { daysPerWeek: 5, sport: 'Wrestling', completedAt: new Date() } });
  await M('Goal').create({ user: demo._id, type: 'lose', amountLbs: 6, weeks: 8, startWeight: 182.4, targetDate: day(40) });
  await M('AboutYou').create({ user: demo._id, goal: 'sport', sex: 'male', heightCm: 178, activity: 'some', experience: 'experienced', equipment: ['gym'], savedAt: new Date() });
  await M('Event').insertMany([
    { user: demo._id, name: 'Winter Open', sport: 'Wrestling', type: 'meet', date: day(9), time: '09:00', place: 'Central HS', resultKind: 'match', weightClassLbs: 176 },
    { user: demo._id, name: 'Club Duals', sport: 'Wrestling', type: 'match', date: day(-17), place: 'Riverside', resultKind: 'match', result: { kind: 'match', outcome: 'win', score: '7-3', method: 'decision' } }
  ]);
  await M('ReadinessLog').insertMany([0, -1, -2, -3, -4, -5, -6].map((n, i) => ({ user: demo._id, date: day(n), sleep: [4, 3, 4, 5, 3, 4, 4][i], soreness: [2, 3, 3, 2, 4, 2, 3][i], mood: [4, 4, 3, 4, 3, 4, 5][i], energy: [4, 3, 3, 5, 3, 4, 4][i] })));
  await M('Profile').create({ user: demo._id, discoverable: false, visibility: { streak: true } });

  // Sam: adult, shares weight, workouts, goals, body; shows streak on profile.
  await weights(sam, 151.2, -0.08, 30, 0.5);
  const samDays = []; for (let i = 13; i >= 0; i--) if (i % 2 === 0) samDays.push(day(-i));
  await workouts(sam, samDays);
  await M('Event').create({ user: sam._id, name: 'City Half Marathon', sport: 'Running', type: 'race', date: day(16), resultKind: 'race' });
  await M('ReadinessLog').create({ user: sam._id, date: day(-1), sleep: 4, soreness: 2, mood: 5, energy: 4 });
  await M('Profile').create({ user: sam._id, visibility: { streak: true, avatar: true } });
  await M('Share').create({ owner: sam._id, viewer: demo._id, permissions: { weight: true, workouts: true, goals: true, body: true, food: false } });

  // Riley: adult, shares weight only (no streak, events, readiness).
  await weights(riley, 204, 0.2, 20, 0.8);
  await workouts(riley, [day(-2), day(-5)]);
  await M('Event').create({ user: riley._id, name: 'Masters Meet', sport: 'Powerlifting', type: 'meet', date: day(20) });
  await M('Share').create({ owner: riley._id, viewer: demo._id, permissions: { weight: true, workouts: false, goals: false, body: false, food: false } });

  // Jordan: teen linked to demo as parent. Shares weight + workouts + goals, but has NOT turned on
  // "share my weight and measurements with my parent", so weight stays hidden in Coach view.
  await M('ParentLink').create({ parent: demo._id, teen: jordan._id, requestedBy: jordan._id, status: 'active', valid: true, respondedAt: new Date() });
  await weights(jordan, 141, -0.05, 14, 0.5);
  await workouts(jordan, [day(-1), day(-3), day(-4), day(-7)]);
  await M('SportSession').insertMany([day(0), day(-2), day(-5)].map((d) => ({ user: jordan._id, date: d, sport: 'Soccer', durationMin: 90, effort: 7 })));
  await M('Event').create({ user: jordan._id, name: 'Regional Cup', sport: 'Soccer', type: 'game', date: day(5) });
  await M('Profile').create({ user: jordan._id, visibility: {} });
  await M('AboutYou').create({ user: jordan._id, shareBodyWithParent: false });
  await M('Share').create({ owner: jordan._id, viewer: demo._id, permissions: { weight: true, workouts: true, goals: true, body: false, food: false } });

  console.log(`Seeded local demo data for ${TODAY}: demo, sam, riley, jordan (teen), newbie.`);
  await mongoose.disconnect();
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { isLocalUri };
