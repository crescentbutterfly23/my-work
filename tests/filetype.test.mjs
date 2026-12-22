// npm test      Upload type checks: what a file is, whatever it's called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cbSniff, cbCheckFile, cbAiNoPdfText } from '../js/cb-filetype.mjs';

const B = (...p) => Uint8Array.from(p.flatMap((x) => typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : x)), pad = (n) => Array(n).fill(0);
const F = {
  jpg: B([0xFF, 0xD8, 0xFF, 0xE0], pad(20)), png: B([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], pad(20)), gif: B('GIF89a', pad(20)), webp: B('RIFF', pad(4), 'WEBPVP8 ', pad(9)),
  heic: B([0, 0, 0, 24], 'ftypheic', pad(20)), mp4: B([0, 0, 0, 24], 'ftypisom', pad(20)), mov: B([0, 0, 0, 20], 'ftypqt  ', pad(20)), oldmov: B([0, 0, 0, 8], 'wide', [0, 0, 1, 0], 'mdat'), m4a: B([0, 0, 0, 24], 'ftypM4A ', pad(20)),
  webm: B([0x1A, 0x45, 0xDF, 0xA3], pad(20)), wav: B('RIFF', pad(4), 'WAVEfmt ', pad(9)), mp3: B('ID3', [3, 0], pad(20)), mp3raw: B([0xFF, 0xFB, 0x90, 0], pad(20)), mp3pad: B(pad(400), [0xFF, 0xFB, 0x90, 0], pad(20)), aac: B([0xFF, 0xF1, 0x50, 0x80], pad(20)), ogg: B('OggS', pad(20)),
  pdf: B('%PDF-1.6\n1 0 obj <</Type /Catalog>> endobj'), ai: B('%PDF-1.6\n1 0 obj <</PieceInfo <</Illustrator 9 0 R>>>> endobj <</AIPrivateData1 10 0 R>>'), oldai: B('%!PS-Adobe-3.0 \r%%Creator: Adobe Illustrator(R) 8.0\r%AI5_FileFormat 4.0\r'),
  eps: B('%!PS-Adobe-3.1 EPSF-3.0\n%%Creator: Adobe Illustrator(R) 24\n%%BoundingBox: 0 0 10 10\n'), epsbin: B([0xC5, 0xD0, 0xD3, 0xC6], pad(28)), indd: B([0x06, 0x06, 0xED, 0xF5, 0xD8, 0x1D, 0x46, 0xE5, 0xBD, 0x31, 0xEF, 0xE7, 0xFE, 0x74, 0xB7, 0x1D], 'DOCUMENT', pad(9)),
  idml: B([0x50, 0x4B, 3, 4], pad(26), 'mimetypeapplication/vnd.adobe.indesign-idml-package'), docx: B([0x50, 0x4B, 3, 4], pad(26), '[Content_Types].xml', 'word/document.xml'), zip: B([0x50, 0x4B, 3, 4], pad(26), 'photos/a.jpg'), psd: B('8BPS', [0, 1], pad(20)),
  otf: B('OTTO', [0, 12], pad(20)), ttf: B([0, 1, 0, 0, 0, 14], pad(20)), woff: B('wOFF', pad(20)), woff2: B('wOF2', pad(20)), exe: B('MZ', [0x90, 0], pad(80)), macho: B([0xCF, 0xFA, 0xED, 0xFE], pad(20)),
  svg: B('<?xml version="1.0"?>\n<!-- Generator: Adobe Illustrator -->\n<!DOCTYPE svg PUBLIC "x" "y">\n<svg viewBox="0 0 1 1"></svg>'), html: B('<!DOCTYPE html><html><script>alert(1)</script></html>'), htmlsvg: B('<html><body><svg></svg></body></html>'), text: B('name,price\nMug,12\n'), junk: B([1, 2, 3, 0, 5, 6, 7, 8, 9, 200, 201]),
};
const check = (f, name, type) => cbCheckFile({ bytes: F[f], name, type });

