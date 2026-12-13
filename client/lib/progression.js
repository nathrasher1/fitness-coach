/**
 * Workout math shared by the server (require) and the browser (window.Progression).
 * Weights are always in lbs here; callers convert for display.
 *
 * Set types: 'working' (default, also for legacy sets with no type),
 * 'warmup' (excluded from volume / PRs / e1RM / progression),
 * 'failure' (counts as a working set, flagged).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Progression = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SET_TYPES = ['working', 'warmup', 'failure'];
  const LB_PER_KG = 2.20462;

  // Legacy default ranges used when no training goal is set (keeps current behavior).
  const FOCUS_RANGES = {
    strength: { low: 3, high: 6, bump: true },
    power: { low: 2, high: 5, bump: true },
    hypertrophy: { low: 8, high: 12, bump: true },
    conditioning: { low: 12, high: 20, bump: false },
    endurance: { low: 15, high: 20, bump: false }
  };

  /**
   * REP RANGES BY TRAINING GOAL: the one place to change them.
   * [low, high] reps for most exercises when the user picks a training goal.
   * Power and Endurance are marked "(?)" in the owner's notes, so expect them to change.
   */
  const GOAL_REP_RANGES = {
    power: [2, 4],
    strength: [4, 6],
    hypertrophy: [8, 12],
    endurance: [15, 20]
  };

  /**
   * "Most exercises" follow the goal range. These kinds of exercises keep their own
   * range when a goal is set, because the goal numbers do not fit them (15–20 power
   * cleans or 4-rep planks would be poor or unsafe). Matched by Exercise category or pattern.
   */
  const REP_RANGE_EXCEPTIONS = {
    olympic: { low: 2, high: 4, bump: true, minRestSec: 120, why: 'Olympic lifts stay at low reps so technique holds up.' },
    plyometric: { low: 3, high: 6, bump: false, minRestSec: 120, why: 'Jumps and throws stay at low reps so every rep is fast.' },
    conditioning: { low: 10, high: 20, bump: false, why: 'Conditioning work is done for reps or time.' },
    core: { low: 8, high: 15, bump: false, why: 'Core exercises use moderate reps or holds.' },
    carry: { low: 2, high: 4, bump: true, why: 'Carries are counted in trips of about 20–40 m.' }
  };

  /** Exception key for an exercise ({ category, pattern }), or null if it follows the goal range. */
  function repExceptionKey(ex) {
    if (!ex) return null;
    if (ex.category === 'olympic' || ex.pattern === 'olympic') return 'olympic';
    if (ex.pattern === 'plyometric') return 'plyometric';
    if (ex.pattern === 'carry') return 'carry';
    if (ex.pattern === 'core') return 'core';
    if (ex.category === 'conditioning' || ex.pattern === 'conditioning') return 'conditioning';
    return null;
  }

  /**
   * SECONDARY GOAL: "main goal for big lifts, secondary for accessories".
   * MAIN_LIFTS are the big lifts that follow the main goal. Every other exercise that
   * follows a goal range (machines, dumbbell and cable work, isolation moves) is an
   * accessory and follows the secondary goal when one is set. Exceptions above still win.
   * Change this list to move a lift between main and accessory.
   */
  const MAIN_LIFTS = [
    'Back Squat', 'Front Squat', 'Safety Bar Squat', 'Squat',
    'Conventional Deadlift', 'Deadlift', 'Sumo Deadlift', 'Trap Bar Deadlift', 'Romanian Deadlift',
    'Bench Press', 'Incline Bench Press', 'Overhead Press', 'Push Press',
    'Barbell Row', 'Pull-Up', 'Chin-Up'
  ];
  const MAIN_LIFT_SET = new Set(MAIN_LIFTS.map((n) => n.toLowerCase()));
  const MAIN_EQUIPMENT = ['barbell', 'trap_bar', 'safety_bar'];
  const MAIN_PATTERNS = ['squat', 'hinge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'];

  /**
   * 'main' or 'accessory' for an exercise ({ name|exerciseName, category, pattern, equipment }).
   * Named main lifts are main. A custom exercise counts as main only when it is a compound
   * free-barbell lift in a big pattern; anything else is an accessory.
   */
  function liftRole(ex) {
    if (!ex) return 'main';
    const name = String(ex.name || ex.exerciseName || '').trim().toLowerCase();
    if (name && MAIN_LIFT_SET.has(name)) return 'main';
    const eq = Array.isArray(ex.equipment) ? ex.equipment : (ex.equipment ? [ex.equipment] : []);
    const known = ex.category || ex.pattern || eq.length;
    if (!known) return name ? 'accessory' : 'main';
    if (ex.category === 'compound' && MAIN_PATTERNS.includes(ex.pattern) && eq.length && eq.every((e) => MAIN_EQUIPMENT.includes(e)) &&
      !/smith|machine|landmine|good morning|hip thrust/i.test(name)) return 'main';
    return 'accessory';
  }

  /**
   * Set, rest, and coaching guidance per goal. Rep numbers come from GOAL_REP_RANGES.
   * Sets and rest follow public guidance:
   *  - ACSM. Progression Models in Resistance Training for Healthy Adults.
   *    Med Sci Sports Exerc. 2009;41(3):687–708.
   *  - Schoenfeld BJ, et al. Loading Recommendations for Muscle Strength, Hypertrophy, and
   *    Local Endurance: A Re-Examination of the Repetition Continuum. Sports. 2021;9(2):32.
   */
  const GOAL_DETAILS = {
    power: {
      label: 'Power', bump: true, setsLow: 3, setsHigh: 5, defaultSets: 4, restSec: 180, restLabel: '3–5 min',
      note: 'Emphasize quality and speed. Stop before form slows. Take longer rests so each set stays explosive.'
    },
    strength: {
      label: 'Strength', bump: true, setsLow: 3, setsHigh: 5, defaultSets: 4, restSec: 180, restLabel: '2–5 min',
      note: 'Heavy, controlled reps. Leave about 1–3 reps in reserve. Longer rests between heavy sets.'
    },
    hypertrophy: {
      label: 'Hypertrophy', bump: true, setsLow: 3, setsHigh: 4, defaultSets: 3, restSec: 90, restLabel: '60–90 sec',
      note: 'Take sets close to failure. Sets of about 6–30 reps near failure can also build muscle.'
    },
    endurance: {
      label: 'Endurance', bump: false, setsLow: 2, setsHigh: 4, defaultSets: 3, restSec: 45, restLabel: '30–60 sec',
      note: 'Lighter loads and shorter rests. Add reps rather than large weight jumps.'
    }
  };

  const TRAINING_GOALS = {};
  Object.keys(GOAL_REP_RANGES).forEach((key) => {
    const [low, high] = GOAL_REP_RANGES[key];
    const d = GOAL_DETAILS[key];
    TRAINING_GOALS[key] = {
      key, label: d.label, low, high, bump: d.bump,
      setsLow: d.setsLow, setsHigh: d.setsHigh, defaultSets: d.defaultSets,
      restSec: d.restSec, restLabel: d.restLabel,
      repLabel: `${low}–${high} reps`,
      summary: `${low}–${high} reps on most exercises · ${d.setsLow}–${d.setsHigh} sets · rest ${d.restLabel}`,
      note: d.note
    };
  });
  const TRAINING_GOAL_KEYS = Object.keys(TRAINING_GOALS);

  function normalizeTrainingGoal(value) {
    const key = String(value || '').trim().toLowerCase();
    return TRAINING_GOALS[key] ? key : null;
  }

  /** First recognized training goal on a settings object, or null if unset (legacy defaults). */
  function goalFromSettings(settings) {
    const list = settings && Array.isArray(settings.trainingFocus) ? settings.trainingFocus : [];
    for (const v of list) {
      const g = normalizeTrainingGoal(v);
      if (g) return g;
    }
    return null;
  }

  /** Secondary goal from settings, or null. Never the same as the main goal. */
  function secondaryFromSettings(settings) {
    const main = goalFromSettings(settings);
    const sec = normalizeTrainingGoal(settings && settings.secondaryGoal);
    return main && sec && sec !== main ? sec : null;
  }

  function guidanceFor(focus) {
    const key = normalizeTrainingGoal(focus);
    return key ? TRAINING_GOALS[key] : null;
  }

  const LOWER_PATTERNS = ['squat', 'hinge', 'lunge', 'plyometric'];
  const LOWER_MUSCLES = ['quads', 'glutes', 'hamstrings', 'legs', 'calves', 'adductors'];

  function setType(s) {
    return s && SET_TYPES.includes(s.type) ? s.type : 'working';
  }
  function nextSetType(t) {
    const order = ['working', 'warmup', 'failure'];
    return order[(order.indexOf(t) + 1) % order.length] || 'working';
  }
  function isWorking(s) {
    return setType(s) !== 'warmup';
  }
  function workingSets(sets) {
    return (sets || []).filter(isWorking);
  }

  /** Display labels: working/failure sets are numbered 1..n, warm-ups show W, failure shows F. */
  function setLabels(sets) {
    let n = 0;
    return (sets || []).map((s) => {
      const t = setType(s);
      if (t === 'warmup') return { type: t, label: 'W', number: null };
      n += 1;
      return { type: t, label: t === 'failure' ? 'F' : String(n), number: n };
    });
  }

  /** Epley: w × (1 + reps/30). One rep = the weight itself. */
  function e1rm(weight, reps) {
    const w = Number(weight);
    const r = Number(reps);
    if (!(w > 0) || !(r >= 1)) return 0;
    if (r === 1) return w;
    return w * (1 + r / 30);
  }

  function bestE1rm(sets) {
    let best = 0;
    let bestSet = null;
    workingSets(sets).forEach((s) => {
      const v = e1rm(s.weight, s.reps);
      if (v > best) { best = v; bestSet = s; }
    });
    return { value: best, set: bestSet };
  }

  function volume(sets) {
    return workingSets(sets).reduce((sum, s) => sum + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0);
  }

  function isLowerBody(ex) {
    if (!ex) return false;
    if (LOWER_PATTERNS.includes(ex.pattern)) return true;
    const muscles = (ex.primaryMuscles || []).map((m) => String(m).toLowerCase());
    if (muscles.length) return muscles.some((m) => LOWER_MUSCLES.includes(m)) &&
      !muscles.some((m) => ['chest', 'back', 'lats', 'shoulders', 'triceps', 'biceps'].includes(m));
    return /squat|deadlift|lunge|leg|calf|hip thrust|step-up|rdl|glute/i.test(ex.name || ex.exerciseName || '');
  }

  /**
   * Rep range, sets and rest for one exercise.
   *  focus      main training goal (or a legacy focus name)
   *  secondary  optional secondary goal; accessories use it, main lifts keep the main goal
   * Exceptions (olympic, jumps, conditioning, core, carries) win over both goals.
   * `driver` says which goal set the numbers: { kind: 'main'|'accessory'|'exception'|'default', goal, label }.
   */
  function rangeFor({ focus, secondary, repMin, repMax, exercise } = {}) {
    const mainGoal = guidanceFor(focus);
    const secGoal = mainGoal ? guidanceFor(secondary) : null;
    const exKey = mainGoal ? repExceptionKey(exercise) : null;
    const exc = exKey ? REP_RANGE_EXCEPTIONS[exKey] : null;
    const role = liftRole(exercise);
    const useSecondary = !!(secGoal && secGoal.key !== mainGoal.key && !exc && role === 'accessory');
    const goal = useSecondary ? secGoal : mainGoal;
    const base = exc ? { ...goal, low: exc.low, high: exc.high, bump: exc.bump, restSec: Math.max(goal.restSec, exc.minRestSec || 0) } : (goal || FOCUS_RANGES[focus] || FOCUS_RANGES.hypertrophy);
    const low = Number(repMin) > 0 ? Number(repMin) : base.low;
    const high = Number(repMax) >= low ? Number(repMax) : Math.max(low, base.high);
    const resolved = goal ? goal.key : (FOCUS_RANGES[focus] ? focus : 'hypertrophy');
    const EXC_LABEL = { olympic: 'Olympic lift', plyometric: 'Jump/throw', conditioning: 'Conditioning', core: 'Core', carry: 'Carry' };
    let driver;
    if (!mainGoal) driver = { kind: 'default', goal: null, label: '' };
    else if (exc) driver = { kind: 'exception', goal: mainGoal.key, label: `Own range: ${EXC_LABEL[exKey]}` };
    else if (useSecondary) driver = { kind: 'accessory', goal: secGoal.key, label: `Accessory: ${secGoal.label}` };
    else driver = { kind: 'main', goal: mainGoal.key, label: `${secGoal && role === 'accessory' ? 'Accessory' : 'Main'}: ${mainGoal.label}` };
    return {
      low, high, bump: base.bump, focus: resolved,
      goal: !!goal,
      role,
      driver,
      exception: exc ? exKey : null,
      exceptionWhy: exc ? exc.why : '',
      setsLow: goal ? goal.setsLow : undefined,
      setsHigh: goal ? goal.setsHigh : undefined,
      defaultSets: goal ? goal.defaultSets : 3,
      restSec: goal ? base.restSec : undefined,
      restLabel: goal ? (base.restSec !== goal.restSec ? `${Math.round(base.restSec / 60)}+ min` : goal.restLabel) : undefined,
      summary: goal ? goal.summary : `${low}–${high} reps`,
      note: goal ? goal.note : ''
    };
  }

  /**
   * Estimated 1RM from a submaximal set. Both formulas are most accurate at 10 reps or fewer;
   * above 10 the estimate is flagged as rough. Returns lbs (or whatever unit was passed in).
   *  - Epley (1985): w × (1 + reps/30)
   *  - Brzycki (1993): w × 36 / (37 − reps)
   */
  function estimate1rm(weight, reps) {
    const w = Number(weight);
    const r = Math.round(Number(reps));
    if (!(w > 0) || !(r >= 1) || r > 20) return null;
    const epley = r === 1 ? w : w * (1 + r / 30);
    const brzycki = r === 1 ? w : w * 36 / (37 - r);
    return { epley, brzycki, average: (epley + brzycki) / 2, reliable: r <= 10 };
  }

  /** Plate-friendly rounding: 5 lb, or 2.5 kg for metric users (converted back to lbs). */
  function roundLoad(lbs, unit) {
    if (unit === 'kg') return (Math.round(lbs / LB_PER_KG / 2.5) * 2.5) * LB_PER_KG;
    return Math.round(lbs / 5) * 5;
  }
  function displayLoad(lbs, unit) {
    if (unit === 'kg') return Math.round((lbs / LB_PER_KG) * 2) / 2;
    return Math.round(lbs * 10) / 10;
  }

  /**
   * Double progression on the previous session's working sets.
   * Returns { action, deltaLbs, factor, weight, reps, reason } where weight/reps describe the top set.
   *  - all working sets at the top of the range  -> add weight (+5 upper / +10 lower; 2.5 / 5 kg)
   *  - more than 20% under the bottom of range   -> deload 5–10%
   *  - 2+ sets short of the bottom of the range  -> keep weight and reps
   *  - otherwise                                 -> keep weight, add a rep
   */
  function suggestNext(sets, opts = {}) {
    const unit = opts.unit === 'kg' ? 'kg' : 'lbs';
    const range = rangeFor(opts);
    const work = workingSets(sets).filter((s) => Number(s.reps) > 0);
    const u = unit === 'kg' ? 'kg' : 'lb';
    const fmt = (lbs) => `${displayLoad(lbs, unit)}`;
    if (!work.length) {
      return {
        action: 'start', deltaLbs: 0, factor: 1, weight: null, reps: range.low, range,
        reason: `No working sets yet. Start with ${range.low}–${range.high} reps (${range.focus}).`
      };
    }
    const top = work.reduce((a, s) => ((Number(s.weight) || 0) > (Number(a.weight) || 0) ? s : a), work[0]);
    const topW = Number(top.weight) || 0;
    const reps = work.map((s) => Number(s.reps) || 0);
    const target = range.low * work.length;
    const total = reps.reduce((a, b) => a + b, 0);
    const shortfall = target > 0 ? (target - total) / target : 0;
    const missed = reps.filter((r) => r < range.low).length;
    const allTop = reps.every((r) => r >= range.high);
    const lower = opts.isLower != null ? !!opts.isLower : isLowerBody(opts.exercise);

    if (shortfall > 0.2) {
      const factor = shortfall > 0.35 ? 0.9 : 0.95;
      const w = topW ? roundLoad(topW * factor, unit) : 0;
      const pct = Math.round((1 - factor) * 100);
      return {
        action: 'deload', deltaLbs: w - topW, factor, weight: w, reps: range.low, range,
        reason: `Reps came in ${Math.round(shortfall * 100)}% under target last time, so drop about ${pct}% to ${fmt(w)} ${u} and rebuild.`
      };
    }
    if (allTop && range.bump && topW > 0) {
      const step = unit === 'kg' ? (lower ? 5 : 2.5) * LB_PER_KG : (lower ? 10 : 5);
      const w = roundLoad(topW + step, unit);
      return {
        action: 'increase', deltaLbs: w - topW, factor: 1, weight: w, reps: range.low, range,
        reason: `You hit ${range.high} reps on every set last time, so try ${fmt(w)} ${u}.`
      };
    }
    if (allTop) {
      return {
        action: 'reps', deltaLbs: 0, factor: 1, weight: topW, reps: Math.max(...reps) + 1, range,
        reason: `Top of the ${range.low}–${range.high} range on every set; add a rep (${range.focus} stays rep-driven).`
      };
    }
    if (missed >= 2) {
      return {
        action: 'hold', deltaLbs: 0, factor: 1, weight: topW, reps: range.low, range,
        reason: `${missed} sets fell short of ${range.low} reps, so stay at ${fmt(topW)} ${u} and own the range.`
      };
    }
    const nextReps = Math.min(range.high, Math.max(...reps.filter((r, i) => (Number(work[i].weight) || 0) === topW)) + 1);
    return {
      action: 'reps', deltaLbs: 0, factor: 1, weight: topW, reps: nextReps, range,
      reason: `Keep ${fmt(topW)} ${u} and aim for ${nextReps} reps; at ${range.high} on every set the weight goes up.`
    };
  }

  /** Copy last session's sets forward and apply the suggestion to the working sets only. */
  function prefillFromLast(lastSets, suggestion, unit) {
    const s = suggestion || { action: 'hold', deltaLbs: 0, factor: 1 };
    return (lastSets || []).map((src) => {
      const t = setType(src);
      let weight = Number(src.weight) || 0;
      let reps = Number(src.reps) || 0;
      if (t !== 'warmup') {
        if (s.action === 'increase') { weight = roundLoad(weight + s.deltaLbs, unit); reps = s.range ? s.range.low : reps; }
        else if (s.action === 'deload') { weight = roundLoad(weight * s.factor, unit); }
        else if (s.action === 'reps' && s.range && reps < s.range.high) { reps += 1; }
      }
      return { type: t, weight, reps, logged: false };
    });
  }

  function formatSets(sets, unit, max = 4) {
    const list = (sets || []).map((s) => {
      const w = displayLoad(Number(s.weight) || 0, unit);
      const tag = setType(s) === 'warmup' ? 'W ' : setType(s) === 'failure' ? 'F ' : '';
      return `${tag}${w}×${Number(s.reps) || 0}`;
    });
    return list.length > max ? list.slice(0, max).join(', ') + '…' : list.join(', ');
  }

  /** Estimated session length in minutes: work time + rest between sets + changeover per exercise. */
  function estimateMinutes(exercises) {
    let sec = 0;
    (exercises || []).forEach((e) => {
      const sets = Number(e.sets) || Number(e.targetSets) || 3;
      const reps = Number(e.reps) || Number(e.targetReps) || 8;
      const rest = Number(e.restSec) || 90;
      sec += sets * reps * 4 + Math.max(0, sets - 1) * rest + 90;
    });
    return Math.max(5, Math.round(sec / 60 / 5) * 5);
  }

  return {
    SET_TYPES, FOCUS_RANGES, TRAINING_GOALS, TRAINING_GOAL_KEYS, GOAL_REP_RANGES, REP_RANGE_EXCEPTIONS, LB_PER_KG,
    repExceptionKey, estimate1rm, MAIN_LIFTS, liftRole, secondaryFromSettings,
    setType, nextSetType, isWorking, workingSets, setLabels,
    e1rm, bestE1rm, volume, isLowerBody, rangeFor, roundLoad, displayLoad,
    normalizeTrainingGoal, goalFromSettings, guidanceFor,
    suggestNext, prefillFromLast, formatSets, estimateMinutes
  };
});
