/* Brand guide as a presentation: 16:9 slides (1920 × 1080), one idea per slide, dressed in the client's own brand.
   cbDeck(brand, name, kitVarsString, labels) → a complete HTML document. The server turns it into a PDF in a real browser;
   if that isn't available, the same document is printed. Images must already be data: URLs (media is private). */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rgb = (h) => { h = String(h || '').replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); };
  const cmyk = (h) => { const [r, g, b] = rgb(h).map((v) => v / 255), k = 1 - Math.max(r, g, b); if (k >= 1) return '0 0 0 100'; return [r, g, b].map((v) => Math.round((1 - v - k) / (1 - k) * 100)).concat(Math.round(k * 100)).join(' '); };
  const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const onDark = (h) => lum(h) < .4;
  const fontLinks = (names) => [...new Set(names.filter(Boolean))].map((n) => { const f = encodeURIComponent(n).replace(/%20/g, '+');
    return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f}&display=block"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f}:wght@500;700&display=block"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f}:ital@1&display=block">`; }).join('');

  window.cbDeck = function (b, nm, vars, t) {
    const g = b.guide || {}, ty = g.type || [], list = (a) => (a || []).map((x) => `<li>${esc(x)}</li>`).join('');
    const slides = []; let n = 0;
    const slide = (title, body, cls = '') => { n++; slides.push({ title, html: `<section class="s ${cls}">${title ? `<h2>${esc(title)}</h2>` : ''}<div class="b">${body}</div>__FOOT${n}__</section>` }); };
    // 1 · cover
    const cv = (g.logos || [])[0] || { bg: '', url: b.logo }, cbg = cv.bg || 'var(--k-paper)', cink = cv.bg && onDark(cv.bg) ? '#fff' : 'var(--k-ink)';
    n++; slides.push({ title: '', html: `<section class="s cover" style="background:${esc(cbg)};color:${cink}">${cv.url ? `<img class="cl" src="${esc(cv.url)}" alt="">` : ''}<div class="ct"><h1>${esc(g.tagline || nm)}</h1>${g.intro ? `<p>${esc(g.intro)}</p>` : ''}</div><div class="cf">${esc(nm)} · ${esc(t.guide)}</div></section>` });
    // 2 · the brand
    if ((g.story || []).length || (g.values || []).length) {
      const st = g.story || [];
      slide(t.story, `<div class="story"><div class="lead">${st.map((p, i) => `<p class="${i ? '' : 'big'}">${esc(p)}</p>`).join('')}</div></div>`, 'brand');
      if ((g.values || []).length) slide(t.values, `<div class="cards c${Math.min(4, g.values.length > 4 ? 4 : g.values.length)}">${g.values.map((v) => `<div class="card"><b>${esc(v.t)}</b>${v.d ? `<span>${esc(v.d)}</span>` : ''}</div>`).join('')}</div>`);
    }
    // client sections
    (g.sections || []).forEach((s) => {
      let body = s.text ? `<p class="txt">${esc(s.text)}</p>` : '';
      if ((s.items || []).length) body += `<div class="cards c${Math.min(4, s.items.length)}">${s.items.map((v) => `<div class="card"><b>${esc(v.t)}</b><span>${esc(v.d)}</span></div>`).join('')}</div>`;
      if (s.pairs) body += `<div class="two"><div><h3>${esc((s.labels || [])[0] || t.is)}</h3><ul class="yes">${list(s.pairs[0])}</ul></div><div><h3>${esc((s.labels || [])[1] || t.isnt)}</h3><ul class="no">${list(s.pairs[1])}</ul></div></div>`;
      if (s.poem) body += `<p class="poem${s.poem.split('\n').length > 8 ? ' cols' : ''}">${esc(s.poem).replace(/\n/g, '<br>')}</p>`;
      if ((s.images || []).length) body += `<div class="photos">${s.images.slice(0, 4).map((u) => `<img src="${esc(u)}" alt="">`).join('')}</div>`;
      slide(s.title, body);
    });
    // logo
    const lg = g.logos || [];
    if (lg.length) for (let i = 0; i < lg.length; i += 4) { const part = lg.slice(i, i + 4);
      slide(t.logos, `<div class="logos l${part.length}">${part.map((l) => `<figure><div class="im" style="background:${esc(l.bg || '#f6f6f5')}"><img src="${esc(l.url)}" alt=""></div><figcaption>${esc(l.name)}</figcaption></figure>`).join('')}</div>`); }
    if ((g.logoRules || []).length || (g.logoNever || []).length) slide(t.logoUse, `<div class="two"><div><h3>${esc(t.rules)}</h3><ul class="yes">${list(g.logoRules)}</ul></div>${(g.logoNever || []).length ? `<div><h3>${esc(t.never)}</h3><ul class="no">${list(g.logoNever)}</ul></div>` : ''}</div>`);
    // colour
    const cs = g.colors || [];
    if (cs.length) { const per = cs.length > 6 ? 4 : cs.length; for (let i = 0; i < cs.length; i += per) { const part = cs.slice(i, i + per);
      slide(t.colors, `<div class="sws" style="grid-template-columns:repeat(${part.length},1fr)">${part.map((k) => `<div class="sw"><div class="chip" style="background:${esc(k.hex)}"></div><div class="m"><b>${esc(k.name)}</b>${k.role ? `<span>${esc(k.role)}</span>` : ''}<code>HEX ${esc(k.hex.toUpperCase())}<br>RGB ${rgb(k.hex).join(' ')}<br>CMYK ${cmyk(k.hex)}</code></div></div>`).join('')}</div>${g.colorNote && i + per >= cs.length ? `<p class="note">${esc(g.colorNote)}</p>` : ''}`); }
      }
    // typography
    if (ty.length) for (let i = 0; i < ty.length; i += 2) { const part = ty.slice(i, i + 2);
      slide(t.type, `<div class="fonts f${part.length}">${part.map((f) => `<div class="font"><div class="aa" style="font-family:'${esc(f.name)}',serif">Aa</div><div class="smp" style="font-family:'${esc(f.name)}',serif">${esc(f.sample || 'Aa Bb Cc 123')}</div><div class="m"><b>${esc(f.name)}</b> · ${esc(f.role || '')}${f.use ? `<span>${esc(f.use)}</span>` : ''}</div></div>`).join('')}</div>`); }
    if ((g.scale || []).length) slide(t.scale, `<table class="scale"><tbody>${g.scale.map((r) => `<tr><th>${esc(r.role)}</th><td>${esc(r.family)}</td><td>${esc(r.size)}</td></tr>`).join('')}</tbody></table>`);
    // photography
    const ph = g.photo || {};
    if (ph.intro || (ph.samples || []).length) slide(t.photo, `${ph.intro ? `<p class="txt">${esc(ph.intro)}</p>` : ''}${(ph.samples || []).length ? `<div class="photos">${ph.samples.slice(0, 4).map((u) => `<img src="${esc(u)}" alt="">`).join('')}</div>` : ''}`);
    if ((ph.principles || []).length) slide(t.photo, `<div class="cards c${Math.min(5, ph.principles.length)}">${ph.principles.map((v, i) => `<div class="card"><small>${String(i + 1).padStart(2, '0')}</small><b>${esc(v.t)}</b><span>${esc(v.d)}</span></div>`).join('')}</div>`);
    if ((ph.do || []).length || (ph.dont || []).length) slide(t.photo, `<div class="two"><div><h3>${esc(t.do)}</h3><ul class="yes">${list(ph.do)}</ul></div><div><h3>${esc(t.dont)}</h3><ul class="no">${list(ph.dont)}</ul></div></div>`);
    // voice
    const v = g.voice || {};
    if (v.intro || (v.traits || []).length) slide(t.voice, `${v.intro ? `<p class="txt big">${esc(v.intro)}</p>` : ''}${(v.traits || []).length ? `<div class="chips">${v.traits.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}`);
    if ((v.sounds || []).length || (v.avoid || []).length) slide(t.voice, `<div class="two w"><div><h3>${esc(t.sounds)}</h3>${(v.sounds || []).map((x) => `<p class="quote">“${esc(x)}”</p>`).join('')}</div><div><h3>${esc(t.avoid)}</h3><ul class="no">${list(v.avoid)}</ul></div></div>`);
    // closing
    n++; slides.push({ title: '', html: `<section class="s cover end" style="background:${esc(cbg)};color:${cink}">${cv.url ? `<img class="cl" src="${esc(cv.url)}" alt="">` : ''}</section>` });

    const total = n, body = slides.map((s, i) => s.html.replace(`__FOOT${i + 1}__`, `<footer><span>${esc(nm)}</span><span>${esc(s.title)}${s.title ? ' · ' : ''}${i + 1} / ${total}</span></footer>`)).join('');
    const H = 'var(--k-head)';
    return `<!DOCTYPE html><html lang="${esc(g.lang || 'en')}"><head><meta charset="utf-8"><title>${esc(nm)} — ${esc(t.guide)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>${fontLinks(ty.map((f) => f.name).concat('Inter'))}
<style>
@page{size:1920px 1080px;margin:0}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{margin:0;padding:0;background:#777}
:root{${vars}}
.s{width:1920px;height:1080px;overflow:hidden;position:relative;background:var(--k-paper);color:var(--k-ink);font-family:var(--k-body);padding:110px 140px 130px;display:flex;flex-direction:column;page-break-after:always;break-after:page}
.s:last-child{page-break-after:auto;break-after:auto}
@media screen{.s{margin:0 auto 24px;box-shadow:0 6px 30px #0005}}
h1,h2,h3,.quote,.poem,.big,.smp,.aa,.card b{font-family:${H};font-weight:var(--k-hw);font-style:var(--k-hs);letter-spacing:var(--k-ls)}
h2{margin:0 0 56px;font-size:84px;line-height:1;text-transform:var(--k-case);padding-bottom:28px;border-bottom:var(--k-bw) solid var(--k-ink)}
h3{margin:0 0 22px;font-family:var(--k-body);font-size:26px;font-weight:700;color:var(--k-accent);font-style:normal;letter-spacing:.02em;text-transform:uppercase}
.b{flex:1;min-height:0;display:flex;flex-direction:column;gap:44px;justify-content:center}.brand .b,.b:has(.logos),.b:has(.sws),.b:has(.photos),.b:has(.fonts){justify-content:flex-start}
footer{position:absolute;left:140px;right:140px;bottom:52px;display:flex;justify-content:space-between;font-size:22px;opacity:.6;letter-spacing:.04em}
.cover{justify-content:center;align-items:flex-start;gap:64px;padding:140px 160px}
.cover .cl{max-width:900px;max-height:300px;object-fit:contain;object-position:left center}
.cover h1{margin:0;font-size:132px;line-height:1.02;max-width:1500px;text-transform:var(--k-case)}
.cover p{margin:28px 0 0;font-size:36px;line-height:1.4;max-width:1200px;opacity:.85}
.cover .cf{position:absolute;left:160px;bottom:70px;font-size:24px;opacity:.6;letter-spacing:.06em;text-transform:uppercase}
.end{align-items:center}.end .cl{object-position:center;max-height:360px}
.lead p{margin:0 0 36px;font-size:44px;line-height:1.35;max-width:1500px}.lead p.big{font-size:68px;line-height:1.15}
.txt{margin:0;font-size:36px;line-height:1.45;max-width:1500px}.txt.big{font-size:56px;line-height:1.25}
.note{margin:0;font-size:28px;line-height:1.45;opacity:.85;max-width:1500px}
.cards{display:grid;gap:32px;grid-template-columns:repeat(4,1fr)}.cards.c1{grid-template-columns:1fr}.cards.c2{grid-template-columns:repeat(2,1fr)}.cards.c3{grid-template-columns:repeat(3,1fr)}.cards.c5{grid-template-columns:repeat(5,1fr)}
.card{border:var(--k-bw) solid var(--k-line);border-radius:var(--k-r);padding:48px 40px;min-height:360px;display:flex;flex-direction:column;gap:18px}
.card b{font-size:40px;line-height:1.1;text-transform:var(--k-case)}.card span{font-size:27px;line-height:1.45;opacity:.85}.card small{font-size:22px;color:var(--k-accent);font-weight:700}
.two{display:grid;grid-template-columns:1fr 1fr;gap:100px}.two ul{margin:0;padding:0;list-style:none;display:grid;gap:20px}
.two li{font-size:32px;line-height:1.35;padding-left:52px;position:relative}
.yes li::before,.no li::before{position:absolute;left:0;top:0;font-weight:700;color:var(--k-accent)}.yes li::before{content:'✓'}.no li::before{content:'×';font-size:40px;line-height:.9}
.two.w .quote{font-size:46px;line-height:1.2;margin:0 0 30px}
.poem{margin:0;font-size:40px;line-height:1.5}.poem.cols{columns:2;column-gap:120px;font-size:34px}
.logos{display:grid;gap:36px;flex:1;min-height:0}.logos.l1{grid-template-columns:1fr}.logos.l2{grid-template-columns:1fr 1fr}.logos.l3{grid-template-columns:repeat(3,1fr)}.logos.l4{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}
.logos figure{margin:0;display:flex;flex-direction:column;min-height:0;border:var(--k-bw) solid var(--k-line);border-radius:var(--k-r);overflow:hidden}
.logos .im{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:40px}.logos img{max-width:80%;max-height:100%;object-fit:contain}
.logos figcaption{padding:16px 24px;font-size:24px;font-weight:600;background:var(--k-paper)}
.sws{display:grid;gap:28px;flex:1;min-height:0}
.sw{display:flex;flex-direction:column;border:var(--k-bw) solid var(--k-line);border-radius:var(--k-r);overflow:hidden;min-height:0}
.sw .chip{flex:1;min-height:180px}.sw .m{padding:26px 26px 30px;display:flex;flex-direction:column;gap:10px}
.sw b{font-size:34px;font-family:${H};font-weight:var(--k-hw)}.sw span{font-size:22px;line-height:1.4;opacity:.85}.sw code{font:22px/1.6 ui-monospace,Menlo,monospace;opacity:.8}
.fonts{display:grid;gap:80px;flex:1}.fonts.f2{grid-template-columns:1fr 1fr}
.font{display:flex;flex-direction:column;gap:24px;min-width:0}.font .aa{font-size:220px;line-height:.9;color:var(--k-accent)}
.font .smp{font-size:54px;line-height:1.15;overflow-wrap:anywhere}.font .m{font-size:28px;display:flex;flex-direction:column;gap:10px}.font .m span{opacity:.8;font-size:26px;line-height:1.45}
table.scale{border-collapse:collapse;width:100%;font-size:34px}table.scale th,table.scale td{text-align:left;padding:24px 20px;border-bottom:var(--k-bw) solid var(--k-line)}table.scale th{font-family:${H};font-weight:var(--k-hw);width:28%}
.photos{display:grid;grid-template-columns:repeat(4,1fr);gap:28px;flex:1;min-height:0}.photos img{width:100%;height:100%;object-fit:cover;border-radius:var(--k-r);min-height:0}
.chips{display:flex;gap:22px;flex-wrap:wrap}.chips span{border:var(--k-bw) solid var(--k-ink);border-radius:999px;padding:18px 40px;font-size:36px;font-family:${H};font-weight:var(--k-hw)}
</style></head><body>${body}</body></html>`;
  };
})();
