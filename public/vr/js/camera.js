// VoxelRush orbit camera (Roblox-style) for third-person 3D games.
// const cam = orbitCam(G, { dist: 14, min: 1.2, max: 45, pitch: 0.45, height: 2.6, colliders: [meshes], autoBehind: false, shiftLock: true });
// each frame: cam.update(dt, x, y, z, heading?, moving?)
// movement: const [dx, dz] = cam.move(ix, iz)   // ix: right(+)/left(-), iz: back(+)/forward(-) → world dx,dz
// cam.yaw, cam.pitch, cam.dist · cam.first (true when zoomed fully in) · cam.locked (shift-lock on) · cam.dragging
// Desktop: mouse look by default (pointer lock starts with the game; Esc pauses). Pass mouseLook:false to keep drag-to-rotate + Shift-lock.
// Controls: drag (mouse or one finger on the 3D view) = rotate · wheel / pinch = zoom · Shift = shift-lock (desktop).
export function orbitCam(G, o = {}) {
  const T = G.T, cv = G.renderer.domElement;
  const cam = {
    yaw: o.yaw ?? 0, pitch: o.pitch ?? 0.45, dist: o.dist ?? 14, min: o.min ?? 1.2, max: o.max ?? 45,
    height: o.height ?? 2.6, colliders: o.colliders || [], autoBehind: !!o.autoBehind, first: false, locked: false, dragging: false,
    sens: o.sens ?? 0.006, enabled: true,
  };
  const desk = matchMedia('(hover:hover) and (pointer:fine)').matches, mouseLook = desk && o.mouseLook !== false;
  if (mouseLook) { G.wantLock = true; document.addEventListener('pointerlockchange', () => { cam.locked = document.pointerLockElement === cv; }); }
  let tYaw = cam.yaw, tPitch = cam.pitch, tDist = cam.dist, eff = cam.dist, lastDrag = -10, now = 0;
  const pos = new T.Vector3(), tgt = new T.Vector3(), dir = new T.Vector3(), ray = new T.Raycaster();
  const ptrs = new Map(); let pinch0 = 0, pinchD = 0;
  const clampP = p => Math.max(-0.35, Math.min(1.35, p));
  const rot = (dx, dy) => { tYaw -= dx * cam.sens; tPitch = clampP(tPitch + dy * cam.sens); lastDrag = now; };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (!cam.enabled) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); pinchD = tDist; }
  });
  addEventListener('pointermove', e => {
    if (cam.locked && document.pointerLockElement === cv) { rot(e.movementX, e.movementY); return; }
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0 > 0) tDist = Math.max(cam.min, Math.min(cam.max, pinchD * pinch0 / Math.max(20, d))); return; }
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) { cam.dragging = true; rot(dx * (e.pointerType === 'touch' ? 1.4 : 1), dy * (e.pointerType === 'touch' ? 1.4 : 1)); }
  });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = 0; if (!ptrs.size) setTimeout(() => { cam.dragging = false; }, 0); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); tDist = Math.max(cam.min, Math.min(cam.max, tDist * Math.pow(1.0015, e.deltaY))); }, { passive: false });
  if (o.shiftLock !== false && !mouseLook) addEventListener('keydown', e => {
    if ((e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') || e.repeat || G.state !== 'play') return;
    cam.locked = !cam.locked;
    if (cam.locked) cv.requestPointerLock?.(); else if (document.pointerLockElement === cv) document.exitPointerLock();
  });
  if (!mouseLook) document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== cv && cam.locked) cam.locked = false; });
  // keyboard look: [ and ] (or , and .) turn the camera, PageUp/PageDown zoom
  addEventListener('keydown', e => { if (G.state !== 'play') return; if (e.code === 'BracketLeft' || e.code === 'Comma') tYaw += 0.25; else if (e.code === 'BracketRight' || e.code === 'Period') tYaw -= 0.25; else if (e.code === 'PageUp') cam.zoom(0.8); else if (e.code === 'PageDown') cam.zoom(1.25); });
  cam.zoom = f => { tDist = Math.max(cam.min, Math.min(cam.max, tDist * f)); };
  cam.snap = (yaw, pitch, dist) => { if (yaw != null) cam.yaw = tYaw = yaw; if (pitch != null) cam.pitch = tPitch = pitch; if (dist != null) cam.dist = tDist = eff = dist; };
  cam.move = (ix, iz) => { const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), f = -iz; return [ix * c - f * s, -ix * s - f * c]; };
  cam.update = (dt, x, y, z, heading, moving) => {
    now += dt;
    if (cam.autoBehind && heading != null && moving && !cam.locked && now - lastDrag > 1.2 && !ptrs.size) {
      const want = heading + Math.PI; let d = Math.atan2(Math.sin(want - tYaw), Math.cos(want - tYaw)); tYaw += d * Math.min(1, dt * 2.2);
    }
    const k = Math.min(1, dt * 14);
    cam.yaw += (tYaw - cam.yaw) * k; cam.pitch += (tPitch - cam.pitch) * k; cam.dist += (tDist - cam.dist) * Math.min(1, dt * 10);
    tgt.set(x, y + cam.height, z);
    dir.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
    let want = cam.dist;
    if (cam.colliders.length && want > 0.6) {
      ray.set(tgt, dir); ray.far = want + 0.4;
      const hit = ray.intersectObjects(cam.colliders, false)[0];
      if (hit) want = Math.max(0.5, hit.distance - 0.45);
    }
    eff = want < eff ? want : eff + (want - eff) * Math.min(1, dt * 4);   // snap in, ease out
    pos.copy(tgt).addScaledVector(dir, eff); if (pos.y < 0.4) pos.y = 0.4;
    G.camera.position.copy(pos);
    cam.first = cam.dist < cam.min + 0.35;
    if (cam.first) G.camera.lookAt(tgt.x - dir.x * 5, tgt.y - dir.y * 5, tgt.z - dir.z * 5); else G.camera.lookAt(tgt);
  };
  return cam;
}
