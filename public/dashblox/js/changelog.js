import { initSecrets, discoverSecret } from './core/secrets.js';

const filterBtns = document.querySelectorAll('.cl-filter-btn[data-filter]');
const cards = document.querySelectorAll('.cl-card[data-tags]');
filterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const filter = btn.dataset.filter;
    filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    cards.forEach((card) => {
      if (filter === 'all') {
        card.classList.remove('is-hidden');
        return;
      }
      const tags = (card.dataset.tags || '').split(/\s+/);
      card.classList.toggle('is-hidden', !tags.includes(filter) && !tags.includes('all'));
    });
  });
});

initSecrets();
const card = document.getElementById('cl-redacted');
const line = document.getElementById('cl-redacted-line');
const decryptRedacted = () => {
  if (!card) return;
  card.style.opacity = '1';
  card.style.borderStyle = 'solid';
  if (line) {
    line.innerHTML = '<strong>🔓 DECRYPTED:</strong> <code>0x1979</code> in Console · Knock 5x on <code>404</code> · <code>/matrix</code> in Chat · Tap Footer 7x.';
  }
  discoverSecret('changelog_cipher');
};
card?.addEventListener('click', decryptRedacted);
card?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    decryptRedacted();
  }
});
