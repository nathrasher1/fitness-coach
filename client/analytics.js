// Owner-only, privacy-respecting usage & goal analytics dashboard.
(function () {
  const panel = document.getElementById('analytics');
  const body = document.getElementById('analytics-body');
  const navBtn = document.querySelector('#main-nav button[data-panel="analytics"]');
  if (!panel || !body || !navBtn) return;

  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FEATURE_LABELS = {
    dashboard: 'Dashboard',
    workouts: 'Workouts',
    food_logging: 'Food logging',
    food_search: 'Food search',
    recipes: 'Recipes',
    weight_tracking: 'Weight tracking',
    body_metrics: 'Body metrics',
    goals: 'Goals',
    weekly_report: 'Weekly report',
    events: 'Events',
    readiness: 'Readiness',
    coach_view: 'Coach view',
    coach_tools: 'Coach plan builders',
    data_import: 'Data import',
    health_sync: 'Health sync',
    social: 'Social',
    sharing: 'Sharing'
  };
  const labelOf = (k) => FEATURE_LABELS[k] || String(k || '').replace(/_/g, ' ');

  function syncNav(user) {
    navBtn.hidden = !(user && user.isOwner === true);
    if (window.FCNav) {
      const a = document.querySelector('#main-nav button[data-panel].active');
      if (a) window.FCNav.sync(a.dataset.panel);
    }
  }

  function renderBucketList(title, items) {
    return `<div class="an-subcard">
      <h3>${h(title)}</h3>
      ${items && items.length ? `<ul class="an-list">${items.map((b) => `<li><span>${h(b.label)}</span><strong>${h(b.display)}</strong></li>`).join('')}</ul>` : '<p class="hint">No data yet.</p>'}
    </div>`;
  }

  function renderOverview(d) {
    const u = d.users || {};
    const g = d.goals || {};
    const maxEv = Math.max(1, ...(d.features || []).map((f) => f.events || 0));

    body.innerHTML = `
      <div class="card an-banner">
        <p class="hint" style="margin:0"><strong>Privacy-first aggregates only.</strong> No third-party trackers, no individual user lists, and groups smaller than ${h(d.privacy.minCohortSize)} are suppressed. ${h(d.privacy.teenNote)}</p>
        <p class="hint" style="margin:6px 0 0">${h(d.privacy.trackingNote)}</p>
      </div>

      <div class="card">
        <div class="flex-between"><h3 style="margin:0">Users &amp; activity</h3><button type="button" class="btn btn-ghost-outline btn-sm" id="an-refresh">Refresh</button></div>
        <div class="an-kpis">
          <div class="an-kpi"><strong>${u.totalSuppressed ? "&lt; 3" : h(u.total)}</strong><span>Total users</span></div>
          <div class="an-kpi"><strong>${h(u.dau)}</strong><span>Active today</span></div>
          <div class="an-kpi"><strong>${h(u.wau)}</strong><span>Active (7d)</span></div>
          <div class="an-kpi"><strong>${h(u.mau)}</strong><span>Active (30d)</span></div>
          <div class="an-kpi"><strong>+${h(u.new7d)} / +${h(u.new30d)}</strong><span>New (7d / 30d)</span></div>
          <div class="an-kpi"><strong>${h(u.coachingTierCount)}</strong><span>Coaching tier</span></div>
        </div>
      </div>

      <div class="card">
        <h3>Most-used features (last 30 days)</h3>
        ${(d.features && d.features.length) ? `<div class="an-bars">${d.features.map((f) => {
          const pct = Math.max(4, Math.round((f.events / maxEv) * 100));
          return `<div class="an-bar-row">
            <div class="an-bar-meta"><span>${h(labelOf(f.feature))}</span><span class="hint">${h(f.events)} uses · ${h(f.uniqueUsers)} ${f.uniqueUsers === 1 ? 'user' : 'users'}</span></div>
            <div class="an-bar-track"><div class="an-bar-fill" style="width:${pct}%"></div></div>
          </div>`;
        }).join('')}</div>` : '<p class="hint">No feature events recorded yet. Events populate as people use the app after this update goes live.</p>'}
      </div>

      <div class="card">
        <h3>Demographics (existing profile &amp; About You fields)</h3>
        <div class="an-grid">
          ${renderBucketList('Age group', d.demographics.ageGroups)}
          ${renderBucketList('Sex', d.demographics.sex)}
          ${renderBucketList('Primary goal', d.demographics.primaryGoal)}
          ${renderBucketList('Experience', d.demographics.experience)}
        </div>
      </div>

      <div class="card">
        <h3>Top features by demographic</h3>
        ${(d.featuresByAge && d.featuresByAge.length) ? d.featuresByAge.map((c) => `
          <div class="an-cohort">
            <strong>${h(c.cohort)}</strong> <span class="hint">(${h(c.cohortSize)} users)</span>
            <p class="hint" style="margin:4px 0 0">${c.topFeatures.length ? c.topFeatures.map((t) => `${h(labelOf(t.feature))} (${h(t.users)})`).join(' · ') : 'Not enough usage data yet (min 3 users per feature)'}</p>
          </div>
        `).join('') : '<p class="hint">Cohorts appear once at least 3 users are in a demographic group.</p>'}
      </div>

      <div class="card">
        <h3>Goals &amp; consistency</h3>
        <div class="an-kpis">
          <div class="an-kpi"><strong>${g.suppressed ? '< 3' : (g.weightGoalsMetPct != null ? g.weightGoalsMetPct + '%' : '—')}</strong><span>Weight goals met</span></div>
          <div class="an-kpi"><strong>${g.suppressed ? '< 3' : (g.weightGoalsProgressPct != null ? g.weightGoalsProgressPct + '%' : '—')}</strong><span>Met or progressing</span></div>
          <div class="an-kpi"><strong>${h(g.consistentWorkouts7d)}</strong><span>2+ workouts (7d)</span></div>
          <div class="an-kpi"><strong>${h(g.consistentFoodLoggers7d)}</strong><span>3+ food days (7d)</span></div>
        </div>
        <p class="hint" style="margin-top:8px">Adult weight goals evaluated: ${h(g.weightGoalsEvaluated)}. Teen accounts are excluded from adult weight-goal rates.</p>
      </div>
    `;
  }

  async function load() {
    body.innerHTML = '<div class="card"><p class="hint">Loading owner analytics…</p></div>';
    try {
      const data = await api('/analytics/overview');
      renderOverview(data);
    } catch (err) {
      body.innerHTML = `<div class="card"><p class="error-msg">${h(err.message || 'Owner analytics unavailable')}</p></div>`;
    }
  }

  body.addEventListener('click', (e) => {
    if (e.target.id === 'an-refresh') load();
  });

  document.getElementById('main-nav').addEventListener('click', (e) => {
    if (e.target.closest('button[data-panel="analytics"]')) load();
  });

  window.OwnerAnalytics = { syncNav, load };
})();
