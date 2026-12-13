// Small, dependency-free hardening: baseline security headers, a cheap /healthz for Render, and
// a per-IP login throttle. Kept in its own file so other work on server/index.js stays conflict-free.
const mongoose = require('mongoose');

// Baseline response headers. (No CSP yet: the client uses inline scripts/styles; see docs/SECURITY.md.)
function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
}

// GET /healthz: 200 only when MongoDB answers a ping. Never touches user data and needs no login.
function makeHealthz({ conn = () => mongoose.connection, timeoutMs = 4000 } = {}) {
  return async function healthz(req, res) {
    res.set('Cache-Control', 'no-store');
    try {
      const c = conn();
      if (!c || c.readyState !== 1 || !c.db) return res.status(503).json({ ok: false, db: false });
      await Promise.race([
        c.db.admin().ping(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('ping timeout')), timeoutMs).unref()),
      ]);
      return res.json({ ok: true, db: true });
    } catch (e) {
      return res.status(503).json({ ok: false, db: false });
    }
  };
}

// Sign-in attempts per IP (in memory, per instance): 20 per 15 minutes.
function makeLoginLimit({ windowMs = 15 * 60_000, max = 20 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const arr = (hits.get(req.ip) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) {
      res.set('Retry-After', String(Math.ceil((windowMs - (now - arr[0])) / 1000)));
      return res.status(429).json({ error: 'Too many sign-in attempts. Try again in a few minutes.' });
    }
    arr.push(now); hits.set(req.ip, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
    next();
  };
}

module.exports = { securityHeaders, makeHealthz, healthz: makeHealthz(), makeLoginLimit, loginLimit: makeLoginLimit() };
