// Weekly progress report ("This week"): PRs, volume by muscle group, workouts done vs planned,
// streak trend, bodyweight change and nutrition adherence for one local calendar week.
//
// Weeks start on Settings.weekStartsOn (0 = Sun … 6 = Sat; default 1 = Monday) and use the
// user's local calendar day (date keys from services/dates), like the streak.
//
// buildReport() is pure (easy to test). weeklyReport() loads only the sections it is asked
// for, so the coach view can pass just the sections a share allows and nothing else is read.
const P = require('../../client/lib/progression');
const { shiftKey } = require('./dates');

const SECTIONS = ['prs', 'volume', 'workouts', 'streak', 'bodyweight', 'nutrition'];
const TREND_WEEKS = 6;
const DEFAULT_WEEK_START = 1;

const weekday = (key) => new Date(key + 'T00:00:00Z').getUTCDay();
const round = (n, d = 0) => { const f = 10 ** d; return Math.round(n * f) / f; };

function normalizeWeekStart(v) {
  if (v == null || v === '') return DEFAULT_WEEK_START;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : DEFAULT_WEEK_START;
}

/** Week containing `today` shifted by `offset` weeks (0 = this week, -1 = last week). */
function weekRange(today, weekStartsOn = DEFAULT_WEEK_START, offset = 0) {
  const ws = normalizeWeekStart(weekStartsOn);
  const back = (weekday(today) - ws + 7) % 7;
  const start = shiftKey(shiftKey(today, -back), 7 * (Number(offset) || 0));
  const end = shiftKey(start, 6);
  return { start, end, prevStart: shiftKey(start, -7), prevEnd: shiftKey(start, -1), weekStartsOn: ws, current: start <= today && today <= end };
}

// Broad muscle groups for the volume chart. Each exercise's volume goes to the group of its
// FIRST primary muscle so nothing is counted twice.
const MUSCLE_GROUP = {
  chest: 'Chest',
  back: 'Back', lats: 'Back', 'upper back': 'Back', traps: 'Back', 'rear delts': 'Shoulders',
  shoulders: 'Shoulders',
  biceps: 'Arms', triceps: 'Arms', arms: 'Arms', grip: 'Arms',
  quads: 'Legs', hamstrings: 'Legs', glutes: 'Legs', legs: 'Legs', calves: 'Legs', adductors: 'Legs', abductors: 'Legs',
  core: 'Core', abs: 'Core',
  'full body': 'Full body', conditioning: 'Full body'
};
const GROUP_ORDER = ['Legs', 'Back', 'Chest', 'Shoulders', 'Arms', 'Core', 'Full body', 'Other'];
function muscleGroupOf(info, name) {
  const m = info && (info.primaryMuscles || [])[0];
  if (m && MUSCLE_GROUP[String(m).toLowerCase()]) return MUSCLE_GROUP[String(m).toLowerCase()];
  if (/squat|deadlift|lunge|leg|calf|hip thrust|rdl|glute/i.test(name || '')) return 'Legs';
  if (/bench|chest|fly|push-up|dip/i.test(name || '')) return 'Chest';
  if (/row|pull|\blats?\b|chin/i.test(name || '')) return 'Back';
  if (/press|raise|delt/i.test(name || '')) return 'Shoulders';
  if (/curl|tricep|extension/i.test(name || '')) return 'Arms';
  if (/plank|crunch|core|ab /i.test(name || '')) return 'Core';
  return 'Other';
}

const exKey = (e) => String(e.exerciseName || '').trim().toLowerCase();

/** Volume (working sets: weight × reps, lbs) per muscle group for a list of workout logs. */
function volumeOf(logs, infoFor) {
  const groups = {};
  let total = 0;
  let sets = 0;
  (logs || []).forEach((log) => (log.exercises || []).forEach((e) => {
    const v = P.volume(e.sets);
    sets += P.workingSets(e.sets).length;
    if (!(v > 0)) return;
    const g = muscleGroupOf(infoFor(e), e.exerciseName);
    groups[g] = (groups[g] || 0) + v;
    total += v;
  }));
  return { total: round(total), sets, groups };
}

