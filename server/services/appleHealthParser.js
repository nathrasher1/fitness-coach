// Streaming, tolerant parser for Apple Health export.xml.
//
// Works on chunks (so a phone browser never has to hold a 100s-of-MB export in memory) and
// accepts both self-closing elements (<Record .../>) and elements with children
// (<Record ...><MetadataEntry .../></Record>). Newer exports (iOS 16+) often leave
// totalEnergyBurned / totalDistance off the <Workout> tag and put them in child
// <WorkoutStatistics> elements instead, which are read here as a fallback.
//
// Only weight, body-fat and workout entries are kept; everything else is scanned and dropped.
// When more than 'cap' entries of one kind are found, the most recent (by date) are kept.

(function () {
'use strict';
const KG_TO_LB = 2.2046226218;
const MI_TO_M = 1609.344;

function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === 'apos') return "'";
    const code = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
  });
}

function attrsOf(tag) {
  const out = {};
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(tag)) !== null) out[m[1]] = decodeEntities(m[2] !== undefined ? m[2] : m[3]);
  return out;
}

function dateKey(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}

function num(v) {
  if (v == null || v === '') return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

function energyToKcal(v, unit) {
  const u = String(unit || 'kcal').toLowerCase();
  if (u === 'kj') return v / 4.184;
  if (u === 'cal') return v / 1000;
  return v;
}

function distanceToM(v, unit) {
  const u = String(unit || 'm').toLowerCase();
  if (u.includes('mi')) return v * MI_TO_M;
  if (u === 'km') return v * 1000;
  if (u === 'yd') return v * 0.9144;
  if (u === 'ft') return v * 0.3048;
  if (u === 'cm') return v / 100;
  return v;
}

function durationToMin(v, unit) {
  const u = String(unit || 'min').toLowerCase();
  if (u === 'sec' || u === 's') return v / 60;
  if (u === 'hr' || u === 'h') return v * 60;
  return v;
}

// Apple dates look like "2026-12-10 07:00:00 -0500".
function appleDate(s, fallback) {
  const d = new Date(String(s || '').replace(' ', 'T').replace(/ ([+-]\d{2})(\d{2})$/, '$1:$2'));
  return isNaN(d.getTime()) ? fallback : d;
}

function createAppleHealthParser(options = {}) {
  const cap = Math.max(1, options.cap || 20000);
  const weights = [];
  const bodyMetrics = [];
  const workouts = [];
  const totals = { weights: 0, bodyMetrics: 0, workouts: 0 };
  let buf = '';
  let current = null; // open <Workout ...> element being collected
  let sawHealthData = false;

  const trim = (arr) => {
    if (arr.length > cap * 2) {
      arr.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      arr.splice(0, arr.length - cap);
    }
  };

  function onRecord(openTag) {
    const a = attrsOf(openTag);
    if (a.type === 'HKQuantityTypeIdentifierBodyMass') {
      const date = dateKey(a.startDate || a.creationDate);
      const val = num(a.value);
      if (!date || val == null || val <= 0) return;
      const lbs = String(a.unit || '').toLowerCase().includes('kg') ? val * KG_TO_LB : val;
      if (lbs >= 30 && lbs <= 1000) {
        weights.push({ date, weight: Math.round(lbs * 10) / 10, note: 'Imported from Apple Health' });
        totals.weights++;
        trim(weights);
      }
    } else if (a.type === 'HKQuantityTypeIdentifierBodyFatPercentage') {
      const date = dateKey(a.startDate || a.creationDate);
      const val = num(a.value);
      if (!date || val == null || val <= 0) return;
      const pct = val <= 1 ? val * 100 : val;
      if (pct >= 1 && pct <= 70) {
        bodyMetrics.push({ date, bodyFatPct: Math.round(pct * 10) / 10, note: 'Imported from Apple Health' });
        totals.bodyMetrics++;
        trim(bodyMetrics);
      }
    }
  }

  function onWorkout(openTag, inner) {
    const a = attrsOf(openTag);
    const rawType = String(a.workoutActivityType || '').replace(/^HKWorkoutActivityType/, '') || 'Other';
    const startStr = a.startDate || '';
    const endStr = a.endDate || startStr;
    const date = dateKey(startStr);
    if (!date) return;
    let dur = num(a.duration);
    if (dur != null) dur = durationToMin(dur, a.durationUnit);
    let kcal = num(a.totalEnergyBurned);
    if (kcal != null) kcal = energyToKcal(kcal, a.totalEnergyBurnedUnit);
    let distM = null;
    const dist = num(a.totalDistance);
    if (dist != null && dist > 0) distM = distanceToM(dist, a.totalDistanceUnit);

    if (inner && inner.includes('<WorkoutStatistics')) {
      const stats = [];
      const re = /<WorkoutStatistics\b[^>]*>/g;
      let m;
      while ((m = re.exec(inner)) !== null) stats.push(attrsOf(m[0]));
      if (kcal == null) {
        const active = stats.find((s) => s.type === 'HKQuantityTypeIdentifierActiveEnergyBurned' && num(s.sum) != null);
        if (active) kcal = energyToKcal(num(active.sum), active.unit);
      }
      if (distM == null) {
        const d = stats.find((s) => /^HKQuantityTypeIdentifierDistance/.test(s.type || '') && num(s.sum) > 0);
        if (d) distM = distanceToM(num(d.sum), d.unit);
      }
    }

    const validStart = appleDate(startStr, new Date(date + 'T12:00:00Z'));
    const endD = appleDate(endStr, null);
    const validEnd = endD && endD >= validStart ? endD : new Date(validStart.getTime() + (dur || 30) * 60_000);
    workouts.push({
      date,
      start: validStart.toISOString(),
      end: validEnd.toISOString(),
      type: rawType.slice(0, 60),
      name: rawType.replace(/([a-z])([A-Z])/g, '$1 $2').slice(0, 80),
      app: String(a.sourceName || 'Apple Health').slice(0, 80),
      durationMin: dur != null && dur >= 0 && dur <= 1440 ? Math.round(dur * 10) / 10 : null,
      activeKcal: kcal != null && kcal >= 0 && kcal <= 20000 ? Math.round(kcal) : null,
      distanceM: distM != null && distM > 0 && distM <= 500000 ? Math.round(distM) : null
    });
    totals.workouts++;
    trim(workouts);
  }

  // Index of the '>' that ends the tag starting at 'from', skipping quoted attribute values.
  function tagEnd(s, from) {
    let q = '';
    for (let i = from; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === q) q = ''; }
      else if (c === '"' || c === "'") q = c;
      else if (c === '>') return i;
    }
    return -1;
  }

  const START_RE = /<(Record|Workout|HealthData)(?=[\s/>])/g;

  function process(final) {
    let pos = 0;
    for (;;) {
      if (current) {
        const close = buf.indexOf('</Workout>', pos);
        if (close === -1) {
          // Keep a small tail in case the closing tag is split across chunks.
          const keep = final ? buf.length : Math.max(pos, buf.length - 12);
          current.inner += buf.slice(pos, keep);
          if (current.inner.length > 2_000_000) current.inner = current.inner.slice(0, 2_000_000);
          pos = keep;
          if (final) { onWorkout(current.open, current.inner); current = null; }
          break;
        }
        current.inner += buf.slice(pos, close);
        onWorkout(current.open, current.inner);
        current = null;
        pos = close + 10;
        continue;
      }
      START_RE.lastIndex = pos;
      const m = START_RE.exec(buf);
      if (!m) {
        // Drop scanned text but keep a tail that could be the start of a split tag.
        pos = final ? buf.length : Math.max(pos, buf.length - 16);
        break;
      }
      const end = tagEnd(buf, m.index);
      if (end === -1) {
        if (final) { pos = buf.length; break; }
        pos = m.index;
        break;
      }
      const openTag = buf.slice(m.index, end + 1);
      const selfClosing = /\/\s*>$/.test(openTag);
      pos = end + 1;
      if (m[1] === 'HealthData') { sawHealthData = true; continue; }
      if (m[1] === 'Record') { onRecord(openTag); continue; }
      if (selfClosing) onWorkout(openTag, '');
      else current = { open: openTag, inner: '' };
    }
    buf = buf.slice(pos);
  }

  return {
    write(chunk) {
      if (chunk) buf += chunk;
      process(false);
    },
    end() {
      process(true);
      const recent = (arr) => {
        arr.sort((a, b) => String(a.date).localeCompare(String(b.date)));
        return arr.length > cap ? arr.slice(arr.length - cap) : arr;
      };
      const w = recent(weights);
      const b = recent(bodyMetrics);
      const wo = recent(workouts);
      return {
        weights: w,
        bodyMetrics: b,
        workouts: wo,
        sawHealthData,
        found: { ...totals },
        capped: totals.weights > w.length || totals.bodyMetrics > b.length || totals.workouts > wo.length
      };
    }
  };
}

function parseAppleHealthXml(text) {
  const p = createAppleHealthParser();
  p.write(String(text || ''));
  return p.end();
}

const parserApi = { createAppleHealthParser, parseAppleHealthXml };
if (typeof module !== 'undefined' && module.exports) module.exports = parserApi;
if (typeof window !== 'undefined') window.AppleHealthParser = parserApi;
})();
