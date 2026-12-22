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

  // Reads an Apple Health export (export.xml, or the export.zip from the Health app) in chunks
  // and keeps only weight, body-fat and workout entries, so large exports don't exhaust phone memory.
  async function readAppleHealthFile(file, onProgress) {
    const P = window.AppleHealthParser;
    if (!P) throw new Error('The Apple Health reader did not load. Reload the page and try again.');
    const parser = P.createAppleHealthParser({ cap: 20000 });
    const decoder = new TextDecoder('utf-8');
    let bytes = 0;
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    const isZip = head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && (head[2] === 3 || head[2] === 5 || head[2] === 7);
    let stream;
    if (isZip) {
      stream = await openExportXmlFromZip(file);
    } else {
      stream = file.stream();
    }
    const reader = stream.getReader();
    let looksXml = isZip;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      const text = decoder.decode(value, { stream: true });
      parser.write(text);
      if (onProgress) onProgress(bytes, file.size);
      if (!looksXml && bytes > 0) looksXml = true; // content check happens after parsing via sawHealthData
    }
    parser.write(decoder.decode());
    const out = parser.end();
    out.sourceZip = isZip;
    return out;
  }

  // Minimal ZIP reader: finds apple_health_export/export.xml in the central directory and streams it
  // through DecompressionStream (supported by Safari 16.4+, Chrome 80+).
  async function openExportXmlFromZip(file) {
    const size = file.size;
    const tailLen = Math.min(size, 65557 + 20);
    const tail = new DataView(await file.slice(size - tailLen, size).arrayBuffer());
    let eocd = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('That .zip could not be read. Unzip it and choose export.xml instead.');
    let entries = tail.getUint16(eocd + 10, true);
    let cdSize = tail.getUint32(eocd + 12, true);
    let cdOffset = tail.getUint32(eocd + 16, true);
    const eocdAbs = size - tailLen + eocd;
    if (entries === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
      // ZIP64
      const locOff = eocdAbs - 20;
      if (locOff < 0) throw new Error('That .zip could not be read. Unzip it and choose export.xml instead.');
      const loc = new DataView(await file.slice(locOff, locOff + 20).arrayBuffer());
      if (loc.getUint32(0, true) !== 0x07064b50) throw new Error('That .zip could not be read. Unzip it and choose export.xml instead.');
      const z64Off = Number(loc.getBigUint64(8, true));
      const z64 = new DataView(await file.slice(z64Off, z64Off + 56).arrayBuffer());
      if (z64.getUint32(0, true) !== 0x06064b50) throw new Error('That .zip could not be read. Unzip it and choose export.xml instead.');
      entries = Number(z64.getBigUint64(32, true));
      cdSize = Number(z64.getBigUint64(40, true));
      cdOffset = Number(z64.getBigUint64(48, true));
    }
    const cd = new DataView(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
    const nameDec = new TextDecoder('utf-8');
    let p = 0;
    let found = null;
    for (let n = 0; n < entries && p + 46 <= cd.byteLength; n++) {
      if (cd.getUint32(p, true) !== 0x02014b50) break;
      const flags = cd.getUint16(p + 8, true);
      const method = cd.getUint16(p + 10, true);
      let csize = cd.getUint32(p + 20, true);
      const nameLen = cd.getUint16(p + 28, true);
      const extraLen = cd.getUint16(p + 30, true);
      const commentLen = cd.getUint16(p + 32, true);
      let localOff = cd.getUint32(p + 42, true);
      const name = nameDec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
      // ZIP64 extra field
      if (csize === 0xffffffff || localOff === 0xffffffff) {
        let e = p + 46 + nameLen;
        const eEnd = e + extraLen;
        while (e + 4 <= eEnd) {
          const id = cd.getUint16(e, true);
          const len = cd.getUint16(e + 2, true);
          if (id === 0x0001) {
            let q = e + 4;
            // uncompressed size comes first if it is 0xffffffff (skip it)
            const usize = cd.getUint32(p + 24, true);
            if (usize === 0xffffffff) q += 8;
            if (csize === 0xffffffff) { csize = Number(cd.getBigUint64(q, true)); q += 8; }
            if (localOff === 0xffffffff) { localOff = Number(cd.getBigUint64(q, true)); }
            break;
          }
          e += 4 + len;
        }
      }
      const base = name.split('/').pop().toLowerCase();
      if (base === 'export.xml' && !name.includes('__MACOSX')) {
        found = { flags, method, csize, localOff };
        if (name.toLowerCase().includes('apple_health_export/')) break;
      }
      p += 46 + nameLen + extraLen + commentLen;
    }
    if (!found) throw new Error('No export.xml was found inside that .zip. Choose the export.zip from the Health app, or unzip it and choose export.xml.');
    if (found.flags & 0x1) throw new Error('That .zip is password-protected. Unzip it and choose export.xml.');
    const lh = new DataView(await file.slice(found.localOff, found.localOff + 30).arrayBuffer());
    if (lh.getUint32(0, true) !== 0x04034b50) throw new Error('That .zip could not be read. Unzip it and choose export.xml.');
    const dataStart = found.localOff + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    const raw = file.slice(dataStart, dataStart + found.csize).stream();
    if (found.method === 0) return raw;
    if (found.method !== 8) throw new Error('That .zip uses an unsupported compression method. Unzip it and choose export.xml.');
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open .zip files. Unzip export.zip first, then choose export.xml.');
    return raw.pipeThrough(new DecompressionStream('deflate-raw'));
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
    const accept = state.kind === 'apple_health_xml' ? '.xml,.zip,text/xml,application/xml,application/zip,application/x-zip-compressed' : '.csv,text/csv';
    root.innerHTML = `
      <h2>Import data from other apps</h2>
      <p class="hint card-intro">Bring in weigh-ins from <strong>Fitdays</strong> or workouts &amp; body stats from <strong>Apple Health</strong> (which can receive EGYM &amp; YMCA cardio sessions from the EGYM app).</p>
      <details class="imp-help">
        <summary>What connects automatically vs. file import?</summary>
        <ul class="hint imp-help-list">
          <li><strong>Fitdays scale:</strong> Fitdays has no public web API. Export a CSV from Fitdays (Reports → Share → CSV) and upload it below, or sync Fitdays to Apple Health.</li>
          <li><strong>EGYM &amp; YMCA cardio:</strong> EGYM's API is gym-operator-only. Connect the EGYM Member App to Apple Health (iPhone) or Health Connect (Android). On iPhone, export Apple Health (Health app → Profile → Export All Health Data → you can upload <code>export.zip</code> directly, or unzip it and upload <code>export.xml</code>) and import it here.</li>
          <li><strong>Web browser limit:</strong> Web apps cannot read Apple Health directly; file import keeps your data private and de-duplicates automatically.</li>
        </ul>
      </details>
      <div class="seg-tabs imp-tabs" role="tablist">
        <button type="button" class="seg-tab${state.kind === 'fitdays_csv' ? ' active' : ''}" data-imp-kind="fitdays_csv">Fitdays CSV</button>
        <button type="button" class="seg-tab${state.kind === 'apple_health_xml' ? ' active' : ''}" data-imp-kind="apple_health_xml">Apple Health</button>
        <button type="button" class="seg-tab${state.kind === 'workout_csv' ? ' active' : ''}" data-imp-kind="workout_csv">Gym / Cardio CSV</button>
      </div>
      <div class="form-row">
        <label for="imp-file">${state.kind === 'apple_health_xml' ? 'Choose Apple Health export.zip or export.xml' : 'Choose CSV file'}</label>
        <input type="file" id="imp-file" accept="${accept}" />
        ${state.fileName ? `<p class="hint">Selected: <strong>${h(state.fileName)}</strong></p>` : ''}
      </div>
      ${state.error ? `<p class="error-msg">${h(state.error)}</p>` : ''}
      ${state.reading ? `<p class="hint" id="imp-reading">${h(state.reading)}</p>` : ''}
      ${state.healthNote && state.kind === 'apple_health_xml' ? `<p class="hint">${h(state.healthNote)}</p>` : ''}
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
      state.preview = null;
      if (state.kind === 'apple_health_xml') {
        state.busy = true;
        state.reading = 'Reading file…';
        render();
        readAppleHealthFile(file, (done, total) => {
          const pct = total ? Math.min(99, Math.round((done / total) * 100)) : 0;
          const el = document.getElementById('imp-reading');
          if (el) el.textContent = `Reading file… ${pct}%`;
        }).then((parsed) => {
          state.busy = false;
          state.reading = '';
          const none = !parsed.weights.length && !parsed.bodyMetrics.length && !parsed.workouts.length;
          if (!parsed.sawHealthData && none) {
            state.parsedXml = null;
            state.error = 'That file does not look like an Apple Health export. Choose export.zip from the Health app, or the export.xml inside it.';
            render();
            return;
          }
          state.parsedXml = { weights: parsed.weights, bodyMetrics: parsed.bodyMetrics, workouts: parsed.workouts };
          state.csvText = '';
          state.healthNote = parsed.capped
            ? `This export has more entries than can be imported at once, so only the most recent ${parsed.weights.length} weigh-ins, ${parsed.bodyMetrics.length} body-fat readings and ${parsed.workouts.length} workouts were kept.`
            : '';
          runPreview();
        }).catch((err) => {
          state.busy = false;
          state.reading = '';
          state.parsedXml = null;
          state.error = (err && err.message) || 'Could not read that file.';
          render();
        });
        return;
      }
      if (/\.zip$/i.test(file.name)) {
        state.error = 'Please choose the CSV file itself, not a .zip.';
        render();
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        state.csvText = String(reader.result || '');
        state.parsedXml = null;
        runPreview();
      };
      reader.onerror = () => { state.error = 'Could not read that file.'; render(); };
      reader.readAsText(file);
    }
  });

  render();
  window.DataImport = { render };
})();
