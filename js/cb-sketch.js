/* Storyboard sketches: a quick pencil-style drawing for each storyboard frame, made from its shot type and description.
   cbSketchSVG(frame, {w, h, ink, paper, accent}) → SVG string (9:16 by default). cbSketchURL(...) → data: URL.
   Frame: {shot, show, text, say, secs}. Picks a subject from the words (person, hands, phone, laptop, product,
   food, outdoors, text card…) and frames it by the shot (wide, medium, close-up, overhead, screen recording). */
(() => {
  const has = (s, re) => re.test(String(s || "").toLowerCase());
  // a little wobble so lines look hand drawn (seeded per frame so the drawing doesn't change between views)
  const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h || 1; };

  function cbSketchSVG(f, o = {}) {
    f = f || {}; const W = o.w || 360, H = o.h || 640, ink = o.ink || "#14110F", paper = o.paper || "#FBF7F2", acc = o.accent || "#BA132F";
    const r = rng(hash((f.shot || "") + (f.show || "") + (f.text || ""))), j = (n) => (r() - .5) * n;
    const P = (d, sw = 4, fill = "none", op = 1) => `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
    const line = (x1, y1, x2, y2, sw = 4) => P(`M${x1 + j(4)} ${y1 + j(4)} Q${(x1 + x2) / 2 + j(10)} ${(y1 + y2) / 2 + j(10)} ${x2 + j(4)} ${y2 + j(4)}`, sw);
    const circ = (cx, cy, rr, sw = 4, fill = "none") => { let d = ""; for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI * 2 + .2, q = rr + j(rr * .06); d += (k ? "L" : "M") + (cx + Math.cos(a) * q).toFixed(1) + " " + (cy + Math.sin(a) * q).toFixed(1); } return P(d + "Z", sw, fill); };
    const box = (x, y, w, h, sw = 4, fill = "none", rad = 8) => P(`M${x + rad} ${y + j(3)} L${x + w - rad} ${y + j(3)} Q${x + w} ${y} ${x + w + j(3)} ${y + rad} L${x + w + j(3)} ${y + h - rad} Q${x + w} ${y + h} ${x + w - rad} ${y + h + j(3)} L${x + rad} ${y + h + j(3)} Q${x} ${y + h} ${x + j(3)} ${y + h - rad} L${x + j(3)} ${y + rad} Q${x} ${y} ${x + rad} ${y}Z`, sw, fill);
    const hatch = (x, y, w, h, n = 6, op = .25) => { let s = ""; for (let k = 1; k < n; k++) s += P(`M${x + w * k / n} ${y + h} L${x + w * k / n + w * .25} ${y}`, 2, "none", op); return s; };
    const words = [f.shot, f.show, f.text].join(" ");
    const shot = has(f.shot, /screen|record/) || has(words, /screen record|app|website|scroll|tap|phone screen/) ? "screen" : has(f.shot, /text|card|title/) ? "card" : has(f.shot, /over|top|flat/) || has(words, /overhead|top.?down|flat ?lay/) ? "overhead" : has(f.shot, /close|detail|macro/) ? "close" : has(f.shot, /wide|establish/) ? "wide" : "medium";
    const subj = has(words, /bottle|perfume|product|package|box|bag|label|jar|cup|mug/) ? "product" : has(words, /laptop|computer|figma|illustrator|design(ing)? on/) ? "laptop" : has(words, /hand|holding|pour|typing|writing|unbox|sketch|draw/) ? "hands" : has(words, /desk/) ? "laptop" : has(words, /food|plate|dish|coffee|drink|cake|meal/) ? "food" : has(words, /outside|street|beach|park|city|store front|shop front|walk/) ? "outdoor" : has(words, /face|talk|speak|say|selfie|smile|she|he|you|person|me |client|owner|natalie/) || f.say ? "person" : "person";
    let g = "";
    const person = (cx, top, s) => { // a simple figure: head, shoulders, arms; s = scale
      g += circ(cx, top + 40 * s, 34 * s, 4, paper) + P(`M${cx - 12 * s} ${top + 50 * s} Q${cx} ${top + 60 * s} ${cx + 12 * s} ${top + 50 * s}`, 3) + circ(cx - 12 * s, top + 34 * s, 3 * s, 3, ink) + circ(cx + 12 * s, top + 34 * s, 3 * s, 3, ink);
      g += P(`M${cx - 20 * s} ${top + 6 * s} Q${cx} ${top - 14 * s} ${cx + 26 * s} ${top + 12 * s}`, 4);
      g += P(`M${cx - 70 * s} ${top + 150 * s} Q${cx - 66 * s} ${top + 86 * s} ${cx} ${top + 84 * s} Q${cx + 66 * s} ${top + 86 * s} ${cx + 70 * s} ${top + 150 * s}`, 4) + line(cx, top + 74 * s, cx, top + 86 * s, 4);
      return top + 150 * s; };
    const hand = (x, y, s, flip) => { const k = flip ? -1 : 1; g += P(`M${x} ${y} q${20 * k * s} ${-6 * s} ${34 * k * s} ${-30 * s} m${-6 * k * s} ${36 * s} q${16 * k * s} ${-6 * s} ${30 * k * s} ${-22 * s} m${-8 * k * s} ${38 * s} q${14 * k * s} ${-4 * s} ${24 * k * s} ${-16 * s} M${x - 30 * k * s} ${y + 60 * s} Q${x - 10 * k * s} ${y + 20 * s} ${x} ${y}`, 4); };
    const product = (cx, by, s) => { g += box(cx - 40 * s, by - 150 * s, 80 * s, 150 * s, 4, paper, 14 * s) + box(cx - 18 * s, by - 186 * s, 36 * s, 36 * s, 4, paper, 6) + box(cx - 28 * s, by - 100 * s, 56 * s, 40 * s, 3, "none", 4) + hatch(cx - 40 * s, by - 150 * s, 80 * s, 150 * s, 5, .18); };
    const laptop = (cx, by, s) => { g += box(cx - 110 * s, by - 150 * s, 220 * s, 140 * s, 4, paper, 8) + box(cx - 96 * s, by - 138 * s, 192 * s, 116 * s, 3) + P(`M${cx - 140 * s} ${by} L${cx + 140 * s} ${by} L${cx + 120 * s} ${by - 12 * s} L${cx - 120 * s} ${by - 12 * s}Z`, 4, paper); for (let k = 0; k < 4; k++) g += line(cx - 80 * s, by - 120 * s + k * 22 * s, cx + (k % 2 ? 20 : 60) * s, by - 120 * s + k * 22 * s, 3); };
    const ground = (y) => { g += line(18, y, W - 18, y + j(6), 3); };
    if (shot === "card") { g += box(30, H * .3, W - 60, H * .4, 4, paper, 18); const t = String(f.text || "TEXT").toUpperCase().slice(0, 40); g += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" dominant-baseline="middle" font-family="Archivo Black, Arial Black, sans-serif" font-size="${Math.max(18, Math.min(40, 360 / Math.max(6, t.length)))}" fill="${ink}">${t.replace(/[<&>]/g, "")}</text>`; for (let k = 0; k < 3; k++) g += line(70, H * .58 + k * 18, W - 70 - k * 40, H * .58 + k * 18, 2); }
    else if (shot === "screen") { g += box(W * .2, H * .12, W * .6, H * .76, 5, paper, 30) + box(W * .24, H * .17, W * .52, H * .64, 3); for (let k = 0; k < 5; k++) g += box(W * .28, H * (.21 + k * .11), W * .44, H * .08, 3, "none", 6); g += circ(W * .5, H * .85, 10, 3); hand(W * .62, H * .55, 1.1, true); }
    else if (shot === "overhead") { g += box(24, H * .2, W - 48, H * .6, 3, "none", 6) + hatch(24, H * .2, W - 48, H * .6, 9, .12); if (subj === "laptop") laptop(W / 2, H * .62, .9); else if (subj === "hands") { g += box(W * .2, H * .3, W * .6, H * .36, 4, "#fff", 4) + P(`M${W * .32} ${H * .46} q40 -40 80 0 t80 0`, 4) + line(W * .55, H * .58, W * .7, H * .44, 6); } else if (subj === "food") { g += circ(W / 2, H * .48, 90, 4, paper) + circ(W / 2, H * .48, 60, 3); } else product(W / 2, H * .62, .9); hand(W * .22, H * .72, 1, false); hand(W * .78, H * .72, 1, true); }
    else if (shot === "close") { if (subj === "person") { const s = 2.4; g += circ(W / 2, H * .42, 34 * s * 1.6, 5, paper) + circ(W / 2 - 40, H * .38, 7, 4, ink) + circ(W / 2 + 40, H * .38, 7, 4, ink) + P(`M${W / 2 - 34} ${H * .5} Q${W / 2} ${H * .55} ${W / 2 + 34} ${H * .5}`, 5) + P(`M${W / 2 - 90} ${H * .3} Q${W / 2} ${H * .14} ${W / 2 + 100} ${H * .32}`, 5); }
      else if (subj === "hands") { hand(W * .35, H * .55, 2.2, false); g += box(W * .45, H * .38, W * .3, H * .22, 4, paper, 10); }
      else if (subj === "laptop") laptop(W / 2, H * .66, 1.4); else product(W / 2, H * .78, 2.2); }
    else if (shot === "wide") { ground(H * .8); if (subj === "outdoor") { g += box(W * .1, H * .45, W * .35, H * .35, 4, paper, 4) + P(`M${W * .1} ${H * .45} L${W * .275} ${H * .33} L${W * .45} ${H * .45}`, 4) + box(W * .2, H * .62, W * .1, H * .18, 3); g += circ(W * .78, H * .18, 26, 3); }
      else { g += box(W * .08, H * .6, W * .5, H * .06, 3, paper, 4) + line(W * .14, H * .66, W * .14, H * .8, 3) + line(W * .52, H * .66, W * .52, H * .8, 3); if (subj === "laptop") laptop(W * .33, H * .6, .5); else product(W * .3, H * .6, .5); }
      const s = .8, top = H * .8 - 300 * s; person(W * .72, top, s); g += line(W * .72 - 30 * s, H * .8 - 118 * s, W * .72 - 30 * s, H * .8, 4) + line(W * .72 + 30 * s, H * .8 - 118 * s, W * .72 + 30 * s, H * .8, 4); }
    else { // medium: waist up, with what they're holding or showing
      const s = 1.5, bot = person(W / 2, H * .22, s); if (subj === "product") product(W * .72, H * .78, .9); else if (subj === "laptop") laptop(W / 2, H * .86, .9); else if (subj === "food") g += circ(W * .7, H * .72, 50, 4, paper); else if (subj === "hands") hand(W * .7, H * .7, 1.2, true); }
    // camera moves: drawn big and clear, each with its name
    const A = (d, sw = 6, dash) => `<path d="${d}" fill="none" stroke="${acc}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
    const head = (x, y, ang, sz = 18) => { const a1 = ang + 2.5, a2 = ang - 2.5; return A(`M${x + Math.cos(a1) * sz} ${y + Math.sin(a1) * sz} L${x} ${y} L${x + Math.cos(a2) * sz} ${y + Math.sin(a2) * sz}`); };
    const arrow = (x1, y1, x2, y2, dash) => A(`M${x1} ${y1} L${x2} ${y2}`, 6, dash) + head(x2, y2, Math.atan2(y2 - y1, x2 - x1));
    const moves = [], m = (k) => moves.push(k), mv = String(f.moveSet ? (f.move || "") : words + " " + (f.move || "")).toLowerCase(); // a move picked by hand replaces the guess from the words
    if (/zoom out|pull (back|out)/.test(mv)) m("zoomout"); else if (/zoom|push in|punch in/.test(mv)) m("zoomin");
    if (/dolly in|walk (in|toward)|move (in|closer)/.test(mv)) m("dollyin"); if (/dolly out|walk (back|away)/.test(mv)) m("dollyout");
    if (/whip/.test(mv)) m("whip"); else if (/pan (left)|slide left/.test(mv)) m("panl"); else if (/pan|slide|move across|truck/.test(mv)) m("panr");
    if (/tilt down/.test(mv)) m("tiltd"); else if (/tilt|reveal|look up/.test(mv)) m("tiltu");
    if (/orbit|circle around|360|arc/.test(mv)) m("orbit"); if (/track|follow/.test(mv)) m("track"); if (/handheld|shaky|pov/.test(mv)) m("hand");
    if (/slow.?mo|slow motion/.test(mv)) m("slow"); if (/static|tripod|locked/.test(mv)) m("static"); if (/jump cut|quick cut|cut to/.test(mv)) m("cut");
    const NAMES = { zoomin: "ZOOM IN", zoomout: "ZOOM OUT", dollyin: "PUSH IN", dollyout: "PULL OUT", panl: "PAN LEFT", panr: "PAN RIGHT", whip: "WHIP PAN", tiltu: "TILT UP", tiltd: "TILT DOWN", orbit: "ORBIT", track: "FOLLOW", hand: "HANDHELD", slow: "SLOW-MO", static: "STATIC", cut: "JUMP CUT" };
    const CH = H * .64; // the picture area (the caption sits below)
    let gm = "";
    for (const k of moves) {
      if (k === "zoomin" || k === "dollyin") { gm += A(`M${W * .2} ${CH * .2} h${W * .6} v${CH * .6} h${-W * .6}z`, 4, "10 8") + arrow(W * .06, CH * .08, W * .2, CH * .2) + arrow(W * .94, CH * .08, W * .8, CH * .2) + arrow(W * .06, CH * .92, W * .2, CH * .8) + arrow(W * .94, CH * .92, W * .8, CH * .8); }
      if (k === "zoomout" || k === "dollyout") { gm += A(`M${W * .25} ${CH * .25} h${W * .5} v${CH * .5} h${-W * .5}z`, 4, "10 8") + arrow(W * .25, CH * .25, W * .07, CH * .08) + arrow(W * .75, CH * .25, W * .93, CH * .08) + arrow(W * .25, CH * .75, W * .07, CH * .92) + arrow(W * .75, CH * .75, W * .93, CH * .92); }
      if (k === "panr" || k === "whip") { gm += arrow(W * .12, CH * .9, W * .88, CH * .9) + (k === "whip" ? A(`M${W * .2} ${CH * .84} h${W * .5} M${W * .3} ${CH * .96} h${W * .45}`, 3) : ""); }
      if (k === "panl") gm += arrow(W * .88, CH * .9, W * .12, CH * .9);
      if (k === "tiltu") gm += arrow(W * .92, CH * .85, W * .92, CH * .15); if (k === "tiltd") gm += arrow(W * .92, CH * .15, W * .92, CH * .85);
      if (k === "orbit") { gm += A(`M${W * .12} ${CH * .78} A${W * .4} ${CH * .1} 0 1 0 ${W * .3} ${CH * .7}`, 5) + head(W * .3, CH * .7, -0.4); }
      if (k === "track") { gm += arrow(W * .1, CH * .95, W * .55, CH * .95, "14 10") + A(`M${W * .62} ${CH * .95} m-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0`, 4); }
      if (k === "hand") { gm += A(`M${W * .08} ${CH * .1} q8 -8 16 0 t16 0 t16 0 M${W * .08} ${CH * .14} q8 -8 16 0 t16 0 t16 0`, 3); }
      if (k === "slow") { gm += A(`M${W * .1} ${CH * .9} h${W * .2} M${W * .1} ${CH * .94} h${W * .14}`, 4, "4 10"); }
      if (k === "cut") { gm += A(`M${W * .86} ${CH * .06} l-40 40 m40 0 l-40 -40`, 5); } }
    // labels: the shot and its moves as chips at the top
    const chips = [String(f.shot || shot).toUpperCase().slice(0, 18), ...moves.map((k) => NAMES[k])].filter(Boolean); let cx2 = 12;
    const chipSvg = chips.map((t, n) => { const w = 12 + t.length * 9.6, o = `<rect x="${cx2}" y="12" width="${w}" height="26" rx="13" fill="${n ? acc : ink}"/><text x="${cx2 + w / 2}" y="30" text-anchor="middle" font-family="Space Mono, monospace" font-size="14" font-weight="700" fill="#fff">${t.replace(/[<&>]/g, "")}</text>`; cx2 += w + 6; return cx2 > W ? "" : o; }).join("");
    // description: what to show, and the words to say, written in the frame
    const wrap = (t, n) => { const out = []; let l = ""; for (const w of String(t || "").split(/\s+/).filter(Boolean)) { if ((l + " " + w).trim().length > n && l) { out.push(l); l = w; } else l = (l + " " + w).trim(); } if (l) out.push(l); return out; };
    const esc2 = (t) => String(t).replace(/[<&>]/g, (c) => ({ "<": "&lt;", "&": "&amp;", ">": "&gt;" })[c]);
    const showL = wrap(f.show, 30).slice(0, 4), sayL = wrap(f.say ? "“" + f.say + "”" : "", 32).slice(0, 3), secs = f.secs ? f.secs + "s" : "";
    let ty = CH + 34, cap = `<rect x="0" y="${CH}" width="${W}" height="${H - CH}" fill="#fff"/><line x1="0" y1="${CH}" x2="${W}" y2="${CH}" stroke="${ink}" stroke-width="3"/>`;
    for (const l of showL) { cap += `<text x="18" y="${ty}" font-family="Inter, Helvetica, sans-serif" font-size="21" font-weight="600" fill="${ink}">${esc2(l)}</text>`; ty += 27; }
    if (sayL.length) ty += 6; for (const l of sayL) { cap += `<text x="18" y="${ty}" font-family="Georgia, serif" font-style="italic" font-size="20" fill="${acc}">${esc2(l)}</text>`; ty += 26; }
    if (secs) cap += `<text x="${W - 16}" y="${H - 16}" text-anchor="end" font-family="Space Mono, monospace" font-size="16" fill="${ink}" opacity=".6">${secs}</text>`;
    if (f.text && shot !== "card") cap += `<text x="${W / 2}" y="${CH - 24}" text-anchor="middle" font-family="Archivo Black, Arial Black, sans-serif" font-size="22" fill="${ink}" stroke="#fff" stroke-width="5" paint-order="stroke">${esc2(String(f.text).slice(0, 28))}</text>`;
    // the drawing goes in the top part so the caption has room
    // a frame with a real photo (o.img: a data: URL, or f.img when the page draws the photo underneath) skips the generic drawing
    const pic = o.img ? `<image href="${String(o.img).replace(/"/g, "%22")}" x="0" y="0" width="${W}" height="${CH}" preserveAspectRatio="xMidYMid slice" style="filter:grayscale(1) contrast(1.15)" opacity=".85"/>` : "";
    const art = f.img || o.img ? pic : `<rect width="${W}" height="${H}" fill="${paper}"/><g transform="translate(${W * .14} 18) scale(.72 .66)">${g}</g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${art}${gm}${cap}${chipSvg}</svg>`;
  }
  const cbSketchURL = (f, o) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(cbSketchSVG(f, o));
  Object.assign(window, { cbSketchSVG, cbSketchURL });
})();
