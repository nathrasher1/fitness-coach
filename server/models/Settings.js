const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  unit: { type: String, enum: ['lbs', 'kg'], default: 'lbs' },
  foodWeightUnit: { type: String, enum: ['g', 'oz'], default: 'g' },
  calAvgDays: { type: Number, enum: [7, 14, 30], default: 14 },
  lengthUnit: { type: String, enum: ['cm', 'in'], default: 'in' },
  theme: { type: String, default: 'sage' },
  trainingFocus: [{ type: String }],
  // Optional secondary training goal (power | strength | hypertrophy | endurance), null = none.
  // Main lifts follow the main goal (trainingFocus[0]); accessories follow this one.
  // See MAIN_LIFTS / liftRole in client/lib/progression.js. Never equal to the main goal.
  secondaryGoal: { type: String, default: null },
  interests: [{ type: String }],
  // Per-exercise rest timer in seconds, keyed by exercise id (or name for custom entries)
  restTimers: { type: Map, of: Number, default: undefined },
  // Per-user exercise order (names) for suggested program days, keyed by planDay ("programId:Day name")
  programOrders: { type: Map, of: [String], default: undefined },
  // Streak schedule. trainingDays: weekdays 0 (Sun) .. 6 (Sat); empty = any days.
  trainingDays: { type: [Number], default: undefined },
  // Planned rest days per week when no weekdays are chosen; null = from your program (or 3).
  restDaysPerWeek: { type: Number, min: 0, max: 6, default: null },
  // Unplanned "Take a rest day" skips allowed per week without breaking the streak.
  restSkipsPerWeek: { type: Number, min: 0, max: 2, default: 1 },
  // Flex / holiday days: monthly cap and adult-only surrounding-day buffer (off by default).
  flexDaysPerMonth: { type: Number, min: 0, max: 10, default: 4 },
  flexBufferOptIn: { type: Boolean, default: false },
  // Per-user flex estimate correction from weigh-in calibration (bounded 0.7–1.4).
  flexCorrection: { type: Number, min: 0.7, max: 1.4, default: 1 },
  // Recurring practice weekdays (0=Sun..6=Sat); empty = none. Acts like planned training days for streaks.
  practiceDays: { type: [Number], default: undefined },
  // Active workout plan shown on the Home screen (program catalog id or saved Routine id).
  activeRoutine: {
    kind: { type: String, enum: ['program', 'routine'] },
    id: { type: String, maxlength: 80 },
    name: { type: String, maxlength: 120 },
    daysPerWeek: { type: Number, min: 1, max: 7 },
    setAt: { type: Date }
  },
  // Suggested-programs filter: exact days/week (2–4 in the current catalog). null/undefined = any.
  suggestedDaysPerWeek: { type: Number, min: 2, max: 4, default: null },
  // Day-one setup (goal, training days, sport, weight). Only these answers; goal and
  // weight live in their usual places (AboutYou / Goal / Weight).
  onboarding: {
    daysPerWeek: { type: Number, min: 1, max: 7 },
    sport: { type: String, maxlength: 60 },
    completedAt: { type: Date },
    skippedAt: { type: Date }
  },
  // First day of the week for the weekly report: 0 = Sunday … 6 = Saturday (default Monday).
  weekStartsOn: { type: Number, min: 0, max: 6, default: 1 },
  favoriteFoodIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Food' }],
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Settings', settingsSchema);
