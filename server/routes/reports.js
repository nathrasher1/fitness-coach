// GET /api/reports/week?offset=0 – the "This week" progress report (services/weeklyReport.js).
// offset: 0 = this week, -1 = last week, … (up to a year back). Read-only.
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { localToday } = require('../services/dates');
const W = require('../services/weeklyReport');
const F = require('../services/family');

const router = express.Router();
router.use(requireAuth);

router.get('/week', async (req, res) => {
  try {
    const today = localToday(req);
    const offset = Math.max(-52, Math.min(0, parseInt(req.query.offset, 10) || 0));
    const group = await F.groupOf(req.session.userId, today).catch(() => 'adult');
    const report = await W.weeklyReport(req.session.userId, today, { offset, teen: group !== 'adult' });
    res.set('Cache-Control', 'no-store');
    res.json(report);
  } catch (err) {
    console.error('Weekly report error:', err && err.message);
    res.status(500).json({ error: 'Failed to load your weekly report' });
  }
});

module.exports = router;
