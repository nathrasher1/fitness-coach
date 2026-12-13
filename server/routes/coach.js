// GET /api/coach – read-only summaries of everyone who shares with me (see services/coach.js).
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { localToday } = require('../services/dates');
const S = require('../services/social');
const C = require('../services/coach');

const router = express.Router();
router.use(requireAuth);
router.use(S.rateLimit({ name: 'coach', windowMs: 60_000, max: 30 }));

router.get('/', async (req, res) => {
  try {
    const today = localToday(req);
    const clients = await C.coachView(req.session.userId, today);
    res.set('Cache-Control', 'no-store');
    res.json({ today, windowDays: C.WINDOW_DAYS, clients });
  } catch (err) {
    console.error('Coach view error:', err && err.message);
    res.status(500).json({ error: 'Failed to load your clients' });
  }
});

// GET /api/coach/:userId/week?offset=0 – one person's weekly report, read-only, limited to
// the sections their share allows (services/coach.js reportSections).
router.get('/:userId/week', async (req, res) => {
  try {
    if (!/^[a-f0-9]{24}$/i.test(String(req.params.userId))) return res.status(404).json({ error: 'Not found' });
    const offset = Math.max(-52, Math.min(0, parseInt(req.query.offset, 10) || 0));
    const out = await C.coachWeek(req.session.userId, req.params.userId, localToday(req), { offset });
    res.set('Cache-Control', 'no-store');
    if (!out) return res.status(404).json({ error: 'Not shared with you' });
    res.json(out);
  } catch (err) {
    console.error('Coach week error:', err && err.message);
    res.status(500).json({ error: 'Failed to load this report' });
  }
});
router.all('/:userId/week', (req, res) => res.status(405).set('Allow', 'GET').json({ error: 'Read-only' }));

// Only GET exists: the coach view can't change anything.
router.all('/', (req, res) => res.status(405).set('Allow', 'GET').json({ error: 'Read-only' }));

module.exports = router;
