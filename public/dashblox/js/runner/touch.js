(() => {
  document.querySelectorAll('.touch-btn[data-key-code]').forEach((btn) => {
    const code = btn.dataset.keyCode;
    const key = btn.dataset.key || code;
    const fire = (type) => window.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true }));
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.classList.add('active'); fire('keydown'); });
    const up = (e) => { e.preventDefault(); if (btn.classList.contains('active')) { btn.classList.remove('active'); fire('keyup'); } };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  });
})();
