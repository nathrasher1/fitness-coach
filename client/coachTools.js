// Coaching-tier features: Meal Plan Builder, Training Plan & Schedule Builder,
// Printable PDF Shopping List & Recipe Cards, plus Client Assigned Plans card.
(function () {
  const coachPanel = document.getElementById('coach');
  const toolsWrap = document.getElementById('coach-tools-wrap');
  const tabsWrap = document.getElementById('coach-seg-tabs');
  const assignedWrap = document.getElementById('assigned-plans-card');
  const navBtn = document.querySelector('#main-nav button[data-panel="coach"]');
  if (!coachPanel || !toolsWrap || !tabsWrap) return;

  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

  let tab = 'clients'; // 'clients' | 'meal-plans' | 'training-plans'
  let sources = { clients: [], recipes: [], routines: [] };
  let mealPlans = [];
  let trainingPlans = [];
  let editingMeal = null;     // draft object when editing/creating
  let editingTraining = null; // draft object when editing/creating
  let activeMealDay = 0;

  // Blank inputs mean "not entered" (null), not 0.
  function optInput(id) {
    const el = document.getElementById(id);
    if (!el || String(el.value).trim() === '') return null;
    const n = Number(el.value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  }

  function mealMacroSummary(m) {
    const bits = [];
    if (m.calories != null && m.calories > 0) bits.push(h(m.calories) + ' kcal');
    if (m.protein != null && m.protein > 0) bits.push(h(m.protein) + 'g P');
    const legacy = m.carbs === 0 && m.fat === 0 && !m.recipe;
    if (m.carbs != null && !(legacy && m.carbs === 0)) bits.push(h(m.carbs) + 'g C');
    if (m.fat != null && !(legacy && m.fat === 0)) bits.push(h(m.fat) + 'g F');
    return bits.length ? ' · ' + bits.join(', ') : '';
  }

  // A day with nothing entered is a rest day (older saved plans stored restDay: false for empty days).
  function isRestDay(d) {
    if (!d) return true;
    if (d.restDay) return true;
    return !(d.workoutTitle || d.focus || d.routine || (d.exercises && d.exercises.length));
  }

  function scheduleChips(schedule) {
    const byDow = new Map((schedule || []).map((d) => [d.dayOfWeek, d]));
    return DAYS.map((label, i) => {
      const d = byDow.get(i);
      const rest = isRestDay(d);
      return `<span class="ct-sched-chip${rest ? ' rest' : ''}"><strong>${h((d && d.label) || label)}</strong>: ${rest ? 'Rest' : h(d.workoutTitle || d.focus || 'Workout')}</span>`;
    }).join('');
  }

  // PDFs are fetched with the session cookie and opened from a blob, so they also work in the
  // iPhone home-screen app, where target="_blank" links can open outside the signed-in session.
  async function openPdf(href) {
    const standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    const win = standalone ? null : window.open('', '_blank');
    try {
      const r = await fetch(href, { credentials: 'same-origin' });
      if (!r.ok) {
        if (win) win.close();
        let msg = 'Could not open the PDF';
        try { const j = await r.json(); if (j && j.error) msg = j.error; } catch {}
        if (typeof toast === 'function') toast(msg);
        return;
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      if (win) win.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (err) {
      if (win) win.close();
      if (typeof toast === 'function') toast('Could not open the PDF');
    }
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href*="/api/coach-tools/meal-plans/"][href$=".pdf"]');
    if (!a) return;
    e.preventDefault();
    openPdf(a.getAttribute('href'));
  });

  function isCoachingTier() {
    return typeof currentUser !== 'undefined' && currentUser && currentUser.coachingTier === true;
  }

  function newBlankMealPlan() {
    return {
      _id: null,
      title: '',
      client: '',
      notes: '',
      days: DAYS.map((label, dayIndex) => ({ dayIndex, label, meals: [] }))
    };
  }

  function newBlankTrainingPlan() {
    return {
      _id: null,
      title: '',
      goal: '',
      weeks: 4,
      client: '',
      notes: '',
      schedule: DAYS.map((label, dayOfWeek) => ({
        dayOfWeek,
        label,
        restDay: dayOfWeek === 6,
        routine: '',
        workoutTitle: '',
        focus: '',
        exercises: []
      }))
    };
  }

  async function loadSourcesAndPlans() {
    if (!isCoachingTier()) return;
    try {
      const [src, mp, tp] = await Promise.all([
        api('/coach-tools/sources'),
        api('/coach-tools/meal-plans'),
        api('/coach-tools/training-plans')
      ]);
      sources = src || { clients: [], recipes: [], routines: [] };
      mealPlans = (mp && mp.plans) || [];
      trainingPlans = (tp && tp.plans) || [];
    } catch (err) {
      if (typeof toast === 'function') toast(err.message || 'Failed to load coach tools');
    }
    render();
  }

  function syncAccess() {
    const tier = isCoachingTier();
    tabsWrap.hidden = !tier;
    if (tier && navBtn) {
      navBtn.hidden = false;
      if (window.FCNav) {
        const a = document.querySelector('#main-nav button[data-panel].active');
        if (a) window.FCNav.sync(a.dataset.panel);
      }
    }
    render();
  }

  function renderTabs() {
    tabsWrap.innerHTML = `
      <button type="button" class="seg-tab${tab === 'clients' ? ' active' : ''}" data-ct-tab="clients">Clients</button>
      <button type="button" class="seg-tab${tab === 'meal-plans' ? ' active' : ''}" data-ct-tab="meal-plans">Meal Plans</button>
      <button type="button" class="seg-tab${tab === 'training-plans' ? ' active' : ''}" data-ct-tab="training-plans">Training Plans</button>
    `;
  }

  function renderMealPlanList() {
    return `
      <div class="card">
        <div class="flex-between">
          <div><h3 style="margin:0">Meal plans</h3><p class="hint" style="margin:4px 0 0">Build weekly meal plans, assign to clients, and export printable PDF shopping lists &amp; recipe cards.</p></div>
          <button type="button" class="btn btn-primary btn-sm" id="ct-new-mp">+ New meal plan</button>
        </div>
      </div>
      ${mealPlans.length ? mealPlans.map((p) => {
        const mealCount = (p.days || []).reduce((acc, d) => acc + (d.meals ? d.meals.length : 0), 0);
        const clientName = p.client ? (p.client.displayName || p.client.username) : 'Unassigned';
        return `<article class="card ct-plan-card">
          <div class="flex-between">
            <div>
              <h3 style="margin:0">${h(p.title)}</h3>
              <p class="hint" style="margin:4px 0 0">Client: <strong>${h(clientName)}</strong> · ${mealCount} ${mealCount === 1 ? 'meal' : 'meals'}</p>
            </div>
          </div>
          ${p.notes ? `<p class="hint" style="margin:8px 0 0">${h(p.notes)}</p>` : ''}
          <div class="ct-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-mp-edit="${h(p._id)}">Edit</button>
            <a class="btn btn-ghost-outline btn-sm" href="/api/coach-tools/meal-plans/${h(p._id)}/shopping-list.pdf" target="_blank" rel="noopener">Shopping List PDF</a>
            <a class="btn btn-ghost-outline btn-sm" href="/api/coach-tools/meal-plans/${h(p._id)}/recipe-cards.pdf" target="_blank" rel="noopener">Recipe Cards PDF</a>
            <button type="button" class="btn btn-ghost btn-sm" data-mp-del="${h(p._id)}">Delete</button>
          </div>
        </article>`;
      }).join('') : '<div class="card"><p class="hint">No meal plans yet. Tap "+ New meal plan" to build your first one.</p></div>'}
    `;
  }

  function renderMealPlanEditor() {
    const p = editingMeal;
    const dayObj = p.days[activeMealDay] || { dayIndex: activeMealDay, label: DAYS[activeMealDay], meals: [] };
    return `
      <div class="card">
        <div class="flex-between">
          <h3 style="margin:0">${p._id ? 'Edit meal plan' : 'New meal plan'}</h3>
          <button type="button" class="btn btn-ghost btn-sm" id="ct-mp-cancel">Cancel</button>
        </div>
        <div class="grid-2 form-grid" style="margin-top:10px">
          <div class="form-row">
            <label for="mp-title">Plan title</label>
            <input type="text" id="mp-title" value="${h(p.title)}" placeholder="e.g. High-Protein Week 1" maxlength="120" />
          </div>
          <div class="form-row">
            <label for="mp-client">Assign to client (optional)</label>
            <select id="mp-client">
              <option value="">— Unassigned (template) —</option>
              ${sources.clients.map((c) => `<option value="${h(c.id)}"${String(p.client || '') === c.id ? ' selected' : ''}>${h(c.displayName)} (@${h(c.username)})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <label for="mp-notes">Coach notes</label>
          <input type="text" id="mp-notes" value="${h(p.notes)}" placeholder="Prep tips, hydration, timing…" maxlength="1000" />
        </div>

        <div class="ct-day-pills" role="tablist">
          ${DAYS.map((d, idx) => {
            const cnt = (p.days[idx] && p.days[idx].meals) ? p.days[idx].meals.length : 0;
            return `<button type="button" class="ct-day-pill${idx === activeMealDay ? ' active' : ''}" data-mp-day="${idx}">${d}${cnt ? ` (${cnt})` : ''}</button>`;
          }).join('')}
        </div>

        <div class="ct-day-box">
          <h4 style="margin:0 0 8px">${h(DAYS[activeMealDay])} meals</h4>
          ${dayObj.meals.length ? dayObj.meals.map((m, mi) => `
            <div class="ct-meal-row">
              <div>
                <strong>${h(m.title)}</strong> <span class="hint">(${h(m.slot)} · ${h(m.servings)} srv${mealMacroSummary(m)})</span>
                <div class="hint">${(m.ingredients || []).map((i) => `${h(i.name)}${i.amount ? ' ' + h(i.amount) + (i.unit ? ' ' + h(i.unit) : '') : ''}`).join(', ') || 'No ingredients listed'}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" data-mp-rm-meal="${mi}" aria-label="Remove meal">✕</button>
            </div>
          `).join('') : '<p class="hint">No meals on this day yet.</p>'}

          ${sources.recipes.length ? `
            <div class="ct-add-from">
              <select id="mp-recipe-pick">
                <option value="">Add from your Recipes…</option>
                ${sources.recipes.map((r) => `<option value="${h(r._id)}">${h(r.name)} (${Math.round((r.totals && r.totals.calories) || 0)} kcal)</option>`).join('')}
              </select>
              <select id="mp-recipe-slot">${SLOTS.map((s) => `<option value="${s}">${s}</option>`).join('')}</select>
              <button type="button" class="btn btn-secondary btn-sm" id="mp-add-recipe">Add recipe</button>
            </div>
          ` : ''}

          <details class="ct-custom-meal" open>
            <summary>Add custom meal to ${h(DAYS[activeMealDay])}</summary>
            <div class="grid-2 form-grid" style="margin-top:8px">
              <div class="form-row"><label>Meal name</label><input type="text" id="cm-title" placeholder="e.g. Chicken &amp; Rice Bowl" /></div>
              <div class="form-row"><label>Slot</label><select id="cm-slot">${SLOTS.map((s) => `<option value="${s}">${s}</option>`).join('')}</select></div>
              <div class="form-row"><label>Calories</label><input type="number" id="cm-kcal" placeholder="550" min="0" /></div>
              <div class="form-row"><label>Protein (g)</label><input type="number" id="cm-pro" placeholder="45" min="0" /></div>
              <div class="form-row"><label>Carbs (g) <span class="hint">(optional)</span></label><input type="number" id="cm-carb" placeholder="60" min="0" /></div>
              <div class="form-row"><label>Fat (g) <span class="hint">(optional)</span></label><input type="number" id="cm-fat" placeholder="12" min="0" /></div>
            </div>
            <div class="form-row">
              <label>Ingredients (one per line: <code>name, amount, unit</code>)</label>
              <textarea id="cm-ings" rows="3" placeholder="Chicken breast, 200, g&#10;Jasmine rice, 150, g&#10;Broccoli, 100, g"></textarea>
            </div>
            <div class="form-row">
              <label>Preparation / recipe card notes</label>
              <input type="text" id="cm-inst" placeholder="Season chicken, grill 6 min per side, serve over warm rice." />
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="mp-add-custom">+ Add meal to ${h(DAYS[activeMealDay])}</button>
          </details>
        </div>

        <div class="card-actions" style="margin-top:14px">
          <button type="button" class="btn btn-primary" id="ct-mp-save">Save meal plan</button>
        </div>
      </div>
    `;
  }

  function renderTrainingPlanList() {
    return `
      <div class="card">
        <div class="flex-between">
          <div><h3 style="margin:0">Training plans &amp; schedules</h3><p class="hint" style="margin:4px 0 0">Build weekly training schedules from your routines or custom exercises and assign them to clients.</p></div>
          <button type="button" class="btn btn-primary btn-sm" id="ct-new-tp">+ New training plan</button>
        </div>
      </div>
      ${trainingPlans.length ? trainingPlans.map((p) => {
        const trainDays = (p.schedule || []).filter((d) => !isRestDay(d)).length;
        const clientName = p.client ? (p.client.displayName || p.client.username) : 'Unassigned';
        return `<article class="card ct-plan-card">
          <h3 style="margin:0">${h(p.title)}</h3>
          <p class="hint" style="margin:4px 0 0">Client: <strong>${h(clientName)}</strong> · ${h(p.weeks)} weeks · ${trainDays} training days/wk${p.goal ? ' · Goal: ' + h(p.goal) : ''}</p>
          ${p.notes ? `<p class="hint" style="margin:6px 0 0">${h(p.notes)}</p>` : ''}
          <div class="ct-sched-mini">
            ${scheduleChips(p.schedule)}
          </div>
          <div class="ct-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-tp-edit="${h(p._id)}">Edit</button>
            <button type="button" class="btn btn-ghost btn-sm" data-tp-del="${h(p._id)}">Delete</button>
          </div>
        </article>`;
      }).join('') : '<div class="card"><p class="hint">No training plans yet. Tap "+ New training plan" to build a weekly schedule.</p></div>'}
    `;
  }

  function renderTrainingPlanEditor() {
    const p = editingTraining;
    return `
      <div class="card">
        <div class="flex-between">
          <h3 style="margin:0">${p._id ? 'Edit training plan' : 'New training plan'}</h3>
          <button type="button" class="btn btn-ghost btn-sm" id="ct-tp-cancel">Cancel</button>
        </div>
        <div class="grid-2 form-grid" style="margin-top:10px">
          <div class="form-row"><label for="tp-title">Plan title</label><input type="text" id="tp-title" value="${h(p.title)}" placeholder="e.g. 4-Day Upper/Lower Strength" /></div>
          <div class="form-row">
            <label for="tp-client">Assign to client (optional)</label>
            <select id="tp-client">
              <option value="">— Unassigned (template) —</option>
              ${sources.clients.map((c) => `<option value="${h(c.id)}"${String(p.client || '') === c.id ? ' selected' : ''}>${h(c.displayName)} (@${h(c.username)})</option>`).join('')}
            </select>
          </div>
          <div class="form-row"><label for="tp-goal">Goal</label><input type="text" id="tp-goal" value="${h(p.goal)}" placeholder="e.g. Strength &amp; Hypertrophy" /></div>
          <div class="form-row"><label for="tp-weeks">Duration (weeks)</label><input type="number" id="tp-weeks" value="${h(p.weeks)}" min="1" max="52" /></div>
        </div>
        <div class="form-row"><label for="tp-notes">Notes</label><input type="text" id="tp-notes" value="${h(p.notes)}" placeholder="Progression cues, warm-up guidance…" /></div>

        <h4 style="margin:14px 0 8px">Weekly schedule</h4>
        <div class="ct-sched-list">
          ${p.schedule.map((d, idx) => `
            <div class="ct-sched-day" data-tp-day="${idx}">
              <div class="flex-between">
                <strong>${h(DAYS[idx])}</strong>
                <label class="check-row"><input type="checkbox" data-tp-rest="${idx}"${d.restDay ? ' checked' : ''} /> Rest day</label>
              </div>
              ${d.restDay ? '' : `
                <div class="grid-2 form-grid" style="margin-top:6px">
                  <div class="form-row"><label>Workout title</label><input type="text" data-tp-wtitle="${idx}" value="${h(d.workoutTitle)}" placeholder="e.g. Upper Push" /></div>
                  <div class="form-row"><label>Focus</label><input type="text" data-tp-focus="${idx}" value="${h(d.focus)}" placeholder="e.g. Bench &amp; Shoulders" /></div>
                </div>
                ${sources.routines.length ? `
                  <div class="form-row">
                    <label>Load from routine</label>
                    <select data-tp-routine="${idx}">
                      <option value="">— Custom —</option>
                      ${sources.routines.map((r) => `<option value="${h(r._id)}"${String(d.routine || '') === String(r._id) ? ' selected' : ''}>${h(r.name)}</option>`).join('')}
                    </select>
                  </div>
                ` : ''}
                <div class="form-row">
                  <label>Exercises (one per line: <code>Exercise, sets, reps, load</code>)</label>
                  <textarea rows="2" data-tp-exs="${idx}" placeholder="Barbell Bench Press, 4, 6-8, RPE 8&#10;Incline Dumbbell Press, 3, 10-12, moderate">${h((d.exercises || []).map((ex) => [ex.name, ex.sets, ex.reps, ex.load].filter(Boolean).join(', ')).join('\n'))}</textarea>
                </div>
              `}
            </div>
          `).join('')}
        </div>

        <div class="card-actions" style="margin-top:14px">
          <button type="button" class="btn btn-primary" id="ct-tp-save">Save training plan</button>
        </div>
      </div>
    `;
  }

  function render() {
    const coachList = document.getElementById('coach-list');
    const coachIntro = document.getElementById('coach-intro-card');
    if (!isCoachingTier()) {
      toolsWrap.hidden = true;
      if (coachList) coachList.hidden = false;
      if (coachIntro) coachIntro.hidden = false;
      return;
    }
    renderTabs();
    const showClients = tab === 'clients';
    if (coachList) coachList.hidden = !showClients;
    if (coachIntro) coachIntro.hidden = !showClients;
    toolsWrap.hidden = showClients;
    if (tab === 'meal-plans') {
      toolsWrap.innerHTML = editingMeal ? renderMealPlanEditor() : renderMealPlanList();
    } else if (tab === 'training-plans') {
      toolsWrap.innerHTML = editingTraining ? renderTrainingPlanEditor() : renderTrainingPlanList();
    }
  }

  function readMealHeaderInputs() {
    if (!editingMeal) return;
    const t = document.getElementById('mp-title');
    const c = document.getElementById('mp-client');
    const n = document.getElementById('mp-notes');
    if (t) editingMeal.title = t.value;
    if (c) editingMeal.client = c.value;
    if (n) editingMeal.notes = n.value;
  }

  function readTrainingInputs() {
    if (!editingTraining) return;
    const t = document.getElementById('tp-title');
    const c = document.getElementById('tp-client');
    const g = document.getElementById('tp-goal');
    const w = document.getElementById('tp-weeks');
    const n = document.getElementById('tp-notes');
    if (t) editingTraining.title = t.value;
    if (c) editingTraining.client = c.value;
    if (g) editingTraining.goal = g.value;
    if (w) editingTraining.weeks = parseInt(w.value, 10) || 4;
    if (n) editingTraining.notes = n.value;
    editingTraining.schedule.forEach((d, idx) => {
      const wt = toolsWrap.querySelector(`[data-tp-wtitle="${idx}"]`);
      const fc = toolsWrap.querySelector(`[data-tp-focus="${idx}"]`);
      const exs = toolsWrap.querySelector(`[data-tp-exs="${idx}"]`);
      if (wt) d.workoutTitle = wt.value;
      if (fc) d.focus = fc.value;
      if (exs) {
        d.exercises = exs.value.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
          const parts = line.split(',').map((s) => s.trim());
          return { name: parts[0] || '', sets: parseInt(parts[1], 10) || 3, reps: parts[2] || '8-10', load: parts[3] || '' };
        }).filter((e) => e.name);
      }
    });
  }

  tabsWrap.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ct-tab]');
    if (!btn) return;
    tab = btn.dataset.ctTab;
    editingMeal = null;
    editingTraining = null;
    if (tab !== 'clients') loadSourcesAndPlans();
    else render();
  });

  toolsWrap.addEventListener('click', async (e) => {
    const id = e.target.id;
    if (id === 'ct-new-mp') { editingMeal = newBlankMealPlan(); activeMealDay = 0; render(); return; }
    if (id === 'ct-mp-cancel') { editingMeal = null; render(); return; }
    if (id === 'ct-new-tp') { editingTraining = newBlankTrainingPlan(); render(); return; }
    if (id === 'ct-tp-cancel') { editingTraining = null; render(); return; }

    const dayBtn = e.target.closest('[data-mp-day]');
    if (dayBtn) { readMealHeaderInputs(); activeMealDay = parseInt(dayBtn.dataset.mpDay, 10) || 0; render(); return; }

    const rmMeal = e.target.closest('[data-mp-rm-meal]');
    if (rmMeal && editingMeal) {
      readMealHeaderInputs();
      editingMeal.days[activeMealDay].meals.splice(parseInt(rmMeal.dataset.mpRmMeal, 10), 1);
      render();
      return;
    }

    if (id === 'mp-add-recipe' && editingMeal) {
      readMealHeaderInputs();
      const rid = document.getElementById('mp-recipe-pick')?.value;
      const slot = document.getElementById('mp-recipe-slot')?.value || 'lunch';
      const rec = sources.recipes.find((r) => String(r._id) === rid);
      if (!rec) return;
      // Recipe totals cover the whole recipe; the plan stores one serving, and ingredient
      // amounts are scaled to one serving so the shopping list isn't multiplied by the yield.
      const yieldN = Math.max(0.25, Number(rec.servings) || 1);
      const per = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) / yieldN));
      const t = rec.totals || {};
      editingMeal.days[activeMealDay].meals.push({
        slot,
        recipe: rec._id,
        title: rec.name,
        servings: 1,
        calories: per(t.calories),
        protein: per(t.protein),
        carbs: per(t.carbs),
        fat: per(t.fat),
        ingredients: (rec.ingredients || []).map((i) => ({ name: i.foodName, amount: Math.round(((Number(i.amount) || 0) / yieldN) * 100) / 100, unit: i.unit || 'g' })),
        instructions: ''
      });
      render();
      return;
    }

    if (id === 'mp-add-custom' && editingMeal) {
      readMealHeaderInputs();
      const title = (document.getElementById('cm-title')?.value || '').trim();
      if (!title) { if (typeof toast === 'function') toast('Enter a meal name'); return; }
      const slot = document.getElementById('cm-slot')?.value || 'lunch';
      const calories = optInput('cm-kcal');
      const protein = optInput('cm-pro');
      const carbs = optInput('cm-carb');
      const fat = optInput('cm-fat');
      const rawIngs = (document.getElementById('cm-ings')?.value || '').split('\n').map((l) => l.trim()).filter(Boolean);
      const ingredients = rawIngs.map((line) => {
        const parts = line.split(',').map((s) => s.trim());
        return { name: parts[0] || '', amount: parseFloat(parts[1]) || 1, unit: parts[2] || '' };
      }).filter((i) => i.name);
      const instructions = (document.getElementById('cm-inst')?.value || '').trim();
      editingMeal.days[activeMealDay].meals.push({ slot, title, servings: 1, calories, protein, carbs, fat, ingredients, instructions });
      render();
      return;
    }

    if (id === 'ct-mp-save' && editingMeal) {
      readMealHeaderInputs();
      if (!editingMeal.title.trim()) { if (typeof toast === 'function') toast('Plan title is required'); return; }
      try {
        const payload = { title: editingMeal.title, notes: editingMeal.notes, client: editingMeal.client || null, days: editingMeal.days };
        if (editingMeal._id) await api(`/coach-tools/meal-plans/${editingMeal._id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else await api('/coach-tools/meal-plans', { method: 'POST', body: JSON.stringify(payload) });
        editingMeal = null;
        if (typeof toast === 'function') toast('Meal plan saved');
        await loadSourcesAndPlans();
      } catch (err) { if (typeof toast === 'function') toast(err.message || 'Failed to save'); }
      return;
    }

    const editMp = e.target.closest('[data-mp-edit]');
    if (editMp) {
      const found = mealPlans.find((p) => String(p._id) === editMp.dataset.mpEdit);
      if (found) {
        editingMeal = JSON.parse(JSON.stringify(found));
        editingMeal.client = found.client ? String(found.client._id || found.client) : '';
        // Ensure 7 days
        const byIdx = new Map((editingMeal.days || []).map((d) => [d.dayIndex, d]));
        editingMeal.days = DAYS.map((label, dayIndex) => byIdx.get(dayIndex) || { dayIndex, label, meals: [] });
        activeMealDay = 0;
        render();
      }
      return;
    }

    const delMp = e.target.closest('[data-mp-del]');
    if (delMp) {
      try {
        await api(`/coach-tools/meal-plans/${delMp.dataset.mpDel}`, { method: 'DELETE' });
        if (typeof toast === 'function') toast('Meal plan deleted');
        await loadSourcesAndPlans();
      } catch (err) { if (typeof toast === 'function') toast(err.message); }
      return;
    }

    if (id === 'ct-tp-save' && editingTraining) {
      readTrainingInputs();
      if (!editingTraining.title.trim()) { if (typeof toast === 'function') toast('Plan title is required'); return; }
      try {
        const schedule = editingTraining.schedule.map((d) => (isRestDay(d) ? { ...d, restDay: true } : d));
        const payload = {
          schedule,
          title: editingTraining.title,
          goal: editingTraining.goal,
          weeks: editingTraining.weeks,
          notes: editingTraining.notes,
          client: editingTraining.client || null
        };
        if (editingTraining._id) await api(`/coach-tools/training-plans/${editingTraining._id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else await api('/coach-tools/training-plans', { method: 'POST', body: JSON.stringify(payload) });
        editingTraining = null;
        if (typeof toast === 'function') toast('Training plan saved');
        await loadSourcesAndPlans();
      } catch (err) { if (typeof toast === 'function') toast(err.message || 'Failed to save'); }
      return;
    }

    const editTp = e.target.closest('[data-tp-edit]');
    if (editTp) {
      const found = trainingPlans.find((p) => String(p._id) === editTp.dataset.tpEdit);
      if (found) {
        editingTraining = JSON.parse(JSON.stringify(found));
        editingTraining.client = found.client ? String(found.client._id || found.client) : '';
        const byIdx = new Map((editingTraining.schedule || []).map((d) => [d.dayOfWeek, d]));
        editingTraining.schedule = DAYS.map((label, dayOfWeek) => byIdx.get(dayOfWeek) || { dayOfWeek, label, restDay: false, workoutTitle: '', focus: '', exercises: [] });
        render();
      }
      return;
    }

    const delTp = e.target.closest('[data-tp-del]');
    if (delTp) {
      try {
        await api(`/coach-tools/training-plans/${delTp.dataset.tpDel}`, { method: 'DELETE' });
        if (typeof toast === 'function') toast('Training plan deleted');
        await loadSourcesAndPlans();
      } catch (err) { if (typeof toast === 'function') toast(err.message); }
    }
  });

  toolsWrap.addEventListener('change', (e) => {
    if (!editingTraining) return;
    const restIdx = e.target.dataset && e.target.dataset.tpRest;
    if (restIdx !== undefined) {
      readTrainingInputs();
      editingTraining.schedule[parseInt(restIdx, 10)].restDay = !!e.target.checked;
      render();
      return;
    }
    const routIdx = e.target.dataset && e.target.dataset.tpRoutine;
    if (routIdx !== undefined) {
      readTrainingInputs();
      const idx = parseInt(routIdx, 10);
      const rid = e.target.value;
      editingTraining.schedule[idx].routine = rid;
      const rout = sources.routines.find((r) => String(r._id) === rid);
      if (rout) {
        editingTraining.schedule[idx].workoutTitle = rout.name;
        editingTraining.schedule[idx].exercises = (rout.exercises || []).map((ex) => ({
          name: ex.exerciseName,
          sets: ex.targetSets || 3,
          reps: ex.repMin && ex.repMax ? `${ex.repMin}-${ex.repMax}` : String(ex.targetReps || 8),
          load: ex.targetWeight ? `${ex.targetWeight} lb` : ''
        }));
      }
      render();
    }
  });

  // Load client-assigned plans card on Dashboard
  async function loadAssigned() {
    if (!assignedWrap) return;
    try {
      const data = await api('/coach-tools/assigned');
      const mps = (data && data.mealPlans) || [];
      const tps = (data && data.trainingPlans) || [];
      if (!mps.length && !tps.length) { assignedWrap.hidden = true; return; }
      assignedWrap.hidden = false;
      assignedWrap.innerHTML = `
        <h2>From your coach</h2>
        ${mps.map((p) => `
          <div class="ct-assigned-row">
            <div><strong>Meal plan: ${h(p.title)}</strong> <span class="hint">by ${h((p.user && (p.user.displayName || p.user.username)) || 'Coach')}</span></div>
            <div class="ct-actions">
              <a class="btn btn-secondary btn-sm" href="/api/coach-tools/meal-plans/${h(p._id)}/shopping-list.pdf" target="_blank" rel="noopener">Shopping List PDF</a>
              <a class="btn btn-ghost-outline btn-sm" href="/api/coach-tools/meal-plans/${h(p._id)}/recipe-cards.pdf" target="_blank" rel="noopener">Recipe Cards PDF</a>
            </div>
          </div>
        `).join('')}
        ${tps.map((p) => `
          <div class="ct-assigned-row">
            <div><strong>Training plan: ${h(p.title)}</strong> <span class="hint">${h(p.weeks)} wks · by ${h((p.user && (p.user.displayName || p.user.username)) || 'Coach')}</span></div>
            <div class="ct-sched-mini">${scheduleChips(p.schedule)}</div>
          </div>
        `).join('')}
      `;
    } catch {
      assignedWrap.hidden = true;
    }
  }

  window.CoachTools = { syncAccess, loadSourcesAndPlans, loadAssigned };
})();
