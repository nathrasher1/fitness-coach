// Coach view: one read-only summary card per person who shares with the caller.
//
// It only reuses Share Access. Nothing new is exposed:
//   * The same filter as GET /api/shared: a Share row with at least one permission,
//     not blocked either way, and the age rules allow the pair (F.canConnect).
//   * Each stat needs the share permission that already exposes that data, and a
//     loader is never called for data the permission does not cover:
//       weight    -> latest weigh-in and change over 14 days       (permission: weight)
//       workouts  -> sessions in the last 14 days, last session    (permission: workouts)
//       streak    -> only when the person also shows their streak
//                    on their profile (privacy toggle "streak")     (permission: workouts)
//       next event-> name, sport, type, date (no weight class)     (permission: goals)
//       readiness -> latest 1–5 check-in in the last 3 days        (permission: body)
//   * Under 18: weight and readiness also need the teen's own "share my weight and
//     measurements with my parent" switch. Cards for teens are facts only: no goals,
//     no deficit wording, no good/bad colouring of weight changes.
//   * Never returned: email, date of birth, age, food, notes, goal amounts, weight class.
const { shiftKey } = require('./dates');

const WINDOW_DAYS = 14;
const READINESS_DAYS = 3;
const MAX_CLIENTS = 50;
const PERM_KEYS = ['weight', 'food', 'workouts', 'body', 'goals'];

const same = (a, b) => String(a) === String(b);
const permsOf = (p) => PERM_KEYS.filter((k) => p && p[k] === true);
const round1 = (n) => Math.round(n * 10) / 10;

// Which stats a share may show. Pure, so the rules are easy to test.
function allowedStats({ permissions, group, profileVisibility, teenSharesBody }) {
  const p = permissions || {};
  const teen = group === 'teen';
  const bodyOk = !teen || teenSharesBody === true;
  return {
    weight: p.weight === true && bodyOk,
    workouts: p.workouts === true,
    streak: p.workouts === true && !!(profileVisibility && profileVisibility.streak),
    nextEvent: p.goals === true,
    readiness: p.body === true && bodyOk
  };
}

function readinessScore(r) {
  if (!r) return null;
  const parts = [];
  if (r.sleep != null) parts.push(r.sleep);
  if (r.mood != null) parts.push(r.mood);
  if (r.energy != null) parts.push(r.energy);
  if (r.soreness != null) parts.push(6 - r.soreness); // 5 = very sore -> 1
  if (!parts.length) return null;
  return round1(parts.reduce((a, b) => a + b, 0) / parts.length);
}

function weightSummary(rows, today) {
  const list = (rows || []).filter((r) => r && r.date && r.date <= today && Number(r.weight) > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!list.length) return { latest: null, date: null, change: null, weighIns: 0, windowDays: WINDOW_DAYS };
  const from = shiftKey(today, -WINDOW_DAYS);
  const inWin = list.filter((r) => r.date >= from);
  const last = list[list.length - 1];
  const change = inWin.length >= 2 ? round1(inWin[inWin.length - 1].weight - inWin[0].weight) : null;
  return { latest: round1(last.weight), date: last.date, change, weighIns: inWin.length, windowDays: WINDOW_DAYS };
}

// Build one card from already-loaded data. Only fields allowed by `allowed` are copied.
function summarizeClient({ person, permissions, group, allowed, weights, sessions, lastSessionDate, streak, nextEvent, readiness, today }) {
  const out = {
    ...person,
    permissions: permsOf(permissions),
    factsOnly: group === 'teen',
    notShared: []
  };
  if (allowed.weight) out.weight = weightSummary(weights, today); else out.notShared.push('weight');
  if (allowed.workouts) {
    const from = shiftKey(today, -(WINDOW_DAYS - 1));
    const dates = (sessions || []).map((s) => s.date).filter((d) => d && d >= from && d <= today).sort();
    const last = [dates[dates.length - 1], lastSessionDate].filter((d) => d && d <= today).sort().pop() || null;
    out.training = { sessions: dates.length, windowDays: WINDOW_DAYS, lastDate: last };
  } else out.notShared.push('training');
  if (allowed.streak && streak) out.streak = { days: streak.streak || 0, todayDone: !!streak.todayDone };
  else if (!allowed.streak) out.notShared.push('streak');
  if (allowed.nextEvent) {
    out.nextEvent = nextEvent ? { name: nextEvent.name, sport: nextEvent.sport, type: nextEvent.type, date: nextEvent.date, daysAway: daysBetween(today, nextEvent.date) } : null;
  } else out.notShared.push('nextEvent');
  if (allowed.readiness) {
    out.readiness = readiness ? { date: readiness.date, score: readinessScore(readiness), sleep: readiness.sleep ?? null, soreness: readiness.soreness ?? null, mood: readiness.mood ?? null, energy: readiness.energy ?? null } : null;
  } else out.notShared.push('readiness');
  return out;
}

