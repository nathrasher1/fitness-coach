// Day-one setup: goal → training days → lifting goals (optional) → sport (optional) → current weight.
// Shown after sign-up, or once when key fields are missing. Saves through
// POST /api/onboarding (server applies the under-18 rules), then fills Home with
// a starter plan. "Skip for now" never asks again; everything stays editable later.
(function () {
  const sheet = document.getElementById('onboarding-sheet');
  if (!sheet) return;
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SPORTS = ['Running', 'Soccer', 'Basketball', 'Wrestling', 'Swimming', 'Powerlifting', 'Football', 'Baseball', 'Volleyball', 'Track and field', 'Cycling', 'Tennis', 'Brazilian jiu-jitsu', 'Hockey', 'Lacrosse', 'CrossFit', 'Rowing', 'Triathlon'];
  const STEPS = ['goal', 'days', 'training', 'sport', 'weight'];
  let st = null;
  let step = 0;
  let answers = {};
  let opener = null;

  const kg = () => typeof settings !== 'undefined' && settings && settings.unit === 'kg';
  const cmUnit = () => typeof settings !== 'undefined' && settings && settings.lengthUnit === 'cm';
  const adult = () => st && st.group === 'adult';

  function stepHtml() {
    const key = STEPS[step];
    if (key === 'goal') {
      return `<h2 class="ob-q" id="ob-title">What's your main goal?</h2>
        <p class="hint">${adult() ? 'You can change this anytime on Goals.' : 'You can change this anytime. For members under 18 the app focuses on fuel for growth and training.'}</p>
        <div class="ob-options" role="radiogroup" aria-labelledby="ob-title">${st.goals.map((g) => `<button type="button" role="radio" class="ob-opt${answers.goal === g.key ? ' on' : ''}" aria-checked="${answers.goal === g.key}" data-goal="${h(g.key)}">${h(g.label)}</button>`).join('')}</div>`;
    }
    if (key === 'days') {
      const d = answers.daysPerWeek || 3;
      return `<h2 class="ob-q" id="ob-title">How many days a week do you train?</h2>
        <p class="hint">Count lifting, practices, and classes. Rest days are planned, so they never break your streak.</p>
        <div class="ob-days" role="radiogroup" aria-labelledby="ob-title">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button type="button" role="radio" class="ob-day${d === n ? ' on' : ''}" aria-checked="${d === n}" aria-label="${n} day${n === 1 ? '' : 's'} a week" data-days="${n}">${n}</button>`).join('')}</div>`;
    }
    if (key === 'training') {
      const P = window.Progression;
      const keys = P ? P.TRAINING_GOAL_KEYS : [];
      const lab = (k) => (P && P.TRAINING_GOALS[k] ? P.TRAINING_GOALS[k] : { label: k, repLabel: '' });
      const main = answers.trainingGoal || '';
      const sec = answers.secondaryGoal || '';
      const opt = (attr, val, on, label, sub, disabled) => `<button type="button" role="radio" class="ob-opt ob-opt-sm${on ? ' on' : ''}" aria-checked="${on}" ${attr}="${h(val)}"${disabled ? ' disabled' : ''}>${h(label)}${sub ? `<small>${h(sub)}</small>` : ''}</button>`;
      return `<h2 class="ob-q" id="ob-title">How do you want to lift? <span class="ob-opt-tag">Optional</span></h2>
        <p class="hint">Sets the rep ranges in your workouts. You can change this anytime on Goals.</p>
        <h3 class="section-label" id="ob-tg-label">Main goal <small>(big lifts)</small></h3>
        <div class="ob-options ob-options-grid" role="radiogroup" aria-labelledby="ob-tg-label">${opt('data-tgoal', '', !main, 'Not set', 'Keep defaults')}${keys.map((k) => opt('data-tgoal', k, main === k, lab(k).label, lab(k).repLabel)).join('')}</div>
        <h3 class="section-label" id="ob-sg-label">Secondary goal <small>(accessories)</small></h3>
        <div class="ob-options ob-options-grid" role="radiogroup" aria-labelledby="ob-sg-label">${opt('data-sgoal', '', !sec, 'None', 'Same as main')}${keys.map((k) => opt('data-sgoal', k, sec === k, lab(k).label, lab(k).repLabel, !main || k === main)).join('')}</div>
        <p class="hint">${main ? 'Squats, deadlifts, presses, rows, and pull-ups follow the main goal. Machines, dumbbell, and cable work follow the secondary goal.' : 'Pick a main goal first to add a secondary one.'}</p>`;
    }
    if (key === 'sport') {
      return `<h2 class="ob-q" id="ob-title">Do you play a sport? <span class="ob-opt-tag">Optional</span></h2>
        <p class="hint">Practices and competition days count toward your streak, and you can track meets, games, and races.</p>
        <label class="sr-only" for="ob-sport">Sport</label>
        <input type="text" id="ob-sport" list="ob-sport-list" maxlength="60" placeholder="e.g. Wrestling, Running, Soccer" value="${h(answers.sport || '')}" autocomplete="off" />
        <datalist id="ob-sport-list">${SPORTS.map((s) => `<option value="${h(s)}"></option>`).join('')}</datalist>
        <div class="ob-chips">${SPORTS.slice(0, 8).map((s) => `<button type="button" class="chip" data-sport="${h(s)}">${h(s)}</button>`).join('')}</div>`;
    }
    const unit = kg() ? 'kg' : 'lb';
    const wVal = answers.weightLbs ? (kg() ? (answers.weightLbs / 2.20462).toFixed(1) : String(answers.weightLbs)) : '';
    let height = '';
    if (adult()) {
      const cm = answers.heightCm || '';
      height = cmUnit()
        ? `<label for="ob-height-cm">Height (optional)</label><input type="text" inputmode="decimal" id="ob-height-cm" placeholder="cm" value="${h(cm)}" />`
        : `<label for="ob-height-ft">Height (optional)</label><div class="ob-height"><input type="text" inputmode="numeric" id="ob-height-ft" placeholder="ft" aria-label="Feet" value="${cm ? Math.floor(cm / 30.48) : ''}" /><input type="text" inputmode="numeric" id="ob-height-in" placeholder="in" aria-label="Inches" value="${cm ? Math.round((cm / 2.54) % 12) : ''}" /></div>`;
      height += '<small class="field-hint">With height, Home shows a starting calorie estimate right away. Private, never shared.</small>';
    }
    return `<h2 class="ob-q" id="ob-title">What do you weigh today?</h2>
      <p class="hint">This is your first weigh-in. Private unless you choose to share it.</p>
      <label for="ob-weight">Current weight (${unit})</label>
      <input type="text" inputmode="decimal" id="ob-weight" placeholder="${kg() ? 'e.g. 75.5' : 'e.g. 165.5'}" value="${h(wVal)}" data-select-all="1" />
      ${height}
      <p class="error-msg" id="ob-error" role="alert"></p>`;
  }

  function render() {
    const last = step === STEPS.length - 1;
    sheet.innerHTML = `<div class="sheet onboarding" role="dialog" aria-modal="true" aria-labelledby="ob-title">
      <div class="ob-head">
        <div class="ob-progress" aria-label="Step ${step + 1} of ${STEPS.length}">${STEPS.map((_, i) => `<span class="${i <= step ? 'on' : ''}"></span>`).join('')}</div>
        <button type="button" class="link-btn" data-ob-skip>Skip for now</button>
      </div>
      <div class="ob-kicker">Set up · ${step + 1} of ${STEPS.length}</div>
      <div class="ob-body">${stepHtml()}</div>
      <div class="ob-actions">
        ${step > 0 ? '<button type="button" class="btn btn-ghost-outline" data-ob-back>Back</button>' : '<span></span>'}
        <button type="button" class="btn btn-primary" data-ob-next>${last ? 'Finish setup' : STEPS[step] === 'sport' && !answers.sport ? 'No sport, next' : 'Next'}</button>
      </div>
    </div>`;
    const focusEl = sheet.querySelector('input, .ob-opt.on, .ob-opt, .ob-day.on');
    if (focusEl) setTimeout(() => focusEl.focus(), 30);
  }

  function readWeightStep() {
    const raw = (document.getElementById('ob-weight').value || '').trim().replace(',', '.');
    const err = document.getElementById('ob-error');
    err.textContent = '';
    if (!raw) { err.textContent = 'Enter your weight, or tap Skip for now.'; return false; }
    let w = parseFloat(raw);
    if (kg()) w *= 2.20462;
    if (!(w >= 50 && w <= 700)) { err.textContent = 'Enter a realistic weight.'; return false; }
    answers.weightLbs = Math.round(w * 10) / 10;
    answers.heightCm = null;
    if (adult()) {
      let cm = null;
      if (cmUnit()) { const v = parseFloat((document.getElementById('ob-height-cm').value || '').replace(',', '.')); if (v) cm = v; }
      else {
        const ft = parseFloat(document.getElementById('ob-height-ft').value) || 0;
        const inch = parseFloat(document.getElementById('ob-height-in').value) || 0;
        if (ft || inch) cm = (ft * 12 + inch) * 2.54;
      }
      if (cm != null && !(cm >= 100 && cm <= 250)) { err.textContent = 'Height looks off. Leave it blank or check it.'; return false; }
      if (cm) answers.heightCm = Math.round(cm * 10) / 10;
    }
    return true;
  }

  async function finish() {
    const btn = sheet.querySelector('[data-ob-next]');
    btn.disabled = true;
    try {
      await api('/onboarding', { method: 'POST', body: JSON.stringify({ goal: answers.goal || '', daysPerWeek: answers.daysPerWeek || 3, trainingGoal: answers.trainingGoal || '', secondaryGoal: answers.secondaryGoal || '', sport: answers.sport || '', weightLbs: answers.weightLbs, heightCm: answers.heightCm || '' }) });
      close();
      toast("You're set. Here's your starter plan.");
      if (typeof loadDashboard === 'function') loadDashboard();
      if (typeof loadSettings === 'function') loadSettings();
      if (window.Account) window.Account.loadStreak();
    } catch (err) {
      btn.disabled = false;
      const e = document.getElementById('ob-error');
      if (e) e.textContent = err.message; else toast(err.message);
    }
  }

  sheet.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-goal]');
    if (g) { answers.goal = g.dataset.goal; render(); return; }
    const d = e.target.closest('[data-days]');
    if (d) { answers.daysPerWeek = Number(d.dataset.days); render(); return; }
    const tg = e.target.closest('[data-tgoal]');
    if (tg) { answers.trainingGoal = tg.dataset.tgoal; if (!answers.trainingGoal || answers.secondaryGoal === answers.trainingGoal) answers.secondaryGoal = ''; render(); return; }
    const sg = e.target.closest('[data-sgoal]');
    if (sg && !sg.disabled) { answers.secondaryGoal = sg.dataset.sgoal; render(); return; }
    const sp = e.target.closest('[data-sport]');
    if (sp) { answers.sport = sp.dataset.sport; render(); return; }
    if (e.target.closest('[data-ob-back]')) { saveInputs(); step = Math.max(0, step - 1); render(); return; }
    if (e.target.closest('[data-ob-skip]')) {
      try { await api('/onboarding/skip', { method: 'POST' }); } catch (_) { /* still close */ }
      close();
      return;
    }
    if (e.target.closest('[data-ob-next]')) {
      saveInputs();
      const key = STEPS[step];
      if (key === 'goal' && !answers.goal) { toast('Pick a goal, or tap Skip for now'); return; }
      if (key === 'weight') { if (readWeightStep()) finish(); return; }
      if (key === 'days' && !answers.daysPerWeek) answers.daysPerWeek = 3;
      step++; render();
    }
  });
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); const n = sheet.querySelector('[data-ob-next]'); if (n) n.click(); }
    if (e.key === 'Tab') { // keep focus inside the dialog
      const f = [...sheet.querySelectorAll('button:not([disabled]), input')];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  function saveInputs() {
    const s = document.getElementById('ob-sport');
    if (s) answers.sport = s.value.trim();
  }

  function open(status) {
    st = status;
    step = 0;
    answers = { goal: status.values.goal || '', daysPerWeek: status.values.daysPerWeek || 3, sport: status.values.sport || '', trainingGoal: status.values.trainingGoal || '', secondaryGoal: status.values.secondaryGoal || '', weightLbs: status.values.weightLbs || null, heightCm: status.values.heightCm || null };
    opener = document.activeElement;
    sheet.hidden = false;
    document.body.classList.add('sheet-open');
    render();
  }
  function close() {
    sheet.hidden = true;
    sheet.innerHTML = '';
    document.body.classList.remove('sheet-open');
    if (opener && opener.focus) opener.focus();
  }

  async function maybeStart({ justRegistered } = {}) {
    let status;
    try { status = await api('/onboarding'); } catch (_) { return false; }
    if (!status || !(status.needed || (justRegistered && !status.done))) return false;
    window.Onboarding.shownThisVisit = true;
    open(status);
    return true;
  }

  window.Onboarding = { maybeStart, open, close, shownThisVisit: false, get isOpen() { return !sheet.hidden; } };
})();
