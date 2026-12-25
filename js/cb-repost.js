/* Story backgrounds for sharing a post again from another account (calendar/post-it.html). Each one is drawn from the post's own
   colors at 1080 × 1920: one simple pattern each, in the post's theme (snowflakes for Christmas, hearts for Valentine's). No words on them, so they fit any language. */
export const W = 1080, H = 1920;
const lum = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255, sat = (c) => (Math.max(...c) - Math.min(...c)) / 255;
const far = (a, b) => Math.hypot((a[0] - b[0]) * 0.6, a[1] - b[1], (a[2] - b[2]) * 0.5), css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), WHITE = [255, 255, 255], BLACK = [20, 12, 10];

/* pixels: RGBA arrays of the post's pictures, small → up to four colors that cover the most ground, the flat ones first */
export function palette(pixels) {
  const bins = new Map();
  for (const d of pixels) for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const k = (d[i] >> 4 << 8) | (d[i + 1] >> 4 << 4) | d[i + 2] >> 4, b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b); }
  const L = [...bins.values()].map(([r, g, b, n]) => { const c = [r / n, g / n, b / n]; return { c, w: Math.pow(n, 0.8) * (0.35 + sat(c)) }; }).sort((a, b) => b.w - a.w), out = [];
  for (const min of [95, 60, 35]) for (const x of L.slice(0, 160)) { if (out.length === 4) break; if (out.every((o) => far(o, x.c) > min)) out.push(x.c); }
  while (out.length < 3) out.push(out.length ? mix(out[0], lum(out[0]) > 0.5 ? BLACK : WHITE, 0.3 * out.length) : [238, 228, 220]);
  if (!out.some((c) => lum(c) > 0.78)) out.push(mix(out[0], WHITE, 0.88)); // one light color to rest on
  const light = out.reduce((a, c) => (lum(c) > lum(a) ? c : a)), rest = out.filter((c) => c !== light).sort((a, b) => sat(b) - sat(a));
  return { light, deep: rest.reduce((a, c) => (lum(c) < lum(a) ? c : a)), main: rest.find((c) => sat(c) > 0.2) || rest[0], all: [...rest, light] };
}
const rnd = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const fill = (x, c) => { x.fillStyle = css(c); x.fillRect(0, 0, W, H); };

/* the same color a step lighter or darker: quiet enough for the post to stand out on top */
const tone = (c, t) => mix(c, lum(c) > 0.6 ? BLACK : WHITE, t);
const at = (x, cx, cy, r, turn, f) => { x.save(); x.translate(cx, cy); x.rotate(turn); x.scale(r, r); x.beginPath(); f(x); x.restore(); };
/* small shapes, drawn from -1 to 1 */
const SHAPE = {
  sparkle: (x) => { x.moveTo(0, -1); for (let i = 1; i <= 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 2, m = a - Math.PI / 4; x.quadraticCurveTo(Math.cos(m) * 0.16, Math.sin(m) * 0.16, Math.cos(a), Math.sin(a)); } x.fill(); },
  dot: (x) => { x.arc(0, 0, 0.45, 0, 7); x.fill(); },
  snow: (x) => { x.lineWidth = 0.13; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.moveTo(0, 0); x.lineTo(0, -1); x.moveTo(-0.26, -0.86); x.lineTo(0, -0.6); x.lineTo(0.26, -0.86); x.moveTo(-0.2, -0.5); x.lineTo(0, -0.32); x.lineTo(0.2, -0.5); x.rotate(Math.PI / 3); } x.stroke(); },
  tree: (x) => { for (const [t, b, w] of [[-1, -0.3, 0.42], [-0.62, 0.2, 0.6], [-0.2, 0.7, 0.78]]) { x.moveTo(0, t); x.lineTo(w, b); x.quadraticCurveTo(0, b + 0.14, -w, b); x.closePath(); } x.rect(-0.11, 0.7, 0.22, 0.3); x.fill(); },
  heart: (x) => { x.moveTo(0, 0.85); x.bezierCurveTo(-1.35, -0.1, -0.85, -1.05, 0, -0.4); x.bezierCurveTo(0.85, -1.05, 1.35, -0.1, 0, 0.85); x.fill(); },
  flower: (x) => { for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4 - Math.PI / 2; x.moveTo(Math.cos(a) * 0.55 + 0.4, Math.sin(a) * 0.55); x.arc(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.4, 0, 7); } x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, 0, 0.2, 0, 7); x.fill(); },
  leaf: (x) => { x.moveTo(0, -1); x.quadraticCurveTo(0.8, -0.2, 0, 0.75); x.quadraticCurveTo(-0.8, -0.2, 0, -1); x.fill(); x.lineWidth = 0.09; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0.6); x.lineTo(0, 1); x.stroke(); },
  moon: (x) => { x.arc(0, 0, 0.9, -1.1, 1.1, true); x.arc(0.52, 0, 0.8, 1.72, -1.72, false); x.closePath(); x.fill(); },
  star: (x) => { for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = i * Math.PI / 5 - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } x.fill(); },
  burst: (x) => { x.lineWidth = 0.1; x.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r = i % 2 ? 0.62 : 0.8; x.moveTo(Math.cos(a) * 0.26, Math.sin(a) * 0.26); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.stroke(); x.beginPath(); for (let i = 0; i < 12; i += 2) { const a = i * Math.PI / 6; x.moveTo(Math.cos(a), Math.sin(a)); x.arc(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.07, 0, 7); } x.fill(); },
  egg: (x) => { x.moveTo(0, -1); x.bezierCurveTo(0.6, -1, 0.78, 0.05, 0.72, 0.35); x.bezierCurveTo(0.6, 1.1, -0.6, 1.1, -0.72, 0.35); x.bezierCurveTo(-0.78, 0.05, -0.6, -1, 0, -1); x.fill(); },
};
/* rows of one shape with a smaller one between, on their own layer so a shape can be cut out */
const scatter = (big, small, bg, ink) => (x, P, T) => { const b = bg(P), c = ink(P, b), l = T.canvas(W, H), y = l.getContext('2d'), s = 216; fill(x, b); y.fillStyle = y.strokeStyle = css(c);
  for (let j = 0; j * s / 2 <= H + 40; j++) for (let i = -1; i * s <= W; i++) { const k = (i + (j >> 1)) & 1; at(y, i * s + (j % 2 ? s / 2 : 0) + s / 4, j * s / 2 + 12, j % 2 ? 17 : 50, big === 'tree' || big === 'egg' ? 0 : j % 2 ? 0 : (k ? 0.18 : -0.18), SHAPE[j % 2 ? small : big]); }
  x.drawImage(l, 0, 0); };
