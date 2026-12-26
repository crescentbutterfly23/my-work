/* How a reward card or coupon looks for each client (worker/rewards.js). Colours always come from their brand kit:
   the ones chosen here are used only while the kit still has them, and any other client gets the closest match worked out from its own kit. */
import { contrast } from './links.js';
import { look, headStyle } from './order.js';

const PICK = { // deep: the ground · paper: the card · foil · fill: the panel under the foil · on: where their logo reads best · fit: suggested layout
  'c-casacroq7m': { deep: '#461419', paper: '#F4F0E8', foil: '#A98245', fill: '#F4F0E8', on: 'deep', fit: 'envelope' },
  'c-mdam3h8w': { deep: '#0B1A8C', paper: '#F8F4E8', foil: '#F4EC1E', fill: '#0B1A8C', on: 'paper', fit: 'ticket' },
  'c-damian4q9x': { deep: '#0B1A8C', paper: '#FFFFFF', foil: '#F4EC1E', fill: '#DCE1FF', on: 'paper', fit: 'ticket' },
  'c-analopez5m2': { deep: '#1C2417', paper: '#F5F0EA', foil: '#B8762A', fill: '#D6BD9A', on: 'paper', fit: 'envelope' },
  'c-velum7k2q': { deep: '#0B1D34', paper: '#F4F0EE', foil: '#D4AF37', fill: '#E8DCC0', on: 'paper', fit: 'picture' },
  'c-cbstudio8r': { deep: '#BA132F', paper: '#F3EBE3', foil: '#F15B6B', fill: '#F9C4D6', on: 'paper', fit: 'picture' } };
/* The brand's own files, never a redrawing of them: mark is pressed into the foil (its shape only), seal sits in the envelope's seal on sealOn, photo is what the hidden picture uncovers. */
const FILES = {
  'c-casacroq7m': { mark: '5040042aa0d01a9ac11004a58383e8ad.png', seal: '5040042aa0d01a9ac11004a58383e8ad.png', sealOn: 'deep', photo: 'b6f57beb400bb9156440fc062d12605b.jpg' },
  'c-mdam3h8w': { mark: 'aab91b038fbb4758a9a62f1abf1cc5b9.png', photo: '46a495f0effcb2a5507829f289f750e5.jpg' },
  'c-damian4q9x': { mark: '8d363abf6ec67a7ab6f6e7c53707e6ab.png', photo: 'd294a7fcf11910e1caf5a10fb98ccca7.jpg' },
  'c-analopez5m2': { mark: '4d47a179a830431c8391512f25b76381.png', seal: '932b505719356a223e66acec469afc48.png', sealOn: 'deep', photo: '0efb9002e24d2f88f3e338dfc8553d77.jpg' },
  'c-velum7k2q': { mark: '3015068dc17e676821be528000fe1f0f.png', seal: '3015068dc17e676821be528000fe1f0f.png', sealOn: 'deep', photo: '5dec553be6c099afa20106c9b7cd157c.jpg' },
  'c-cbstudio8r': { mark: 'b56d6b0b8b0369ccd3f4445063fb22ab.png', seal: 'b56d6b0b8b0369ccd3f4445063fb22ab.png', photo: 'f1cc3b3b4763490a738c6ecdec8c63f3.jpg' } };
export const REWARD_FILES = [...new Set(Object.values(FILES).flatMap((f) => [f.mark, f.seal, f.photo]).filter(Boolean))];
const M = '/calendar/m/';
/* the photos a client can choose from: everything in their brand guide first, then the photos in their files */
export function brandPhotos(b) { b = b || {}; const g = b.guide || {}, out = [], add = (u) => { u = typeof u === 'string' ? u : (u && u.url) || ''; if (/^\/calendar\/m\/[\w-]+\.(jpe?g|webp)$/i.test(u) && !out.includes(u)) out.push(u); }; for (const s of Array.isArray(g.photoStyles) ? g.photoStyles : []) for (const i of (s && s.images) || []) add(i); add(g.cover); for (const i of Array.isArray(b.files) ? b.files : []) add(i); return out.slice(0, 30); }

const hex = (h) => (/^#[0-9a-f]{6}$/i.test(h || '') ? h.toUpperCase() : /^#[0-9a-f]{3}$/i.test(h || '') ? '#' + [...h.slice(1)].map((x) => x + x).join('').toUpperCase() : '');
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
export function cardLook(brand, cid, logoOn, photo) { const kit = ((brand && brand.colors) || []).map((c) => hex(c && c.hex)).filter(Boolean), Z = look(brand, 'brand'), K = PICK[cid] || {}, has = (c) => c && kit.includes(c.toUpperCase());
  const deep = has(K.deep) ? K.deep : hex(Z.bg), light = kit.slice().sort((a, b) => contrast(b, '#000000') - contrast(a, '#000000'))[0], paper = has(K.paper) ? K.paper : light && contrast(light, '#000000') > 14 ? light : '#FFFFFF';
  const on = (bg) => { const own = kit.slice().sort((a, b) => contrast(b, bg) - contrast(a, bg))[0]; return own && contrast(own, bg) >= 7 ? own : contrast('#FFFFFF', bg) > contrast('#111111', bg) ? '#FFFFFF' : '#111111'; };
  const foil = has(K.foil) ? K.foil : contrast(hex(Z.pop), paper) >= 1.25 && contrast(hex(Z.pop), deep) >= 1.6 ? hex(Z.pop) : '#C9A25E', fill = has(K.fill) ? K.fill : mix(paper, foil, 0.25), pi = on(paper), hs = headStyle(brand);
  return { deep, di: on(deep), paper, pi, ln: mix(paper, pi, 0.24), fill, fi: on(fill), foil, foi: on(foil), on: K.on || (logoOn === 'deep' ? 'deep' : 'paper'), fit: K.fit || 'ticket', hw: hs.w, hs: hs.it ? 'italic' : 'normal',
    ...files(brand, cid, photo, logoOn) }; }
function files(brand, cid, photo, logoOn) { const F = FILES[cid] || {}, all = JSON.stringify(brand || {}), logo = (brand && brand.logo) || '', own = (n) => (n && all.includes(n) ? M + n : ''), P = brandPhotos(brand), seal = own(F.seal); // a file taken out of the kit stops being used
  return { mark: own(F.mark) || logo, seal: seal || logo, sealOn: seal ? F.sealOn || 'paper' : logoOn === 'deep' || (PICK[cid] || {}).on === 'deep' ? 'deep' : 'paper', photo: (P.includes(photo) && photo) || own(F.photo) || P[0] || '' }; }
