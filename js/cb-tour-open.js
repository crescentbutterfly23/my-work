/* Things to click in the Workshop's 3D tour (Event design): drawers, doors and boxes open; lamps, screens and pages change; toys squash; the camera shoots.
   A piece of a venue model whose extras say `open: [x, y, z]` slides that far, in metres, when it's clicked or tapped, and back on
   the next one. `path: [x, y, z, x, y, z, ...]` takes it there by way of those stops instead, and a piece of it that says
   `swing: [x, y, z]` (radians) is its lid, which opens once it has arrived. `label` names it.
   A piece that says `tap` does something else. `hug:...` squashes it, `spin` rolls it `back`, turns
   its `turns` piece once round and rolls it in again, unless somebody from the Furnish panel is there, and `snap` shows what a camera at `eye`, looking at `at` (the room's
   own metres) with `fov` degrees sees. Any other word steps the whole `group` of that name on to its next look, of `n`: a piece with
   a `state` is there for that look only, and comes in the file at size 0. `light: [power, reach]` at `lightAt` shines while it is there.
   The Workshop's own program isn't touched: three.js announces each scene it makes to
   __THREE_DEVTOOLS__, and that is how this finds the room. It has to load before the Workshop does, so no `defer`. */
(() => {
  if (window.cbTourOpen) return;
  const scenes = new Set(), SLOP = 6, MS = 480, calm = matchMedia('(prefers-reduced-motion:reduce)');
  const hub = window.__THREE_DEVTOOLS__ || (window.__THREE_DEVTOOLS__ = new EventTarget());
  hub.addEventListener('observe', (e) => {
    const s = e.detail; if (!s || !s.isScene) return;
    const seen = { scene: new WeakRef(s), cam: null, gl: null }, was = s.onBeforeRender; scenes.add(seen);
    s.onBeforeRender = function (gl, sc, cam, target) { if (!target && !quiet) { seen.cam = cam; seen.gl = gl; try { folk(seen, s); } catch { /* the tour goes on without the switch */ } } return was.apply(this, arguments); };
  });

  const usable = (o) => (Array.isArray(o.userData.open) || typeof o.userData.tap === 'string') && !(o.scale && o.scale.x === 0);
  /* the room on this canvas, if it has anything that opens */
  function room(canvas) {
    for (const v of scenes) {
      const scene = v.scene.deref(); if (!scene) { scenes.delete(v); continue; }
      if (!v.gl || v.gl.domElement !== canvas || !v.cam || !v.cam.isPerspectiveCamera) continue;
      const parts = []; scene.traverseVisible((o) => { if (usable(o)) parts.push(o); });
      if (parts.length) return { scene, parts, cam: v.cam, gl: v.gl };
    }
    return null;
  }
  const owner = (o) => { while (o && !usable(o)) o = o.parent; return o; };
  const meshes = (root, out = []) => { root.traverseVisible((o) => { if (o.isMesh && !o.userData.far) out.push(o); }); return out; };

  /* what's under the pointer: the piece itself, unless something stands in front of it */
  function at(canvas, x, y) { // people are never in the way: measuring one takes a while, and you can still reach what's behind them
    const r = room(canvas); if (!r) return null;
    const b = canvas.getBoundingClientRect(), V = r.cam.position.constructor, origin = new V().setFromMatrixPosition(r.cam.matrixWorld);
    const direction = new V((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2, 0.5).unproject(r.cam).sub(origin).normalize();
    const ray = { ray: { origin, direction }, near: 0, far: Infinity, params: {} };
    const nearest = (list) => { const hits = []; for (const m of list) m.raycast(ray, hits); return hits.reduce((a, h) => (!a || h.distance < a.distance ? h : a), null); };
    const hit = nearest(r.parts.flatMap((p) => meshes(p))); if (!hit) return null;
    ray.far = hit.distance - 0.01; // only now look through the rest of the room, and only up to the piece
    const front = nearest(meshes(r.scene).filter((m) => !owner(m) && !m.isSkinnedMesh && ![].concat(m.material).some((k) => k.transparent))); // the tour's own floor marker is see-through
    return front ? null : { ...r, part: owner(hit.object) };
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

  /* the next look of a lamp, a screen or a book: the pieces of that look are there, the others are not */
  const looks = new WeakMap();
  function step(scene, part, canvas, gl, x, y) {
    const u = part.userData, name = u.group || u.tap, all = looks.get(scene) || looks.set(scene, {}).get(scene), now = all[name] = ((all[name] || 0) + 1) % (u.n || 2); let bulb = null;
    scene.traverse((o) => { if (o.isPointLight && !o.userData.ours) bulb = bulb || o; });
    const set = []; scene.traverse((o) => { if (o.userData.group === name && o.userData.state !== undefined) set.push(o); });
    for (const o of set) {
      const on = o.userData.state === now; o.scale.set(+on, +on, +on);
      if (on && o.userData.light && bulb && !o.userData.lit) { // a light of its own, made from one the Workshop already has
        const l = bulb.clone(), [power, reach] = o.userData.light; l.userData = { ours: true }; l.castShadow = false; l.intensity = power; l.distance = reach; l.visible = true; if (o.userData.lightColor) l.color.set(o.userData.lightColor);
        l.position.set(...(o.userData.lightAt || [0, 0, 0])); o.userData.lit = l; o.add(l);
      }
      if (o.userData.lit) o.userData.lit.visible = on;
      o.updateMatrixWorld(true);
    }
    wake(canvas, x, y); return now;
  }

  /* a squeeze: down, out at the sides, and it wobbles back */
  function hug(part, canvas, x, y) {
    const t0 = performance.now(), me = {}; runs.set(part, me); if (calm.matches) return;
    (function go() {
      if (runs.get(part) !== me) return;
      const t = Math.min(1, (performance.now() - t0) / 900), k = Math.sin(t * Math.PI * 5) * (1 - t) ** 2 * 0.26; part.scale.set(1 + k * 0.55, 1 - k, 1 + k * 0.55); part.updateMatrixWorld(true);
      wake(canvas, x, y); if (t < 1) requestAnimationFrame(go);
    })();
  }

  /* a switch for each character from the Furnish panel: there, or not. It's kept on this device; the file itself doesn't change */
  const KEEP = 'cb-tour-hidden', names = {}; let off = new Set(); try { off = new Set(JSON.parse(localStorage.getItem(KEEP)) || []); } catch { /* private window */ }
  const fileNow = () => (location.hash.match(/f_[a-z0-9]+/) || [])[0];
  function learn(file, id) { // the piece's own name, from the file
    const n = names[file] || (names[file] = { at: -1e9, of: {} }); if (n.of[id] || performance.now() - n.at < 3000) return n.of[id];
    n.at = performance.now(); fetch(`/workshop/api/files/${file}`).then((r) => r.json()).then((f) => { for (const i of f.event?.items || []) n.of[i.id] = String(i.name || 'Character').split(',')[0]; }).catch(() => {}); return null;
  }
  function folk(seen, scene) {
    for (const g of seen.hid || []) g.visible = false; // the Workshop may have drawn them again
    const now = performance.now(); if (now - (seen.looked || -1e9) < 700) return; seen.looked = now;
    const file = fileNow(), canvas = seen.gl.domElement, box = canvas.parentElement, who = new Map(); if (!file || !box) return;
    scene.traverse((o) => { if (!o.isSkinnedMesh || !o.userData.itemId) return; let g = o; while (g.parent && g.parent.userData.itemId === o.userData.itemId) g = g.parent; who.set(o.userData.itemId, g); });
    seen.hid = [...who].filter(([id]) => off.has(id)).map(([, g]) => g); for (const g of who.values()) g.visible = !seen.hid.includes(g);
    let bar = box.querySelector(':scope > .cb-folk'); if (!who.size) { bar?.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.className = 'cb-folk'; bar.innerHTML = '<style>.cb-folk{position:absolute;left:12px;bottom:78px;z-index:6;display:flex;gap:8px}.cb-folk button{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 14px;border:1.5px solid #1d1a22;border-radius:8px;background:#fffdf9;color:#1d1a22;font:600 14px/1 inherit;font-family:inherit;cursor:pointer}.cb-folk button:focus-visible{outline:3px solid #b5122f;outline-offset:2px}.cb-folk i{width:34px;height:20px;border-radius:10px;background:#77707a;position:relative}.cb-folk i::after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#fff}.cb-folk [aria-checked=true] i{background:#b5122f}.cb-folk [aria-checked=true] i::after{left:17px}@media (prefers-reduced-motion:no-preference){.cb-folk i::after{transition:left .15s}}</style>'; if (getComputedStyle(box).position === 'static') box.style.position = 'relative'; box.append(bar); }
    for (const b of bar.querySelectorAll('button')) if (!who.has(b.dataset.id)) b.remove();
    for (const id of who.keys()) {
      const name = learn(file, id); let b = [...bar.querySelectorAll('button')].find((q) => q.dataset.id === id); if (!name && !b) continue;
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.setAttribute('role', 'switch'); b.append(name, document.createElement('i')); bar.append(b);
        b.onclick = () => { off.has(id) ? off.delete(id) : off.add(id); try { localStorage.setItem(KEEP, JSON.stringify([...off])); } catch { /* private window */ } b.setAttribute('aria-checked', String(!off.has(id))); seen.looked = 0; seen.hid = []; if (seen.gl.shadowMap) seen.gl.shadowMap.needsUpdate = true; const r = canvas.getBoundingClientRect(); wake(canvas, r.left + r.width / 2, r.top + r.height / 2); };
      }
      b.setAttribute('aria-checked', String(!off.has(id)));
    }
  }

  /* somebody, or something, put in the room from the Furnish panel within reach of this spot */
  function taken(scene, part) {
    const e = part.matrixWorld.elements, room = part.parent; let yes = false;
    scene.traverseVisible((o) => {
      if (yes || !o.isMesh || (o.material.isMeshBasicMaterial && o.material.transparent)) return; let near = false;
      for (let p = o; p && p !== scene; p = p.parent) { if (p === room) return; const m = p.matrixWorld.elements; if (Math.hypot(m[12] - e[12], m[14] - e[14]) < 0.5) near = true; }
      yes = near;
    });
    return yes;
  }
  /* a chair: back from the desk, once round, and in again */
  function spin(scene, part, canvas, gl, x, y) {
    if (runs.get(part) || calm.matches || taken(scene, part)) return;
    const u = part.userData, home = part.position.clone(), out = home.clone(), b = u.back || [0, 0, 0], top = []; part.traverse((o) => { if (o.userData.turns) top.push([o, o.rotation.y]); }); out.x += b[0]; out.y += b[1]; out.z += b[2];
    const t0 = performance.now(), ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }; runs.set(part, {});
    (function go() {
      const t = Math.min(1, (performance.now() - t0) / 2200); part.position.lerpVectors(home, out, ease(t / 0.25) - ease((t - 0.75) / 0.25));
      for (const [o, r] of top) o.rotation.y = r + (t < 1 ? ease((t - 0.2) / 0.6) * Math.PI * 2 * o.userData.turns : 0);
      part.updateMatrixWorld(true); if (t === 1) { runs.delete(part); gl.shadowMap.needsUpdate = true; }
      wake(canvas, x, y); if (t < 1) requestAnimationFrame(go);
    })();
  }

  /* what the camera on its tripod sees, as a picture to keep */
  let quiet = false;
  function snap(r, part, canvas, x, y) {
    const u = part.userData, V = r.cam.position.constructor, here = (p) => new V(...p).applyMatrix4(part.parent.matrixWorld), cam = r.cam.clone(false), W = canvas.width, H = canvas.height, w = Math.min(W, H * 1.5), h = w / 1.5;
    cam.position.copy(here(u.eye)); cam.up.set(0, 1, 0); cam.lookAt(here(u.at)); cam.fov = Math.atan(Math.tan(u.fov * Math.PI / 360) * H / h) * 360 / Math.PI; cam.aspect = W / H; cam.zoom = 1; if (cam.clearViewOffset) cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const marks = []; r.scene.traverse((o) => { if (o.visible && o.isMesh && o.material.isMeshBasicMaterial && o.material.transparent) { o.visible = false; marks.push(o); } }); // the tour's ring and arrows aren't in the room
    const pic = document.createElement('canvas'); pic.width = Math.round(w); pic.height = Math.round(h);
    quiet = true; try { r.gl.render(r.scene, cam); pic.getContext('2d').drawImage(canvas, (W - w) / 2, (H - h) / 2, w, h, 0, 0, pic.width, pic.height); } finally { quiet = false; for (const o of marks) o.visible = true; }
    wake(canvas, x, y); show(pic.toDataURL('image/jpeg', 0.92), u.label || 'Camera');
  }
  function show(src, name) {
    document.getElementById('cb-snap')?.remove(); const was = document.activeElement, d = document.createElement('div'); d.id = 'cb-snap'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', `Photo from the ${name}`);
    d.innerHTML = `<style>#cb-snap{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(28,20,24,.62);padding:16px}#cb-snap figure{margin:0;background:#fffdf9;padding:14px 14px 12px;max-width:min(1100px,100%);box-shadow:0 18px 50px rgba(0,0,0,.35)}#cb-snap img{display:block;width:100%;max-height:calc(100vh - 130px);object-fit:contain}#cb-snap figcaption{display:flex;gap:10px;align-items:center;justify-content:flex-end;margin-top:12px}#cb-snap a,#cb-snap button{font:600 14px/1 inherit;font-family:inherit;min-height:44px;padding:0 18px;display:inline-flex;align-items:center;border:1.5px solid #b5122f;border-radius:6px;background:#fffdf9;color:#8f0e25;text-decoration:none;cursor:pointer}#cb-snap a{background:#b5122f;color:#fff}#cb-snap a:focus-visible,#cb-snap button:focus-visible{outline:3px solid #1d1a22;outline-offset:2px}#cb-snap i{position:absolute;inset:0;background:#fff;pointer-events:none;opacity:0}@media (prefers-reduced-motion:no-preference){#cb-snap i{animation:cbflash .45s ease-out}@keyframes cbflash{from{opacity:1}to{opacity:0}}}</style><figure><img alt=""><figcaption><a download="Studio photo.jpg">Save photo</a><button type="button">Close</button></figcaption></figure><i></i>`;
    d.querySelector('img').src = src; d.querySelector('img').alt = `What the ${name} sees`; d.querySelector('a').href = src; const close = () => { d.remove(); was?.focus?.(); };
    d.querySelector('button').onclick = close; d.onclick = (e) => { if (e.target === d) close(); };
    d.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Tab') { const f = [d.querySelector('a'), d.querySelector('button')]; e.preventDefault(); f[document.activeElement === f[0] ? 1 : 0].focus(); } };
    document.body.append(d); d.querySelector('button').focus();
  }
  function use(hit, canvas, x, y) {
    const t = hit.part.userData.tap; if (!t) toggle(hit.part, canvas, hit.gl, x, y); else if (t === 'snap') snap(hit, hit.part, canvas, x, y); else if (t.startsWith('hug')) hug(hit.part, canvas, x, y); else if (t === 'spin') spin(hit.scene, hit.part, canvas, hit.gl, x, y); else step(hit.scene, hit.part, canvas, hit.gl, x, y);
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
    use(hit, d.c, e.clientX, e.clientY);
  }, true);
  addEventListener('pointercancel', () => { down = null; }, true);

  /* a hand over the things that open */
  addEventListener('pointermove', (e) => {
    if (down && e.isTrusted && Math.hypot(e.clientX - down.x, e.clientY - down.y) > SLOP) down.moved = true;
    if (!e.isTrusted || e.buttons || e.pointerType === 'touch' || look) return;
    const c = e.target, x = e.clientX, y = e.clientY;
    look = setTimeout(() => {
      look = 0; const hit = isCanvas(c) && !down ? at(c, x, y) : null;
      if (hit) { lit = c; c.style.cursor = 'pointer'; const u = hit.part.userData; c.title = !u.label ? '' : u.tap ? `${u.label}: click to ${u.tap === 'snap' ? 'take its photo' : u.tap.startsWith('hug') ? 'squeeze' : u.tap === 'spin' ? 'spin' : 'change'}` : `${u.label}: click to ${u.isOpen ? 'close' : 'open'}`; }
      else if (lit) { if (lit.style.cursor === 'pointer') lit.style.cursor = 'grab'; lit.removeAttribute('title'); lit = null; }
    }, 60);
  }, true);

  window.cbTourOpen = { at, toggle, use };
})();
