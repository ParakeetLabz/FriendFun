// DashBlox Suggestions — anyone signed in can send; only the owner (Blitz) can read.
// The privacy is enforced by the database (row-level security), not just by this page.
import { requireSession } from '../auth.js';
import { submitSuggestion, fetchSuggestions, deleteSuggestion, fetchCloudProfile } from '../supabase.js';

const session = requireSession();
const $ = (id) => document.getElementById(id);

const text = $('sg-text');
const status = $('sg-status');
function setStatus(msg, kind = '') { status.textContent = msg; status.className = 'sg-status' + (kind ? ` ${kind}` : ''); }
text.addEventListener('input', () => { $('sg-count').textContent = `${text.value.length} / 500`; });

if (session?.guest) {
  setStatus('Guests can’t send suggestions — sign in with a DashBlox account first.', 'err');
  $('sg-send').disabled = true;
}

$('sg-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('sg-send');
  btn.disabled = true; setStatus('Sending…');
  const res = await submitSuggestion(text.value);
  btn.disabled = false;
  if (res.ok) { text.value = ''; $('sg-count').textContent = '0 / 500'; setStatus('✅ Thanks! Your suggestion was sent privately to the owner.', 'ok'); }
  else setStatus(res.error || 'Could not send your suggestion.', 'err');
});

function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

async function renderInbox() {
  const list = $('sg-list');
  list.textContent = 'Loading…';
  const res = await fetchSuggestions();
  list.innerHTML = '';
  $('sg-inbox-count').textContent = res.ok ? `(${res.data.length})` : '';
  if (!res.ok) { list.innerHTML = '<div class="sg-empty">Couldn’t load suggestions right now.</div>'; return; }
  if (!res.data.length) { list.innerHTML = '<div class="sg-empty">No suggestions yet.</div>'; return; }
  for (const s of res.data) {
    const item = document.createElement('div'); item.className = 'sg-item';
    const meta = document.createElement('div'); meta.className = 'sg-item-meta';
    const who = document.createElement('span'); who.innerHTML = 'From <strong></strong>'; who.querySelector('strong').textContent = s.username || 'Player';
    const right = document.createElement('span');
    const when = document.createElement('span'); when.textContent = timeAgo(s.created_at); when.title = new Date(s.created_at).toLocaleString();
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn btn-sm btn-ghost'; del.textContent = '🗑️ Done'; del.style.marginLeft = '8px';
    del.setAttribute('aria-label', `Delete suggestion from ${s.username || 'Player'}`);
    del.onclick = async () => { del.disabled = true; if (await deleteSuggestion(s.id)) item.remove(); else del.disabled = false; };
    right.append(when, del);
    meta.append(who, right);
    const body = document.createElement('div'); body.className = 'sg-item-body'; body.textContent = s.message; // textContent: never render player text as HTML
    item.append(meta, body);
    list.appendChild(item);
  }
}

// Show the inbox only to the owner. (Even if someone forces this open, the database returns nothing to non-owners.)
fetchCloudProfile().then((prof) => {
  if (prof?.role === 'owner') {
    $('sg-inbox').hidden = false;
    $('sg-refresh').onclick = renderInbox;
    renderInbox();
  }
});
