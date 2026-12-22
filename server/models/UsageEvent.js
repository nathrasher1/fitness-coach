const mongoose = require('mongoose');

// First-party, privacy-respecting daily feature usage counters (no third-party trackers, no PII).
// Swept automatically on account deletion via the 'user' path.
const usageEventSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  feature: { type: String, required: true, maxlength: 48 },
  day: { type: String, required: true }, // YYYY-MM-DD
  count: { type: Number, default: 1, min: 1 },
  updatedAt: { type: Date, default: Date.now }
});

usageEventSchema.index({ user: 1, feature: 1, day: 1 }, { unique: true });
usageEventSchema.index({ day: -1, feature: 1 });

module.exports = mongoose.model('UsageEvent', usageEventSchema);
