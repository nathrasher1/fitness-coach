// Owner-only, privacy-respecting usage & goal analytics.
// Aggregates only, zero third-party trackers, small-group suppression (< MIN_COHORT_SIZE).
const User = require('../models/User');
const AboutYou = require('../models/AboutYou');
const Goal = require('../models/Goal');
const Weight = require('../models/Weight');
const WorkoutLog = require('../models/WorkoutLog');
const FoodLog = require('../models/FoodLog');
const UsageEvent = require('../models/UsageEvent');
const { shiftKey, localToday } = require('./dates');
const A = require('./age');

const MIN_COHORT_SIZE = 3;

// Map API path prefixes to clean human-readable feature keys.
const FEATURE_MAP = [
  ['/dashboard', 'dashboard'],
  ['/workouts', 'workouts'],
  ['/food-logs', 'food_logging'],
  ['/foods', 'food_search'],
  ['/recipes', 'recipes'],
  ['/weights', 'weight_tracking'],
  ['/body-metrics', 'body_metrics'],
  ['/goals', 'goals'],
  ['/reports', 'weekly_report'],
  ['/events', 'events'],
  ['/readiness', 'readiness'],
  ['/coach-tools', 'coach_tools'],
  ['/coach', 'coach_view'],
  ['/imports', 'data_import'],
  ['/health', 'health_sync'],
  ['/social', 'social'],
  ['/shares', 'sharing']
];

function classifyFeature(apiPath) {
  const p = String(apiPath || '');
  for (const [prefix, key] of FEATURE_MAP) {
    if (p === prefix || p.startsWith(prefix + '/')) return key;
  }
  return null;
}

// Express middleware: records daily per-user feature counts asynchronously (never blocks responses).
function trackUsageMiddleware(req, res, next) {
  const uid = req.session && req.session.userId;
  if (uid && req.path && !req.path.startsWith('/analytics') && !req.path.startsWith('/auth')) {
    const feature = classifyFeature(req.path);
    if (feature) {
      const day = localToday(req);
      UsageEvent.updateOne(
        { user: uid, feature, day },
        { $inc: { count: 1 }, $set: { updatedAt: new Date() } },
        { upsert: true }
      ).catch(() => {});
    }
  }
  next();
}

function ageBucket(user, today) {
  const age = A.ageOn(user && user.dob, today);
  if (age == null) {
    if (user && user.birthYear) {
      const approx = Number(today.slice(0, 4)) - user.birthYear;
      if (approx < 18) return '13-17 (teen)';
      if (approx < 30) return '18-29';
      if (approx < 45) return '30-44';
      return '45+';
    }
    return 'unspecified';
  }
  if (age < 18) return '13-17 (teen)';
  if (age < 30) return '18-29';
  if (age < 45) return '30-44';
  return '45+';
}

// Small-group suppression with complementary suppression.
// Every breakdown here partitions all users, and the overall total is shown, so when exactly one
// bucket is suppressed its count could be recovered as total - sum(other buckets). In that case the
// next-smallest visible bucket is suppressed too. If a single bucket holds everyone and is small,
// nothing else can be hidden, so the overall user total is suppressed instead (see buildOverview).
function suppressBuckets(countsMap, minSize = MIN_COHORT_SIZE) {
  const rows = Object.entries(countsMap)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => ({
      label,
      count,
      suppressed: count < minSize
    }));
  const small = rows.filter((r) => r.suppressed);
  if (small.length === 1) {
    const visible = rows.filter((r) => !r.suppressed).sort((a, b) => a.count - b.count);
    if (visible.length) {
      visible[0].suppressed = true;
      visible[0].complementary = true;
    } else {
      small[0].soleBucket = true;
    }
  }
  return rows.map((r) => (r.suppressed
    ? { label: r.label, count: null, suppressed: true, complementary: !!r.complementary, soleBucket: !!r.soleBucket, display: r.complementary ? 'Hidden to protect a small group' : `< ${minSize} (suppressed)` }
    : { label: r.label, count: r.count, suppressed: false, display: String(r.count) }));
}

