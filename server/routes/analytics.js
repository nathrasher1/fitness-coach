const express = require('express');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { isOwnerUser } = require('../services/access');
const { localToday } = require('../services/dates');
const { rateLimit } = require('../services/social');
const AN = require('../services/analytics');

const router = express.Router();
router.use(requireAuth);
router.use(rateLimit({ name: 'analytics', windowMs: 60_000, max: 30 }));

async function requireOwner(req, res, next) {
  try {
    const user = await User.findById(req.session.userId).select('username role');
    if (!user || !isOwnerUser(user)) {
      return res.status(403).json({ error: 'Owner analytics access is not enabled for this account.' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify owner access' });
  }
}

router.get('/overview', requireOwner, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await AN.buildOverview(localToday(req)));
  } catch (err) {
    console.error('Analytics overview error:', err && err.message);
    res.status(500).json({ error: 'Failed to load analytics' });
  }
});

module.exports = router;
