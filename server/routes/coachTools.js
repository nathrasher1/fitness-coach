// Coaching-tier features: Meal Plan Builder, Training Plan & Schedule Builder,
// client assignment (only to users who actively share with this coach), and PDF exports.
const express = require('express');
const User = require('../models/User');
const Share = require('../models/Share');
const Recipe = require('../models/Recipe');
const Routine = require('../models/Routine');
const MealPlan = require('../models/MealPlan');
const TrainingPlan = require('../models/TrainingPlan');
const { requireAuth } = require('../middleware/auth');
const { hasCoachingTier } = require('../services/access');
const { rateLimit } = require('../services/social');
const F = require('../services/family');
const { localToday } = require('../services/dates');
const serverToday = () => localToday(null);
const PDF = require('../services/pdfExport');

const router = express.Router();
router.use(requireAuth);
router.use(rateLimit({ name: 'coach-tools', windowMs: 60_000, max: 60 }));

const OID_RE = /^[a-f0-9]{24}$/i;
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SLOTS = new Set(['breakfast', 'lunch', 'dinner', 'snack', 'other']);

async function requireCoachingTier(req, res, next) {
  try {
    const user = await User.findById(req.session.userId).select('username coachingTier');
    if (!user || !hasCoachingTier(user)) {
      return res.status(403).json({
        error: 'Coaching tier access is required for plan builders.',
        code: 'coaching_tier_required'
      });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify coaching tier access' });
  }
}

// Coaches whose plans this client may currently see: they still share with that coach and the
// age rules still allow the pair (a teen only with a linked parent). Revoking the share, or
// unlinking a parent, removes access to the assigned plans.
async function activeCoachIdsFor(clientId, today) {
  const shares = await Share.find({ owner: clientId }).select('viewer').lean();
  const out = new Set();
  for (const s of shares) {
    if (s.viewer && (await F.canConnect(clientId, s.viewer, today))) out.add(String(s.viewer));
  }
  return out;
}

// Teen rules for assigned meal plans: no calorie / macro numbers (the app never shows teens a
// calorie target or deficit), and notes that read like cutting or calorie-target advice are hidden.
const CUTTING_RE = /\b(cut|cuts|cutting|deficit|calor\w*|kcal|lose weight|weight loss|fat loss|lose fat|shred\w*|slim\w*|lean out)\b|\b\d{3,4}\s*(cal|calories|kcal)\b/i;

function teenSafeText(t) {
  const s = String(t || '');
  return CUTTING_RE.test(s) ? '' : s;
}

function teenSafeMealPlan(plan) {
  const p = { ...plan, teenSafe: true, notes: teenSafeText(plan.notes) };
  p.days = (plan.days || []).map((d) => ({
    ...d,
    meals: (d.meals || []).map((m) => ({ ...m, calories: null, protein: null, carbs: null, fat: null, instructions: teenSafeText(m.instructions) }))
  }));
  return p;
}

async function clientIsTeen(clientId, today) {
  if (!clientId) return false;
  return (await F.groupOf(clientId, today)) === 'teen';
}

async function verifyClientAssignment(coachId, clientId) {
  if (!clientId) return null;
  if (!OID_RE.test(String(clientId))) {
    const e = new Error('Invalid client id');
    e.status = 400;
    throw e;
  }
  const share = await Share.findOne({ owner: clientId, viewer: coachId }).select('_id').lean();
  const allowed = share && (await F.canConnect(clientId, coachId, serverToday()));
  if (!share || !allowed) {
    const e = new Error('You can only assign plans to clients who share with you.');
    e.status = 403;
    throw e;
  }
  return clientId;
}

// Blank / missing numbers stay null ("not entered") instead of becoming 0.
function optNum(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
}

function cleanMealPlanBody(b) {
  const title = String(b.title || '').trim().slice(0, 120);
  if (!title) { const e = new Error('Plan title is required'); e.status = 400; throw e; }
  const notes = String(b.notes || '').trim().slice(0, 1000);
  const rawDays = Array.isArray(b.days) ? b.days.slice(0, 7) : [];
  const days = rawDays.map((d, idx) => {
    const dayIndex = Number.isInteger(d.dayIndex) && d.dayIndex >= 0 && d.dayIndex <= 6 ? d.dayIndex : idx;
    const label = String(d.label || '').trim().slice(0, 40);
    const meals = (Array.isArray(d.meals) ? d.meals.slice(0, 12) : []).map((m) => ({
      slot: SLOTS.has(m.slot) ? m.slot : 'lunch',
      recipe: OID_RE.test(String(m.recipe || '')) ? m.recipe : null,
      title: String(m.title || 'Meal').trim().slice(0, 120) || 'Meal',
      servings: Math.max(0.25, Math.min(50, Number(m.servings) || 1)),
      calories: optNum(m.calories),
      protein: optNum(m.protein),
      carbs: optNum(m.carbs),
      fat: optNum(m.fat),
      ingredients: (Array.isArray(m.ingredients) ? m.ingredients.slice(0, 40) : [])
        .map((i) => ({
          name: String(i.name || '').trim().slice(0, 120),
          amount: Math.max(0, Number(i.amount) || 0),
          unit: String(i.unit || '').trim().slice(0, 32)
        }))
        .filter((i) => i.name),
      instructions: String(m.instructions || '').trim().slice(0, 2000)
    }));
    return { dayIndex, label, meals };
  });
  return { title, notes, days };
}

function cleanTrainingPlanBody(b) {
  const title = String(b.title || '').trim().slice(0, 120);
  if (!title) { const e = new Error('Plan title is required'); e.status = 400; throw e; }
  const goal = String(b.goal || '').trim().slice(0, 80);
  const weeks = Math.max(1, Math.min(52, parseInt(b.weeks, 10) || 4));
  const notes = String(b.notes || '').trim().slice(0, 1000);
  const rawSched = Array.isArray(b.schedule) ? b.schedule.slice(0, 7) : [];
  const schedule = rawSched.map((d, idx) => {
    const routine = OID_RE.test(String(d.routine || '')) ? d.routine : null;
    const workoutTitle = String(d.workoutTitle || '').trim().slice(0, 120);
    const focus = String(d.focus || '').trim().slice(0, 80);
    const exercises = (Array.isArray(d.exercises) ? d.exercises.slice(0, 30) : [])
      .map((ex) => ({
        name: String(ex.name || '').trim().slice(0, 120),
        sets: Math.max(1, Math.min(20, parseInt(ex.sets, 10) || 3)),
        reps: String(ex.reps || '8-10').trim().slice(0, 32),
        load: String(ex.load || '').trim().slice(0, 48),
        restSec: Math.max(0, Math.min(900, parseInt(ex.restSec, 10) || 90)),
        notes: String(ex.notes || '').trim().slice(0, 300)
      }))
      .filter((ex) => ex.name);
    // A day with nothing entered is a rest day, even if "Rest day" was left unchecked.
    const empty = !routine && !workoutTitle && !focus && !exercises.length;
    return {
      dayOfWeek: Number.isInteger(d.dayOfWeek) && d.dayOfWeek >= 0 && d.dayOfWeek <= 6 ? d.dayOfWeek : idx,
      label: String(d.label || '').trim().slice(0, 40),
      restDay: !!d.restDay || empty,
      routine,
      workoutTitle: !!d.restDay ? '' : workoutTitle,
      focus: !!d.restDay ? '' : focus,
      exercises: !!d.restDay ? [] : exercises
    };
  });
  // Always store a full Mon-Sun week so missing days show as rest too.
  const byDow = new Map();
  for (const day of schedule) if (!byDow.has(day.dayOfWeek)) byDow.set(day.dayOfWeek, day);
  const fullWeek = [];
  for (let i = 0; i < 7; i++) {
    fullWeek.push(byDow.get(i) || { dayOfWeek: i, label: DAY_LABELS[i], restDay: true, routine: null, workoutTitle: '', focus: '', exercises: [] });
  }
  return { title, goal, weeks, notes, schedule: fullWeek };
}

// GET /api/coach-tools/assigned – plans assigned to the current user by a coach (read-only for clients).
router.get('/assigned', async (req, res) => {
  try {
    const uid = req.session.userId;
    const today = localToday(req);
    const active = await activeCoachIdsFor(uid, today);
    const coachOf = (p) => String((p.user && p.user._id) || p.user || '');
    let [mealPlans, trainingPlans] = await Promise.all([
      MealPlan.find({ client: uid }).populate('user', 'username displayName').sort({ updatedAt: -1 }).lean(),
      TrainingPlan.find({ client: uid }).populate('user', 'username displayName').sort({ updatedAt: -1 }).lean()
    ]);
    mealPlans = mealPlans.filter((p) => active.has(coachOf(p)));
    trainingPlans = trainingPlans.filter((p) => active.has(coachOf(p)));
    const teen = await clientIsTeen(uid, today);
    if (teen) mealPlans = mealPlans.map(teenSafeMealPlan);
    res.json({ mealPlans, trainingPlans, teenSafe: teen });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load assigned plans' });
  }
});

// GET /api/coach-tools/sources – clients sharing with coach, plus coach's recipes and routines.
router.get('/sources', requireCoachingTier, async (req, res) => {
  try {
    const uid = req.session.userId;
    const [shares, recipes, routines] = await Promise.all([
      Share.find({ viewer: uid }).populate('owner', 'username displayName').lean(),
      Recipe.find({ user: uid }).sort({ updatedAt: -1 }).limit(100).lean(),
      Routine.find({ user: uid }).sort({ updatedAt: -1 }).limit(100).lean()
    ]);
    const clients = shares
      .filter((s) => s.owner)
      .map((s) => ({ id: String(s.owner._id), username: s.owner.username, displayName: s.owner.displayName || s.owner.username }));
    res.json({ clients, recipes, routines });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load coach sources' });
  }
});

// ---- Meal Plans ----
router.get('/meal-plans', requireCoachingTier, async (req, res) => {
  try {
    const plans = await MealPlan.find({ user: req.session.userId })
      .populate('client', 'username displayName')
      .sort({ updatedAt: -1 })
      .lean();
    res.json({ plans });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load meal plans' });
  }
});

router.post('/meal-plans', requireCoachingTier, async (req, res) => {
  try {
    const clean = cleanMealPlanBody(req.body || {});
    const client = await verifyClientAssignment(req.session.userId, req.body && req.body.client);
    const plan = await MealPlan.create({ user: req.session.userId, client, ...clean });
    res.status(201).json({ plan });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to save meal plan' });
  }
});

router.put('/meal-plans/:id', requireCoachingTier, async (req, res) => {
  try {
    if (!OID_RE.test(req.params.id)) return res.status(404).json({ error: 'Not found' });
    const clean = cleanMealPlanBody(req.body || {});
    const client = await verifyClientAssignment(req.session.userId, req.body && req.body.client);
    const plan = await MealPlan.findOneAndUpdate(
      { _id: req.params.id, user: req.session.userId },
      { $set: { ...clean, client, updatedAt: new Date() } },
      { new: true }
    );
    if (!plan) return res.status(404).json({ error: 'Meal plan not found' });
    res.json({ plan });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to update meal plan' });
  }
});

router.delete('/meal-plans/:id', requireCoachingTier, async (req, res) => {
  try {
    if (!OID_RE.test(req.params.id)) return res.status(404).json({ error: 'Not found' });
    const r = await MealPlan.deleteOne({ _id: req.params.id, user: req.session.userId });
    if (!r.deletedCount) return res.status(404).json({ error: 'Meal plan not found' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete meal plan' });
  }
});

// Printable PDFs (accessible to the coach who created the plan OR the assigned client).
async function loadAccessibleMealPlan(req, res) {
  if (!OID_RE.test(req.params.id)) { res.status(404).json({ error: 'Not found' }); return null; }
  const plan = await MealPlan.findById(req.params.id).lean();
  if (!plan) { res.status(404).json({ error: 'Meal plan not found' }); return null; }
  const uid = String(req.session.userId);
  const isCoach = String(plan.user) === uid;
  const isClient = plan.client && String(plan.client) === uid;
  if (!isCoach && !isClient) { res.status(403).json({ error: 'Forbidden' }); return null; }
  if (isClient && !isCoach) {
    const active = await activeCoachIdsFor(uid, localToday(req));
    if (!active.has(String(plan.user))) { res.status(403).json({ error: 'This plan is no longer shared with you.' }); return null; }
  }
  if (isCoach) {
    const u = await User.findById(uid).select('username coachingTier');
    if (!hasCoachingTier(u)) { res.status(403).json({ error: 'Coaching tier required' }); return null; }
  }
  plan._teenSafe = await clientIsTeen(plan.client, localToday(req));
  return plan;
}

function safeSlug(s) {
  return String(s || 'meal-plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'meal-plan';
}

router.get('/meal-plans/:id/shopping-list.pdf', async (req, res) => {
  try {
    const plan = await loadAccessibleMealPlan(req, res);
    if (!plan) return;
    const buf = PDF.buildShoppingListPdf(plan._teenSafe ? { ...plan, notes: teenSafeText(plan.notes) } : plan);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${safeSlug(plan.title)}-shopping-list.pdf"`,
      'Cache-Control': 'no-store'
    });
    res.send(buf);
  } catch (err) {
    console.error('Shopping list PDF error:', err && err.message);
    res.status(500).json({ error: 'Failed to generate shopping list PDF' });
  }
});

router.get('/meal-plans/:id/recipe-cards.pdf', async (req, res) => {
  try {
    const plan = await loadAccessibleMealPlan(req, res);
    if (!plan) return;
    const buf = PDF.buildRecipeCardsPdf(plan._teenSafe ? teenSafeMealPlan(plan) : plan, { teenSafe: !!plan._teenSafe });
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${safeSlug(plan.title)}-recipe-cards.pdf"`,
      'Cache-Control': 'no-store'
    });
    res.send(buf);
  } catch (err) {
    console.error('Recipe cards PDF error:', err && err.message);
    res.status(500).json({ error: 'Failed to generate recipe cards PDF' });
  }
});

