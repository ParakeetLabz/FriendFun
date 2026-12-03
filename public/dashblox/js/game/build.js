// Build Mode: ghost preview, grid snap, place/delete/paint, shape/size/color, undo, localStorage persistence.
import * as THREE from 'three';
import { parts, partsVersion, addPart, removePart, setPartColor, makeGeometry, serializePart, saveUserParts } from './world.js';
import { updateChallengeProgress } from '../auth.js';

export const PALETTE = [
  '#ef4444', '#f97316', '#facc15', '#22c55e',
  '#14b8a6', '#00a2ff', '#6366f1', '#a855f7',
  '#ec4899', '#ffffff', '#94a3b8', '#334155',
];

export function createBuilder(scene, camera, controls, username, sfx, onToast, onBlockChange) {
  let active = false;
  let tool = 'place'; // 'place' | 'delete' | 'paint'
  let shape = 'box';
  let color = PALETTE[5];
  let rot = 0;
  const size = new THREE.Vector3(4, 1, 2);
  const undoStack = [];

  const raycaster = new THREE.Raycaster();
  const centerNDC = new THREE.Vector2(0, 0);
  const ghostMat = new THREE.MeshStandardMaterial({
    color, transparent: true, opacity: 0.45, roughness: 0.5, depthWrite: false,
  });
  let ghost = new THREE.Mesh(makeGeometry(shape, size.x, size.y, size.z), ghostMat);
  ghost.visible = false;
  scene.add(ghost);

  let hoveredPart = null;
  const highlightBox = new THREE.BoxHelper(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), 0xffffff);
  highlightBox.visible = false;
  scene.add(highlightBox);

  let cachedVersion = -1;
  let cachedMeshes = [];

  function rebuildGhost() {
    if (ghost.geometry && !ghost.geometry.userData?.shared) ghost.geometry.dispose();
    ghost.geometry = makeGeometry(shape, size.x, size.y, size.z);
    ghost.rotation.y = (rot * Math.PI) / 2;
    ghostMat.color.set(color);
  }

  function effectiveSize() {
    return rot % 2 ? new THREE.Vector3(size.z, size.y, size.x) : size.clone();
  }

  function updateHover() {
    if (!active) { ghost.visible = false; highlightBox.visible = false; return; }
    raycaster.setFromCamera(controls.shiftLock ? centerNDC : controls.mouse, camera);
    if (cachedVersion !== partsVersion) {
      cachedMeshes = parts.map(p => p.mesh);
      cachedVersion = partsVersion;
    }
    const hits = raycaster.intersectObjects(cachedMeshes, false);
    hoveredPart = null;
    ghost.visible = false;
    highlightBox.visible = false;
    if (!hits.length || hits[0].distance > 140) return;

    const hit = hits[0];
    const part = hit.object.userData.part;
    if (!part) return;
    hoveredPart = part;

    if (tool === 'place') {
      const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      const es = effectiveSize();
      const pos = hit.point.clone().addScaledVector(n, 0.01);
      pos.x = Math.round(pos.x + (n.x * es.x) / 2);
      pos.z = Math.round(pos.z + (n.z * es.z) / 2);
      if (Math.abs(n.y) > 0.5) {
        pos.y = hit.point.y + (n.y > 0 ? es.y / 2 : -es.y / 2);
      } else {
        pos.y = Math.round(pos.y * 2) / 2;
      }
      ghost.position.copy(pos);
      ghost.visible = true;
    } else if (!part.locked) {
      highlightBox.setFromObject(part.mesh);
      highlightBox.material.color.set(tool === 'delete' ? 0xff4d6d : color);
      highlightBox.visible = true;
    }
  }

  function act() {
    if (!active) return;
    updateHover();
    if (tool === 'place' && ghost.visible) {
      const es = effectiveSize();
      const p = addPart({
        shape,
        size: [es.x, es.y, es.z],
        pos: [ghost.position.x, ghost.position.y, ghost.position.z],
        color,
        rot,
        user: true,
      });
      undoStack.push({ action: 'add', part: p });
      saveUserParts(username);
      updateChallengeProgress(username, 'build', 1);
      onBlockChange?.('add', serializePart(p));
      sfx.place();
    } else if (tool === 'delete' && hoveredPart) {
      if (!hoveredPart.user) {
        onToast('You can only delete your own parts!');
        return;
      }
      const serialized = serializePart(hoveredPart);
      undoStack.push({
        action: 'del',
        oldPart: hoveredPart,
        data: serialized,
      });
      removePart(hoveredPart);
      saveUserParts(username);
      onBlockChange?.('del', serialized);
      sfx.del();
    } else if (tool === 'paint' && hoveredPart) {
      if (hoveredPart.locked) { onToast('Baseplate is locked'); return; }
      const oldColor = hoveredPart.color;
      setPartColor(hoveredPart, color);
      undoStack.push({ action: 'paint', part: hoveredPart, oldColor });
      saveUserParts(username);
      onBlockChange?.('paint', serializePart(hoveredPart));
      sfx.click();
    }
  }

  function replaceUndoPartRef(oldPart, newPart) {
    for (const entry of undoStack) {
      if (entry.part === oldPart) entry.part = newPart;
    }
  }

  function undo() {
    const item = undoStack.pop();
    if (!item) return;
    if (item.action === 'add') {
      const serialized = serializePart(item.part);
      removePart(item.part);
      onBlockChange?.('del', serialized);
    } else if (item.action === 'del') {
      const restored = addPart({ ...item.data, user: true });
      replaceUndoPartRef(item.oldPart, restored);
      onBlockChange?.('add', serializePart(restored));
    } else if (item.action === 'paint') {
      setPartColor(item.part, item.oldColor);
      onBlockChange?.('paint', serializePart(item.part));
    } else if (item.action === 'clear') {
      for (const entry of item.items) {
        const restored = addPart({ ...entry.data, user: true });
        replaceUndoPartRef(entry.oldPart, restored);
      }
      syncAll();
    }
    saveUserParts(username);
    sfx.click();
  }

  function clearAll() {
    const userParts = parts.filter(p => p.user);
    if (!userParts.length) return;
    undoStack.push({
      action: 'clear',
      items: userParts.map(p => ({ oldPart: p, data: serializePart(p) })),
    });
    userParts.forEach(removePart);
    saveUserParts(username);
    onBlockChange?.('clear_all', {});
    sfx.del();
    onToast('Cleared your placed parts');
  }

  function syncAll() {
    const userParts = parts.filter(p => p.user).map(serializePart);
    saveUserParts(username);
    onBlockChange?.('sync_all', { blocks: userParts });
    onToast(`☁️ Synced ${userParts.length} block${userParts.length === 1 ? '' : 's'} to Room & Cloud!`);
    sfx.click();
  }

  return {
    get active() { return active; },
    setActive(v) { active = v; if (!v) { ghost.visible = false; highlightBox.visible = false; } },
    setTool(t) { tool = t; },
    setShape(s) { shape = s; rebuildGhost(); },
    setColor(c) { color = c; ghostMat.color.set(c); },
    setSize(x, y, z) {
      size.set(Math.max(1, Math.min(40, x || 1)), Math.max(1, Math.min(40, y || 1)), Math.max(1, Math.min(40, z || 1)));
      rebuildGhost();
    },
    rotate() { rot = (rot + 1) % 4; rebuildGhost(); sfx.click(); },
    updateHover,
    act,
    undo,
    clearAll,
    syncAll,
  };
}
