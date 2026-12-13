// Day-one setup: goal, training days per week, sport (optional), current weight
// (+ optional height for adults). Pure helpers; the route in routes/onboarding.js saves.
//
// Under-18 rules are the same as everywhere else (services/recommendations.targetPolicy):
// a "lose" goal becomes "maintain" for teens, and starter tips for teens are facts only,
// with no calorie target and no deficit wording.
const AY = require('../../client/lib/aboutYou');
const { targetPolicy } = require('./recommendations');
const P = require('../../client/lib/progression');

const GOAL_KEYS = AY.GOALS.map((g) => g[0]);

function goalOptions(group) {
  const teen = group !== 'adult';
  return AY.GOALS.map(([key, label, meta]) => ({ key, label: teen && meta && meta.teenLabel ? meta.teenLabel : label }));
}

function goalTypeFor(goalKey, group) {
  const row = AY.GOALS.find((g) => g[0] === goalKey);
  let type = (row && row[2] && row[2].goalType) || 'maintain';
  if (type === 'lose' && !targetPolicy(group).allowDeficit) type = 'maintain';
  return type;
}

// Validate the setup answers. Returns { error } or the clean values.
function normalize(body, group) {
  const b = body || {};
  const out = {};
  if (b.goal != null && b.goal !== '') {
    if (!GOAL_KEYS.includes(b.goal)) return { error: 'Pick a goal' };
    out.goal = b.goal;
    out.goalType = goalTypeFor(b.goal, group);
  }
  if (b.daysPerWeek != null && b.daysPerWeek !== '') {
    const d = Number(b.daysPerWeek);
    if (!(Number.isInteger(d) && d >= 1 && d <= 7)) return { error: 'Training days must be 1–7' };
    out.daysPerWeek = d;
  }
  // Optional training goals (rep ranges). Secondary drives accessories and must differ from main.
  if (b.trainingGoal != null) {
    if (b.trainingGoal === '') out.trainingGoal = '';
    else {
      const t = P.normalizeTrainingGoal(b.trainingGoal);
      if (!t) return { error: 'Pick a training goal' };
      out.trainingGoal = t;
    }
  }
  if (b.secondaryGoal != null && b.secondaryGoal !== '' && b.secondaryGoal !== 'none') {
    const sg = P.normalizeTrainingGoal(b.secondaryGoal);
    if (!sg) return { error: 'Pick a secondary goal' };
    if (!out.trainingGoal) return { error: 'Pick a main training goal before a secondary goal' };
    if (sg === out.trainingGoal) return { error: 'Secondary goal must be different from your main goal' };
    out.secondaryGoal = sg;
  } else if (b.secondaryGoal != null) out.secondaryGoal = null;
  if (b.sport != null) {
    const s = String(b.sport).trim().replace(/\s+/g, ' ').slice(0, 60);
    out.sport = s;
  }
  if (b.weightLbs != null && b.weightLbs !== '') {
    const w = Number(b.weightLbs);
    if (!(w >= 50 && w <= 700)) return { error: 'Enter a realistic weight' };
    out.weightLbs = Math.round(w * 10) / 10;
  }
  if (b.heightCm != null && b.heightCm !== '') {
    const h = Number(b.heightCm);
    if (!(h >= 100 && h <= 250)) return { error: 'Enter a height between 100 and 250 cm (3 ft 4 in – 8 ft 2 in)' };
    out.heightCm = Math.round(h * 10) / 10;
  }
  return out;
}

// What is still missing for a filled-in dashboard.
function missingFields({ hasWeight, hasGoal, hasSchedule }) {
  return [!hasGoal && 'goal', !hasSchedule && 'daysPerWeek', !hasWeight && 'weight'].filter(Boolean);
}

function splitFor(days) {
  if (days <= 2) return 'two full-body sessions';
  if (days === 3) return 'three full-body sessions (for example Mon / Wed / Fri)';
  if (days === 4) return 'an upper / lower split, twice each';
  if (days === 5) return 'upper / lower / push / pull / legs, or lifting plus practice days';
  return 'a mix of lifting and practice, with at least one easy day';
}

// Starter recommendations shown on Home until there are enough logs for numbers based on you.
function starterPlan({ group, goalType, goalKey, daysPerWeek, sport, weightLbs, hasCalorieTarget }) {
  const policy = targetPolicy(group);
  const adult = group === 'adult';
  const items = [];
  const days = Number(daysPerWeek) || null;
  if (days) {
    items.push({ key: 'training', title: `${days} training day${days === 1 ? '' : 's'} a week`, text: `Try ${splitFor(days)}. Rest days are planned, so they never break your streak.` });
  } else {
    items.push({ key: 'training', title: 'Pick your training days', text: 'Set how many days a week you train so streaks and plans fit your week.' });
  }
  if (sport) items.push({ key: 'sport', title: sport, text: 'Log practices and add meets, games, or races on the Diary. Practice and competition days count toward your streak.' });

  if (adult && weightLbs > 0) {
    const lo = Math.round(weightLbs * 0.7);
    const hi = Math.round(weightLbs * 1.0);
    items.push({ key: 'protein', title: `Protein: about ${lo}–${hi} g a day`, text: '0.7–1.0 g per lb of body weight, spread over 3–5 meals.' });
  } else if (!adult) {
    items.push({ key: 'protein', title: 'Protein at every meal', text: 'Eggs, milk or yogurt, beans, meat, or fish at each meal and snack help growing, training bodies recover.' });
  }

  if (adult) {
    if (hasCalorieTarget) {
      const goalText = goalType === 'lose' ? 'a modest deficit' : goalType === 'gain' ? 'a small surplus' : 'maintenance';
      items.push({ key: 'calories', title: 'Starting calorie target', text: `Shown below as an estimate set for ${goalText}. It switches to a number based on your own logs after a week.` });
    } else {
      items.push({ key: 'calories', title: 'Starting calorie target', text: 'Add your height (Settings → About you) for a starting estimate, or log food and weight for a week for one based on you.' });
    }
  } else {
    items.push({ key: 'fuel', title: 'Fuel for growth and training', text: 'Regular meals plus a snack before practice. The app never suggests a calorie deficit for members under 18.' });
  }
  items.push({ key: 'sleep', title: adult ? 'Sleep 7–9 hours' : 'Sleep 8–10 hours', text: adult ? 'Recovery, appetite, and training all go better with steady sleep.' : 'Teens who train need more sleep than adults for growth and recovery.' });

  const nextSteps = [
    'Log a second weigh-in this week',
    'Log food on 5 of the next 7 days',
    'Log your first workout or practice'
  ];
  if (sport) nextSteps.push('Add your next event to the Diary');
  return { group, factsOnly: !policy.allowDeficit, goalKey: goalKey || '', goalType: goalType || 'maintain', items, nextSteps };
}

module.exports = { normalize, goalOptions, goalTypeFor, missingFields, starterPlan, splitFor, GOAL_KEYS };
