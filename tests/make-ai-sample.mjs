/* Writes made-up Illustrator-style files for testing the importer. No real artwork, nobody's brand.
     node tests/make-ai-sample.mjs OUTDIR [font.ttf]
   sample.ai      3 artboards: shapes, outlines, gradients, a cut-out, clipped and see-through pictures, groups, layers, text, a soft mask, a mesh, a pattern
   no-pdf.ai      saved without "Create PDF Compatible File"
   sample.eps / .indd / .idml   just enough of each to be recognised */
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
const dir = process.argv[2] || '.', fontPath = process.argv[3] || '/System/Library/Fonts/Supplemental/Impact.ttf'; mkdirSync(dir, { recursive: true });
const L1 = (s) => Buffer.from(s, 'latin1');
function pdf(build) { const objs = [], add = (v) => (objs.push(v), objs.length), stream = (d, data) => Buffer.concat([L1(`<< ${d} /Length ${Buffer.byteLength(data, 'latin1')} >>\nstream\n`), Buffer.isBuffer(data) ? data : L1(data), L1('\nendstream')]);
  const root = build(add, stream, objs), out = [L1('%PDF-1.6\n%\xE2\xE3\xCF\xD3\n')], off = []; let n = out[0].length; const push = (b) => { out.push(b); n += b.length; };
  objs.forEach((o, i) => { off.push(n); push(L1(`${i + 1} 0 obj\n`)); push(Buffer.isBuffer(o) ? o : L1(o)); push(L1('\nendobj\n')); }); const x = n;
  push(L1(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root ${root} 0 R >>\nstartxref\n${x}\n%%EOF\n`)); return Buffer.concat(out); }
function ttf(path) { const b = readFileSync(path), t = {}; for (let i = 0, n = b.readUInt16BE(4); i < n; i++) { const o = 12 + i * 16; t[b.toString('latin1', o, o + 4)] = b.readUInt32BE(o + 8); }
  const upm = b.readUInt16BE(t.head + 18), nh = b.readUInt16BE(t.hhea + 34), adv = (g) => b.readUInt16BE(t.hmtx + Math.min(g, nh - 1) * 4) * 1000 / upm; let map = null;
  for (let i = 0, n = b.readUInt16BE(t.cmap + 2); i < n; i++) { const o = t.cmap + b.readUInt32BE(t.cmap + 4 + i * 8 + 4); if (b.readUInt16BE(o) !== 4 || map) continue; const c = b.readUInt16BE(o + 6) / 2; map = (u) => { for (let s = 0; s < c; s++) { const end = b.readUInt16BE(o + 14 + s * 2); if (u > end) continue; const st = b.readUInt16BE(o + 16 + c * 2 + s * 2); if (u < st) return 0; const d = b.readUInt16BE(o + 16 + c * 4 + s * 2), ro = o + 16 + c * 6 + s * 2, r = b.readUInt16BE(ro); if (!r) return (u + d) & 65535; const g = b.readUInt16BE(ro + r + (u - st) * 2); return g ? (g + d) & 65535 : 0; } return 0; }; }
  return { b, widths: Array.from({ length: 95 }, (_, i) => Math.round(adv(map(i + 32)))) }; }

const main = pdf((add, stream, objs) => {
  const pages = add(''), cat = add(''), helv = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); let own = helv;
  if (existsSync(fontPath)) { const f = ttf(fontPath), file = add(stream(`/Length1 ${f.b.length}`, f.b)), nm = 'ABCDEF+' + fontPath.split('/').pop().replace(/\.ttf$/i, '').replace(/\s/g, ''), d = add(`<< /Type /FontDescriptor /FontName /${nm} /Flags 32 /FontBBox [-200 -300 1200 1100] /ItalicAngle 0 /Ascent 1000 /Descent -200 /CapHeight 800 /StemV 80 /FontFile2 ${file} 0 R >>`); own = add(`<< /Type /Font /Subtype /TrueType /BaseFont /${nm} /FirstChar 32 /LastChar 126 /Widths [${f.widths.join(' ')}] /Encoding /WinAnsiEncoding /FontDescriptor ${d} 0 R >>`); }
  const W = 120, H = 80, px = Buffer.alloc(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 3; px[o] = x * 2; px[o + 1] = y * 3; px[o + 2] = (x >> 3) + (y >> 3) & 1 ? 200 : 60; if (x < 20 && y < 20) px[o] = 255, px[o + 1] = px[o + 2] = 0; }
  const img = add(stream(`/Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8`, px)), al = Buffer.alloc(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) al[y * W + x] = Math.hypot(x - 60, y - 40) < 38 ? 255 : 0;
  const sm = add(stream(`/Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8`, al)), cutout = add(stream(`/Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ${sm} 0 R`, px));
  const fn = (a, b) => `<< /FunctionType 2 /Domain [0 1] /C0 [${a}] /C1 [${b}] /N 1 >>`, st = add(`<< /FunctionType 3 /Domain [0 1] /Bounds [.4] /Encode [0 1 0 1] /Functions [${fn('.9 .1 .2', '1 .8 .1')} ${fn('1 .8 .1', '.1 .4 .9')}] >>`);
  const ax = add(`<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [40 0 260 0] /Function ${st} 0 R /Extend [true true] >>`), dia = add(`<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [300 300 460 460] /Function ${st} 0 R /Extend [true true] >>`), rad = add(`<< /ShadingType 3 /ColorSpace /DeviceRGB /Coords [380 180 0 380 180 80] /Function ${fn('1 1 1', '.1 .5 .3')} /Extend [true true] >>`), pat = add(`<< /Type /Pattern /PatternType 2 /Shading ${dia} 0 R >>`);
  const tile = add(stream('/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 12 12] /XStep 12 /YStep 12 /Resources << >>', '.2 .2 .7 rg 0 0 6 6 re f'));
  // one free-form triangle mesh (type 4), 8-bit corners and colours
  const mesh = add(stream('/ShadingType 4 /ColorSpace /DeviceRGB /BitsPerCoordinate 8 /BitsPerComponent 8 /BitsPerFlag 8 /Decode [40 200 40 200 0 1 0 1 0 1]', Buffer.from([0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 255, 0, 0, 128, 255, 0, 0, 255])));
  const fade = add(`<< /ShadingType 2 /ColorSpace /DeviceGray /Coords [240 0 440 0] /Function ${fn('1', '0')} /Extend [true true] >>`), mform = add(stream(`/Type /XObject /Subtype /Form /BBox [0 0 500 500] /Group << /S /Transparency /CS /DeviceGray >> /Resources << /Shading << /F ${fade} 0 R >> >>`, '/F sh'));
  const gsM = add(`<< /Type /ExtGState /SMask << /S /Luminosity /G ${mform} 0 R >> >>`), gsN = add('<< /Type /ExtGState /SMask /None >>'), gsH = add('<< /Type /ExtGState /ca .5 /CA .5 >>'), gsX = add('<< /Type /ExtGState /BM /Multiply >>');
  const grp = add(stream('/Type /XObject /Subtype /Form /BBox [0 0 500 500] /Group << /S /Transparency >>', '1 0 0 rg 300 40 60 60 re f 0 0 1 rg 330 70 60 60 re f'));
  const oc = ['Background', 'Artwork', 'Words', 'Notes to printer'].map((n) => add(`<< /Type /OCG /Name (${n}) >>`));
  const res = `/Resources << /Font << /H ${helv} 0 R /O ${own} 0 R >> /XObject << /I ${img} 0 R /C ${cutout} 0 R /G ${grp} 0 R >> /Shading << /A ${ax} 0 R /R ${rad} 0 R /M ${mesh} 0 R >> /Pattern << /P ${pat} 0 R /T ${tile} 0 R >> /ExtGState << /SM ${gsM} 0 R /N ${gsN} 0 R /HF ${gsH} 0 R /X ${gsX} 0 R >> /Properties << ${oc.map((o, i) => `/L${i} ${o} 0 R`).join(' ')} >> >>`, layer = (i, s) => `/OC /L${i} BDC\n${s}\nEMC\n`;
  const circle = (x, y, r) => { const k = r * .5523; return `${x + r} ${y} m ${x + r} ${y + k} ${x + k} ${y + r} ${x} ${y + r} c ${x - k} ${y + r} ${x - r} ${y + k} ${x - r} ${y} c ${x - r} ${y - k} ${x - k} ${y - r} ${x} ${y - r} c ${x + k} ${y - r} ${x + r} ${y - k} ${x + r} ${y} c h`; };
  const A1 = layer(0, '.97 .94 .88 rg 0 0 500 500 re f') + layer(1, `.8 .1 .2 rg 40 380 100 80 re f
0 0 0 RG 6 w 1 j 1 J .2 .6 .4 rg ${circle(220, 420, 40)} b
q 3 w [12 6] 0 d 0 J .1 .1 .6 RG 300 380 m 340 470 400 330 460 450 c S Q
.3 .2 .5 rg ${circle(90, 300, 45)} ${circle(90, 300, 22)} f*
q 40 40 220 60 re W n /A sh Q
q ${circle(380, 180, 80)} W n /R sh Q
/Pattern cs /P scn 300 300 160 60 re f
q ${circle(220, 300, 50)} W n 1 0 0 1 0 0 cm 150 0 0 100 145 250 cm /I Do Q
q 120 0 0 80 40 130 cm /I Do Q
q 84.85 84.85 -56.57 56.57 230 120 cm /I Do Q`) + layer(2, `0 0 0 rg BT /H 28 Tf 40 220 Td (Editable words) Tj 0 -30 Td (on two lines) Tj ET`) + layer(3, '1 0 1 rg 0 0 500 20 re f');
  const A2 = `1 1 1 rg 0 0 500 300 re f .05 .3 .55 rg BT /O 60 Tf 30 200 Td (Outlined Font) Tj ET
q 1 0 0 1 0 0 cm 20 20 200 120 re W n .9 .5 .1 rg 0 0 100 100 re f .1 .7 .7 rg 60 60 200 60 re f .2 .2 .2 rg ${circle(120, 80, 20)} f Q
q /HF gs .8 0 .4 rg 250 40 80 80 re f Q q /X gs 1 .8 0 rg 300 60 80 80 re f Q
q 150 0 0 100 340 20 cm /C Do Q
q .866 .5 -.5 .866 380 140 cm BT /H 20 Tf 0 0 Td (Turned) Tj ET Q
.5 .5 .5 rg 900 900 50 50 re f`;
  const A3 = `q /M sh Q /Pattern cs /T scn 40 260 120 120 re f q /SM gs .1 .5 .2 rg 240 260 200 120 re f /N gs Q q /HF gs /G Do Q`;
  const kids = [[A1, 500, 500], [A2, 500, 300], [A3, 500, 500]].map(([c, w, h], i) => add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${w} ${h}] ${res} /Contents ${add(stream('', c))} 0 R${i ? '' : ' /PieceInfo << /Illustrator << /LastModified (D:20260101) /Private << /AIMetaData 0 /AIPrivateData1 0 /NumBlock 1 >> >> >>'} >>`));
  objs[pages - 1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] >>`; objs[cat - 1] = `<< /Type /Catalog /Pages ${pages} 0 R /OCProperties << /OCGs [${oc.map((o) => o + ' 0 R').join(' ')}] /D << /Order [${oc.map((o) => o + ' 0 R').join(' ')}] /OFF [${oc[3]} 0 R] >> >> >>`; return cat; });
writeFileSync(dir + '/sample.ai', main);
writeFileSync(dir + '/no-pdf.ai', pdf((add, stream) => { const p = 2, f = 3; add(`<< /Type /Catalog /Pages ${p} 0 R >>`); add('<< /Type /Pages /Count 1 /Kids [4 0 R] >>'); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); add(`<< /Type /Page /Parent ${p} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F ${f} 0 R >> >> /Contents 5 0 R /PieceInfo << /Illustrator << /Private << /AIPrivateData1 0 >> >> >> >>`); add(stream('', 'BT /F 14 Tf 40 700 Td (This is an Adobe\\256 Illustrator\\256 File that was) Tj 0 -20 Td (saved without PDF Content.) Tj ET')); return 1; }));
writeFileSync(dir + '/sample.eps', '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 100\n10 10 80 80 rectfill\nshowpage\n%%EOF\n');
writeFileSync(dir + '/sample.indd', Buffer.concat([Buffer.from([6, 6, 0xED, 0xF5, 0xD8, 0x1D, 0x46, 0xE5, 0xBD, 0x31, 0xEF, 0xE7, 0xFE, 0x74, 0xB7, 0x1D]), L1('DOCUMENT'), Buffer.alloc(4096)]));
{ const n = 'mimetype', d = 'application/vnd.adobe.indesign-idml-package', h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26); writeFileSync(dir + '/sample.idml', Buffer.concat([h, L1(n + d)])); }
writeFileSync(dir + '/fake.png', '<html><script>1</script></html>');
