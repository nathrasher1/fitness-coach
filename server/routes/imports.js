const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { rateLimit } = require('../services/social');
const I = require('../services/imports');

const router = express.Router();
router.use(requireAuth);
const importLimit = rateLimit({ name: 'imports', windowMs: 10 * 60_000, max: 40 });

router.post('/preview', importLimit, async (req, res) => {
  try {
    const out = await I.previewImport(req.session.userId, req.body || {});
    res.json(out);
  } catch (err) {
    console.error('Import preview error:', err && err.message);
    res.status(400).json({ error: 'Could not parse import file' });
  }
});

router.post('/commit', importLimit, async (req, res) => {
  try {
    const out = await I.commitImport(req.session.userId, req.body || {});
    res.json(out);
  } catch (err) {
    console.error('Import commit error:', err && err.message);
    res.status(400).json({ error: 'Failed to import data' });
  }
});

module.exports = router;