/**
 * Personal records set this week. Compares the week's best working set per exercise with
 * everything logged before the week started. An exercise logged for the first time is not a PR.
 *  - weight: heaviest working set
 *  - e1rm:   estimated 1RM (Epley, client/lib/progression.js), only from sets of 1–10 reps
 */
function findPRs(weekLogs, priorLogs) {
  const best = (logs) => {
    const out = new Map();
    (logs || []).forEach((log) => (log.exercises || []).forEach((e) => {
      const k = exKey(e);
      if (!k) return;
      const cur = out.get(k) || { name: e.exerciseName, weight: 0, e1rm: 0, set: null, date: null };
      P.workingSets(e.sets).forEach((s) => {
        const w = Number(s.weight) || 0;
        const r = Number(s.reps) || 0;
        if (!(w > 0 && r > 0)) return;
        if (w > cur.weight) cur.weight = w;
        if (r <= 10) {
          const est = P.e1rm(w, r);
          if (est > cur.e1rm) { cur.e1rm = est; cur.set = { weight: w, reps: r }; cur.date = log.date; }
        }
      });
      out.set(k, cur);
    }));
    return out;
  };
  const now = best(weekLogs);
  const before = best(priorLogs);
  const prs = [];
  now.forEach((cur, k) => {
    const prev = before.get(k);
    if (!prev || !(prev.weight > 0 || prev.e1rm > 0)) return;
    const kinds = [];
    if (cur.weight > prev.weight) kinds.push({ kind: 'weight', value: round(cur.weight, 1), previous: round(prev.weight, 1) });
    if (cur.e1rm > prev.e1rm + 0.5 && prev.e1rm > 0) kinds.push({ kind: 'e1rm', value: round(cur.e1rm), previous: round(prev.e1rm), set: cur.set });
    if (kinds.length) prs.push({ exercise: cur.name, date: cur.date, records: kinds });
  });
  prs.sort((a, b) => (a.exercise < b.exercise ? -1 : 1));
  return prs;
}

/** Planned training days per week from the streak schedule. */
function plannedPerWeek(schedule, practiceDays) {
  if (!schedule) return null;
  if (schedule.mode === 'weekdays') return new Set([...(schedule.days || []), ...(practiceDays || [])]).size;
  return Math.max(0, 7 - (Number(schedule.rest) || 0));
}