// ---- Training Plans ----
router.get('/training-plans', requireCoachingTier, async (req, res) => {
  try {
    const plans = await TrainingPlan.find({ user: req.session.userId })
      .populate('client', 'username displayName')
      .sort({ updatedAt: -1 })
      .lean();
    res.json({ plans });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load training plans' });
  }
});

router.post('/training-plans', requireCoachingTier, async (req, res) => {
  try {
    const clean = cleanTrainingPlanBody(req.body || {});
    const client = await verifyClientAssignment(req.session.userId, req.body && req.body.client);
    const plan = await TrainingPlan.create({ user: req.session.userId, client, ...clean });
    res.status(201).json({ plan });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to save training plan' });
  }
});

router.put('/training-plans/:id', requireCoachingTier, async (req, res) => {
  try {
    if (!OID_RE.test(req.params.id)) return res.status(404).json({ error: 'Not found' });
    const clean = cleanTrainingPlanBody(req.body || {});
    const client = await verifyClientAssignment(req.session.userId, req.body && req.body.client);
    const plan = await TrainingPlan.findOneAndUpdate(
      { _id: req.params.id, user: req.session.userId },
      { $set: { ...clean, client, updatedAt: new Date() } },
      { new: true }
    );
    if (!plan) return res.status(404).json({ error: 'Training plan not found' });
    res.json({ plan });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to update training plan' });
  }
});

router.delete('/training-plans/:id', requireCoachingTier, async (req, res) => {
  try {
    if (!OID_RE.test(req.params.id)) return res.status(404).json({ error: 'Not found' });
    const r = await TrainingPlan.deleteOne({ _id: req.params.id, user: req.session.userId });
    if (!r.deletedCount) return res.status(404).json({ error: 'Training plan not found' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete training plan' });
  }
});

module.exports = router;
