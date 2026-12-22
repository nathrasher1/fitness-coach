const { test, describe } = require('node:test');
const assert = require('node:assert');
const { hasCoachingTier } = require('../services/access');
const PDF = require('../services/pdfExport');

describe('coaching tier & PDF exports', () => {
  test('hasCoachingTier is false by default and respects user flag or env var', () => {
    const prev = process.env.COACH_TIER_USERNAMES;
    delete process.env.COACH_TIER_USERNAMES;
    try {
      assert.strictEqual(hasCoachingTier({ username: 'regular' }), false);
      assert.strictEqual(hasCoachingTier({ username: 'coach1', coachingTier: true }), true);
      process.env.COACH_TIER_USERNAMES = 'CoachEnv';
      assert.strictEqual(hasCoachingTier({ username: 'coachenv', coachingTier: false }), true);
    } finally {
      if (prev !== undefined) process.env.COACH_TIER_USERNAMES = prev; else delete process.env.COACH_TIER_USERNAMES;
    }
  });

  test('aggregateShoppingList combines ingredient quantities and normalizes units', () => {
    const plan = {
      title: 'High Protein Cut',
      days: [
        {
          dayIndex: 0,
          label: 'Mon',
          meals: [
            {
              slot: 'lunch',
              title: 'Chicken Bowl',
              servings: 1,
              calories: 550,
              protein: 48,
              ingredients: [
                { name: 'Chicken breast', amount: 200, unit: 'grams' },
                { name: 'Jasmine rice', amount: 1, unit: 'cup' }
              ],
              instructions: 'Grill chicken and serve over rice.'
            }
          ]
        },
        {
          dayIndex: 1,
          label: 'Tue',
          meals: [
            {
              slot: 'lunch',
              title: 'Chicken Bowl',
              servings: 2,
              calories: 550,
              protein: 48,
              ingredients: [
                { name: 'chicken breast', amount: 0.2, unit: 'kg' },
                { name: 'Jasmine rice', amount: 1, unit: 'cups' }
              ],
              instructions: 'Grill chicken and serve over rice.'
            }
          ]
        }
      ]
    };

    const list = PDF.aggregateShoppingList(plan);
    const chicken = list.find((i) => i.name.toLowerCase() === 'chicken breast');
    const rice = list.find((i) => i.name.toLowerCase() === 'jasmine rice');
    assert.ok(chicken);
    // Day 1: 200g * 1 = 200g; Day 2: 200g * 2 = 400g -> total 600 g
    assert.strictEqual(chicken.amount, 600);
    assert.strictEqual(chicken.formattedQty, '600 g');
    // Day 1: 1 cup; Day 2: 2 cups -> total 3 cup
    assert.strictEqual(rice.amount, 3);
    assert.strictEqual(rice.formattedQty, '3 cup');

    // Recipe cards deduplicate repeated meals across days
    const cards = PDF.extractRecipeCards(plan);
    assert.strictEqual(cards.length, 1);
    assert.deepStrictEqual(cards[0].scheduledDays, ['Mon', 'Tue']);

    // Generates valid PDF 1.4 buffers
    const shopBuf = PDF.buildShoppingListPdf(plan);
    const cardBuf = PDF.buildRecipeCardsPdf(plan);
    assert.ok(Buffer.isBuffer(shopBuf) && shopBuf.length > 300);
    assert.ok(shopBuf.toString('utf8').startsWith('%PDF-1.4'));
    assert.ok(shopBuf.toString('utf8').includes('%%EOF'));
    assert.ok(shopBuf.toString('utf8').includes('Chicken breast'));

    assert.ok(Buffer.isBuffer(cardBuf) && cardBuf.length > 300);
    assert.ok(cardBuf.toString('utf8').startsWith('%PDF-1.4'));
    assert.ok(cardBuf.toString('utf8').includes('RECIPE CARDS'));
    assert.ok(cardBuf.toString('utf8').includes('Chicken Bowl'));
  });
});
