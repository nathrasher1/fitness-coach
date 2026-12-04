// While MongoDB is still connecting (cold start), API calls get a quick 503 the
// client understands, instead of waiting on a request that can't be served yet.
const mongoose = require('mongoose');

const dbReady = (conn = mongoose.connection) => !!conn && conn.readyState === 1;

function makeWakingGate(isReady = dbReady) {
  return function wakingGate(req, res, next) {
    if (isReady()) return next();
    res.set('Retry-After', '3');
    res.set('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'The server is waking up. Trying again…', code: 'waking' });
  };
}

module.exports = { dbReady, makeWakingGate, wakingGate: makeWakingGate() };
