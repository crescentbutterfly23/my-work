/* What a file really is, read from its first bytes, not from its name.
   Used by the upload route on the server and by the pages, so both give the same answer.
     cbSniff(bytes)                        → { kind, type, ext, label } or null when the bytes match nothing known
     cbCheckFile({ bytes, name, type })    → { ok, type, ext, label, original, error }
   bytes = the whole file, or at least its first 64 KB (more is better for .zip-based files). */

const T = (kind, type, ext, label, fam) => ({ kind, type, ext, label, fam: fam || kind });
const K = {
  jpg: T('jpg', 'image/jpeg', '.jpg', 'JPEG image', 'picture'), png: T('png', 'image/png', '.png', 'PNG image', 'picture'), gif: T('gif', 'image/gif', '.gif', 'GIF image', 'picture'),
  webp: T('webp', 'image/webp', '.webp', 'WebP image', 'picture'), heic: T('heic', 'image/heic', '.heic', 'HEIC photo', 'picture'), avif: T('avif', 'image/avif', '.avif', 'AVIF image', 'picture'),
  tiff: T('tiff', 'image/tiff', '.tif', 'TIFF image', 'picture'), bmp: T('bmp', 'image/bmp', '.bmp', 'BMP image', 'picture'), ico: T('ico', 'image/x-icon', '.ico', 'icon', 'picture'),
  svg: T('svg', 'image/svg+xml', '.svg', 'SVG drawing'),
  mp4: T('mp4', 'video/mp4', '.mp4', 'MP4 video', 'av'), mov: T('mov', 'video/quicktime', '.mov', 'QuickTime video', 'av'), webm: T('webm', 'video/webm', '.webm', 'WebM file', 'av'), avi: T('avi', 'video/x-msvideo', '.avi', 'AVI video', 'av'),
  mp3: T('mp3', 'audio/mpeg', '.mp3', 'MP3 audio', 'av'), m4a: T('m4a', 'audio/mp4', '.m4a', 'M4A audio', 'av'), aac: T('aac', 'audio/aac', '.aac', 'AAC audio', 'av'), wav: T('wav', 'audio/wav', '.wav', 'WAV audio', 'av'),
  ogg: T('ogg', 'audio/ogg', '.ogg', 'Ogg audio', 'av'), flac: T('flac', 'audio/flac', '.flac', 'FLAC audio', 'av'),
  pdf: T('pdf', 'application/pdf', '.pdf', 'PDF'), ai: T('ai', 'application/illustrator', '.ai', 'Illustrator file'), eps: T('eps', 'application/eps', '.eps', 'EPS file'),
  indd: T('indd', 'application/x-indesign', '.indd', 'InDesign file'), idml: T('idml', 'application/vnd.adobe.indesign-idml-package', '.idml', 'InDesign (IDML) file'), psd: T('psd', 'image/vnd.adobe.photoshop', '.psd', 'Photoshop file'),
  otf: T('otf', 'font/otf', '.otf', 'OpenType font', 'font'), ttf: T('ttf', 'font/ttf', '.ttf', 'TrueType font', 'font'), woff: T('woff', 'font/woff', '.woff', 'WOFF font', 'font'), woff2: T('woff2', 'font/woff2', '.woff2', 'WOFF2 font', 'font'),
  docx: T('docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx', 'Word document'), xlsx: T('xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx', 'Excel file'),
  pptx: T('pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.pptx', 'PowerPoint file'), zip: T('zip', 'application/zip', '.zip', 'zip file'),
  ole: T('ole', 'application/x-ole-storage', '', 'older Office file'), html: T('html', 'text/html', '.html', 'web page'), text: T('text', 'text/plain', '.txt', 'text file'), exe: T('exe', 'application/octet-stream', '', 'program'),
};
const PS = { label: 'Illustrator or EPS file', fam: 'ps' };
const BY_EXT = { jpg: 'jpg', jpeg: 'jpg', png: 'png', gif: 'gif', webp: 'webp', heic: 'heic', heif: 'heic', avif: 'avif', tif: 'tiff', tiff: 'tiff', bmp: 'bmp', ico: 'ico', svg: 'svg', mp4: 'mp4', m4v: 'mp4', mov: 'mov', webm: 'webm', avi: 'avi',
  mp3: 'mp3', m4a: 'm4a', aac: 'aac', wav: 'wav', ogg: 'ogg', flac: 'flac', pdf: 'pdf', ai: 'ai', ait: 'ai', eps: 'eps', indd: 'indd', indt: 'indd', idml: 'idml', psd: 'psd', psb: 'psd', otf: 'otf', ttf: 'ttf', woff: 'woff', woff2: 'woff2',
  docx: 'docx', xlsx: 'xlsx', pptx: 'pptx', zip: 'zip', doc: 'ole', xls: 'ole', ppt: 'ole' };
