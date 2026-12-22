const mongoose = require('mongoose');

const planExerciseSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  sets: { type: Number, default: 3, min: 1, max: 20 },
  reps: { type: String, default: '8-10', trim: true, maxlength: 32 },
  load: { type: String, default: '', trim: true, maxlength: 48 },
  restSec: { type: Number, default: 90, min: 0, max: 900 },
  notes: { type: String, default: '', maxlength: 300 }
}, { _id: false });

const scheduleDaySchema = new mongoose.Schema({
  dayOfWeek: { type: Number, required: true, min: 0, max: 6 }, // 0=Mon .. 6=Sun
  label: { type: String, default: '', maxlength: 40 },
  restDay: { type: Boolean, default: false },
  routine: { type: mongoose.Schema.Types.ObjectId, ref: 'Routine', default: null },
  workoutTitle: { type: String, default: '', trim: true, maxlength: 120 },
  focus: { type: String, default: '', trim: true, maxlength: 80 },
  exercises: [planExerciseSchema]
}, { _id: false });

const trainingPlanSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }, // coach
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  goal: { type: String, default: '', trim: true, maxlength: 80 },
  weeks: { type: Number, default: 4, min: 1, max: 52 },
  notes: { type: String, default: '', maxlength: 1000 },
  schedule: [scheduleDaySchema],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

trainingPlanSchema.index({ user: 1, updatedAt: -1 });
trainingPlanSchema.index({ client: 1, updatedAt: -1 });

module.exports = mongoose.model('TrainingPlan', trainingPlanSchema);
