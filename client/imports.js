// File-based data importer: Fitdays CSV, Apple Health export.xml, and generic workout CSV.
(function () {
  const root = document.getElementById('data-import-card');
  if (!root) return;

  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let state = {
    kind: 'fitdays_csv',
    fileName: '',
    csvText: '',
    parsedXml: null,
    mapping: {},
    preview: null,
    overwrite: false,
    busy: false,
    message: '',
    error: ''
  };

  function parseAppleHealthXmlClient(text) {
    const KG_TO_LB = 2.2046226218;
    const MI_TO_M = 1609.344;
    const weights = [];
    const bodyMetrics = [];
    const workouts = [];
    const attr = (tag, name) => {
      const m = tag.match(new RegExp(name + '="([^"]*)"'));
      return m ? m[1] : '';
    };
    const normDate = (s) => {
      const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})/);
      return m ? m[1] : '';
    };

    const recRe = /<Record\b[^>]*?\/>/g;
    let m;
    while ((m = recRe.exec(text)) !== null && (weights.length + bodyMetrics.length) < 5000) {
      const tag = m[0];
      const type = attr(tag, 'type');
      if (type === 'HKQuantityTypeIdentifierBodyMass') {
        const date = normDate(attr(tag, 'startDate') || attr(tag, 'creationDate'));
        const val = parseFloat(attr(tag, 'value'));
        const unit = attr(tag, 'unit').toLowerCase();
        if (date && Number.isFinite(val) && val > 0) {
          const lbs = unit.includes('kg') ? val * KG_TO_LB : val;
          if (lbs >= 30 && lbs <= 1000) weights.push({ date, weight: Math.round(lbs * 10) / 10, note: 'Imported from Apple Health' });
        }
      } else if (type === 'HKQuantityTypeIdentifierBodyFatPercentage') {
        const date = normDate(attr(tag, 'startDate') || attr(tag, 'creationDate'));
        const val = parseFloat(attr(tag, 'value'));
        if (date && Number.isFinite(val) && val > 0) {
          const pct = val <= 1 ? val * 100 : val;
          if (pct >= 1 && pct <= 70) bodyMetrics.push({ date, bodyFatPct: Math.round(pct * 10) / 10, note: 'Imported from Apple Health' });
        }
      }
    }

    const woRe = /<Workout\b[^>]*?>/g;
    while ((m = woRe.exec(text)) !== null && workouts.length < 5000) {
      const tag = m[0];
      const rawType = attr(tag, 'workoutActivityType').replace(/^HKWorkoutActivityType/, '') || 'Other';
      const start = attr(tag, 'startDate');
      const end = attr(tag, 'endDate') || start;
      const date = normDate(start);
      if (!date) continue;
      const dur = parseFloat(attr(tag, 'duration'));
      const kcal = parseFloat(attr(tag, 'totalEnergyBurned'));
      const dist = parseFloat(attr(tag, 'totalDistance'));
      const distUnit = attr(tag, 'totalDistanceUnit').toLowerCase();
      let distanceM = null;
      if (Number.isFinite(dist) && dist > 0) {
        if (distUnit.includes('mi')) distanceM = Math.round(dist * MI_TO_M);
        else if (distUnit.includes('km')) distanceM = Math.round(dist * 1000);
        else distanceM = Math.round(dist);
      }
      workouts.push({
        date,
        start,
        end,
        type: rawType.slice(0, 60),
        name: rawType.replace(/([a-z])([A-Z])/g, '$1 $2').slice(0, 80),
        app: (attr(tag, 'sourceName') || 'Apple Health').slice(0, 80),
        durationMin: Number.isFinite(dur) ? Math.round(dur * 10) / 10 : null,
        activeKcal: Number.isFinite(kcal) ? Math.round(kcal) : null,
        distanceM
      });
    }
    return { weights, bodyMetrics, workouts };
  }

  function buildPayload() {
    if (state.kind === 'apple_health_xml') {
      return { kind: 'apple_health_xml', parsed: state.parsedXml || { weights: [], bodyMetrics: [], workouts: [] }, overwriteExisting: state.overwrite };
    }
    return { kind: state.kind, csvText: state.csvText, mapping: state.mapping, overwriteExisting: state.overwrite };
  }

  async function runPreview(keepMessage = false) {
    state.busy = true;
    state.error = '';
    if (!keepMessage) state.message = '';
    render();
    try {
      const res = await api('/imports/preview', { method: 'POST', body: JSON.stringify(buildPayload()) });
      state.preview = res;
      if (res.mapping) state.mapping = { ...res.mapping };
    } catch (err) {
      state.error = err.message || 'Could not preview file';
      state.preview = null;
    } finally {
      state.busy = false;
      render();
    }
  }

  async function runCommit() {
    state.busy = true;
    state.error = '';
    state.message = '';
    render();
    try {
      const res = await api('/imports/commit', { method: 'POST', body: JSON.stringify(buildPayload()) });
      const im = res.imported || {};
      const parts = [];
      if (im.weightsAdded || im.weightsUpdated) parts.push(`${im.weightsAdded} weight(s) added${im.weightsUpdated ? `, ${im.weightsUpdated} updated` : ''}`);
      if (im.bodyAdded || im.bodyUpdated) parts.push(`${im.bodyAdded} body metric(s) added${im.bodyUpdated ? `, ${im.bodyUpdated} updated` : ''}`);
      if (im.workoutsAdded) parts.push(`${im.workoutsAdded} workout(s) added`);
      const skipped = (im.weightsSkipped || 0) + (im.bodySkipped || 0) + (im.workoutsSkipped || 0);
      if (skipped) parts.push(`${skipped} duplicate(s) skipped`);
      state.message = parts.length ? `Import complete: ${parts.join(' · ')}.` : 'Nothing new to import (all rows already exist).';
      if (typeof toast === 'function') toast('Import complete');
      await runPreview(true);
      if (typeof loadWeights === 'function') loadWeights();
    } catch (err) {
      state.error = err.message || 'Import failed';
      state.busy = false;
      render();
    }
  }

  function mappingSelect(field, label, headers) {
    const cur = state.mapping[field] || '';
    return `<div class="form-row">
      <label>${h(label)}</label>
      <select data-imp-map="${h(field)}">
        <option value="">— Skip —</option>
        ${headers.map((col) => `<option value="${h(col)}"${col === cur ? ' selected' : ''}>${h(col)}</option>`).join('')}
      </select>
    </div>`;
  }

  function renderMapping() {
    const p = state.preview;
    if (!p || state.kind === 'apple_health_xml' || !p.headers || !p.headers.length) return '';
    if (state.kind === 'workout_csv') {
      return `<div class="imp-map-box">
        <h3 class="section-label">Column mapping</h3>
        <div class="grid-2 form-grid">
          ${mappingSelect('date', 'Date column', p.headers)}
          ${mappingSelect('name', 'Activity / Workout', p.headers)}
          ${mappingSelect('durationMin', 'Duration (min)', p.headers)}
          ${mappingSelect('activeKcal', 'Calories', p.headers)}
          ${mappingSelect('distance', 'Distance', p.headers)}
          ${mappingSelect('app', 'App / Machine', p.headers)}
          <div class="form-row">
            <label>Distance unit</label>
            <select data-imp-map="distanceUnit">
              <option value="mi"${(state.mapping.distanceUnit || 'mi') === 'mi' ? ' selected' : ''}>Miles (mi)</option>
              <option value="km"${state.mapping.distanceUnit === 'km' ? ' selected' : ''}>Kilometers (km)</option>
              <option value="m"${state.mapping.distanceUnit === 'm' ? ' selected' : ''}>Meters (m)</option>
            </select>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="imp-remap">Refresh preview</button>
      </div>`;
    }
    return `<div class="imp-map-box">
      <h3 class="section-label">Column mapping &amp; units</h3>
      <div class="grid-2 form-grid">
        ${mappingSelect('date', 'Date / Time column', p.headers)}
        ${mappingSelect('weight', 'Weight column', p.headers)}
        ${mappingSelect('bodyFatPct', 'Body fat % column', p.headers)}
        ${mappingSelect('waist', 'Waist column (optional)', p.headers)}
        <div class="form-row">
          <label>Weight unit in file</label>
          <select data-imp-map="weightUnit">
            <option value="lb"${(state.mapping.weightUnit || 'lb') === 'lb' ? ' selected' : ''}>Pounds (lb)</option>
            <option value="kg"${state.mapping.weightUnit === 'kg' ? ' selected' : ''}>Kilograms (kg)</option>
          </select>
        </div>
        <div class="form-row">
          <label>Measurement unit</label>
          <select data-imp-map="measureUnit">
            <option value="in"${(state.mapping.measureUnit || 'in') === 'in' ? ' selected' : ''}>Inches (in)</option>
            <option value="cm"${state.mapping.measureUnit === 'cm' ? ' selected' : ''}>Centimeters (cm)</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="imp-remap">Refresh preview</button>
    </div>`;
  }

  function renderPreview() {
    const p = state.preview;
    if (!p) return '';
    const s = p.summary;
    const totalNew = s.weights.newCount + s.bodyMetrics.newCount + s.workouts.newCount;
    const totalDup = s.weights.duplicateCount + s.bodyMetrics.duplicateCount + s.workouts.duplicateCount;
    const sampleRows = [];
    for (const w of (p.samples.weights || []).slice(0, 4)) sampleRows.push(`<tr><td>${h(w.date)}</td><td>Weight</td><td>${h(w.weight)} lb</td></tr>`);
    for (const b of (p.samples.bodyMetrics || []).slice(0, 3)) sampleRows.push(`<tr><td>${h(b.date)}</td><td>Body</td><td>${b.bodyFatPct != null ? h(b.bodyFatPct) + '% BF' : ''}${b.waistCm != null ? ' · ' + h(b.waistCm) + ' cm waist' : ''}</td></tr>`);
    for (const wo of (p.samples.workouts || []).slice(0, 4)) sampleRows.push(`<tr><td>${h(wo.date)}</td><td>${h(wo.name)}</td><td>${wo.durationMin != null ? h(wo.durationMin) + ' min' : ''}${wo.activeKcal != null ? ' · ' + h(wo.activeKcal) + ' kcal' : ''} (${h(wo.app)})</td></tr>`);

    return `<div class="imp-preview">
      <div class="imp-stats">
        <div class="imp-stat"><strong>${totalNew}</strong><span>New entries</span></div>
        <div class="imp-stat"><strong>${totalDup}</strong><span>Already on file</span></div>
        <div class="imp-stat"><strong>${s.skippedInvalid}</strong><span>Skipped / blank</span></div>
      </div>
      ${sampleRows.length ? `<table class="imp-table"><thead><tr><th>Date</th><th>Type</th><th>Value</th></tr></thead><tbody>${sampleRows.join('')}</tbody></table>` : '<p class="hint">No valid rows matched the current column mapping.</p>'}
      ${(s.weights.duplicateCount > 0 || s.bodyMetrics.duplicateCount > 0) ? `<label class="check-row" style="margin-top:8px"><input type="checkbox" id="imp-overwrite"${state.overwrite ? ' checked' : ''} /> Overwrite existing weight/body entries on matching dates</label>` : ''}
      <div class="card-actions">
        <button type="button" class="btn btn-primary" id="imp-commit"${state.busy || (totalNew === 0 && !state.overwrite) ? ' disabled' : ''}>${state.busy ? 'Importing…' : `Import ${totalNew > 0 ? totalNew + ' new' : 'data'}`}</button>
      </div>
    </div>`;
  }

  function render() {
    const accept = state.kind === 'apple_health_xml' ? '.xml,text/xml,application/xml' : '.csv,text/csv';
    root.innerHTML = `
      <h2>Import data from other apps</h2>
      <p class="hint card-intro">Bring in weigh-ins from <strong>Fitdays</strong> or workouts &amp; body stats from <strong>Apple Health</strong> (which can receive EGYM &amp; YMCA cardio sessions from the EGYM app).</p>
      <details class="imp-help">
        <summary>What connects automatically vs. file import?</summary>
        <ul class="hint imp-help-list">
          <li><strong>Fitdays scale:</strong> Fitdays has no public web API. Export a CSV from Fitdays (Reports → Share → CSV) and upload it below, or sync Fitdays to Apple Health.</li>
          <li><strong>EGYM &amp; YMCA cardio:</strong> EGYM's API is gym-operator-only. Connect the EGYM Member App to Apple Health (iPhone) or Health Connect (Android). On iPhone, export Apple Health (Health app → Profile → Export All Health Data → unzip <code>export.xml</code>) and import it here.</li>
          <li><strong>Web browser limit:</strong> Web apps cannot read Apple Health directly; file import keeps your data private and de-duplicates automatically.</li>
        </ul>
      </details>
      <div class="seg-tabs imp-tabs" role="tablist">
        <button type="button" class="seg-tab${state.kind === 'fitdays_csv' ? ' active' : ''}" data-imp-kind="fitdays_csv">Fitdays CSV</button>
        <button type="button" class="seg-tab${state.kind === 'apple_health_xml' ? ' active' : ''}" data-imp-kind="apple_health_xml">Apple Health XML</button>
        <button type="button" class="seg-tab${state.kind === 'workout_csv' ? ' active' : ''}" data-imp-kind="workout_csv">Gym / Cardio CSV</button>
      </div>
      <div class="form-row">
        <label for="imp-file">${state.kind === 'apple_health_xml' ? 'Choose Apple Health export.xml' : 'Choose CSV file'}</label>
        <input type="file" id="imp-file" accept="${accept}" />
        ${state.fileName ? `<p class="hint">Selected: <strong>${h(state.fileName)}</strong></p>` : ''}
      </div>
      ${state.error ? `<p class="error-msg">${h(state.error)}</p>` : ''}
      ${state.message ? `<p class="ok-msg">${h(state.message)}</p>` : ''}
      ${renderMapping()}
      ${renderPreview()}
    `;
  }

  root.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-imp-kind]');
    if (tab) {
      state.kind = tab.dataset.impKind;
      state.fileName = '';
      state.csvText = '';
      state.parsedXml = null;
      state.mapping = {};
      state.preview = null;
      state.error = '';
      state.message = '';
      render();
      return;
    }
    if (e.target.id === 'imp-remap') { runPreview(); return; }
    if (e.target.id === 'imp-commit') { runCommit(); return; }
  });

  root.addEventListener('change', (e) => {
    if (e.target.id === 'imp-overwrite') {
      state.overwrite = !!e.target.checked;
      render();
      return;
    }
    const mapField = e.target.dataset && e.target.dataset.impMap;
    if (mapField) {
      state.mapping[mapField] = e.target.value;
      return;
    }
    if (e.target.id === 'imp-file') {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      state.fileName = file.name;
      state.mapping = {};
      state.error = '';
      state.message = '';
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        if (state.kind === 'apple_health_xml') {
          state.parsedXml = parseAppleHealthXmlClient(text);
          state.csvText = '';
        } else {
          state.csvText = text;
          state.parsedXml = null;
        }
        runPreview();
      };
      reader.onerror = () => { state.error = 'Could not read that file.'; render(); };
      reader.readAsText(file);
    }
  });

  render();
  window.DataImport = { render };
})();
