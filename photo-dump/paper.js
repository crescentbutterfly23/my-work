/* Cut and torn paper, drawn in code so it takes any color. Used by the giveaway templates and the video template.
   Every sheet has two outlines: the white fiber edge, and the printed face a little inside it. The same seed always tears the same way. */
window.Paper = (() => {
  const P = 60; // room around a sheet for its shadow
  const rnd = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.ceil(w), height: Math.ceil(h) });
  const cache = new Map(), keepN = 60;
  const memo = (k, make) => { if (cache.has(k)) { const v = cache.get(k); cache.delete(k); cache.set(k, v); return v; } const v = make(); cache.set(k, v); if (cache.size > keepN) cache.delete(cache.keys().next().value); return v; };

  /* a torn line: slow drift, small bites, fine fuzz */
  function tear(len, amp, R) { const step = 7, n = Math.max(4, Math.round(len / step)), a = R() * 9, b = R() * 9, f = 1.5 + len / 420, out = []; let walk = 0; for (let i = 0; i <= n; i++) { const u = i / n; walk = walk * .82 + (R() - .5) * amp * .7; out.push([u * len, (Math.sin(u * f * 3.1 + a) * .45 + Math.sin(u * f * 8.3 + b) * .25) * amp + walk + (R() - .5) * amp * .22]); } return out; }
  function outline(w, h, seed, amp) { const R = rnd(seed), T = tear(w, amp, R), Ri = tear(h, amp, R), B = tear(w, amp, R), L = tear(h, amp, R), F = () => { let v = 4; return () => (v = Math.min(13, Math.max(2.5, v + (R() - .5) * 3.6))) * (amp / 12); }, out = [], inn = []; const f = F();
    T.forEach(([x, y]) => { out.push([x, y]); inn.push([Math.min(w - 5, Math.max(5, x)), y + f()]); }); Ri.forEach(([y, x]) => { out.push([w + x, y]); inn.push([w + x - f(), Math.min(h - 5, Math.max(5, y))]); });
    B.forEach(([x, y]) => { out.push([w - x, h + y]); inn.push([Math.min(w - 5, Math.max(5, w - x)), h + y - f() * 1.3]); }); L.forEach(([y, x]) => { out.push([x, h - y]); inn.push([x + f(), Math.min(h - 5, Math.max(5, h - y))]); }); return { out, inn }; }
  const shape = (w, h, seed, amp = 11) => memo(`o${w | 0},${h | 0},${seed},${amp}`, () => outline(w, h, seed, amp));
  const trace = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

  /* paper grain, as a repeating tile */
  const grain = () => memo("grain", () => { const c = canvas(300, 300), g = c.getContext("2d"), d = g.createImageData(300, 300), R = rnd(5); for (let i = 0; i < d.data.length; i += 4) { const v = R() > .5 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = R() * 17; } g.putImageData(d, 0, 0); g.lineCap = "round"; for (let i = 0; i < 46; i++) { const x = R() * 300, y = R() * 300, a = R() * 6.3, l = 5 + R() * 13; g.strokeStyle = R() > .5 ? "rgba(255,255,255,.11)" : "rgba(40,20,20,.06)"; g.lineWidth = .8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + 3, y + Math.sin(a) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } return c; });
  const rough = (g, x, y, w, h) => { g.fillStyle = g.createPattern(grain(), "repeat"); g.fillRect(x, y, w, h); };
  /* soft folds: a sheet that was in a drawer, not on a screen */
  const folds = (g, w, h, seed, q = 1) => { const R = rnd(seed + 77); for (let i = 0; i < 5; i++) { const a = R() * Math.PI, x = R() * w, y = R() * h, r = Math.max(w, h) * (.25 + R() * .3), dx = Math.cos(a) * r, dy = Math.sin(a) * r, s = g.createLinearGradient(x - dx, y - dy, x + dx, y + dy), k = (.035 + R() * .03) * q; s.addColorStop(0, "rgba(255,255,255,0)"); s.addColorStop(.49, `rgba(255,255,255,${k})`); s.addColorStop(.51, `rgba(30,8,12,${k})`); s.addColorStop(1, "rgba(30,8,12,0)"); g.fillStyle = s; g.fillRect(0, 0, w, h); } };

  /* the white edge and its shadow; with a color, the printed face too */
  const sheet = (w, h, seed, amp, color) => memo(`s${w | 0},${h | 0},${seed},${amp},${color}`, () => { const c = canvas(w + P * 2, h + P * 2), g = c.getContext("2d"), o = shape(w, h, seed, amp); g.translate(P, P); g.save(); g.shadowColor = "rgba(32,8,14,.34)"; g.shadowBlur = 26; g.shadowOffsetY = 11; g.fillStyle = "#fffaf5"; trace(g, o.out); g.fill(); g.restore();
    if (color) { g.save(); trace(g, o.inn); g.clip(); g.fillStyle = color; g.fillRect(-20, -20, w + 40, h + 40); folds(g, w, h, seed); rough(g, -20, -20, w + 40, h + 40); g.restore(); } return c; });
  const draw = (g, x, y, w, h, { seed = 1, amp = 11, color = null } = {}) => g.drawImage(sheet(w, h, seed, amp, color), x - P, y - P);
  /* clip to the printed face, so a photo can be painted in it */
  const face = (g, x, y, w, h, { seed = 1, amp = 11 } = {}) => { const o = shape(w, h, seed, amp).inn; g.beginPath(); o.forEach(([a, b], i) => (i ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b))); g.closePath(); g.clip(); };
  /* a strip of washi tape: short torn ends, see-through */
  const tape = (g, cx, cy, w, h, rot, color, seed = 3) => { const c = memo(`t${w},${h},${color},${seed}`, () => { const k = canvas(w + 20, h + 20), t = k.getContext("2d"), R = rnd(seed); t.translate(10, 10); t.beginPath(); t.moveTo(0, 0); t.lineTo(w, 0); for (let i = 0; i <= 8; i++) t.lineTo(w + (i % 2 ? 5 : -4) * R(), h * i / 8); t.lineTo(0, h); for (let i = 8; i >= 0; i--) t.lineTo((i % 2 ? -5 : 4) * R(), h * i / 8); t.closePath(); t.save(); t.shadowColor = "rgba(32,8,14,.2)"; t.shadowBlur = 7; t.shadowOffsetY = 3; t.fillStyle = color; t.fill(); t.restore(); t.clip(); t.fillStyle = "rgba(255,255,255,.2)"; t.fillRect(0, h * .12, w, h * .12); t.fillRect(0, h * .74, w, h * .07); rough(t, 0, 0, w, h); return k; });
    g.save(); g.globalAlpha *= .88; g.translate(cx, cy); g.rotate(rot * Math.PI / 180); g.drawImage(c, -w / 2 - 10, -h / 2 - 10); g.restore(); };
  /* a whole page of paper in one color */
  const page = (W, H, color) => memo(`p${W},${H},${color}`, () => { const c = canvas(W, H), g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, W, H); folds(g, W, H, 14, .45); rough(g, 0, 0, W, H); return c; });
  /* a torn edge that crosses the page, for one scene to be pulled over another */
  const edge = (W, seed) => memo(`e${W},${seed}`, () => { const R = rnd(seed), top = tear(W + 40, 26, R), f = tear(W + 40, 9, R); return top.map(([x, y], i) => [x - 20, y, y + 20 + Math.abs(f[i][1]) * 1.4]); });
  return { draw, face, tape, page, edge, shape, rnd };
})();
