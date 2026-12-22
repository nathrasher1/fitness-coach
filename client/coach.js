// Coach view: one read-only card per person who shares with you (GET /api/coach).
// The server decides what each card may show (share permissions, the person's privacy
// toggles, and the under-18 rules); this file only displays it. Nothing here can edit.
(function () {
  const list = document.getElementById('coach-list');
  const navBtn = document.querySelector('#main-nav button[data-panel="coach"]');
  if (!list || !navBtn) return;
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDay = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');
  const wt = (lbs) => (typeof toDisplayWeight === 'function' ? toDisplayWeight(lbs) : `${Number(lbs).toFixed(1)} lbs`);
  const unitLabel = () => (typeof settings !== 'undefined' && settings && settings.unit === 'kg' ? 'kg' : 'lb');
  const delta = (lbs) => {
    const v = unitLabel() === 'kg' ? lbs / 2.20462 : lbs;
    return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1)} ${unitLabel()}`;
  };
  const notShared = '<span class="coach-na">Not shared</span>';
  let data = null;

  function stat(label, value, sub) {
    return `<div class="coach-stat"><div class="coach-stat-label">${h(label)}</div><div class="coach-stat-value">${value}</div>${sub ? `<div class="coach-stat-sub">${sub}</div>` : ''}</div>`;
  }

  function card(c) {
    const initials = h((c.displayName || c.username || '?').slice(0, 2).toUpperCase());
    const avatar = c.avatar && c.avatar.startsWith('data:') ? `<img src="${h(c.avatar)}" alt="" />` : initials;
    const bg = c.avatar && c.avatar.startsWith('#') ? ` style="background:${h(c.avatar)}"` : '';

    let weight;
    if (!c.weight) weight = stat('Weight', notShared);
    else if (c.weight.latest == null) weight = stat('Weight', '<span class="coach-na">No weigh-ins yet</span>');
    else {
      const ch = c.weight.change == null ? 'Not enough weigh-ins for a 14-day change' : `${delta(c.weight.change)} over ${c.weight.windowDays} days`;
      weight = stat('Latest weight', h(wt(c.weight.latest)), `${h(fmtDay(c.weight.date))} · ${h(ch)}`);
    }

    let training;
    if (!c.training) training = stat('Training', notShared);
    else training = stat('Training', `${c.training.sessions} <small>in ${c.training.windowDays} days</small>`, c.training.lastDate ? `Last session ${h(fmtDay(c.training.lastDate))}` : 'No sessions logged yet');

    const streak = c.streak ? stat('Streak', `${c.streak.days} <small>day${c.streak.days === 1 ? '' : 's'}</small>`, c.streak.todayDone ? 'Trained today' : '') : stat('Streak', c.notShared.includes('streak') ? '<span class="coach-na">Private</span>' : '—');

    let ev;
    if (c.notShared.includes('nextEvent')) ev = stat('Next event', notShared);
    else if (!c.nextEvent) ev = stat('Next event', '<span class="coach-na">None scheduled</span>');
    else {
      const d = c.nextEvent.daysAway;
      const when = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`;
      ev = stat('Next event', h(c.nextEvent.name), `${h(when)} · ${h(c.nextEvent.sport)} · ${h(fmtDay(c.nextEvent.date))}`);
    }

    let ready;
    if (c.notShared.includes('readiness')) ready = stat('Readiness', notShared);
    else if (!c.readiness || c.readiness.score == null) ready = stat('Readiness', '<span class="coach-na">No check-in in 3 days</span>');
    else {
      const parts = [['Sleep', c.readiness.sleep], ['Soreness', c.readiness.soreness], ['Mood', c.readiness.mood], ['Energy', c.readiness.energy]].filter(([, v]) => v != null).map(([k, v]) => `${k} ${v}`).join(' · ');
      ready = stat('Readiness', `${c.readiness.score.toFixed(1)} <small>/ 5</small>`, `${h(fmtDay(c.readiness.date))}${parts ? ' · ' + h(parts) : ''}`);
    }

    return `<article class="card coach-card" aria-label="${h(c.displayName)}">
      <header class="coach-head">
        <span class="logo coach-avatar"${bg} aria-hidden="true">${avatar}</span>
        <div class="coach-who"><strong>${h(c.displayName)}</strong><span class="hint">@${h(c.username)}</span></div>
        ${c.factsOnly ? '<span class="chip chip-static coach-facts" title="Under 18: facts only, no goals or deficit advice">Under 18 · facts only</span>' : ''}
      </header>
      <div class="coach-stats">${weight}${training}${streak}${ev}${ready}</div>
      <footer class="coach-foot">
        <span class="hint">Shares: ${h(c.permissions.join(', ') || 'nothing')}</span>
        <span class="coach-actions">
          ${c.training || c.streak || c.weight || (c.permissions || []).includes('food') ? `<button type="button" class="btn btn-secondary btn-sm" data-coach-week="${h(c.id)}" data-coach-name="${h(c.displayName)}">Weekly report</button>` : ''}
          <button type="button" class="btn btn-ghost-outline btn-sm" data-coach-open="${h(c.username)}">Open shared view</button>
        </span>
      </footer>
    </article>`;
  }

  function render() {
    const count = document.getElementById('coach-count');
    if (!data) { list.innerHTML = '<div class="card"><p class="hint">Loading…</p></div>'; return; }
    const clients = data.clients || [];
    if (count) count.textContent = clients.length ? `${clients.length} ${clients.length === 1 ? 'person' : 'people'}` : '';
    list.innerHTML = clients.length
      ? clients.map(card).join('')
      : '<div class="card"><p class="hint">Nobody shares with you yet. When someone gives you Share Access, they show up here.</p></div>';
  }

  async function load() {
    try { data = await api('/coach'); } catch (err) { data = { clients: [] }; if (err.status !== 404) toast(err.message); }
    navBtn.hidden = !((data.clients && data.clients.length) || (typeof currentUser !== 'undefined' && currentUser && currentUser.coachingTier));
    if (window.FCNav) { const a = document.querySelector('#main-nav button[data-panel].active'); if (a) window.FCNav.sync(a.dataset.panel); }
    render();
    return data;
  }

  list.addEventListener('click', (e) => {
    const wk = e.target.closest('[data-coach-week]');
    if (wk && window.WeeklyReport) { window.WeeklyReport.open({ userId: wk.dataset.coachWeek, name: wk.dataset.coachName }); return; }
    const b = e.target.closest('[data-coach-open]');
    if (!b || !window.Social) return;
    if (window.FCNav) window.FCNav.open('people');
    window.Social.openShared(b.dataset.coachOpen);
  });
  document.getElementById('main-nav').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-panel="coach"]');
    if (b) { render(); load(); }
  });

  window.Coach = { load, render, get data() { return data; } };
})();
