const mongoose = require('mongoose');

const planIngredientSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  amount: { type: Number, default: 1, min: 0 },
  unit: { type: String, default: '', trim: true, maxlength: 32 }
}, { _id: false });

const planMealSchema = new mongoose.Schema({
  slot: { type: String, enum: ['breakfast', 'lunch', 'dinner', 'snack', 'other'], default: 'lunch' },
  recipe: { type: mongoose.Schema.Types.ObjectId, ref: 'Recipe', default: null },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  servings: { type: Number, default: 1, min: 0.25, max: 50 },
  calories: { type: Number, default: null, min: 0 }, // null = not entered
  protein: { type: Number, default: null, min: 0 }, // null = not entered
  carbs: { type: Number, default: null, min: 0 }, // null = not entered
  fat: { type: Number, default: null, min: 0 }, // null = not entered
  ingredients: [planIngredientSchema],
  instructions: { type: String, default: '', maxlength: 2000 }
}, { _id: false });

const planDaySchema = new mongoose.Schema({
  dayIndex: { type: Number, required: true, min: 0, max: 6 }, // 0=Mon .. 6=Sun
  label: { type: String, default: '', maxlength: 40 },
  meals: [planMealSchema]
}, { _id: false });

const mealPlanSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }, // coach
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  notes: { type: String, default: '', maxlength: 1000 },
  days: [planDaySchema],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

mealPlanSchema.index({ user: 1, updatedAt: -1 });
mealPlanSchema.index({ client: 1, updatedAt: -1 });

module.exports = mongoose.model('MealPlan', mealPlanSchema);
