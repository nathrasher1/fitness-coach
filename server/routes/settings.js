const express = require('express');
const Settings = require('../models/Settings');
const { requireAuth } = require('../middleware/auth');
const P = require('../../client/lib/progression');

const router = express.Router();
router.use(requireAuth);

// GET /api/settings
router.get('/', async (req, res) => {
  try {
    let settings = await Settings.findOne({ user: req.session.userId });
    if (!settings) {
      settings = await Settings.create({ user: req.session.userId });
    }
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

// PUT /api/settings
router.put('/', async (req, res) => {
  try {
    const { unit, foodWeightUnit, calAvgDays, interests, lengthUnit, trainingFocus, theme, secondaryGoal } = req.body;
    const update = {
      unit: unit || 'lbs',
      foodWeightUnit: foodWeightUnit === 'oz' ? 'oz' : 'g',
      calAvgDays: calAvgDays || 14,
      lengthUnit: lengthUnit === 'cm' ? 'cm' : 'in',
      theme: theme || 'sage',
      updatedAt: new Date()
    };
    if (Array.isArray(interests)) {
      update.interests = [...new Set(interests.map((s) => String(s).trim().slice(0, 60)).filter(Boolean))].slice(0, 150);
    }
    if (Array.isArray(trainingFocus)) {
      update.trainingFocus = trainingFocus.map((s) => String(s).trim()).filter(Boolean);
    }
    // Secondary goal: optional, must be a known goal and differ from the main goal.
    // Sent as '' / null / 'none' to clear. Cleared automatically if it now matches the main goal.
    if (secondaryGoal !== undefined || update.trainingFocus) {
      const current = await Settings.findOne({ user: req.session.userId }).select('trainingFocus secondaryGoal').lean();
      const main = P.goalFromSettings({ trainingFocus: update.trainingFocus || (current && current.trainingFocus) || [] });
      const wanted = secondaryGoal !== undefined ? P.normalizeTrainingGoal(secondaryGoal) : P.normalizeTrainingGoal(current && current.secondaryGoal);
      if (secondaryGoal !== undefined && secondaryGoal && String(secondaryGoal).toLowerCase() !== 'none' && !wanted) {
        return res.status(400).json({ error: 'Unknown secondary goal' });
      }
      if (secondaryGoal !== undefined && wanted && main && wanted === main) {
        return res.status(400).json({ error: 'Secondary goal must be different from your main goal' });
      }
      update.secondaryGoal = wanted && main && wanted !== main ? wanted : null;
    }
    const settings = await Settings.findOneAndUpdate(
      { user: req.session.userId },
      update,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// PUT /api/settings/week-start { weekStartsOn: 0-6 } – first day of the week for the weekly report
router.put('/week-start', async (req, res) => {
  try {
    const v = Number(req.body && req.body.weekStartsOn);
    if (!(Number.isInteger(v) && v >= 0 && v <= 6)) return res.status(400).json({ error: 'weekStartsOn must be 0 (Sunday) to 6 (Saturday)' });
    const settings = await Settings.findOneAndUpdate(
      { user: req.session.userId },
      { $set: { weekStartsOn: v, updatedAt: new Date() } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ weekStartsOn: settings.weekStartsOn });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save week start' });
  }
});

// PUT /api/settings/rest-timer { key, seconds } – remember the rest timer for one exercise
router.put('/rest-timer', async (req, res) => {
  try {
    const key = String(req.body.key || '').trim().slice(0, 120);
    const seconds = Math.round(Number(req.body.seconds));
    if (!key || /[.$]/.test(key)) return res.status(400).json({ error: 'valid key required' });
    if (!(seconds >= 0 && seconds <= 900)) return res.status(400).json({ error: 'seconds must be 0–900' });
    const settings = await Settings.findOneAndUpdate(
      { user: req.session.userId },
      { $set: { [`restTimers.${key}`]: seconds, updatedAt: new Date() } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ key, seconds, restTimers: settings.restTimers });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save rest timer' });
  }
});

module.exports = router;
