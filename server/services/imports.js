// File-based data import for Fitdays CSV, Apple Health export.xml, and generic workout CSVs.
// Provides preview, column mapping, unit conversion, and deterministic de-duplication.
const crypto = require('crypto');
const Weight = require('../models/Weight');
const BodyMetric = require('../models/BodyMetric');
const HealthWorkout = require('../models/HealthWorkout');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 5000;
const KG_TO_LB = 2.2046226218;
const IN_TO_CM = 2.54;
const MI_TO_M = 1609.344;

// RFC 4180 CSV parser (handles quoted commas, escaped quotes, BOM, CRLF/LF).
function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  if (rows.length === 0) return { headers: [], rows: [] };
  const headers = rows[0];
  const dataRows = rows.slice(1, MAX_ROWS + 1).map((r) => {
    const obj = {};
    for (let i = 0; i < headers.length; i++) obj[headers[i]] = r[i] !== undefined ? r[i] : '';
    return obj;
  });
  return { headers, rows: dataRows };
}

// Flexible date normalizer -> YYYY-MM-DD (handles ISO, YYYY/MM/DD, MM/DD/YYYY, Fitdays timestamps).
function normalizeDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const y = Number(iso[1]), m = Number(iso[2]), d = Number(iso[3]);
    if (y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  const us = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (us) {
    const m = Number(us[1]), d = Number(us[2]), y = Number(us[3]);
    if (y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    if (y >= 1990 && y <= 2100) {
      return `${y}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    }
  }
  return null;
}

function parseNumber(raw) {
  if (raw == null || raw === '') return null;
  const s = String(raw).replace(/[^0-9.\-]/g, '');
  if (!s || s === '-' || s === '.') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function suggestMapping(headers, kind) {
  const norm = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const find = (patterns) => headers.find((h) => patterns.some((p) => p.test(norm(h)))) || '';
  if (kind === 'workout_csv') {
    return {
      date: find([/^date$/, /startdate/, /time/, /day/]),
      name: find([/activity/, /workout/, /exercise/, /title/, /name/, /type/]),
      durationMin: find([/duration/, /minutes/, /mins/, /elapsed/]),
      activeKcal: find([/calor/, /kcal/, /energy/]),
      distance: find([/dist/, /miles/, /km/]),
      app: find([/source/, /app/, /device/, /equipment/, /machine/])
    };
  }
  // Body / Fitdays CSV
  const weightCol = find([/^weight/, /bodymass/, /mass/]);
  const weightUnit = /kg/i.test(weightCol) ? 'kg' : 'lb';
  const waistCol = find([/waist/]);
  const measureUnit = /cm/i.test(waistCol) ? 'cm' : 'in';
  return {
    date: find([/timeofmeasurement/, /^time$/, /^date$/, /measuredate/, /recorded/, /day/]),
    weight: weightCol,
    bodyFatPct: find([/bodyfat/, /fatrate/, /fatpct/, /fatpercent/, /^bf$/]),
    waist: waistCol,
    note: find([/note/, /remark/, /comment/]),
    weightUnit,
    measureUnit
  };
}

function makeWorkoutExternalId(source, w) {
  const key = [
    source,
    w.date || '',
    w.start ? new Date(w.start).toISOString().slice(0, 16) : '',
    String(w.type || 'other').toLowerCase(),
    String(w.name || '').toLowerCase().trim(),
    w.durationMin != null ? Math.round(w.durationMin) : '',
    w.activeKcal != null ? Math.round(w.activeKcal) : ''
  ].join('|');
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 32);
}

// Parse small Apple Health export.xml directly if submitted as text (large exports can be pre-parsed client-side).
function parseAppleHealthXml(xmlText) {
  const text = String(xmlText || '');
  const weights = [];
  const bodyMetrics = [];
  const workouts = [];

  const attr = (tag, name) => {
    const m = tag.match(new RegExp(name + '="([^"]*)"'));
    return m ? m[1] : '';
  };

  // Match <Record ... />
  const recRe = /<Record\b[^>]*?\/>/g;
  let m;
  while ((m = recRe.exec(text)) !== null && (weights.length + bodyMetrics.length) < MAX_ROWS) {
    const tag = m[0];
    const type = attr(tag, 'type');
    if (type === 'HKQuantityTypeIdentifierBodyMass') {
      const date = normalizeDate(attr(tag, 'startDate') || attr(tag, 'creationDate'));
      const val = parseNumber(attr(tag, 'value'));
      const unit = attr(tag, 'unit').toLowerCase();
      if (date && val != null && val > 0) {
        const lbs = unit.includes('kg') ? val * KG_TO_LB : val;
        if (lbs >= 30 && lbs <= 1000) {
          weights.push({ date, weight: Math.round(lbs * 10) / 10, note: 'Imported from Apple Health' });
        }
      }
    } else if (type === 'HKQuantityTypeIdentifierBodyFatPercentage') {
      const date = normalizeDate(attr(tag, 'startDate') || attr(tag, 'creationDate'));
      const val = parseNumber(attr(tag, 'value'));
      if (date && val != null && val > 0) {
        const pct = val <= 1 ? val * 100 : val;
        if (pct >= 1 && pct <= 70) {
          bodyMetrics.push({ date, bodyFatPct: Math.round(pct * 10) / 10, note: 'Imported from Apple Health' });
        }
      }
    }
  }

  // Match <Workout ...>
  const woRe = /<Workout\b[^>]*?>/g;
  while ((m = woRe.exec(text)) !== null && workouts.length < MAX_ROWS) {
    const tag = m[0];
    const rawType = attr(tag, 'workoutActivityType').replace(/^HKWorkoutActivityType/, '') || 'Other';
    const startStr = attr(tag, 'startDate');
    const endStr = attr(tag, 'endDate') || startStr;
    const date = normalizeDate(startStr);
    const dur = parseNumber(attr(tag, 'duration'));
    const kcal = parseNumber(attr(tag, 'totalEnergyBurned'));
    const dist = parseNumber(attr(tag, 'totalDistance'));
    const distUnit = attr(tag, 'totalDistanceUnit').toLowerCase();
    const app = attr(tag, 'sourceName') || 'Apple Health';
    if (!date) continue;
    const start = new Date(startStr);
    const end = new Date(endStr);
    const validStart = !isNaN(start.getTime()) ? start : new Date(date + 'T12:00:00Z');
    const validEnd = !isNaN(end.getTime()) && end >= validStart
      ? end
      : new Date(validStart.getTime() + (dur || 30) * 60_000);
    let distanceM = null;
    if (dist != null && dist > 0) {
      if (distUnit.includes('mi')) distanceM = Math.round(dist * MI_TO_M);
      else if (distUnit.includes('km')) distanceM = Math.round(dist * 1000);
      else distanceM = Math.round(dist);
    }
    const name = rawType.replace(/([a-z])([A-Z])/g, '$1 $2');
    const w = {
      date,
      start: validStart.toISOString(),
      end: validEnd.toISOString(),
      type: rawType.slice(0, 60),
      name: name.slice(0, 80),
      app: app.slice(0, 80),
      durationMin: dur != null && dur >= 0 && dur <= 1440 ? Math.round(dur * 10) / 10 : null,
      activeKcal: kcal != null && kcal >= 0 && kcal <= 20000 ? Math.round(kcal) : null,
      distanceM
    };
    w.externalId = makeWorkoutExternalId('apple_health_xml', w);
    workouts.push(w);
  }

  return { weights, bodyMetrics, workouts };
}

function normalizePayload(body) {
  const kind = String(body.kind || 'fitdays_csv');
  const mapping = body.mapping || {};
  let headers = [];
  let suggested = {};
  const weights = [];
  const bodyMetrics = [];
  const workouts = [];
  let skippedInvalid = 0;

  if (kind === 'apple_health_xml') {
    if (typeof body.xmlText === 'string' && body.xmlText.trim()) {
      const parsed = parseAppleHealthXml(body.xmlText);
      weights.push(...parsed.weights);
      bodyMetrics.push(...parsed.bodyMetrics);
      workouts.push(...parsed.workouts);
    } else if (body.parsed && typeof body.parsed === 'object') {
      // Pre-parsed rows from client-side Apple Health XML parser
      for (const w of (Array.isArray(body.parsed.weights) ? body.parsed.weights : []).slice(0, MAX_ROWS)) {
        const date = normalizeDate(w.date);
        const val = parseNumber(w.weight);
        if (!date || val == null || val < 30 || val > 1000) { skippedInvalid++; continue; }
        weights.push({ date, weight: Math.round(val * 10) / 10, note: String(w.note || 'Imported from Apple Health').slice(0, 140) });
      }
      for (const b of (Array.isArray(body.parsed.bodyMetrics) ? body.parsed.bodyMetrics : []).slice(0, MAX_ROWS)) {
        const date = normalizeDate(b.date);
        const bf = parseNumber(b.bodyFatPct);
        if (!date || bf == null || bf < 1 || bf > 70) { skippedInvalid++; continue; }
        bodyMetrics.push({ date, bodyFatPct: Math.round(bf * 10) / 10, note: String(b.note || 'Imported from Apple Health').slice(0, 140) });
      }
      for (const w of (Array.isArray(body.parsed.workouts) ? body.parsed.workouts : []).slice(0, MAX_ROWS)) {
        const date = normalizeDate(w.date);
        if (!date) { skippedInvalid++; continue; }
        const dur = parseNumber(w.durationMin);
        const kcal = parseNumber(w.activeKcal);
        const distM = parseNumber(w.distanceM);
        const start = new Date(w.start || date + 'T12:00:00Z');
        const validStart = !isNaN(start.getTime()) ? start : new Date(date + 'T12:00:00Z');
        const end = w.end ? new Date(w.end) : new Date(validStart.getTime() + (dur || 30) * 60_000);
        const validEnd = !isNaN(end.getTime()) && end >= validStart ? end : new Date(validStart.getTime() + (dur || 30) * 60_000);
        const item = {
          date,
          start: validStart.toISOString(),
          end: validEnd.toISOString(),
          type: String(w.type || 'other').slice(0, 60),
          name: String(w.name || 'Workout').slice(0, 80),
          app: String(w.app || 'Apple Health').slice(0, 80),
          durationMin: dur != null && dur >= 0 && dur <= 1440 ? Math.round(dur * 10) / 10 : null,
          activeKcal: kcal != null && kcal >= 0 && kcal <= 20000 ? Math.round(kcal) : null,
          distanceM: distM != null && distM >= 0 && distM <= 500000 ? Math.round(distM) : null
        };
        item.externalId = makeWorkoutExternalId('apple_health_xml', item);
        workouts.push(item);
      }
    }
    return { kind, headers, suggested, weights, bodyMetrics, workouts, skippedInvalid };
  }

  // CSV modes: fitdays_csv or workout_csv
  const parsedCsv = parseCsv(body.csvText || '');
  headers = parsedCsv.headers;
  suggested = suggestMapping(headers, kind);
  const map = { ...suggested, ...mapping };

  if (kind === 'workout_csv') {
    const distUnit = String(map.distanceUnit || 'mi').toLowerCase();
    for (const r of parsedCsv.rows) {
      const date = normalizeDate(r[map.date]);
      if (!date) { skippedInvalid++; continue; }
      const name = String(r[map.name] || 'Gym workout').trim().slice(0, 80) || 'Gym workout';
      const dur = parseNumber(r[map.durationMin]);
      const kcal = parseNumber(r[map.activeKcal]);
      const rawDist = parseNumber(r[map.distance]);
      const app = String(r[map.app] || 'CSV import').trim().slice(0, 80) || 'CSV import';
      let distanceM = null;
      if (rawDist != null && rawDist > 0) {
        if (distUnit === 'mi') distanceM = Math.round(rawDist * MI_TO_M);
        else if (distUnit === 'km') distanceM = Math.round(rawDist * 1000);
        else distanceM = Math.round(rawDist);
      }
      const start = new Date(date + 'T12:00:00Z');
      const end = new Date(start.getTime() + (dur || 30) * 60_000);
      const item = {
        date,
        start: start.toISOString(),
        end: end.toISOString(),
        type: name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60) || 'other',
        name,
        app,
        durationMin: dur != null && dur >= 0 && dur <= 1440 ? Math.round(dur * 10) / 10 : null,
        activeKcal: kcal != null && kcal >= 0 && kcal <= 20000 ? Math.round(kcal) : null,
        distanceM
      };
      item.externalId = makeWorkoutExternalId('workout_csv', item);
      workouts.push(item);
    }
  } else {
    // Fitdays / Body composition CSV
    const wUnit = String(map.weightUnit || 'lb').toLowerCase();
    const mUnit = String(map.measureUnit || 'in').toLowerCase();
    for (const r of parsedCsv.rows) {
      const date = normalizeDate(r[map.date]);
      if (!date) { skippedInvalid++; continue; }
      const rawW = map.weight ? parseNumber(r[map.weight]) : null;
      const rawBf = map.bodyFatPct ? parseNumber(r[map.bodyFatPct]) : null;
      const rawWaist = map.waist ? parseNumber(r[map.waist]) : null;
      const note = (map.note && r[map.note] ? String(r[map.note]).trim() : 'Imported from Fitdays CSV').slice(0, 140);

      let anyValid = false;
      if (rawW != null && rawW > 0) {
        const lbs = wUnit === 'kg' ? rawW * KG_TO_LB : rawW;
        if (lbs >= 30 && lbs <= 1000) {
          weights.push({ date, weight: Math.round(lbs * 10) / 10, note });
          anyValid = true;
        }
      }
      const bm = { date, note };
      let hasBm = false;
      if (rawBf != null && rawBf >= 1 && rawBf <= 70) {
        bm.bodyFatPct = Math.round(rawBf * 10) / 10;
        hasBm = true;
      }
      if (rawWaist != null && rawWaist > 0) {
        const cm = mUnit === 'in' ? rawWaist * IN_TO_CM : rawWaist;
        if (cm >= 30 && cm <= 250) {
          bm.waistCm = Math.round(cm * 10) / 10;
          hasBm = true;
        }
      }
      if (hasBm) { bodyMetrics.push(bm); anyValid = true; }
      if (!anyValid) skippedInvalid++;
    }
  }

  return { kind, headers, suggested, mapping: map, weights, bodyMetrics, workouts, skippedInvalid };
}

// Collapse duplicate dates within the same uploaded file (latest row wins per date).
function dedupeByDate(items) {
  const map = new Map();
  for (const item of items) map.set(item.date, item);
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function dedupeWorkouts(items) {
  const map = new Map();
  for (const item of items) map.set(item.externalId, item);
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
}

async function previewImport(userId, body) {
  const norm = normalizePayload(body || {});
  const weights = dedupeByDate(norm.weights);
  const bodyMetrics = dedupeByDate(norm.bodyMetrics);
  const workouts = dedupeWorkouts(norm.workouts);
  const source = norm.kind === 'apple_health_xml' ? 'apple_health_xml' : (norm.kind === 'workout_csv' ? 'workout_csv' : 'fitdays_csv');

  const [existingWeights, existingBody, existingWorkouts] = await Promise.all([
    weights.length ? Weight.find({ user: userId, date: { $in: weights.map((w) => w.date) } }).select('date weight').lean() : [],
    bodyMetrics.length ? BodyMetric.find({ user: userId, date: { $in: bodyMetrics.map((b) => b.date) } }).select('date bodyFatPct waistCm').lean() : [],
    workouts.length ? HealthWorkout.find({ user: userId, source, externalId: { $in: workouts.map((w) => w.externalId) } }).select('externalId').lean() : []
  ]);

  const existingWSet = new Set(existingWeights.map((w) => w.date));
  const existingBSet = new Set(existingBody.map((b) => b.date));
  const existingWoSet = new Set(existingWorkouts.map((w) => w.externalId));

  const newWeights = weights.filter((w) => !existingWSet.has(w.date));
  const dupWeights = weights.filter((w) => existingWSet.has(w.date));
  const newBody = bodyMetrics.filter((b) => !existingBSet.has(b.date));
  const dupBody = bodyMetrics.filter((b) => existingBSet.has(b.date));
  const newWorkouts = workouts.filter((w) => !existingWoSet.has(w.externalId));
  const dupWorkouts = workouts.filter((w) => existingWoSet.has(w.externalId));

  return {
    kind: norm.kind,
    headers: norm.headers,
    suggestedMapping: norm.suggested,
    mapping: norm.mapping || norm.suggested,
    summary: {
      weights: { total: weights.length, newCount: newWeights.length, duplicateCount: dupWeights.length },
      bodyMetrics: { total: bodyMetrics.length, newCount: newBody.length, duplicateCount: dupBody.length },
      workouts: { total: workouts.length, newCount: newWorkouts.length, duplicateCount: dupWorkouts.length },
      skippedInvalid: norm.skippedInvalid
    },
    samples: {
      weights: weights.slice(0, 8),
      bodyMetrics: bodyMetrics.slice(0, 8),
      workouts: workouts.slice(0, 8)
    }
  };
}

async function commitImport(userId, body) {
  const norm = normalizePayload(body || {});
  const overwrite = !!(body && body.overwriteExisting);
  const weights = dedupeByDate(norm.weights);
  const bodyMetrics = dedupeByDate(norm.bodyMetrics);
  const workouts = dedupeWorkouts(norm.workouts);
  const source = norm.kind === 'apple_health_xml' ? 'apple_health_xml' : (norm.kind === 'workout_csv' ? 'workout_csv' : 'fitdays_csv');

  let weightsAdded = 0, weightsUpdated = 0, weightsSkipped = 0;
  if (weights.length) {
    const existing = await Weight.find({ user: userId, date: { $in: weights.map((w) => w.date) } }).select('date').lean();
    const existSet = new Set(existing.map((e) => e.date));
    const ops = [];
    for (const w of weights) {
      if (existSet.has(w.date)) {
        if (overwrite) {
          ops.push({ updateOne: { filter: { user: userId, date: w.date }, update: { $set: { weight: w.weight, note: w.note } } } });
          weightsUpdated++;
        } else {
          weightsSkipped++;
        }
      } else {
        ops.push({ insertOne: { document: { user: userId, date: w.date, weight: w.weight, note: w.note } } });
        weightsAdded++;
      }
    }
    if (ops.length) await Weight.bulkWrite(ops, { ordered: false });
  }

  let bodyAdded = 0, bodyUpdated = 0, bodySkipped = 0;
  if (bodyMetrics.length) {
    const existing = await BodyMetric.find({ user: userId, date: { $in: bodyMetrics.map((b) => b.date) } }).select('date').lean();
    const existSet = new Set(existing.map((e) => e.date));
    const ops = [];
    for (const b of bodyMetrics) {
      const fields = { note: b.note };
      if (b.bodyFatPct != null) fields.bodyFatPct = b.bodyFatPct;
      if (b.waistCm != null) fields.waistCm = b.waistCm;
      if (existSet.has(b.date)) {
        if (overwrite) {
          ops.push({ updateOne: { filter: { user: userId, date: b.date }, update: { $set: fields } } });
          bodyUpdated++;
        } else {
          bodySkipped++;
        }
      } else {
        ops.push({ insertOne: { document: { user: userId, date: b.date, ...fields } } });
        bodyAdded++;
      }
    }
    if (ops.length) await BodyMetric.bulkWrite(ops, { ordered: false });
  }

  let workoutsAdded = 0, workoutsSkipped = 0;
  if (workouts.length) {
    const existing = await HealthWorkout.find({ user: userId, source, externalId: { $in: workouts.map((w) => w.externalId) } }).select('externalId').lean();
    const existSet = new Set(existing.map((e) => e.externalId));
    const now = new Date();
    const ops = [];
    for (const w of workouts) {
      if (existSet.has(w.externalId)) {
        workoutsSkipped++;
      } else {
        ops.push({
          updateOne: {
            filter: { user: userId, source, externalId: w.externalId },
            update: {
              $setOnInsert: {
                user: userId,
                source,
                externalId: w.externalId,
                date: w.date,
                start: new Date(w.start),
                end: new Date(w.end),
                type: w.type,
                name: w.name,
                app: w.app,
                durationMin: w.durationMin,
                activeKcal: w.activeKcal,
                distanceM: w.distanceM,
                updatedAt: now
              }
            },
            upsert: true
          }
        });
        workoutsAdded++;
      }
    }
    if (ops.length) await HealthWorkout.bulkWrite(ops, { ordered: false });
  }

  return {
    ok: true,
    imported: {
      weightsAdded,
      weightsUpdated,
      weightsSkipped,
      bodyAdded,
      bodyUpdated,
      bodySkipped,
      workoutsAdded,
      workoutsSkipped
    }
  };
}

module.exports = {
  parseCsv,
  normalizeDate,
  suggestMapping,
  parseAppleHealthXml,
  makeWorkoutExternalId,
  previewImport,
  commitImport
};
