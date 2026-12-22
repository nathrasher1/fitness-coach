require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const { createCors } = require('./middleware/cors');
const security = require('./middleware/security');
const mongoose = require('mongoose');

const authRoutes = require('./routes/auth');
const weightRoutes = require('./routes/weights');
const calorieRoutes = require('./routes/calories');
const goalRoutes = require('./routes/goals');
const settingsRoutes = require('./routes/settings');
const foodRoutes = require('./routes/foods');
const foodLogRoutes = require('./routes/foodLogs');
const dashboardRoutes = require('./routes/dashboard');
const bodyMetricRoutes = require('./routes/bodyMetrics');
const workoutRoutes = require('./routes/workouts');
const shareRoutes = require('./routes/shares');
const recipeRoutes = require('./routes/recipes');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/fitness-coach';

// Render (and similar hosts) terminate HTTPS at the proxy.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(security.securityHeaders);

// A real secret is required in production (the dev fallback is only for local use).
const SESSION_SECRET = process.env.SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev-secret-change-me');
if (!SESSION_SECRET) { console.error('SESSION_SECRET must be set in production'); process.exit(1); }

// ---------- Middleware ----------
// CORS: only the app's own origin (+ ALLOWED_ORIGINS, + localhost outside production).
app.use(createCors());
app.use(express.json({ limit: '8mb' }));

// ---------- Static frontend (before sessions, so the shell loads without the database) ----------
// HTML and the service worker are revalidated on every load; other files use the default ETag flow.
const CLIENT_DIR = path.join(__dirname, '../client');
app.use(express.static(CLIENT_DIR, {
  setHeaders(res, filePath) {
    if (/\.html$|[\\/]sw\.js$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
  }
}));

// ---------- Cold start ----------
// The free Render instance sleeps when idle. The server starts listening right away and
// answers API calls with 503 + code "waking" until MongoDB is connected, so the client can
// show "Waking up the server…" and retry instead of hanging.
const W = require('./middleware/waking');
// Render health check: 200 only while MongoDB answers a ping.
app.get('/healthz', security.healthz);
app.get('/api/ping', (req, res) => { res.set('Cache-Control', 'no-store'); res.json({ ok: true, ready: W.dbReady() }); });
app.use('/api', W.wakingGate);
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: MONGODB_URI,
    ttl: 60 * 60 * 24 * 14 // 14 days
  }),
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 * 14,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));

// ---------- API routes ----------
app.use('/api/auth', authRoutes);
app.use('/api/account', require('./routes/account'));
// Everything below needs a date of birth + email on file and an unlocked account.
app.use('/api', require('./middleware/account').accountGate);
app.use('/api', require('./services/analytics').trackUsageMiddleware);
app.use('/api/weights', weightRoutes);
app.use('/api/calories', calorieRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/foods', foodRoutes);
app.use('/api/food-logs', foodLogRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/body-metrics', bodyMetricRoutes);
app.use('/api/workouts', workoutRoutes);
app.use('/api/shares', shareRoutes);
app.use('/api/recipes', recipeRoutes);
app.use('/api/profile', require('./routes/profile'));
app.use('/api/social', require('./routes/social'));
app.use('/api/shared', require('./routes/shared'));
app.use('/api/comments', require('./routes/comments'));
app.use('/api/family', require('./routes/family'));
app.use('/api/streak', require('./routes/streak'));
app.use('/api/about-you', require('./routes/aboutYou'));
app.use('/api/health', require('./routes/health'));
app.use('/api/flex-days', require('./routes/flexDays'));
app.use('/api/sport-sessions', require('./routes/sportSessions'));
app.use('/api/events', require('./routes/events'));
app.use('/api/readiness', require('./routes/readiness'));
app.use('/api/onboarding', require('./routes/onboarding'));
app.use('/api/coach', require('./routes/coach'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/imports', require('./routes/imports'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/coach-tools', require('./routes/coachTools'));

// Unknown API paths are JSON 404s, not the HTML shell.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// SPA fallback
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(CLIENT_DIR, 'index.html'));
});

// ---------- Start ----------
async function start() {
  // Listen first: the static shell and /api/ping work while the database connects.
  app.listen(PORT, () => {
    console.log(`Fitness Coach running at http://localhost:${PORT}`);
  });
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');
    // Add any new built-in foods (insert-only; existing foods and logs are never changed).
    require('./services/foodCatalog').ensureBuiltInFoods()
      .then((r) => console.log(`Built-in foods: ${r.added} added (${r.total} in catalog)`))
      .catch((e) => console.error('Built-in food sync failed:', e.message));
    // Insert-only: adds new system exercises (e.g. the machine catalog) without editing existing ones.
    require('./services/exerciseCatalog').ensureBuiltInExercises()
      .then((r) => console.log(`Built-in exercises: ${r.added} added (${r.total} in catalog)`))
      .catch((e) => console.error('Built-in exercise sync failed:', e.message));
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
