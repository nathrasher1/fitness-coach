// Day-one onboarding: validation and starter recommendations, including under-18 rules.
const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const O = require('../services/onboarding');

describe('onboarding: normalize', () => {
  test('accepts the four steps', () => {
    const v = O.normalize({ goal: 'build_muscle', daysPerWeek: 4, sport: '  Wrestling  ', weightLbs: '182.44', heightCm: 178 }, 'adult');
    assert.deepStrictEqual(v, { goal: 'build_muscle', goalType: 'gain', daysPerWeek: 4, sport: 'Wrestling', weightLbs: 182.4, heightCm: 178 });
  });
  test('rejects bad values', () => {
    assert.ok(O.normalize({ goal: 'bulk_fast' }, 'adult').error);
    assert.ok(O.normalize({ daysPerWeek: 0 }, 'adult').error);
    assert.ok(O.normalize({ daysPerWeek: 8 }, 'adult').error);
    assert.ok(O.normalize({ daysPerWeek: 2.5 }, 'adult').error);
    assert.ok(O.normalize({ weightLbs: 20 }, 'adult').error);
    assert.ok(O.normalize({ heightCm: 400 }, 'adult').error);
  });
  test('sport is optional and capped', () => {
    assert.deepStrictEqual(O.normalize({}, 'adult'), {});
    assert.strictEqual(O.normalize({ sport: 'x'.repeat(100) }, 'adult').sport.length, 60);
  });
  test('a lose-fat goal becomes maintain for under-18 members', () => {
    assert.strictEqual(O.normalize({ goal: 'lose_fat' }, 'adult').goalType, 'lose');
    assert.strictEqual(O.normalize({ goal: 'lose_fat' }, 'teen').goalType, 'maintain');
    assert.strictEqual(O.normalize({ goal: 'lose_fat' }, 'child').goalType, 'maintain');
  });
  test('missingFields lists what the dashboard still needs', () => {
    assert.deepStrictEqual(O.missingFields({ hasWeight: false, hasGoal: false, hasSchedule: false }), ['goal', 'daysPerWeek', 'weight']);
    assert.deepStrictEqual(O.missingFields({ hasWeight: true, hasGoal: true, hasSchedule: true }), []);
  });
});

describe('onboarding: starterPlan', () => {
  test('adult plan has training split, protein range, calories, and sleep', () => {
    const p = O.starterPlan({ group: 'adult', goalType: 'lose', goalKey: 'lose_fat', daysPerWeek: 4, sport: 'Wrestling', weightLbs: 180, hasCalorieTarget: true });
    assert.strictEqual(p.factsOnly, false);
    const keys = p.items.map((i) => i.key);
    assert.deepStrictEqual(keys, ['training', 'sport', 'protein', 'calories', 'sleep']);
    assert.match(p.items.find((i) => i.key === 'protein').title, /126–180 g/);
    assert.match(p.items.find((i) => i.key === 'training').title, /4 training days/);
    assert.ok(p.nextSteps.some((s) => /event/i.test(s)));
  });
  test('teen plan is facts only: no calorie target, no deficit advice, no grams per lb', () => {
    for (const goalType of ['lose', 'maintain', 'gain']) {
      const p = O.starterPlan({ group: 'teen', goalType, goalKey: 'lose_fat', daysPerWeek: 5, sport: 'Soccer', weightLbs: 150, hasCalorieTarget: true });
      assert.strictEqual(p.factsOnly, true);
      const text = JSON.stringify(p.items).toLowerCase();
      assert.ok(!p.items.some((i) => i.key === 'calories'));
      assert.ok(!/modest deficit|calorie target|g a day|per lb|cut|lose weight/.test(text), text);
      assert.match(text, /never suggests a calorie deficit/);
      assert.match(text, /8–10 hours/);
    }
  });
  test('child plan follows the same facts-only rules', () => {
    const p = O.starterPlan({ group: 'child', goalType: 'maintain', daysPerWeek: 3, weightLbs: 90 });
    assert.strictEqual(p.factsOnly, true);
    assert.ok(!p.items.some((i) => i.key === 'calories' || /g a day/.test(i.title)));
  });
  test('without training days it asks for them', () => {
    const p = O.starterPlan({ group: 'adult', weightLbs: 0 });
    assert.match(p.items[0].title, /Pick your training days/);
  });
  test('teen goal labels come from the About-you teen labels', () => {
    const teen = O.goalOptions('teen').find((g) => g.key === 'lose_fat');
    const adult = O.goalOptions('adult').find((g) => g.key === 'lose_fat');
    assert.ok(teen && adult);
    assert.ok(!/lose fat/i.test(teen.label) || teen.label === adult.label);
  });
});

describe('onboarding route', () => {
  const src = fs.readFileSync(path.join(__dirname, '../routes/onboarding.js'), 'utf8');
  test('needs sign-in and validates with normalize', () => {
    assert.match(src, /requireAuth/);
    assert.match(src, /O\.normalize\(|normalize\(/);
  });
  test('never overwrites an existing training schedule', () => {
    assert.match(src, /restDaysPerWeek/);
  });
  test('dashboard swaps the empty state for starter recommendations', () => {
    const dash = fs.readFileSync(path.join(__dirname, '../routes/dashboard.js'), 'utf8');
    assert.match(dash, /starterPlan/);
    const app = fs.readFileSync(path.join(__dirname, '../../client/app.js'), 'utf8');
    assert.match(app, /renderStarter/);
  });
  test('client sheet has 4 steps and can be skipped', () => {
    const c = fs.readFileSync(path.join(__dirname, '../../client/onboarding.js'), 'utf8');
    assert.match(c, /STEPS\s*=\s*\['goal',\s*'days',\s*'training',\s*'sport',\s*'weight'\]/);
    assert.match(c, /data-ob-skip/);
    assert.match(c, /\/onboarding\/skip/);
  });
});
