// "This week" progress report: a Dashboard card plus a full view (sheet).
// Data: GET /api/reports/week?offset=N (your own) or GET /api/coach/:id/week?offset=N
// (someone who shares with you; read-only, the server returns only the sections their
// share allows). Simple charts are drawn with plain HTML/SVG. No emails or notifications.
(function () {
  const card = document.getElementById('week-card');
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kgUser = () => typeof settings !== 'undefined' && settings && settings.unit === 'kg';
  const wUnit = () => (kgUser() ? 'kg' : 'lb');
  const toUnit = (lbs) => (kgUser() ? lbs / 2.20462 : lbs);
  const fmtW = (lbs, d = 1) => `${toUnit(lbs).toFixed(d)} ${wUnit()}`;
  const fmtBig = (lbs) => `${Math.round(toUnit(lbs)).toLocaleString()} ${wUnit()}`;
  const signed = (n, d = 1) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n).toFixed(d)}`;
  const day = (k, o = { month: 'short', day: 'numeric' }) => new Date(k + 'T12:00:00').toLocaleDateString(undefined, o);
  const addDays = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const rangeLabel = (r) => `${day(r.start)} – ${day(r.end, r.start.slice(5, 7) === r.end.slice(5, 7) ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`;
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  let backdrop = null;
  let view = { source: 'me', userId: null, name: '', offset: 0, data: null, factsOnly: false };

  // ---------- small charts ----------
  function bars(rows, { max, cls = '' } = {}) {
    const m = max || Math.max(1, ...rows.map((r) => Math.max(r.value || 0, r.compare || 0)));
    return `<div class="wk-bars ${cls}">${rows.map((r) => `
      <div class="wk-bar-row">
        <span class="wk-bar-label">${h(r.label)}</span>
        <span class="wk-bar-track" aria-hidden="true">
          ${r.compare != null ? `<span class="wk-bar wk-bar-prev" style="width:${Math.round((r.compare / m) * 100)}%"></span>` : ''}
          <span class="wk-bar" style="width:${Math.round(((r.value || 0) / m) * 100)}%"></span>
        </span>
        <span class="wk-bar-val">${h(r.text)}</span>
      </div>`).join('')}</div>`;
  }
  function columns(items, { max, line, lineLabel, highlightLast } = {}) {
    const m = Math.max(1, max || 0, line || 0, ...items.map((i) => i.value || 0));
    return `<div class="wk-cols" role="img" aria-label="${h(items.map((i) => `${i.label}: ${i.text || i.value}`).join(', '))}">
      ${line ? `<span class="wk-col-line" style="bottom:calc(18px + ${Math.round((line / m) * 78)}px)"><em>${h(lineLabel || '')}</em></span>` : ''}
      ${items.map((i, k) => `<div class="wk-col${highlightLast && k === items.length - 1 ? ' on' : ''}${i.empty ? ' empty' : ''}"><span class="wk-col-bar" style="height:${Math.max(i.value ? 4 : 0, Math.round(((i.value || 0) / m) * 100))}%"></span><small>${h(i.label)}</small></div>`).join('')}
    </div>`;
  }
  function spark(points) {
    if (!points || points.length < 2) return '';
    const vals = points.map((p) => p.weight);
    const lo = Math.min(...vals); const hi = Math.max(...vals); const span = hi - lo || 1;
    const W = 280; const H = 60;
    const xy = points.map((p, i) => [Math.round((i / (points.length - 1)) * (W - 12)) + 6, Math.round(H - 8 - ((p.weight - lo) / span) * (H - 16))]);
    return `<svg class="wk-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weigh-ins this week"><polyline points="${xy.map((p) => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${xy.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="currentColor"/>`).join('')}</svg>`;
  }

  // ---------- sections ----------
  const empty = (t) => `<p class="hint wk-empty">${h(t)}</p>`;
  function secPRs(d) {
    if (!d.prs) return '';
    const items = d.prs.map((p) => `<li><strong>${h(p.exercise)}</strong>${p.records.map((r) => r.kind === 'weight'
      ? `<span class="wk-pr-tag">Heaviest ${h(fmtW(r.value, 0))}<small>was ${h(fmtW(r.previous, 0))}</small></span>`
      : `<span class="wk-pr-tag wk-pr-e1rm">Est. 1RM ${h(fmtW(r.value, 0))}<small>was ${h(fmtW(r.previous, 0))}${r.set ? ` · from ${h(fmtW(r.set.weight, 0))}×${r.set.reps}` : ''}</small></span>`).join('')}</li>`).join('');
    return `<section class="wk-sec" data-wk-sec="prs"><h3>New PRs <span class="wk-count">${d.prs.length}</span></h3>${d.prs.length ? `<ul class="wk-prs">${items}</ul><p class="hint">Est. 1RM uses the Epley formula on sets of 10 reps or fewer. First-time exercises aren't counted as PRs.</p>` : empty('No new PRs this week. PRs compare your best set with everything you logged before this week.')}</section>`;
  }
  function secVolume(d) {
    const v = d.volume;
    if (!v) return '';
    const head = `<div class="wk-big"><strong>${h(fmtBig(v.total))}</strong>${v.changePct != null ? `<span class="wk-delta ${v.changePct >= 0 ? 'up' : 'down'}">${v.changePct >= 0 ? '▲' : '▼'} ${Math.abs(v.changePct)}% vs last week</span>` : v.previous ? '' : '<span class="hint">No volume last week to compare</span>'}</div>`;
    const rows = v.byGroup.map((g) => ({ label: g.group, value: toUnit(g.volume), compare: toUnit(g.previous), text: Math.round(toUnit(g.volume)).toLocaleString() }));
    return `<section class="wk-sec" data-wk-sec="volume"><h3>Total volume</h3>${v.total || v.previous ? `${head}<p class="hint">Sets × reps × weight on working sets (warm-ups left out). Last week: ${h(fmtBig(v.previous))}.</p>${rows.length ? `${bars(rows)}<p class="wk-legend"><span class="wk-key"></span>This week <span class="wk-key prev"></span>Last week</p>` : ''}` : empty('No weighted sets logged this week yet.')}</section>`;
  }
  function secWorkouts(d) {
    const w = d.workouts;
    if (!w) return '';
    const dots = [];
    for (let i = 0; i < 7; i++) {
      const k = addDays(d.range.start, i);
      const done = w.dates.includes(k);
      const future = d.range.today && k > d.range.today;
      dots.push(`<span class="wk-dot${done ? ' done' : ''}${future ? ' future' : ''}" title="${h(day(k, { weekday: 'long', month: 'short', day: 'numeric' }))}${done ? ': trained' : ''}">${h(day(k, { weekday: 'narrow' }))}</span>`);
    }
    const planned = w.planned != null ? ` <small>of ${w.planned} planned</small>` : '';
    const left = w.daysLeft ? `<p class="hint">${w.daysLeft} day${w.daysLeft === 1 ? '' : 's'} left this week.</p>` : '';
    return `<section class="wk-sec" data-wk-sec="workouts"><h3>Workouts</h3><div class="wk-big"><strong>${w.trainingDays}</strong>${planned} <span class="hint">training day${w.trainingDays === 1 ? '' : 's'} · ${w.sessions} session${w.sessions === 1 ? '' : 's'}</span></div><div class="wk-dots" aria-label="Training days this week">${dots.join('')}</div>${left}${!w.trainingDays ? empty('No workouts logged this week yet.') : ''}</section>`;
  }
  function secStreak(d) {
    const s = d.streak;
    if (!s) return '';
    const items = s.trend.map((t) => ({ label: day(t.weekStart, { month: 'numeric', day: 'numeric' }), value: t.trainingDays, text: `${t.trainingDays} days` }));
    const dir = { up: '▲ Trending up', down: '▼ Fewer days than usual', steady: '● Steady' }[s.direction];
    return `<section class="wk-sec" data-wk-sec="streak"><h3>Streak</h3><div class="wk-big">${s.current != null ? `<strong>${s.current}</strong> <small>day${s.current === 1 ? '' : 's'} in a row${d.range.current ? '' : ' (current streak)'}</small>` : ''}<span class="wk-delta ${s.direction === 'down' ? 'down' : 'up'}">${h(dir)}</span></div>${columns(items, { max: 7, highlightLast: true })}<p class="hint">Training days per week, last ${s.trend.length} weeks (weeks start ${h(WEEKDAYS[d.range.weekStartsOn])}).</p></section>`;
  }
  function secBody(d) {
    if (!('bodyweight' in d)) return '';
    const b = d.bodyweight;
    if (!b) return `<section class="wk-sec" data-wk-sec="bodyweight"><h3>Bodyweight</h3>${empty('No weigh-ins this week.')}</section>`;
    const neutral = b.factsOnly || view.factsOnly;
    const ch = b.change != null ? `<span class="wk-delta ${neutral ? 'neutral' : ''}">${h(signed(toUnit(b.change)))} ${wUnit()} <small>(${h(b.changeBasis)})</small></span>` : '';
    return `<section class="wk-sec" data-wk-sec="bodyweight"><h3>Bodyweight</h3><div class="wk-big"><strong>${h(fmtW(b.average))}</strong> <small>average</small>${ch}</div><div class="wk-spark-wrap">${spark(b.points)}</div><p class="hint">${b.weighIns} weigh-in${b.weighIns === 1 ? '' : 's'} · ${h(fmtW(b.first))} → ${h(fmtW(b.last))}</p></section>`;
  }
  function secNutrition(d) {
    if (!('nutrition' in d)) return '';
    const n = d.nutrition;
    if (!n) return `<section class="wk-sec" data-wk-sec="nutrition"><h3>Nutrition</h3>${empty('No food logged this week.')}</section>`;
    const items = [];
    for (let i = 0; i < 7; i++) {
      const k = addDays(d.range.start, i);
      const hit = n.days.find((x) => x.date === k);
      items.push({ label: day(k, { weekday: 'narrow' }), value: hit ? hit.calories : 0, text: hit ? `${hit.calories} kcal` : 'not logged', empty: !hit });
    }
    const t = n.target;
    const adherence = t ? `<div class="wk-pills"><span class="wk-pill"><strong>${n.daysOnTarget}/${n.daysLogged}</strong> days within 10% of ${t.calories} kcal</span>${n.daysProteinMet != null ? `<span class="wk-pill"><strong>${n.daysProteinMet}/${n.daysLogged}</strong> days protein ≥ 90% of ${t.protein} g</span>` : ''}</div>` : '';
    return `<section class="wk-sec" data-wk-sec="nutrition"><h3>Nutrition</h3><div class="wk-big"><strong>${n.daysLogged}</strong> <small>of 7 days logged</small></div>${adherence}${columns(items, { line: t ? t.calories : 0, lineLabel: t ? 'target' : '' })}<p class="hint">Average ${n.avgCalories.toLocaleString()} kcal and ${n.avgProtein} g protein on logged days.${n.factsOnly ? ' Facts only for members under 18: no calorie targets.' : ''}</p></section>`;
  }

  function reportHtml(d) {
    if (!d) return '<p class="hint">Loading…</p>';
    const parts = [secWorkouts(d), secPRs(d), secVolume(d), secStreak(d), secBody(d), secNutrition(d)].filter(Boolean).join('');
    const intro = d.empty ? `<div class="wk-empty-week"><strong>${d.range.current ? 'Nothing logged yet this week.' : 'Nothing logged this week.'}</strong><span class="hint">${d.range.current ? 'Log a workout, a weigh-in, or a meal and this report fills in.' : 'Pick another week with the arrows.'}</span></div>` : '';
    return intro + parts;
  }

  // ---------- full view ----------
  function ensureSheet() {
    if (backdrop) return backdrop;
    backdrop = document.createElement('div');
    backdrop.id = 'wk-sheet';
    backdrop.className = 'sheet-backdrop wk-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = '<div class="sheet wk-sheetbox" role="dialog" aria-modal="true" aria-labelledby="wk-title"><div class="sheet-grip" aria-hidden="true"></div><div class="wk-body"></div></div>';
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', onClick);
    backdrop.addEventListener('change', onChange);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && backdrop && !backdrop.hidden) close(); });
    return backdrop;
  }
  function renderSheet() {
    const b = ensureSheet();
    const d = view.data;
    const r = d && d.range;
    const ws = r ? r.weekStartsOn : 1;
    const own = view.source === 'me';
    b.querySelector('.wk-body').innerHTML = `
      <div class="sheet-head"><div><div class="summary-kicker">${own ? 'Weekly report' : `Weekly report · ${h(view.name)} · read-only`}</div><h2 id="wk-title" class="food-sheet-title">${r ? (r.current ? 'This week' : view.offset === -1 ? 'Last week' : 'Week of ' + h(day(r.start))) : 'This week'}</h2></div><button type="button" class="btn btn-ghost btn-sm" data-wk-close aria-label="Close">✕</button></div>
      <div class="wk-nav">
        <button type="button" class="btn btn-secondary btn-sm" data-wk-prev aria-label="Previous week">‹</button>
        <span class="wk-range">${r ? h(rangeLabel(r)) : ''}</span>
        <button type="button" class="btn btn-secondary btn-sm" data-wk-next aria-label="Next week" ${view.offset >= 0 ? 'disabled' : ''}>›</button>
      </div>
      ${own ? `<label class="wk-start">Week starts on <select id="wk-start">${[1, 0, 6].map((n) => `<option value="${n}"${n === ws ? ' selected' : ''}>${WEEKDAYS[n]}</option>`).join('')}</select></label>` : ''}
      ${view.factsOnly ? '<p class="chip chip-static">Under 18 · facts only</p>' : ''}
      <div class="wk-report">${reportHtml(d)}</div>
      ${!own ? '<p class="hint">Only what this person shares with you is shown. You can\'t change anything here.</p>' : ''}`;
  }
  async function fetchView() {
    const q = `?offset=${view.offset}`;
    if (view.source === 'coach') {
      const out = await api(`/coach/${encodeURIComponent(view.userId)}/week${q}`);
      view.factsOnly = !!out.factsOnly;
      view.name = (out.person && (out.person.displayName || out.person.username)) || view.name;
      return out.report;
    }
    return api(`/reports/week${q}`);
  }
  async function open(opts = {}) {
    view = { source: opts.userId ? 'coach' : 'me', userId: opts.userId || null, name: opts.name || '', offset: opts.offset || 0, data: null, factsOnly: false };
    const b = ensureSheet();
    b.hidden = false;
    document.body.classList.add('sheet-open');
    renderSheet();
    try { view.data = await fetchView(); } catch (err) { view.data = null; b.querySelector('.wk-report').innerHTML = `<p class="hint">${h(err.message || 'Could not load this report')}</p>`; return; }
    renderSheet();
    const btn = b.querySelector('[data-wk-close]');
    if (btn) btn.focus({ preventScroll: true });
  }
  function close() {
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.classList.remove('sheet-open');
  }
  async function step(delta) {
    view.offset = Math.min(0, view.offset + delta);
    view.data = null;
    renderSheet();
    try { view.data = await fetchView(); } catch (err) { toast(err.message); }
    renderSheet();
  }
  function onClick(e) {
    if (e.target === backdrop || e.target.closest('[data-wk-close]')) { close(); return; }
    if (e.target.closest('[data-wk-prev]')) { step(-1); return; }
    if (e.target.closest('[data-wk-next]')) { step(1); }
  }
  async function onChange(e) {
    if (e.target.id !== 'wk-start') return;
    try {
      const saved = await api('/settings/week-start', { method: 'PUT', body: JSON.stringify({ weekStartsOn: Number(e.target.value) }) });
      if (typeof settings !== 'undefined' && settings) settings.weekStartsOn = Number(e.target.value);
      view.data = await fetchView();
      renderSheet();
      loadCard();
      if (!(saved && saved.demo)) toast('Week start saved');
    } catch (err) { toast(err.message); }
  }

  // ---------- dashboard card ----------
  async function loadCard() {
    if (!card) return;
    let d;
    try { d = await api('/reports/week'); } catch (_) { card.hidden = true; return; }
    card.hidden = false;
    const w = d.workouts || {};
    const v = d.volume || {};
    const stat = (label, value, sub, cls = '') => `<div class="stat wk-stat ${cls}"><div class="value">${value}</div><div class="label">${h(label)}</div>${sub ? `<div class="wk-stat-sub">${sub}</div>` : ''}</div>`;
    const b = d.bodyweight;
    const n = d.nutrition;
    const fourth = b ? stat('Weight change', b.change != null ? `${h(signed(toUnit(b.change)))}` : h(fmtW(b.average)), b.change != null ? wUnit() : 'average')
      : n ? stat('Food logged', `${n.daysLogged}/7`, 'days')
        : stat('Weight change', '—', 'no weigh-ins');
    const trend = d.streak ? columns(d.streak.trend.map((t) => ({ label: day(t.weekStart, { month: 'numeric', day: 'numeric' }), value: t.trainingDays, text: `${t.trainingDays} days` })), { max: 7, highlightLast: true }) : '';
    card.innerHTML = `
      <div class="flex-between"><h2 style="margin:0">This week</h2><span class="hint">${h(rangeLabel(d.range))}</span></div>
      ${d.empty ? '<p class="hint wk-card-empty">Nothing logged yet this week. Your report fills in as you log workouts, weigh-ins, and meals.</p>' : ''}
      <div class="stats-grid wk-stats">
        ${stat('Workouts', `${w.trainingDays || 0}${w.planned != null ? `<small>/${w.planned}</small>` : ''}`, 'days trained')}
        ${stat('Volume', v.total ? Math.round(toUnit(v.total)).toLocaleString() : '0', v.changePct != null ? `<span class="wk-delta ${v.changePct >= 0 ? 'up' : 'down'}">${v.changePct >= 0 ? '▲' : '▼'} ${Math.abs(v.changePct)}%</span>` : wUnit())}
        ${stat('New PRs', String((d.prs || []).length), (d.prs || []).length ? h(d.prs[0].exercise) : 'this week')}
        ${fourth}
      </div>
      ${trend ? `<div class="wk-card-trend"><span class="hint">Training days, last ${d.streak.trend.length} weeks</span>${trend}</div>` : ''}
      <button type="button" class="btn btn-ghost-outline btn-block" data-wk-open>See full report</button>`;
  }
  if (card) card.addEventListener('click', (e) => { if (e.target.closest('[data-wk-open]')) open(); });

  window.WeeklyReport = { loadCard, open, close, reportHtml, get view() { return view; } };
})();
