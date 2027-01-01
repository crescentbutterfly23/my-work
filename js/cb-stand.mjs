/* Brand stands: a desk stand for any brand, cut into one flat plate per color so it prints on any printer.

   How a stack works (everything here is built from stacks):
   - plate 0 is the dark backing. Each color above it is one more flat plate.
   - a color that shows through the plates above it is RAISED on its own plate and pokes up through matching holes,
     so small details (letters, dots) are never loose pieces and the plates line up by themselves.
   - the middles of letters (O, A, B…) would fall out of the plate around them. A thin bridge holds each one, low down,
     under the raised letter, where it can't be seen.
   Every plate is flat underneath and needs no supports.

   How it stands: a slot alone lets a tall panel lean about 3 degrees, so a triangle behind the back panel and each sign holds them
   straight. It stands in its own slot in the base and its front edge sits in a groove in the back of the backing. Seen from the front it's hidden.

   All sizes are millimeters. `M` is the manifold-3d module after setup(). Pure geometry: the page and the tests both use it. */

export const FIT = { snug: 0.1, normal: 0.15, loose: 0.22 }; // gap on each side between two pieces that fit together
const T = { back: 3.2, mid: 1.2, top: 2.4, slab: 8, sheet: 3, proud: 0.4, pocket: 0.8, bridge: 1, lift: 0.2, bar: 1.4, tab: 8.4, brace: 5, groove: 1 };

// ── shapes ──
export function textShape(M, font, str, cap) { // centered on x, sitting on y = 0
  const lines = String(str || '').split('\n').map((s) => s.trim()).filter(Boolean), CS = M.CrossSection; if (!font || !lines.length) return null;
  const H = font.getPath('H', 0, 0, 1000).getBoundingBox(), k = cap / Math.max(1, H.y2 - H.y1), out = [];
  lines.forEach((ln, i) => {
    const polys = flatten(font.getPath(ln, 0, 0, 1000).commands); if (!polys.length) return;
    const c = CS.nonZero(polys).scale([k, -k]), b = c.bounds(); // fonts draw downwards
    out.push(c.translate([-(b.min[0] + b.max[0]) / 2, (lines.length - 1 - i) * cap * 1.34]));
  });
  return out.length ? CS.union(out) : null;
}
export function flatten(cmds, n = 10) { // path commands (M L Q C Z) to closed outlines
  const out = []; let cur = [], x = 0, y = 0;
  const end = () => { if (cur.length > 2) out.push(cur); cur = []; };
  for (const c of cmds) {
    if (c.type === 'M') { end(); cur = [[c.x, c.y]]; }
    else if (c.type === 'L') cur.push([c.x, c.y]);
    else if (c.type === 'Q') for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; cur.push([u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y]); }
    else if (c.type === 'C') for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; cur.push([u ** 3 * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y]); }
    else if (c.type === 'Z') { end(); continue; }
    x = c.x; y = c.y;
  }
  end(); return out;
}
const size = (c) => { const b = c.bounds(); return [b.max[0] - b.min[0], b.max[1] - b.min[1]]; };
const fitIn = (c, w, h) => { const [a, b] = size(c), k = Math.min(w / a, h / b); return c.scale([k, k]); };
const centerAt = (c, x, y) => { const b = c.bounds(); return c.translate([x - (b.min[0] + b.max[0]) / 2, y - (b.min[1] + b.max[1]) / 2]); };