function daysBetween(a, b) {
  const t = (k) => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b))) return null;
  return Math.round((t(b) - t(a)) / 86400000);
}

// Default loaders (MongoDB, read-only queries). Tests pass fakes.
function defaultDeps() {
  const Share = require('../models/Share');
  const Weight = require('../models/Weight');
  const WorkoutLog = require('../models/WorkoutLog');
  const SportSession = require('../models/SportSession');
  const Event = require('../models/Event');
  const ReadinessLog = require('../models/ReadinessLog');
  const AboutYou = require('../models/AboutYou');
  const S = require('./social');
  const F = require('./family');
  return {
    receivedShares: (viewer) => Share.find({ viewer }).populate('owner', 'username displayName avatar').sort({ createdAt: -1 }).limit(200).lean(),
    blockedIds: (viewer) => S.blockedIds(viewer),
    canConnect: (a, b, today) => F.canConnect(a, b, today),
    groupOf: (id, today) => F.groupOf(id, today),
    profile: (id) => S.getProfile(id),
    teenSharesBody: async (id) => !!((await AboutYou.findOne({ user: id }).select('shareBodyWithParent').lean()) || {}).shareBodyWithParent,
    personCard: (user, prof) => S.personCard(user, prof),
    weights: (id, from, today) => Weight.find({ user: id, date: { $gte: from, $lte: today } }).sort({ date: 1 }).select('date weight -_id').lean(),
    latestWeight: (id, today) => Weight.findOne({ user: id, date: { $lte: today } }).sort({ date: -1 }).select('date weight -_id').lean(),
    sessions: async (id, from, today) => {
      const [w, s] = await Promise.all([
        WorkoutLog.find({ user: id, date: { $gte: from, $lte: today } }).select('date -_id').lean(),
        SportSession.find({ user: id, date: { $gte: from, $lte: today } }).select('date -_id').lean()
      ]);
      return [...w, ...s];
    },
    lastSession: async (id, today) => {
      const [w, s] = await Promise.all([
        WorkoutLog.findOne({ user: id, date: { $lte: today } }).sort({ date: -1 }).select('date -_id').lean(),
        SportSession.findOne({ user: id, date: { $lte: today } }).sort({ date: -1 }).select('date -_id').lean()
      ]);
      return [w, s].filter(Boolean);
    },
    streak: (id, today) => require('./streak').streakFor(id, today),
    nextEvent: (id, today) => Event.findOne({ user: id, date: { $gte: today } }).sort({ date: 1, time: 1 }).select('name sport type date -_id').lean(),
    readiness: (id, from, today) => ReadinessLog.findOne({ user: id, date: { $gte: from, $lte: today } }).sort({ date: -1 }).select('date sleep soreness mood energy -_id').lean()
  };
}

