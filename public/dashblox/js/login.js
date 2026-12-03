import * as THREE from 'three';
import { signIn, signUp, signInAsGuest, getSession, capturePendingReferral } from './auth.js';
const pendingRef = capturePendingReferral();
const rawNext = new URLSearchParams(location.search).get('next') || '';
const nextTarget = /^[a-z0-9_-]+\.html(\?[a-z0-9_=&%-]*)?$/i.test(rawNext) ? rawNext : 'home.html';
if (getSession() && location.hash !== '#signup') location.replace(nextTarget);

const $ = id => document.getElementById(id);

// Password Eye Toggle
document.querySelectorAll('[data-toggle-pass]').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = $(btn.getAttribute('data-toggle-pass'));
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.textContent = show ? '🙈' : '👁️';
  });
});

// Guest Sign-In
const launchGuest = () => {
  signInAsGuest();
  location.href = nextTarget;
};
if ($('btn-guest')) $('btn-guest').onclick = launchGuest;
if ($('btn-header-guest')) $('btn-header-guest').onclick = launchGuest;
if ($('footer-guest-link')) {
  $('footer-guest-link').onclick = (e) => {
    e.preventDefault();
    launchGuest();
  };
}

// Tab switching + lazy 3D resize
let preview3DInitialized = false;
const show = login => {
  $('tab-login').classList.toggle('active', login);
  $('tab-signup').classList.toggle('active', !login);
  $('tab-login').setAttribute('aria-selected', String(login));
  $('tab-signup').setAttribute('aria-selected', String(!login));
  $('form-login').classList.toggle('hidden', !login);
  $('form-signup').classList.toggle('hidden', login);
  if ($('nav-link-terminal')) $('nav-link-terminal').classList.toggle('active', login);
  if ($('nav-link-rig')) $('nav-link-rig').classList.toggle('active', !login);
  $('terminal-subtitle').textContent = login
    ? 'Sign in or create a free cloud-synced account'
    : 'Customize your starter 3D Voxel Rig & claim your Callsign';
  $('login-error').textContent = '';
  $('signup-error').textContent = '';
  if (!login) {
    if (!preview3DInitialized) {
      initVoxelPreview();
      preview3DInitialized = true;
    } else {
      window.dispatchEvent(new Event('resize'));
    }
  }
};
$('tab-login').onclick = () => show(true);
$('tab-signup').onclick = () => show(false);
if ($('btn-header-signup')) {
  $('btn-header-signup').onclick = () => {
    show(false);
    $('terminal-heading')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
}
if ($('nav-link-terminal')) {
  $('nav-link-terminal').onclick = (e) => {
    e.preventDefault();
    show(true);
    $('terminal-heading')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
}
if ($('nav-link-rig')) {
  $('nav-link-rig').onclick = (e) => {
    e.preventDefault();
    show(false);
    $('terminal-heading')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
}

// Callsign counter badge
const signupUser = $('signup-user');
const callsignBadge = $('callsign-badge');
if (signupUser && callsignBadge) {
  signupUser.addEventListener('input', () => {
    const len = signupUser.value.trim().length;
    callsignBadge.textContent = `${len}/20`;
    callsignBadge.classList.toggle('valid', len >= 3);
  });
}

// Password strength meter
const signupPass = $('signup-pass');
const strengthLabel = $('strength-label');
const bars = [$('meter-bar-1'), $('meter-bar-2'), $('meter-bar-3'), $('meter-bar-4')];
if (signupPass && strengthLabel) {
  signupPass.addEventListener('input', () => {
    const val = signupPass.value;
    let score = 0;
    if (val.length >= 4) score++;
    if (val.length >= 6) score++;
    if (/[A-Z]/.test(val) || /[0-9]/.test(val)) score++;
    if (/[^A-Za-z0-9]/.test(val) && val.length >= 8) score++;
    const palette = ['#f43f5e', '#facc15', '#00b4ff', '#22c55e'];
    const labels = ['Short (min 6)', 'Ready', 'Strong', 'Maximum Security'];
    bars.forEach((b, idx) => {
      if (!b) return;
      b.style.background = idx < score ? palette[score - 1] : 'rgba(30, 41, 59, 0.9)';
    });
    if (score === 0) {
      strengthLabel.textContent = 'None';
      strengthLabel.style.color = 'var(--muted)';
    } else {
      strengthLabel.textContent = labels[score - 1];
      strengthLabel.style.color = palette[score - 1];
    }
  });
}

// Auth form submissions
async function run(btn, errEl, fn, busyLabel = 'Working…') {
  errEl.textContent = '';
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = busyLabel;
  try {
    await fn();
    location.href = nextTarget;
  } catch (e) {
    errEl.textContent = e.message;
    btn.disabled = false;
    btn.textContent = origText;
  }
}
$('form-login').onsubmit = e => {
  e.preventDefault();
  run($('btn-login'), $('login-error'), () => signIn($('login-user').value, $('login-pass').value), 'Signing in…');
};
$('form-signup').onsubmit = e => {
  e.preventDefault();
  const skinKey = $('selected-starter-skin')?.value || 'cyber_runner';
  const refCode = $('signup-referral')?.value.trim() || pendingRef || '';
  run($('btn-signup'), $('signup-error'), () => signUp($('signup-user').value.trim(), $('signup-pass').value, skinKey, refCode), 'Creating account…');
};

if ($('btn-random-user') && signupUser) {
  const ADJ = ['Turbo', 'Cyber', 'Cosmic', 'Neon', 'Super', 'Mega', 'Pixel', 'Happy', 'Blaze', 'Star'];
  const NOUN = ['Fox', 'Pup', 'Rex', 'Ninja', 'Knight', 'Comet', 'Hero', 'Panda', 'Tiger', 'Dasher'];
  $('btn-random-user').onclick = () => {
    const a = ADJ[Math.floor(Math.random() * ADJ.length)];
    const n = NOUN[Math.floor(Math.random() * NOUN.length)];
    const num = Math.floor(10 + Math.random() * 89);
    signupUser.value = `${a}${n}_${num}`;
    signupUser.dispatchEvent(new Event('input'));
  };
}

if ($('btn-toggle-ref-field')) {
  $('btn-toggle-ref-field').onclick = () => {
    const field = $('signup-referral-field');
    if (field) field.style.display = field.style.display === 'none' ? 'block' : 'none';
  };
}

if (pendingRef) {
  const refBanner = $('referral-welcome-banner');
  const refNameEl = $('ref-inviter-name');
  const refInput = $('signup-referral');
  const toggleWrap = $('signup-referral-toggle-wrap');
  const submitBtn = $('btn-signup');
  if (refBanner && refNameEl) {
    refNameEl.textContent = pendingRef;
    refBanner.style.display = 'flex';
  }
  if (refInput && !refInput.value) refInput.value = pendingRef;
  if (toggleWrap) toggleWrap.style.display = 'none';
  if (submitBtn) submitBtn.textContent = '🎁 Claim +100 DashBitz & Play!';
  show(false);
} else if (location.hash === '#signup') {
  show(false);
}

// Starter Archetype Picker
const skinCards = document.querySelectorAll('.starter-skin-card');
skinCards.forEach(card => {
  card.addEventListener('click', () => {
    const archKey = card.getAttribute('data-arch-key') || 'cyber_runner';
    const skinName = card.getAttribute('data-skin') || 'Cyber Runner';
    const traitText = card.getAttribute('data-trait') || '+5% Sprint';
    const color = card.getAttribute('data-color') || '#22d3ee';
    skinCards.forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    if ($('selected-starter-skin')) $('selected-starter-skin').value = archKey;
    if ($('selected-skin-name')) $('selected-skin-name').textContent = '✨ ' + skinName;
    if ($('hud-archetype-title')) $('hud-archetype-title').textContent = skinName;
    if ($('hud-archetype-role')) {
      $('hud-archetype-role').textContent = traitText;
      $('hud-archetype-role').style.color = color;
    }
    if ($('hud-archetype-dot')) {
      $('hud-archetype-dot').style.background = color;
      $('hud-archetype-dot').style.boxShadow = `0 0 8px ${color}`;
    }
    if (window.dashBlox3DPreview) window.dashBlox3DPreview.setArchetype(archKey);
  });
});

// Stitch Three.js 3D Voxel Character Rig Preview
function initVoxelPreview() {
  const container = $('voxel-character-preview-container');
  if (!container) return;
  container.innerHTML = '';
  const width = container.clientWidth || 380;
  const height = container.clientHeight || 215;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
  camera.position.set(0, 1.35, 3.9);
  camera.lookAt(0, 0.95, 0);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    container.innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#94a3b8;font-size:.9rem;">3D Preview unavailable (WebGL disabled)</div>';
    return;
  }
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const keyLight = new THREE.DirectionalLight(0x00f0ff, 1.9);
  keyLight.position.set(3, 4, 3);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xa855f7, 1.4);
  fillLight.position.set(-3, 2, -2);
  scene.add(fillLight);

  const baseGroup = new THREE.Group();
  scene.add(baseGroup);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.25, 0.08, 32),
    new THREE.MeshPhongMaterial({ color: 0x0f172a, emissive: 0x002244, specular: 0x00b4ff, shininess: 30 })
  );
  disc.position.y = -0.04;
  baseGroup.add(disc);

  const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.23, 32), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  baseGroup.add(ring);

  const characterGroup = new THREE.Group();
  scene.add(characterGroup);

  function box(w, h, d, colorHex, x = 0, y = 0, z = 0, emissiveHex = 0x000000) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: colorHex, emissive: emissiveHex })
    );
    m.position.set(x, y, z);
    return m;
  }

  const archetypes = {
    cyber_runner: { primary: 0x0284c7, secondary: 0x0f172a, accent: 0x00f0ff, visor: 0x38bdf8, skin: 0xfbd38d, hair: 0x0f172a },
    void_knight: { primary: 0x6b21a8, secondary: 0x1e1b4b, accent: 0xc084fc, visor: 0xe879f9, skin: 0xcbd5e1, hair: 0x18181b },
    pixel_mage: { primary: 0x059669, secondary: 0x064e3b, accent: 0x34d399, visor: 0x6ee7b7, skin: 0xfed7aa, hair: 0xd97706 },
    solar_mecha: { primary: 0xd97706, secondary: 0x27272a, accent: 0xfbbf24, visor: 0xffedd5, skin: 0x94a3b8, hair: 0x3f3f46 },
  };

  let limbs = {};
  function buildCharacter(archKey) {
    while (characterGroup.children.length > 0) {
      const child = characterGroup.children[0];
      child.traverse(node => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          if (Array.isArray(node.material)) node.material.forEach(m => m.dispose());
          else node.material.dispose();
        }
      });
      characterGroup.remove(child);
    }
    const arch = archetypes[archKey] || archetypes.cyber_runner;
    characterGroup.add(box(0.48, 0.48, 0.48, arch.skin, 0, 1.68, 0));
    characterGroup.add(box(0.52, 0.28, 0.52, arch.hair, 0, 1.82, 0));
    characterGroup.add(box(0.44, 0.12, 0.08, arch.visor, 0, 1.68, 0.23, arch.accent));
    characterGroup.add(box(0.5, 0.65, 0.28, arch.primary, 0, 1.15, 0));
    characterGroup.add(box(0.42, 0.42, 0.08, arch.secondary, 0, 1.2, 0.13));
    characterGroup.add(box(0.14, 0.14, 0.06, arch.accent, 0, 1.24, 0.16, arch.accent));

    const armLGroup = new THREE.Group();
    armLGroup.position.set(-0.38, 1.4, 0);
    armLGroup.add(box(0.2, 0.6, 0.2, arch.primary, 0, -0.28, 0), box(0.18, 0.14, 0.18, arch.skin, 0, -0.56, 0));
    characterGroup.add(armLGroup);

    const armRGroup = new THREE.Group();
    armRGroup.position.set(0.38, 1.4, 0);
    armRGroup.add(box(0.2, 0.6, 0.2, arch.primary, 0, -0.28, 0), box(0.18, 0.14, 0.18, arch.skin, 0, -0.56, 0));
    if (archKey === 'cyber_runner') armRGroup.add(box(0.08, 0.22, 0.24, arch.accent, 0, -0.58, 0.14, arch.accent));
    if (archKey === 'void_knight') armRGroup.add(box(0.06, 0.72, 0.14, arch.accent, 0, -0.3, 0.2, arch.accent));
    if (archKey === 'pixel_mage') armRGroup.add(box(0.06, 0.9, 0.06, 0x78350f, 0, -0.15, 0.15), box(0.16, 0.16, 0.16, arch.accent, 0, 0.35, 0.15, arch.accent));
    if (archKey === 'solar_mecha') armRGroup.add(box(0.12, 0.45, 0.1, arch.accent, 0, -0.4, 0.16, arch.accent));
    characterGroup.add(armRGroup);

    const legLGroup = new THREE.Group();
    legLGroup.position.set(-0.14, 0.8, 0);
    legLGroup.add(box(0.2, 0.65, 0.22, arch.secondary, 0, -0.32, 0), box(0.22, 0.16, 0.26, arch.primary, 0, -0.65, 0.02));
    characterGroup.add(legLGroup);

    const legRGroup = new THREE.Group();
    legRGroup.position.set(0.14, 0.8, 0);
    legRGroup.add(box(0.2, 0.65, 0.22, arch.secondary, 0, -0.32, 0), box(0.22, 0.16, 0.26, arch.primary, 0, -0.65, 0.02));
    characterGroup.add(legRGroup);

    ringMat.color.setHex(arch.accent);
    keyLight.color.setHex(arch.accent);
    limbs = { armLGroup, armRGroup };
  }

  buildCharacter($('selected-starter-skin')?.value || 'cyber_runner');

  let isDragging = false, prevX = 0, autoRotate = true;
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', e => { isDragging = true; prevX = e.clientX; autoRotate = false; });
  window.addEventListener('pointermove', e => {
    if (!isDragging) return;
    const dx = e.clientX - prevX;
    prevX = e.clientX;
    characterGroup.rotation.y += dx * 0.018;
    baseGroup.rotation.y += dx * 0.018;
  });
  window.addEventListener('pointerup', () => {
    isDragging = false;
    setTimeout(() => { if (!isDragging) autoRotate = true; }, 2200);
  });

  window.dashBlox3DPreview = {
    setArchetype(key) { buildCharacter(key); characterGroup.position.y = 0.22; },
    toggleSpin() { autoRotate = !autoRotate; },
    resetView() { characterGroup.rotation.y = 0; baseGroup.rotation.y = 0; }
  };

  if ($('btn-3d-spin')) $('btn-3d-spin').onclick = () => window.dashBlox3DPreview.toggleSpin();
  if ($('btn-3d-reset')) $('btn-3d-reset').onclick = () => window.dashBlox3DPreview.resetView();

  window.addEventListener('resize', () => {
    const w = container.clientWidth || 380;
    const h = container.clientHeight || 215;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  const clock = new THREE.Clock();
  let rafId = 0;
  (function animate() {
    rafId = requestAnimationFrame(animate);
    if (document.hidden || $('form-signup')?.classList.contains('hidden')) {
      clock.getDelta();
      return;
    }
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    characterGroup.position.y = THREE.MathUtils.lerp(characterGroup.position.y, Math.sin(t * 2.4) * 0.04, Math.min(1, dt * 8));
    if (limbs.armLGroup && limbs.armRGroup) {
      limbs.armLGroup.rotation.x = Math.sin(t * 2.4) * 0.08;
      limbs.armRGroup.rotation.x = -Math.sin(t * 2.4) * 0.08;
    }
    if (autoRotate) {
      characterGroup.rotation.y += dt * 0.85;
      baseGroup.rotation.y += dt * 0.85;
    }
    ring.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
    renderer.render(scene, camera);
  })();

  window.addEventListener('pagehide', () => {
    if (rafId) cancelAnimationFrame(rafId);
    renderer.dispose();
  }, { once: true });
}

// Floating background voxel cubes
const colors = ['#00b4ff', '#f43f5e', '#22c55e', '#facc15', '#a855f7'];
for (let i = 0; i < 18; i++) {
  const s = document.createElement('span');
  const size = 20 + Math.random() * 50;
  Object.assign(s.style, {
    left: Math.random() * 100 + 'vw',
    width: size + 'px',
    height: size + 'px',
    background: colors[i % colors.length],
    animationDuration: 12 + Math.random() * 16 + 's',
    animationDelay: -Math.random() * 20 + 's'
  });
  $('cubes').appendChild(s);
}
