/* Font files in a brand kit (.otf, .ttf, .woff, .woff2): read each one's own family name and load it, so designs use the real font.
     cbLoadFontFiles(brand)  → [{ family, weight, italic, url }]   (each file is loaded once per page)
     cbFontInfo(name)        → { family, weight, italic }           from a PostScript or file name such as "Montserrat-BoldItalic"
     cbFontKey(name)         → the name with spaces, dashes and foundry endings taken out, to compare two spellings */

const STYLE = [[/hair|thin/i, 100], [/(extra|ultra)[ _-]?light/i, 200], [/light/i, 300], [/medium/i, 500], [/(semi|demi)[ _-]?bold|demi$/i, 600], [/(extra|ultra)[ _-]?bold/i, 800], [/black|heavy/i, 900], [/bold|bd$/i, 700]];
export const cbFontKey = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/(ps)?mt$/, '').replace(/(std|pro|ps)$/, '');
export function cbFontInfo(name) {
  const n = String(name || '').replace(/^[A-Z]{6}\+/, '').replace(/\.(otf|ttf|woff2?)$/i, ''), m = /^(.+?)[-,_ ]+((?:(?:hair|thin|extra|ultra|semi|demi|light|regular|roman|book|normal|medium|bold|black|heavy|italic|ital|it|oblique|obl|bd|variable|vf|mt|ps|[-_ ])+))$/i.exec(n) || [0, n, ''];
  const st = m[2].replace(/mt$/i, ''), hit = STYLE.find(([r]) => r.test(st)), fam = m[1].replace(/(PS)?MT$/, '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  return { family: fam, weight: hit ? hit[1] : 400, italic: /ital|obl|\bit$|[a-z]It$/i.test(st) }; }

// the family, weight and slant written inside an .otf or .ttf
function readNames(buf) { const d = new DataView(buf), n = d.getUint16(4), tab = {}; for (let i = 0; i < n; i++) { const o = 12 + i * 16; tab[String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3))] = d.getUint32(o + 8); }
  if (!tab.name) return null; const o = tab.name, c = d.getUint16(o + 2), s = o + d.getUint16(o + 4), out = {};
  for (let i = 0; i < c; i++) { const r = o + 6 + i * 12, pid = d.getUint16(r), id = d.getUint16(r + 6), len = d.getUint16(r + 8), off = s + d.getUint16(r + 10); if (![1, 2, 16, 17].includes(id) || (out[id] && pid !== 3)) continue;
    let t = ''; if (pid === 1) for (let k = 0; k < len; k++) t += String.fromCharCode(d.getUint8(off + k)); else for (let k = 0; k + 1 < len; k += 2) t += String.fromCharCode(d.getUint16(off + k)); out[id] = t; }
  const os2 = tab['OS/2']; return { family: out[16] || out[1], weight: os2 ? d.getUint16(os2 + 4) : 400, italic: os2 ? !!(d.getUint16(os2 + 62) & 1) : /italic|oblique/i.test(out[17] || out[2] || ''), variable: !!tab.fvar }; }

const done = {};
export async function cbLoadFontFiles(brand) {
  const L = ((brand && brand.files) || []).filter((f) => f && f.url && (/\.(otf|ttf|woff2?)$/i.test(f.name || '') || /\.(otf|ttf|woff2?)$/i.test(f.url)));
  return (await Promise.all(L.map((f) => done[f.url] = done[f.url] || (async () => { try {
    const url = /^(https?:|\/|data:|blob:)/.test(f.url) ? f.url : new URL('../calendar/' + f.url, location.href).href, r = await fetch(url, { credentials: 'same-origin' }); if (!r.ok) return null;
    const buf = await r.arrayBuffer(), sig = new Uint8Array(buf, 0, 4), sfnt = sig[0] === 0 || String.fromCharCode(...sig) === 'OTTO' || String.fromCharCode(...sig) === 'true';
    const i = (sfnt && readNames(buf)) || cbFontInfo(f.name || f.url.split('/').pop()); if (!i.family) return null;
    const ff = new FontFace(i.family, buf, { weight: i.variable ? '100 900' : String(i.weight || 400), style: i.italic ? 'italic' : 'normal' }); await ff.load(); document.fonts.add(ff); return { family: i.family, weight: i.weight, italic: i.italic, url: f.url }; } catch (e) { return null; } })()))).filter(Boolean); }