// All cards for `viewer`. Read-only: every loader only reads.
async function coachView(viewer, today, deps = defaultDeps()) {
  const [rows, blockedList] = await Promise.all([deps.receivedShares(viewer), deps.blockedIds(viewer)]);
  const blocked = new Set((blockedList || []).map(String));
  const candidates = (rows || []).filter((r) => r && r.owner && !same(r.owner._id, viewer) && !blocked.has(String(r.owner._id)) && permsOf(r.permissions).length);
  const out = [];
  for (const r of candidates.slice(0, MAX_CLIENTS)) {
    const id = r.owner._id;
    if (!(await deps.canConnect(viewer, id, today))) continue; // paused by the age rules: show nothing
    const [group, prof] = await Promise.all([deps.groupOf(id, today), deps.profile(id)]);
    const teen = group === 'teen';
    const p = r.permissions || {};
    const wantsBody = teen && (p.weight === true || p.body === true);
    const teenSharesBody = wantsBody ? await deps.teenSharesBody(id) : false;
    const allowed = allowedStats({ permissions: p, group, profileVisibility: prof && prof.visibility, teenSharesBody });
    const from = shiftKey(today, -WINDOW_DAYS);
    const [weightsWin, latest, sessionsWin, lastS, streak, nextEvent, readiness] = await Promise.all([
      allowed.weight ? deps.weights(id, from, today) : null,
      allowed.weight ? deps.latestWeight(id, today) : null,
      allowed.workouts ? deps.sessions(id, from, today) : null,
      allowed.workouts ? deps.lastSession(id, today) : null,
      allowed.streak ? deps.streak(id, today).catch(() => null) : null,
      allowed.nextEvent ? deps.nextEvent(id, today) : null,
      allowed.readiness ? deps.readiness(id, shiftKey(today, -(READINESS_DAYS - 1)), today) : null
    ]);
    const weights = [...(weightsWin || [])];
    if (latest && !weights.some((w) => w.date === latest.date)) weights.push(latest);
    const lastSessionDate = (lastS || []).map((x) => x && x.date).filter(Boolean).sort().pop() || null;
    out.push(summarizeClient({ person: deps.personCard(r.owner, prof), permissions: p, group, allowed, weights, sessions: sessionsWin || [], lastSessionDate, streak, nextEvent, readiness, today }));
  }
  return out;
}

// Weekly report sections a share allows (same permissions as the summary card):
//   prs, volume, workouts -> workouts; streak -> workouts + profile streak toggle;
//   bodyweight -> weight (teens: also their body-sharing switch); nutrition -> food.
function reportSections({ permissions, group, profileVisibility, teenSharesBody }) {
  const a = allowedStats({ permissions, group, profileVisibility, teenSharesBody });
  const p = permissions || {};
  const out = [];
  if (a.workouts) out.push('prs', 'volume', 'workouts');
  if (a.streak) out.push('streak');
  if (a.weight) out.push('bodyweight');
  if (p.food === true) out.push('nutrition');
  return out;
}

// One person's weekly report for the coach view. Read-only. Returns null when the viewer may
// not see this person at all (no share, blocked, paused by the age rules, or no permissions).
async function coachWeek(viewer, ownerId, today, { offset = 0 } = {}, deps = defaultDeps()) {
  if (!ownerId || same(ownerId, viewer)) return null;
  const [rows, blockedList] = await Promise.all([deps.receivedShares(viewer), deps.blockedIds(viewer)]);
  if ((blockedList || []).map(String).includes(String(ownerId))) return null;
  const r = (rows || []).find((x) => x && x.owner && same(x.owner._id, ownerId) && permsOf(x.permissions).length);
  if (!r) return null;
  if (!(await deps.canConnect(viewer, ownerId, today))) return null;
  const [group, prof] = await Promise.all([deps.groupOf(ownerId, today), deps.profile(ownerId)]);
  const p = r.permissions || {};
  const teen = group === 'teen';
  const teenSharesBody = teen && p.weight === true ? await deps.teenSharesBody(ownerId) : false;
  const sections = reportSections({ permissions: p, group, profileVisibility: prof && prof.visibility, teenSharesBody });
  if (!sections.length) return null;
  const report = await (deps.weeklyReport || require('./weeklyReport').weeklyReport)(ownerId, today, { sections, offset, teen });
  return { person: deps.personCard(r.owner, prof), factsOnly: teen, readOnly: true, report };
}

module.exports = { reportSections, coachWeek, allowedStats, summarizeClient, weightSummary, readinessScore, coachView, defaultDeps, WINDOW_DAYS, READINESS_DAYS, MAX_CLIENTS };
