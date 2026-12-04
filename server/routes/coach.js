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

// Only GET exists: the coach view can't change anything.
router.all('/', (req, res) => res.status(405).set('Allow', 'GET').json({ error: 'Read-only' }));

module.exports = router;
