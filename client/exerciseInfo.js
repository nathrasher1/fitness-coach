// Exercise how-to cards, the exercise library, and the 1RM testing guide.
//   - Any element with data-ex-info="Exercise name" opens that exercise's how-to card.
//   - data-1rm-guide opens the 1RM guide; data-ex-library opens the searchable library.
// Content lives in lib/exerciseGuide.js; pictures and equipment in lib/exerciseMedia.js.
// Members under 18 never see max-testing steps: the 1RM guide shows the estimate method only.
(function () {
  const G = window.ExerciseGuide;
  if (!G) return;
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isTeen = () => typeof currentUser !== 'undefined' && !!currentUser && currentUser.ageGroup === 'teen';
  const unitLabel = () => (typeof settings !== 'undefined' && settings && settings.unit === 'kg' ? 'kg' : 'lb');

  // Simple drawn equipment icons (made for this app).
  const EQUIP = {
    barbell: ['Barbell', '<rect x="4" y="15" width="32" height="2.4" rx="1"/><rect x="7" y="9" width="3.4" height="14" rx="1"/><rect x="29.6" y="9" width="3.4" height="14" rx="1"/><rect x="3" y="11.5" width="3" height="9" rx="1"/><rect x="34" y="11.5" width="3" height="9" rx="1"/>'],
    trap_bar: ['Trap bar', '<path d="M8 16 L14 8 H26 L32 16 L26 24 H14 Z" fill="none" stroke-width="2.4"/><rect x="2" y="14.8" width="6" height="2.4" rx="1"/><rect x="32" y="14.8" width="6" height="2.4" rx="1"/>'],
    safety_bar: ['Safety squat bar', '<rect x="4" y="13" width="32" height="2.4" rx="1"/><path d="M15 15 L13 25 M25 15 L27 25" fill="none" stroke-width="2.4"/><rect x="5" y="8" width="3.4" height="12" rx="1"/><rect x="31.6" y="8" width="3.4" height="12" rx="1"/>'],
    dumbbell: ['Dumbbell', '<rect x="11" y="15" width="18" height="2.6" rx="1"/><rect x="7" y="10" width="5" height="12.6" rx="1.5"/><rect x="28" y="10" width="5" height="12.6" rx="1.5"/>'],
    kettlebell: ['Kettlebell', '<path d="M14 12 Q20 3 26 12" fill="none" stroke-width="2.6"/><circle cx="20" cy="20" r="8"/>'],
    cable: ['Cable station', '<rect x="18.8" y="3" width="2.4" height="16"/><circle cx="20" cy="22" r="4"/><rect x="12" y="25" width="16" height="3" rx="1.5"/>'],
    machine: ['Machine', '<rect x="8" y="5" width="4" height="24" rx="1"/><rect x="12" y="12" width="16" height="4" rx="1"/><rect x="24" y="16" width="4" height="13" rx="1"/>'],
    bodyweight: ['Bodyweight', '<circle cx="20" cy="7" r="3.6"/><path d="M20 11 V21 M20 21 L14 29 M20 21 L26 29 M12 14 H28" fill="none" stroke-width="2.6" stroke-linecap="round"/>'],
    band: ['Resistance band', '<path d="M6 22 Q20 2 34 22" fill="none" stroke-width="3"/><rect x="3" y="21" width="7" height="4" rx="1.5"/><rect x="30" y="21" width="7" height="4" rx="1.5"/>'],
    sled: ['Sled', '<path d="M5 24 H33 Q36 24 36 21" fill="none" stroke-width="2.4"/><rect x="9" y="14" width="18" height="8" rx="1"/><rect x="24" y="6" width="2.4" height="9"/>'],
    medicine_ball: ['Medicine ball', '<circle cx="20" cy="16" r="11"/><path d="M9 16 H31 M20 5 Q14 16 20 27" fill="none" stroke="var(--card, #fff)" stroke-width="1.6"/>'],
    battle_rope: ['Battle ropes', '<path d="M3 12 Q9 6 15 12 T27 12 T37 12 M3 21 Q9 15 15 21 T27 21 T37 21" fill="none" stroke-width="2.4"/>'],
    box: ['Plyo box', '<path d="M8 12 L14 7 H34 L28 12 Z M8 12 H28 V28 H8 Z M28 12 L34 7 V23 L28 28" fill="none" stroke-width="2"/>'],
    other: ['Other equipment', '<circle cx="20" cy="16" r="9" fill="none" stroke-width="2.4"/><circle cx="20" cy="16" r="2.4"/>']
  };
  function equipIcon(key, cls = '') {
    const e = EQUIP[key] || EQUIP.other;
    return `<span class="eq-ico ${cls}" aria-hidden="true"><svg viewBox="0 0 40 32">${e[1]}</svg></span>`;
  }
  function equipList(list) {
    const items = (list || []).filter(Boolean);
    if (!items.length) return '';
    return `<div class="exi-equip" aria-label="Equipment">${items.map((k) => `<span class="exi-eq">${equipIcon(k)}<span>${h((EQUIP[k] || [k.replace(/_/g, ' ')])[0])}</span></span>`).join('')}</div>`;
  }

  function placeholder(name, equipment) {
    const eq = (equipment || [])[0] || 'other';
    return `<div class="exi-ph" role="img" aria-label="No photo yet for ${h(name)}">${equipIcon(eq, 'eq-ico-lg')}<span>No photo yet</span></div>`;
  }

  /** Small thumbnail for lists (photo, or null so the caller can draw its own icon). */
  function thumbHtml(name, size = '') {
    const img = G.imagesFor(name);
    if (!img) return null;
    return `<img class="ex-thumb ex-thumb-photo ${size}" src="${h(img.src[0])}" alt="" loading="lazy" decoding="async" width="48" height="48" />`;
  }

  // ---------- sheet plumbing ----------
  let backdrop = null;
  let opener = null;
  function ensureSheet() {
    if (backdrop) return backdrop;
    backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop exi-backdrop';
    backdrop.id = 'exi-sheet';
    backdrop.hidden = true;
    backdrop.innerHTML = '<div class="sheet exi-sheet" role="dialog" aria-modal="true" aria-labelledby="exi-title"><div class="sheet-grip" aria-hidden="true"></div><div class="exi-body"></div></div>';
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-exi-close]')) close();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && backdrop && !backdrop.hidden) close(); });
    return backdrop;
  }
  function show(html) {
    const b = ensureSheet();
    if (b.hidden) opener = document.activeElement;
    b.querySelector('.exi-body').innerHTML = html;
    b.hidden = false;
    document.body.classList.add('sheet-open');
    const sheet = b.querySelector('.exi-sheet');
    sheet.scrollTop = 0;
    const btn = b.querySelector('[data-exi-close]');
    if (btn) btn.focus({ preventScroll: true });
  }
  function close() {
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.classList.remove('sheet-open');
    if (opener && document.body.contains(opener)) opener.focus({ preventScroll: true });
    opener = null;
  }
  const head = (kicker, title) => `<div class="sheet-head"><div><div class="summary-kicker">${h(kicker)}</div><h2 id="exi-title" class="food-sheet-title">${h(title)}</h2></div><button type="button" class="btn btn-ghost btn-sm" data-exi-close aria-label="Close">✕</button></div>`;
  const list = (items, ordered) => `<${ordered ? 'ol' : 'ul'} class="exi-list">${items.map((t) => `<li>${h(t)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`;
  const section = (title, items, ordered, cls = '') => (items && items.length ? `<section class="exi-sec ${cls}"><h3>${h(title)}</h3>${list(items, ordered)}</section>` : '');

  const HEAVY = /^(back squat|front squat|safety bar squat|conventional deadlift|sumo deadlift|trap bar deadlift|bench press|overhead press|deadlift)$/i;

  // ---------- how-to card ----------
  function open(name, opts = {}) {
    const card = G.lookup(name);
    const meta = G.metaFor(name) || {};
    const equipment = (opts.equipment && opts.equipment.length ? opts.equipment : meta.equipment) || [];
    const title = card ? card.name : String(name || 'Exercise');
    const img = G.imagesFor(name);
    const pics = img
      ? (() => {
        const single = img.src.length === 1;
        const tiles = img.src.map((src, i) => `<div class="exi-pic"><img src="${h(src)}" alt="${h(title)}${single ? (img.illustration ? ' (illustration)' : '') : `: position ${i + 1}`}" loading="lazy" decoding="async" width="480" height="${single && img.illustration ? 360 : 320}" />${single ? '' : `<span>${i + 1}</span>`}</div>`).join('');
        const caps = [];
        if (img.illustration) caps.push('<figcaption class="exi-cap exi-cap-ill">Illustration</figcaption>');
        if (img.match === 'similar') caps.push('<figcaption class="hint">Similar exercise shown. The steps below are for this exact exercise.</figcaption>');
        if (img.credit && !img.illustration) caps.push(`<figcaption class="exi-cap">Photo: ${h(img.credit)}. <a href="/credits.html" target="_blank" rel="noopener">Credits</a></figcaption>`);
        return `<figure class="exi-pics"><div class="exi-pic-row${single ? ' single' : ''}">${tiles}</div>${caps.join('')}</figure>`;
      })()
      : placeholder(title, equipment);
    const muscles = (opts.muscles && opts.muscles.length ? opts.muscles : meta.muscles) || [];
    const body = card
      ? [
        section('Setup', card.setup, true),
        section('How to do it', card.steps, true),
        section('Key cues', card.cues, false, 'exi-cues'),
        section('Common mistakes', card.mistakes, false, 'exi-mistakes'),
        section('Safety', card.safety, false, 'exi-safety')
      ].join('')
      : '<p class="hint">We don\'t have a how-to card for this exercise yet. Custom exercises you add yourself won\'t have one.</p>';
    show(`${head('Exercise guide', title)}
      ${pics}
      ${equipList(equipment)}
      ${muscles.length ? `<div class="chip-row exi-muscles">${muscles.map((m) => `<span class="chip chip-static">${h(m)}</span>`).join('')}</div>` : ''}
      ${opts.range ? `<p class="exi-range"><strong>Your target:</strong> ${h(opts.range)}</p>` : ''}
      ${body}
      ${card && HEAVY.test(title) && !isTeen() ? '<p class="exi-1rm-link"><button type="button" class="btn btn-ghost btn-sm" data-1rm-guide>Testing your max? Read the safe 1RM guide ›</button></p>' : ''}
      <p class="hint exi-foot">Stop if you feel sharp or joint pain, dizziness, numbness, or tingling. This is general guidance, not medical advice.${img && !img.credit ? ' Photos: <a href="/credits.html" target="_blank" rel="noopener">Free Exercise DB</a> (public domain).' : ''}</p>`);
  }

  // ---------- library ----------
  function openLibrary() {
    const names = G.names().slice().sort((a, b) => a.localeCompare(b));
    const withPics = names.filter((n) => G.imagesFor(n)).length;
    show(`${head('Exercise library', 'How to do every exercise')}
      <p class="hint">${names.length} exercises, ${withPics} with photos. Tap one for setup, steps, cues, mistakes, and safety notes.</p>
      <input type="search" class="exi-search" id="exi-search" placeholder="Search exercises…" aria-label="Search exercises" autocomplete="off" />
      <div class="exi-lib" id="exi-lib">${names.map((n) => {
        const meta = G.metaFor(n) || {};
        return `<button type="button" class="exi-lib-item" data-ex-info="${h(n)}" data-name="${h(n.toLowerCase())}">${thumbHtml(n, 'sm') || `<span class="ex-thumb sm">${equipIcon((meta.equipment || [])[0])}</span>`}<span><strong>${h(n)}</strong><small>${h((meta.equipment || []).map((k) => (EQUIP[k] || [k])[0]).join(', '))}</small></span><span class="exi-chev" aria-hidden="true">›</span></button>`;
      }).join('')}</div>`);
    const input = document.getElementById('exi-search');
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      document.querySelectorAll('#exi-lib .exi-lib-item').forEach((b) => { b.hidden = !!q && !b.dataset.name.includes(q); });
    });
  }

  // ---------- 1RM guide ----------
  function calcHtml() {
    const u = unitLabel();
    return `<section class="exi-sec exi-calc"><h3>Estimate your 1RM from a normal set</h3>
      <p>Pick a weight you can lift with good form for 3 to 10 reps, stopping with 1 or 2 reps left in the tank. Enter it here.</p>
      <div class="grid-2"><div class="form-row"><label for="exi-calc-w">Weight (${u})</label><input type="text" inputmode="decimal" id="exi-calc-w" placeholder="e.g. 135" autocomplete="off" /></div>
      <div class="form-row"><label for="exi-calc-r">Reps</label><input type="text" inputmode="numeric" id="exi-calc-r" placeholder="e.g. 5" autocomplete="off" /></div></div>
      <div class="exi-calc-out" id="exi-calc-out" aria-live="polite"><span class="hint">Your estimate shows here.</span></div>
      <p class="hint">Epley: weight × (1 + reps ÷ 30). Brzycki: weight × 36 ÷ (37 − reps). Both are most accurate at 10 reps or fewer, and they usually land within about 5–10% of a tested max.</p></section>`;
  }
  function bindCalc() {
    const w = document.getElementById('exi-calc-w');
    const r = document.getElementById('exi-calc-r');
    const out = document.getElementById('exi-calc-out');
    if (!w || !r || !out) return;
    const run = () => {
      const est = window.Progression && window.Progression.estimate1rm(String(w.value).replace(',', '.'), r.value);
      if (!est) { out.innerHTML = '<span class="hint">Enter a weight and 1–20 reps.</span>'; return; }
      const u = unitLabel();
      const fmt = (v) => Math.round(v);
      out.innerHTML = `<div class="exi-calc-big">≈ ${fmt(est.average)} ${u}</div><div class="hint">Epley ${fmt(est.epley)} · Brzycki ${fmt(est.brzycki)}${est.reliable ? '' : ' · over 10 reps the estimate gets rough'}</div>`;
    };
    w.addEventListener('input', run);
    r.addEventListener('input', run);
  }
  const DISCLAIMER = '<p class="exi-disclaimer"><strong>Not medical advice.</strong> This guide is general education. Check with your doctor or physical therapist before max testing if you have a health condition, an injury, or are pregnant.</p>';

  function open1rm() {
    if (isTeen()) {
      show(`${head('Strength guide', 'Estimate your 1RM')}
        <p>For members under 18, Fitness Coach uses an <strong>estimated</strong> 1RM instead of max testing. You get a good number without lifting an all-out single. A true max test should only happen in person with a qualified coach.</p>
        ${calcHtml()}
        ${section('Tips for a good estimate', ['Warm up first with a few lighter sets.', 'Use a lift you know well, with perfect form on every rep.', 'Stop the set while you could still do 1 or 2 more good reps.', 'Train with an adult or coach nearby for heavier sets.'], false)}
        ${DISCLAIMER}`);
      bindCalc();
      return;
    }
    show(`${head('Strength guide', 'How to test your 1RM safely')}
      <p>A 1RM (one-rep max) is the most weight you can lift once with good form. Testing it is safe for experienced, healthy lifters when you follow a plan. For most people, an estimate from a normal set is just as useful.</p>
      <section class="exi-sec exi-warn"><h3>Use an estimate instead if…</h3>${list([
        'You are new to lifting, or your technique on this lift is not yet consistent (as a rough guide, under about 6 months of regular training on it).',
        'You have pain or a current or recent injury, especially in the back, shoulders, hips, or knees.',
        'You are under 18, pregnant, or have a heart condition, high blood pressure, or have been told to avoid heavy straining.',
        'You are sick, under-slept, or very sore today.',
        'You have no spotter and no safety bars or safety arms for the lift.'
      ])}<p class="hint">Jump to <a href="#exi-calc-w" data-exi-jump>the estimate calculator</a>.</p></section>
      ${section('Before you start', [
        'Test one lift per session, early in the session, after a rest day.',
        'Do 5–10 minutes of easy cardio and some dynamic warm-ups for the joints you will use.',
        'Know your rough max so you can plan the warm-ups. Use the calculator below with a recent set if you are not sure.',
        'Put collars on the bar every time.'
      ], false)}
      <section class="exi-sec"><h3>Warm-up sets</h3>
        <div class="exi-table" role="table" aria-label="1RM warm-up plan">
          <div role="row" class="exi-tr exi-th"><span role="columnheader">Set</span><span role="columnheader">Weight</span><span role="columnheader">Reps</span><span role="columnheader">Rest after</span></div>
          <div role="row" class="exi-tr"><span role="cell">1</span><span role="cell">Empty bar or ~40–50%</span><span role="cell">5–10</span><span role="cell">1 min</span></div>
          <div role="row" class="exi-tr"><span role="cell">2</span><span role="cell">~60%</span><span role="cell">3–5</span><span role="cell">2 min</span></div>
          <div role="row" class="exi-tr"><span role="cell">3</span><span role="cell">~70–75%</span><span role="cell">2–3</span><span role="cell">2–3 min</span></div>
          <div role="row" class="exi-tr"><span role="cell">4</span><span role="cell">~80–85%</span><span role="cell">1</span><span role="cell">3 min</span></div>
          <div role="row" class="exi-tr"><span role="cell">5</span><span role="cell">~90% (opener)</span><span role="cell">1</span><span role="cell">3–5 min</span></div>
        </div>
        <p class="hint">Percentages are of your expected max. The opener should feel solid and fast.</p></section>
      ${section('Max attempts', [
        'After the opener, add weight in small jumps: about 5–10 lb (2.5–5 kg, or 2.5–5%) for upper-body lifts and 10–20 lb (5–10 kg, or 5–10%) for lower-body lifts.',
        'Make the jumps smaller as the bar slows down.',
        'Rest 3–5 minutes between heavy singles.',
        'Aim to find your max within 3–5 heavy attempts after the warm-ups. Fatigue builds fast, so more attempts usually means a lower result and more risk.',
        'If you miss, you may try once more after dropping 5–10%. Then stop for the day.'
      ], true)}
      ${section('Spotters and safety bars', [
        'Bench press: use a spotter who knows how to lift off and catch the bar, or set safety arms just below your chest.',
        'Squat: lift inside a rack with safety bars set just below your lowest depth. Practice dumping the bar onto them with an empty bar first.',
        'Deadlift: clear the area and use bumper plates if you have them. Never test with a rounding back to "save" a rep.',
        'Overhead press: lift in a rack with safeties set at about shoulder height.'
      ], false)}
      ${section('Stop the test if…', [
        'Your form clearly breaks down: back rounding, knees caving, hips shooting up, or the bar drifting badly.',
        'You feel any sharp pain or joint pain, or numbness or tingling down an arm or leg.',
        'You feel dizzy, light-headed, short of breath out of proportion, or have chest pain. Stop, sit down, and get medical help if it does not pass quickly.',
        'You have missed twice, or you have done about 5 heavy attempts.'
      ], false, 'exi-safety')}
      ${section('Breathing', ['Take a big breath and brace just before each rep, then breathe out as you finish. Do not hold your breath between reps.', 'If you have high blood pressure, skip true max testing and use the estimate.'], false)}
      ${calcHtml()}
      ${DISCLAIMER}`);
    bindCalc();
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-ex-info], [data-1rm-guide], [data-ex-library], [data-exi-jump]');
    if (!t) return;
    if (t.hasAttribute('data-exi-jump')) { e.preventDefault(); const w = document.getElementById('exi-calc-w'); if (w) { w.scrollIntoView({ block: 'center' }); w.focus({ preventScroll: true }); } return; }
    e.preventDefault();
    e.stopPropagation();
    if (t.hasAttribute('data-1rm-guide')) open1rm();
    else if (t.hasAttribute('data-ex-library')) openLibrary();
    else open(t.dataset.exInfo, { equipment: (t.dataset.exEquip || '').split(',').filter(Boolean), range: t.dataset.exRange || '' });
  }, true);

  window.ExerciseInfo = { open, open1rm, openLibrary, close, thumbHtml, equipIcon };
})();