/** Pure: build the report from loaded data. Sections not passed in are left out. */
function buildReport(input) {
  const { range, today, sections = SECTIONS, teen = false } = input;
  const want = new Set(sections);
  const out = { range: { ...range, today }, sections: SECTIONS.filter((s) => want.has(s)), empty: true };
  const infoFor = input.infoFor || (() => null);

  if (want.has('prs')) {
    out.prs = findPRs(input.weekLogs, input.priorLogs);
    if (out.prs.length) out.empty = false;
  }
  if (want.has('volume')) {
    const cur = volumeOf(input.weekLogs, infoFor);
    const prev = volumeOf(input.prevLogs, infoFor);
    const names = GROUP_ORDER.filter((g) => cur.groups[g] || prev.groups[g]);
    out.volume = {
      total: cur.total, previous: prev.total, sets: cur.sets,
      changePct: prev.total > 0 ? round(((cur.total - prev.total) / prev.total) * 100) : null,
      byGroup: names.map((g) => ({ group: g, volume: round(cur.groups[g] || 0), previous: round(prev.groups[g] || 0) })),
      unit: 'lbs'
    };
    if (cur.total > 0 || cur.sets > 0) out.empty = false;
  }
  if (want.has('workouts')) {
    const days = [...new Set((input.trainingDates || []).filter((d) => d >= range.start && d <= range.end))].sort();
    const planned = plannedPerWeek(input.schedule, input.practiceDays);
    const sessions = (input.weekLogs || []).length + (input.sportCount || 0);
    out.workouts = {
      sessions, liftingSessions: (input.weekLogs || []).length, trainingDays: days.length, dates: days,
      planned,
      // Days still to come this week, so "3 of 4" mid-week isn't shown as a miss.
      daysLeft: range.current ? Math.max(0, Math.round((Date.parse(range.end) - Date.parse(today)) / 86400000)) : 0
    };
    if (days.length) out.empty = false;
  }
  if (want.has('streak')) {
    const all = new Set(input.trainingDates || []);
    const trend = [];
    for (let i = TREND_WEEKS - 1; i >= 0; i--) {
      const s = shiftKey(range.start, -7 * i);
      let n = 0;
      for (let d = 0; d < 7; d++) if (all.has(shiftKey(s, d))) n++;
      trend.push({ weekStart: s, trainingDays: n });
    }
    const last = trend[trend.length - 1].trainingDays;
    const prevAvg = trend.length > 1 ? trend.slice(0, -1).reduce((a, b) => a + b.trainingDays, 0) / (trend.length - 1) : 0;
    out.streak = {
      current: input.streak ? input.streak.streak || 0 : null,
      trend,
      direction: last > prevAvg + 0.5 ? 'up' : last < prevAvg - 0.5 ? 'down' : 'steady'
    };
  }
  if (want.has('bodyweight')) {
    const w = (input.weights || []).filter((r) => Number(r.weight) > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
    const inWeek = w.filter((r) => r.date >= range.start && r.date <= range.end);
    const inPrev = w.filter((r) => r.date >= range.prevStart && r.date <= range.prevEnd);
    const avg = (rows) => (rows.length ? rows.reduce((a, b) => a + b.weight, 0) / rows.length : null);
    const a = avg(inWeek);
    const b = avg(inPrev);
    out.bodyweight = inWeek.length ? {
      weighIns: inWeek.length,
      first: round(inWeek[0].weight, 1), last: round(inWeek[inWeek.length - 1].weight, 1),
      average: round(a, 1),
      previousAverage: b != null ? round(b, 1) : null,
      change: b != null ? round(a - b, 1) : (inWeek.length >= 2 ? round(inWeek[inWeek.length - 1].weight - inWeek[0].weight, 1) : null),
      changeBasis: b != null ? 'average vs last week' : 'first to last weigh-in this week',
      points: inWeek.map((r) => ({ date: r.date, weight: round(r.weight, 1) })),
      factsOnly: teen
    } : null;
    if (inWeek.length) out.empty = false;
  }
  if (want.has('nutrition')) {
    const byDay = new Map();
    (input.foodLogs || []).forEach((f) => {
      if (!(f.date >= range.start && f.date <= range.end)) return;
      const d = byDay.get(f.date) || { calories: 0, protein: 0 };
      d.calories += Number(f.calories) || 0;
      d.protein += Number(f.protein) || 0;
      byDay.set(f.date, d);
    });
    const days = [...byDay.entries()].sort().map(([date, v]) => ({ date, calories: round(v.calories), protein: round(v.protein) }));
    const target = !teen && input.targets && input.targets.calories > 0 ? input.targets : null;
    const within = target ? days.filter((d) => Math.abs(d.calories - target.calories) <= target.calories * 0.1).length : null;
    const proteinOk = target && target.protein > 0 ? days.filter((d) => d.protein >= target.protein * 0.9).length : null;
    out.nutrition = days.length ? {
      daysLogged: days.length,
      days,
      avgCalories: round(days.reduce((a, b) => a + b.calories, 0) / days.length),
      avgProtein: round(days.reduce((a, b) => a + b.protein, 0) / days.length),
      target: target ? { calories: round(target.calories), protein: target.protein ? round(target.protein) : null } : null,
      daysOnTarget: within,
      daysProteinMet: proteinOk,
      // Members under 18 never get calorie-target adherence (same rule as the rest of the app).
      factsOnly: teen
    } : null;
    if (days.length) out.empty = false;
  }
  return out;
}

// ---------- loading (read-only) ----------
async function weeklyReport(userId, today, opts = {}) {
  const WorkoutLog = require('../models/WorkoutLog');
  const SportSession = require('../models/SportSession');
  const HealthWorkout = require('../models/HealthWorkout');
  const Event = require('../models/Event');
  const Weight = require('../models/Weight');
  const FoodLog = require('../models/FoodLog');
  const Exercise = require('../models/Exercise');
  const Settings = require('../models/Settings');
  const { streakFor } = require('./streak');

  const sections = (opts.sections || SECTIONS).filter((s) => SECTIONS.includes(s));
  const want = new Set(sections);
  const settings = opts.settings || await Settings.findOne({ user: userId }).select('weekStartsOn trainingDays restDaysPerWeek restSkipsPerWeek practiceDays').lean();
  const range = weekRange(today, opts.weekStartsOn != null ? opts.weekStartsOn : settings && settings.weekStartsOn, opts.offset || 0);
  const end = range.end < today ? range.end : today; // never read the future
  const needLogs = want.has('prs') || want.has('volume') || want.has('workouts');
  const needDates = want.has('workouts') || want.has('streak');
  const trendFrom = shiftKey(range.start, -7 * (TREND_WEEKS - 1));

  const [weekLogs, prevLogs, priorLogs, dateRows, streak, weights, foodLogs, targets] = await Promise.all([
    needLogs ? WorkoutLog.find({ user: userId, date: { $gte: range.start, $lte: end } }).select('date exercises name').lean() : [],
    want.has('volume') ? WorkoutLog.find({ user: userId, date: { $gte: range.prevStart, $lte: range.prevEnd } }).select('date exercises').lean() : [],
    want.has('prs') ? WorkoutLog.find({ user: userId, date: { $lt: range.start, $gte: shiftKey(range.start, -730) } }).select('date exercises.exerciseName exercises.sets').lean() : [],
    needDates ? Promise.all([
      WorkoutLog.find({ user: userId, date: { $gte: trendFrom, $lte: end } }).select('date -_id').lean(),
      SportSession.find({ user: userId, date: { $gte: trendFrom, $lte: end } }).select('date -_id').lean(),
      HealthWorkout.find({ user: userId, date: { $gte: trendFrom, $lte: end } }).select('date -_id').lean(),
      Event.find({ user: userId, date: { $gte: trendFrom, $lte: end } }).select('date -_id').lean()
    ]) : null,
    want.has('streak') || want.has('workouts') ? (opts.streak !== undefined ? opts.streak : streakFor(userId, today).catch(() => null)) : null,
    want.has('bodyweight') ? Weight.find({ user: userId, date: { $gte: range.prevStart, $lte: end } }).select('date weight -_id').lean() : [],
    want.has('nutrition') ? FoodLog.find({ user: userId, date: { $gte: range.start, $lte: end } }).select('date calories protein -_id').lean() : [],
    want.has('nutrition') && !opts.teen ? (async () => {
      try {
        const { computeCalorieRecommendation } = require('./recommendations');
        const rec = await computeCalorieRecommendation(userId, today);
        return rec && rec.ready ? { calories: rec.targetDaily, protein: rec.macros && rec.macros.proteinG } : null;
      } catch (_) { return null; }
    })() : null
  ]);

  // Muscle info for volume, by exercise name (built-in and the user's own exercises).
  let infoFor = () => null;
  if (want.has('volume')) {
    const names = [...new Set([...weekLogs, ...prevLogs].flatMap((l) => (l.exercises || []).map((e) => e.exerciseName)).filter(Boolean))];
    const docs = names.length ? await Exercise.find({ name: { $in: names }, $or: [{ isSystem: true }, { user: userId }] }).collation({ locale: 'en', strength: 2 }).select('name primaryMuscles -_id').lean() : [];
    const map = new Map(docs.map((d) => [d.name.toLowerCase(), d]));
    infoFor = (e) => map.get(exKey(e)) || null;
  }
  const [wDates, sDates, hDates, eDates] = dateRows || [[], [], [], []];
  const trainingDates = [...wDates, ...sDates, ...hDates, ...eDates].map((r) => r.date);
  const sportCount = (sDates || []).filter((r) => r.date >= range.start && r.date <= end).length;

  return buildReport({
    range, today, sections, teen: !!opts.teen, infoFor,
    weekLogs, prevLogs, priorLogs, trainingDates, sportCount,
    schedule: streak && streak.schedule, practiceDays: settings && settings.practiceDays,
    streak, weights, foodLogs, targets
  });
}

module.exports = { SECTIONS, TREND_WEEKS, DEFAULT_WEEK_START, normalizeWeekStart, weekRange, muscleGroupOf, volumeOf, findPRs, plannedPerWeek, buildReport, weeklyReport };