/* wrapping paper: colored pieces, close together, small ones filling the gaps */
const GINGER = [184, 118, 66], line = (x, w, c) => { x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = css(c); };
const PIECE = {
  ginger: (x, c) => { const l = mix(c.light, WHITE, 0.6); line(x, 0.44, GINGER); x.moveTo(-0.62, -0.16); x.lineTo(0.62, -0.16); x.moveTo(0, -0.1); x.lineTo(-0.36, 0.76); x.moveTo(0, -0.1); x.lineTo(0.36, 0.76); x.stroke();
    x.fillStyle = css(GINGER); x.beginPath(); x.arc(0, -0.62, 0.38, 0, 7); x.fill(); x.fillRect(-0.24, -0.3, 0.48, 0.62);
    line(x, 0.06, l); x.beginPath(); for (const m of [-1, 1]) { x.moveTo(m * 0.66, -0.32); x.quadraticCurveTo(m * 0.58, -0.16, m * 0.66, 0); x.moveTo(m * 0.16, 0.76); x.quadraticCurveTo(m * 0.36, 0.62, m * 0.52, 0.7); } x.moveTo(-0.15, -0.54); x.quadraticCurveTo(0, -0.4, 0.15, -0.54); x.stroke();
    x.fillStyle = css(l); for (const [a, b, r] of [[-0.13, -0.7, 0.05], [0.13, -0.7, 0.05]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } x.fillStyle = css(c.dot); for (const b of [-0.12, 0.12]) { x.beginPath(); x.arc(0, b, 0.075, 0, 7); x.fill(); } },
  ball: (x, c, k) => { const a = k ? c.one : c.two, l = mix(c.light, WHITE, 0.45), o = mix(GINGER, WHITE, 0.25); line(x, 0.07, o); x.arc(0, -0.86, 0.12, 0, 7); x.stroke(); x.fillStyle = css(o); x.fillRect(-0.17, -0.76, 0.34, 0.2); x.fillStyle = css(a); x.beginPath(); x.arc(0, 0.1, 0.72, 0, 7); x.fill(); x.save(); x.clip();
    line(x, 0.1, l); x.beginPath(); if (k) { x.moveTo(-0.8, -0.12); x.lineTo(0.8, -0.12); x.moveTo(-0.8, 0.34); x.lineTo(0.8, 0.34); x.stroke(); x.fillStyle = css(l); for (let i = -2; i <= 2; i++) { x.beginPath(); x.arc(i * 0.27, 0.11, 0.07, 0, 7); x.fill(); } } else { x.moveTo(-0.8, 0.1); for (let i = 0; i < 6; i++) x.lineTo(-0.8 + (i + 0.5) * 0.27, i % 2 ? 0.28 : -0.08); x.lineTo(0.85, 0.1); x.stroke(); } x.restore(); },
  cane: (x, c) => { const p = () => { x.beginPath(); x.moveTo(0.3, 0.9); x.lineTo(0.3, -0.45); x.arc(-0.04, -0.45, 0.34, 0, Math.PI, true); x.lineTo(-0.38, -0.2); }; line(x, 0.27, mix(c.light, WHITE, 0.6)); p(); x.stroke(); line(x, 0.27, c.cane); x.lineCap = 'butt'; x.setLineDash([0.19, 0.19]); p(); x.stroke(); x.setLineDash([]); },
  star: (x, c) => { x.fillStyle = css(c.small); SHAPE.star(x); }, snow: (x, c) => { x.strokeStyle = css(c.small); SHAPE.snow(x); },
  tree: (x, c) => { x.fillStyle = css(c.tree); SHAPE.tree(x); x.fillStyle = css(mix(GINGER, WHITE, 0.3)); x.translate(0, -0.98); x.scale(0.24, 0.24); x.beginPath(); SHAPE.star(x); x.scale(1 / 0.24, 1 / 0.24); for (const [a, b] of [[-0.12, 0.62], [0.2, 0.84], [-0.3, 1.1], [0.12, 1.32], [0.44, 1.5], [-0.4, 1.52]]) { x.beginPath(); x.arc(a, b, 0.06, 0, 7); x.fill(); } },
};
/* New Year's Eve: a clock two minutes to midnight, a coupe, a firework and a streamer */
const GOLD = [214, 172, 92];
Object.assign(PIECE, {
  clock: (x, c) => { x.fillStyle = css(c.one); x.arc(0, 0, 0.92, 0, 7); x.fill(); x.fillStyle = css(c.face); x.beginPath(); x.arc(0, 0, 0.74, 0, 7); x.fill(); line(x, 0.07, c.ink); x.beginPath(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r = i % 3 ? 0.6 : 0.52; x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a) * 0.63, Math.sin(a) * 0.63); } x.stroke(); line(x, 0.12, c.ink); x.beginPath(); x.moveTo(0, 0); x.lineTo(-0.02, -0.34); x.moveTo(0, 0); x.lineTo(-0.13, -0.5); x.stroke(); x.fillStyle = css(c.gold); x.beginPath(); x.arc(0, 0, 0.1, 0, 7); x.fill(); },
  coupe: (x, c) => { line(x, 0.09, c.glass); x.moveTo(0, 0); x.lineTo(0, 0.86); x.moveTo(-0.36, 0.9); x.lineTo(0.36, 0.9); x.stroke(); x.fillStyle = css(c.gold); x.beginPath(); x.moveTo(-0.62, -0.42); x.quadraticCurveTo(-0.5, 0.06, 0, 0.06); x.quadraticCurveTo(0.5, 0.06, 0.62, -0.42); x.fill(); x.beginPath(); x.moveTo(-0.68, -0.62); x.quadraticCurveTo(-0.6, 0.1, 0, 0.1); x.quadraticCurveTo(0.6, 0.1, 0.68, -0.62); x.stroke(); x.fillStyle = css(c.gold); for (const [a, b, r] of [[-0.2, -0.72, 0.06], [0.12, -0.92, 0.08], [0.3, -0.64, 0.05]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } },
  burst: (x, c, k) => { x.strokeStyle = x.fillStyle = css(k ? c.gold : c.two); SHAPE.burst(x); },
  streamer: (x, c, k) => { line(x, 0.17, k ? c.two : c.one); x.moveTo(-0.3, -0.9); for (let i = 0; i < 4; i++) x.quadraticCurveTo(i % 2 ? -0.75 : 0.75, -0.68 + i * 0.45, i % 2 ? -0.3 : 0.3, -0.45 + i * 0.45); x.stroke(); },
});
const PARTY = ['clock', 'burst', 'coupe', 'star', 'streamer', 'burst', 'star'];
const MIX = ['ginger', 'ball', 'tree', 'cane', 'ball', 'snow', 'star'];
const wrap = (row, bg, c) => (x, P) => { const b = bg(P), k = c(P); fill(x, b); const sx = 216, sy = 190; let n = 0;
  for (let j = 0; j * sy <= H + 100; j++) for (let i = -1; i * sx <= W; i++) { const cx = i * sx + (j % 2 ? sx / 2 : 0) + sx / 2, cy = j * sy + 20, p = row[(((i + (j >> 1)) % row.length) + row.length + (j % 2) * (row.length >> 1)) % row.length]; n = (i + j) & 1;
    at(x, cx, cy, p === 'cane' ? 62 : p === 'star' || p === 'snow' ? 46 : 74, (n ? 1 : -1) * (p === 'ball' ? 0.1 : 0.2), (y) => PIECE[p](y, k, n));
    for (const [dx, dy, r] of [[sx / 2, 0, 9], [0, sy / 2 + 14, 6], [sx / 2 - 34, sy / 2 - 20, 5]]) { x.fillStyle = css(k.small, 0.8); at(x, cx + dx, cy + dy, r * 2.2, 0, dx && !dy ? SHAPE.sparkle : SHAPE.dot); } } };
