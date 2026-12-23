/* Brand guide as a presentation: 16:9 slides (1920 × 1080), one idea per slide, dressed in the client's own brand.
   cbDeck(brand, name, link) → a complete HTML document with the same sections as the page (both come from kit.js).
   The server turns it into a PDF in a real browser; if that isn't available, the same document is printed.
   Images must already be data: URLs (media is private): see inlineImgs in brand.html. */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Google Fonts refuses a whole request when one weight doesn't exist, so families that aren't listed here ask for each piece on its own
  const KNOWN = { Rubik: 'ital,wght@0,400;0,500;0,700;0,900;1,700;1,900', 'Bodoni Moda': 'ital,wght@0,400;0,500;1,400;1,500', Poppins: 'ital,wght@0,300;0,400;0,500;0,600;0,700;1,300', 'Cormorant Garamond': 'ital,wght@0,400;0,500;0,600;1,400;1,500', Manrope: 'wght@400;500;600;700', Cinzel: 'wght@400;500;600;700', Montserrat: 'ital,wght@0,400;0,500;0,600;0,700;1,400', Inter: 'wght@400;500;600;700', 'Space Mono': 'wght@400;700', Caveat: 'wght@400;500;700', 'Archivo Black': '' };
  const fontLinks = (names) => [...new Set(names.filter(Boolean))].flatMap((n) => { const f = encodeURIComponent(n).replace(/%20/g, '+');
    return (n in KNOWN ? [KNOWN[n]] : ['', 'wght@500;600;700', 'ital@1']).map((q) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f}${q ? ':' + q : ''}&display=block">`); }).join('');

  window.cbDeckFonts = fontLinks; // the page asks for the same weights, so headlines look the same in both
  window.cbDeck = function (b, nm, link) {
    const K = window.cbKit, { g, t, T, groups, cover } = K.build(b, nm, { deck: true, link }), out = [];
    const slide = (html, cls = '', name = '') => out.push({ html, cls, name });
    slide(`<i class="stripe"></i>${cover.image}<div class="cvt">${cover.logo}<h1>${cover.title}</h1>${cover.intro ? `<p>${esc(cover.intro)}</p>` : ''}<p class="cf">${esc(nm)} · ${esc(t.guide)}</p></div>`, 'cv');
    const toc = out.length; if (groups.length > 2) slide('', 'dv toc', '');
    for (const x of groups) {
      x.page = out.length + 1;
      if (x.num) slide(`<div class="cvt"><span class="num">${x.num}</span><h2>${esc(x.title)}</h2></div>`, 'dv');
      for (const p of x.panels) p.kind === 'shot' ? slide(p.body, 'full', p.name)
        : slide(`<h2>${K.tail(p.title)}</h2>${p.lead ? `<p class="lead">${esc(p.lead)}</p>` : ''}<div class="b">${p.body}</div>`, 'pn ' + (p.kind || '') + ' p-' + p.id, x.title);
    }
    if (groups.length > 2) out[toc].html = `<div class="cvt"><h2>${K.tail(t.contents)}</h2><ol>${groups.map((x) => `<li><span>${esc(x.title)}</span><b>${x.page}</b></li>`).join('')}</ol></div>`;
    slide(`<i class="stripe"></i><div class="cvt">${cover.logo}</div>`, 'cv end');
    const n = out.length, foot = (s, i) => /^(cv|dv(?! toc))/.test(s.cls) || s.cls === 'full' ? '' : `<footer><span>${esc(nm)}${s.name ? ' · ' + esc(s.name) : ''}</span><b>${i + 1}</b></footer>`;
    const body = out.map((s, i) => `<section class="s ${s.cls}">${s.html}${foot(s, i)}</section>`).join('');
    return `<!DOCTYPE html><html lang="${esc(g.lang || 'en')}"><head><meta charset="utf-8"><title>${esc(nm)}: ${esc(t.guide)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>${fontLinks((g.type || []).map((f) => f.name).concat('Inter'))}
<style>
@page{size:1920px 1080px;margin:0}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{margin:0;padding:0;background:#777}
.kx{--u:1.6px;${K.vars(g)}}
${K.css}
.s{width:1920px;height:1080px;overflow:hidden;position:relative;background:var(--k-paper);color:var(--k-ink);padding:88px 120px 116px;display:flex;flex-direction:column;gap:30px;page-break-after:always;break-after:page;page-break-inside:avoid;break-inside:avoid}
.s:last-child{page-break-after:auto;break-after:auto}
@media screen{.s{margin:0 auto 24px;box-shadow:0 6px 30px #0005}}
.kx .pn>h2{font-size:calc(92px*var(--k-hz));line-height:1.04;flex:none}.kx .pn>.lead{font-size:31px;max-width:1400px;flex:none}
.b{flex:1;min-height:0;display:flex;flex-direction:column;gap:calc(var(--u)*22);justify-content:center}
.p-comps .b,.p-comps2 .b,.p-pairs .b,.style .b,.mood .b{justify-content:flex-start}
.s footer{position:absolute;left:120px;right:120px;bottom:44px;display:flex;justify-content:space-between;font-size:22px;line-height:1.3;color:var(--k-mute)}.s footer b{color:var(--k-ink)}
.s.cv{padding:120px;justify-content:flex-end}.cv .cvt{gap:40px;max-width:1500px}.cv:has(.cvi) .cvt{max-width:900px}
.kx .cv h1{font-size:calc(132px*var(--k-hz));line-height:1}.cv:has(.cvi) h1{font-size:calc(112px*var(--k-hz))}.kx .cv p{font-size:32px;line-height:1.42;max-width:1000px;opacity:.88}.kx .cv .cf{font-size:24px;opacity:.75}
.kx .cv .cl{max-width:620px;max-height:240px}.kx .cv .cl.tile img{max-height:200px}
.s.end{align-items:center;justify-content:center}.kx .end .cl{max-width:900px;max-height:420px}
.s.dv{justify-content:flex-end;padding:120px}.dv .cvt{gap:50px}.kx .dv .num{font-size:calc(470px*var(--k-hz))}.kx .dv h2{font-size:calc(132px*var(--k-hz));line-height:1.04}
.s.toc{justify-content:center;color:var(--k-ond)}.toc .cvt{width:100%;align-items:stretch}.kx .toc h2{font-size:calc(96px*var(--k-hz))}.kx .toc h2 em{background:none;color:var(--k-acd);padding:0;clip-path:none}.kx .dv.toc::after{display:none}
.toc ol{display:grid;grid-template-columns:1fr 1fr;gap:0 110px;grid-auto-flow:column;grid-template-rows:repeat(${Math.ceil(groups.length / 2)},auto)}.toc li{display:flex;justify-content:space-between;align-items:baseline;padding:26px 0;border-bottom:1px solid color-mix(in srgb,var(--k-ond) 35%,transparent);font-size:42px;font-family:var(--k-head);font-weight:var(--k-hw);font-style:var(--k-hs)}.toc li b{color:var(--k-acd);font-weight:inherit}
.s.toc footer{color:var(--k-ond)}.s.toc footer b{color:var(--k-acd)}
.s.full{padding:0;gap:0}.full .shot,.full .shot img{width:1920px;height:1080px;object-fit:cover}
.kx .full figcaption{position:absolute;left:0;bottom:0;background:var(--k-dark);color:var(--k-ond);padding:20px 36px;font-size:26px;line-height:1.3;display:flex;align-items:center;gap:18px;max-width:1700px;border-radius:0 var(--k-r2) 0 0}.kx.kx .full figcaption .tag{background:var(--k-acd);color:var(--k-dark);font-size:21px;flex:none}.kx .full figcaption b{flex:none}
.g.r2{grid-auto-rows:1fr}.kx .ils.r2 .im{aspect-ratio:auto;height:calc(var(--u)*158)}.kx .ils:not(.r2) .im{aspect-ratio:auto;height:calc(var(--u)*300)}.kx .lgs.r2 .im{aspect-ratio:auto;height:calc(var(--u)*150)}.kx .lgs:not(.r2) .im{aspect-ratio:auto;height:calc(var(--u)*250)}
.kx .pics{height:100%}.kx .pics img{aspect-ratio:auto;height:640px}.kx .mb{height:calc(var(--u)*450)}.kx .who .big{font-size:calc(74px*var(--k-hz));line-height:1.2}.kx .who .txt{font-size:36px;max-width:1300px}.kx .p-voice .big{font-size:calc(70px*var(--k-hz));line-height:1.2}
.kx .p-colors .sws:not(.r2) .sw{min-height:560px}.kx .p-colors .sws.r2 .sw{min-height:290px}.kx .bar{height:290px}
</style></head><body class="kx s-${T.shape}">${body}
<script>/* long texts: shrink a slide's content until it fits */
(function(){function fit(){document.querySelectorAll('.b').forEach(function(b){b.style.removeProperty('--u');for(var u=1.6;u>.8&&(b.scrollHeight>b.clientHeight+2);){u-=.05;b.style.setProperty('--u',u+'px')}})}fit();addEventListener('load',fit);if(document.fonts)document.fonts.ready.then(fit)})()</script></body></html>`;
  };
})();