async function buildOverview(today) {
  const d1 = today;
  const d7 = shiftKey(today, -6);
  const d30 = shiftKey(today, -29);
  const dt7 = new Date(Date.now() - 7 * 86400e3);
  const dt30 = new Date(Date.now() - 30 * 86400e3);

  const [users, abouts, goals, recentEvents, recentWorkouts, recentFood, latestWeights] = await Promise.all([
    User.find({ accountLocked: { $ne: 'under13' } }).select('_id sex birthYear dob createdAt coachingTier').lean(),
    AboutYou.find({}).select('user sex goal experience').lean(),
    Goal.find({}).select('user type startWeight amountLbs targetWeightLbs').lean(),
    UsageEvent.find({ day: { $gte: d30 } }).select('user feature day count').lean(),
    WorkoutLog.find({ date: { $gte: d30 } }).select('user date').lean(),
    FoodLog.find({ date: { $gte: d7 } }).select('user date').lean(),
    Weight.aggregate([
      { $sort: { date: -1 } },
      { $group: { _id: '$user', weight: { $first: '$weight' }, date: { $first: '$date' } } }
    ])
  ]);

  const aboutByUser = new Map(abouts.map((a) => [String(a.user), a]));
  const weightByUser = new Map(latestWeights.map((w) => [String(w._id), w]));

  const totalUsers = users.length;
  const new7d = users.filter((u) => u.createdAt && new Date(u.createdAt) >= dt7).length;
  const new30d = users.filter((u) => u.createdAt && new Date(u.createdAt) >= dt30).length;
  const coachingTierCount = users.filter((u) => u.coachingTier === true).length;

  // Active users from UsageEvent + fallback to WorkoutLog/FoodLog
  const dauSet = new Set(), wauSet = new Set(), mauSet = new Set();
  const featureStats = new Map(); // feature -> { events, users: Set }
  const userFeatures = new Map(); // userId -> Set(feature)

  for (const ev of recentEvents) {
    const uid = String(ev.user);
    mauSet.add(uid);
    if (ev.day >= d7) wauSet.add(uid);
    if (ev.day === d1) dauSet.add(uid);
    if (!featureStats.has(ev.feature)) featureStats.set(ev.feature, { feature: ev.feature, events: 0, users: new Set() });
    const fs = featureStats.get(ev.feature);
    fs.events += ev.count || 1;
    fs.users.add(uid);
    if (!userFeatures.has(uid)) userFeatures.set(uid, new Set());
    userFeatures.get(uid).add(ev.feature);
  }
  for (const w of recentWorkouts) {
    const uid = String(w.user);
    mauSet.add(uid);
    if (w.date >= d7) wauSet.add(uid);
    if (w.date === d1) dauSet.add(uid);
  }
  for (const f of recentFood) {
    const uid = String(f.user);
    mauSet.add(uid);
    wauSet.add(uid);
    if (f.date === d1) dauSet.add(uid);
  }

  // Demographics
  const ageCounts = {}, sexCounts = {}, goalCounts = {}, expCounts = {};
  const userAgeBucket = new Map();
  const userGoalBucket = new Map();
  let teenCount = 0;

  for (const u of users) {
    const uid = String(u._id);
    const ab = aboutByUser.get(uid);
    const abucket = ageBucket(u, today);
    if (abucket === '13-17 (teen)') teenCount++;
    ageCounts[abucket] = (ageCounts[abucket] || 0) + 1;
    userAgeBucket.set(uid, abucket);

    const rawSex = (ab && ab.sex) || u.sex || 'unspecified';
    const sexKey = ['male', 'female'].includes(rawSex) ? rawSex : 'other / unspecified';
    sexCounts[sexKey] = (sexCounts[sexKey] || 0) + 1;

    const gKey = (ab && ab.goal) ? ab.goal : 'unspecified';
    goalCounts[gKey] = (goalCounts[gKey] || 0) + 1;
    userGoalBucket.set(uid, gKey);

    const eKey = (ab && ab.experience) ? ab.experience : 'unspecified';
    expCounts[eKey] = (expCounts[eKey] || 0) + 1;
  }

  const demographics = {
    ageGroups: suppressBuckets(ageCounts),
    sex: suppressBuckets(sexCounts),
    primaryGoal: suppressBuckets(goalCounts),
    experience: suppressBuckets(expCounts)
  };
  const hideTotal = Object.values(demographics).some((rows) => rows.some((r) => r.soleBucket));

  const features = [...featureStats.values()]
    .map((f) => ({ feature: f.feature, events: f.events, uniqueUsers: f.users.size }))
    .sort((a, b) => b.events - a.events);

  // Top features by demographic cohort (only for cohorts with >= MIN_COHORT_SIZE users)
  function featuresByCohort(bucketMap, countsObj) {
    const out = [];
    for (const [cohort, size] of Object.entries(countsObj)) {
      if (size < MIN_COHORT_SIZE) continue;
      const fCounts = {};
      for (const [uid, b] of bucketMap.entries()) {
        if (b !== cohort) continue;
        const fset = userFeatures.get(uid);
        if (!fset) continue;
        for (const f of fset) fCounts[f] = (fCounts[f] || 0) + 1;
      }
      const top = Object.entries(fCounts)
        .filter(([, c]) => c >= MIN_COHORT_SIZE)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([feature, usersCount]) => ({ feature, users: usersCount }));
      out.push({ cohort, cohortSize: size, topFeatures: top });
    }
    return out.sort((a, b) => b.cohortSize - a.cohortSize);
  }

  // Goal progress & met rates (aggregate)
  let weightGoalsTotal = 0, weightGoalsMet = 0, weightGoalsOnTrack = 0;
  for (const g of goals) {
    const uid = String(g.user);
    if (userAgeBucket.get(uid) === '13-17 (teen)') continue; // teens never evaluated on weight loss targets
    const latest = weightByUser.get(uid);
    if (!latest || typeof latest.weight !== 'number') continue;
    let target = typeof g.targetWeightLbs === 'number' ? g.targetWeightLbs : null;
    if (target == null && typeof g.startWeight === 'number' && typeof g.amountLbs === 'number') {
      target = g.type === 'lose' ? g.startWeight - g.amountLbs : (g.type === 'gain' ? g.startWeight + g.amountLbs : g.startWeight);
    }
    if (target == null) continue;
    weightGoalsTotal++;
    const diff = latest.weight - target;
    if (g.type === 'lose') {
      if (latest.weight <= target + 1) weightGoalsMet++;
      else if (typeof g.startWeight === 'number' && latest.weight < g.startWeight) weightGoalsOnTrack++;
    } else if (g.type === 'gain') {
      if (latest.weight >= target - 1) weightGoalsMet++;
      else if (typeof g.startWeight === 'number' && latest.weight > g.startWeight) weightGoalsOnTrack++;
    } else {
      if (Math.abs(diff) <= 2) weightGoalsMet++;
      else if (Math.abs(diff) <= 5) weightGoalsOnTrack++;
    }
  }

  // Workout & nutrition consistency
  const workouts7ByUser = new Map();
  for (const w of recentWorkouts) {
    if (w.date >= d7) workouts7ByUser.set(String(w.user), (workouts7ByUser.get(String(w.user)) || 0) + 1);
  }
  const consistentLifters7d = [...workouts7ByUser.values()].filter((c) => c >= 2).length;

  const foodDays7ByUser = new Map();
  for (const f of recentFood) {
    const uid = String(f.user);
    if (!foodDays7ByUser.has(uid)) foodDays7ByUser.set(uid, new Set());
    foodDays7ByUser.get(uid).add(f.date);
  }
  const consistentFoodLoggers7d = [...foodDays7ByUser.values()].filter((s) => s.size >= 3).length;

  return {
    generatedAt: new Date().toISOString(),
    privacy: {
      aggregatesOnly: true,
      thirdPartyTrackers: false,
      minCohortSize: MIN_COHORT_SIZE,
      teenNote: 'Teen accounts (ages 13–17) are included only in aggregate counts (suppressed when fewer than 3), excluded from adult weight-goal rates, and never individually exposed.',
      trackingNote: 'Feature usage tracking begins when this update is deployed. Account totals, demographics, and workout/food/goal metrics reflect existing database records.'
    },
    users: {
      total: hideTotal ? null : totalUsers,
      totalSuppressed: hideTotal,
      new7d,
      new30d,
      dau: dauSet.size,
      wau: wauSet.size,
      mau: mauSet.size,
      coachingTierCount,
      teenCountSuppressed: teenCount > 0 && teenCount < MIN_COHORT_SIZE
    },
    features,
    demographics,
    featuresByAge: featuresByCohort(userAgeBucket, ageCounts),
    featuresByGoal: featuresByCohort(userGoalBucket, goalCounts),
    goals: {
      weightGoalsEvaluated: weightGoalsTotal,
      weightGoalsMet: weightGoalsTotal < MIN_COHORT_SIZE ? null : weightGoalsMet,
      weightGoalsOnTrack: weightGoalsTotal < MIN_COHORT_SIZE ? null : weightGoalsOnTrack,
      weightGoalsMetPct: weightGoalsTotal >= MIN_COHORT_SIZE ? Math.round((weightGoalsMet / weightGoalsTotal) * 100) : null,
      weightGoalsProgressPct: weightGoalsTotal >= MIN_COHORT_SIZE ? Math.round(((weightGoalsMet + weightGoalsOnTrack) / weightGoalsTotal) * 100) : null,
      suppressed: weightGoalsTotal > 0 && weightGoalsTotal < MIN_COHORT_SIZE,
      consistentWorkouts7d: consistentLifters7d,
      consistentFoodLoggers7d
    }
  };
}

module.exports = {
  MIN_COHORT_SIZE,
  classifyFeature,
  trackUsageMiddleware,
  suppressBuckets,
  buildOverview
};