const candy = (x, P) => { fill(x, P.light); x.save(); x.translate(W / 2, H / 2); x.rotate(-Math.PI / 4); for (let i = -1600; i < 1600; i += 180) { x.fillStyle = css(P.main); x.fillRect(i, -1700, 84, 3400); x.fillRect(i + 126, -1700, 12, 3400); } x.restore(); };
const plaid = (x, P) => { fill(x, P.main); const s = 270, bar = (o, w, c, a) => { x.fillStyle = css(c, a); for (let i = -s; i < H + s; i += s) { if (i + o < W) x.fillRect(i + o, 0, w, H); x.fillRect(0, i + o, W, w); } }; bar(0, 120, P.deep, 0.55); bar(54, 12, P.light, 0.5); bar(186, 6, P.light, 0.4); bar(204, 6, P.light, 0.4); };
const stripes = (x, P) => { fill(x, P.main); const s = 180; for (let i = 0; i < W; i += s) { x.fillStyle = css(tone(P.main, 0.13)); x.fillRect(i + 45, 0, 90, H); x.fillStyle = css(P.light, 0.55); x.fillRect(i + 57, 0, 4, H); x.fillRect(i + 119, 0, 4, H); } };
const gingham = (x, P) => { fill(x, P.light); const s = 90; x.fillStyle = css(sat(P.main) > 0.2 ? P.main : P.deep, 0.3); for (let i = 0; i < W; i += s * 2) x.fillRect(i, 0, s, H); for (let j = -s / 2; j < H; j += s * 2) x.fillRect(0, j, W, s); };
const on = { deep: (P) => P.deep, main: (P) => P.main, light: (P) => P.light }, soft = (P, b) => tone(b, 0.3), pale = (P, b) => mix(b, P.light, 0.75);
/* the theme is read from the post's title and caption, in English or Spanish; the first that fits wins */
const THEMES = [
  ['christmas', /christmas|navid|xmas|nochebuena|santa claus/i, [['christmas-mix', 'Christmas mix', wrap(MIX, on.deep, (P) => ({ light: P.light, small: P.light, dot: P.main, cane: P.main, one: P.main, two: mix(P.main, P.light, 0.55), tree: mix(P.deep, [120, 170, 120], 0.55) }))],
    ['christmas-mix-light', 'Christmas mix on light', wrap(MIX, on.light, (P) => ({ light: WHITE, small: mix(GINGER, WHITE, 0.15), dot: P.main, cane: P.main, one: P.main, two: P.deep, tree: P.deep }))],
    ['gingerbread', 'Gingerbread', wrap(['ginger', 'cane', 'ginger', 'snow'], on.deep, (P) => ({ light: P.light, small: P.light, dot: P.main, cane: P.main }))],
    ['ornaments', 'Ornaments', wrap(['ball', 'ball', 'star'], on.light, (P) => ({ light: P.light, small: mix(GINGER, WHITE, 0.15), one: P.main, two: P.deep }))], ['snowflakes', 'Snowflakes', scatter('snow', 'dot', on.deep, pale)], ['trees', 'Little trees', scatter('tree', 'sparkle', on.light, (P) => P.deep)], ['candy', 'Candy stripes', candy], ['plaid', 'Plaid', plaid]]],
  ['valentine', /valentin|san valent[ií]n|amor y amistad/i, [['hearts', 'Hearts', scatter('heart', 'dot', on.main, pale)], ['hearts-light', 'Hearts on light', scatter('heart', 'heart', on.light, on.main)], ['gingham', 'Gingham', gingham], ['stripes', 'Ribbon stripes', stripes]]],
  ['halloween', /halloween|d[ií]a de (los )?muertos/i, [['moons', 'Moons', scatter('moon', 'sparkle', on.deep, pale)], ['stars', 'Stars', scatter('star', 'dot', on.main, soft)], ['plaid', 'Plaid', plaid], ['stripes', 'Ribbon stripes', stripes]]],
  ['fall', /thanksgiving|acci[oó]n de gracias|\bautumn\b|\bfall (menu|season|collection|sale)|oto[ñn]o/i, [['leaves', 'Leaves', scatter('leaf', 'dot', on.main, pale)], ['leaves-light', 'Leaves on light', scatter('leaf', 'leaf', on.light, on.main)], ['plaid', 'Plaid', plaid], ['gingham', 'Gingham', gingham]]],
  ['easter', /easter|pascua/i, [['eggs', 'Eggs', scatter('egg', 'dot', on.main, pale)], ['flowers', 'Flowers', scatter('flower', 'dot', on.light, on.main)], ['gingham', 'Gingham', gingham], ['stripes', 'Ribbon stripes', stripes]]],
  ['flowers', /mother.?s day|d[ií]a de las? madres?|\bspring\b|primavera|\bflowers?\b|\bflores\b|peon/i, [['flowers', 'Flowers', scatter('flower', 'dot', on.main, pale)], ['flowers-light', 'Flowers on light', scatter('flower', 'flower', on.light, on.main)], ['gingham', 'Gingham', gingham], ['stripes', 'Ribbon stripes', stripes]]],
  ['new-year', /new year|a[ñn]o nuevo|nochevieja|\b(hello|hola),? 20\d\d/i, [['new-year-mix', 'New Year mix', wrap(PARTY, on.deep, (P) => ({ face: P.light, ink: P.deep, glass: P.light, small: P.light, gold: GOLD, one: P.main, two: P.light }))],
    ['new-year-mix-light', 'New Year mix on light', wrap(PARTY, on.light, (P) => ({ face: WHITE, ink: P.deep, glass: P.deep, small: GOLD, gold: GOLD, one: P.deep, two: P.main }))],
    ['fireworks', 'Fireworks', scatter('burst', 'dot', on.deep, pale)], ['fireworks-light', 'Fireworks on light', scatter('burst', 'sparkle', on.light, (P) => P.deep)], ['stars', 'Stars', scatter('star', 'dot', on.main, pale)], ['stripes', 'Ribbon stripes', stripes]]],
  ['party', /fourth of july|4th of july|4 de julio|independence day|birthday|cumplea[ñn]os|anivers/i, [['stars', 'Stars', scatter('star', 'dot', on.deep, pale)], ['stars-light', 'Stars on light', scatter('star', 'sparkle', on.light, on.main)], ['candy', 'Candy stripes', candy], ['stripes', 'Ribbon stripes', stripes]]],
];
const PLAIN = [['sparkles', 'Sparkles', scatter('sparkle', 'sparkle', on.deep, soft)], ['stripes', 'Ribbon stripes', stripes], ['gingham', 'Gingham', gingham], ['dots', 'Dots', scatter('dot', 'dot', on.main, soft)]];
export const stylesFor = (text) => (THEMES.find((t) => t[1].test(String(text || ''))) || [0, 0, PLAIN])[2];

/* T: { canvas(w, h) } */
export function drawOne(style, P, T) {
  const c = T.canvas(W, H), x = c.getContext('2d'); style[2](x, P, T);
  const n = T.canvas(270, 270), y = n.getContext('2d'), d = y.createImageData(270, 270), R = rnd(7); for (let i = 0; i < d.data.length; i += 4) { const v = R() > 0.5 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = R() * 16; } y.putImageData(d, 0, 0); // a paper grain, so flat colors don't band
  for (let j = 0; j < H; j += 270) for (let i = 0; i < W; i += 270) x.drawImage(n, i, j);
  return c;
}

const load = (u) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'use-credentials'; i.onload = () => ok(i); i.onerror = no; i.src = u; });
/* the post's pictures and its words → [{ id, name, canvas }] */
export async function backgrounds(urls, text) {
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const got = (await Promise.all(urls.slice(0, 6).map((u) => load(u).catch(() => null)))).filter(Boolean); if (!got.length) return [];
  const P = palette(got.map((i) => { const c = canvas(80, 100), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 80, 100); return x.getImageData(0, 0, 80, 100).data; }));
  return stylesFor(text).map((st) => ({ id: st[0], name: st[1], canvas: drawOne(st, P, { canvas }) }));
}
