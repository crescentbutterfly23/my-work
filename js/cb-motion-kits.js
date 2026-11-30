/* Brand motion kits: ready-made video templates that move the way each brand's own reels move.
   Each kit is a motion language taken from the studio's drafted reels:
   - kinetic   (Crescent Butterfly): paper with lines, stamped words, a sparkle, framed screens, sticker labels
   - literary  (AnaLopez, Casa Croqueta): slow photo push-ins, italic serif titles, chapters, tasting notes
   - horizon   (Velum): deep night colour, a turning star, wide capitals, a gold rule that draws itself
   - pop       (Mister Compras, Mister Damián): loud colour, words that slam in, product cut-outs, pills and polls
   A brand picks its kit on its brand doc (motion); new brands get a best guess from their fonts and colours.
   Placeholders are the brand's own photos (brand guide → photography), so templates look finished before the client fills them. */
(function () {
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => { const v = hx(h).map((x) => x / 255).map((c) => c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const sat = (h) => { const v = hx(h); return Math.max(...v) - Math.min(...v); };
  const con = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  const mix = (a, b, k) => "#" + hx(a).map((v, i) => Math.round(v + (hx(b)[i] - v) * k).toString(16).padStart(2, "0")).join("");
  const warm = (h) => { const [r, g, b] = hx(h); return r > b + 30; };
  const K = 1920; // y in px on a 1920-high frame → fraction
  const Y = (px) => px / K, X = (px) => px / 1080;

  function guessKit(I) { const f = (I.fonts[0] || "").toLowerCase(), cs = I.colors;
    if (/cinzel|trajan|cormorant sc|italiana/.test(f)) return "horizon";
    if (/bodoni|playfair|cormorant|garamond|didot|serif/.test(f)) return "literary";
    if (/rubik|anton|bebas|poppins black|montserrat black/.test(f) || cs.some((h) => sat(h) > 200 && lum(h) > .6)) return "pop";
    return "kinetic"; }

  function roles(I, kit) { const cs = I.colors.length ? I.colors : ["#f3ebe3", "#14110f", "#ba132f"], byL = [...cs].sort((a, b) => lum(a) - lum(b));
    const light = byL[byL.length - 1], dark = byL[0];
    const accentOn = (bg) => [...cs].filter((h) => h !== bg && con(h, bg) >= 3).sort((a, b) => sat(b) - sat(a))[0] || (lum(bg) > .4 ? dark : light);
    const deep = byL.find((h) => lum(h) < .08 && sat(h) >= 12) || dark;
    if (kit === "pop") { const bg = I.motionBg || cs[0], hiL = lum(bg) > .5 ? accentOn(bg) : null, hi = hiL || [...cs].filter((h) => h !== bg).sort((a, b) => con(b, bg) * (1 + sat(b) / 255) - con(a, bg) * (1 + sat(a) / 255))[0] || light, ink = lum(bg) > .5 ? accentOn(bg) : "#ffffff";
      const panel = [...cs].filter((h) => h !== bg && lum(h) < .2).sort((a, b) => sat(b) - sat(a))[0] || dark; return { bg, hi, ink, panel, white: "#ffffff", light, dark }; }
    if (kit === "horizon") { const gold = [...cs].filter((h) => warm(h) && sat(h) > 60 && lum(h) > .2).sort((a, b) => sat(b) - sat(a))[0] || accentOn(deep); return { deep, deep2: [...cs].filter((h) => h !== deep && lum(h) < .12)[0] || deep, gold, light }; }
    if (kit === "literary") { const amber = [...cs].filter((h) => sat(h) > 60 && lum(h) > .12 && lum(h) < .6).sort((a, b) => sat(b) - sat(a))[0] || accentOn(light), cream = byL[byL.length - 2] || light;
      return { deep, light, cream, amber, ink: dark }; }
    const soft = [...cs].filter((h) => h !== light && lum(h) > .35 && lum(h) < .85).sort((a, b) => lum(b) - lum(a))[0] || light;
    return { bg: light, ink: dark, accent: accentOn(light), soft, coral: [...cs].filter((h) => sat(h) > 80 && h !== accentOn(light))[0] || accentOn(light) }; }

  const COPY = {
    es: { shop: "Compra ahora", book: "Reserva", write: "Escríbenos", more: "Descubre más", soon: "Muy pronto", date: "Sábado 12 · 7 p. m.", place: "Lugar del evento", product: "Nombre del producto", price: "$00", new: "Nuevo", quote: "Lo mejor que he probado este año.", who: "Nombre del cliente", item: ["Primero", "Segundo", "Tercero"], line: ["Una línea sobre la foto", "Otra línea, corta", "La última, con intención"], cat: "Categoría", ask: "¿Cuál prefieres?", vote: "Vota en los comentarios", read: "Los leemos todos.", event: "Nombre del evento", chapter: "Capítulo I", notes: [["Salida", "notas de salida"], ["Corazón", "notas de corazón"], ["Fondo", "notas de fondo"]], delivery: "Envíos a domicilio", orderNow: ["PÍDELO", "HOY"], meet: ["CONOCE", "LO", "NUEVO"] },
    en: { shop: "Shop now", book: "Book a call", write: "Message us", more: "Discover more", soon: "Coming soon", date: "Saturday 12 · 7 pm", place: "Where it happens", product: "Product name", price: "$00", new: "New", quote: "The best thing I’ve tried this year.", who: "Customer name", item: ["First", "Second", "Third"], line: ["One line about this photo", "Another short line", "The last one, with intent"], cat: "Category", ask: "Which one is yours?", vote: "Vote in the comments", read: "We read every one.", event: "Event name", chapter: "Chapter I", notes: [["Top", "top notes"], ["Heart", "heart notes"], ["Base", "base notes"]], delivery: "Home delivery", orderNow: ["ORDER", "TODAY"], meet: ["MEET", "THE", "NEW"] } };

  /* layer helpers (sizes in px on a 1080-wide frame, positions as fractions) */
  const T = (o) => ({ type: "text", font: "head", weight: 700, outAnim: "none", ...o });
  const L0 = (o) => ({ ax: "left", ...o });
  const img = (o) => ({ type: "image", outAnim: "none", ...o });
  const shp = (o) => ({ type: "shape", shape: "rect", outAnim: "none", ...o });
  const card = (I, R, dur, o) => ({ kind: "blank", dur, color: R, ...o });
  const pclip = (url, dur, label, o) => url ? { kind: "image", url, dur, slot: true, slotLabel: label, kb: "in", ...o } : { kind: "blank", dur, color: "#222", slot: true, slotLabel: label, ...o };
  const span = (a, b) => ({ start: a, end: b });

  /* ---------------- kinetic ---------------- */
  function kinetic(I, R, C) { const ph = (i) => I.photos[i % Math.max(1, I.photos.length)];
    const bg = (dur) => card(I, R.bg, dur, { tex: "lines" });
    const end = (t0, t1, cta) => [img({ url: I.logoOn(R.bg, true), w: .37, x: .5, y: Y(720), ...span(t0, t1), anim: "pop", loop: "bob", editLabel: "Logo" }),
      T({ text: I.name, font: "head", size: 60, color: R.accent, x: .5, y: Y(1080), ...span(t0 + .5, t1), anim: "up" }),
      ...(I.tag ? [T({ text: I.tag, font: "alt", weight: 400, size: 66, color: R.accent, x: .5, y: Y(1200), ...span(t0 + 1, t1), anim: "fade" })] : []),
      T({ text: cta, edit: true, editLabel: "Button", max: 24, font: "body", weight: 700, size: 40, upper: true, color: "#ffffff", bg: R.accent, sq: true, hard: { x: 8, y: 8, c: R.ink }, ls: .08, x: .5, y: Y(1390), ...span(t0 + 1.4, t1), anim: "up" })];
    const frame = (url, x, y, w, rot, s, t1, label) => img({ url, w: X(w), h: X(w * 1.35), x: X(x + w / 2), y: Y(y + w * .67), rot, card: { bg: "#111111", pad: 13, r: w * .16, border: R.ink, shadow: { x: 10, y: 10, c: R.ink } }, ...span(s, t1), anim: "pop", edit: true, editLabel: label, fit: "cover" });
    const sticker = (text, y, s, t1) => T({ text, edit: true, editLabel: "Sticker", max: 30, font: "alt", weight: 400, size: 46, color: R.ink, bg: "#ffffff", border: R.ink, hard: { x: 6, y: 6, c: R.ink }, rot: 3, x: .5, y: Y(y), ...span(s, t1), anim: "pop" });
    const stamp = (words, t0, t1, top, size) => words.map((w, j) => T(L0({ upper: true, text: w, edit: j === 0 || undefined, editLabel: j === 0 ? "Big words" : undefined, max: 14, size, weight: 900, color: j % 2 ? R.accent : R.ink, x: X(80), y: Y(top + j * size + size / 2), ...span(t0 + j * .45, t1), anim: "stamp", outAnim: j === words.length - 1 ? "none" : "none" })));
    const block = (t0, t1, a, b) => [shp({ w: 1, h: X(560), x: .5, y: Y(280), fill: R.soft, pattern: "dots", patColor: "rgba(0,0,0,.18)", ...span(t0, t1), anim: "wipe" }),
      T(L0({ upper: true, text: a, size: 120, weight: 900, color: R.ink, x: X(80), y: Y(290), ...span(t0 + .2, t1), anim: "inL", edit: true, editLabel: "Title", max: 16 })),
      T(L0({ upper: true, text: b, size: b.length > 14 ? 78 : 120, weight: 900, color: R.ink, outline: true, x: X(80), y: Y(410), ...span(t0 + .4, t1), anim: "inL", edit: true, editLabel: "Title, second line", max: 16 }))];
    const sp = (t0, t1) => shp({ shape: "star", w: X(200), h: X(200), fill: R.accent, x: X(740), y: Y(1400), ...span(t0, t1), anim: "pop", loop: "bob" });
    return [
      { n: "Brand reel", d: "Stamped words, three framed photos, the end card. The studio reel’s structure.", make: () => ({ clips: [bg(3.6), bg(4), bg(3.6)],
        layers: [...stamp(I.lang === "es" ? ["Marcas", "Social", "Web", "Más"] : ["Brands", "Social", "Web", "Tools"], .6, 3.6, 560, 170), sp(2.4, 3.6),
          ...block(3.6, 7.6, I.lang === "es" ? "Hecho en" : "Built in", I.lang === "es" ? "el estudio" : "the studio"),
          frame(ph(0), 70, 700, 280, -5, 4.0, 7.6, "Photo 1"), frame(ph(1), 400, 660, 280, 0, 4.3, 7.6, "Photo 2"), frame(ph(2), 730, 700, 280, 5, 4.6, 7.6, "Photo 3"), sticker(C.more, 1420, 5.3, 7.6),
          ...end(7.6, 11.2, C.book)] }) },
      { n: "Product spotlight", d: "Stamped words, the product framed with its price sticker, the end card.", make: () => ({ clips: [bg(3), bg(4), bg(3.4)],
        layers: [...stamp(C.meet, .3, 3, 620, 190), sp(1.8, 3),
          frame(ph(0), 250, 420, 580, -3, 3.1, 7, "Product photo"),
          T({ text: C.product, edit: true, editLabel: "Product name", max: 28, size: 84, weight: 900, color: R.ink, x: .5, y: Y(1380), ...span(3.5, 7), anim: "inL" }),
          sticker(C.price, 1540, 4, 7), ...end(7, 10.4, C.shop)] }) },
      { n: "Announcement", d: "A dotted colour block, the news in outline type, a photo, the end card.", make: () => ({ clips: [bg(4.4), bg(3.4)],
        layers: [...block(.2, 4.4, C.event, C.date), frame(ph(1), 260, 700, 560, 2, 1.1, 4.4, "Photo"), sticker(C.place, 1500, 1.8, 4.4), ...end(4.4, 7.8, C.book)] }) },
      { n: "Quote", d: "A review stamped onto the paper with a sparkle, then the end card.", make: () => ({ clips: [bg(5), bg(3.4)],
        layers: [T(L0({ text: "“", size: 300, weight: 900, color: R.accent, x: X(80), y: Y(520), ...span(.2, 5), anim: "stamp" })),
          T(L0({ text: (I.sounds[0] || C.quote), edit: true, editLabel: "The quote", max: 110, size: 96, weight: 900, color: R.ink, maxW: .84, lh: 1.05, x: X(80), y: Y(860), ...span(.6, 5), anim: "words" })),
          sticker(C.who, 1240, 2.4, 5), sp(2.8, 5), ...end(5, 8.4, C.book)] }) }]; }

  /* ---------------- literary ---------------- */
  function literary(I, R, C) { const ph = (i) => I.photos[i % Math.max(1, I.photos.length)];
    const shade = (t0, t1, a, b) => shp({ w: 1, h: K / 1080, x: .5, y: .5, grad: { type: "linear", angle: 180, stops: [{ c: a, p: 0 }, { c: b, p: 100 }] }, opacity: .85, ...span(t0, t1), anim: "fade" });
    const title = (text, t0, t1, y, color, label) => T({ text, edit: true, editLabel: label, max: 40, italic: true, weight: 400, size: 150, color, x: .5, y: Y(y), ...span(t0, t1), anim: "up", din: 1.2 });
    const sub = (text, t0, t1, y, color, label) => T({ text, edit: !!label || undefined, editLabel: label, max: 60, font: "body", weight: 300, size: 44, color, x: .5, y: Y(y), ...span(t0, t1), anim: "fade", din: 1.2 });
    const label = (text, x, y, color, t0, t1, edit) => T({ text: text.toUpperCase(), edit: edit || undefined, editLabel: edit, max: 30, font: "body", weight: 500, size: 22, ls: .32, color, ax: x < .5 ? "left" : undefined, x, y: Y(y), ...span(t0, t1), anim: "fade", din: 1 });
    const logo = (bg, t0, t1, x, y, w) => img({ url: I.logoOn(bg), w, x, y, ...span(t0, t1), anim: "fade", din: 1, ax: x < .5 ? "left" : undefined, editLabel: "Logo" });
    const notes = (t0, t1, top, color) => C.notes.flatMap(([k, v], j) => [T(L0({ text: k.toUpperCase(), font: "body", weight: 500, size: 22, ls: .3, color, x: X(90), y: Y(top + j * 70), ...span(t0 + j * .5, t1), anim: "upS", din: .7 })),
      T(L0({ text: v, edit: true, editLabel: k, max: 40, italic: true, weight: 400, size: 40, color, x: X(330), y: Y(top + j * 70), ...span(t0 + j * .5 + .1, t1), anim: "upS", din: .7 }))]);
    const framed = (url, t0, t1, label) => img({ url, w: X(520), h: X(760), ax: "left", x: X(90), y: Y(580), kb: "in", ...span(t0, t1), anim: "wipeU", din: 1.2, edit: true, editLabel: label, fit: "cover" });
    return [
      { n: "Chapter", d: "A photo that slowly pushes in, the chapter title in italics, then the story on the brand’s deep colour.", make: () => ({ clips: [pclip(ph(0), 4.2, "Opening photo", { kb: "out" }), card(I, R.deep, 6.2)],
        layers: [shade(0, 4.2, "rgba(0,0,0,.05)", R.deep + "8c"), label(C.chapter, .5, 760, R.light, .4, 4.2, "Chapter"), title(I.lang === "es" ? "El Jardín" : "The Garden", .8, 4.2, 900, R.light, "Title"), sub(I.lang === "es" ? "Las mañanas" : "The mornings", 1.6, 4.2, 1030, R.light, "Subtitle"),
          framed(ph(1), 4.4, 10.4, "Product photo"),
          T(L0({ text: I.sounds[0] || C.line[0], edit: true, editLabel: "The story", max: 120, italic: true, weight: 400, size: 46, lh: 1.3, maxW: .84, color: R.cream, x: X(90), y: Y(1080), ...span(5, 10.4), anim: "up", din: 1 })),
          ...notes(6.4, 10.4, 1300, R.cream), logo(R.deep, 8.2, 10.4, X(90), Y(1720), X(340)), label(I.lang === "es" ? "Eau de Parfum" : "Eau de Parfum", .78, 1725, R.amber, 8.4, 10.4, "Label")] }) },
      { n: "Product spotlight", d: "The product rising out of the deep colour, its name in italic serif, the logo.", make: () => ({ clips: [card(I, R.deep, 7)],
        layers: [img({ url: ph(1), w: X(700), h: X(900), x: .5, y: Y(700), kb: "in", ...span(.2, 7), anim: "wipeU", din: 1.4, edit: true, editLabel: "Product photo", fit: "cover" }),
          title(C.product, 1.2, 7, 1330, R.light, "Product name"), sub(I.tag || C.line[0], 2, 7, 1450, R.cream, "Line under the name"),
          shp({ w: X(240), h: X(1.5), x: .5, y: Y(1530), fill: R.amber, ...span(2.4, 7), anim: "grow", din: 1 }), logo(R.deep, 3, 7, .5, Y(1700), X(300))] }) },
      { n: "Three moments", d: "Three photos with slow push-ins, one italic line each, then the logo on cream.", make: () => ({ clips: [0, 1, 2].map((i) => pclip(ph(i), 2.6, "Photo " + (i + 1), { kb: i % 2 ? "out" : "in" })).concat([card(I, R.light, 3)]),
        layers: [0, 1, 2].flatMap((i) => [shade(i * 2.6, i * 2.6 + 2.6, "rgba(0,0,0,0)", R.deep + "99"), T({ text: C.line[i], edit: true, editLabel: "Line " + (i + 1), max: 50, italic: true, weight: 400, size: 74, lh: 1.15, maxW: .8, color: R.light, x: .5, y: Y(1500), ...span(i * 2.6 + .4, i * 2.6 + 2.6), anim: "up", din: 1 })])
          .concat([logo(R.light, 8, 10.8, .5, Y(860), X(520)), shp({ w: X(240), h: X(1.5), x: .5, y: Y(1040), fill: R.amber, ...span(8.6, 10.8), anim: "grow", din: 1 }), sub(I.tag || "", 9, 10.8, 1110, R.ink)]) }) },
      { n: "Quote", d: "Words in italic serif, written slowly on cream, signed, with the logo.", make: () => ({ clips: [card(I, R.light, 7.5)],
        layers: [label(C.chapter, .5, 640, R.amber, .3, 7.5, "Small label"),
          T({ text: I.sounds[0] || C.quote, edit: true, editLabel: "The quote", max: 110, italic: true, weight: 400, size: 92, lh: 1.15, maxW: .8, color: R.ink, x: .5, y: Y(900), ...span(.8, 7.5), anim: "up", din: 1.4 }),
          shp({ w: X(200), h: X(1.5), x: .5, y: Y(1150), fill: R.amber, ...span(2.2, 7.5), anim: "grow", din: 1 }),
          label(C.who, .5, 1210, R.ink, 2.6, 7.5, "Who said it"), logo(R.light, 4, 7.5, .5, Y(1680), X(300))] }) }]; }

  /* ---------------- horizon ---------------- */
  function horizon(I, R, C) { const ph = (i) => I.photos[i % Math.max(1, I.photos.length)];
    const night = (dur) => card(I, R.deep, dur, { grad: { type: "radial", stops: [{ c: mix(R.deep, "#ffffff", .08), p: 0 }, { c: R.deep, p: 65 }] } });
    const caps = (text, t0, t1, y, size, label, o) => T({ text: text.toUpperCase(), edit: !!label || undefined, editLabel: label, max: 30, weight: 400, size, ls: .06, color: R.light, x: .5, y: Y(y), ...span(t0, t1), anim: "up", din: 1, ...o });
    const rule = (t0, t1, y, x, w) => shp({ w: X(w || 300), h: X(1.5), x: x ?? .5, y: Y(y), fill: R.gold, ...span(t0, t1), anim: "grow", din: 1, ax: x != null && x < .5 ? "left" : undefined });
    const star = (t0, t1, y) => shp({ shape: "star", w: X(60), h: X(60), fill: R.gold, x: .5, y: Y(y), ...span(t0, t1), anim: "pop", din: .9, loop: "spin" });
    const shade = (t0, t1) => shp({ w: 1, h: K / 1080, x: .5, y: .5, grad: { type: "linear", angle: 180, stops: [{ c: "rgba(0,0,0,0)", p: 45 }, { c: R.deep + "e6", p: 100 }] }, ...span(t0, t1), anim: "fade" });
    const house = (i, s, e, name, line) => [shade(s, e), T(L0({ text: name.toUpperCase(), edit: true, editLabel: "Name " + (i + 1), max: 24, weight: 400, size: 84, ls: .06, color: R.light, x: X(90), y: Y(1520), ...span(s + .3, e), anim: "up", din: .8 })),
      rule(s + .5, e, 1600, X(90)), T(L0({ text: line, edit: true, editLabel: "Line " + (i + 1), max: 50, font: "body", weight: 300, size: 36, color: R.light, x: X(90), y: Y(1650), ...span(s + .6, e), anim: "up", din: .7 }))];
    const end = (t0, t1) => [img({ url: I.logoOn(R.deep), w: X(500), x: .5, y: Y(900), ...span(t0 + .2, t1), anim: "up", din: 1, editLabel: "Logo" }), rule(t0 + .7, t1, 1150), ...(I.tag ? [caps(I.tag, t0 + 1, t1, 1200, 40, null, { color: R.gold, font: "head", anim: "track", ls: .32, size: 34 })] : [])];
    return [
      { n: "Beyond the horizon", d: "A turning star, two lines in wide capitals, photos that glide, the logo on night blue. The group reel’s structure.", make: () => ({ clips: [night(3.2), ...[0, 1, 2].map((i) => pclip(ph(i), 2, "Photo " + (i + 1), { kb: "in" })), night(3.2)],
        layers: [star(.2, 3.2, 690), caps(I.lang === "es" ? "Más allá" : "Beyond", .8, 3.2, 900, 96, "First line"), caps(I.lang === "es" ? "del horizonte" : "the horizon", 1.05, 3.2, 1020, 96, "Second line"), rule(1.5, 3.2, 1130),
          ...[0, 1, 2].flatMap((i) => house(i, 3.2 + i * 2, 5.2 + i * 2, C.item[i], C.line[i])), ...end(9.2, 12.4)] }) },
      { n: "Announcement", d: "Capitals that rise slowly, a gold rule, one photo, then the logo.", make: () => ({ clips: [night(4), pclip(ph(0), 3, "Photo", { kb: "out" }), night(3)],
        layers: [star(.2, 4, 640), caps(C.event, .7, 4, 860, 90, "Event name"), rule(1.3, 4, 980), caps(C.date, 1.6, 4, 1050, 36, "Date", { font: "body", weight: 300, ls: .2 }), caps(C.place, 1.9, 4, 1110, 30, "Place", { font: "body", weight: 300, ls: .2, color: R.gold }),
          shade(4, 7), T(L0({ text: C.line[0], edit: true, editLabel: "Line on the photo", max: 50, font: "body", weight: 300, size: 40, color: R.light, x: X(90), y: Y(1650), ...span(4.4, 7), anim: "up", din: .8 })), ...end(7, 10)] }) },
      { n: "Thought", d: "One sentence in wide capitals on night blue, framed by gold rules.", make: () => ({ clips: [night(6), night(3)],
        layers: [rule(.3, 6, 700), T({ text: (I.sounds[0] || C.quote).toUpperCase(), edit: true, editLabel: "The sentence", max: 90, weight: 400, size: 64, ls: .05, lh: 1.35, maxW: .8, color: R.light, x: .5, y: Y(960), ...span(.8, 6), anim: "up", din: 1.4 }), rule(1.8, 6, 1220), star(2.4, 6, 1300), ...end(6, 9)] }) },
      { n: "Destination", d: "A full photo with a slow push-in, the name in capitals and a line, then the logo.", make: () => ({ clips: [pclip(ph(1), 5, "Photo", { kb: "in" }), night(3)],
        layers: [...house(0, 0, 5, C.product, C.line[0]), ...end(5, 8)] }) }]; }

  /* ---------------- pop ---------------- */
  function pop(I, R, C) { const ph = (i) => I.photos[i % Math.max(1, I.photos.length)];
    const loud = lum(R.bg) < .3; // blue world or yellow world
    const base = (dur) => card(I, R.bg, dur, { grad: { type: "radial", stops: [{ c: mix(R.bg, "#ffffff", loud ? .16 : .55), p: 0 }, { c: R.bg, p: 62 }] } });
    const word = (text, t0, t1, y, size, color, label, anim) => T(L0({ text, edit: !!label || undefined, editLabel: label, max: 16, italic: true, weight: 900, size, color, x: X(90), y: Y(y), ...span(t0, t1), anim: anim || "inL", din: .7 }));
    const pill = (text, t0, t1, y, bg, color, label, size) => T(L0({ text, edit: !!label || undefined, editLabel: label, max: 34, font: "body", italic: false, weight: 800, size: size || 40, color, bg, pill: true, x: X(90), y: Y(y), ...span(t0, t1), anim: "up", din: .5 }));
    const stripe = (t1) => [0, 1, 2, 3, 4, 5, 6].map((i) => shp({ w: X(160), h: X(30), x: X(-20 + i * 200 + 80), y: Y(1790 - i * 21), rot: -6, fill: R.hi, ...span(0, t1), anim: "none" }));
    const frame = (t1) => shp({ w: X(1030), h: X(1870), x: .5, y: .5, r: .03, fill: "none", line: loud ? "#ffffff40" : R.ink + "40", lw: 3, ...span(0, t1), anim: "none" });
    const logoTop = (t1) => img({ url: I.logoOn(R.bg), w: X(400), x: .5, y: Y(220), ...span(.1, t1), anim: "pop", din: .8, editLabel: "Logo" });
    const product = (url, t0, t1, label) => img({ url, w: X(780), h: X(780), x: .5, y: Y(950), fit: "contain", ...span(t0, t1), anim: "inR", din: .7, outAnim: "outL", dout: .3, edit: true, editLabel: label });
    const tx = loud ? R.white : R.panel;
    return [
      { n: "Products", d: "Big slanted words, three products sliding in with a category pill each, then the call to order. The store reel’s structure.", make: () => ({ clips: [base(10.2)],
        layers: [frame(10.2), ...stripe(10.2), logoTop(10.2),
          word(I.lang === "es" ? "TU HOGAR" : "YOUR HOME", .5, 3.1, 720, 170, R.hi, "Big words"), word(I.lang === "es" ? "A UN" : "IS ONE", .75, 3.1, 875, 150, tx), word(I.lang === "es" ? "MENSAJE" : "MESSAGE AWAY", 1, 3.1, 1020, 170, R.hi),
          shp({ w: X(560), h: X(14), ax: "left", x: X(90), y: Y(1187), fill: R.hi, ...span(1.4, 3.1), anim: "grow", outAnim: "fade" }),
          T(L0({ text: I.tag || C.line[0], edit: true, editLabel: "Line under the words", max: 60, font: "body", weight: 600, size: 42, maxW: .82, color: tx, x: X(90), y: Y(1280), ...span(1.6, 3.1), anim: "up", outAnim: "fade" })),
          ...[0, 1, 2].flatMap((i) => { const s = 3 + i * 1.6, e = s + 1.75; return [product(ph(i), s, e, "Product " + (i + 1)), pill(C.cat, s + .2, e, 1410, R.hi, loud ? R.bg : R.white, "Category " + (i + 1), 40), word(C.line[i], s + .3, e, 1510, 76, tx, "Line " + (i + 1), "up")].map((l) => ({ ...l, outAnim: l.outAnim === "none" ? "fade" : l.outAnim, dout: .3 })); }),
          word(C.orderNow[0], 7.9, 10.2, 690, 150, R.hi, "Call to action", "pop"), word(C.orderNow[1], 8.1, 10.2, 840, 150, tx, null, "inL"),
          pill(C.write, 8.4, 10.2, 1040, R.hi, loud ? R.bg : R.white, "Button", 44), pill(C.delivery, 8.6, 10.2, 1150, "none", tx, "Second button", 40)] }) },
      { n: "Poll A, B or C", d: "A question in bold italics, three products on white cards, then the vote with growing bars.", make: () => ({ clips: [card(I, loud ? R.hi : R.bg, 10.2, { grad: { type: "radial", stops: [{ c: mix(loud ? R.hi : R.bg, "#ffffff", .55), p: 0 }, { c: loud ? R.hi : R.bg, p: 62 }] } })],
        layers: [shp({ w: 1, h: X(520), x: .5, y: Y(1660), fill: R.panel, ...span(.2, 10.2), anim: "wipeU" }), img({ url: I.logoOn(R.panel), w: X(330), x: X(830), y: Y(1700), ...span(.6, 10.2), anim: "pop", editLabel: "Logo" }),
          ...(C.ask).split(" ").reduce((a, w, i, arr) => { const per = Math.ceil(arr.length / 3); (a[Math.floor(i / per)] = a[Math.floor(i / per)] || []).push(w); return a; }, []).map((ws, j) => T(L0({ text: ws.join(" "), edit: j === 0 || undefined, editLabel: j === 0 ? "Question" : undefined, max: 40, italic: true, weight: 900, size: 120, color: R.panel, x: X(80), y: Y(350 + j * 110), ...span(.5 + j * .2, 5.6), anim: "up", outAnim: "fade" }))),
          ...["A", "B", "C"].flatMap((k, i) => { const x = 70 + i * 320, s = 2.2 + i * .35; return [shp({ w: X(300), h: X(700), r: .1, ax: "left", x: X(x), y: Y(1070), fill: "#ffffff", hard: { x: 0, y: 20, c: R.panel }, ...span(s, 5.6), anim: "up", outAnim: "fade" }),
            img({ url: ph(i), w: X(260), h: X(520), fit: "contain", ax: "left", x: X(x + 20), y: Y(1020), ...span(s, 5.6), anim: "up", loop: "bob", outAnim: "fade", edit: true, editLabel: "Option " + k }),
            T({ text: k, size: 56, weight: 900, italic: true, color: "#ffffff", bg: R.panel, pill: true, x: X(x + 150), y: Y(1350), ...span(s, 5.6), anim: "pop", outAnim: "fade" })]; }),
          T(L0({ text: I.lang === "es" ? "A, B o C" : "A, B or C", size: 150, weight: 900, italic: true, color: R.panel, x: X(80), y: Y(420), ...span(5.6, 10.2), anim: "pop" })),
          T(L0({ text: C.vote, edit: true, editLabel: "Vote line", max: 40, font: "body", weight: 700, size: 54, color: R.panel, x: X(80), y: Y(590), ...span(6, 10.2), anim: "up" })),
          ...["A", "B", "C"].flatMap((k, j) => [shp({ w: X(920), h: X(120), r: .4, ax: "left", x: X(80), y: Y(800 + j * 150), fill: "#ffffff", hard: { x: 0, y: 12, c: R.panel }, ...span(6.4, 10.2), anim: "up" }),
            T({ text: k, size: 44, weight: 900, italic: true, color: "#ffffff", bg: R.panel, pill: true, x: X(150), y: Y(800 + j * 150), ...span(6.4, 10.2), anim: "up" }),
            shp({ w: X(700 * [.62, .48, .3][j]), h: X(22), r: 1, ax: "left", x: X(230), y: Y(800 + j * 150), fill: R.panel, ...span(6.8 + j * .2, 10.2), anim: "grow", din: 1.2 })]),
          T(L0({ text: C.read, edit: true, editLabel: "Small line", max: 60, font: "body", weight: 600, size: 30, color: R.panel, opacity: .7, x: X(80), y: Y(1250), ...span(7.6, 10.2), anim: "fade" }))] }) },
      { n: "Offer", d: "The offer slammed in, the product, the button.", make: () => ({ clips: [base(8)],
        layers: [frame(8), ...stripe(8), logoTop(8), word("-20%", .3, 8, 560, 260, R.hi, "The offer", "stamp"), word(C.soon.toUpperCase(), .7, 8, 760, 90, tx, "Line under the offer"),
          { ...product(ph(0), 1.2, 8, "Product"), y: Y(1180), w: X(640), h: X(640) }, pill(C.write, 2, 8, 1460, R.hi, loud ? R.bg : R.white, "Button", 44)].map((l) => ({ ...l, outAnim: "none" })) }) },
      { n: "Question", d: "A friendly question in big italics, the logo, and an invitation to answer.", make: () => ({ clips: [base(7)],
        layers: [frame(7), ...stripe(7), logoTop(7), T(L0({ text: I.sounds.find((s) => /\?/.test(s)) || C.ask, edit: true, editLabel: "The question", max: 80, italic: true, weight: 900, size: 120, lh: 1.02, maxW: .84, color: R.hi, x: X(90), y: Y(860), ...span(.5, 7), anim: "words" })),
          pill(C.vote, 2.6, 7, 1300, R.hi, loud ? R.bg : R.white, "Invitation", 44)] }) }]; }

  const KITS = { kinetic, literary, horizon, pop };
  const NAMES = { kinetic: "Kinetic — stamped words, frames, stickers", literary: "Literary — slow photos, italic serif, chapters", horizon: "Horizon — night colour, wide capitals, gold rules", pop: "Pop — loud colour, slanted words, products, polls" };
  window.cbMotionKits = function (I) { const kit = KITS[I.motion] ? I.motion : guessKit(I), R = roles(I, kit), C = COPY[I.lang] || COPY.en; return { kit, templates: KITS[kit](I, R, C) }; };
  /* everything a kit needs from a brand doc and its client */
  window.cbKitInfo = function (b, client) { b = b || {}; const g = b.guide || {}, v = g.voice || {}, txt = [v.intro, g.tagline, ...(v.sounds || [])].join(" ");
    const es = /[ñ¿¡]|\b(el|la|los|las|que|una|del|para|con|tu)\b/i.test(txt) && !/\b(the|and|your|with)\b/i.test(txt);
    const colors = ((g.colors || b.colors || []).map((c) => c.hex)).filter((h) => /^#[0-9a-f]{6}$/i.test(h || "")).map((h) => h.toLowerCase());
    const fl = (g.type || []).length ? g.type : b.fonts || [], fonts = fl.map((f) => f.name).filter(Boolean);
    const logos = (g.logos || []).filter((l) => l.url), lumOf = (h) => /^#[0-9a-f]{6}$/i.test(h || "") ? lum(h) : .9;
    const logoOn = (bg, mark) => { const L = logos.filter((l) => !mark || /mark|monogram|isotipo|símbolo/i.test(l.name || "")); const pool = L.length ? L : logos; if (!pool.length) return b.logo || (client || {}).avatar || ""; const t0 = lumOf(bg); return [...pool].sort((a, c) => Math.abs(lumOf(a.bg) - t0) - Math.abs(lumOf(c.bg) - t0))[0].url; };
    const photos = [...((g.photo || {}).samples || []), ...(b.files || []).filter((f) => /^image/.test(f.type || "") && !f.logo && f.cat !== "Logos").map((f) => f.url)];
    return { name: (client || {}).client || b.name || "", tag: g.tagline || "", lang: b.lang || (es ? "es" : "en"), sounds: v.sounds || [], fonts: fonts.length ? fonts : ["Archivo Black", "Inter"], colors, logoOn, photos, motion: b.motion, motionBg: b.motionBg }; };
  window.cbMotionKitNames = NAMES; window.cbGuessKit = guessKit;
})();
