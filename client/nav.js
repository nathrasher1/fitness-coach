// Grouped navigation.
//   Desktop / tablet: the sidebar shows 5 groups (Dashboard, Log, Train, People, Settings);
//   Log, Train and People expand to their sections.
//   Phone: a bottom tab bar with the same 5 groups, plus a row of chips for the sections
//   in the open group.
// Every section is still a `#main-nav button[data-panel]`, so existing code that opens a
// panel by clicking that button keeps working. Deep links: /#/<section> (e.g. /#/food,
// /#/diary, /#/coach); the hash follows the open section.
(function () {
  const nav = document.getElementById('main-nav');
  const tabBar = document.getElementById('tab-bar');
  const subNav = document.getElementById('sub-nav');
  if (!nav || !tabBar || !subNav) return;

  const ALIASES = { home: 'dashboard', diary: 'calendar', events: 'goals', log: 'calendar', train: 'workouts', me: 'settings', weight: 'body' };
  const SLUGS = { dashboard: 'home', calendar: 'diary' };
  const DEFAULT_IN_GROUP = { home: 'dashboard', log: 'calendar', train: 'workouts', people: 'people', settings: 'settings' };
  const lastInGroup = {};

  const panelBtn = (panel) => nav.querySelector(`button[data-panel="${panel}"]`);
  const visiblePanels = (group) => [...nav.querySelectorAll(`button[data-panel][data-group="${group}"]`)].filter((b) => !b.hidden);
  const labelOf = (b) => (b.querySelector('.nav-label') || b).textContent.trim();

  // Sections that now live inside another page as a segment (old links keep working).
  const SEGMENTS = { recipes: { panel: 'food', seg: 'recipes' } };

  function open(panel) {
    const segOf = SEGMENTS[panel];
    if (segOf) {
      const host = panelBtn(segOf.panel);
      if (!host || host.hidden) return false;
      host.dataset.nextSeg = segOf.seg;
      host.click();
      return true;
    }
    const b = panelBtn(panel);
    if (b && !b.hidden) { b.click(); return true; }
    return false;
  }

  function setGroupExpanded(groupEl, on) {
    const t = groupEl.querySelector('.nav-group-toggle');
    groupEl.classList.toggle('expanded', on);
    if (t) t.setAttribute('aria-expanded', String(on));
  }

  function renderSubNav(group, panel) {
    const items = visiblePanels(group);
    if (items.length < 2) { subNav.hidden = true; subNav.innerHTML = ''; return; }
    subNav.hidden = false;
    subNav.innerHTML = items.map((b) => {
      const p = b.dataset.panel;
      const on = p === panel;
      return `<button type="button" class="sub-chip${on ? ' active' : ''}" data-sub-panel="${p}"${on ? ' aria-current="page"' : ''}>${labelOf(b)}</button>`;
    }).join('');
    const act = subNav.querySelector('.active');
    if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function sync(panel) {
    const b = panelBtn(panel);
    if (!b) return;
    const group = b.dataset.group;
    lastInGroup[group] = panel;
    nav.querySelectorAll('.nav-group').forEach((g) => {
      const has = g.dataset.group === group;
      g.classList.toggle('has-active', has);
      if (has) setGroupExpanded(g, true);
    });
    tabBar.querySelectorAll('button[data-tab]').forEach((t) => {
      const on = t.dataset.tab === group;
      t.classList.toggle('active', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    renderSubNav(group, panel);
    if (location.pathname === '/' || location.pathname === '/index.html') {
      const segPanel = panel === 'food' && document.getElementById('food')?.classList.contains('seg-recipes') ? 'recipes' : panel;
      const slug = '#/' + (SLUGS[segPanel] || segPanel);
      if (location.hash !== slug) history.replaceState(null, '', slug);
    }
  }

  // Panel switches (any source: sidebar, chips, tabs, other code).
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-panel]');
    if (b) { sync(b.dataset.panel); window.scrollTo(0, 0); return; }
    const t = e.target.closest('.nav-group-toggle');
    if (t) {
      const g = t.closest('.nav-group');
      setGroupExpanded(g, !g.classList.contains('expanded'));
    }
  });
  subNav.addEventListener('click', (e) => {
    const c = e.target.closest('[data-sub-panel]');
    if (c) open(c.dataset.subPanel);
  });
  tabBar.addEventListener('click', (e) => {
    const t = e.target.closest('button[data-tab]');
    if (!t) return;
    const group = t.dataset.tab;
    const want = lastInGroup[group] || DEFAULT_IN_GROUP[group];
    if (!open(want)) open(DEFAULT_IN_GROUP[group]);
  });
  document.addEventListener('click', (e) => {
    const o = e.target.closest && e.target.closest('[data-open-panel]');
    if (o) open(o.dataset.openPanel);
  });

  function fromHash() {
    const m = location.hash.match(/^#\/?([a-z-]+)$/i);
    if (!m) return null;
    const name = m[1].toLowerCase();
    return ALIASES[name] || name;
  }
  window.addEventListener('hashchange', () => {
    const p = fromHash();
    if (p && document.getElementById('app').style.display !== 'none') open(p);
  });

  // People badge mirrors onto the People tab.
  const badge = document.getElementById('people-badge');
  const tabBadge = document.getElementById('tab-people-badge');
  if (badge && tabBadge) {
    new MutationObserver(() => { tabBadge.hidden = badge.hidden; tabBadge.textContent = badge.textContent; })
      .observe(badge, { attributes: true, childList: true, characterData: true, subtree: true });
  }

  // Goals → "Add event" reuses the Home event sheet.
  const addEv = document.getElementById('goals-add-event');
  if (addEv) addEv.addEventListener('click', () => { const b = document.getElementById('next-event-add'); if (b) b.click(); });

  // Called by enterApp once the app is showing.
  function afterEnter() {
    const want = fromHash();
    if (want && want !== 'dashboard' && open(want)) return;
    const active = nav.querySelector('button[data-panel].active');
    sync(active ? active.dataset.panel : 'dashboard');
  }

  window.FCNav = { open, sync, afterEnter, fromHash };
})();
