// Day-one setup. GET /api/onboarding (status), POST /api/onboarding (save), POST /api/onboarding/skip.
// Mounted after the account gate. Only touches the signed-in user's own documents.
const express = require('express');
const AboutYou = require('../models/AboutYou');
const Goal = require('../models/Goal');
const Settings = require('../models/Settings');
const User = require('../models/User');
const Weight = require('../models/Weight');
const { requireAuth } = require('../middleware/auth');
const { localToday } = require('../services/dates');
const { userGroup } = require('../services/age');
const O = require('../services/onboarding');
const P = require('../../client/lib/progression');

const router = express.Router();
router.use(requireAuth);

async function groupOf(req) {
  const user = await User.findById(req.session.userId).select('+dob accountLocked heightCm');
  return { group: userGroup(user, localToday(req)), user };
}

async function status(req) {
  const me = req.session.userId;
  const today = localToday(req);
  const [{ group, user }, settings, goal, about, latest] = await Promise.all([
    groupOf(req),
    Settings.findOne({ user: me }).lean(),
    Goal.findOne({ user: me }).lean(),
    AboutYou.findOne({ user: me }).select('goal heightCm').lean(),
    Weight.findOne({ user: me, date: { $lte: today } }).sort({ date: -1 }).select('date weight -_id').lean()
  ]);
  const ob = (settings && settings.onboarding) || {};
  const hasSchedule = !!(ob.daysPerWeek || (settings && ((settings.trainingDays && settings.trainingDays.length) || settings.restDaysPerWeek != null)));
  const missing = O.missingFields({ hasWeight: !!latest, hasGoal: !!(goal || (about && about.goal)), hasSchedule });
  const done = !!(ob.completedAt || ob.skippedAt);
  return {
    needed: !done && missing.length > 0,
    missing,
    done,
    group,
    goals: O.goalOptions(group),
    values: {
      goal: (about && about.goal) || '',
      daysPerWeek: ob.daysPerWeek || (settings && settings.restDaysPerWeek != null ? 7 - settings.restDaysPerWeek : null),
      sport: ob.sport || '',
      trainingGoal: P.goalFromSettings(settings) || '',
      secondaryGoal: P.secondaryFromSettings(settings) || '',
      weightLbs: latest ? latest.weight : null,
      heightCm: (about && about.heightCm) || (user && user.heightCm) || null
    }
  };
}

router.get('/', async (req, res) => {
  try { res.json(await status(req)); } catch (err) { console.error(err); res.status(500).json({ error: 'Failed to load setup' }); }
});

router.post('/', async (req, res) => {
  try {
    const me = req.session.userId;
    const today = localToday(req);
    const { group } = await groupOf(req);
    const v = O.normalize(req.body, group);
    if (v.error) return res.status(400).json({ error: v.error });

    const aySet = { updatedAt: new Date() };
    if (v.goal) aySet.goal = v.goal;
    if (v.heightCm) aySet.heightCm = v.heightCm;
    if (v.goal || v.heightCm) await AboutYou.findOneAndUpdate({ user: me }, { $set: aySet }, { upsert: true, setDefaultsOnInsert: true });
    if (v.heightCm) await User.updateOne({ _id: me }, { $set: { heightCm: v.heightCm } });
    if (v.weightLbs) await Weight.findOneAndUpdate({ user: me, date: today }, { $set: { weight: v.weightLbs }, $setOnInsert: { note: '' } }, { upsert: true, setDefaultsOnInsert: true });
    if (v.goalType) {
      // Same rule as About you: set the goal type only if there is no real goal yet.
      const existing = await Goal.findOne({ user: me });
      if (!existing) await Goal.create({ user: me, type: v.goalType, startWeight: v.weightLbs || undefined });
      else if (existing.type === 'maintain' && !existing.amountLbs && !existing.targetDate && v.goalType !== 'maintain') {
        existing.type = v.goalType; existing.updatedAt = new Date(); await existing.save();
      }
    }

    const settings = (await Settings.findOne({ user: me })) || new Settings({ user: me });
    const ob = settings.onboarding || {};
    if (v.daysPerWeek) {
      ob.daysPerWeek = v.daysPerWeek;
      // Feed the streak schedule only when the user hasn't chosen one yet.
      const hasWeekdays = settings.trainingDays && settings.trainingDays.length;
      if (!hasWeekdays && settings.restDaysPerWeek == null) settings.restDaysPerWeek = Math.max(0, Math.min(6, 7 - v.daysPerWeek));
    }
    if (v.trainingGoal != null) settings.trainingFocus = v.trainingGoal ? [v.trainingGoal] : [];
    if (v.secondaryGoal !== undefined) settings.secondaryGoal = v.secondaryGoal;
    if (v.sport != null) {
      ob.sport = v.sport;
      if (v.sport) {
        const interests = settings.interests || [];
        if (!interests.some((i) => String(i).toLowerCase() === v.sport.toLowerCase())) settings.interests = [...interests, v.sport].slice(0, 150);
      }
    }
    ob.completedAt = new Date();
    settings.onboarding = ob;
    settings.updatedAt = new Date();
    await settings.save();
    res.json(await status(req));
  } catch (err) {
    console.error('Onboarding save error:', err && err.message);
    res.status(500).json({ error: 'Failed to save your setup' });
  }
});

router.post('/skip', async (req, res) => {
  try {
    await Settings.findOneAndUpdate({ user: req.session.userId }, { $set: { 'onboarding.skippedAt': new Date() } }, { upsert: true, setDefaultsOnInsert: true });
    res.json(await status(req));
  } catch (err) { res.status(500).json({ error: 'Failed to skip setup' }); }
});

module.exports = router;
