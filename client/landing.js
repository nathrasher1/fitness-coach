// Logged-out landing page: pitch, feature highlights, privacy, and Log in / Sign up / Demo.
// The existing log in and sign up forms live in #auth-card and open over the landing page.
(function () {
  const screen = document.getElementById('auth-screen');
  if (!screen) return;

  function openAuth(view) {
    if (window.Account && window.Account.authView) window.Account.authView(view);
    else screen.classList.add('auth-open');
    window.scrollTo(0, 0);
    const first = document.querySelector(`#${view} input`);
    if (first) setTimeout(() => first.focus(), 50);
  }
  function closeAuth() {
    screen.classList.remove('auth-open');
    if (location.pathname === '/reset') history.replaceState(null, '', '/');
  }

  screen.addEventListener('click', (e) => {
    const o = e.target.closest('[data-auth-open]');
    if (o) return openAuth(o.dataset.authOpen);
    if (e.target.closest('#auth-back')) return closeAuth();
    if (e.target.closest('#landing-demo') && window.Demo) return window.Demo.start();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && screen.classList.contains('auth-open') && screen.style.display !== 'none') closeAuth();
  });

  window.Landing = { openAuth, closeAuth };
})();