test('reads the real type from the bytes', () => {
  const same = ['jpg', 'png', 'gif', 'webp', 'heic', 'mp4', 'mov', 'm4a', 'webm', 'wav', 'mp3', 'aac', 'ogg', 'pdf', 'ai', 'eps', 'indd', 'idml', 'docx', 'zip', 'psd', 'otf', 'ttf', 'woff', 'woff2', 'exe', 'svg', 'html', 'text'];
  for (const [f, k] of [...same.map((x) => [x, x]), ['oldmov', 'mov'], ['mp3raw', 'mp3'], ['oldai', 'ai'], ['epsbin', 'eps'], ['macho', 'exe'], ['htmlsvg', 'html']]) assert.equal(cbSniff(F[f])?.kind, k, f);
  assert.equal(cbSniff(F.junk), null);
});
test('Illustrator marks are found deep inside a big file', () => {
  const big = new Uint8Array(900000).fill(32); big.set(B('%PDF-1.6\n')); big.set(B('/AIPrivateData1 5 0 R'), 880000); assert.equal(cbSniff(big).kind, 'ai');
});
test('design files and fonts are accepted and keep their own extension', () => {
  for (const [f, name, type, ext] of [['ai', 'logo.ai', 'application/postscript', '.ai'], ['ai', 'logo.ai', '', '.ai'], ['pdf', 'logo.ai', 'application/pdf', '.ai'], ['oldai', 'logo.ai', 'application/postscript', '.ai'], ['eps', 'logo.eps', 'application/postscript', '.eps'], ['epsbin', 'logo.eps', '', '.eps'], ['indd', 'book.indd', '', '.indd'], ['idml', 'book.idml', '', '.idml'], ['idml', 'book.idml', 'application/zip', '.idml'],
    ['otf', 'A.otf', '', '.otf'], ['ttf', 'A.ttf', 'font/ttf', '.ttf'], ['woff2', 'A.woff2', 'font/woff2', '.woff2'], ['woff', 'A.woff', 'font/woff', '.woff']]) { const r = check(f, name, type); assert.ok(r.ok, name + ': ' + r.error); assert.equal(r.ext, ext, name); }
  assert.ok(check('ai', 'a.ai', '').original && check('indd', 'a.indd', '').original && !check('jpg', 'a.jpg', 'image/jpeg').original);
});
test('a file pretending to be something else is refused, with a plain reason', () => {
  for (const [f, name, type] of [['html', 'photo.png', 'image/png'], ['html', 'logo.svg', 'image/svg+xml'], ['exe', 'logo.ai', 'application/postscript'], ['exe', 'photo.jpg', 'image/jpeg'], ['macho', 'font.otf', 'font/otf'], ['zip', 'logo.ai', ''], ['text', 'book.indd', ''], ['jpg', 'font.ttf', 'font/ttf'], ['html', 'invoice.pdf', 'application/pdf'], ['junk', 'logo.eps', ''], ['zip', 'book.idml', ''], ['html', '', 'image/png'], ['html', '', 'application/postscript'], ['png', 'clip.mp4', 'video/mp4']]) {
    const r = check(f, name, type); assert.equal(r.ok, false, `${f} as ${name || type}`); assert.match(r.error, /isn’t really|but inside it’s/); }
  assert.match(cbCheckFile({ bytes: new Uint8Array(0), name: 'a.png', type: 'image/png' }).error, /empty/);
});
test('harmless mix-ups are corrected, not refused', () => {
  const p = check('png', 'photo.jpg', 'image/jpeg'); assert.deepEqual([p.type, p.ext], ['image/png', '.png']);
  assert.equal(check('jpg', 'IMG_1.heic', 'image/heic').type, 'image/jpeg');
  assert.equal(check('ai', 'guide.pdf', 'application/pdf').type, 'application/pdf');
  assert.equal(check('jpg', 'video.mp4', 'image/jpeg').type, 'image/jpeg'); // a video's cover picture sent under the video's name
});
test('everything the studio already uploads still goes through', () => {
  for (const [f, name, type] of [['jpg', '', 'image/jpeg'], ['png', '', 'image/png'], ['svg', '', 'image/svg+xml'], ['webp', 'a.webp', 'image/webp'], ['mp4', 'a.mp4', 'video/mp4'], ['oldmov', 'a.mov', 'video/quicktime'], ['webm', '', 'audio/webm;codecs=opus'], ['mp4', 'voice.m4a', 'audio/mp4'], ['m4a', 'voice.m4a', 'audio/x-m4a'], ['mp3raw', 'a.mp3', 'audio/mpeg'], ['mp3pad', 'a.mp3', 'audio/mpeg'], ['wav', 'a.wav', 'audio/x-wav'],
    ['text', 'a.csv', 'text/csv'], ['text', 'a.txt', 'text/plain'], ['docx', 'a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['zip', 'brushes.zip', 'application/zip'], ['zip', 'x.brushset', 'application/octet-stream'], ['junk', 'x.brush', 'application/octet-stream'], ['junk', 'thing.xyz', ''], ['pdf', 'a.pdf', 'application/pdf'], ['text', 'list.xls', 'application/vnd.ms-excel']]) { const r = check(f, name, type); assert.ok(r.ok, `${name || type}: ${r.error}`); }
  assert.equal(check('webm', '', 'audio/webm;codecs=opus').type, 'audio/webm;codecs=opus');
  assert.equal(check('mp4', 'voice.m4a', 'audio/mp4').type, 'audio/mp4');
  assert.equal(check('docx', 'a.docx', '').ext, '.docx');
});
test('knows the page Illustrator leaves when a file has no PDF copy', () => {
  assert.ok(cbAiNoPdfText('This is an Adobe® Illustrator® File that was\nsaved without PDF Content. To Place or open this file'));
  assert.ok(!cbAiNoPdfText('Summer menu'));
});
