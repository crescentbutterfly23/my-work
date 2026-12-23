/* The brand kit: one description of a brand, shown twice. brand.html shows it as a page, deck.js as a 16:9 presentation.
   cbKit.build(brand, name) → { cover, groups:[{ id, num, title, panels:[{ id, nav, title, lead, body, kind }] }] }
   Every panel is small enough for one slide. Sizes are in units (--u): 1px on the page, larger in the presentation.
   Nothing here belongs to one client: colours, words and pictures come from brand.guide; spacing, corners, shadows,
   borders and components come from the shape of the brand (cbKit.theme).

   guide fields: lang, tagline, intro, story[], values[{t,d}], sections[], cover{url,kind:'cut'|'photo'},
   logos[{name,url,bg,use}], logoRules[], logoNever[], colors[{name,hex,role}], colorNote,
   usage[{name,hex,hexes[],pct,use}], usageNote, usageDo[], usageDont[], proposed[section ids], proposedNote,
   type[{name,role,use,sample,weight,style}], scale[{role,family,size}], photo{intro,principles,do,dont,note},
   photoStyles[{name,text,images[],tips[]}], mood{text,images[],words[]}, illus{text,items[{name,url,bg,fill}]},
   mockups[{name,url,text,concept}], voice{intro,traits,sounds,avoid}, downloads[{name,url}],
   ui{primary,secondary,tag,card{title,text,image},field,fieldHint,notice,price,priceNote}, tokens{accent,accentText,accentDark,dark,button,buttonInk,space[]} */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HEX = /^#[0-9a-f]{6}$/i;
  const full = (h) => { h = String(h || ''); return /^#[0-9a-f]{3}$/i.test(h) ? '#' + h.slice(1).replace(/./g, '$&$&') : h; };
  const rgb = (h) => { h = full(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); };
  const cmyk = (h) => { const [r, g, b] = rgb(h).map((v) => v / 255), k = 1 - Math.max(r, g, b); if (k >= 1) return '0 0 0 100'; return [r, g, b].map((v) => Math.round((1 - v - k) / (1 - k) * 100)).concat(Math.round(k * 100)).join(' '); };
  const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  const sat = (h) => { const c = rgb(h); return Math.max(...c) - Math.min(...c); };
  const onDark = (h) => lum(h) < .3;

  const L = {
    es: { story: 'La marca', logos: 'Logotipo', colors: 'Color', type: 'Tipografía', photo: 'Fotografía', voice: 'Voz', dl: 'Descargas', never: 'Nunca', is: 'Sí es', isnt: 'No es', do: 'Buscamos', dont: 'Evitamos', sounds: 'Suena así', avoid: 'Evitamos', scale: 'Escala', download: 'Descargar', guide: 'Guía de marca', values: 'Valores', rules: 'Siempre', making: 'Preparando tu presentación…', pdf: 'Descargar PDF', share: 'Compartir', copy: 'Toca un código para copiarlo.', shared: 'Colores y tipografías copiados. Para la guía completa, usa Descargar PDF.', copied: 'Copiado', menu: 'Secciones',
      system: 'Sistema', image: 'Imagen', use: 'En uso', files: 'Archivos', overview: 'La marca', usage: 'Uso del color', spacing: 'Espaciado', corners: 'Esquinas', shadows: 'Sombras', borders: 'Bordes', comps: 'Componentes', illus: 'Ilustraciones', photoStyles: 'Estilos de foto', mood: 'Mood board', mockups: 'Mockups',
      contents: 'Qué hay *aquí*', T: { who: 'Quiénes *somos*', values: 'Lo que nos *guía*', logo: 'El *logotipo*', versions: 'Qué versión *usar*', space: 'Espacio y *tamaño*', never: 'Esto *no*', palette: 'Nuestros *colores*', usage: 'Cuánto de *cada uno*', pairs: 'Qué se lee *bien*', colorDo: 'Color, *sí y no*', type: 'Nuestras *letras*', scale: 'Tamaños que *funcionan*', spacing: 'Aire *entre piezas*', corners: 'Cómo terminan *las esquinas*', shadows: 'Cuánta *sombra*', borders: 'Líneas y *bordes*', comps: 'Piezas *listas*', comps2: 'Más *piezas*', illus: 'Dibujos *propios*', photo: 'Cómo miramos *la foto*', mood: 'El *ambiente*', mock: 'La marca *en la calle*', voice: 'Cómo *hablamos*', say: 'Así *sí*, así *no*', files: 'Qué archivo *uso*' },
      concept: 'Concepto', proposed: 'Propuesta', proposedNote: 'Estos porcentajes son una propuesta del estudio. Dinos qué cambiar.', any: 'Todo texto', big: 'Solo titulares', no: 'No usar', on: 'sobre', pairsLead: 'El contraste se calcula con la norma WCAG. Desde 4.5 sirve para cualquier texto; entre 3 y 4.5, solo para titulares grandes.', spaceLead: 'Deja este margen libre por los cuatro lados. Nada entra ahí: ni texto, ni bordes, ni otra marca.', min: 'mínimo', actual: 'Así se ve al reducirlo',
      bad: ['Estirarlo', 'Girarlo', 'Cambiarle el color', 'Aclararlo', 'Ponerle sombra', 'Ponerlo sobre una foto recargada'],
      sysLead: { spacing: 'Una sola escala para márgenes, separaciones y rellenos. Si dudas, elige el paso mayor.', comps: 'Las piezas que se repiten en la web, la app y las publicaciones. Cada una tiene su momento.', comps2: 'Se combinan entre sí sin cambiar colores, esquinas ni sombras.' },
      sp: ['Entre icono y texto', 'Entre líneas de un mismo bloque', 'Dentro de tarjetas y botones', 'Entre tarjetas', 'Entre bloques', 'Entre secciones'],
      cor: { cut: 'Papel cortado: todo termina en esquina recta.', hair: 'Líneas rectas, sin redondear. La precisión se nota en el borde.', round: 'Redondas y amables, como un botón que invita a tocar.', serif: 'Casi rectas, con un suavizado mínimo.', soft: 'Suaves y constantes.' },
      coru: ['Campos y etiquetas', 'Botones', 'Tarjetas y fotos'], pill: 'Etiquetas y avisos', square: 'Siempre recta',
      sh: { cut: 'Sombra dura, sin difuminar, siempre abajo a la derecha.', hair: 'Casi ninguna. La profundidad la dan las líneas finas y el aire.', round: 'Difuminada y con un toque del color principal.', serif: 'Amplia y tenue, como luz de ventana.', soft: 'Ligera y difuminada.' },
      shu: ['En reposo: etiquetas y botones', 'Tarjetas', 'Lo que flota: menús y avisos'], shn: ['Baja', 'Media', 'Alta'],
      bo: { cut: 'Contorno grueso, como tinta. El grosor crece con el tamaño de la pieza.', hair: 'Una línea fina basta. El acento separa, la tinta encierra.', round: 'Pocas líneas: el color y la forma hacen el trabajo.', serif: 'Una línea fina y cálida, nunca dos juntas.', soft: 'Finos y discretos.' },
      bou: ['Separar y encerrar', 'Botón secundario y campos', 'Destacar una sola pieza'],
      c: { primary: ['Botón principal', 'Una sola acción por pantalla: la que más importa.'], secondary: ['Botón secundario', 'La alternativa. Nunca compite con el principal.'], accent: ['Botón de acento', 'Para una campaña o una novedad, no para todo.'], tag: ['Etiqueta', 'Una o dos palabras para clasificar.'], field: ['Campo', 'El nombre del campo siempre visible, arriba.'], notice: ['Aviso', 'Una frase que confirma o explica qué sigue.'], card: ['Tarjeta', 'Una foto, un título y una acción. Nada más.'], price: ['Precio', 'El número manda; la moneda y la presentación, siempre al lado.'], quote: ['Cita', 'Una frase corta con la voz de la marca.'], list: ['Lista', 'Hasta cuatro puntos. Si hay más, divide.'] },
      ui: { primary: 'Escríbenos', secondary: 'Ver más', tag: 'Nuevo', field: 'Nombre', fieldHint: 'Escribe tu nombre', notice: 'Recibimos tu mensaje. Te respondemos hoy.', card: { title: 'Título corto', text: 'Una frase que explica por qué importa.' } },
      dlLead: 'Descarga lo que necesites. Para imprimir en grande, pide el archivo vectorial.', tokens: 'Variables para la web', tokensD: 'Colores, letras, espacios, esquinas y sombras en un archivo CSS, listo para quien programe.', pdfD: 'Toda esta guía como presentación, para imprenta y colaboradores.', file: 'Archivo', where: 'Dónde se usa', kitAt: 'Los archivos se descargan en', styleN: 'Estilo', traits: 'Nuestra voz', alphabet: 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ abcdefghijklmnñopqrstuvwxyz 0123456789 ¿? ¡!' },
    en: { story: 'The brand', logos: 'Logo', colors: 'Colour', type: 'Typography', photo: 'Photography', voice: 'Voice', dl: 'Downloads', never: 'Never', is: 'It is', isnt: 'It is not', do: 'Do', dont: 'Don’t', sounds: 'Sounds like', avoid: 'Avoid', scale: 'Type scale', download: 'Download', guide: 'Brand guide', values: 'Values', rules: 'Always', making: 'Making your presentation…', pdf: 'Download PDF', share: 'Share', copy: 'Tap a code to copy it.', shared: 'Colors and fonts copied. For the full guide, use Download PDF.', copied: 'Copied', menu: 'Sections',
      system: 'System', image: 'Image', use: 'In use', files: 'Files', overview: 'Overview', usage: 'Colour usage', spacing: 'Spacing', corners: 'Corners', shadows: 'Shadows', borders: 'Borders', comps: 'Components', illus: 'Illustrations', photoStyles: 'Photo styles', mood: 'Mood board', mockups: 'Mockups',
      contents: 'What’s *inside*', T: { who: 'Who *we are*', values: 'What we *stand for*', logo: 'The *logo*', versions: 'Which version *to use*', space: 'Room and *size*', never: 'Please *don’t*', palette: 'Our *colours*', usage: 'How much *of each*', pairs: 'What people *can read*', colorDo: 'Colour, *yes and no*', type: 'Our *typefaces*', scale: 'Sizes that *work together*', spacing: 'Room *between things*', corners: 'How *corners end*', shadows: 'How much *shadow*', borders: 'Lines and *borders*', comps: 'Ready-made *pieces*', comps2: 'More *pieces*', illus: 'Our own *drawings*', photo: 'How we *see a photo*', mood: 'The *mood*', mock: 'Out *in the world*', voice: 'How we *talk*', say: 'Say *this*, not *that*', files: 'Which file *do I need*' },
      concept: 'Concept', proposed: 'Proposed', proposedNote: 'These percentages are a proposal from the studio. Tell us what to change.', any: 'Any text', big: 'Headlines only', no: 'Don’t use', on: 'on', pairsLead: 'Contrast is measured with the WCAG standard. From 4.5 it works for any text; between 3 and 4.5, only for large headlines.', spaceLead: 'Keep this margin clear on all four sides. Nothing enters it: no text, no edges, no other logo.', min: 'smallest', actual: 'How it holds up when it shrinks',
      bad: ['Stretch it', 'Tilt it', 'Recolour it', 'Fade it', 'Add a shadow', 'Put it on a busy photo'],
      sysLead: { spacing: 'One scale for margins, gaps and padding. When in doubt, take the larger step.', comps: 'The pieces that repeat across the website, posts and print. Each one has its moment.', comps2: 'They combine without changing colours, corners or shadows.' },
      sp: ['Between an icon and its text', 'Between lines of one block', 'Inside cards and buttons', 'Between cards', 'Between blocks', 'Between sections'],
      cor: { cut: 'Cut paper: everything ends in a square corner.', hair: 'Straight lines, never rounded. Precision shows at the edge.', round: 'Round and friendly, like a button asking to be tapped.', serif: 'Nearly square, with the slightest softening.', soft: 'Soft and consistent.' },
      coru: ['Fields and tags', 'Buttons', 'Cards and photos'], pill: 'Tags and notices', square: 'Always square',
      sh: { cut: 'A hard shadow, never blurred, always down and to the right.', hair: 'Almost none. Fine lines and air give the depth.', round: 'Blurred, with a hint of the main colour.', serif: 'Wide and faint, like light from a window.', soft: 'Light and blurred.' },
      shu: ['At rest: tags and buttons', 'Cards', 'What floats: menus and notices'], shn: ['Low', 'Medium', 'High'],
      bo: { cut: 'A thick outline, like ink. It gets heavier as the piece gets bigger.', hair: 'One fine line is enough. The accent separates, the ink encloses.', round: 'Few lines: colour and shape do the work.', serif: 'One fine, warm line, never two together.', soft: 'Fine and quiet.' },
      bou: ['Separate and enclose', 'Secondary button and fields', 'Highlight one single piece'],
      c: { primary: ['Primary button', 'One action per screen: the one that matters most.'], secondary: ['Secondary button', 'The alternative. It never competes with the primary.'], accent: ['Accent button', 'For a campaign or something new, not for everything.'], tag: ['Tag', 'One or two words that classify.'], field: ['Field', 'The field’s name always visible, on top.'], notice: ['Notice', 'One sentence that confirms or explains what comes next.'], card: ['Card', 'One photo, one title, one action. Nothing else.'], price: ['Price', 'The number leads; currency and size sit beside it.'], quote: ['Quote', 'One short line in the brand’s voice.'], list: ['List', 'Up to four points. If there are more, split it.'] },
      ui: { primary: 'Get in touch', secondary: 'See more', tag: 'New', field: 'Name', fieldHint: 'Type your name', notice: 'We got your message. You will hear from us today.', card: { title: 'A short title', text: 'One sentence that says why it matters.' } },
      dlLead: 'Take what you need. For large print, ask for the vector file.', tokens: 'Variables for the web', tokensD: 'Colours, type, spacing, corners and shadows in one CSS file, ready for whoever builds the site.', pdfD: 'This whole guide as a presentation, for printers and partners.', file: 'File', where: 'Where it goes', kitAt: 'Download the files at', styleN: 'Style', traits: 'Our voice', alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 ?!&' },
  };
  const lang = (g) => { const t = L[(g || {}).lang] || L.en; return t; };

  /* a client without a guide still gets a presentation, made from the colours, fonts and logo in the brand record */
  const guideOf = (b) => { if (b.guide) return b.guide; const P = (b.colors || []).map((c) => ({ ...c, hex: full(c.hex) })).filter((c) => HEX.test(c.hex)), f = (b.fonts || []).filter((x) => x.name);
    const light = P.slice().sort((x, y) => lum(y.hex) - lum(x.hex))[0];
    return { lang: 'en', tagline: b.name || '', colors: P, type: f.map((x) => ({ name: x.name, role: x.use || '' })), logos: b.logo ? [{ name: 'Logo', url: b.logo, bg: light && lum(light.hex) > .6 ? light.hex : '#ffffff' }] : [] }; };

  /* ---------- the shape of the brand: everything that isn't a colour, a word or a picture */
  function theme(g) {
    const k = g.tokens || {}, cs = [...new Set((g.colors || []).map((c) => full(c.hex)).filter((h) => HEX.test(h)))];
    const paper = cs.filter((h) => lum(h) > .72).sort((a, b) => lum(b) - lum(a))[0] || '#ffffff', ink = k.ink || cs.filter((h) => contrast(h, paper) >= 7).sort((a, b) => lum(a) - lum(b))[0] || '#161616';
    const rest = cs.filter((h) => h !== ink), by = (bg, min) => rest.filter((h) => contrast(h, bg) >= min).sort((a, b) => sat(b) - sat(a))[0];
    const accent = k.accent || by(paper, 3) || ink, accentText = k.accentText || (contrast(accent, paper) >= 4.5 ? accent : by(paper, 4.5)) || ink;
    const dl = (g.logos || []).find((l) => HEX.test(full(l.bg)) && lum(full(l.bg)) < .12), dark = k.dark || (dl ? full(dl.bg) : (cs.slice().sort((a, b) => lum(a) - lum(b))[0] || '#161616'));
    const onD = contrast('#ffffff', dark) > contrast(paper, dark) && lum(paper) < .75 ? '#ffffff' : paper, accentDark = k.accentDark || cs.filter((h) => h !== dark && contrast(h, dark) >= 3).sort((a, b) => sat(b) - sat(a))[0] || onD;
    const head = ((g.type || [])[0] || {}).name || 'Georgia', body = ((g.type || [])[1] || (g.type || [])[0] || {}).name || 'Inter';
    const button = k.button || [accentText, ink].find((h) => contrast(h, '#ffffff') >= 4.5) || ink, buttonInk = k.buttonInk || (contrast(button, '#ffffff') >= 4.5 ? '#ffffff' : ink);
    const a = (h, o) => `rgba(${rgb(h).join(',')},${o})`;
    const base = { paper, ink, accent, accentText, accentDark, dark, onDark: onD, button, buttonInk, head, body, card: '#ffffff', line: a(ink, .16) };
    const shapes = {
      cut: { r: [0, 0, 0], pill: 0, sh: [`3px 3px 0 ${ink}`, `6px 6px 0 ${ink}`, `10px 10px 0 ${ink}`], bw: [2, 3, 4], bc: [ink, ink, accent], hw: 400, hs: 'normal', cs: 'uppercase', ls: '-.03em', hz: .84, space: [8, 16, 24, 40, 64, 96], line: ink, cb: 3, ct: 0 },
      hair: { r: [0, 0, 0], pill: 0, sh: ['none', `0 1px 0 ${a(ink, .3)}`, `0 24px 48px -28px ${a(ink, .45)}`], bw: [1, 1, 1], bc: [a(ink, .22), ink, accentDark], hw: 500, hs: 'normal', cs: 'uppercase', ls: '.08em', hz: .74, space: [8, 16, 32, 48, 80, 128], card: 'transparent', cb: 1, ct: 0 },
      round: { r: [12, 16, 22], pill: 999, sh: [`0 2px 6px ${a(ink, .12)}`, `0 10px 28px -8px ${a(ink, .24)}`, `0 24px 56px -14px ${a(ink, .36)}`], bw: [1, 2, 6], bc: [a(ink, .16), ink, accentDark], hw: 900, hs: 'italic', cs: 'uppercase', ls: '-.01em', hz: .86, space: [8, 16, 24, 36, 56, 88], cb: 0, ct: 6 },
      serif: { r: [2, 2, 4], pill: 2, sh: [`0 1px 3px ${a(ink, .1)}`, `0 12px 32px -14px ${a(ink, .22)}`, `0 32px 64px -24px ${a(ink, .3)}`], bw: [1, 1, 2], bc: [a(ink, .18), ink, accent], hw: 500, hs: 'normal', cs: 'none', ls: '0', hz: 1.04, space: [8, 16, 24, 48, 72, 112], cb: 1, ct: 0 },
      soft: { r: [8, 12, 14], pill: 999, sh: [`0 1px 3px ${a(ink, .12)}`, `0 8px 24px -8px ${a(ink, .2)}`, `0 24px 48px -16px ${a(ink, .3)}`], bw: [1, 1, 2], bc: [a(ink, .18), ink, accent], hw: 600, hs: 'normal', cs: 'none', ls: '-.01em', hz: .94, space: [8, 16, 24, 40, 64, 96], cb: 1, ct: 0 },
    };
    const shape = /Archivo Black/.test(head) ? 'cut' : /Cinzel/.test(head) ? 'hair' : /Rubik/.test(head) ? 'round' : /Bodoni|Cormorant|Garamond|Playfair/.test(head) ? 'serif' : 'soft';
    const th = { ...base, ...shapes[shape], shape }; if ((k.space || []).length) th.space = k.space;
    return th;
  }
  const px = (n) => `calc(var(--u)*${n})`;
  const scaleSh = (s) => s.replace(/(-?\d+)px/g, (m, n) => px(n)).replace(/(^|\s)0(?=\s)/g, '$10px');
  const vars = (g) => { const T = theme(g); return Object.entries({ paper: T.paper, ink: T.ink, accent: T.accent, act: T.accentText, acd: T.accentDark, dark: T.dark, ond: T.onDark, btn: T.button, btni: T.buttonInk, card: T.card, line: T.line, soft: `color-mix(in srgb, ${T.ink} 6%, ${T.paper})`, mute: `color-mix(in srgb, ${T.ink} 74%, ${T.paper})`,
    head: `'${T.head}',Georgia,serif`, body: `'${T.body}',Inter,system-ui,sans-serif`, hw: T.hw, hs: T.hs, case: T.cs, ls: T.ls, hz: T.hz, r1: px(T.r[0]), r2: px(T.r[1]), r: px(T.r[2]), pill: px(T.pill), sh1: scaleSh(T.sh[0]), sh2: scaleSh(T.sh[1]), sh3: scaleSh(T.sh[2]), b1: `${px(T.bw[0])} solid ${T.bc[0]}`, b2: `${px(T.bw[1])} solid ${T.bc[1]}`, b3: `${px(T.bw[2])} solid ${T.bc[2]}`, cb: px(T.cb), ct: px(T.ct) }).map(([k, v]) => `--k-${k}:${v}`).join(';'); };

  /* which colours can be read on which: from the numbers, never from memory */
  function pairs(g) {
    const names = new Map(), add = (n, h) => { h = full(h); if (HEX.test(h) && !names.has(h.toUpperCase())) names.set(h.toUpperCase(), n); };
    (g.colors || []).forEach((c) => add(c.name, c.hex)); (g.usage || []).filter((u) => !(u.hexes || []).length).forEach((u) => add(u.name, u.hex));
    const cs = [...names.keys()], main = new Set((g.usage || []).flatMap((u) => u.hexes || [u.hex]).map((h) => full(h).toUpperCase())), all = [];
    cs.forEach((bg) => cs.forEach((fg) => { if (bg !== fg) all.push({ bg, fg, bn: names.get(bg), fn: names.get(fg), v: contrast(bg, fg), m: (main.size ? main.has(bg) + main.has(fg) : 2) }); }));
    const pick = (list, n, per) => { const out = [], cnt = {}; for (const p of list) { if (out.length >= n) break; if ((cnt[p.bg] || 0) >= per || out.some((o) => o.bg === p.fg && o.fg === p.bg && per === 1)) continue; cnt[p.bg] = (cnt[p.bg] || 0) + 1; out.push(p); } return out; };
    const good = pick(all.filter((p) => p.v >= 4.5).sort((a, b) => b.m - a.m || sat(b.fg) + sat(b.bg) - sat(a.fg) - sat(a.bg) || b.v - a.v), 6, 2), big = pick(all.filter((p) => p.v >= 3 && p.v < 4.5).sort((a, b) => b.m - a.m || sat(b.fg) - sat(a.fg)), 2, 1), bad = pick(all.filter((p) => p.v < 3).sort((a, b) => b.m - a.m || sat(b.fg) - sat(a.fg)), 12 - good.length - big.length, 2);
    for (let n = (good.length + big.length + bad.length) % 4; n && good.length + big.length + bad.length > 4 && bad.length > 1; n--) bad.pop(); // full rows of four
    return { good, big, bad };
  }

  /* the same system as CSS variables, for whoever builds the website */
  function tokensCss(b, nm) {
    const g = guideOf(b), T = theme(g), slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const l = [`/* ${String(nm).replace(/\*\//g, '')} */`, ':root {']; (g.colors || []).forEach((c) => l.push(`  --color-${slug(c.name)}: ${full(c.hex)};`));
    l.push(`  --font-head: "${T.head}", serif;`, `  --font-body: "${T.body}", sans-serif;`); T.space.forEach((s, i) => l.push(`  --space-${i + 1}: ${s}px;`)); T.r.forEach((r, i) => l.push(`  --radius-${i + 1}: ${r}px;`));
    T.sh.forEach((s, i) => l.push(`  --shadow-${i + 1}: ${s};`)); T.bw.forEach((w, i) => l.push(`  --border-${i + 1}: ${w}px solid ${T.bc[i]};`)); return l.concat('}', '').join('\n');
  }

  /* "Convertir memorias en *fragancias*": the marked words, or the last ones, take the accent */
  const small = /^(a|al|de|del|el|la|los|las|en|un|una|y|o|the|an|of|to|in|on|and|your|our)$/i;
  const mark = (s) => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const tail = (s) => { if (/\*/.test(s)) return mark(s); const w = String(s || '').trim().split(/\s+/); if (w.length < 2) return esc(s); let i = w.length - 1; while (i > 1 && small.test(w[i - 1])) i--; return esc(w.slice(0, i).join(' ')) + ' <em>' + esc(w.slice(i).join(' ')) + '</em>'; };
  const plain = (s) => String(s).replace(/\*/g, '');
  const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

  function build(b, nm, opt = {}) {
    const g = guideOf(b), t = lang(g), T = theme(g), deck = !!opt.deck, ty = g.type || [], ph = g.photo || {}, vo = g.voice || {}, ui = { ...t.ui, ...(g.ui || {}) };
    ui.card = { ...t.ui.card, ...((g.ui || {}).card || {}) };
    const im = (u, alt = '', w = 0, cls = '') => `<img${cls ? ` class="${cls}"` : ''} src="${esc(u)}"${w ? ` data-w="${w}"` : ''} alt="${esc(alt)}"${deck ? '' : ' loading="lazy"'}>`;
    const li = (a, cls) => (a || []).length ? `<ul class="${cls}">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '', grid = (n, m, html, cls = '') => `<div class="g ${cls}" style="--c:${n};--m:${m}">${html}</div>`;
    const card = (v, i) => `<div class="card">${i != null ? `<i class="pin">${i + 1}</i>` : ''}<b>${esc(v.t)}</b>${v.d ? `<p>${esc(v.d)}</p>` : ''}</div>`, notes = (a) => `<ol class="notes">${(a || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
    const two = (h1, a, h2, z) => grid(2, 280, `<div class="card yes"><h3>${esc(h1)}</h3>${li(a, 'yes')}</div>` + ((z || []).length ? `<div class="card not"><h3>${esc(h2)}</h3>${li(z, 'no')}</div>` : ''));
    const prop = (id) => (g.proposed || []).includes(id) ? `<p class="prop"><b>${t.proposed}</b> ${esc(g.proposedNote || t.proposedNote)}</p>` : '';
    const G = [], group = (id, title) => { const x = { id, title, panels: [] }; G.push(x); return (p) => { if (p) x.panels.push(p); }; };
    const logos = (g.logos || []).filter((l) => l.url), L0 = logos[0], dark = logos.find((l) => full(l.bg).toUpperCase() === T.dark.toUpperCase()) || logos.find((l) => HEX.test(full(l.bg)) && lum(full(l.bg)) < .12);
    let add;

    /* the brand */
    add = group('g-story', t.story);
    if ((g.story || []).length || g.intro) { const st = g.story || [];
      add({ id: 'overview', nav: t.overview, title: t.T.who, body: `<div class="who"><p class="big">${esc(st[0] || g.intro)}</p>${st.slice(1).map((p) => `<p class="txt">${esc(p)}</p>`).join('')}</div>` }); }
    if ((g.values || []).length) add({ id: 'values', title: t.T.values, body: grid(Math.min(4, g.values.length), 210, g.values.map((v, i) => card(v, i)).join('')) });
    (g.sections || []).forEach((s, i) => { let x = '';
      if ((s.items || []).length) x += grid(Math.min(4, s.items.length), 210, s.items.map((v) => card(v)).join(''));
      if (s.pairs) x += two((s.labels || [])[0] || t.is, s.pairs[0], (s.labels || [])[1] || t.isnt, s.pairs[1]);
      if (s.poem) x += `<p class="poem${s.poem.split('\n').length > 8 ? ' cols' : ''}">${esc(s.poem).replace(/\n/g, '<br>')}</p>`;
      if ((s.images || []).length) x += grid(Math.min(4, s.images.length), 200, s.images.slice(0, deck ? 4 : 99).map((u) => im(u, '', 900)).join(''), 'pics');
      add({ id: 'extra-' + i, title: esc(s.title), lead: s.text, body: x }); });

    /* logo */
    add = group('g-logos', t.logos);
    if (L0) {
      add({ id: 'logo', nav: t.logos, title: t.T.logo, body: `<div class="split"><div class="lgbig" style="background:${esc(L0.bg || '#f6f6f5')}">${im(L0.url, nm + ' logo', 1400)}</div><div><h3>${t.rules}</h3>${notes(g.logoRules)}</div></div>` });
      const cells = logos.map((l) => `<figure class="lg"><div class="im" style="background:${esc(l.bg || '#f6f6f5')}">${im(l.url, l.name, 700)}</div><figcaption><span><b>${esc(l.name)}</b>${l.use ? `<small>${esc(l.use)}</small>` : ''}</span>${deck ? '' : `<a class="dlk" href="${esc(l.url)}" download="${esc(nm + ' ' + l.name + (String(l.url).match(/\.\w+$/) || ['.png'])[0])}" aria-label="${esc(t.download + ': ' + l.name)}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 4v11m0 0l-5-5m5 5l5-5M5 20h14"/></svg></a>`}</figcaption></figure>`);
      if (logos.length > 1) (deck ? chunk(cells, 8) : [cells]).forEach((c, i) => add({ id: 'versions' + (i || ''), title: t.T.versions, body: grid(c.length > 6 ? 4 : c.length > 4 ? 3 : c.length, 210, c.join(''), c.length > 4 ? 'lgs r2' : 'lgs') }));
      const bg = esc(L0.bg || '#f6f6f5'), ph0 = ((g.photoStyles || [])[0] || {}).images || ph.samples || (g.mood || {}).images || [], mh = g.logoMin || 24;
      add({ id: 'space', title: t.T.space, lead: t.spaceLead, body: `<div class="split"><div class="clear" style="background:${bg};--ci:${onDark(L0.bg || '#fff') ? '#fff' : '#000'}"><span>${im(L0.url, '', 1000)}</span></div><div class="mins"><h3>${t.actual}</h3>${[4, 2, 1].map((k) => `<div><span class="mi" style="background:${bg}"><img src="${esc(L0.url)}" alt="" style="height:${px(mh * k)}"></span><code>${mh * k} px${k === 1 ? ' · ' + t.min : ''}</code></div>`).join('')}</div></div>` });
      const lo = im(L0.url, '', 500), mk = `--m0:url(${esc(L0.url).replace(/[()]/g, '')})`;
      const bad = [`<div class="im" style="background:${bg}"><span style="transform:scale(1.25,.5)">${lo}</span></div>`, `<div class="im" style="background:${bg}"><span style="transform:rotate(-16deg)">${lo}</span></div>`, `<div class="im" style="background:${bg}"><span class="mask" style="${mk}">${lo}</span></div>`, `<div class="im" style="background:${bg}"><span style="opacity:.22">${lo}</span></div>`, `<div class="im" style="background:${bg}"><span style="filter:drop-shadow(${px(5)} ${px(7)} ${px(4)} rgba(0,0,0,.55))">${lo}</span></div>`];
      if (ph0[0]) bad.push(`<div class="im"><img class="fill" src="${esc(ph0[0])}" data-w="700" alt="">${lo}</div>`);
      add({ id: 'never', title: t.T.never, body: `<div class="split wide"><div class="g bads" style="--c:3;--m:150">${bad.map((x, i) => `<figure>${x}<figcaption>${t.bad[i]}</figcaption></figure>`).join('')}</div>${(g.logoNever || []).length ? `<div><h3>${t.never}</h3>${li(g.logoNever, 'no')}</div>` : ''}</div>` });
    }

    /* colour */
    add = group('g-colors', t.colors);
    const cs = (g.colors || []).map((c) => ({ ...c, hex: full(c.hex) })).filter((c) => HEX.test(c.hex)), on = (h) => contrast(h, '#ffffff') >= contrast(h, '#111111') ? '#ffffff' : '#111111';
    const cp = (label, v, val) => deck ? `<span>${label} ${v}</span>` : `<button type="button" data-copy="${val || v}">${label} ${v}</button>`;
    if (cs.length) add({ id: 'colors', nav: t.colors, title: t.T.palette, lead: g.colorNote, body: `<div class="sws${cs.length > 5 ? ' r2' : ''}" style="--c:${cs.length > 5 ? Math.ceil(cs.length / 2) : cs.length}">${cs.map((k) => `<div class="sw" style="background:${k.hex};color:${on(k.hex)}"><div><b>${esc(k.name || '')}</b>${k.role ? `<p>${esc(k.role)}</p>` : ''}</div><code>${cp('HEX', k.hex.toUpperCase())}${cp('RGB', rgb(k.hex).join(' '), rgb(k.hex).join(', '))}${cp('CMYK', cmyk(k.hex))}</code></div>`).join('')}</div>${deck ? '' : `<p class="fine">${t.copy}</p>`}` });
    const us = (g.usage || []).filter((u) => u.pct > 0);
    if (us.length) { const hx = (u) => (u.hexes && u.hexes.length ? u.hexes : [u.hex]).map(full);
      add({ id: 'usage', nav: t.usage, title: t.T.usage, lead: g.usageNote, body: `${prop('usage')}<div class="bar" role="img" aria-label="${esc(us.map((u) => u.name + ' ' + u.pct + '%').join(', '))}">${us.map((u) => `<div style="flex:${u.pct}">${hx(u).map((h) => `<i style="background:${h}"></i>`).join('')}${u.pct >= 9 ? `<b${u.pct < 18 ? ' class="nar"' : ''} style="color:${on(hx(u).slice(-1)[0])}">${u.pct}%</b>` : ''}</div>`).join('')}</div><div class="leg" style="--c:${us.length}">${us.map((u) => `<div><span class="dots">${hx(u).map((h) => `<i style="background:${h}"></i>`).join('')}</span><b class="pct">${u.pct}%</b><b>${esc(u.name)}</b>${u.use ? `<p>${esc(u.use)}</p>` : ''}</div>`).join('')}</div>` }); }
    if (cs.length > 1) { const p = pairs(g), tile = (x, v) => `<div class="pr${v === 'no' ? ' x' : ''}" style="background:${x.bg};color:${x.fg}"><b>Aa</b><span class="pl"><span>${esc(x.fn)} ${t.on} ${esc(x.bn)}</span><strong>${(Math.floor(x.v * 10) / 10).toFixed(1)} · ${v === 'any' ? t.any : v === 'big' ? t.big : t.no}</strong></span></div>`;
      add({ id: 'pairs', title: t.T.pairs, lead: t.pairsLead, body: `<div class="g prs" style="--c:4;--m:200">${p.good.map((x) => tile(x, 'any')).join('')}${p.big.map((x) => tile(x, 'big')).join('')}${p.bad.map((x) => tile(x, 'no')).join('')}</div>` }); }
    if ((g.usageDo || []).length || (g.usageDont || []).length) add({ id: 'color-do', title: t.T.colorDo, body: two(t.do, g.usageDo, t.dont, g.usageDont) });

    /* type */
    add = group('g-type', t.type);
    const fst = (f, i) => `font-family:'${esc(f.name)}',Georgia,serif;font-weight:${f.weight || (i ? 400 : T.hw)};font-style:${f.style || (i ? 'normal' : T.hs)}`;
    if (ty.length) (deck ? chunk(ty.map((f, i) => [f, i]), 2) : [ty.map((f, i) => [f, i])]).forEach((part, n) => add({ id: 'type' + (n || ''), nav: n ? '' : t.type, title: t.T.type, body: grid(part.length, 340, part.map(([f, i]) => `<div class="font"><div class="aa" style="${fst(f, i)}">Aa</div><div class="smp" style="${fst(f, i)}">${esc(f.sample || 'Aa Bb Cc 123')}</div><div class="abc" style="${fst(f, i)}">${esc(t.alphabet)}</div><p><b>${esc(f.name)}</b>${f.role ? ' · ' + esc(f.role) : ''}${f.use ? `<br>${esc(f.use)}` : ''}</p></div>`).join('')) }));
    if ((g.scale || []).length) add({ id: 'scale', title: t.T.scale, body: `<div class="scale">${g.scale.map((r) => { const nums = String(r.size).match(/\d+/g) || [16], sz = Math.min(64, Math.max(12, Math.max(...nums.map(Number)) * .72)), i = Math.max(0, ty.findIndex((f) => String(r.family).includes(f.name))), f = ty[r.i != null ? r.i : i] || { name: T.body }; const w = /light/i.test(r.family) ? 300 : /semi/i.test(r.family) ? 600 : /medium/i.test(r.family) ? 500 : /black/i.test(r.family) ? 900 : /bold/i.test(r.family) ? 700 : 0;
      return `<div><span class="sm" style="${fst(f, r.i != null ? r.i : i)};${w ? `font-weight:${/Archivo Black/.test(r.family) ? 400 : w};` : ''}${/italic|cursiva/i.test(r.family) ? 'font-style:italic;' : ''}--fs:${px(sz)};font-size:var(--fs)${r.caps ? ';text-transform:uppercase' : ''}">${esc(r.sample || r.role)}</span><b>${esc(r.role)}</b><span>${esc(r.family)}</span><code>${esc(r.size)}</code></div>`; }).join('')}</div>` });

    /* the system: from the shape of the brand */
    add = group('g-system', t.system);
    const sp = T.space;
    add({ id: 'spacing', nav: t.spacing, title: t.T.spacing, lead: t.sysLead.spacing, body: `<div class="split"><div class="sps">${sp.map((s, i) => `<div><code>${s}</code><i style="width:${px(s * 2.2)}"></i><span>${t.sp[i] || ''}</span></div>`).join('')}</div><div class="ana" style="--p:${px(sp[2])};--q:${px(sp[1])}"><div class="demo">${ui.card.image ? im(ui.card.image, '', 800) : ''}<b>${esc(ui.card.title)}</b><p>${esc(ui.card.text)}</p><span class="bt">${esc(ui.primary)}</span></div><code class="t1">${sp[2]}</code><code class="t2">${sp[1]}</code></div></div>` });
    const allSq = T.r.every((x) => !x), cor = [...T.r.map((r, i) => [r, t.coru[i]]), [T.pill, T.pill ? t.pill : t.pill]];
    add({ id: 'corners', nav: t.corners, title: t.T.corners, lead: t.cor[T.shape], body: grid(4, 190, cor.map(([r, u]) => `<div class="tk"><div class="shp cor" style="border-radius:${px(r)} 0 0 0"></div><b>${r >= 999 ? '999' : r} px</b><p>${u}${allSq ? '. ' + t.square + '.' : ''}</p></div>`).join('')) });
    add({ id: 'shadows', nav: t.shadows, title: t.T.shadows, lead: t.sh[T.shape], body: grid(3, 220, T.sh.map((s, i) => `<div class="tk"><div class="shp" style="background:${T.shape === 'hair' ? T.paper : '#fff'};border:${T.shape === 'cut' ? 'var(--k-b1)' : `${px(1)} solid ${T.line}`};border-radius:var(--k-r);box-shadow:${scaleSh(s)}"></div><b>${t.shn[i]}</b><p>${t.shu[i]}</p>${deck ? `<code>${esc(s)}</code>` : `<code><button type="button" data-copy="${esc(s)}">${esc(s)}</button></code>`}</div>`).join('')) });
    add({ id: 'borders', nav: t.borders, title: t.T.borders, lead: t.bo[T.shape], body: grid(3, 220, T.bw.map((w, i) => `<div class="tk"><div class="shp" style="${i === 2 && T.shape === 'round' ? `border-top:var(--k-b3);background:#fff;box-shadow:var(--k-sh2)` : `border:var(--k-b${i + 1})`};border-radius:var(--k-r)"></div><b>${w} px</b><p>${t.bou[i]}</p></div>`).join('')) });
    const cell = (k, demo, cls = '') => `<div class="cmp ${cls}"><div class="stage">${demo}</div><b>${t.c[k][0]}</b><p>${t.c[k][1]}</p></div>`, bt = (cls, x) => `<span class="bt ${cls}">${esc(x)}</span>`;
    add({ id: 'comps', nav: t.comps, title: t.T.comps, lead: t.sysLead.comps, body: grid(3, 240, cell('primary', bt('', ui.primary)) + cell('secondary', bt('sec', ui.secondary)) + cell('accent', bt('acc', ui.accent || ui.primary)) + cell('tag', `<span class="tag">${esc(ui.tag)}</span><span class="tag alt">${esc(ui.tag2 || ui.tag)}</span>`) + cell('field', `<span class="fld"><small>${esc(ui.field)}</small><span>${esc(ui.fieldHint)}</span></span>`) + cell('notice', `<span class="ntc">${esc(ui.notice)}</span>`), 'cmps') });
    const last = ui.price ? cell('price', `<span class="prc"><b>${esc(ui.price)}</b><small>${esc(ui.priceNote || '')}</small></span>`) : cell('list', li(ui.list || (g.values || []).slice(0, 3).map((v) => v.t), 'yes'));
    add({ id: 'comps2', title: t.T.comps2, lead: t.sysLead.comps2, body: grid(3, 240, cell('card', `<span class="demo">${ui.card.image ? im(ui.card.image, '', 800) : ''}<b>${esc(ui.card.title)}</b><span class="dp">${esc(ui.card.text)}</span>${bt('', ui.primary)}</span>`) + cell('quote', `<span class="qt">${esc((vo.sounds || [g.tagline || nm])[0])}</span>`, 'dk') + last, 'cmps tall') });

    /* image */
    add = group('g-photo', t.image);
    const il = g.illus || {};
    if ((il.items || []).length) (deck ? chunk(il.items, 12) : [il.items]).forEach((part, n) => add({ id: 'illus' + (n || ''), nav: n ? '' : t.illus, title: t.T.illus, lead: il.text, body: grid(part.length > 8 ? 6 : part.length > 6 ? 4 : part.length > 3 ? 3 : part.length, 130, part.map((x) => `<figure class="il${x.fill ? ' fill' : ''}"><div class="im" style="background:${esc(x.bg || T.card)}">${im(x.url, x.name, 500)}</div><figcaption>${esc(x.name)}</figcaption></figure>`).join(''), part.length > 3 ? 'ils r2' : 'ils') }));
    if (ph.intro || (ph.principles || []).length || (ph.samples || []).length) add({ id: 'photo', nav: t.photoStyles, title: t.T.photo, lead: ph.intro, body: `${(ph.principles || []).length ? grid(Math.min(4, ph.principles.length), 200, ph.principles.map((v, i) => card(v, i)).join('')) : ''}${(ph.do || []).length || (ph.dont || []).length ? `<div class="dd"><div><h3>${t.do}</h3>${li(ph.do, 'yes')}</div><div><h3>${t.dont}</h3>${li(ph.dont, 'no')}</div></div>` : ''}${ph.note ? `<p class="prop">${esc(ph.note)}</p>` : ''}` });
    if ((ph.samples || []).length) add({ id: 'samples', title: t.T.photo, body: grid(Math.min(4, ph.samples.length), 200, ph.samples.slice(0, deck ? 4 : 99).map((u) => im(u, '', 900)).join(''), 'pics') });
    (g.photoStyles || []).forEach((s, i) => { const a = (s.images || []).slice(0, 3); add({ id: 'ps-' + i, title: esc(s.name), kind: 'style', body: `<div class="ps">${a.length ? `<div class="psi n${a.length}">${a.map((u, j) => im(u, s.name, j ? 1000 : 1400)).join('')}</div>` : ''}<div class="pst"><p class="txt">${esc(s.text)}</p>${li(s.tips, 'yes')}</div></div>` }); });
    const mo = g.mood || {}, mi = (mo.images || []).slice(0, 7);
    if (mi.length) { const w = mo.words || [], sw = (us.length ? us.flatMap((u) => u.hexes || [u.hex]) : cs.map((c) => c.hex)).slice(0, 6);
      add({ id: 'mood', nav: t.mood, title: t.T.mood, lead: mo.text, kind: 'mood', body: `<div class="mb n${mi.length}">${mi.map((u, i) => `<div class="m m${i + 1}">${im(u, '', i ? 900 : 1300)}</div>`).join('')}<div class="m mw"><span>${w.map(esc).join('<br>')}</span></div><div class="m mc">${sw.map((h) => `<i style="background:${esc(h)}"></i>`).join('')}</div><div class="m mt"><span>Aa</span></div></div>` }); }

    /* in use */
    add = group('g-mock', t.use);
    (g.mockups || []).filter((m) => m.url).forEach((m, i) => add({ id: 'mock-' + i, nav: i ? '' : t.mockups, title: i ? '' : t.T.mock, name: m.name, kind: 'shot', body: `<figure class="shot">${im(m.url, m.name + (m.text ? '. ' + m.text : ''), 1920)}<figcaption>${m.concept ? `<span class="tag">${t.concept}</span>` : ''}<b>${esc(m.name)}</b>${m.text ? `<span>${esc(m.text)}</span>` : ''}</figcaption></figure>` }));

    /* voice */
    add = group('g-voice', t.voice);
    if (vo.intro || (vo.traits || []).length) add({ id: 'voice', nav: t.voice, title: t.T.voice, body: `${vo.intro ? `<p class="big">${esc(vo.intro)}</p>` : ''}${(vo.traits || []).length ? `<div class="chips">${vo.traits.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}` });
    if ((vo.sounds || []).length || (vo.avoid || []).length) add({ id: 'say', title: t.T.say, body: `<div class="split"><div><h3>${t.sounds}</h3>${(vo.sounds || []).map((x) => `<p class="qt">${esc(x)}</p>`).join('')}</div><div class="card not"><h3>${t.avoid}</h3>${li(vo.avoid, 'no')}</div></div>` });

    /* files */
    add = group('g-dl', t.files);
    const ext = (u) => (String(u).match(/\.(\w+)$/) || [, 'png'])[1].toUpperCase();
    if (deck) { if (logos.length) add({ id: 'dl', title: t.T.files, body: `<div class="tbl"><div class="th"><span>${t.file}</span><span>${t.where}</span><span></span></div>${logos.slice(0, 9).map((l) => `<div><b>${esc(l.name)}</b><span>${esc(l.use || '')}</span><code>${ext(l.url)}</code></div>`).join('')}</div>${opt.link ? `<p class="txt">${t.kitAt} <b>${esc(opt.link)}</b></p>` : ''}` }); } else
      add({ id: 'dl', nav: t.dl, title: t.T.files, lead: t.dlLead, body: grid(Math.min(3, 2 + (g.downloads || []).length), 260, `<div class="card"><b>${t.guide} (PDF)</b><p>${t.pdfD}</p><button type="button" class="bt" data-act="pdf">${t.pdf}</button></div><div class="card"><b>${t.tokens}</b><p>${t.tokensD}</p><button type="button" class="bt sec" data-act="tokens">${t.download}</button></div>${(g.downloads || []).map((d) => `<div class="card"><b>${esc(d.name)}</b><a class="bt sec" href="${esc(d.url)}" download="${esc(d.name)}">${t.download}</a></div>`).join('')}`) + `<div class="dls">${logos.map((l) => `<a href="${esc(l.url)}" download="${esc(nm + ' ' + l.name + '.' + ext(l.url).toLowerCase())}"><span class="im" style="background:${esc(l.bg || '#f6f6f5')}">${im(l.url)}</span><span><b>${esc(l.name)}</b>${l.use ? `<small>${esc(l.use)}</small>` : ''}</span><code>${ext(l.url)}</code></a>`).join('')}</div>` });

    const groups = G.filter((x) => x.panels.length); let no = 0; groups.forEach((x) => { x.num = x.id === 'g-story' ? '' : String(++no).padStart(2, '0'); }); // the first group opens right after the cover: no divider, no number
    const cl = dark || L0, cv = g.cover || {};
    const coverLogo = cl ? (HEX.test(full(cl.bg)) && full(cl.bg).toUpperCase() === T.dark.toUpperCase() ? im(cl.url, nm, 1200, 'cl') : `<span class="cl tile" style="background:${esc(cl.bg || '#fff')}">${im(cl.url, nm, 1200)}</span>`) : '';
    return { g, t, T, groups, cover: { logo: coverLogo.replace(' loading="lazy"', ''), title: tail(g.tagline || nm), intro: g.intro || '', image: cv.url ? `<div class="cvi ${cv.kind === 'cut' ? 'cut' : 'pho'}">${im(cv.url, '', 1500).replace(' loading="lazy"', '')}</div>` : '' }, name: nm };
  }

  /* one stylesheet for both; only --u and the frame around the panels change */
  const css = `
.kx{background:var(--k-paper);color:var(--k-ink);font:400 ${px(17)}/1.5 var(--k-body);-webkit-font-smoothing:antialiased}
.kx *{box-sizing:border-box;font-variant-numeric:lining-nums!important}.kx p,.kx figure,.kx ul,.kx ol,.kx h1,.kx h2,.kx h3{margin:0}.kx img{display:block;max-width:100%}.kx ul,.kx ol{padding:0;list-style:none}
.kx em{font-style:inherit}
.kx h1,.kx h2,.kx .big,.kx .qt,.kx .poem{font-family:var(--k-head);font-weight:var(--k-hw);font-style:var(--k-hs);letter-spacing:var(--k-ls);text-wrap:balance}
.kx h1,.kx h2{text-transform:var(--k-case)}
.kx h3{font:700 ${px(17)}/1.3 var(--k-body);color:var(--k-act);margin-bottom:${px(14)}}
.kx code{font:400 ${px(13)}/1.6 ui-monospace,SFMono-Regular,Menlo,monospace}
.kx h2 em{color:var(--k-accent)}
.kx.s-serif h2 em,.kx.s-serif h1 em,.kx.s-serif .dv em{font-style:italic}
.kx.s-hair h2 em{color:inherit;background:linear-gradient(var(--k-acd),var(--k-acd)) 0 100%/100% ${px(2)} no-repeat;padding-bottom:.1em}
.kx.s-round h2 em{background:var(--k-acd);color:var(--k-dark);display:inline-block;padding:.02em .22em .04em .18em;clip-path:polygon(.14em 0,100% 0,calc(100% - .14em) 100%,0 100%)}
.kx .lead{font-size:${px(20)};line-height:1.45;max-width:${px(760)};color:var(--k-mute);text-wrap:pretty}
.kx .txt{font-size:${px(19)};line-height:1.5;max-width:62ch;text-wrap:pretty}
.kx .fine{font-size:${px(14)};color:var(--k-mute)}
.kx .big{font-size:calc(${px(36)}*var(--k-hz));line-height:1.24;max-width:26em}.kx.s-hair .big,.kx.s-hair .qt{text-transform:uppercase}
.kx .who{display:grid;gap:${px(28)}}
.kx .g{display:grid;gap:${px(22)};grid-template-columns:repeat(var(--c),minmax(0,1fr))}
.kx .card{background:var(--k-card);border:var(--k-cb) solid var(--k-line);border-top:max(var(--k-ct),var(--k-cb)) solid var(--k-line);border-radius:var(--k-r);padding:${px(26)};display:flex;flex-direction:column;gap:${px(10)};box-shadow:var(--k-sh2);min-width:0}
.kx.s-round .card{border-top-color:var(--k-acd)}.kx.s-cut .card,.kx.s-hair .card{border-color:var(--k-ink)}.kx.s-hair .card{border-color:var(--k-line);box-shadow:none}
.kx .card>b{font-family:var(--k-head);font-weight:var(--k-hw);font-style:var(--k-hs);font-size:calc(${px(25)}*var(--k-hz));line-height:1.15;letter-spacing:var(--k-ls)}
.kx.s-hair .card>b,.kx.s-cut .card>b{text-transform:uppercase}.kx .card h3{margin-bottom:${px(4)}}.kx .card .bt{align-self:flex-start;margin-top:auto}
.kx .pin{font:700 ${px(16)}/${px(34)} var(--k-body);width:${px(34)};height:${px(34)};text-align:center;border-radius:var(--k-pill);background:var(--k-dark);color:var(--k-ond);margin-bottom:${px(8)}}
.kx.s-hair .pin{background:none;color:var(--k-ink);border:var(--k-b1)}
.kx .split{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:${px(44)};align-items:center}.kx .split.wide{grid-template-columns:minmax(0,2.3fr) minmax(0,1fr)}
.kx .notes{counter-reset:n;display:grid;gap:${px(16)}}.kx .notes li{counter-increment:n;display:grid;grid-template-columns:${px(34)} 1fr;gap:${px(14)};align-items:start;font-size:${px(18)};line-height:1.45}
.kx .notes li::before{content:counter(n);font:700 ${px(15)}/${px(32)} var(--k-body);height:${px(32)};text-align:center;border-radius:var(--k-pill);background:var(--k-dark);color:var(--k-ond)}.kx.s-round .notes li::before,.kx.s-round .pin{color:var(--k-acd)}
.kx ul.yes,.kx ul.no{display:grid;gap:${px(11)}}.kx ul.yes li,.kx ul.no li{position:relative;padding-left:${px(30)};font-size:${px(18)};line-height:1.42}
.kx ul.yes li::before{content:'';position:absolute;left:${px(4)};top:.28em;width:${px(8)};height:${px(14)};border:solid var(--k-act);border-width:0 ${px(3)} ${px(3)} 0;transform:rotate(42deg)}
.kx ul.no li::before{content:'';position:absolute;left:0;top:.66em;width:${px(16)};height:${px(3)};background:var(--k-act)}
.kx .prop{font-size:${px(16)};line-height:1.45;background:var(--k-soft);border-radius:var(--k-r1);padding:${px(12)} ${px(16)};max-width:${px(860)}}.kx .prop b{background:var(--k-dark);color:var(--k-ond);padding:${px(3)} ${px(10)};border-radius:var(--k-pill);margin-right:${px(8)}}
.kx .im{display:grid;place-items:center;position:relative;overflow:hidden;min-width:0}.kx .im img{object-fit:contain}
.kx .lgbig{position:relative;aspect-ratio:16/10;border-radius:var(--k-r);border:var(--k-b1);overflow:hidden}.kx .lgbig img{position:absolute;inset:11%;width:78%;height:78%;object-fit:contain}
.kx .lg,.kx .il{display:flex;flex-direction:column;gap:${px(10)};min-width:0}.kx .lg .im{aspect-ratio:16/10;border-radius:var(--k-r);border:var(--k-b1)}.kx .lg .im img{position:absolute;inset:16%;width:68%;height:68%}
.kx .lg figcaption{display:flex;justify-content:space-between;gap:${px(10)};font-size:${px(16)};line-height:1.35}.kx .lg small{display:block;font-size:${px(14)};color:var(--k-mute)}
.kx .clear{aspect-ratio:16/10;display:grid;place-items:center;border-radius:var(--k-r);border:var(--k-b1)}.kx .clear span{display:block;width:74%;padding:9%;background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--ci) 16%,transparent) 0 ${px(2)},transparent ${px(2)} ${px(9)});outline:${px(1)} dashed color-mix(in srgb,var(--ci) 55%,transparent)}.kx .clear img{width:100%;max-height:${px(200)};object-fit:contain;background:inherit}
.kx .mins{display:grid;gap:${px(16)}}.kx .mins>div{display:grid;grid-template-columns:1fr auto;gap:${px(16)};align-items:center}.kx .mi{display:grid;place-items:center;padding:${px(14)};border-radius:var(--k-r1);border:var(--k-b1);overflow:hidden}.kx .mi img{width:auto;max-width:100%;object-fit:contain}
.kx .bads figure{display:grid;gap:${px(8)}}.kx .bads .im{aspect-ratio:16/10;border-radius:var(--k-r2);border:var(--k-b1)}.kx .bads .im>span{width:58%;height:52%;display:grid;place-items:center}.kx .bads .im img{width:100%;height:100%;max-width:100%;min-height:0}.kx .bads .im>img:not(.fill){position:absolute;width:58%;height:52%}.kx .bads .fill{position:absolute;inset:0;object-fit:cover!important}
.kx .bads figcaption,.kx .il figcaption{font-size:${px(15)};line-height:1.3}.kx .mask{background:#0fa58c;isolation:isolate;-webkit-mask:var(--m0) center/contain no-repeat;mask:var(--m0) center/contain no-repeat}.kx .mask img{mix-blend-mode:screen}
.kx .sws{display:grid;gap:${px(14)};grid-template-columns:repeat(var(--c),minmax(0,1fr))}.kx .sw{border-radius:var(--k-r);padding:${px(18)};min-height:${px(250)};display:flex;flex-direction:column;justify-content:space-between;gap:${px(18)};box-shadow:inset 0 0 0 ${px(1)} rgba(0,0,0,.1);min-width:0}.kx.s-cut .sw{box-shadow:none;border:var(--k-b2)}.kx .sws.r2 .sw{min-height:${px(196)}}
.kx .sw b{font-size:${px(19)};line-height:1.2}.kx .sw p{font-size:${px(14.5)};line-height:1.35;margin-top:${px(4)}}.kx .sw code,.kx .sw code>*{display:block}
.kx code button{all:unset;cursor:pointer;display:inline-block;padding:${px(3)} 0}.kx code button:hover{text-decoration:underline}.kx code button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.kx .bar{display:flex;height:${px(150)};border-radius:var(--k-r);overflow:hidden;box-shadow:inset 0 0 0 ${px(1)} var(--k-line);position:relative}.kx.s-cut .bar{border:var(--k-b2)}.kx .bar>div{position:relative;display:flex;flex-direction:column;min-width:0}.kx .bar>div>i{flex:1}.kx .bar::after{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 ${px(1)} rgba(0,0,0,.14);pointer-events:none}
.kx .bar b{position:absolute;left:${px(16)};bottom:${px(12)};font:var(--k-hs) var(--k-hw) calc(${px(34)}*var(--k-hz))/1 var(--k-head)}
.kx .leg{display:grid;gap:${px(22)};grid-template-columns:repeat(var(--c),minmax(0,1fr))}.kx .leg>div{display:grid;align-content:start;gap:${px(5)}}.kx .leg .dots{display:flex;gap:${px(5)}}.kx .leg .dots i{width:${px(30)};height:${px(30)};border-radius:var(--k-r1);box-shadow:inset 0 0 0 ${px(1)} rgba(0,0,0,.16)}.kx .leg .pct{font:var(--k-hs) var(--k-hw) calc(${px(32)}*var(--k-hz))/1.1 var(--k-head)}.kx .leg b{font-size:${px(17)};line-height:1.25}.kx .leg p{font-size:${px(15)};line-height:1.4;color:var(--k-mute)}
.kx .prs{gap:${px(14)}}.kx .pr{border-radius:var(--k-r2);overflow:hidden;box-shadow:inset 0 0 0 ${px(1)} rgba(0,0,0,.14);min-height:${px(140)};display:flex;flex-direction:column;justify-content:space-between;position:relative;padding:${px(12)} ${px(12)} ${px(12)}}.kx .pr>b{font:var(--k-hs) var(--k-hw) ${px(44)}/1.1 var(--k-head)}
.kx .pl{display:block;background:#fff;color:#161616;border-radius:var(--k-r1);padding:${px(7)} ${px(10)};font-size:${px(13)};line-height:1.35}.kx .pl>*{display:block}.kx .pr.x>b{text-decoration:line-through;text-decoration-thickness:${px(3)}}.kx .pr.x strong{color:#a3142a}
.kx .font{display:grid;gap:${px(12)};align-content:start;min-width:0;margin:0;border:0;border-top:var(--k-b2);border-radius:0;padding:${px(18)} 0 0}.kx .aa{font-size:${px(130)};line-height:.95;color:var(--k-accent)}.kx .smp{font-size:${px(34)};line-height:1.15;overflow-wrap:anywhere}.kx .abc{font-size:${px(17)};line-height:1.45;overflow-wrap:anywhere;color:var(--k-mute)}.kx.s-hair .aa{color:inherit}
.kx .scale>div{display:grid;grid-template-columns:minmax(0,2.4fr) minmax(0,1fr) minmax(0,1.3fr) minmax(0,.9fr);gap:${px(20)};align-items:center;padding:${px(13)} 0;border-bottom:var(--k-b1);font-size:${px(16)}}.kx .scale .sm{line-height:1.1;overflow-wrap:anywhere}
.kx .sps{display:grid;gap:${px(16)}}.kx .sps>div{display:grid;grid-template-columns:${px(44)} ${px(290)} 1fr;gap:${px(14)};align-items:center;font-size:${px(16)};line-height:1.3}.kx .sps i{display:block;height:${px(26)};background:var(--k-acd);max-width:100%;border-radius:calc(var(--k-r1)/3)}.kx.s-cut .sps i{border:var(--k-b1)}
.kx .demo{display:flex;flex-direction:column;align-items:flex-start;gap:${px(10)};background:var(--k-card);border:max(var(--k-cb),${px(1)}) solid var(--k-line);border-radius:var(--k-r);box-shadow:var(--k-sh2);padding:${px(18)};text-align:left;width:100%;font-size:${px(16)};line-height:1.4}.kx.s-cut .demo{border-color:var(--k-ink)}.kx.s-hair .demo{background:var(--k-paper);box-shadow:none}.kx .demo img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:max(0px,calc(var(--k-r) - ${px(8)}))}.kx .demo>b{font-family:var(--k-head);font-weight:var(--k-hw);font-style:var(--k-hs);font-size:calc(${px(24)}*var(--k-hz));line-height:1.15}
.kx .ana{position:relative;padding:0 ${px(56)} 0 0}.kx .ana .demo{padding:var(--p);gap:var(--q)}.kx .ana>code{position:absolute;right:0;background:var(--k-acd);color:var(--k-dark);padding:${px(1)} ${px(8)};border-radius:var(--k-r1);font-weight:700}.kx .ana>code::before{content:'';position:absolute;right:100%;top:50%;width:${px(26)};border-top:${px(2)} solid var(--k-ink)}.kx .ana .t1{top:${px(2)}}.kx .ana .t2{bottom:${px(74)}}
.kx .tk{display:grid;gap:${px(8)};align-content:start;min-width:0}.kx .tk b{font-size:${px(20)}}.kx .tk p{font-size:${px(16)};line-height:1.4;color:var(--k-mute)}.kx .tk code{overflow-wrap:anywhere;color:var(--k-mute)}.kx .shp{height:${px(170)};margin:0 ${px(10)} ${px(24)} 0}.kx .cor{background:var(--k-soft);border:${px(4)} solid var(--k-ink);border-width:${px(4)} 0 0 ${px(4)}}
.kx .bt{display:inline-flex;align-items:center;justify-content:center;font:600 ${px(16)}/1.2 var(--k-body);padding:${px(13)} ${px(22)};min-height:${px(46)};border-radius:var(--k-r2);background:var(--k-btn);color:var(--k-btni);border:${px(2)} solid var(--k-btn);text-decoration:none;cursor:default}.kx button.bt,.kx a.bt{cursor:pointer}.kx .bt.sec{background:transparent;color:var(--k-ink);border:max(${px(1)},var(--k-bwx,${px(2)})) solid var(--k-ink)}.kx .bt.acc{background:var(--k-acd);color:var(--k-dark);border-color:var(--k-acd)}
.kx.s-cut .bt{border:var(--k-b1);box-shadow:var(--k-sh1)}.kx.s-hair .bt{font-weight:500;letter-spacing:.06em;border-width:${px(1)}}.kx.s-serif .bt{font-weight:500;border-width:${px(1)}}.kx.s-round .bt{border-radius:var(--k-pill);font-weight:700}
.kx .bt:focus-visible{outline:${px(3)} solid var(--k-acd);outline-offset:${px(3)}}
.kx .tag{display:inline-block;font:600 ${px(14)}/1.2 var(--k-body);padding:${px(6)} ${px(13)};border-radius:var(--k-pill);background:var(--k-dark);color:var(--k-ond)}.kx .tag.alt{background:transparent;color:var(--k-ink);box-shadow:inset 0 0 0 ${px(1.5)} var(--k-ink)}.kx.s-round .tag:not(.alt){color:var(--k-acd)}
.kx .fld{display:grid;gap:${px(6)};width:100%;text-align:left}.kx .fld small{font-size:${px(15)};font-weight:600}.kx .fld>span{background:#fff;color:#5b5b5b;border:var(--k-b2);border-radius:var(--k-r1);padding:${px(12)} ${px(14)};font-size:${px(16)}}
.kx .ntc{display:block;width:100%;text-align:left;background:var(--k-soft);border:var(--k-b1);border-radius:var(--k-r1);padding:${px(14)} ${px(16)};font-size:${px(16)};line-height:1.4}
.kx .cmps{gap:${px(24)} ${px(22)}}.kx .cmp{display:grid;gap:${px(5)};align-content:start;min-width:0;font-size:${px(16)}}.kx .cmp>b{font-size:${px(18)}}.kx .cmp>p{line-height:1.4;color:var(--k-mute)}
.kx .stage{height:${px(136)};margin-bottom:${px(8)};border-radius:var(--k-r);background:color-mix(in srgb,var(--k-ink) 4%,var(--k-paper));border:${px(1)} solid var(--k-line);display:flex;align-items:center;justify-content:center;gap:${px(10)};padding:${px(20)};flex-wrap:wrap}.kx .cmps.tall .stage{height:${px(390)}}.kx .stage ul.yes{gap:${px(16)}}
.kx .dk .stage{background:var(--k-dark);color:var(--k-ond)}.kx .stage .qt{font-size:calc(${px(32)}*var(--k-hz))}.kx .dk .stage .qt{margin:0;text-align:center}
.kx .prc{display:grid;gap:${px(6)};text-align:center;background:var(--k-acd);color:var(--k-dark);border-radius:var(--k-r);padding:${px(26)} ${px(32)}}.kx .prc b{font:var(--k-hs) var(--k-hw) ${px(54)}/1 var(--k-head)}.kx .prc small{font-size:${px(16)};font-weight:600}
.kx .il .im{aspect-ratio:1;border-radius:var(--k-r);border:var(--k-b1)}.kx .il .im img{position:absolute;inset:13%;width:74%;height:74%}.kx .il.fill .im img{inset:0;width:100%;height:100%;object-fit:cover}.kx .ils{gap:${px(16)}}
.kx .pics img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:var(--k-r)}
.kx .dd{display:grid;grid-template-columns:1fr 1fr;gap:${px(44)}}
.kx .ps{display:grid;gap:${px(26)}}.kx .psi{display:grid;gap:${px(14)};height:${px(340)};grid-template-columns:2fr 1.25fr 1.25fr}.kx .psi.n2{grid-template-columns:1.5fr 1fr}.kx .psi.n1{grid-template-columns:1fr}.kx .psi img{width:100%;height:100%;min-height:0;object-fit:cover;border-radius:var(--k-r);outline:${px(1)} solid var(--k-line);outline-offset:calc(var(--u)*-1)}.kx.s-cut .psi img,.kx.s-cut .m{border:var(--k-b2)}
.kx .pst{display:grid;grid-template-columns:1.2fr 1fr;gap:${px(44)}}
.kx .mb{display:grid;gap:${px(12)};height:${px(560)};grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:repeat(6,minmax(0,1fr))}.kx .m{border-radius:var(--k-r);overflow:hidden;min-height:0}.kx .m img{width:100%;height:100%;object-fit:cover}
.kx .m1{grid-area:1/1/5/6}.kx .m2{grid-area:1/6/4/9}.kx .m3{grid-area:1/9/3/13}.kx .m4{grid-area:3/9/7/11}.kx .m5{grid-area:5/1/7/4}.kx .m6{grid-area:4/6/7/9}.kx .m7{grid-area:3/11/5/13}
.kx .mw{grid-area:5/4/7/6;background:var(--k-dark);color:var(--k-acd);display:grid;place-items:center;text-align:center;font:var(--k-hs) var(--k-hw) calc(${px(23)}*var(--k-hz))/1.25 var(--k-head);padding:${px(8)}}.kx .mc{grid-area:5/11/6/13;display:flex}.kx .mc i{flex:1}.kx .mt{grid-area:6/11/7/13;background:var(--k-acd);color:var(--k-dark);display:grid;place-items:center;font:var(--k-hs) var(--k-hw) ${px(46)}/1 var(--k-head)}
.kx .mb.n6 .mc{grid-area:3/11/5/13}.kx .mb.n6 .mt{grid-area:5/11/7/13}.kx .mb.n5 .m4{grid-area:3/9/7/13}.kx .mb.n5 .mc{grid-area:4/6/5/9}.kx .mb.n5 .mt{grid-area:5/6/7/9}
.kx .shot figcaption .tag{margin-right:${px(4)}}
.kx .chips{display:flex;flex-wrap:wrap;gap:${px(14)}}.kx .chips span{font-family:var(--k-head);font-weight:var(--k-hw);font-style:var(--k-hs);font-size:calc(${px(27)}*var(--k-hz));padding:${px(12)} ${px(26)};border:var(--k-b2);border-radius:var(--k-pill)}
.kx .qt{font-size:calc(${px(32)}*var(--k-hz));line-height:1.25}.kx p.qt+p.qt{margin-top:${px(24)};padding-top:${px(24)};border-top:var(--k-b1)}
.kx .poem{font-size:${px(24)};line-height:1.5;text-wrap:wrap}.kx .poem.cols{columns:2 ${px(260)};column-gap:${px(60)}}
.kx .tbl>div{display:grid;grid-template-columns:1.1fr 2fr ${px(60)};gap:${px(24)};padding:${px(11)} 0;border-bottom:var(--k-b1);font-size:${px(17)};align-items:center}.kx .tbl .th{font-weight:700;color:var(--k-act)}
.kx .stripe{position:absolute;left:0;right:0;top:0;height:${px(13)};background:var(--k-acd);z-index:3}
.kx .cv,.kx .dv{background:var(--k-dark);color:var(--k-ond);position:relative;overflow:hidden}.kx .cv em,.kx .dv em{color:var(--k-acd)}
.kx .cvt{position:relative;z-index:2;display:flex;flex-direction:column;align-items:flex-start}
.kx .cl{max-width:${px(300)};max-height:${px(130)};object-fit:contain;object-position:left center}.kx .cl.tile{padding:${px(18)} ${px(24)};border-radius:var(--k-r)}.kx .cl.tile img{max-height:${px(90)};object-fit:contain}
.kx .cvi{position:absolute;right:0;top:0;bottom:0;width:44%;z-index:1}.kx .cvi img{width:100%;height:100%;object-fit:cover}.kx.s-round .cvi{clip-path:polygon(26% 0,100% 0,100% 100%,0 100%);background:var(--k-acd)}.kx .cvi.cut img{object-fit:contain;padding:12% 9% 7% 20%}.kx.s-cut .cvi{top:12%;bottom:12%;right:6%;width:36%;border:var(--k-b2);border-color:var(--k-paper);box-shadow:${px(14)} ${px(14)} 0 var(--k-accent);transform:rotate(2.5deg);background:var(--k-paper)}.kx.s-cut .cvi.cut img{padding:12%}
.kx .dv .num{font-family:var(--k-head);font-weight:var(--k-hw);font-style:var(--k-hs);line-height:.8;color:var(--k-acd);letter-spacing:-.02em}
.kx .dv::after{content:'';position:absolute;pointer-events:none}.kx.s-round .dv::after{left:0;right:0;bottom:0;height:${px(46)};background:var(--k-acd);clip-path:polygon(0 70%,100% 0,100% 100%,0 100%)}.kx.s-hair .dv::after{left:0;right:0;bottom:${px(34)};height:${px(1)};background:linear-gradient(90deg,transparent,var(--k-acd) 60%,transparent)}.kx.s-serif .dv::after{inset:${px(20)};border:${px(1)} solid var(--k-acd);opacity:.55}.kx.s-cut .dv::after{inset:0 0 0 55%;background:radial-gradient(circle,var(--k-acd) ${px(1.6)},transparent ${px(2)}) 0 0/${px(16)} ${px(16)};opacity:.35;-webkit-mask:linear-gradient(90deg,transparent,#000);mask:linear-gradient(90deg,transparent,#000)}
`;

  window.cbKit = { L, lang, build, theme, vars, pairs, css, tokensCss, guideOf, contrast, rgb, cmyk, lum, tail, plain };
})();
