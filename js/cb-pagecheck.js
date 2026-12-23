/* Checks a Web Builder page before it goes live: pictures without a description, links and buttons that go nowhere,
   form fields without a label, headings, and text that's hard to read on its background (WCAG AA: 4.5, or 3 for large text).
   The page is laid out in a hidden frame with its scripts switched off; nothing is sent anywhere. */
(() => {
const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, lum = (c) => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const rgba = (s) => { let m = /^rgba?\(([^)]+)\)/.exec(s || ''); if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map((x) => /%$/.test(x) ? parseFloat(x) / 100 : parseFloat(x)); return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]]; }
  m = /^color\(srgb ([^)]+)\)/.exec(s || ''); if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(parseFloat); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] == null ? 1 : p[3]]; } return null; };
const short = (t, n = 60) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
function look(doc, win) { const out = [], add = (k, serious, text, where) => out.push({ k, serious, text, where: short(where) }), q = (s) => [...doc.querySelectorAll(s)];
  const named = (e) => short(e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || [...e.querySelectorAll('img[alt]')].map((i) => i.alt).join(' '));
  const seen = (e) => { const r = e.getBoundingClientRect(), s = win.getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  for (const i of q('img')) if (!i.hasAttribute('alt') && i.getAttribute('aria-hidden') !== 'true') add('alt', true, 'Picture without a description', (i.getAttribute('src') || '').split('/').pop().split('?')[0].slice(0, 60) || 'picture');
  for (const a of q('a')) { const h = (a.getAttribute('href') || '').trim(), n = named(a), acts = a.hasAttribute('data-cb-on') || a.hasAttribute('data-cb-ix') || a.closest('[data-cb]');
    if ((!h || h === '#' || /^javascript:/i.test(h)) && !acts) add('link', true, 'Link that goes nowhere', n || 'a link');
    else if (/^#./.test(h)) { let id = h.slice(1); try { id = decodeURIComponent(id); } catch (e) {} if (id !== 'top' && !doc.getElementById(id) && !q('a[name]').some((x) => x.name === id)) add('link', true, `Link to a part of the page that isn’t there (${short(h, 30)})`, n || 'a link'); }
    if (!n) add('name', true, 'Link with no text', short(h) || 'a link'); }
  for (const b of q('button')) { if (!named(b)) add('name', true, 'Button with no text', 'a button'); const wired = b.closest('form,[data-cb],[data-ws]') || [...b.attributes].some((x) => /^(on|data-cb|popovertarget|commandfor)/.test(x.name)); if (!wired) add('link', true, 'Button that does nothing', named(b) || 'a button'); }
  for (const f of q('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea')) if (seen(f) && !(f.labels && f.labels.length) && !f.getAttribute('aria-label') && !f.getAttribute('aria-labelledby') && !f.title) add('label', true, 'Form field without a label', f.getAttribute('placeholder') || f.name || 'a field');
  const h1 = q('h1').length; if (!h1) add('head', false, 'No main heading (H1) on the page', ''); else if (h1 > 1) add('head', false, `${h1} main headings (H1). One is best`, '');
  const done = new Set(), w = doc.createTreeWalker(doc.body, 4); let n;
  while ((n = w.nextNode())) { const e = n.parentElement; if (!n.data.trim() || !e || done.has(e) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(e.nodeName) || e.closest('svg') || !seen(e)) continue; done.add(e);
    const s = win.getComputedStyle(e); let t = rgba(s.color), a = 1, b = null, layers = [], skip = !t;
    for (let p = e; p && !skip; p = p.parentElement) { const ps = win.getComputedStyle(p); a *= parseFloat(ps.opacity); if (ps.backgroundImage !== 'none' || ps.mixBlendMode !== 'normal' || (p !== e && /^(absolute|fixed)$/.test(win.getComputedStyle(p === e ? e : p).position) && !rgba(ps.backgroundColor)?.[3])) { skip = true; break; } const c = rgba(ps.backgroundColor); if (!c) { skip = true; break; } if (c[3] > 0) { layers.push(c); if (c[3] === 1) { b = c; break; } } }
    if (skip || a < .05 || /^(absolute|fixed)$/.test(s.position)) continue; // text over a photo or a floating layer can't be judged from colours alone
    let bg = b || [255, 255, 255, 1]; for (const c of layers.reverse()) bg = over(c, bg); t = over([t[0], t[1], t[2], t[3] * a], bg);
    const px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700), r = ratio(t, bg); if (r < (big ? 3 : 4.5)) add('contrast', true, `Text that’s hard to read on its background (${r.toFixed(1)} to 1, needs ${big ? 3 : 4.5})`, n.data); }
  return out; }
async function check(html, width = 1200) { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-same-origin'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:900px;border:0;visibility:visible`;
  f.srcdoc = html; document.body.append(f); try { await Promise.race([new Promise((r) => f.onload = r), new Promise((r) => setTimeout(r, 5000))]); return look(f.contentDocument, f.contentWindow); } finally { f.remove(); } }
window.cbPageCheck = { check, ratio };
})();
