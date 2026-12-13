// Secondary goal: main goal drives the big compound lifts, secondary drives accessories,
// exceptions (Olympic, jumps, conditioning, core, carries) keep their own ranges.
const { test, describe } = require('node:test');
const assert = require('node:assert');
const P = require('../../client/lib/progression');
const O = require('../services/onboarding');

describe('liftRole', () => {
  test('named main lifts are main', () => {
    for (const n of ['Back Squat', 'Bench Press', 'Deadlift', 'Overhead Press', 'Barbell Row', 'Pull-Up']) assert.strictEqual(P.liftRole({ name: n }), 'main', n);
  });
  test('machines, dumbbells, cables and isolation work are accessories', () => {
    for (const n of ['Leg Extension', 'Lateral Raise', 'Cable Hip Abduction', 'Pendulum Squat', 'Dumbbell Curl']) assert.strictEqual(P.liftRole({ name: n }), 'accessory', n);
  });
  test('custom exercises: only barbell compound big patterns count as main', () => {
    assert.strictEqual(P.liftRole({ name: 'Pause Squat (mine)', category: 'compound', pattern: 'squat', equipment: ['barbell'] }), 'main');
    assert.strictEqual(P.liftRole({ name: 'Smith Squat', category: 'compound', pattern: 'squat', equipment: ['smith'] }), 'accessory');
    assert.strictEqual(P.liftRole({ name: 'DB Bench', category: 'compound', pattern: 'push', equipment: ['dumbbell'] }), 'accessory');
  });
  test('MAIN_LIFTS is the one list to edit', () => {
    assert.ok(Array.isArray(P.MAIN_LIFTS) && P.MAIN_LIFTS.includes('Back Squat'));
  });
});

describe('rangeFor with a secondary goal', () => {
  const opts = (name) => ({ focus: 'strength', secondary: 'hypertrophy', exercise: { name } });
  test('main lift uses main goal', () => {
    const r = P.rangeFor(opts('Back Squat'));
    assert.deepStrictEqual([r.low, r.high, r.focus, r.driver.label], [4, 6, 'strength', 'Main: Strength']);
  });
  test('accessory uses secondary goal (reps, sets and rest)', () => {
    const r = P.rangeFor(opts('Leg Extension'));
    assert.deepStrictEqual([r.low, r.high, r.focus, r.driver.kind, r.driver.label], [8, 12, 'hypertrophy', 'accessory', 'Accessory: Hypertrophy']);
    assert.strictEqual(r.restSec, P.TRAINING_GOALS.hypertrophy.restSec);
    assert.strictEqual(r.defaultSets, P.TRAINING_GOALS.hypertrophy.defaultSets);
  });
  test('exceptions still win', () => {
    for (const exercise of [{ name: 'Plank', pattern: 'core' }, { name: 'Farmer Carry', pattern: 'carry' }, { name: 'Power Clean', category: 'olympic' }, { name: 'Box Jump', pattern: 'plyometric' }, { name: 'Rower', category: 'conditioning' }]) {
      const r = P.rangeFor({ focus: 'strength', secondary: 'hypertrophy', exercise });
      assert.strictEqual(r.driver.kind, 'exception', exercise.name);
      assert.match(r.driver.label, /Own range/);
    }
  });
  test('no secondary: accessories follow the main goal (unchanged behaviour)', () => {
    const r = P.rangeFor({ focus: 'strength', exercise: { name: 'Leg Extension' } });
    assert.deepStrictEqual([r.low, r.high, r.focus], [4, 6, 'strength']);
  });
  test('secondaryFromSettings ignores unset or equal-to-main', () => {
    assert.strictEqual(P.secondaryFromSettings({}), null);
    assert.strictEqual(P.secondaryFromSettings({ trainingFocus: ['strength'], secondaryGoal: 'strength' }), null);
    assert.strictEqual(P.secondaryFromSettings({ trainingFocus: ['strength'], secondaryGoal: 'hypertrophy' }), 'hypertrophy');
  });
});

describe('onboarding normalize', () => {
  test('stores main and secondary training goals', () => {
    assert.deepStrictEqual(O.normalize({ trainingGoal: 'strength', secondaryGoal: 'hypertrophy' }, 'adult'), { trainingGoal: 'strength', secondaryGoal: 'hypertrophy' });
  });
  test('secondary needs a different main goal', () => {
    assert.ok(O.normalize({ trainingGoal: 'strength', secondaryGoal: 'strength' }, 'adult').error);
    assert.ok(O.normalize({ trainingGoal: '', secondaryGoal: 'hypertrophy' }, 'adult').error);
    assert.ok(O.normalize({ trainingGoal: 'strength', secondaryGoal: 'bogus' }, 'adult').error);
  });
  test('optional: blank or none clears it', () => {
    assert.strictEqual(O.normalize({ trainingGoal: 'strength', secondaryGoal: '' }, 'adult').secondaryGoal, null);
    assert.strictEqual(O.normalize({ trainingGoal: 'strength', secondaryGoal: 'none' }, 'adult').secondaryGoal, null);
    assert.deepStrictEqual(O.normalize({}, 'adult'), {});
  });
});
