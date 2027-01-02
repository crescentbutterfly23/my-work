/* Drawers, doors and lidded boxes that open in the Workshop's 3D tour (Event design).
   A piece of a venue model whose extras say `open: [x, y, z]` slides that far, in metres, when it's clicked or tapped, and back on
   the next one. `path: [x, y, z, x, y, z, ...]` takes it there by way of those stops instead, and a piece of it that says
   `swing: [x, y, z]` (radians) is its lid, which opens once it has arrived. `label` names it. The Workshop's own program isn't touched: three.js announces each scene it makes to
   __THREE_DEVTOOLS__, and that is how this finds the room. It has to load before the Workshop does, so no `defer`. */
(() => {
  if (window.cbTourOpen) return;
  const scenes = new Set(), SLOP = 6, MS = 480, calm = matchMedia('(prefers-reduced-motion:reduce)');
  const hub = window.__THREE_DEVTOOLS__ || (window.__THREE_DEVTOOLS__ = new EventTarget());
  hub.addEventListener('observe', (e) => {
    const s = e.detail; if (!s || !s.isScene) return;
    const seen = { scene: new WeakRef(s), cam: null, gl: null }, was = s.onBeforeRender; scenes.add(seen);
    s.onBeforeRender = function (gl, sc, cam, target) { if (!target) { seen.cam = cam; seen.gl = gl; } return was.apply(this, arguments); };
  });

  /* the room on this canvas, if it has anything that opens */
  function room(canvas) {
    for (const v of scenes) {
      const scene = v.scene.deref(); if (!scene) { scenes.delete(v); continue; }
      if (!v.gl || v.gl.domElement !== canvas || !v.cam || !v.cam.isPerspectiveCamera) continue;
      const parts = []; scene.traverseVisible((o) => { if (Array.isArray(o.userData.open)) parts.push(o); });
      if (parts.length) return { scene, parts, cam: v.cam, gl: v.gl };
    }
    return null;
  }
  const owner = (o) => { while (o && !Array.isArray(o.userData.open)) o = o.parent; return o; };
  const meshes = (root, out = []) => { root.traverseVisible((o) => { if (o.isMesh && !o.userData.far) out.push(o); }); return out; };

  /* what's under the pointer: the piece itself, unless something stands in front of it */
  function at(canvas, x, y) {
    const r = room(canvas); if (!r) return null;
    const b = canvas.getBoundingClientRect(), V = r.cam.position.constructor, origin = new V().setFromMatrixPosition(r.cam.matrixWorld);
    const direction = new V((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2, 0.5).unproject(r.cam).sub(origin).normalize();
    const ray = { ray: { origin, direction }, near: 0, far: Infinity, params: {} };
    const nearest = (list) => { const hits = []; for (const m of list) m.raycast(ray, hits); return hits.reduce((a, h) => (!a || h.distance < a.distance ? h : a), null); };
    const hit = nearest(r.parts.flatMap((p) => meshes(p))); if (!hit) return null;
    ray.far = hit.distance - 0.01; // only now look through the rest of the room, and only up to the piece
    const front = nearest(meshes(r.scene).filter((m) => !owner(m) && ![].concat(m.material).some((k) => k.transparent))); // the tour's own floor marker is see-through
    return front ? null : { part: owner(hit.object), gl: r.gl };
  }

  /* the Workshop draws only when something changes; the pointer moving is one of those times */
  const wake = (canvas, x, y) => canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse' }));
  const runs = new WeakMap();
  /* a box k of the way from put away (0) to open (1): each stop on its path takes an equal share, and the lid takes the last one */
  function pose(part, k) {
    const { home, path } = part.userData, legs = path.length / 3, s = k * (legs + 1), ease = (t) => t * t * (3 - 2 * t), i = Math.min(legs - 1, Math.floor(s));
    const stop = (n) => { const p = home.clone(); if (n) { p.x += path[n * 3 - 3]; p.y += path[n * 3 - 2]; p.z += path[n * 3 - 1]; } return p; };
    part.position.lerpVectors(stop(i), stop(i + 1), ease(Math.min(1, s - i))); const lid = ease(Math.max(0, s - legs));
    part.traverseVisible((o) => { const w = o.userData.swing; if (!w) return; const r = (o.userData.shut = o.userData.shut || [o.rotation.x, o.rotation.y, o.rotation.z]); o.rotation.x = r[0] + w[0] * lid; o.rotation.y = r[1] + w[1] * lid; o.rotation.z = r[2] + w[2] * lid; });
  }
  function toggle(part, canvas, gl, x, y) {
    const u = part.userData, home = (u.home = u.home || part.position.clone()), from = part.position.clone(), to = home.clone(); u.isOpen = !u.isOpen;
    if (u.isOpen) { to.x += u.open[0]; to.y += u.open[1]; to.z += u.open[2]; }
    const t0 = performance.now(), me = {}, k0 = u.k || 0, way = u.isOpen ? 1 : -1, all = u.path && (u.path.length / 3 + 1) * MS * 0.75; runs.set(part, me);
    (function step() {
      if (runs.get(part) !== me) return; // clicked again on the way
      let t = calm.matches ? 1 : Math.min(1, (performance.now() - t0) / MS);
      if (u.path) { u.k = calm.matches ? +u.isOpen : Math.max(0, Math.min(1, k0 + way * (performance.now() - t0) / all)); pose(part, u.k); t = u.k === +u.isOpen ? 1 : 0; } // turned back halfway, it retraces its steps
      else part.position.lerpVectors(from, to, 1 - (1 - t) ** 3);
      part.updateMatrixWorld(true);
      if (t === 1) gl.shadowMap.needsUpdate = true;
      wake(canvas, x, y); if (t < 1) requestAnimationFrame(step);
    })();
  }

  let down = null, mine = false, lit = null, look = 0;
  const isCanvas = (t) => t instanceof HTMLCanvasElement;
  addEventListener('pointerdown', (e) => { down = isCanvas(e.target) && e.button === 0 && e.isPrimary !== false ? { x: e.clientX, y: e.clientY, id: e.pointerId, c: e.target } : null; }, true);
  addEventListener('pointerup', (e) => {
    if (mine || !down || e.pointerId !== down.id) return;
    const d = down; down = null; if (e.target !== d.c || d.moved) return;
    const hit = at(d.c, e.clientX, e.clientY); if (!hit) return;
    e.stopImmediatePropagation(); // don't walk there as well
    mine = true; try { window.dispatchEvent(new PointerEvent('pointerup', { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, button: 0 })); } finally { mine = false; } // but do let go of the look-around
    const eat = (c) => { if (c.target === d.c) c.stopImmediatePropagation(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 60);
    toggle(hit.part, d.c, hit.gl, e.clientX, e.clientY);
  }, true);
  addEventListener('pointercancel', () => { down = null; }, true);

  /* a hand over the things that open */
  addEventListener('pointermove', (e) => {
    if (down && e.isTrusted && Math.hypot(e.clientX - down.x, e.clientY - down.y) > SLOP) down.moved = true;
    if (!e.isTrusted || e.buttons || e.pointerType === 'touch' || look) return;
    const c = e.target, x = e.clientX, y = e.clientY;
    look = setTimeout(() => {
      look = 0; const hit = isCanvas(c) && !down ? at(c, x, y) : null;
      if (hit) { lit = c; c.style.cursor = 'pointer'; c.title = hit.part.userData.label ? `${hit.part.userData.label}: click to ${hit.part.userData.isOpen ? 'close' : 'open'}` : ''; }
      else if (lit) { if (lit.style.cursor === 'pointer') lit.style.cursor = 'grab'; lit.removeAttribute('title'); lit = null; }
    }, 60);
  }, true);

  window.cbTourOpen = { at, toggle };
})();