const BY_TYPE = { ...Object.fromEntries(Object.values(K).filter((k) => !['text', 'html', 'exe', 'ole'].includes(k.kind)).map((k) => [k.type, k.kind])), 'image/jpg': 'jpg', 'image/heif': 'heic', 'audio/mp3': 'mp3', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a',
  'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/webm': 'webm', 'video/ogg': 'ogg', 'application/postscript': 'ps', 'application/x-zip-compressed': 'zip', 'application/font-woff': 'woff', 'application/font-sfnt': 'ttf', 'font/sfnt': 'ttf', 'application/x-font-ttf': 'ttf', 'application/x-font-otf': 'otf', 'application/x-font-opentype': 'otf',
  'image/x-photoshop': 'psd', 'application/x-photoshop': 'psd', 'application/msword': 'ole', 'application/vnd.ms-excel': 'ole', 'application/vnd.ms-powerpoint': 'ole' };
export const CB_ORIGINALS = ['ai', 'eps', 'indd', 'idml', 'psd']; // working files: kept exactly as they are, on the studio server

const ascii = (b, a, n) => { let s = ''; for (let i = a, e = Math.min(b.length, a + n); i < e; i += 8192) s += String.fromCharCode(...b.subarray(i, Math.min(e, i + 8192))); return s; };
const at = (b, o, ...v) => v.every((x, i) => b[o + i] === x);

