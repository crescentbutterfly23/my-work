/* Client hub look: neutral greys plus ONE accent from the client's own brand.
   No studio branding — the header shows the client's logo. */
(function () {
  const lum = h => { const m = String(h).replace('#', ''); const n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
  const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  window.cbHubAccent = brand => {
    const cs = ((brand && brand.colors) || []).map(c => c.hex).filter(h => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h || ''));
    // most colourful brand colour that white text can sit on; otherwise the darkest; otherwise neutral black
    const sat = h => { const m = h.replace('#', ''), n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return Math.max(r, g, b) - Math.min(r, g, b); };
    return cs.filter(h => con(h, '#ffffff') >= 3).sort((a, b) => sat(b) - sat(a))[0] || cs.sort((a, b) => lum(a) - lum(b)).find(h => con(h, '#ffffff') >= 4.5) || '#1a1a1a';
  };
  window.cbApplyHub = (brand, client) => {
    const a = cbHubAccent(brand), r = document.documentElement.style;
    r.setProperty('--accent', a); r.setProperty('--rose', a);
    r.setProperty('--rose2', `color-mix(in srgb, ${a} 11%, var(--bg))`);
    // header logo: the brand's version made for light backgrounds; otherwise its logo on its own brand colour
    const gl = ((brand && brand.guide && brand.guide.logos) || []), light = gl.find(l => l.bg && lum(l.bg) > .6), first = gl[0];
    const logo = (light && light.url) || (first && first.url) || (brand && brand.logo) || (client && client.avatar) || '', tile = !light && first && first.bg ? first.bg : '';
    const name = (client && client.client) || (brand && brand.name) || '';
    document.querySelectorAll('.mk').forEach(i => { if (logo) { i.src = logo; i.alt = name; i.hidden = false; if (tile) { i.style.background = tile; i.style.padding = '4px 8px'; i.style.borderRadius = '8px'; } } else i.hidden = true; });
    document.querySelectorAll('.hubname').forEach(e => e.textContent = name);
    if (logo) { let l = document.querySelector('link[rel=icon]'); if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.append(l); } l.href = logo; }
    if (name) document.title = document.title.replace(/ · .*$/, '') + ' · ' + name;
  };
})();
