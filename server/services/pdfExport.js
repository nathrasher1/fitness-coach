// Pure-JS PDF 1.4 generator for printable Shopping Lists and Recipe Cards.
// Uses built-in PDF Type1 fonts (Helvetica, Helvetica-Bold) — zero external binaries or Ghostscript.

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 46;
const CONTENT_W = PAGE_W - MARGIN * 2;

// Sanitize text to WinAnsi / basic ASCII so standard PDF Helvetica renders cleanly without mojibake.
function pdfSafeText(str) {
  return String(str == null ? '' : str)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pdfEscape(str) {
  return pdfSafeText(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLines(text, fontSize, maxWidth) {
  const safe = pdfSafeText(text);
  if (!safe) return [];
  // Average Helvetica character width ~ 0.53 * fontSize
  const maxChars = Math.max(12, Math.floor(maxWidth / (fontSize * 0.53)));
  const words = safe.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if ((line.length + 1 + w.length) <= maxChars) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

class SimplePdf {
  constructor() {
    this.pages = [];
    this.cur = [];
    this.y = PAGE_H - MARGIN;
    this.newPage();
  }

  newPage() {
    if (this.cur.length) this.pages.push(this.cur.join('\n'));
    this.cur = [];
    this.y = PAGE_H - MARGIN;
  }

  ensureSpace(height) {
    if (this.y - height < MARGIN + 18) this.newPage();
  }

  text(str, { x = MARGIN, size = 11, bold = false, color = '0.1 0.12 0.15', lineHeight } = {}) {
    const lh = lineHeight || Math.round(size * 1.38);
    const lines = wrapLines(str, size, PAGE_W - MARGIN - x);
    for (const l of lines) {
      this.ensureSpace(lh);
      this.cur.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color} rg ${x} ${this.y} Td (${pdfEscape(l)}) Tj ET`);
      this.y -= lh;
    }
  }

  hr(spaceBefore = 4, spaceAfter = 10) {
    this.y -= spaceBefore;
    this.ensureSpace(6);
    this.cur.push(`0.82 0.85 0.88 RG 0.7 w ${MARGIN} ${this.y} m ${PAGE_W - MARGIN} ${this.y} l S`);
    this.y -= spaceAfter;
  }

  checkboxLine(label, qtyStr) {
    const lh = 18;
    this.ensureSpace(lh);
    const boxY = this.y - 1;
    // Draw checkbox square
    this.cur.push(`0.35 0.42 0.48 RG 0.9 w ${MARGIN} ${boxY} 10 10 re S`);
    const text = qtyStr ? `${label}  -  ${qtyStr}` : label;
    const lines = wrapLines(text, 11, CONTENT_W - 22);
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) this.ensureSpace(lh);
      this.cur.push(`BT /F1 11 Tf 0.1 0.12 0.15 rg ${MARGIN + 18} ${this.y} Td (${pdfEscape(lines[i])}) Tj ET`);
      this.y -= lh;
    }
  }

  gap(px = 10) {
    this.y -= px;
  }

  toBuffer() {
    if (this.cur.length) {
      this.pages.push(this.cur.join('\n'));
      this.cur = [];
    }
    const objects = [];
    const addObj = (body) => { objects.push(body); return objects.length; };

    const catalogId = addObj(''); // 1
    const pagesId = addObj('');   // 2
    const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

    const pageIds = [];
    for (let i = 0; i < this.pages.length; i++) {
      const footer = `BT /F1 8 Tf 0.45 0.5 0.55 rg ${MARGIN} 24 Td (Fitness Coach  |  Page ${i + 1} of ${this.pages.length}) Tj ET`;
      const stream = this.pages[i] + '\n' + footer;
      const len = Buffer.byteLength(stream, 'utf8');
      const contentId = addObj(`<< /Length ${len} >>\nstream\n${stream}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >> >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

    const chunks = ['%PDF-1.4\n'];
    const offsets = [0];
    let pos = Buffer.byteLength(chunks[0], 'utf8');
    for (let i = 0; i < objects.length; i++) {
      offsets.push(pos);
      const entry = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
      chunks.push(entry);
      pos += Buffer.byteLength(entry, 'utf8');
    }
    const xrefPos = pos;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }
    xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    chunks.push(xref);
    return Buffer.from(chunks.join(''), 'utf8');
  }
}

// Normalize common ingredient units for accurate aggregation.
function normalizeUnit(unitRaw, amountRaw) {
  let u = String(unitRaw || '').trim().toLowerCase();
  let amt = Number(amountRaw) || 0;
  if (u === 'grams' || u === 'gram') u = 'g';
  else if (u === 'kg' || u === 'kilogram' || u === 'kilograms') { u = 'g'; amt *= 1000; }
  else if (u === 'ounces' || u === 'ounce') u = 'oz';
  else if (u === 'lbs' || u === 'pound' || u === 'pounds') u = 'lb';
  else if (u === 'cups') u = 'cup';
  else if (u === 'tablespoon' || u === 'tablespoons') u = 'tbsp';
  else if (u === 'teaspoon' || u === 'teaspoons') u = 'tsp';
  else if (u === 'milliliters' || u === 'milliliter') u = 'ml';
  else if (u === 'l' || u === 'liter' || u === 'liters') { u = 'ml'; amt *= 1000; }
  else if (u === 'pieces' || u === 'piece' || u === 'pcs' || u === 'count') u = '';
  return { unit: u, amount: amt };
}

function formatQty(amount, unit) {
  if (!amount) return unit || '';
  let a = amount;
  let u = unit;
  if (u === 'g' && a >= 1000) { a = a / 1000; u = 'kg'; }
  if (u === 'ml' && a >= 1000) { a = a / 1000; u = 'L'; }
  const rounded = Math.round(a * 100) / 100;
  const numStr = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  return u ? `${numStr} ${u}` : numStr;
}

// Combine identical ingredients across all days and meals of a MealPlan.
function aggregateShoppingList(mealPlan) {
  const map = new Map(); // key -> { displayName, unit, amount, meals: Set }
  const days = Array.isArray(mealPlan && mealPlan.days) ? mealPlan.days : [];
  for (const day of days) {
    for (const meal of (day.meals || [])) {
      const mult = Number(meal.servings) > 0 ? Number(meal.servings) : 1;
      for (const ing of (meal.ingredients || [])) {
        const rawName = String(ing.name || '').trim();
        if (!rawName) continue;
        const normName = rawName.toLowerCase().replace(/\s+/g, ' ');
        const { unit, amount } = normalizeUnit(ing.unit, (Number(ing.amount) || 0) * mult);
        const key = `${normName}||${unit}`;
        if (!map.has(key)) {
          map.set(key, { name: rawName, unit, amount: 0, occurrences: 0 });
        }
        const entry = map.get(key);
        entry.amount += amount;
        entry.occurrences += 1;
      }
    }
  }
  return [...map.values()]
    .map((e) => ({
      name: e.name,
      amount: Math.round(e.amount * 100) / 100,
      unit: e.unit,
      formattedQty: formatQty(e.amount, e.unit),
      occurrences: e.occurrences
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// null/undefined/'' = never entered.
function enteredNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function nutritionLine(c, { teenSafe = false } = {}) {
  if (teenSafe) return '';
  const parts = [];
  if (c.calories != null && c.calories > 0) parts.push(c.calories + ' kcal');
  if (c.protein != null && c.protein > 0) parts.push('Protein ' + c.protein + 'g');
  const legacy = c.legacyZeroMacros;
  if (c.carbs != null && !(legacy && c.carbs === 0)) parts.push('Carbs ' + c.carbs + 'g');
  if (c.fat != null && !(legacy && c.fat === 0)) parts.push('Fat ' + c.fat + 'g');
  return parts.length ? 'Per serving: ' + parts.join('  |  ') : '';
}

function extractRecipeCards(mealPlan) {
  const seen = new Map();
  const days = Array.isArray(mealPlan && mealPlan.days) ? mealPlan.days : [];
  const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (const day of days) {
    const dayLabel = day.label || DAY_NAMES[day.dayIndex] || `Day ${(day.dayIndex || 0) + 1}`;
    for (const meal of (day.meals || [])) {
      const key = String(meal.title || '').trim().toLowerCase();
      if (!key) continue;
      if (!seen.has(key)) {
        seen.set(key, {
          title: meal.title,
          slot: meal.slot || 'meal',
          servings: meal.servings || 1,
          calories: enteredNum(meal.calories),
          protein: enteredNum(meal.protein),
          carbs: enteredNum(meal.carbs),
          fat: enteredNum(meal.fat),
          // Older custom meals were saved with carbs/fat forced to 0 because the form had no
          // fields for them. Treat that pair of zeros as "not entered".
          legacyZeroMacros: meal.carbs === 0 && meal.fat === 0 && !meal.recipe,
          ingredients: (meal.ingredients || []).map((i) => ({
            name: i.name,
            formattedQty: formatQty(i.amount, i.unit)
          })),
          instructions: meal.instructions || '',
          scheduledDays: [dayLabel]
        });
      } else {
        const card = seen.get(key);
        if (!card.scheduledDays.includes(dayLabel)) card.scheduledDays.push(dayLabel);
      }
    }
  }
  return [...seen.values()];
}

function buildShoppingListPdf(mealPlan, opts = {}) {
  const pdf = new SimplePdf();
  const items = aggregateShoppingList(mealPlan);
  pdf.text('SHOPPING LIST', { size: 18, bold: true, color: '0.12 0.36 0.28' });
  pdf.text(mealPlan.title || 'Meal Plan', { size: 13, bold: true });
  if (mealPlan.notes) pdf.text(mealPlan.notes, { size: 10, color: '0.35 0.4 0.45' });
  pdf.text(`Combined totals across all meals (${items.length} items)`, { size: 9, color: '0.4 0.45 0.5' });
  pdf.hr(4, 12);

  if (!items.length) {
    pdf.text('No ingredients added to this meal plan yet.', { size: 11, color: '0.4 0.45 0.5' });
  } else {
    for (const item of items) {
      pdf.checkboxLine(item.name, item.formattedQty);
    }
  }
  return pdf.toBuffer();
}

// opts.teenSafe: hide calorie/macro numbers (plans assigned to a teen account).
function buildRecipeCardsPdf(mealPlan, opts = {}) {
  const pdf = new SimplePdf();
  const cards = extractRecipeCards(mealPlan);
  pdf.text('RECIPE CARDS', { size: 18, bold: true, color: '0.12 0.36 0.28' });
  pdf.text(mealPlan.title || 'Meal Plan', { size: 13, bold: true });
  pdf.text(`${cards.length} unique ${cards.length === 1 ? 'recipe' : 'recipes'} in this plan`, { size: 9, color: '0.4 0.45 0.5' });
  pdf.hr(4, 14);

  if (!cards.length) {
    pdf.text('No meals added to this meal plan yet.', { size: 11, color: '0.4 0.45 0.5' });
    return pdf.toBuffer();
  }

  for (let idx = 0; idx < cards.length; idx++) {
    const c = cards[idx];
    if (idx > 0) {
      // Keep each recipe card clean and readable; start a new page if less than ~210pt remains.
      if (pdf.y < 240) pdf.newPage();
      else pdf.hr(8, 12);
    }
    pdf.text(`${idx + 1}. ${c.title}`, { size: 14, bold: true, color: '0.1 0.16 0.2' });
    pdf.text(
      `${String(c.slot).toUpperCase()}  |  Servings: ${c.servings}  |  Days: ${c.scheduledDays.join(', ')}`,
      { size: 9, color: '0.35 0.42 0.48' }
    );
    const line = nutritionLine(c, opts);
    if (line) {
      pdf.text(line, { size: 10, bold: true, color: '0.14 0.42 0.32' });
    }
    pdf.gap(4);
    pdf.text('Ingredients:', { size: 10, bold: true });
    if (!c.ingredients.length) {
      pdf.text('- No ingredients listed', { x: MARGIN + 10, size: 10, color: '0.4 0.45 0.5' });
    } else {
      for (const ing of c.ingredients) {
        const qty = ing.formattedQty ? ` (${ing.formattedQty})` : '';
        pdf.text(`- ${ing.name}${qty}`, { x: MARGIN + 10, size: 10 });
      }
    }
    if (c.instructions) {
      pdf.gap(4);
      pdf.text('Preparation:', { size: 10, bold: true });
      pdf.text(c.instructions, { x: MARGIN + 10, size: 10, color: '0.2 0.24 0.28' });
    }
    pdf.gap(6);
  }
  return pdf.toBuffer();
}

module.exports = {
  aggregateShoppingList,
  nutritionLine,
  extractRecipeCards,
  buildShoppingListPdf,
  buildRecipeCardsPdf,
  SimplePdf
};