export function cbSniff(b) {
  if (!b || !b.length) return null;
  if (b.length < 4) return textKind(b);
  if (at(b, 0, 0xFF, 0xD8, 0xFF)) return K.jpg;
  if (at(b, 0, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) return K.png;
  const s4 = ascii(b, 0, 4), s8 = ascii(b, 4, 4), brand = ascii(b, 8, 4);
  if (s4 === 'GIF8') return K.gif;
  if (s4 === 'RIFF') return brand === 'WEBP' ? K.webp : brand === 'WAVE' ? K.wav : brand === 'AVI ' ? K.avi : null;
  if (s8 === 'ftyp') return /^(hei|hev|mif1|msf1)/.test(brand) ? (/avif/.test(ascii(b, 16, 48)) ? K.avif : K.heic) : /^avi[fs]/.test(brand) ? K.avif : brand === 'qt  ' ? K.mov : /^M4[AB]/.test(brand) ? K.m4a : K.mp4;
  if (/^(moov|mdat|wide|free|skip|pnot)$/.test(s8)) return K.mov;
  if (at(b, 0, 0x1A, 0x45, 0xDF, 0xA3)) return K.webm;
  if (s4 === 'OggS') return K.ogg;
  if (s4 === 'fLaC') return K.flac;
  if (at(b, 0, 0x49, 0x49, 0x2A, 0) || at(b, 0, 0x4D, 0x4D, 0, 0x2A)) return K.tiff;
  if (s4 === '8BPS') return K.psd;
  if (s4 === 'OTTO') return K.otf;
  if ((at(b, 0, 0, 1, 0, 0) && b[4] === 0 && b[5] > 0 && b[5] < 65) || (s4 === 'true' && b[4] === 0) || s4 === 'ttcf') return K.ttf;
  if (s4 === 'wOFF') return K.woff;
  if (s4 === 'wOF2') return K.woff2;
  if (at(b, 0, 0, 0, 1, 0) && b[4] > 0 && b[5] === 0) return K.ico;
  if (at(b, 0, 0x06, 0x06, 0xED, 0xF5, 0xD8, 0x1D, 0x46, 0xE5)) return K.indd;
  if (at(b, 0, 0xC5, 0xD0, 0xD3, 0xC6)) return K.eps; // EPS with a preview picture inside
  if (at(b, 0, 0xD0, 0xCF, 0x11, 0xE0)) return K.ole;
  if (at(b, 0, 0x50, 0x4B, 3, 4) || at(b, 0, 0x50, 0x4B, 5, 6)) return zipKind(b);
  if (at(b, 0, 0x7F, 0x45, 0x4C, 0x46) || at(b, 0, 0xCF, 0xFA, 0xED, 0xFE) || at(b, 0, 0xCE, 0xFA, 0xED, 0xFE) || at(b, 0, 0xCA, 0xFE, 0xBA, 0xBE)) return K.exe;
  if (s4.startsWith('MZ') && b.subarray(0, 64).includes(0)) return K.exe;
  const head = ascii(b, 0, 1024);
  if (head.includes('%PDF-')) return isIllustratorPdf(b) ? K.ai : K.pdf;
  if (/^\s*%!PS/.test(head)) return /EPSF/.test(head.trimStart().split(/[\r\n]/)[0]) || !/Adobe Illustrator|%AI\d/.test(ascii(b, 0, 8192)) ? K.eps : K.ai;
  if (s4.startsWith('ID3')) return K.mp3;
  if (b[0] === 0xFF && (b[1] & 0xF6) === 0xF0) return K.aac;
  if (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0 && [2, 4].includes(b[1] & 6) && (b[2] & 0xF0) !== 0xF0) return K.mp3;
  if (s4.startsWith('BM') && b.length > 26 && at(b, 6, 0, 0, 0, 0)) return K.bmp;
  return textKind(b);
}
// Illustrator writes its own marks into the PDF it saves; they can sit anywhere, so look through the start and the end
function isIllustratorPdf(b) { const n = 65536, a = ascii(b, 0, n) + (b.length > n ? ascii(b, Math.max(n, b.length - n), n) : ''); return /\/AIPrivateData|\/AIMetaData|\/Illustrator\s+\d+ \d+ R/.test(a); }
function zipKind(b) { const a = ascii(b, 0, 65536) + (b.length > 65536 ? ascii(b, Math.max(65536, b.length - 65536), 65536) : '');
  if (a.includes('indesign-idml-package') || a.includes('designmap.xml')) return K.idml;
  return a.includes('word/document') ? K.docx : a.includes('xl/workbook') ? K.xlsx : a.includes('ppt/presentation') ? K.pptx : K.zip; }
function textKind(b) { const h = b.subarray(0, 65536), u16 = at(h, 0, 0xFF, 0xFE) || at(h, 0, 0xFE, 0xFF);
  if (!u16) for (let i = 0; i < h.length; i++) if (h[i] < 9 || (h[i] > 13 && h[i] < 32 && h[i] !== 27)) return null; // not text
  let s = ascii(h, 0, h.length); if (u16) s = s.replace(/\0/g, '');
  const t = s.replace(/^(\xEF\xBB\xBF|\xFF\xFE|\xFE\xFF)/, '').trimStart();
  if (t[0] === '<') { const t2 = t.replace(/<!--[^]*?-->/g, '').replace(/<\?[^]*?\?>/g, '').trimStart();
    if (/^(<!doctype html|<(html|head|body|script|iframe|title|meta|style|div|form)\b)/i.test(t2)) return K.html;
    if (/<svg[\s>]/i.test(t2)) return K.svg; }
  return K.text; }

const extOf = (n) => ((/\.([a-z0-9]{2,5})$/i.exec(String(n || '').trim()) || [])[1] || '').toLowerCase();
const OFFICE = ['docx', 'xlsx', 'pptx'];
// does what the file really is (r) fit what its name or type says it is (c)?
function fits(c, r) { if (c === r.kind) return true;
  if (c === 'ps') return ['ai', 'eps', 'pdf'].includes(r.kind);          // "application/postscript": macOS says this for .ai and .eps
  if (c === 'ai') return r.kind === 'pdf' || r.kind === 'eps';           // an .ai is a PDF inside, or PostScript when it's very old
  if (c === 'pdf') return r.kind === 'ai';                               // an Illustrator file saved with a .pdf name still opens as a PDF
  if (c === 'zip') return OFFICE.includes(r.kind) || r.kind === 'idml';
  if (OFFICE.includes(c)) return r.kind === 'zip' || r.kind === 'ole';   // locked Office files are stored the older way
  if (c === 'ole') return ['text', 'html', ...OFFICE].includes(r.kind);  // "Excel" exports from web tools are often plain tables
  return ['picture', 'av', 'font'].includes(K[c].fam) && K[c].fam === r.fam; } // a PNG called .jpg: fine, it's kept as what it is

export function cbCheckFile({ bytes, name, type }) {
  const t = String(type || '').split(';')[0].trim().toLowerCase(), e = extOf(name), cE = BY_EXT[e], cT = BY_TYPE[t], generic = !t || t === 'application/octet-stream' || t === 'binary/octet-stream', r = cbSniff(bytes);
  const out = (k, ty) => ({ ok: true, type: ty || k.type, ext: k.ext, label: k.label, kind: k.kind, original: CB_ORIGINALS.includes(k.kind) });
  const no = (error) => ({ ok: false, type: '', ext: '', label: r ? r.label : '', kind: r ? r.kind : '', original: false, error });
  if (!cE && !cT) { // the name and the type say nothing that can be checked
    if (generic && !e && r && (CB_ORIGINALS.includes(r.kind) || r.fam === 'picture' || r.fam === 'font' || r.kind === 'pdf')) return out(r);
    return { ok: true, type: String(type || '') || 'application/octet-stream', ext: '', label: r ? r.label : 'file', kind: r ? r.kind : '', original: false }; }
  const said = K[cE] || K[cT] || PS, nm = name ? `“${String(name).slice(0, 80)}”` : 'This file', a = (l) => (/^([aeio]|MP3|MP4|M4A|HEIC|SVG|XL)/i.test(l) ? 'an ' : 'a ') + l;
  if (!bytes || !bytes.length) return no(`${nm} is empty. Check the file and try again.`);
  if (!r) { if (said.fam === 'av' && [cE, cT].some((c) => c === 'mp3' || c === 'aac') && hasSync(bytes)) return out(said); // some MP3s start with empty space
    return no(`${nm} isn’t really ${a(said.label)}, or it’s damaged. Open it on your computer to check it, then export it again.`); }
  if (!(cE && fits(cE, r)) && !(cT && fits(cT, r))) return no(`${nm} says it’s ${a(said.label)}, but inside it’s ${a(r.label)}. Export it again, or rename it to match, then upload it.`);
  if ((r.kind === 'pdf' || r.kind === 'eps') && (cE || cT) === 'ai') return out(K.ai); // an .ai without Illustrator's marks where we look
  if (r.kind === 'ai' && cE !== 'ai' && (cE === 'pdf' || cT === 'pdf')) return out(K.pdf);
  if ([...OFFICE, 'ole', 'zip'].includes(cE || cT) && (cE || cT) !== r.kind && !(r.kind === 'idml')) return out(K[cE || cT], cT && t ? t : undefined);
  if (r.fam === 'av' && /^(audio|video)\//.test(t) && ['webm', 'ogg', 'mp4', 'm4a', 'mov'].includes(r.kind)) return out(r, String(type)); // the same container holds sound or video: keep what the browser said
  return out(r); }
function hasSync(b) { for (let i = 0, e = Math.min(b.length - 2, 65536); i < e; i++) if (b[i] === 0xFF && (b[i + 1] & 0xE0) === 0xE0 && (b[i + 1] & 6) !== 0 && (b[i + 2] & 0xF0) !== 0xF0) return true; return false; }

/* An .ai saved with "Create PDF Compatible File" switched off still has a one-page PDF inside, but that page only
   says so, in words. (Very old ones are plain PostScript.) Either way there is nothing to turn into layers. */
export const cbAiNoPdfText = (s) => /savedwithoutPDFContent/i.test(String(s || '').replace(/\s+/g, ''));
