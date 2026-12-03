(function () {
  var s = document.querySelector('.db-switcher');
  if (s) {
    var p = location.pathname.split('/').pop() || 'index.html';
    s.querySelectorAll('.db-switch-item').forEach(function (a) {
      var h = (a.getAttribute('href') || '').split('/').pop().split('#')[0];
      if (h === p) {
        a.classList.add('is-current');
        a.setAttribute('aria-current', 'page');
      }
    });
    var sm = s.querySelector('summary');
    var syncExpanded = function () {
      if (sm) sm.setAttribute('aria-expanded', String(Boolean(s.open)));
    };
    syncExpanded();
    s.addEventListener('toggle', syncExpanded);
    document.addEventListener('pointerdown', function (e) {
      if (s.open && !s.contains(e.target)) s.open = false;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && s.open) {
        s.open = false;
        e.stopPropagation();
        if (sm) sm.focus();
      }
    });
  }

  // Prevent HUD buttons (#btn-mute, #btn-pause, etc.) from trapping Spacebar during gameplay
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn || btn.closest('dialog, .modal, .overlay, [role="dialog"]')) return;
    if (
      btn.id === 'btn-mute' ||
      btn.id === 'btn-pause' ||
      btn.id === 'btn-respawn' ||
      btn.classList.contains('icon') ||
      btn.closest('.hud-top, .top-actions, .hud, .uno-topbar, .topbar')
    ) {
      btn.blur();
    }
  });
  // Propagate 1984 Classic Mac Mode across all game pages
  try {
    if (localStorage.getItem('bv_mac_theme') === '1') {
      import('./mac-theme.js').then(function (m) { m.applySavedMacTheme(); }).catch(function () {});
    }
  } catch (e) {}
})();
