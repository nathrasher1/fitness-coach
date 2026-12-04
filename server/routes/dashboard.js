const express = require('express');
const Weight = require('../models/Weight');
const FoodLog = require('../models/FoodLog');
const FlexDay = require('../models/FlexDay');
const Settings = require('../models/Settings');
const Goal = require('../models/Goal');
const AboutYou = require('../models/AboutYou');
const O = require('../services/onboarding');
const { requireAuth } = require('../middleware/auth');
const { computeCalorieRecommendation } = require('../services/recommendations');

const { localToday, daysAgoKey, shiftKey, isDateKey } = require('../services/dates');
const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const days = parseInt(req.query.days, 10) || 7;
    const today = localToday(req);
    const cutoffStr = shiftKey(today, -days);

    const weights = await Weight.find({
      user: req.session.userId,
      date: { $gte: cutoffStr }
    }).sort({ date: 1 });

    let avg = null;
    let change = null;
    if (weights.length) {
      avg = weights.reduce((s, w) => s + w.weight, 0) / weights.length;
      if (weights.length >= 2) {
        change = weights[weights.length - 1].weight - weights[0].weight;
      }
    }

    const absoluteLatest = await Weight.findOne({ user: req.session.userId }).sort({ date: -1 });
    const recommendation = await computeCalorieRecommendation(req.session.userId, today);

    const todayLogs = await FoodLog.find({ user: req.session.userId, date: today });
    const todayTotals = todayLogs.reduce(
      (acc, l) => {
        acc.calories += l.calories;
        acc.protein += l.protein;
        acc.carbs += l.carbs;
        acc.fat += l.fat;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
    // A flex-day estimate counts toward today's calories (midpoint), flagged as an estimate.
    const flexToday = await FlexDay.findOne({ user: req.session.userId, date: today }).select('estimateKcal estimateLow estimateHigh confidence label meals.meal meals.estimateKcal').lean();
    if (flexToday && flexToday.estimateKcal > 0) {
      todayTotals.calories += flexToday.estimateKcal;
      todayTotals.flexEstimate = { kcal: flexToday.estimateKcal, low: flexToday.estimateLow, high: flexToday.estimateHigh, confidence: flexToday.confidence, label: flexToday.label, meals: (flexToday.meals || []).map((m) => ({ meal: m.meal, kcal: m.estimateKcal })) };
    }

    // Starter recommendations until targets are based on the user's own logs.
    let starter = null;
    if (!recommendation || recommendation.basis !== 'logs') {
      const [st, goal, about] = await Promise.all([
        Settings.findOne({ user: req.session.userId }).select('onboarding restDaysPerWeek').lean(),
        Goal.findOne({ user: req.session.userId }).select('type').lean(),
        AboutYou.findOne({ user: req.session.userId }).select('goal').lean()
      ]);
      const ob = (st && st.onboarding) || {};
      if (ob.completedAt || absoluteLatest || goal) {
        starter = O.starterPlan({
          group: recommendation && recommendation.group,
          goalType: (recommendation && recommendation.ready && recommendation.goalType) || (goal && goal.type) || 'maintain',
          goalKey: about && about.goal,
          daysPerWeek: ob.daysPerWeek || (st && st.restDaysPerWeek != null ? 7 - st.restDaysPerWeek : null),
          sport: ob.sport || '',
          weightLbs: absoluteLatest ? absoluteLatest.weight : null,
          hasCalorieTarget: !!(recommendation && recommendation.ready)
        });
      }
    }

    res.json({
      starter,
      periodDays: days,
      latestWeight: absoluteLatest,
      periodAvg: avg,
      periodChange: change,
      weighInCount: weights.length,
      recommendation,
      todayTotals,
      today
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

module.exports = router;
