const { test, describe } = require('node:test');
const assert = require('node:assert');
const { isOwnerUser } = require('../services/access');
const AN = require('../services/analytics');

describe('owner analytics access and privacy', () => {
  test('isOwnerUser is deny-by-default when env vars are empty', () => {
    const prevNames = process.env.OWNER_USERNAMES;
    const prevIds = process.env.OWNER_USER_IDS;
    delete process.env.OWNER_USERNAMES;
    delete process.env.OWNER_USER_IDS;
    try {
      assert.strictEqual(isOwnerUser({ _id: '123', username: 'admin', role: 'admin' }), false);
      process.env.OWNER_USERNAMES = 'OwnerOne, second_owner';
      assert.strictEqual(isOwnerUser({ _id: '123', username: 'ownerone' }), true);
      assert.strictEqual(isOwnerUser({ _id: '123', username: 'someone_else' }), false);
    } finally {
      if (prevNames !== undefined) process.env.OWNER_USERNAMES = prevNames; else delete process.env.OWNER_USERNAMES;
      if (prevIds !== undefined) process.env.OWNER_USER_IDS = prevIds; else delete process.env.OWNER_USER_IDS;
    }
  });

  test('suppressBuckets hides cohorts smaller than MIN_COHORT_SIZE', () => {
    const out = AN.suppressBuckets({ '18-29': 5, '13-17 (teen)': 2, '45+': 1 });
    const adult = out.find((b) => b.label === '18-29');
    const teen = out.find((b) => b.label === '13-17 (teen)');
    const older = out.find((b) => b.label === '45+');
    assert.strictEqual(adult.suppressed, false);
    assert.strictEqual(adult.count, 5);
    assert.strictEqual(teen.suppressed, true);
    assert.strictEqual(teen.count, null);
    assert.strictEqual(older.suppressed, true);
    assert.strictEqual(older.count, null);
  });

  test('classifyFeature maps API routes to clean feature keys', () => {
    assert.strictEqual(AN.classifyFeature('/workouts/logs'), 'workouts');
    assert.strictEqual(AN.classifyFeature('/food-logs'), 'food_logging');
    assert.strictEqual(AN.classifyFeature('/coach-tools/meal-plans'), 'coach_tools');
    assert.strictEqual(AN.classifyFeature('/imports/preview'), 'data_import');
    assert.strictEqual(AN.classifyFeature('/unknown-path'), null);
  });
});