// ── which color is which ──
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const light = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const colorGap = (a, b) => { const A = rgb(a), B = rgb(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

// ── one build ──
export function buildStand(M, spec, opt = {}) {
  const CS = M.CrossSection, multi = !!opt.multi, clr = multi ? 0 : FIT[spec.fit] ?? FIT.normal, warn = new Set(), groups = [];
  const k = spec.width / 200, C = spec.colors, sharp = spec.corners !== 'round', sh = spec.shadow ? 3.2 : 0;
  const join = sharp ? 'Miter' : 'Round', grow = (c, d, j = join) => (d ? c.offset(d, j, 2, 48) : c);
  const box = (w, h, r = sharp ? 0 : 4) => { const c = CS.square([w - 2 * r, h - 2 * r], true); return r ? c.offset(r, 'Round', 2, 48) : c; };
  const shade = (c) => (sh ? CS.union([c, ...[0.25, 0.5, 0.75, 1].map((t) => c.translate([sh * t, -sh * t]))]) : c); // the hard cut-paper shadow
  const real = (c, d = 0.2) => { // without the specks a 0.4 mm nozzle can't draw
    const keep = c.decompose().filter((p) => !p.offset(-d, 'Round').isEmpty()); return keep.length ? CS.union(keep) : null; };

  // the logo, in millimeters, y up, one shape per color: biggest color first
  const logoAt = (w, h, speck) => {
    const L = spec.logo; if (!L || !L.regions.length) return null;
    let rs = L.regions.map((r) => ({ hex: r.hex, cs: CS.evenOdd(r.polys) })).filter((r) => !r.cs.isEmpty());
    const all = CS.union(rs.map((r) => r.cs)), b = all.bounds(), s = Math.min(w / (b.max[0] - b.min[0]), h / (b.max[1] - b.min[1]));
    const put = (c) => c.translate([-(b.min[0] + b.max[0]) / 2, -b.max[1]]).scale([s, -s]).simplify(0.02);
    // a word is kept or dropped as a whole: letters beside one that's too thin go with it
    const bits = rs.flatMap((r) => put(r.cs).decompose().map((cs) => { const b2 = cs.bounds(); return { hex: r.hex, cs, x0: b2.min[0], x1: b2.max[0], y0: b2.min[1], y1: b2.max[1], out: cs.offset(-speck, 'Round').isEmpty() }; }));
    const todo = bits.filter((q) => q.out && q.y1 - q.y0 > 0.8); while (todo.length) { const q = todo.pop(), h2 = q.y1 - q.y0;
      for (const o of bits) { const ho = o.y1 - o.y0; if (o.out || o.hex !== q.hex || ho > h2 * 1.7 || ho < h2 * 0.5 || Math.abs(o.y0 + o.y1 - q.y0 - q.y1) > h2 || Math.max(o.x0 - q.x1, q.x0 - o.x1) > h2 * 1.6) continue; o.out = true; todo.push(o); } }
    if (bits.some((q) => q.out)) for (const q of bits) if (q.y1 - q.y0 < 2) q.out = true; // and so do the accents and dashes around it
    rs = rs.map((r) => { const c = bits.filter((q) => q.hex === r.hex && !q.out).map((q) => q.cs); return { hex: r.hex, cs: c.length ? CS.union(c) : null }; }).filter((r) => r.cs);
    if (!rs.length) { warn.add('The logo is too fine to print at this size. Make the stand wider, or use a simpler logo.'); return null; }
    const lost = 1 - rs.reduce((a, r) => a + r.cs.area(), 0) / (all.area() * s * s); if (speck <= 0.25 && lost > 0.04) warn.add('Some logo details are too thin to print at this size. Make the stand wider, or use a simpler logo.');
    const n = CS.union(rs.map((r) => r.cs)).bounds(), seat = (c) => c.translate([-(n.min[0] + n.max[0]) / 2, -n.min[1]]); rs = rs.map((r) => ({ hex: r.hex, cs: seat(r.cs) })); // centered again, without what was dropped
    return { regions: rs.sort((a, b2) => b2.cs.area() - a.cs.area()), all: CS.union(rs.map((r) => r.cs)) };
  };

  /* One stack group. back: { shape, t, cuts: [{ shape, depth }] }, stacks: [{ raised, plates: [{ color, shape, raised, t, cuts }] }]
     (plates from the bottom up). Gives the pieces: a color, and slices [{ cs, z0, z1 }]. */
  const assemble = (id, name, back, stacks, place, extra = []) => {
    const cuts = [...(back.cuts || [])], backSlices = [], pieces = [];
    stacks.forEach((s, si) => {
      const over = stacks.slice(si + 1).map((o) => o.plates[0].shape); // a later stack lies on top: this one is cut back, leaving a dark line between them
      if (over.length) { const o = grow(CS.union(over), 1.3); s.plates.forEach((p) => { p.shape = p.shape.subtract(o); if (p.raised) p.raised = p.raised.subtract(o); }); }
      const foot = CS.union(s.plates.map((p) => p.shape)), z0 = back.t - T.pocket; cuts.push({ shape: grow(foot, clr), depth: T.pocket });
      let z = z0; const lv = s.plates.map((p) => { const o = { ...p, z0: z, z1: z + p.t }; z += p.t; return o; }), top = z + T.proud;
      const raised = [{ cs: s.raised, color: back.color, from: z0, i: -1, slices: backSlices }];
      lv.forEach((p, i) => {
        const below = raised.map((r) => r.cs).filter(Boolean); let solid = p.shape;
        if (below.length) solid = solid.subtract(grow(CS.union(below), clr, 'Round'));
        solid = real(solid) || solid;
        p.bars = multi || !below.length ? null : bridges(M, solid);
        const bh = Math.min(T.bridge, p.t / 2), slices = [];
        const levels = [...new Set([p.z0, p.z1, ...(p.bars ? [p.z0 + bh] : []), ...(p.cuts || []).map((c) => p.z1 - c.depth)])].sort((a, b) => a - b);
        for (let j = 0; j + 1 < levels.length; j++) { let c = p.bars && levels[j + 1] <= p.z0 + bh + 1e-6 ? solid.add(p.bars) : solid;
          for (const x of p.cuts || []) if (levels[j] >= p.z1 - x.depth - 1e-6) c = c.subtract(x.shape);
          slices.push({ cs: c, z0: levels[j], z1: levels[j + 1] }); }
        pieces.push({ color: p.color, name: p.name, slices });
        raised.push({ cs: p.raised ? p.raised.intersect(p.shape) : null, color: p.color, from: p.z1, i, slices });
      });
      for (const r of raised) { if (!r.cs || r.cs.isEmpty()) continue;
        let from = r.from; for (const p of lv.slice(r.i + 1)) if (p.bars) { const up = p.z0 + Math.min(T.bridge, p.t / 2) + T.lift, notch = r.cs.subtract(grow(p.bars, clr, 'Miter'));
          if (p.z0 > from) r.slices.push({ cs: r.cs, z0: from, z1: p.z0 }); r.slices.push({ cs: notch, z0: p.z0, z1: up }); from = up; }
        r.slices.push({ cs: r.cs, z0: from, z1: top }); }
    });
    const under = back.under || [], zs = [...new Set([0, back.t, ...under.map((c) => c.depth), ...cuts.map((c) => +(back.t - c.depth).toFixed(4))])].sort((a, b) => a - b);
    for (let j = 0; j + 1 < zs.length; j++) { const gone = [...cuts.filter((c) => back.t - c.depth <= zs[j] + 1e-6), ...under.filter((c) => c.depth >= zs[j + 1] - 1e-6)].map((c) => c.shape);
      backSlices.push({ cs: gone.length ? back.shape.subtract(CS.union(gone)) : back.shape, z0: zs[j], z1: zs[j + 1] }); }
    groups.push({ id, name, place, pieces: [{ color: back.color, name: back.name || 'Back', slices: backSlices }, ...pieces, ...extra] });
  };

  // the logo's own colors as plates on a card (everything shows through the card), or cut to shape
  const toBrand = (hex) => { let best = null; for (const c of Object.values(C)) { const d = colorGap(hex, c.hex); if (!best || d < best.d) best = { d, c }; } return best && best.d < 45 ? best.c : { hex, name: 'Logo ' + hex }; };
  const merge = (rs) => { const by = new Map(); for (const r of rs) { const c = toBrand(r.hex); by.set(c.hex, by.has(c.hex) ? { c, cs: by.get(c.hex).cs.add(r.cs) } : { c, cs: r.cs }); } return [...by.values()].sort((a, b) => b.cs.area() - a.cs.area()); };
  // parts of a logo made for dark backgrounds (white words) turn dark on a light card; white inside another color stays as it is
  const readable = (rs, cardColor) => rs.flatMap((r) => {
    if (toBrand(r.hex).hex !== cardColor.hex && contrast(r.hex, cardColor.hex) > 1.25) return [r]; const others = rs.filter((o) => o !== r && toBrand(o.hex).hex !== cardColor.hex).map((o) => o.cs), near = others.length ? CS.union(others).offset(0.3, 'Round') : null;
    return r.cs.decompose().map((cs) => ({ hex: near && !cs.intersect(near).isEmpty() ? cardColor.hex : C.dark.hex, cs })); });
  const onCard = (card, cardColor, rs, name) => {
    const plates = [], m0 = merge(readable(rs, cardColor)), m = m0.filter((r) => r.c.hex !== cardColor.hex); let raised = null;
    for (const r of m) { if (r.c.hex === C.dark.hex) raised = r.cs; else plates.push({ color: r.c, name: name + ' lower layer', shape: grow(card, -1), raised: r.cs, t: T.mid }); }
    plates.push({ color: cardColor, name, shape: card, t: T.top }); return { raised, plates };
  };
  const cutOut = (lg, name) => {
    const m = merge(lg.regions).reverse(), plates = m.map((r, i) => ({ color: r.c, name: name + (i < m.length - 1 ? ' lower layer' : ''), shape: i ? CS.union(m.slice(i).map((x) => x.cs)) : lg.all, raised: i < m.length - 1 ? r.cs : null, t: i < m.length - 1 ? T.mid : T.top }));
    return { raised: null, plates };
  };

  // ── the back panel: the logo, and the name under it ──
  const W = spec.width, D = spec.depth, slots = [], top = T.slab - T.pocket + T.sheet, slotFit = multi ? 0.2 : clr + 0.05;
  const slot = (x, y, w, d = T.back) => slots.push(box(w + 2 * slotFit, d + 2 * slotFit, 0).translate([x, y]));
  // a brace behind a standing part: x across, `face` the line of its back on the base, h tall, deep front to back. Gives the groove it sits in.
  const braces = [], reach = Math.max(24, 32 * k), panelY = D / 2 - 4 - reach - T.back / 2, signY = panelY - 14;
  const brace = (behind, x, face, h, deep, x0 = 0) => {
    const t = T.brace, gap = multi ? FIT.normal : clr, g = T.groove - 0.15, a = 3.6, b = deep - 2, side = CS.nonZero([[[-g, 0], [deep, 0], [deep, 4], [7, h], [-g, h]]]).add(CS.square([b - a, T.tab]).translate([a, -T.tab + 0.4]));
    slot(x, face + (a + b) / 2, t, b - a); braces.push({ id: 'brace' + (braces.length + 1), name: 'Brace ' + (braces.length + 1), place: { pos: [x - t / 2, top, -face], flat: false, side: true }, pieces: [{ color: C.dark, name: behind, slices: [{ cs: side, z0: 0, z1: t }] }] });
    return { shape: CS.square([t + 2 * gap, h + gap + T.tab + 1]).translate([x - x0 - t / 2 - gap, -T.tab - 1]), depth: T.groove }; };
  // how high a brace can go at x and stay out of sight; short gaps in the backing (between a name strip and a wing, say) get filled in, which also makes that joint stronger
  const tallAt = (shape, x, most) => { const w = T.brace + 4, gaps = CS.square([w, most]).translate([x - w / 2, 0]).subtract(shape).decompose().map((c) => c.bounds()).map((b) => [b.min[1], b.max[1]]).sort((a, b) => a[0] - b[0]); let fill = 0;
    for (const [a, b] of gaps) { if (b - a > 16 * k || b >= most - 0.01) return { h: a, fill }; fill += b - a; } return { h: most, fill }; };
  const tilt = spec.tilt ? 1.6 : 0, stripW = 88 * k, cap = Math.max(7, 11.6 * k);
  let y = 3, strip = null, label = null, name = textShape(M, spec.fonts.head, spec.name, cap);
  const sub = textShape(M, spec.fonts.label, spec.sub, Math.max(4.6, 5.2 * k));
  if (sub) { const s = size(sub)[0] > stripW - 8 ? fitIn(sub, stripW - 8, 99) : sub, [w, h] = size(s); label = { w: w + 7, h: h + 6, t: centerAt(s, 0, y + (h + 6) / 2) }; label.box = box(label.w, label.h, sharp ? 0 : 2.5).translate([0, y + label.h / 2]); y += label.h - 1.5; }
  if (name) { const s = fitIn(name, stripW - 9, size(name)[1]), [, h] = size(s), H = h + 10; strip = { box: box(stripW, H).translate([0, y + H / 2]).rotate(tilt), t: centerAt(s, 0, y + H / 2 + 0.8).rotate(tilt) }; y += H + 2.5; }
  const lg = logoAt(W * 0.76, (spec.logoMode === 'card' ? 62 : 120) * k, 0.25), stacks = []; let back = null;
  if (lg) {
    const up = (c) => c.translate([0, y + (spec.logoMode === 'card' ? 8 : 4)]), rs = lg.regions.map((r) => ({ hex: r.hex, cs: up(r.cs) })), all = up(lg.all);
    if (spec.logoMode === 'card') { const [w, h] = size(all), card = centerAt(box(w + 16, h + 14), 0, y + 1 + (h + 14) / 2); stacks.push(onCard(card, C.card, rs, 'Logo card')); back = shade(grow(card, 2.2)); }
    else { stacks.push(cutOut({ regions: rs, all }, 'Logo')); for (let m = 4; m <= 14; m += 2) { back = grow(all, m, 'Round'); if (back.decompose().length === 1) break; } back = shade(back); }
  }
  const bits = [back];
  if (strip) { stacks.push(onCard(strip.box, C.card, [{ hex: C.dark.hex, cs: strip.t }], 'Name')); bits.push(shade(grow(strip.box, 2.2))); }
  if (label) { stacks.push(onCard(label.box, C.accent, [{ hex: C.dark.hex, cs: label.t }], 'Small label')); bits.push(shade(grow(label.box, 1.6))); }
  const tabW = Math.min(stripW * 0.8, 90);
  if (stacks.length) {
    const legTop = strip || label ? 6 : y + 20; bits.push(CS.square([tabW, legTop + T.tab - 0.4]).translate([-tabW / 2, -T.tab + 0.4]));
    let shape = CS.union(bits.filter(Boolean)); const under = CS.square([W * 2, 60]).translate([-W, -60]), tab = CS.square([tabW, T.tab]).translate([-tabW / 2, -T.tab + 0.4]);
    shape = shape.subtract(under).add(tab); // nothing but the tab goes below the base's surface
    if (shape.decompose().length > 1) { const b = shape.bounds(); shape = shape.add(CS.square([14, b.max[1] - 8]).translate([-7, 0])); } // a spine, when the logo is in far-apart parts
    const py = panelY, tall = shape.bounds().max[1], most = tall * 0.6; let spot = null; slot(0, py, tabW);
    for (let x = Math.floor(tabW / 2 - 4); x >= 9; x--) { const a = tallAt(shape, x, most), b = tallAt(shape, -x, most), h = Math.min(a.h, b.h) - 2, score = h - 0.6 * (a.fill + b.fill) + x * 0.15; if (!spot || score > spot.score) spot = { x, h, score }; }
    shape = shape.add(CS.union([-spot.x, spot.x].map((x) => CS.square([T.brace + 4, spot.h]).translate([x - T.brace / 2 - 2, 0]))));
    const under2 = [-spot.x, spot.x].map((x) => brace('Back panel', x, py + T.back / 2, spot.h, reach));
    assemble('panel', 'Back panel', { color: C.dark, shape, t: T.back, under: under2, name: 'Backing' }, stacks, { pos: [0, top, -py - T.back / 2], flat: false });
  }

  // ── the little signs ──
  const tiles = (spec.tiles || []).filter((t) => t && (t.title || t.qr)), tw = 42 * k, th = 57 * k;
  tiles.slice(0, 2).forEach((t, i) => {
    const x = tiles.length === 1 ? 75 * k : (i ? 1 : -1) * 75 * k, py = signY, card = box(tw, th).translate([0, 4 + th / 2]), extra = [], cuts = []; let ink = [];
    const ttl = textShape(M, spec.fonts.head, t.title, 5.4 * k), tl = ttl && fitIn(ttl, tw - 6, Math.min(size(ttl)[1], 15 * k)), hT = tl ? size(tl)[1] : 0, room = Math.min(tw - 7, th - hT - (tl ? 12 : 8));
    if (tl) ink.push(centerAt(tl, 0, 4 + th - 5 - hT / 2));
    const cy = 4 + 4 + room / 2;
    if (t.qr) {
      const n = t.qr.length, m = (room - 1) / n, rows = [];
      t.qr.forEach((r, j) => { for (let a = 0; a < n;) { if (!r[a]) { a++; continue; } let b = a; while (b < n && r[b]) b++; rows.push(CS.square([(b - a) * m, m]).translate([(a - n / 2) * m, (n / 2 - j - 1) * m])); a = b; } });
      const q = CS.union(rows).offset(-0.03, 'Miter').translate([0, cy]), pl = box(room, room, 0).translate([0, cy]); cuts.push({ shape: grow(pl, clr), depth: 1.2 });
      if (m < 0.85) warn.add('The QR code is very fine at this size. Use a shorter link or a wider stand.');
      if (light(C.dark.hex) > light(C.card.hex) || contrast(C.dark.hex, C.card.hex) < 4) warn.add('The QR code needs a dark backing color on a light card color to scan.');
      const z = T.back - T.pocket + T.top - 1.2; extra.push({ color: C.card, name: 'QR code', slices: [{ cs: pl, z0: z, z1: z + 1.2 }], swap: { color: C.dark, at: 1.2, slices: [{ cs: q, z0: z + 1.2, z1: z + 1.8 }] } });
    }
    const ic = !t.qr && room > 14 ? logoAt(room, room, 0.35) : null, rs = ic ? ic.regions.map((r) => ({ hex: r.hex, cs: centerAt2(r.cs, ic.all, 0, cy) })) : [];
    if (ink.length) rs.push({ hex: C.dark.hex, cs: CS.union(ink) });
    const st = onCard(card, C.card, rs, 'Front'); st.plates.at(-1).cuts = cuts;
    const tab = CS.square([tw * 0.66, T.tab]).translate([-tw * 0.33, -T.tab + 0.4]), shape = shade(grow(card, 1.8)).subtract(CS.square([W, 40]).translate([-W / 2, -40])).add(CS.square([tw * 0.66, 6]).translate([-tw * 0.33, 0])).add(tab);
    slot(x, py, tw * 0.66); const held = brace('Sign ' + (i + 1), x, py + T.back / 2, th * 0.62, Math.max(16, 20 * k), x);
    assemble('sign' + (i + 1), 'Sign ' + (i + 1), { color: C.dark, shape, t: T.back, under: [held], name: 'Backing' }, [st], { pos: [x, top, -py - T.back / 2], flat: false }, extra);
  });

  // ── the coins ──
  const nC = Math.max(0, Math.min(3, spec.coins ?? 3)), R = 18.5 * Math.min(1, k * 1.02), cyc = -D / 2 + R + 9, holes = [];
  for (let i = 0; i < nC; i++) {
    const x = (i - (nC - 1) / 2) * 50 * k, disc = CS.circle(R, 96), face = CS.circle(R - 2.2, 96); holes.push(CS.circle(R + 0.5, 96).translate([x, cyc]));
    let art = null; const lg2 = spec.coinArt === 'logo' ? logoAt(R * 1.38, R * 1.2, 0.35) : null;
    if (lg2) { const m = merge(readable(lg2.regions, C.card)).filter((r) => r.c.hex !== C.card.hex); art = m.length ? [{ hex: m[0].c.hex, cs: centerAt2(m[0].cs.offset(0.55, 'Round', 2, 32).offset(-0.55, 'Round', 2, 32), lg2.all, 0, 0) }] : null; } // specks and hairlines filled in: a coin is too small for them
    if (!art) { const t = textShape(M, spec.fonts.head, spec.initials, 12); if (t) art = [{ hex: C.accent.hex, cs: centerAt(fitIn(t, R * 1.3, R), 0, 0) }]; }
    const cuts = spec.nfc ? [{ shape: CS.circle(13, 64), depth: T.pocket + 0.6 }] : [];
    assemble('coin' + (i + 1), 'Coin ' + (i + 1), { color: C.dark, shape: disc, t: spec.nfc ? T.back : 2.6, cuts, name: 'Backing' }, [onCard(face, C.card, art || [], 'Front')], { pos: [x, T.slab, -cyc], flat: true });
  }

  // ── the base: a dark slab with one sheet of paper on it ──
  const edge = sh ? 2 : 0, slab = box(W, D, sharp ? 0 : 8); let sheet = box(W - 4 - 2 * edge, D - 4 - 2 * edge, sharp ? 0 : 6).translate([-edge, edge]), dots = null;
  if (spec.dots) { // halftone: dots that shrink towards the middle, on the two front corners
    const ds = []; for (let a = 0; a < 7; a++) for (let b = 0; b < 9; b++) { const r = 2.1 * k * (1 - (a + b) / 11); if (r < 0.75) continue; for (const s of [-1, 1]) ds.push(CS.circle(r, 24).translate([s * (W / 2 - 9 - a * 5.4 * k) - edge, -D / 2 + 7 + b * 5.4 * k + edge])); }
    const keep = CS.union([...slots, ...holes]); dots = CS.union(ds.filter((d) => grow(d, 1.6, 'Round').intersect(keep).isEmpty()));
  }
  sheet = sheet.subtract(CS.union([...slots.map((s) => s), ...holes, CS.square(0.001).translate([W, D])]));
  if (slots.length || holes.length || dots) assemble('base', 'Base', { color: C.dark, shape: slab, t: T.slab, cuts: slots.map((s) => ({ shape: s, depth: T.slab - 1.8 })), name: 'Slab' }, [{ raised: dots, plates: [{ color: C.sheet, name: 'Top sheet', shape: sheet, t: T.sheet }] }], { pos: [0, 0, 0], flat: true });
  groups.unshift(groups.pop()); groups.push(...braces);

  // ── solids ──
  const solid = (slices) => M.Manifold.union(slices.filter((s) => s.z1 - s.z0 > 1e-4 && !s.cs.isEmpty()).map((s) => s.cs.extrude(s.z1 - s.z0).translate([0, 0, s.z0])));
  const plain = (slices) => slices.filter((s) => s.z1 - s.z0 > 1e-4).map((s) => ({ z0: s.z0, z1: s.z1, shapes: s.cs.simplify(0.01).decompose().map((c) => c.toPolygons().map((p) => p.map((q) => [q[0], q[1]]))) }));
  const mesh = (m) => { const g = m.getMesh(), n = g.numProp, v = new Float32Array(g.vertProperties.length / n * 3); for (let i = 0, j = 0; i < g.vertProperties.length; i += n) { v[j++] = g.vertProperties[i]; v[j++] = g.vertProperties[i + 1]; v[j++] = g.vertProperties[i + 2]; } return { v, f: new Uint32Array(g.triVerts) }; };
  for (const g of groups) g.pieces = g.pieces.map((p) => {
    const s = solid(p.slices), o = { color: p.color, name: p.name, slices: plain(p.slices), mesh: mesh(s), volume: s.volume(), count: s.decompose().length };
    if (p.swap) { const w = solid(p.swap.slices); o.swap = { color: p.swap.color, at: p.swap.at, slices: plain(p.swap.slices), mesh: mesh(w), volume: w.volume() }; o.whole = mesh(M.Manifold.union([s, w])); }
    const b = s.boundingBox(); o.size = [0, 1, 2].map((i) => b.max[i] - b.min[i]); if (!p.swap && o.size[0] > spec.bed && o.size[1] > spec.bed || Math.max(o.size[0], o.size[1]) > spec.bed) warn.add(`The ${g.name.toLowerCase()} is bigger than a ${spec.bed} mm print bed. Make the stand narrower.`);
    return o; });
  const balance = weigh(groups, W, D); if (balance.tips < 25) warn.add('This one could tip over easily. Make the stand wider, or the logo smaller.');
  return { groups, warnings: [...warn], top, balance };

  function centerAt2(c, all, x, y2) { const b = all.bounds(); return c.translate([x - (b.min[0] + b.max[0]) / 2, y2 - (b.min[1] + b.max[1]) / 2]); }
}

/* Does it stay up? Weight in PLA (a plate prints nearly solid, the slab at 40% infill about half), where it balances, how far it can be
   tipped before it falls (degrees, the worst side), and the push at the very top, in grams, that would start to tip it. */
export function weigh(groups, W, D) {
  let m = 0, x = 0, y = 0, z = 0, high = 0;
  for (const g of groups) for (const p of g.pieces) { const { v, f } = p.mesh, [px, py, pz] = g.place.pos; let V = 0, c = [0, 0, 0];
    for (let i = 0; i < f.length; i += 3) { const [a, b, d] = [0, 1, 2].map((j) => [v[f[i + j] * 3], v[f[i + j] * 3 + 1], v[f[i + j] * 3 + 2]]), t = (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6; V += t; for (let j = 0; j < 3; j++) c[j] += t * (a[j] + b[j] + d[j]) / 4; }
    c = c.map((q) => q / V); const at = g.place.flat ? [c[0], c[2], -c[1]] : g.place.side ? [c[2], c[1], -c[0]] : c, w = V * 0.00124 * (g.id === 'base' && p.name === 'Slab' ? 0.55 : 0.85);
    m += w; x += w * (at[0] + px); y += w * (at[1] + py); z += w * (at[2] + pz); if (!g.place.flat) for (let i = 1; i < v.length; i += 3) high = Math.max(high, v[i] + py); }
  x /= m; y /= m; z /= m; const front = D / 2 - z, back = D / 2 + z, side = W / 2 - Math.abs(x), deg = (q) => Math.atan2(q, y) * 180 / Math.PI;
  return { grams: Math.round(m), tips: Math.round(deg(Math.min(front, back, side))), back: Math.round(deg(back)), front: Math.round(deg(front)), push: high ? Math.round(m * Math.min(front, back) / high) : 0, high: Math.round(high) };
}

/* The hidden bridges: each part of a plate that sits inside a hole of another part gets one short bar to its nearest neighbor. */
export function bridges(M, cs) {
  const parts = cs.decompose().map((c) => c.toPolygons()); if (parts.length < 2) return null;
  const area = (p) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
  const outer = parts.map((ps) => ps.reduce((a, p) => (Math.abs(area(p)) > Math.abs(area(a)) ? p : a)));
  const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const loose = [], held = []; parts.forEach((p, i) => { (outer.some((o, j) => j !== i && inside(outer[i][0], o)) ? loose : held).push(i); });
  const bars = [];
  while (loose.length) {
    let best = null;
    for (const i of loose) for (const pt of outer[i]) for (const h of held) for (const poly of parts[h]) for (let a = 0; a < poly.length; a++) {
      const p = poly[a], q = poly[(a + 1) % poly.length], dx = q[0] - p[0], dy = q[1] - p[1], L = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((pt[0] - p[0]) * dx + (pt[1] - p[1]) * dy) / L));
      const x = p[0] + t * dx, y = p[1] + t * dy, d = Math.hypot(x - pt[0], y - pt[1]); if (!best || d < best.d) best = { d, i, a: pt, b: [x, y] };
    }
    if (!best) break; const { a, b, d } = best, ux = (b[0] - a[0]) / (d || 1), uy = (b[1] - a[1]) / (d || 1), e = 0.9;
    bars.push(M.CrossSection.square([d + 2 * e, T.bar], true).rotate(Math.atan2(uy, ux) * 180 / Math.PI).translate([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]));
    loose.splice(loose.indexOf(best.i), 1); held.push(best.i);
  }
  return bars.length ? M.CrossSection.union(bars) : null;
}

// ── files ──
export function stl({ v, f }, name = '') { // flat on the bed: lowest point at 0
  let z = Infinity; for (let i = 2; i < v.length; i += 3) z = Math.min(z, v[i]);
  const b = new ArrayBuffer(84 + 50 * (f.length / 3)), d = new DataView(b); new Uint8Array(b).set(new TextEncoder().encode(name.slice(0, 79)).slice(0, 79)); d.setUint32(80, f.length / 3, true);
  for (let t = 0, o = 84; t < f.length; t += 3) {
    const P = [0, 1, 2].map((i) => [v[f[t + i] * 3], v[f[t + i] * 3 + 1], v[f[t + i] * 3 + 2] - z]), a = P[1].map((x, i) => x - P[0][i]), c = P[2].map((x, i) => x - P[0][i]);
    const n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], l = Math.hypot(...n) || 1;
    for (const x of [...n.map((q) => q / l), ...P.flat()]) { d.setFloat32(o, x, true); o += 4; } o += 2;
  }
  return new Uint8Array(b);
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
export function zip(files) { // [{ name, bytes }], stored as they are
  const te = new TextEncoder(), out = [], dir = []; let at = 0;
  const head = (sig, n, crc, len, extra) => { const b = new Uint8Array((extra ? 46 : 30) + n.length), d = new DataView(b.buffer); let o = 0; const s = (x) => { d.setUint16(o, x, true); o += 2; }, l = (x) => { d.setUint32(o, x, true); o += 4; };
    l(sig); if (extra) s(20); s(20); s(0x800); s(0); s(0); s(0x5c21); l(crc); l(len); l(len); s(n.length); s(0); if (extra) { s(0); s(0); s(0); l(0); l(extra.at); } b.set(n, o); return b; };
  for (const f of files) { const n = te.encode(f.name), b = typeof f.bytes === 'string' ? te.encode(f.bytes) : f.bytes; let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const h = head(0x04034b50, n, c, b.length); dir.push(head(0x02014b50, n, c, b.length, { at })); out.push(h, b); at += h.length + b.length; }
  const len = dir.reduce((a, d) => a + d.length, 0), e = new Uint8Array(22), d = new DataView(e.buffer); d.setUint32(0, 0x06054b50, true); d.setUint16(8, files.length, true); d.setUint16(10, files.length, true); d.setUint32(12, len, true); d.setUint32(16, at, true);
  const all = [...out, ...dir, e], r = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of all) { r.set(x, o); o += x.length; } return r;
}
const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function threeMF(built, title) { // one object per group, one colored part per color, laid out side by side and flat
  const cols = [], ci = (c) => { let i = cols.findIndex((x) => x.hex === c.hex); if (i < 0) i = cols.push(c) - 1; return i; }, objs = [], items = []; let id = 2, x = 0, y = 0, row = 0;
  for (const g of built.groups) {
    const ids = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const p of g.pieces.flatMap((q) => [q, ...(q.swap ? [{ ...q.swap, name: q.name + ', dark squares' }] : [])])) { const { v, f } = p.mesh; if (!f.length) continue; const vs = [], fs = [];
      for (let i = 0; i < v.length; i += 3) { vs.push(`<vertex x="${+v[i].toFixed(4)}" y="${+v[i + 1].toFixed(4)}" z="${+v[i + 2].toFixed(4)}"/>`); lo[0] = Math.min(lo[0], v[i]); lo[1] = Math.min(lo[1], v[i + 1]); lo[2] = Math.min(lo[2], v[i + 2]); hi[0] = Math.max(hi[0], v[i]); hi[1] = Math.max(hi[1], v[i + 1]); }
      for (let i = 0; i < f.length; i += 3) fs.push(`<triangle v1="${f[i]}" v2="${f[i + 1]}" v3="${f[i + 2]}"/>`);
      objs.push(`<object id="${id}" type="model" name="${xml(`${g.name}, ${p.name} (${p.color.name})`)}" pid="1" pindex="${ci(p.color)}"><mesh><vertices>${vs.join('')}</vertices><triangles>${fs.join('')}</triangles></mesh></object>`); ids.push(id++); }
    objs.push(`<object id="${id}" type="model" name="${xml(g.name)}"><components>${ids.map((i) => `<component objectid="${i}"/>`).join('')}</components></object>`);
    const w = hi[0] - lo[0], h = hi[1] - lo[1]; if (x && x + w > 420) { x = 0; y += row + 8; row = 0; }
    items.push(`<item objectid="${id++}" transform="1 0 0 0 1 0 0 0 1 ${(x - lo[0]).toFixed(3)} ${(y - lo[1]).toFixed(3)} ${(-lo[2]).toFixed(3)}"/>`); x += w + 8; row = Math.max(row, h);
  }
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${xml(title)}</metadata><resources><basematerials id="1">${cols.map((c) => `<base name="${xml(c.name)}" displaycolor="${c.hex.toUpperCase()}FF"/>`).join('')}</basematerials>${objs.join('')}</resources><build>${items.join('')}</build></model>`;
  return zip([{ name: '[Content_Types].xml', bytes: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>' },
    { name: '_rels/.rels', bytes: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>' },
    { name: '3D/3dmodel.model', bytes: model }]);
}

/* The Workshop's 3D modeling tool: real, editable extruded shapes (not a frozen mesh), grouped and named. It works in meters. */
export function workshopNodes(built) {
  let n = 0; const id = () => 'm_' + Date.now().toString(36) + 'st' + (n++).toString(36), base = (name) => ({ id: id(), name, visible: true, locked: false, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const node = (shape, s, color, name) => { const [outer, ...holes] = [...shape].sort((a, b) => Math.abs(ar(b)) - Math.abs(ar(a))), P = (p) => p.map(([x, y]) => ({ x: +x.toFixed(3), y: +y.toFixed(3) })), depth = Math.max(0.05, s.z1 - s.z0);
    return { ...base(name), type: 'shape', position: [0, 0, +((s.z0 + s.z1) / 2).toFixed(3)], outline: { kind: 'path', points: P(outer), holes: holes.map(P) }, effect: { mode: 'extrude', depth, bevel: 0, angle: 360, offset: 0 }, material: { color: color.hex, roughness: 0.62, metalness: 0, opacity: 1 } }; };
  const ar = (p) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
  return { ...base('Brand stand'), type: 'group', scale: [0.001, 0.001, 0.001], children: built.groups.map((g) => ({ ...base(g.name), type: 'group', position: g.place.pos, rotation: g.place.flat ? [-90, 0, 0] : g.place.side ? [0, 90, 0] : [0, 0, 0],
    children: g.pieces.flatMap((p) => [p, ...(p.swap ? [{ ...p.swap, name: p.name + ', squares' }] : [])]).map((p) => ({ ...base(`${p.name} (${p.color.name})`), type: 'group', children: p.slices.flatMap((s) => s.shapes.map((sh) => node(sh, s, p.color, p.name))) })) })) };
}
