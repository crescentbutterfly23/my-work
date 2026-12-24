/* Client post templates. Layout, colors, fonts and logo come from the client's
   brand (set by the designer); clients only fill the short fields below. */
(function () {
  const W = 1080, H = 1350;
  const TPL = [
    { id: 'release', name: 'New release', desc: 'A new product or collection, with a photo.', photo: 'required',
      fields: [{ k: 'title', label: 'Headline', max: 32, req: 1 }, { k: 'line', label: 'Description', max: 70 }, { k: 'when', label: 'Availability', max: 28 }] },
    { id: 'notice', name: 'Notice', desc: 'Hours, closures, quick updates. Text only.', photo: 'none',
      fields: [{ k: 'title', label: 'Headline', max: 36, req: 1 }, { k: 'body', label: 'Description', max: 160, area: 1 }, { k: 'foot', label: 'Footer', max: 40 }] },
    { id: 'event', name: 'Event', desc: 'A date, a place and a photo.', photo: 'optional',
      fields: [{ k: 'title', label: 'Headline', max: 34, req: 1 }, { k: 'date', label: 'Date', max: 22, req: 1 }, { k: 'time', label: 'Time', max: 22 }, { k: 'place', label: 'Place', max: 44 }] },
    { id: 'sale', name: 'Sale', desc: 'An offer with an end date.', photo: 'optional',
      fields: [{ k: 'offer', label: 'Offer', max: 14, req: 1 }, { k: 'title', label: 'Description', max: 40, req: 1 }, { k: 'until', label: 'Until', max: 28 }] }
  ].map(t => ({ ...t, fields: t.fields.map(f => ({ ...f, ph: f.label })) }));
  window.TPL_LIST = TPL;

  const hexRGB = h => { const m = String(h || '').replace('#', ''); const n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lum = h => { const [r, g, b] = hexRGB(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const onColor = (bg, opts) => opts.slice().sort((a, b) => contrast(bg, b) - contrast(bg, a))[0];

  // Brand → palette + fonts. "bold" uses the brand color as background; "light" uses the lightest brand color.
  window.cbPalette = (brand, style) => {
    const cs = ((brand && brand.colors) || []).map(c => c.hex).filter(h => /^#[0-9a-f]{3,6}$/i.test(h || ''));
    if (!cs.length) cs.push('#2b1b26', '#e2505f', '#fdf6f2');
    const byL = cs.slice().sort((a, b) => lum(a) - lum(b)), dark = lum(byL[0]) < .2 ? byL[0] : '#1d1a1b', light = lum(byL[byL.length - 1]) > .6 ? byL[byL.length - 1] : '#ffffff';
    const accent = cs.find(h => h !== dark && h !== light && lum(h) > .04 && lum(h) < .7) || cs[0];
    const bg = style === 'light' ? light : accent, ink = onColor(bg, [dark, light, '#000', '#fff']);
    const pop = [accent, dark, light].find(h => h !== bg && contrast(h, bg) >= 3) || ink;
    return { bg, ink, pop, dark, light, accent };
  };
  const fontsOf = brand => {
    const f = (brand && brand.fonts || []).filter(x => x && x.name);
    const head = (f.find(x => /head|title|display/i.test(x.use || '')) || f[0] || {}).name || 'Georgia';
    const body = (f.find(x => /body|text|copy/i.test(x.use || '')) || f[1] || f[0] || {}).name || 'Helvetica';
    return { head, body };
  };
  const loaded = {};
  window.cbLoadBrandFonts = async (brand, extra) => {
    const { head, body } = fontsOf(brand);
    // font files kept in the brand kit (.otf, .ttf, .woff2) are used as they are; the rest come from Google Fonts
    if (((brand && brand.files) || []).some(f => f && /\.(otf|ttf|woff2?)$/i.test(f.name || '') || f && /\.(otf|ttf|woff2?)$/i.test(f.url || ''))) { const m = await import('/js/cb-fontfiles.mjs').catch(() => null); if (m) for (const f of await m.cbLoadFontFiles(brand)) loaded[f.family] = 1; }
    for (const n of new Set([head, body, ...(extra || [])])) {
      if (loaded[n] || /^(Georgia|Helvetica|Arial)$/.test(n)) continue; loaded[n] = 1;
      // ask for every weight and italic first (Rubik Black, for one), then narrower
      const fam = encodeURIComponent(n).replace(/%20/g, '+');
      const all = [300, 400, 500, 600, 700, 800, 900], tries = [`:ital,wght@${[0, 1].flatMap(i => all.map(w => i + ',' + w)).join(';')}`, ':ital,wght@0,400;0,700;1,400;1,700', ':wght@400;700', '']; // Google gives the ones that exist; asking for a range (100..900) fails unless the font has all of it
      for (const q of tries) {
        const ok = await new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + fam + q + '&display=swap'; l.onload = () => r(true); l.onerror = () => { l.remove(); r(false); }; document.head.append(l); setTimeout(() => r(false), 3000); });
        if (ok) break;
      }
    }
    await Promise.all([head, body, ...(extra || [])].flatMap(n => [300, 400, 500, 600, 700, 800, 900].flatMap(wt => [`${wt} 60px "${n}"`, `italic ${wt} 60px "${n}"`])).map(f => document.fonts.load(f).catch(() => {})));
  };

  // Fit text into a box: wraps by words and shrinks until it fits.
  function fit(ctx, text, font, x, y, w, h, size, opts = {}) {
    text = String(text || '').trim(); if (!text) return y;
    const lh = opts.lh || 1.12, min = opts.min || 22; let lines;
    for (; size >= min; size -= 2) {
      ctx.font = font.replace('$', size); lines = []; let line = '';
      for (const word of text.split(/\s+/)) { const t = line ? line + ' ' + word : word; if (ctx.measureText(t).width > w && line) { lines.push(line); line = word; } else line = t; }
      lines.push(line);
      if (lines.length * size * lh <= h && lines.every(l => ctx.measureText(l).width <= w)) break;
    }
    ctx.textBaseline = 'top'; ctx.textAlign = opts.align || 'left';
    const ax = opts.align === 'center' ? x + w / 2 : opts.align === 'right' ? x + w : x;
    let yy = opts.bottom ? y + h - lines.length * size * lh : y;
    for (const l of lines) { ctx.fillText(l, ax, yy); yy += size * lh; }
    return yy;
  }
  const cover = (ctx, img, x, y, w, h) => { const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.drawImage(img._el || img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); ctx.restore(); };
  const contain = (ctx, img, x, y, w, h) => { const s = Math.min(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s; ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih), iw, ih); }; // product cut-outs sit on the bottom edge
  const logo = (ctx, img, cx, cy, maxW, maxH, align = 'center') => { if (!img) return; const s = Math.min(maxW / img.width, maxH / img.height), w = img.width * s, h = img.height * s; ctx.drawImage(img, align === 'center' ? cx - w / 2 : align === 'right' ? cx - w : cx, cy - h / 2, w, h); };

  /* Templates made in the Studio template maker:
     { w, h, bg (image url), bgImg (loaded), photoLayer: 'under'|'over',
       boxes: [{ id, type:'text'|'photo'|'logo', x,y,w,h (0–1 of canvas), label, max, req, ph,
                 font:'head'|'body', weight, size (px at full size), color (hex), align, upper, lh }] } */

  /* Variables and versions (data added by js/cb-variables.js; templates without them render as before).
     t.vars: [{key, label, def}] custom variables with defaults. Text like "{client}" fills from t._vars
     (given by the caller), else window.cbVarsFor(t) (the editor), else the custom defaults. t.showTokens keeps the {tokens}.
     t.versions: [{id, name, ov: {t: {fill, bg, w, h, ...}, b: {boxId: {props}}, add: [boxes], hide: [ids]}}], t.version: the one shown. */
  const _imgC = window.cbImgCache = window.cbImgCache || {};
  window.cbImgFor = (url) => { if (!url) return null; let i = _imgC[url]; if (i) return i.naturalWidth ? i : null; i = _imgC[url] = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => { if (window.cbVarRefresh) window.cbVarRefresh(); }; i.src = /^(https?:|data:|blob:|\/)/.test(url) ? url : new URL('../calendar/' + url, location.href).href; return null; };
  window.cbApplyVersion = (t, vid) => { const v = (t.versions || []).find(x => x.id === vid); if (!v || !v.ov) return t; const o = v.ov, n = { ...t, ...(o.t || {}) };
    if (o.t && 'bg' in o.t && o.t.bg !== t.bg) n.bgImg = o.t.bg ? window.cbImgFor(o.t.bg) : null;
    const hide = new Set(o.hide || []), B = o.b || {};
    n.boxes = (t.boxes || []).filter(b => !hide.has(b.id)).map(b => { const p = B[b.id]; if (!p) return b; const q = Object.assign({}, b, p); if (b.sampleImg) Object.defineProperty(q, 'sampleImg', { value: b.sampleImg, writable: true, enumerable: false, configurable: true }); if ('url' in p && p.url !== b.url) q.img = window.cbImgFor(p.url); return q; })
      .concat((o.add || []).map(b => (b.url && !b.img ? { ...b, img: window.cbImgFor(b.url) } : b)));
    return n; };
  window.cbVarFill = (s, V) => typeof s !== 'string' || !V ? s : s.replace(/\{([a-z][a-z0-9_]*)\}/gi, (m, k) => { const x = V[k.toLowerCase()]; return x == null ? m : String(x); });
  const varsOf = t => { if (t.showTokens) return null; const d = {}; for (const v of t.vars || []) if (v && v.key) d[String(v.key).toLowerCase()] = v.def == null ? '' : v.def;
    const ext = t._vars || (window.cbVarsFor ? window.cbVarsFor(t) : undefined); if (ext === null) return null; return ext || (t.vars && t.vars.length ? d : null) ? { ...d, ...(ext || {}) } : null; };
  window.cbRenderCustom = (canvas, t, brand, F, photos, logoImg) => {
    if (t.versions && t.version && !t._vEdit) t = window.cbApplyVersion(t, t.version);
    const _V = varsOf(t);
    const W2 = t.w || 1080, H2 = t.h || 1350; canvas.width = W2; canvas.height = H2;
    const c = canvas.getContext('2d'), { head, body } = fontsOf(brand); window._cbFams = { head, body }; F = F || {}; photos = photos || {};
    c.fillStyle = t.fillGrad ? gradOn(c, t.fillGrad, 0, 0, W2, H2) : t.fill || '#ffffff'; c.fillRect(0, 0, W2, H2);
    const px = b => [b.x * W2, b.y * H2, b.w * W2, b.h * H2];
    // what the client left empty: text with nothing typed, photo spots with no photo
    // (t.emptyOptional previews that state in the editor: optional fields left blank)
    const valOf0 = b => b.fixed ? (b.ph || '') : F[b.id] != null && F[b.id] !== '' ? F[b.id] : (t.preview && !(t.emptyOptional && !b.req) ? (b.sample || b.ph || b.label || 'Text') : '');
    const valOf = _V ? b => window.cbVarFill(valOf0(b), _V) : valOf0;
    const imgOf = b => photos[b.id] || (t.preview && !(t.emptyOptional && !b.req) && b.sampleImg) || null;
    const isEmpty = b => b.type === 'text' ? !valOf(b) : b.type === 'photo' ? !imgOf(b) && !(t.preview && !t.emptyOptional) : false;
    t = { ...t, boxes: cbAutoLayout(t, isEmpty) };
    // auto layout stacks: re-flow with the words actually in each text layer, so a longer or shorter text moves what follows it
    if (t.layouts && Object.keys(t.layouts).length) { const L2 = {}; for (const k of Object.keys(t.layouts)) L2[k] = { ...t.layouts[k] }; t.layouts = L2; window.cbLayoutStacks(t, brand, valOf); }
    const drawPhotos = () => (t.boxes || []).filter(b => b.type === 'photo' && !b._gone).forEach(b => { const [x, y, w, h] = px(b), im = imgOf(b); if (im) (b.fit === 'contain' ? contain : cover)(c, im, x, y, w, h); else if (t.preview) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(0,0,0,.45)'; c.font = '600 32px Helvetica'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.label || 'Photo', x + w / 2, y + h / 2); } });
    if (t.photoLayer !== 'over') drawPhotos();
    if (t.bgImg) c.drawImage(t.bgImg, 0, 0, W2, H2);
    { const bv = t.bgVideo && window.cbVidMedia && cbVidMedia[t.bgVideo]; if (bv && (bv.videoWidth || bv.width)) cover(c, { width: bv.videoWidth || bv.width, height: bv.videoHeight || bv.height, _el: bv }, 0, 0, W2, H2); } // Motion: a video or GIF background
    if (t.photoLayer === 'over') drawPhotos();
    for (const b of t.boxes || []) {
      const [x, y, w, h] = px(b);
      // Motion: in/out animations at the preview time (window.cbMotionT, seconds); a layer outside its time is not drawn
      const an = window.cbMotionT != null && b.anim && window.cbAnimAt ? window.cbAnimAt(b, window.cbMotionT, W2, H2) : null; if (an && an.a <= 0.001) continue;
      if (an) { c.save(); c.translate(an.dx + x + w / 2, an.dy + y + h / 2); c.scale(an.s, an.s); c.translate(-(x + w / 2), -(y + h / 2)); b.opacity = (b.opacity != null ? b.opacity : 1) * an.a; c.globalAlpha = an.a; }
      const tf = b.rot || b.flipX || b.flipY; if (tf) { c.save(); c.translate(x + w / 2, y + h / 2); if (b.rot) c.rotate(b.rot * Math.PI / 180); if (b.flipX || b.flipY) c.scale(b.flipX ? -1 : 1, b.flipY ? -1 : 1); c.translate(-(x + w / 2), -(y + h / 2)); }
      c.globalCompositeOperation = b.blend || 'source-over'; // blend mode (multiply, screen, overlay…)
      // effects: drop shadow {x,y,blur,color} and blur, sized against a 1080-wide canvas
      const cl = b._clip; if (cl) { c.save(); c.beginPath(); c.rect(cl[0] * W2, cl[1] * H2, cl[2] * W2, cl[3] * H2); c.clip(); }
      const fx = b.fx; if (fx) { c.save(); const k = W2 / 1080; if (fx.shadow) { c.shadowColor = fx.shadow.color || 'rgba(0,0,0,.35)'; c.shadowBlur = (fx.shadow.blur || 0) * k; c.shadowOffsetX = (fx.shadow.x || 0) * k; c.shadowOffsetY = (fx.shadow.y || 0) * k; } if (fx.blur) c.filter = 'blur(' + fx.blur * k + 'px)'; }
      try {
      if (b.type === 'shape') { if (!b._gone) cbDrawShape(c, b, x, y, w, h); continue; }
      if (b.type === 'igsticker') { if (t.preview) cbDrawSticker(c, b, x, y, w, h); continue; } // shown in previews only: the sticker is added inside Instagram
      if (b.type === 'device') { cbDrawDevice(c, b, (b.slot && photos[b.id]) || b.img || null, x, y, w, h, t.preview, cover); continue; }
      if (b.hidden) continue;
      if (b.type === 'image') { const im = (b.video && window.cbVidMedia && cbVidMedia[b.video]) || b.img; if (im && (im.naturalWidth || im.videoWidth || (im.tagName === 'CANVAS' && im.width) || (im.complete && /svg/i.test(im.src || '')))) { c.save(); c.globalAlpha = b.opacity != null ? b.opacity : 1; const NW = im.naturalWidth || im.videoWidth || (im.tagName === 'CANVAS' && im.width) || w, NH = im.naturalHeight || im.videoHeight || (im.tagName === 'CANVAS' && im.height) || h, K = b.crop, sx = K ? K.x * NW : 0, sy = K ? K.y * NH : 0, sw = K ? K.w * NW : NW, sh = K ? K.h * NH : NH;
          if (b.fit === 'cover') { const s = Math.max(w / sw, h / sh), cw = w / s, ch = h / s; c.drawImage(im, sx + (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, x, y, w, h); }
          else { const s = Math.min(w / sw, h / sh), dw = sw * s, dh = sh * s; c.drawImage(im, sx, sy, sw, sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); } c.restore(); } continue; }
      if (b.type === 'logo') { logo(c, logoImg, b.align === 'left' ? x : b.align === 'right' ? x + w : x + w / 2, y + h / 2, w, h, b.align || 'center'); continue; }
      if (b.type !== 'text') continue;
      if (b._gone) continue;
      let v = valOf(b);
      if (!v) continue;
      const fam = b.font === 'head' ? head : b.font === 'body' ? body : (b.font || body);
      c.fillStyle = b.colorGrad ? gradOn(c, b.colorGrad, x, y, w, h) : b.color || '#000'; c.globalAlpha = b.opacity != null ? b.opacity : 1;
      const af = b.alt && b.alt.font, tb = { ...b, weight: b.weight || (b.font === 'head' ? 700 : 400), _altFam: !af ? fam : af === 'head' ? head : af === 'body' ? body : af, _head: head, _body: body, _ls: b.list === 'brand' ? (brand && brand.listStyle) || null : null };
      // picture inside text (mask): draw the words, then paint the picture only where the words are
      if (b.maskImg && (b.maskImg.naturalWidth || b.maskImg.width)) { const oc = document.createElement('canvas'); oc.width = W2; oc.height = H2; const o = oc.getContext('2d'); o.fillStyle = '#000'; textBox(o, v, tb, fam, x, y, w, h); o.globalCompositeOperation = 'source-in';
        const im = b.maskImg, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, z = b.maskZ || 1, sc = Math.max(w / iw, h / ih) * z, dw = iw * sc, dh = ih * sc; o.drawImage(im, x + (w - dw) * (b.maskX != null ? b.maskX : .5), y + (h - dh) * (b.maskY != null ? b.maskY : .5), dw, dh); c.drawImage(oc, 0, 0); }
      else textBox(c, v, tb, fam, x, y, w, h); c.globalAlpha = 1;
      } finally { if (fx) c.restore(); if (cl) c.restore(); if (tf) c.restore(); if (an) { c.restore(); c.globalAlpha = 1; } }
    }
    c.globalCompositeOperation = 'source-over';
    return canvas;
  };
  window.cbFit = fit;
  // gradients from brand colours: {type, angle, stops:[{c,p}]}, angle as in CSS (180 = top to bottom)
  function gradOn(c, g, x, y, w, h) { const S = [...(g.stops || [])].sort((a, b) => a.p - b.p); if (!S.length) return '#000'; let gr;
    if (g.type === 'radial') { const gx = x + w * (g.cx ?? .5), gy = y + h * (g.cy ?? .5); gr = c.createRadialGradient(gx, gy, 0, gx, gy, Math.hypot(w, h) / 2 * (g.r || 1)); } // cx, cy, r: an off-centre one from an Illustrator file
    else { const a = ((g.angle ?? 180) - 90) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), L = Math.abs(w * dx) + Math.abs(h * dy), cx = x + w / 2, cy = y + h / 2; gr = c.createLinearGradient(cx - dx * L / 2, cy - dy * L / 2, cx + dx * L / 2, cy + dy * L / 2); }
    S.forEach((s) => gr.addColorStop(Math.min(1, Math.max(0, s.p / 100)), s.c)); return gr; }
  /* Instagram stickers (poll, question, link…): a guide for where the sticker goes. They show in the
     editor and the client's preview, never in the exported image, because they are added inside Instagram. */
  window.IGSTK = { location: ['Location', '#7c3aed'], mention: ['@mention', '#f97316'], music: ['Music', '#e11d48'], link: ['Link', '#2563eb'], hashtag: ['#hashtag', '#c026d3'],
    poll: ['Poll', '#c026d3'], question: ['Questions', '#c026d3'], countdown: ['Countdown', '#c026d3'], addyours: ['Add Yours', '#db2777'], slider: ['Emoji slider', '#f59e0b'] };
  window.cbDrawSticker = (c, b, x, y, w, h) => { const k = b.kind || 'poll', [nm, col] = IGSTK[k] || IGSTK.poll, R = Math.min(w, h) * .18;
    const rr = (X, Y, W, H, r) => { c.beginPath(); c.roundRect(X, Y, W, H, r); };
    const font = (px, wt = 700) => { c.font = `${wt} ${px}px -apple-system, Helvetica, Arial, sans-serif`; };
    c.save(); c.shadowColor = 'rgba(0,0,0,.22)'; c.shadowBlur = h * .08; c.shadowOffsetY = h * .03; c.textBaseline = 'middle';
    if (k === 'poll' || k === 'question' || k === 'countdown' || k === 'addyours') {
      rr(x, y, w, h, R); c.fillStyle = '#fff'; c.fill(); c.shadowColor = 'transparent';
      const head = k === 'question' ? h * .42 : h * .4; if (k === 'question' || k === 'addyours') { rr(x, y, w, head, [R, R, 0, 0]); const g = c.createLinearGradient(x, y, x + w, y); g.addColorStop(0, '#f43f5e'); g.addColorStop(1, '#a855f7'); c.fillStyle = g; c.fill(); }
      c.fillStyle = k === 'question' || k === 'addyours' ? '#fff' : '#111'; font(Math.min(head * .36, w * .07)); c.textAlign = 'center';
      c.fillText(b.text || (k === 'poll' ? 'Ask a question…' : k === 'question' ? 'Ask me a question' : k === 'countdown' ? 'Countdown' : 'Add yours'), x + w / 2, y + head / 2, w * .9);
      if (k === 'poll') { const oy = y + head, oh = h - head; c.strokeStyle = '#e5e5e5'; c.lineWidth = Math.max(1, h * .008); c.beginPath(); c.moveTo(x, oy); c.lineTo(x + w, oy); c.moveTo(x + w / 2, oy); c.lineTo(x + w / 2, y + h); c.stroke();
        c.fillStyle = '#8e2de2'; font(Math.min(oh * .3, w * .065)); c.fillText(b.a || 'Yes', x + w / 4, oy + oh / 2, w * .45); c.fillStyle = '#e1306c'; c.fillText(b.b || 'No', x + w * .75, oy + oh / 2, w * .45); }
      else if (k === 'question' || k === 'addyours') { c.fillStyle = '#f1f1f1'; rr(x + w * .07, y + head + (h - head) * .22, w * .86, (h - head) * .56, (h - head) * .2); c.fill(); c.fillStyle = '#8a8a8a'; font(Math.min((h - head) * .22, w * .05), 500); c.fillText(k === 'question' ? 'Type something…' : 'Your turn', x + w / 2, y + head + (h - head) / 2, w * .8); }
      else { const cw = w * .2, gap = w * .03, sx = x + (w - (cw * 3 + gap * 2)) / 2, cy = y + head + (h - head) * .14, ch = (h - head) * .66; ['00', '00', '00'].forEach((v, i) => { c.fillStyle = '#111'; rr(sx + i * (cw + gap), cy, cw, ch, ch * .14); c.fill(); c.fillStyle = '#fff'; font(ch * .5); c.fillText(v, sx + i * (cw + gap) + cw / 2, cy + ch / 2); }); }
    } else if (k === 'slider') { rr(x, y, w, h, R); c.fillStyle = '#fff'; c.fill(); c.shadowColor = 'transparent'; font(h * .42, 400); c.textAlign = 'center'; c.fillText('😍', x + h * .5, y + h / 2); c.fillStyle = '#e5e5e5'; rr(x + h, y + h * .44, w - h * 1.3, h * .12, h * .06); c.fill(); const g = c.createLinearGradient(x + h, 0, x + w * .6, 0); g.addColorStop(0, '#f59e0b'); g.addColorStop(1, '#ef4444'); c.fillStyle = g; rr(x + h, y + h * .44, (w - h * 1.3) * .5, h * .12, h * .06); c.fill(); }
    else { rr(x, y, w, h, h * .28); c.fillStyle = '#fff'; c.fill(); c.shadowColor = 'transparent'; const txt = b.text || nm; font(h * .42); c.textAlign = 'left';
      const glyph = { location: '📍', mention: '@', music: '♫', link: '🔗', hashtag: '#' }[k] || '', gw = glyph ? h * .55 : 0, tw = Math.min(w - h * .5 - gw, c.measureText(txt).width), sx = x + (w - tw - gw) / 2;
      c.fillStyle = col; if (glyph) c.fillText(glyph, sx, y + h / 2); c.fillText(txt, sx + gw, y + h / 2, w - h * .5 - gw); }
    c.restore(); };
  /* Shapes drawn in the design: rectangle, ellipse, polygon, star, line, or a pen path.
     A pen path's points are 0–1 of its box: {x,y} with optional curve handles {ix,iy} (in) and {ox,oy} (out). */
  window.cbShapePath = (b, x, y, w, h) => {
    const p = new Path2D(), k = b.shape || 'rect';
    if (k === 'rect') { const r = Math.min(w, h) / 2 * Math.min(1, Math.max(0, b.r || 0)); p.roundRect(x, y, w, h, r); }
    else if (k === 'ellipse') p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    else if (k === 'polygon' || k === 'star') { const n = Math.max(3, Math.min(24, b.sides || (k === 'star' ? 5 : 6))), inner = k === 'star' ? Math.min(.95, Math.max(.1, b.inner || .45)) : 1, m = k === 'star' ? n * 2 : n;
      for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / m, rr = k === 'star' && i % 2 ? inner : 1; const px = x + w / 2 + Math.cos(a) * w / 2 * rr, py = y + h / 2 + Math.sin(a) * h / 2 * rr; i ? p.lineTo(px, py) : p.moveTo(px, py); } p.closePath(); }
    else if (k === 'line') { p.moveTo(x, y + h / 2); p.lineTo(x + w, y + h / 2); }
    else if (k === 'path' && Array.isArray(b.paths) && b.paths.length) { // brush strokes: many small pieces that all wind the same way, so overlaps add up instead of leaving holes
      for (const P of b.paths) { if (!P || P.length < 3) continue; P.forEach((q, i) => i ? p.lineTo(x + q[0] * w, y + q[1] * h) : p.moveTo(x + q[0] * w, y + q[1] * h)); p.closePath(); } }
    else if (k === 'path' && b.d) p.addPath(new Path2D(b.d), new DOMMatrix([w / 1000, 0, 0, h / 1000, x, y])); // several outlines in one shape (letters, cut-outs): a path drawn on a 1000 x 1000 grid
    else if (k === 'path') { const P = b.pts || [], X = (v) => x + v * w, Y = (v) => y + v * h;
      P.forEach((q, i) => { if (!i) { p.moveTo(X(q.x), Y(q.y)); return; } const o = P[i - 1]; p.bezierCurveTo(X(o.ox ?? o.x), Y(o.oy ?? o.y), X(q.ix ?? q.x), Y(q.iy ?? q.y), X(q.x), Y(q.y)); });
      if (b.closed && P.length > 2) { const o = P[P.length - 1], q = P[0]; p.bezierCurveTo(X(o.ox ?? o.x), Y(o.oy ?? o.y), X(q.ix ?? q.x), Y(q.iy ?? q.y), X(q.x), Y(q.y)); p.closePath(); } }
    return p;
  };
  window.cbDrawShape = (c, b, x, y, w, h) => {
    // combined shape (merge / subtract / intersect / exclude): draw the parts into a mask, then paint the fill through it
    if (b.shape === 'compound' && b.parts) { const P = Math.ceil(b.stroke && b.stroke !== 'none' ? (b.sw || 0) : 0) + 1, W = Math.max(1, Math.ceil(w)), H = Math.max(1, Math.ceil(h)), CW = W + 2 * P, CH = H + 2 * P;
      const mk = document.createElement('canvas'); mk.width = CW; mk.height = CH; const m = mk.getContext('2d'); // the combined area
      b.parts.forEach((q, i) => { m.globalCompositeOperation = i === 0 ? 'source-over' : ({ union: 'source-over', subtract: 'destination-out', intersect: 'destination-in', exclude: 'xor' })[b.op] || 'source-over';
        m.fillStyle = '#000';
        if (q.kind === 'text') { // letters as part of the shape (e.g. cut words out of a box): the text fills its own area
          const fm = window._cbFams || {}, fam = q.font === 'head' ? fm.head : q.font === 'body' ? fm.body : (q.font || fm.body || 'Helvetica'), L = String(q.text || '').split('\n'), bx = P + q.x * W, by = P + q.y * H, bw = q.w * W, bh = q.h * H, wt = q.weight || (q.font === 'head' ? 700 : 400);
          let sz = bh / L.length / 1.12; m.font = `${q.italic ? 'italic ' : ''}${wt} ${sz}px "${fam}", Helvetica, sans-serif`; const mw = Math.max(1, ...L.map((t) => m.measureText(q.upper || q.case === 'upper' ? t.toUpperCase() : t).width)); if (mw > bw) sz *= bw / mw;
          m.font = `${q.italic ? 'italic ' : ''}${wt} ${sz}px "${fam}", Helvetica, sans-serif`; m.textBaseline = 'middle'; m.textAlign = q.align === 'left' ? 'left' : q.align === 'right' ? 'right' : 'center';
          const tx = q.align === 'left' ? bx : q.align === 'right' ? bx + bw : bx + bw / 2, lh = sz * 1.12, y0 = by + bh / 2 - (L.length - 1) * lh / 2;
          L.forEach((t, k) => m.fillText(q.upper || q.case === 'upper' ? t.toUpperCase() : t, tx, y0 + k * lh)); return; }
        m.fill(cbShapePath({ ...q, closed: true }, P + q.x * W, P + q.y * H, q.w * W, q.h * H), q.rule || 'nonzero'); });
      const oc = document.createElement('canvas'); oc.width = CW; oc.height = CH; const o = oc.getContext('2d'); o.drawImage(mk, 0, 0); o.globalCompositeOperation = 'source-in';
      if (b.maskImg && (b.maskImg.naturalWidth || b.maskImg.width)) { const im = b.maskImg, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, z = b.maskZ || 1, sc = Math.max(W / iw, H / ih) * z, dw = iw * sc, dh = ih * sc; o.drawImage(im, P + (W - dw) * (b.maskX != null ? b.maskX : .5), P + (H - dh) * (b.maskY != null ? b.maskY : .5), dw, dh); }
      else { o.fillStyle = b.fillGrad ? gradOn(o, b.fillGrad, P, P, W, H) : (b.fill && b.fill !== 'none' ? b.fill : '#000'); o.fillRect(0, 0, CW, CH); }
      if (b.stroke && b.stroke !== 'none' && (b.sw || 0) > 0) { // outline: the area grown by the line width, minus the area itself (centred on the edge)
        const sw = b.sw, ed = document.createElement('canvas'); ed.width = CW; ed.height = CH; const e = ed.getContext('2d'), n = 24;
        for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; e.drawImage(mk, Math.cos(a) * sw / 2, Math.sin(a) * sw / 2); }
        e.globalCompositeOperation = 'source-in'; e.fillStyle = b.stroke; e.fillRect(0, 0, CW, CH);
        const sh = document.createElement('canvas'); sh.width = CW; sh.height = CH; const s2 = sh.getContext('2d'); for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; s2.drawImage(mk, Math.cos(a) * sw / 2, Math.sin(a) * sw / 2); }
        // inner half: keep the stroke where the shrunken area isn't
        const inn = document.createElement('canvas'); inn.width = CW; inn.height = CH; const ii = inn.getContext('2d'); ii.drawImage(mk, 0, 0); ii.globalCompositeOperation = 'destination-in'; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; ii.drawImage(mk, -Math.cos(a) * sw / 2, -Math.sin(a) * sw / 2); }
        e.globalCompositeOperation = 'destination-out'; e.drawImage(inn, 0, 0); o.globalCompositeOperation = 'source-over'; o.drawImage(ed, 0, 0); }
      c.save(); c.globalAlpha = b.opacity != null ? b.opacity : 1; c.drawImage(oc, x - P * (w / W), y - P * (h / H), CW * (w / W), CH * (h / H)); c.restore(); return; }
    const p = cbShapePath(b, x, y, w, h), open = b.shape === 'line' || (b.shape === 'path' && !b.closed && !(Array.isArray(b.paths) && b.paths.length));
    c.save(); c.globalAlpha = b.opacity != null ? b.opacity : 1;
    if (!open && b.fillGrad) { c.fillStyle = gradOn(c, b.fillGrad, x, y, w, h); c.fill(p, b.rule || 'nonzero'); } else if (!open && b.fill && b.fill !== 'none') { c.fillStyle = b.fill; c.fill(p, b.rule || 'nonzero'); }
    // mask: a picture clipped to the shape (cover, moved with maskX/maskY, zoomed with maskZ)
    if (!open && b.maskImg && (b.maskImg.naturalWidth || b.maskImg.width)) { const im = b.maskImg, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, z = b.maskZ || 1, s = Math.max(w / iw, h / ih) * z, dw = iw * s, dh = ih * s;
      c.save(); c.clip(p, b.rule || 'nonzero'); c.drawImage(im, x + (w - dw) * (b.maskX != null ? b.maskX : .5), y + (h - dh) * (b.maskY != null ? b.maskY : .5), dw, dh); c.restore(); }
    if (b.stroke && b.stroke !== 'none' && (b.sw || 0) > 0) { c.strokeStyle = b.stroke; c.lineWidth = b.sw; c.lineJoin = b.join || 'round'; c.lineCap = b.cap || 'round'; if (b.dash) c.setLineDash(b.dash); c.stroke(p); }
    c.restore();
  };
  /* Auto layout: when a field is left empty, the boxes below it (same column) move up to close the gap,
     like Figma auto layout. Boxes marked "Stay in place" (pin), logos and footer boxes (bottom 10%) never move.
     Photo spots only collapse when there's no background design with a cut-out waiting for them.
     Returns a moved copy of the boxes; the saved template is unchanged. */
  window.cbAutoLayout = (t, isEmpty) => {
    const B = (t.boxes || []).map(b => ({ ...b }));
    // the loaded pictures live in hidden fields; carry them over to the copies (losing img made placed images and assets vanish)
    Object.keys(t.boxes || []).forEach(i => { const s = t.boxes[i]; for (const k of ['sampleImg', 'img', 'bgImg', 'maskImg']) if (s[k]) Object.defineProperty(B[i], k, { value: s[k], enumerable: false, configurable: true, writable: true }); });
    if (t.autoLayout === false) return B;
    const pinned = b => b.pin === true || b.type === 'logo' || (b.pin == null && b.y + b.h >= 0.9);
    const over = (a, b) => a.x < b.x + b.w - 0.005 && b.x < a.x + a.w - 0.005;
    const inStack = b => !!(b.group && t.layouts && t.layouts[b.group]);
    for (const b of B) if (inStack(b) && !b.fixed && !b.frame && (b.type === 'text' || b.type === 'photo') && isEmpty(b)) b._gone = true; // the stack closes the gap
    const empt = B.filter(b => !inStack(b) && !b.fixed && !pinned(b) && (b.type === 'text' || (b.type === 'photo' && !(t.bg && t.photoLayer !== 'over'))) && isEmpty(b)).sort((a, b) => a.y - b.y);
    for (const e of empt) {
      e._gone = true;
      const below = B.filter(b => b !== e && !b._gone && !inStack(b) && over(e, b) && b.y >= e.y + e.h - 0.01);
      if (!below.length) continue;
      const next = Math.min(...below.map(b => b.y)), shift = next - e.y;
      if (shift <= 0) continue;
      for (const b of below) if (!pinned(b)) { b.y -= shift; b._moved = true; }
    }
    return B;
  };
  /* Auto layout, like Figma: a group laid out as a stack. t.layouts[group] = { dir: "v"|"h", gap, justify: "start"|"center"|"end"|"between",
     pad (all sides) or padT/padR/padB/padL, align (cross axis), width / height (fraction of the page: fixed size; missing: hug), wrap, rowGap,
     rowAlign, clip, min/max sizes, parent (nested stacks) }. Layers: fillW (stretch across), fillMain (fill the rest), hug (text grows).
     Order follows where the layers sit. The stack starts at its frame, or at its layers' top-left corner. Mutates t.boxes and t.layouts.
     val(b) gives a text layer's words (the client's text in a finished post); empty layers (b._gone) leave no gap. */
  const uz = (v, D, R) => { if (v == null || v === '') return 0; const s = String(v).trim(); return /%$/.test(s) ? parseFloat(s) / 100 * R : (+s || 0) / D; };
  window.cbPads = (o) => { const p = +o.pad || 0, n = (k) => o[k] != null && o[k] !== '' ? +o[k] || 0 : p; return [n('padT'), n('padR'), n('padB'), n('padL')]; };
  window.cbLayoutStacks = (t, br, val) => { const L = t && t.layouts; if (!L) return; const W = t.w || 1080, H = t.h || 1350; br = br || {};
    const live = (q) => !q.hidden && !q._gone && !q._drag;
    for (const g of Object.keys(L)) if (!t.boxes.some((q) => q.group === g) && !Object.values(L).some((o) => o.parent === g)) delete L[g];
    // inner layouts first, so an outer stack moves finished inner stacks as one item
    const depth = (g) => { let d = 0, o = L[g]; while (o && o.parent && L[o.parent] && d < 8) { d++; o = L[o.parent]; } return d; };
    const order = Object.keys(L).sort((a, b) => depth(b) - depth(a)), boxesOf = (g) => { const own = t.boxes.filter((q) => q.group === g); return own.concat(...Object.keys(L).filter((k) => L[k].parent === g).map(boxesOf)); };
    const bb = (B) => { const x = Math.min(...B.map((q) => q.x)), y = Math.min(...B.map((q) => q.y)); return { x, y, w: Math.max(...B.map((q) => q.x + q.w)) - x, h: Math.max(...B.map((q) => q.y + q.h)) - y }; };
    for (const g of order) { if (L[g].free) { const B = boxesOf(g).filter(live); if (B.length) { const r = bb(B); L[g]._size = [r.w, r.h]; } continue; } // a plain group inside a stack: moves as one block, keeps its own arrangement
      const o = L[g], v = o.dir !== 'h', fr = t.boxes.find((q) => q.group === g && q.frame && !q._drag);
      const [pT, pR, pB, pL] = window.cbPads(o), pt = pT / H, pr = pR / W, pb = pB / H, pl = pL / W, gx = (o.gap || 0) / W, gy = (o.gap || 0) / H, rg = (o.rowGap != null ? o.rowGap : o.gap || 0) / H;
      // items: single layers, and nested auto layouts as one block; every one counts for where the stack starts, only shown ones are laid out
      const all = t.boxes.filter((q) => q.group === g && !q.frame && !q.hidden && !q._drag).map((q) => ({ B: [q], one: q }))
        .concat(Object.keys(L).filter((k) => L[k].parent === g).map((k) => ({ B: boxesOf(k).filter((q) => !q.hidden && !q._drag) })).filter((it) => it.B.length));
      if (!all.length) continue;
      const x0 = fr ? fr.x : Math.min(...all.map((it) => bb(it.B).x)) - (o._px != null ? o._px : 0), y0 = fr ? fr.y : Math.min(...all.map((it) => bb(it.B).y)) - (o._py != null ? o._py : 0);
      const items = all.map((it) => ({ ...it, B: it.B.filter(live) })).filter((it) => it.B.length), box = (it) => bb(it.B);
      const fixedW = o.width || null, fixedH = o.height || null, mxW = o.maxW ? uz(o.maxW, W, 1) : null, inner = fixedW ? fixedW - pl - pr : null, innerH = fixedH ? fixedH - pt - pb : null;
      const rw = fixedW ? fixedW - pl - pr : 1, rh = (fixedH || (o.minH ? uz(o.minH, H, 1) : 1)) - pt - pb;
      for (const it of items) { const q = it.one; if (!q) continue;
        if (q.fillW) { if (v) { q.w = inner || Math.max(...items.filter((z) => z !== it).map((z) => box(z).w), q.w); if (mxW) q.w = Math.min(q.w, mxW - pl - pr); if (o.minW) q.w = Math.max(q.w, uz(o.minW, W, 1) - pl - pr); } else if (innerH) q.h = innerH; }
        if (q.minW) q.w = Math.max(q.w, uz(q.minW, W, rw)); if (q.maxW) q.w = Math.min(q.w, uz(q.maxW, W, rw)); // width first, so text wraps at its final width
        if (q.type === 'text' && q.hug !== false && window.cbTextHeight) { const s = val ? val(q) : (q.text || q.sample || q.ph || q.label || ''); q.h = Math.max(.02, window.cbTextHeight(q, s, q.w * W, br) / H); }
        if (q.minW) q.w = Math.max(q.w, uz(q.minW, W, rw)); if (q.maxW) q.w = Math.min(q.w, uz(q.maxW, W, rw)); if (q.minH) q.h = Math.max(q.h, uz(q.minH, H, rh)); if (q.maxH) q.h = Math.min(q.h, uz(q.maxH, H, rh)); }
      if (!items.length) { o._size = [pl + pr, pt + pb]; if (fr && val) fr._gone = true; continue; }
      items.sort((a, b) => { const A = box(a), B = box(b); return v ? (A.y + A.h / 2) - (B.y + B.h / 2) : (A.x + A.w / 2) - (B.x + B.w / 2); });
      // the main-axis room when the stack has a set size (fixed, or a minimum)
      const main = v ? (fixedH ? innerH : o.minH ? uz(o.minH, H, 1) - pt - pb : null) : (fixedW ? inner : o.minW ? uz(o.minW, W, 1) - pl - pr : null);
      { const F = items.filter((it) => it.one && it.one.fillMain);
        if (main && F.length && !(o.wrap && !v)) { const used = items.filter((it) => !F.includes(it)).reduce((a, it) => a + (v ? box(it).h : box(it).w), 0) + (items.length - 1) * (v ? gy : gx), each = Math.max(.01, (main - used) / F.length);
          F.forEach((it) => { if (v) it.one.h = each; else it.one.w = each; }); } }
      const move = (it, nx, ny) => { const r = box(it), dx = nx - r.x, dy = ny - r.y; it.B.forEach((q) => { q.x += dx; q.y += dy; }); };
      // spread along the main axis: start / centre / end, or space between (Figma's "Auto" spacing)
      const spread = (sizes, gap) => { const n = sizes.length, used = sizes.reduce((a, s) => a + s, 0) + (n - 1) * gap, room = main != null ? main - used : 0, j = o.justify || 'start';
        if (room <= 0 || j === 'start') return [0, gap]; if (j === 'between') return n > 1 ? [0, gap + room / (n - 1)] : [0, gap]; return [j === 'center' ? room / 2 : room, gap]; };
      let endX, endY;
      if (v) { const cross = inner || Math.max(...items.map((it) => box(it).w)), [off, step] = spread(items.map((it) => box(it).h), gy); let at = y0 + pt + off;
        for (const it of items) { const r = box(it); move(it, x0 + pl + (o.align === 'center' ? (cross - r.w) / 2 : o.align === 'end' ? cross - r.w : 0), at); at += r.h + step; }
        endY = fixedH ? y0 + fixedH - pb : at - step; endX = x0 + pl + cross; }
      else { const lim = o.wrap ? (fixedW ? x0 + fixedW - pr : mxW ? x0 + mxW - pr : 1 - pr) : Infinity, cross = innerH; let rowY = y0 + pt, maxX = x0 + pl;
        const rows = []; { let row = [], at = x0 + pl; for (const it of items) { const r = box(it); if (row.length && at + r.w > lim + 1e-6) { rows.push(row); row = []; at = x0 + pl; } row.push(it); at += r.w + gx; } rows.push(row); }
        for (const row of rows) { const rH = o.wrap || !cross ? Math.max(...row.map((it) => box(it).h)) : cross, [off, step] = o.wrap ? [0, gx] : spread(row.map((it) => box(it).w), gx);
          let at = x0 + pl + off; const rowW = row.reduce((a, it) => a + box(it).w, 0) + (row.length - 1) * step, room = o.wrap && lim !== Infinity ? lim - (x0 + pl) - rowW : 0, sh = o.rowAlign === 'center' ? room / 2 : o.rowAlign === 'end' ? room : 0;
          for (const it of row) { const r = box(it); move(it, at + sh, rowY + (o.align === 'center' ? (rH - r.h) / 2 : o.align === 'end' ? rH - r.h : 0)); at += r.w + step; maxX = Math.max(maxX, at - step + sh); }
          rowY += rH + rg; }
        endY = fixedH ? y0 + fixedH - pb : rowY - rg; endX = fixedW ? x0 + fixedW - pr : maxX; }
      let SW = endX - x0 + pr, SH = endY - y0 + pb; // the stack's size, clamped to its min / max
      if (fixedW) SW = fixedW; if (fixedH) SH = fixedH;
      if (o.minW) SW = Math.max(SW, uz(o.minW, W, 1)); if (mxW) SW = Math.min(SW, mxW); if (o.minH) SH = Math.max(SH, uz(o.minH, H, 1)); if (o.maxH) SH = Math.min(SH, uz(o.maxH, H, 1));
      o._size = [SW, SH]; if (fr) { fr.w = SW; fr.h = SH; }
      const clipR = o.clip ? [x0, y0, SW, SH] : null; for (const it of all) it.B.forEach((q) => { if (clipR) q._clip = clipR; else delete q._clip; });
      o._px = pl; o._py = pt; } };
  // load each template's background and on-brand placeholder photos (kept off the saved data)
  /* Safari gives SVGs saved without width/height a size of 0, so they never draw: read the viewBox and give them a size */
  // SVGs: always redraw at their real proportions (from the viewBox) and large enough to stay sharp.
  // A missing or tiny width/height (icons are often 24×24, or Chrome's 300×150 default) made them squashed or blurry on the artboard.
  window.cbSizedImg = async (im, src) => { if (!im || !/svg/i.test(src || im.src || '') || im._cbSized) return im;
    try { let txt = await (await fetch(src || im.src)).text(); const vb = (txt.match(/viewBox\s*=\s*["']([^"']+)["']/i) || [])[1], n = vb ? vb.trim().split(/[\s,]+/).map(Number) : null;
      const wa = +((txt.match(/<svg\b[^>]*\swidth\s*=\s*["']([\d.]+)(px)?["']/i) || [])[1]), ha = +((txt.match(/<svg\b[^>]*\sheight\s*=\s*["']([\d.]+)(px)?["']/i) || [])[1]);
      let W = n && n[2] > 0 ? n[2] : wa || 1000, H = n && n[3] > 0 ? n[3] : ha || 1000; const k = 2000 / Math.max(W, H); W = Math.round(W * k); H = Math.round(H * k);
      if (!vb && wa && ha) txt = txt.replace(/<svg\b/i, `<svg viewBox="0 0 ${wa} ${ha}"`);
      txt = txt.replace(/<svg\b([^>]*)>/i, (m, at) => '<svg' + at.replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, '') + ` width="${W}" height="${H}">`);
      const u = URL.createObjectURL(new Blob([txt], { type: 'image/svg+xml' })); const i2 = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; });
      if (i2 && i2.naturalWidth) { i2._cbSized = 1; return i2; } return im; } catch (e) { return im; } };
  window.cbPrepTemplate = async (t, load) => {
    if (t.bg && !t.bgImg) t.bgImg = await load(t.bg);
    for (const b of t.boxes || []) if ((b.type === 'image' || b.type === 'device') && b.url && !b.img) Object.defineProperty(b, 'img', { value: await window.cbSizedImg(await load(b.url), b.url), writable: true, enumerable: false, configurable: true });
    for (const b of t.boxes || []) if ((b.type === 'shape' || b.type === 'text') && b.mask && !b.maskImg) Object.defineProperty(b, 'maskImg', { value: await load(b.mask), writable: true, enumerable: false, configurable: true });
    for (const b of t.boxes || []) if (b.type === 'photo' && b.samplePhoto && !b.sampleImg) Object.defineProperty(b, 'sampleImg', { value: await load(b.samplePhoto), writable: true, enumerable: false, configurable: true });
    return t;
  };
  window.cbTemplateFonts = ts => [...new Set([].concat(...ts.map(t => (t.boxes || []).filter(b => b.type === 'text' && b.font && b.font !== 'head' && b.font !== 'body').map(b => b.font))))];
  /* Figma-style text box: font, weight, size, line height (px, 0 = auto), letter spacing (%),
     align left/center/right/justify, valign top/middle/bottom, decoration, case,
     resize: 'fixed' (shrink to fit the box) | 'height' (wrap, grow down) | 'width' (one line, shrink to width),
     paragraph spacing (px). */
  const CASE = { upper: s => s.toUpperCase(), lower: s => s.toLowerCase(), title: s => s.toLowerCase().replace(/(^|[\s\-‘“"(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) };
  /* *words in stars* take the box's second style (b.alt: italic, colour, font, weight) — mixed styles in one box */
  function richBox(c, v, b, fam, x, y, w, h) {
    const A = { italic: true, ...(b.alt || {}) }, size0 = b.size || 60, wt = b.weight || 400, min = Math.max(10, Math.round(size0 * .4)), mode = b.resize || 'fixed', base0 = c.fillStyle;
    const lhOf = s => b.lhPx ? b.lhPx * s / size0 : s * (b.lh || 1.15);
    const fontOf = (alt, s) => alt ? `${A.italic ? 'italic ' : ''}${A.weight || wt} ${s * (A.scale || 1)}px "${b._altFam || fam}", Georgia, serif` : `${b.italic ? 'italic ' : ''}${wt} ${s}px "${fam}", Helvetica, sans-serif`;
    if (CASE[b.case]) v = CASE[b.case](v);
    const toks = []; String(v).split('\n').forEach((par, pi) => { par.split(/(\*[^*]*\*)/).forEach(seg => { const alt = /^\*[^*]*\*$/.test(seg); (alt ? seg.slice(1, -1) : seg).split(/(\s+)/).forEach(q => { if (q) toks.push({ t: q, alt, p: pi, sp: /^\s+$/.test(q) }); }); }); toks.push({ br: 1, p: pi + 1 }); });
    const mw = (tk, s) => { c.font = fontOf(tk.alt, s); if ('letterSpacing' in c) c.letterSpacing = ((b.ls || 0) / 100 * s) + 'px'; return c.measureText(tk.sp ? ' ' : tk.t).width; };
    const wrap = s => { const L = []; let cur = [], cw = 0; const push = () => { while (cur.length && cur[cur.length - 1].sp) { cw -= cur.pop().w; } L.push({ items: cur, w: cw }); cur = []; cw = 0; };
      for (const tk of toks) { if (tk.br) { push(); continue; } const ww = mw(tk, s); if (tk.sp && !cur.length) continue; if (!tk.sp && cw + ww > w && cur.length && mode !== 'width') push(); if (tk.sp && !cur.length) continue; cur.push({ ...tk, w: ww }); cw += ww; } return L; };
    let s = size0, lines = wrap(s); if (mode !== 'height') while (s > min && (lines.length * lhOf(s) > h + .5 || lines.some(l => l.w > w + .5))) { s -= 2; lines = wrap(s); }
    const lh = lhOf(s), tot = lines.length * lh; let yy = b.valign === 'bottom' ? y + h - tot : b.valign === 'middle' ? y + (h - tot) / 2 : y;
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    for (const l of lines) { let xx = b.align === 'center' ? x + (w - l.w) / 2 : b.align === 'right' ? x + w - l.w : x; const base = yy + lh / 2 + s * .35;
      for (const it of l.items) { c.font = fontOf(it.alt, s); c.fillStyle = it.alt && A.color ? A.color : base0; if (!it.sp) c.fillText(it.t, xx, base); xx += it.w; } yy += lh; }
    c.fillStyle = base0; if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  // lists: every line becomes a bullet (•) or a numbered item
  const listed = (v, b) => { if (!b.list) return String(v); let n = 0; return String(v).split('\n').map(l => !l.trim() ? l : (b.list === 'number' ? (++n) + '.\u2002' : '•\u2002') + l.replace(/^\s*([•\-–]|\d+[.)])\s*/, '')).join('\n'); };
  // how tall a text layer needs to be to show all its words at its own size (for auto layout "hug"); px on the design
  let _mc = null;
  window.cbTextHeight = (b, v, wPx, brand) => { const f = (brand && brand.fonts) || [], head = (f.find(x => /head|title|display/i.test(x.use || '')) || f[0] || {}).name || 'Georgia', body = (f.find(x => /body|text/i.test(x.use || '')) || f[1] || f[0] || {}).name || 'Helvetica';
    const fam = b.font === 'head' ? head : b.font === 'body' ? body : (b.font || body), s = b.size || 60, wt = b.weight || (b.font === 'head' ? 700 : 400), lh = b.lhPx ? b.lhPx : s * (b.lh || 1.15), ps = (b.para || 0);
    _mc = _mc || document.createElement('canvas').getContext('2d'); const c = _mc; c.font = `${b.italic ? 'italic ' : ''}${wt} ${s}px "${fam}", Helvetica, sans-serif`; if ('letterSpacing' in c) c.letterSpacing = ((b.ls || 0) / 100 * s) + 'px';
    if (b.list || /\*[^*]+\*|\{s\w+\|/.test(String(v || ''))) return runsBox(c, String(v || ''), { ...b, _head: head, _body: body, _ls: b.list === 'brand' ? (brand && brand.listStyle) || null : null }, fam, 0, 0, wPx, 1e6, true) + s * .25;
    let t = String(v || ''); if (CASE[b.case]) t = CASE[b.case](t); let n = 0; const pars = t.split('\n');
    for (const par of pars) { const ws = par.split(/\s+/).filter(Boolean); if (!ws.length) { n++; continue; } let line = ''; for (const wd of ws) { const tt = line ? line + ' ' + wd : wd; if (c.measureText(tt).width > wPx && line) { n++; line = wd; } else line = tt; } n++; }
    return n * lh + Math.max(0, pars.length - 1) * ps + s * .25; };

  /* Rich text: several styles in one box and lists.
     Markup: *words* = the accent style (b.alt); {s1|words} = style s1 from b.styles {s1:{color,weight,italic,font,underline,bg}}.
     Lists (b.list: bullet | number | brand): one item per line, marker in its own column, wrapped lines start under the text (hanging indent).
     "brand" uses the brand's list look (brand.listStyle): {marker: diamond|circle|ring|square|dash|check|star|number|bullet, color, stroke, size (× text size), line: {color, width}} */
  const MK = { bullet: 'circle' };
  function drawMarker(c, kind, cx, cy, r, fill, stroke, sw) { c.save(); c.beginPath();
    if (kind === 'diamond') { c.moveTo(cx, cy - r); c.lineTo(cx + r, cy); c.lineTo(cx, cy + r); c.lineTo(cx - r, cy); c.closePath(); }
    else if (kind === 'square') c.rect(cx - r * .8, cy - r * .8, r * 1.6, r * 1.6);
    else if (kind === 'dash') c.rect(cx - r, cy - r * .18, r * 2, r * .36);
    else if (kind === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; c.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); } c.closePath(); }
    else if (kind === 'check') { c.moveTo(cx - r * .8, cy); c.lineTo(cx - r * .2, cy + r * .6); c.lineTo(cx + r * .9, cy - r * .7); c.lineWidth = Math.max(2, r * .35); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = fill; c.stroke(); c.restore(); return; }
    else c.arc(cx, cy, kind === 'ring' ? r * .8 : r * .7, 0, Math.PI * 2);
    if (kind === 'ring') { c.lineWidth = Math.max(2, r * .3); c.strokeStyle = fill; c.stroke(); } else { c.fillStyle = fill; c.fill(); if (stroke && sw) { c.lineWidth = sw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.stroke(); } }
    c.restore(); }
  function runsBox(c, v, b, fam, x, y, w, h, measureOnly) {
    const size0 = b.size || 60, wt = b.weight || 400, mode = b.resize || 'fixed', min = Math.max(10, Math.round(size0 * .4)), base0 = c.fillStyle, ps = b.para || 0;
    const A = { italic: true, ...(b.alt || {}) }, S = b.styles || {}, famOf = (f) => !f ? fam : f === 'head' ? (b._head || fam) : f === 'body' ? (b._body || fam) : f;
    const styleOf = (k) => k === 'alt' ? { italic: A.italic, weight: A.weight || wt, color: A.color, fam: b._altFam || famOf(A.font), scale: A.scale || 1 } : k && S[k] ? { italic: !!S[k].italic, weight: S[k].weight || wt, color: S[k].color, fam: famOf(S[k].font), underline: S[k].underline, bg: S[k].bg, scale: 1 } : { italic: !!b.italic, weight: wt, fam, scale: 1 };
    const lhOf = (s) => b.lhPx ? b.lhPx * s / size0 : s * (b.lh || 1.15);
    if (CASE[b.case]) v = CASE[b.case](v.replace(/\{(s\w+)\|/g, '\u0001$1\u0002')).replace(/\u0001(\w+)\u0002/g, (m, k) => '{' + k.toLowerCase() + '|');
    // paragraphs → tokens with a style key
    const pars = String(v).split('\n').map((par) => { const out = []; const re = /\{(s\w+)\|([^}]*)\}|\*([^*]*)\*/g; let i = 0, m; const push = (t, k) => t.split(/(\s+)/).forEach((q) => { if (q) out.push({ t: q, k, sp: /^\s+$/.test(q) }); });
      while ((m = re.exec(par))) { if (m.index > i) push(par.slice(i, m.index), ''); push(m[1] ? m[2] : m[3], m[1] || 'alt'); i = re.lastIndex; } if (i < par.length) push(par.slice(i), ''); return out; });
    const ls = b._ls || {}, list = b.list ? (b.list === 'brand' ? (ls.marker || 'diamond') : b.list === 'number' ? 'number' : MK[b.list] || b.list) : null;
    const set = (st, s) => { c.font = `${st.italic ? 'italic ' : ''}${st.weight} ${s * st.scale}px "${st.fam}", Helvetica, sans-serif`; if ('letterSpacing' in c) c.letterSpacing = ((b.ls || 0) / 100 * s) + 'px'; };
    const layout = (s) => { const ind = list ? s * (list === 'number' ? 1.6 : (ls.size || .55) * 2 + .5) : 0, lw = w - ind, lines = []; let n = 0;
      pars.forEach((tk, pi) => { const item = list && tk.some((q) => !q.sp) ? ++n : 0; let cur = [], cw = 0; const flush = (first) => { while (cur.length && cur[cur.length - 1].sp) cw -= cur.pop().w; lines.push({ items: cur, w: cw, p: pi, item: first ? item : 0, ind }); cur = []; cw = 0; };
        let first = true; for (const q of tk) { const st = styleOf(q.k); set(st, s); const ww = c.measureText(q.sp ? ' ' : q.t).width; if (q.sp && !cur.length) continue; if (!q.sp && cw + ww > lw && cur.length && mode !== 'width') { flush(first); first = false; } if (q.sp && !cur.length) continue; cur.push({ ...q, w: ww, st }); cw += ww; }
        flush(first); });
      const lh = lhOf(s), gap = ps * s / size0 + (list ? (ls.gap || 0) * s : 0), tot = lines.length * lh + Math.max(0, pars.length - 1) * gap; return { lines, lh, gap, tot, ind }; };
    let s = size0, L = layout(s); if (mode !== 'height' && !measureOnly) while (s > min && (L.tot > h + .5 || L.lines.some((l) => l.w > w - l.ind + .5))) { s -= 2; L = layout(s); }
    if (measureOnly) return L.tot;
    let yy = b.valign === 'bottom' ? y + h - L.tot : b.valign === 'middle' ? y + (h - L.tot) / 2 : y; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    const mcol = ls.color || base0, ms = s * (ls.size || .55) / 2 * 1.3, mx = x + (list === 'number' ? 0 : ms), marks = [];
    { let y2 = yy, pp = L.lines[0] && L.lines[0].p; for (const l of L.lines) { if (l.p !== pp) { y2 += L.gap; pp = l.p; } if (l.item) marks.push(y2 + L.lh / 2); y2 += L.lh; } }
    // brand lists can join their markers with a line (a timeline), drawn under the markers
    if (list && list !== 'number' && ls.line && marks.length > 1) { const lw2 = Math.max(2, (ls.line.width || 4)); c.fillStyle = ls.line.color || mcol; c.fillRect(mx - lw2 / 2, marks[0], lw2, marks[marks.length - 1] - marks[0]); }
    let prevP = L.lines[0] && L.lines[0].p;
    for (const l of L.lines) { if (l.p !== prevP) { yy += L.gap; prevP = l.p; } const base = yy + L.lh / 2 + s * .35, tx = x + l.ind;
      let xx = b.align === 'center' ? tx + (w - l.ind - l.w) / 2 : b.align === 'right' ? tx + w - l.ind - l.w : tx;
      if (l.item) { const cy = yy + L.lh / 2;
        if (list === 'number') { const st = styleOf(''); set({ ...st, weight: Math.max(700, st.weight) }, s); c.fillStyle = (b.markerColors && b.markerColors[l.item - 1]) || mcol; c.fillText(l.item + '.', x, base); }
        else drawMarker(c, list, mx, cy, ms, (b.markerColors && b.markerColors[l.item - 1]) || mcol, ls.stroke, ls.stroke ? Math.max(2, s * .06) : 0); }
      for (const it of l.items) { set(it.st, s); if (it.st.bg && !it.sp) { c.fillStyle = it.st.bg; c.fillRect(xx - s * .08, yy + L.lh * .1, it.w + s * .16, L.lh * .8); }
        c.fillStyle = it.st.color || base0; if (!it.sp) { c.fillText(it.t, xx, base); if (it.st.underline) c.fillRect(xx, base + s * .12, it.w, Math.max(2, s * .06)); } xx += it.w; }
      yy += L.lh; }
    c.fillStyle = base0; if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  window.cbRunsHeight = (c, v, b, fam, w) => runsBox(c, v, b, fam, 0, 0, w, 1e6, true);
  function textBox(c, v, b, fam, x, y, w, h) {
    if (b.list || /\*[^*]+\*|\{s\w+\|/.test(String(v))) return runsBox(c, String(v), b, fam, x, y, w, h);
    if (/\*[^*]+\*/.test(String(v))) return richBox(c, String(v), b, fam, x, y, w, h);
    v = String(v); if (b.upper && !b.case) b.case = 'upper'; if (CASE[b.case]) v = CASE[b.case](v);
    const size0 = b.size || 60, wt = b.weight || 400, mode = b.resize || 'fixed', min = Math.max(10, Math.round(size0 * .4));
    const lhOf = s => b.lhPx ? b.lhPx * s / size0 : s * (b.lh || 1.15), ps = b.para || 0;
    const set = s => { c.font = `${b.italic ? 'italic ' : ''}${wt} ${s}px "${fam}", Helvetica, sans-serif`; if ('letterSpacing' in c) c.letterSpacing = ((b.ls || 0) / 100 * s) + 'px'; };
    const wrap = s => { set(s); const out = [];
      String(v).split(/\n/).forEach((par, pi) => { if (mode === 'width') { out.push({ t: par, p: pi, last: true }); return; }
        let line = ''; const words = par.split(/\s+/).filter(Boolean); if (!words.length) { out.push({ t: '', p: pi, last: true }); return; }
        for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (c.measureText(t).width > w && line) { out.push({ t: line, p: pi }); line = wd; } else line = t; }
        out.push({ t: line, p: pi, last: true }); });
      return out; };
    const height = (ls, s) => ls.length * lhOf(s) + (new Set(ls.map(l => l.p)).size - 1) * ps * s / size0;
    let s = size0, lines = wrap(s);
    if (mode !== 'height') while (s > min && (height(lines, s) > h + .5 || lines.some(l => c.measureText(l.t).width > w + .5))) { s -= 2; lines = wrap(s); }
    const lh = lhOf(s), tot = height(lines, s);
    let yy = b.valign === 'bottom' ? y + h - tot : b.valign === 'middle' ? y + (h - tot) / 2 : y;
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    let prevP = lines[0] && lines[0].p;
    for (const l of lines) {
      if (l.p !== prevP) { yy += ps * s / size0; prevP = l.p; }
      const base = yy + lh / 2 + s * .35, tw = c.measureText(l.t).width;
      if (b.align === 'justify' && !l.last && l.t.includes(' ')) {
        const ws = l.t.split(' '), gaps = ws.length - 1, wsum = ws.reduce((a, q) => a + c.measureText(q).width, 0), gap = (w - wsum) / gaps; let xx = x;
        ws.forEach(q => { if (b.outline) { c.save(); c.lineWidth = b.outline * s / size0; c.strokeStyle = c.fillStyle; c.strokeText(q, xx, base); c.restore(); } else c.fillText(q, xx, base); xx += c.measureText(q).width + gap; });
        if (b.deco) deco(c, b.deco, x, base, w, s);
      } else {
        const xx = b.align === 'center' ? x + (w - tw) / 2 : b.align === 'right' ? x + w - tw : x;
        if (b.outline) { c.save(); c.lineWidth = b.outline * s / size0; c.strokeStyle = c.fillStyle; c.lineJoin = 'round'; c.strokeText(l.t, xx, base); c.restore(); } else c.fillText(l.t, xx, base); if (b.deco && l.t) deco(c, b.deco, xx, base, tw, s);
      }
      yy += lh;
    }
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  function deco(c, kind, x, base, w, s) { const t = Math.max(1.5, s / 16); c.fillRect(x, kind === 'strike' ? base - s * .3 : base + s * .12, w, t); }
  window.cbRender = (canvas, id, brand, F, photo, logoImg, style) => {
    canvas.width = W; canvas.height = H; const c = canvas.getContext('2d'), P = cbPalette(brand, style), { head, body } = fontsOf(brand);
    const HF = `700 $px "${head}", Georgia, serif`, BF = `400 $px "${body}", Helvetica, sans-serif`, BF6 = `600 $px "${body}", Helvetica, sans-serif`;
    F = F || {}; c.fillStyle = P.bg; c.fillRect(0, 0, W, H);
    if (id === 'release') {
      const ph = 860; if (photo) cover(c, photo, 0, 0, W, ph); else { c.fillStyle = P.dark; c.fillRect(0, 0, W, ph); }
      c.fillStyle = P.ink; let y = fit(c, F.title || 'Product name', HF, 80, ph + 64, W - 160, 200, 104, { min: 48 });
      c.globalAlpha = .9; y = fit(c, F.line, BF, 80, y + 14, W - 160, 110, 42, { min: 26, lh: 1.3 }); c.globalAlpha = 1;
      if (F.when) { c.fillStyle = P.pop; fit(c, F.when, BF6, 80, H - 110, 600, 50, 36, { min: 24 }); }
      logo(c, logoImg, W - 80, H - 88, 190, 84, 'right');
    } else if (id === 'notice') {
      c.strokeStyle = P.pop; c.lineWidth = 6; c.strokeRect(48, 48, W - 96, H - 96);
      logo(c, logoImg, W / 2, 200, 300, 150);
      c.fillStyle = P.ink; let y = fit(c, F.title || 'Headline', HF, 130, 340, W - 260, 380, 112, { min: 50, align: 'center' });
      c.fillStyle = P.pop; c.fillRect(W / 2 - 60, y + 30, 120, 6);
      c.fillStyle = P.ink; fit(c, F.body, BF, 150, y + 80, W - 300, 1080 - y - 80, 44, { min: 26, lh: 1.4, align: 'center' });
      if (F.foot) { c.fillStyle = P.pop; fit(c, F.foot, BF6, 130, 1140, W - 260, 60, 38, { min: 24, align: 'center' }); }
    } else if (id === 'event') {
      if (photo) { cover(c, photo, 0, 0, W, H); const g = c.createLinearGradient(0, H * .25, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.82)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
      const ink = photo ? '#ffffff' : P.ink, pop = photo ? P.light : P.pop;
      // date tile
      c.fillStyle = photo ? P.accent : P.dark; c.fillRect(80, 80, 420, 190);
      c.fillStyle = onColor(photo ? P.accent : P.dark, [P.dark, P.light, '#000', '#fff']); fit(c, F.date || 'Date', HF, 110, 105, 360, 140, 76, { min: 34 });
      c.fillStyle = ink; let y = fit(c, F.title || 'Event name', HF, 80, 640, W - 160, 340, 120, { min: 54, bottom: 1 });
      c.fillStyle = pop; y = fit(c, F.time, BF6, 80, 1010, W - 160, 60, 44, { min: 26 });
      c.fillStyle = ink; fit(c, F.place, BF, 80, 1080, W - 400, 120, 40, { min: 24, lh: 1.3 });
      logo(c, logoImg, W - 80, H - 110, 220, 100, 'right');
    } else if (id === 'sale') {
      const ph = photo ? 520 : 0; if (photo) cover(c, photo, 0, H - ph, W, ph);
      logo(c, logoImg, 80, 140, 260, 110, 'left');
      c.fillStyle = P.ink; let y = fit(c, F.offer || 'Offer', HF, 80, 230, W - 160, photo ? 330 : 470, 250, { min: 90 });
      c.fillStyle = P.pop; c.fillRect(80, y + 20, 160, 8);
      c.fillStyle = P.ink; y = fit(c, F.title || 'On what', BF6, 80, y + 60, W - 160, 170, 60, { min: 30, lh: 1.2 });
      if (F.until) { c.globalAlpha = .85; fit(c, F.until, BF, 80, y + 18, W - 160, 60, 40, { min: 24 }); c.globalAlpha = 1; }
    }
    return canvas;
  };
})();

/* Device frames (phone, tablet, laptop, browser) with a screen that holds an image.
   The screen is the editable part: the designer drops an image in, and when b.slot is on the client can replace it. */
window.cbDrawDevice = function (c, b, im, x, y, w, h, preview, cover) {
  const rr = (X, Y, W, H, R) => { c.beginPath(); c.roundRect(X, Y, W, H, Math.max(0, Math.min(R, W / 2, H / 2))); };
  const k = b.kind || 'phone', fc = b.frame || '#14100f', sc = b.screenBg || '#ffffff';
  const lin = (x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const shade = (on) => { if (on && b.shadow !== false) { c.shadowColor = 'rgba(0,0,0,.30)'; c.shadowBlur = w * .05; c.shadowOffsetY = w * .025; } else c.shadowColor = 'transparent'; };
  const rim = (X, Y, W, H, R, lw) => { rr(X, Y, W, H, R); c.lineWidth = lw; c.strokeStyle = lin(X, Y, X + W, Y + H, [[0, '#d9d6d2'], [.5, '#8f8b87'], [1, '#cfcac5']]); c.stroke(); };
  c.save(); c.globalAlpha = b.opacity != null ? b.opacity : 1;
  let S; // screen [x, y, w, h, radius]
  if (k === 'laptop') {
    const lw = w * .82, lx = x + (w - lw) / 2, lh = h * .9, R = lw * .03;
    shade(true); rr(lx, y, lw, lh, R); c.fillStyle = fc; c.fill(); shade(false);
    rim(lx, y, lw, lh, R, Math.max(1, w * .004));
    const bz = lw * .034; S = [lx + bz, y + bz * 1.25, lw - bz * 2, lh - bz * 2.4, R * .25];
    c.fillStyle = '#2a2a2a'; c.beginPath(); c.arc(lx + lw / 2, y + bz * .62, Math.max(1, bz * .16), 0, 7); c.fill();
    // hinge and the aluminium base, a little wider than the lid
    c.fillStyle = lin(0, y + lh, 0, y + lh + h * .02, [[0, '#4a4744'], [1, '#77726e']]); c.fillRect(lx + lw * .02, y + lh - 1, lw * .96, h * .02);
    const by = y + lh + h * .012, bh = y + h - by;
    shade(true); c.beginPath(); c.moveTo(x, by); c.lineTo(x + w, by); c.lineTo(x + w, by + bh * .45); c.quadraticCurveTo(x + w, by + bh, x + w * .97, by + bh); c.lineTo(x + w * .03, by + bh); c.quadraticCurveTo(x, by + bh, x, by + bh * .45); c.closePath();
    c.fillStyle = lin(0, by, 0, by + bh, [[0, b.base || '#e4e1de'], [.5, b.base || '#cbc7c3'], [1, '#9a9692']]); c.fill(); shade(false); c.lineWidth = Math.max(1.5, w * .006); c.lineJoin = 'round'; c.strokeStyle = fc; c.stroke();
    c.fillStyle = 'rgba(0,0,0,.16)'; rr(x + w * .42, by, w * .16, bh * .38, bh * .2); c.fill();
  } else if (k === 'browser') {
    const R = w * .016, bar = Math.min(h * .1, w * .07);
    shade(true); rr(x, y, w, h, R); c.fillStyle = '#ffffff'; c.fill(); shade(false);
    c.save(); rr(x, y, w, h, R); c.clip(); c.fillStyle = b.frame || '#ecebe9'; c.fillRect(x, y, w, bar); c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(x, y + bar - 1, w, 1); c.restore();
    ['#ff5f57', '#febc2e', '#28c840'].forEach((d, i) => { c.beginPath(); c.arc(x + bar * (.6 + i * .5), y + bar / 2, bar * .15, 0, 7); c.fillStyle = d; c.fill(); });
    const ux = x + bar * 2.3, uw = w - bar * 3.4; c.fillStyle = 'rgba(255,255,255,.9)'; rr(ux, y + bar * .22, uw, bar * .56, bar * .28); c.fill(); c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = 'rgba(0,0,0,.45)'; c.font = `500 ${Math.max(8, bar * .3)}px Helvetica`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.url || 'yourbrand.com', ux + uw / 2, y + bar / 2);
    rr(x, y, w, h, R); c.strokeStyle = 'rgba(0,0,0,.14)'; c.lineWidth = Math.max(1, w * .002); c.stroke();
    S = [x, y + bar, w, h - bar, 0];
  } else {
    const tab = k === 'tablet', R = w * (tab ? .055 : .16), rimW = w * (tab ? .01 : .016), bz = w * (tab ? .05 : .05);
    if (!tab) { c.fillStyle = '#8f8b87'; [[.2, .07], [.3, .11], [.43, .11]].forEach(([t, l]) => rr(x - w * .012, y + h * t, w * .02, h * l, w * .01) || c.fill()); rr(x + w * .992, y + h * .3, w * .02, h * .16, w * .01); c.fill(); }
    shade(true); rr(x, y, w, h, R); c.fillStyle = lin(x, y, x + w, y + h, [[0, '#cfcac5'], [.5, '#8a8682'], [1, '#c6c1bc']]); c.fill(); shade(false);
    rr(x + rimW, y + rimW, w - rimW * 2, h - rimW * 2, R - rimW); c.fillStyle = fc; c.fill();
    S = [x + bz, y + bz, w - bz * 2, h - bz * 2, Math.max(2, R - bz)];
    if (tab) { c.fillStyle = '#2a2a2a'; c.beginPath(); c.arc(x + w / 2, y + bz * .55, Math.max(1, bz * .14), 0, 7); c.fill(); }
  }
  c.save(); rr(S[0], S[1], S[2], S[3], S[4]); c.clip(); c.fillStyle = sc; c.fillRect(S[0], S[1], S[2], S[3]);
  if (im && (im.naturalWidth || im.width)) { if (b.fit === 'contain') { const sc2 = Math.min(S[2] / (im.naturalWidth || im.width), S[3] / (im.naturalHeight || im.height)), dw = (im.naturalWidth || im.width) * sc2, dh = (im.naturalHeight || im.height) * sc2; c.drawImage(im, S[0] + (S[2] - dw) / 2, S[1] + (S[3] - dh) / 2, dw, dh); } else cover(c, im, S[0], S[1], S[2], S[3]); }
  else if (preview) { c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(S[0], S[1], S[2], S[3]); c.fillStyle = 'rgba(0,0,0,.4)'; c.font = `600 ${Math.max(12, S[2] * .06)}px Helvetica`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.slot ? (b.label || 'Screen') : 'Add a screen image', S[0] + S[2] / 2, S[1] + S[3] / 2); }
  if (k !== 'browser') { c.fillStyle = lin(S[0], S[1], S[0] + S[2] * .6, S[1] + S[3] * .6, [[0, 'rgba(255,255,255,.10)'], [.5, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(S[0], S[1], S[2], S[3]); }
  c.restore();
  if (k === 'phone') { c.fillStyle = '#050505'; rr(x + w * .36, S[1] + w * .03, w * .28, w * .08, w * .04); c.fill(); }
  c.restore();
};
