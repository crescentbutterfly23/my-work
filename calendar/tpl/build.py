"""Starter template library: one set of 4 templates per brand.
Writes calendar/tpl/<brand>/<id>.svg (background art with the real logo baked in),
calendar/tpl/<brand>/logo.png and calendar/tpl/library.json."""
import base64, json, os, shutil
from PIL import Image

ROOT = '/home/claude/my-work/'
OUT = ROOT + 'calendar/tpl/'
LOGOS = ROOT + 'assets/projects/Velum/01_Logo/PNG/'
W, H = 1080, 1350

import io
def b64(path, tw=None):
    im = Image.open(path).convert('RGBA')
    if tw and im.width > tw * 1.6: im = im.resize((int(tw * 1.6), int(im.height * tw * 1.6 / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()

def img(path, x, y, w=None, h=None, op=1):
    im = Image.open(path); iw, ih = im.size
    if w and not h: h = w * ih / iw
    if h and not w: w = h * iw / ih
    return f'<image href="{b64(path, w)}" x="{x:.0f}" y="{y:.0f}" width="{w:.0f}" height="{h:.0f}" opacity="{op}" preserveAspectRatio="xMidYMid meet"/>'

def rect(x, y, w, h, fill='none', rx=0, stroke=None, sw=0, op=1):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" opacity="{op}"{s}/>'

def hole_bg(fill, holes, rx=0):
    """Full-canvas fill with see-through windows where client photos show."""
    d = f'M0 0H{W}V{H}H0Z'
    for (x, y, w, h) in holes:
        if rx:
            d += f' M{x+rx} {y}H{x+w-rx}A{rx} {rx} 0 0 1 {x+w} {y+rx}V{y+h-rx}A{rx} {rx} 0 0 1 {x+w-rx} {y+h}H{x+rx}A{rx} {rx} 0 0 1 {x} {y+h-rx}V{y+rx}A{rx} {rx} 0 0 1 {x+rx} {y}Z'
        else:
            d += f' M{x} {y}H{x+w}V{y+h}H{x}Z'
    return f'<path d="{d}" fill="{fill}" fill-rule="evenodd"/>'

def sparkle(cx, cy, r, fill):
    k = r * .22
    return f'<path d="M{cx} {cy-r}C{cx+k*.4} {cy-k} {cx+k} {cy-k*.4} {cx+r} {cy}C{cx+k} {cy+k*.4} {cx+k*.4} {cy+k} {cx} {cy+r}C{cx-k*.4} {cy+k} {cx-k} {cy+k*.4} {cx-r} {cy}C{cx-k} {cy-k*.4} {cx-k*.4} {cy-k} {cx} {cy-r}Z" fill="{fill}"/>'

def svg(*parts, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{defs}</defs>{"".join(parts)}</svg>'

_n = [0]
def T(label, x, y, w, h, font, size, color, ph='', mx=40, **kw):
    _n[0] += 1
    b = dict(id='f%d' % _n[0], type='text', x=x / W, y=y / H, w=w / W, h=h / H, label=label, ph=ph, max=mx, font=font, size=size, color=color, align='left', resize='fixed')
    b.update(kw); return b
def F(text, x, y, w, h, font, size, color, **kw):  # fixed design text
    return T(text[:30], x, y, w, h, font, size, color, ph=text, fixed=True, **kw)
def P(label, x, y, w, h, **kw):
    _n[0] += 1
    b = dict(id='p%d' % _n[0], type='photo', x=x / W, y=y / H, w=w / W, h=h / H, label=label, req=True); b.update(kw); return b

LIB = []
_V = ROOT + 'assets/projects/Velum/07_Photography/References/'
_A = '/home/claude/gh/analopezcosmetics_analopezcosmetics/site/assets/img/'
_C = '/home/claude/des/cut/'
SAMPLES = {
    'cb-project': ROOT + 'assets/projects/casa-croqueta/cover-mrurcigw.jpg',
    'vl-story': _V + 'velum-foto-07-properties-esquina-hormigon.jpg', 'vl-horizon': _V + 'velum-foto-05-mobility-camioneta-horizonte.jpg', 'vl-event': _V + 'velum-foto-14-aire-figura-llanura.jpg',
    'al-chapter': _A + 'jasmine-wall-1408.jpg', 'al-fragrance': _A + 'p-bottle-900.jpg', 'al-quote': _A + 'leaf-shadow-1408.jpg',
    'mc-producto': _C + 'combo.png', 'mc-sorteo': _C + 'fregasuelos.png', 'mc-oferta': _C + 'desinfectante.png',
    'md-producto': _C + 'colonia.png', 'md-lista': _C + 'brisa.png',
    'cc-special': ROOT + 'assets/projects/Casa Croqueta/Website/assets/img/app-openbox.jpg',
}
def brand(key, name, colors, fonts, logo_src, tpls):
    os.makedirs(OUT + key, exist_ok=True)
    im = Image.open(logo_src).convert('RGBA'); im.thumbnail((900, 900)); im.save(OUT + key + '/logo.png', optimize=True)
    out = []
    for t in tpls:
        for b in t['boxes']:  # placeholders name the field ("Headline", "Description"), not sample copy
            if b['type'] == 'text' and not b.get('fixed'): b['sample'] = b['ph']; b['ph'] = b['label']  # sample = on-brand copy for previews
        sp = SAMPLES.get(t['id'])  # on-brand placeholder photo for previews
        if sp:
            for b in t['boxes']:
                if b['type'] == 'photo':
                    im = Image.open(sp); cut = im.mode in ('RGBA', 'LA', 'P') and sp.endswith('.png')
                    im = im.convert('RGBA' if cut else 'RGB'); im.thumbnail((1100, 1400))
                    fn = f'sample-{t["id"]}.' + ('png' if cut else 'jpg')
                    im.save(OUT + key + '/' + fn, **({'optimize': True} if cut else {'quality': 80, 'optimize': True}))
                    b['samplePhoto'] = f'/calendar/tpl/{key}/{fn}'
        first = next((b for b in t['boxes'] if b['type'] == 'text' and not b.get('fixed')), None)
        if first: first['req'] = True
        open(OUT + f'{key}/{t["id"]}.svg', 'w').write(t.pop('svg'))
        t['bg'] = f'/calendar/tpl/{key}/{t["id"]}.svg'
        t.setdefault('w', W); t.setdefault('h', H); t.setdefault('photoLayer', 'under'); t['on'] = True
        out.append(t)
    LIB.append(dict(key=key, name=name, colors=[dict(name=n, hex=h) for n, h in colors], fonts=[dict(name=n, use=u) for n, u in fonts],
                    logo=f'/calendar/tpl/{key}/logo.png', templates=out))

# ======================= CRESCENT BUTTERFLY =======================
INK, CRIM, CORAL, BLUSH, PAPER = '#14110F', '#BA132F', '#F15B6B', '#F9C4D6', '#F3EBE3'
CBW, CBM = ROOT + 'calendar/wordmark.png', ROOT + 'calendar/mark.png'
lines = '<pattern id="ln" width="40" height="44" patternUnits="userSpaceOnUse"><path d="M0 43.5H40" stroke="#14110F" stroke-opacity=".07"/></pattern>'
dots = '<pattern id="dt" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.2" fill="#F15B6B" fill-opacity=".55"/></pattern>'
footer = lambda: rect(60, 1236, 960, 2, INK, op=.85) + img(CBW, 60, 1262, w=170)
HF, BF, CF, MF = 'Archivo Black', 'Inter', 'Caveat', 'Space Mono'
brand('crescent-butterfly', 'Crescent Butterfly',
      [('Ink', INK), ('Crimson', CRIM), ('Coral', CORAL), ('Blush', BLUSH), ('Paper', PAPER)],
      [(HF, 'Headlines'), (BF, 'Body'), (CF, 'Handwritten notes'), (MF, 'Small labels')], CBW, [
    dict(id='cb-project', name='New project', desc='Show a finished piece with a short note.', fill=PAPER,
         svg=svg(hole_bg(PAPER, [(110, 330, 860, 600)]), rect(0, 0, W, H, 'url(#ln)'), rect(118, 338, 860, 600, 'none', stroke=INK, sw=0),
                 rect(96, 316, 888, 628, 'none', stroke='#fff', sw=28), rect(124, 958, 860, 14, INK), rect(970, 330, 14, 628, INK),
                 sparkle(1000, 120, 34, INK), footer(), defs=lines),
         boxes=[T('Headline', 60, 90, 880, 210, HF, 92, INK, 'Casa Croqueta', 28, case='upper', valign='bottom', lh=.98),
                P('Project photo', 110, 330, 860, 600),
                T('Note', 600, 990, 420, 70, CF, 52, CRIM, 'mascot, bags & all ↓', 30, align='right'),
                T('Description', 60, 1000, 520, 200, BF, 30, INK, 'Brand identity, packaging and a mascot for a Miami café.', 110, lh=1.35),
                F('CRESCENTBUTTERFLY · DESIGN', 560, 1272, 460, 30, MF, 18, INK, align='right', weight=700, ls=8)]),
    dict(id='cb-quote', name='Quote', desc='A short thought on a pink card.', fill=BLUSH,
         svg=svg(rect(0, 0, W, H, BLUSH), rect(0, 0, W, H, 'url(#dt)'), rect(126, 166, 850, 960, INK), rect(100, 140, 850, 960, PAPER, stroke=INK, sw=5),
                 sparkle(900, 140, 46, INK), f'<text x="150" y="230" font-size="70" fill="{CORAL}" font-family="Arial">*</text>',
                 img(CBM, 760, 950, w=170), img(CBW, 60, 1200, w=200), defs=dots),
         boxes=[T('First line', 160, 240, 730, 330, HF, 80, INK, 'Good design is quiet precision.', 60, case='upper', lh=1.0),
                T('Second line', 160, 590, 730, 330, HF, 80, CRIM, 'Great design also has a little wonder in it.', 70, case='upper', lh=1.0),
                T('Signature', 160, 950, 560, 80, CF, 58, INK, '— Natalie', 30),
                F('STUDIO NOTES', 620, 1215, 400, 30, MF, 18, INK, align='right', weight=700, ls=8)]),
    dict(id='cb-announce', name='Announcement', desc='News, openings, launches — on crimson.', fill=CRIM, photoLayer='under',
         svg=svg(rect(0, 0, W, H, CRIM), rect(88, 968, 470, 96, INK), rect(80, 960, 470, 96, PAPER, stroke=INK, sw=4),
                 img(CBM, 760, 1000, w=260, op=.95), rect(60, 1236, 960, 2, PAPER, op=.6)),
         boxes=[T('Headline', 60, 100, 960, 520, HF, 140, '#FFFFFF', 'Let’s make something loud.', 44, case='upper', lh=.95, valign='bottom'),
                T('Description', 60, 660, 820, 240, BF, 38, '#FFFFFF', 'Launching a brand, refreshing your look, or need a designer in your corner? Tell me about it.', 160, lh=1.35),
                T('Button', 96, 976, 438, 64, MF, 30, INK, 'Start a project', 24, align='center', valign='middle', weight=700),
                T('Small note', 60, 1100, 640, 70, CF, 48, BLUSH, 'I reply to every single one — promise.', 50),
                F('DM OR LINK IN BIO', 60, 1262, 600, 30, MF, 18, PAPER, weight=700, ls=8)]),
    dict(id='cb-steps', name='Three steps', desc='A process or a quick how-to.', fill=PAPER,
         svg=svg(rect(0, 0, W, H, PAPER), rect(0, 0, W, H, 'url(#ln)'), sparkle(990, 130, 40, INK),
                 *[rect(66, 566 + i * 150, 80, 80, INK) + rect(60, 560 + i * 150, 80, 80, [BLUSH, PAPER, CORAL][i], stroke=INK, sw=4) for i in range(3)],
                 footer(), defs=lines),
         boxes=[T('Headline', 60, 110, 900, 330, HF, 104, INK, 'How a project flies', 30, case='upper', lh=.95, valign='bottom'),
                *[F(str(i + 1), 60, 560 + i * 150, 80, 80, HF, 44, INK, align='center', valign='middle') for i in range(3)],
                *[T(f'Step {i + 1}', 175, 562 + i * 150, 840, 76, HF, 50, INK, ['Listen', 'Sketch', 'Refine'][i], 22, case='upper', valign='middle') for i in range(3)],
                T('Closing line', 60, 1040, 800, 150, BF, 32, INK, 'Final files in every format you need, organized so they’re a joy to use.', 110, lh=1.35),
                F('CRESCENTBUTTERFLY · DESIGN', 560, 1272, 460, 30, MF, 18, INK, align='right', weight=700, ls=8)]),
])

# ======================= VELUM =======================
BONE, NAVY, GOLD, CREAM, MID = '#F4F0EE', '#0B1D34', '#D4AF37', '#E8DCC0', '#20344D'
VL_LIGHT, VL_DARK = LOGOS + 'velum-primary-light-bg@600w.png', LOGOS + 'velum-primary-dark-bg@600w.png'
CZ, MS = 'Cinzel', 'Montserrat'
grad = lambda id_, a, b: f'<linearGradient id="{id_}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{NAVY}" stop-opacity="{a}"/><stop offset="1" stop-color="{NAVY}" stop-opacity="{b}"/></linearGradient>'
brand('velum', 'Velum', [('Velum Blue', NAVY), ('Velum Gold', GOLD), ('Bone White', BONE), ('Cream', CREAM), ('Mid Blue', MID)],
      [(CZ, 'Headlines (capitals only)'), (MS, 'Body')], VL_LIGHT, [
    dict(id='vl-story', name='Story', desc='A photo and one elevated line.', fill=BONE,
         svg=svg(hole_bg(BONE, [(60, 140, 960, 760)]), img(VL_LIGHT, 860, 44, w=160), sparkle(78, 960, 11, GOLD), rect(60, 1240, 960, 1, NAVY, op=.18)),
         boxes=[P('Photo', 60, 140, 960, 760),
                T('Headline', 60, 990, 960, 190, CZ, 50, NAVY, 'Un espacio bien concebido no se habita: se descubre', 70, case='upper', ls=4, lh=1.2, weight=500),
                T('Footer line', 60, 1268, 960, 30, MS, 17, NAVY, 'Velum Properties · Inmuebles y turismo', 60, case='upper', ls=24, weight=600, opacity=.7)]),
    dict(id='vl-statement', name='Statement', desc='Words only, centred on Velum blue.', fill=NAVY,
         svg=svg(rect(0, 0, W, H, NAVY), rect(44, 44, W - 88, H - 88, 'none', stroke=GOLD, sw=1.5, op=.35), sparkle(540, 140, 13, GOLD), img(VL_DARK, 430, 1140, w=220)),
         boxes=[T('Description', 150, 260, 780, 560, CZ, 40, BONE, 'Un viaje puede convertirse en una experiencia. Un aroma, en un recuerdo.', 160, case='upper', ls=6, lh=1.45, align='center', valign='middle', lines=True, weight=500),
                T('Gold line', 150, 860, 780, 160, CZ, 40, GOLD, 'Más allá de lo visible.', 50, case='upper', ls=6, lh=1.4, align='center', weight=500)]),
    dict(id='vl-horizon', name='Full photo', desc='One big photo with a two-part headline.', fill=NAVY,
         svg=svg(rect(0, 0, W, 560, 'url(#g1)'), rect(0, 900, W, 450, 'url(#g2)'), rect(60, 1220, 960, 1, BONE, op=.35), img(VL_DARK, 830, 1240, w=190), sparkle(1010, 70, 11, GOLD),
                 defs=grad('g1', .78, 0) + grad('g2', 0, .85)),
         boxes=[P('Photo', 0, 0, W, H),
                T('Headline', 60, 70, 900, 260, CZ, 60, BONE, 'El horizonte ya no es un límite.', 50, case='upper', ls=4, lh=1.12, weight=500),
                T('Gold line', 60, 340, 900, 150, CZ, 60, GOLD, 'Es una dirección.', 34, case='upper', ls=4, lh=1.12, weight=500),
                T('Footer line', 60, 1262, 700, 30, MS, 17, BONE, 'Velum Mobility · Movilidad eléctrica', 60, case='upper', ls=24, weight=600, opacity=.8)]),
    dict(id='vl-event', name='Event', desc='Date, place and a photo.', fill=BONE,
         svg=svg(hole_bg(BONE, [(60, 60, 960, 560)]), rect(0, 900, W, 450, NAVY), sparkle(78, 680, 11, GOLD), img(VL_DARK, 830, 1236, w=190)),
         boxes=[P('Photo', 60, 60, 960, 560),
                T('Headline', 60, 720, 960, 160, CZ, 54, NAVY, 'Una noche bajo el cielo', 40, case='upper', ls=4, lh=1.15, weight=500),
                T('Date', 60, 950, 960, 100, CZ, 76, GOLD, '12 · Diciembre', 22, case='upper', ls=6, weight=500),
                T('Time and place', 60, 1070, 720, 120, MS, 30, BONE, '8:00 PM · Hotel Nacional, La Habana', 70, lh=1.4),
                T('Footer line', 60, 1262, 700, 30, MS, 17, BONE, 'Por invitación', 40, case='upper', ls=24, weight=600, opacity=.75)]),
])

# ======================= ANALOPEZ =======================
AB, AB2, AG, AO, AC, AA, AS, AK = '#F5F0EA', '#EDE5DA', '#1C2417', '#585C41', '#492B17', '#B8762A', '#D6BD9A', '#0D0D0C'
AL_DARK, AL_LIGHT, AL_MONO = LOGOS + 'analopez-primary-negro@600w.png', LOGOS + 'analopez-primary-jazmin@600w.png', LOGOS + 'analopez-monogram-jazmin@1024w.png'
BD, PP = 'Bodoni Moda', 'Poppins'
foot = lambda c: rect(60, 1244, 960, 1, c, op=.35)
brand('analopez', 'AnaLopez', [('Black', AK), ('Deep Green', AG), ('Olive', AO), ('Cacao', AC), ('Amber', AA), ('Sand', AS), ('Bone', AB)],
      [(BD, 'Headlines (italic in amber for the second line)'), (PP, 'Body, light')], AL_DARK, [
    dict(id='al-chapter', name='Chapter', desc='A story post: photo, title and a few lines.', fill=AB,
         svg=svg(hole_bg(AB, [(60, 120, 960, 620)]), img(AL_DARK, 880, 46, w=140), foot(AK)),
         boxes=[P('Photo', 60, 120, 960, 620),
                T('Headline', 60, 790, 960, 96, BD, 66, AK, 'Cada mañana olía a', 34, weight=400),
                T('Italic line', 60, 880, 960, 100, BD, 66, AA, 'jazmín.', 30, italic=True, weight=400),
                T('Description', 60, 1000, 800, 200, PP, 25, AK, 'En La Habana, junto al cuarto donde dormía de niño el fundador de la casa, crecía una planta de jazmín.', 200, weight=300, lh=1.5, opacity=.85),
                T('Collection', 60, 1264, 520, 30, PP, 16, AA, 'El Jardín · Jazmín y azahar', 40, case='upper', ls=20, weight=500),
                T('Next chapter', 560, 1264, 460, 30, PP, 16, AK, 'Continúa · Ana', 40, case='upper', ls=20, weight=500, align='right', opacity=.75)]),
    dict(id='al-fragrance', name='Fragrance', desc='A product with its notes.', fill=AG,
         svg=svg(hole_bg(AG, [(600, 120, 420, 560)]), img(AL_LIGHT, 880, 46, w=140), *[rect(60, 832 + i * 66, 960, 1, AS, op=.18) for i in range(3)], foot(AA)),
         boxes=[P('Product photo', 600, 120, 420, 560),
                T('Product name', 60, 120, 500, 100, BD, 70, AB, 'El Jardín', 24, weight=400),
                T('Italic line', 60, 215, 500, 200, BD, 60, AA, 'Eau de Parfum', 34, italic=True, weight=400, lh=1.1),
                T('Description', 60, 450, 480, 220, PP, 23, AB, 'No huele a Cuba en abstracto: huele a un jardín concreto, a una hora concreta de la mañana.', 150, weight=300, lh=1.55, opacity=.8),
                *[F(lbl, 60, 790 + i * 66, 160, 36, PP, 15, AB, case='upper', ls=24, weight=500, valign='middle', opacity=.6) for i, lbl in enumerate(['Salida', 'Corazón', 'Fondo'])],
                *[T(lbl, 230, 786 + i * 66, 790, 44, BD, 30, AB, v, 40, italic=True, valign='middle', weight=400) for i, (lbl, v) in enumerate([('Top notes', 'hoja verde, bergamota'), ('Heart notes', 'jazmín, azahar'), ('Base notes', 'ámbar, maderas suaves, almizcle')])],
                T('Collection', 60, 1264, 520, 30, PP, 16, AA, 'El corazón de la casa', 40, case='upper', ls=20, weight=500),
                T('Next chapter', 560, 1264, 460, 30, PP, 16, AB, 'Continúa · Las mañanas', 40, case='upper', ls=20, weight=500, align='right', opacity=.7)]),
    dict(id='al-quote', name='Quote', desc='A line from the story over a photo.', fill=AG,
         svg=svg(rect(0, 0, W, H, AG, op=.72), img(AL_LIGHT, 450, 1240, w=180)),
         boxes=[P('Background photo', 0, 0, W, H, req=False),
                T('Quote', 100, 300, 880, 400, BD, 78, AB, '“Cada mañana olía a jazmín.”', 70, align='center', valign='middle', weight=400, lh=1.15),
                T('Place', 100, 730, 880, 30, PP, 15, AB, 'La Habana', 30, case='upper', ls=30, align='center', weight=500, opacity=.75),
                T('Description', 160, 800, 760, 160, PP, 25, AB, 'Un día la planta desapareció. Pero su aroma se quedó en la memoria.', 160, align='center', weight=300, lh=1.55, opacity=.85),
                T('Product line', 100, 1150, 880, 30, PP, 16, AA, 'Crema corporal El Jardín · Jazmín y ámbar suave', 60, case='upper', ls=20, align='center', weight=500)]),
    dict(id='al-launch', name='Launch', desc='An announcement with a call to action.', fill=AB,
         svg=svg(rect(0, 0, W, 820, AB), rect(0, 820, W, 530, AO), img(AL_DARK, 290, 150, w=500), rect(290, 640, 500, 66, 'none', stroke=AK, sw=1.5),
                 img(AL_MONO, 690, 880, w=330, op=.9)),
         boxes=[T('Headline', 100, 390, 880, 90, BD, 54, AK, 'La historia empezó con una planta.', 50, align='center', valign='middle', weight=400),
                T('Italic line', 100, 480, 880, 100, BD, 54, AA, 'Ahora continúa contigo.', 40, align='center', valign='middle', italic=True, weight=400),
                T('Button', 300, 648, 480, 50, PP, 16, AK, 'Lista de lanzamiento · enlace en la bio', 44, case='upper', ls=18, align='center', valign='middle', weight=500),
                T('Bottom line', 60, 1270, 600, 30, PP, 16, AB, 'El Jardín · Habana', 40, case='upper', ls=20, weight=500, opacity=.85)]),
])

# ======================= MISTER COMPRAS / MISTER DAMIÁN =======================
MB, MY, ML, MD_BG = '#0B1A8C', '#F4EC1E', '#DCE1FF', '#05081F'
MC, MD = '/home/claude/des/cut/mc-logo.png', '/home/claude/des/cut/md-logo.png'
RB = 'Rubik'
band = lambda: f'<path d="M0 1236L{W} 1166V{H}H0Z" fill="{MY}"/><path d="M0 1222L{W} 1152V1166L0 1236Z" fill="#fff"/>'
frame = lambda c='#fff': rect(22, 22, W - 44, H - 44, 'none', rx=28, stroke=c, sw=2, op=.35)
card = lambda x, y, w, h: rect(x + 6, y + 10, w, h, '#000', rx=26, op=.18) + rect(x, y, w, h, '#fff', rx=26)
H1 = dict(font=RB, weight=900, italic=True, case='upper', lh=.9)
brand('mister-compras', 'Mister Compras', [('Azul Mister', MB), ('Amarillo', MY), ('Lila claro', ML), ('Blanco', '#FFFFFF')],
      [(RB, 'Titulares (Black Italic) y texto')], MC, [
    dict(id='mc-producto', name='Producto', desc='Un producto con su foto recortada.', fill=MB, photoLayer='over',
         svg=svg(rect(0, 0, W, H, MB), frame(), card(60, 720, 470, 190), band(), img(MC, 60, 56, w=250)),
         boxes=[T('Titular', 60, 260, 640, 270, size=112, color=MY, ph='Todo para tu casa', mx=30, **H1),
                T('Subtítulo', 60, 535, 640, 90, RB, 54, '#FFFFFF', 'en un solo combo', 30, weight=800, italic=True),
                T('Pregunta', 90, 745, 410, 140, RB, 32, MB, '¿Qué es lo primero que limpias al llegar a casa?', 80, weight=700, lh=1.2, valign='middle'),
                P('Producto (PNG sin fondo)', 560, 520, 480, 540, fit='contain'),
                T('Web', 60, 1080, 480, 44, RB, 28, MY, 'mistercompra.com', 30, weight=700),
                T('Detalle', 540, 1080, 480, 44, RB, 26, '#FFFFFF', 'Envíos en La Habana', 34, weight=700, align='right')]),
    dict(id='mc-sorteo', name='Sorteo', desc='Concurso en tres pasos.', fill=MB, photoLayer='over',
         svg=svg(rect(0, 0, W, H, MB), frame(), f'<circle cx="905" cy="185" r="125" fill="{MY}"/>',
                 *[f'<circle cx="98" cy="{708 + i * 112}" r="38" fill="{MY}"/>' for i in range(3)], band(), img(MC, 60, 56, w=250)),
         boxes=[F('GRATIS', 790, 150, 230, 70, RB, 52, MB, weight=900, italic=True, align='center', valign='middle'),
                T('Titular', 60, 300, 760, 210, size=190, color=MY, ph='Sorteo', mx=14, **H1),
                T('Subtítulo', 60, 500, 760, 100, RB, 84, '#FFFFFF', 'de Navidad', 24, weight=900, italic=True),
                *[F(str(i + 1), 60, 670 + i * 112, 76, 76, RB, 40, MB, weight=900, italic=True, align='center', valign='middle') for i in range(3)],
                *[T(f'Paso {i + 1}', 160, 672 + i * 112, 420, 72, RB, 30, '#FFFFFF', p, 50, weight=700, valign='middle', lh=1.15) for i, p in enumerate(['Sigue a @mister_compras', 'Etiqueta a 2 amigos', 'Dinos de qué municipio eres'])],
                P('Premio (PNG sin fondo)', 600, 620, 440, 560, fit='contain'),
                T('Premio', 60, 1080, 520, 44, RB, 26, '#FFFFFF', 'Premio: Combo Limpieza Completa', 44, weight=700)]),
    dict(id='mc-aviso', name='Aviso', desc='Noticia, horario o pregunta.', fill=MY,
         svg=svg(rect(0, 0, W, H, MB), f'<path d="M0 0H{W}V700L0 800Z" fill="{MY}"/>', frame(MB), img(MC, 760, 920, w=260)),
         boxes=[T('Titular', 60, 110, 960, 520, size=128, color=MB, ph='Pregúntale a Mister Compras', mx=40, valign='bottom', **H1),
                T('Destacado', 60, 880, 660, 90, RB, 56, MY, 'Este viernes', 24, weight=800, italic=True),
                T('Descripción', 60, 975, 660, 170, RB, 32, ML, 'Respuestas en vivo. Déjanos tu pregunta en los comentarios.', 110, weight=600, lh=1.3),
                T('Usuario', 60, 1220, 500, 44, RB, 26, MY, '@mister_compras', 30, weight=700)]),
    dict(id='mc-oferta', name='Oferta', desc='Descuento con fecha límite.', fill=MB, photoLayer='over',
         svg=svg(rect(0, 0, W, H, MB), frame(), rect(60, 760, 420, 86, MY, rx=43), band(), img(MC, 60, 56, w=250)),
         boxes=[T('Oferta', 60, 230, 960, 290, size=250, color=MY, ph='-20%', mx=10, **H1),
                T('Producto', 60, 540, 560, 190, RB, 58, '#FFFFFF', 'en todos los combos de limpieza', 50, weight=800, italic=True, lh=1.05),
                T('Hasta', 80, 768, 380, 70, RB, 32, MB, 'Solo esta semana', 22, weight=900, italic=True, case='upper', align='center', valign='middle'),
                P('Producto (PNG sin fondo)', 560, 600, 480, 580, fit='contain'),
                T('Web', 60, 1080, 480, 44, RB, 28, MY, 'mistercompra.com', 30, weight=700)]),
])
rg = f'<radialGradient id="rg" cx=".75" cy=".2" r="1"><stop offset="0" stop-color="{MB}"/><stop offset="1" stop-color="{MD_BG}"/></radialGradient>'
brand('mister-damian', 'Mister Damián', [('Azul noche', MD_BG), ('Azul Mister', MB), ('Amarillo', MY), ('Crema', '#F8F4E8')],
      [(RB, 'Titulares (Black Italic) y texto')], MD, [
    dict(id='md-producto', name='Producto', desc='Un producto en su marco.', fill=MD_BG, photoLayer='over',
         svg=svg(rect(0, 0, W, H, 'url(#rg)'), frame(MY), rect(600, 330, 420, 600, MB, rx=26, stroke=MY, sw=3), card(60, 720, 470, 170), img(MD, 60, 60, w=250), defs=rg),
         boxes=[T('Titular', 60, 280, 520, 230, size=92, color='#FFFFFF', ph='Huele como un', mx=26, valign='bottom', **H1),
                T('Palabra en amarillo', 60, 515, 520, 130, size=120, color=MY, ph='Mister', mx=12, **H1),
                T('Texto en tarjeta', 90, 740, 410, 130, RB, 30, MB, 'A ese Mister que siempre llega oliendo bien.', 80, weight=700, lh=1.2, valign='middle'),
                P('Producto (PNG sin fondo)', 620, 350, 380, 560, fit='contain'),
                T('Detalle', 60, 1240, 560, 40, RB, 24, ML, '250 ml · en Mister Compras', 40, weight=600),
                T('Usuario', 620, 1240, 400, 40, RB, 24, MY, '@misterdamian', 30, weight=700, align='right')]),
    dict(id='md-historia', name='Historia', desc='Una frase de la comunidad.', fill='#F8F4E8',
         svg=svg(rect(0, 0, W, H, '#F8F4E8'), rect(0, 0, 22, 1220, MY), rect(0, 1220, W, 130, MB),
                 f'<path d="M104 200l40-80h44l-40 80zM172 200l40-80h44l-40 80z" fill="{MY}"/>', f'<circle cx="122" cy="905" r="44" fill="none" stroke="{MB}" stroke-width="3"/>',
                 img(MD, 60, 40, w=200)),
         boxes=[T('Frase', 60, 260, 900, 520, RB, 64, MB, 'Mi abuela siempre decía que una casa limpia es una casa feliz.', 110, weight=800, italic=True, lh=1.15, valign='middle'),
                T('Quién', 190, 868, 820, 44, RB, 32, MB, 'Familia de Centro Habana', 40, weight=800),
                T('Detalle', 190, 914, 820, 36, RB, 24, MB, 'Comunidad Mister Damián', 40, weight=600, opacity=.7),
                T('Llamada', 60, 1258, 960, 50, RB, 28, '#FFFFFF', '¿Quieres contar tu historia? Escríbenos por DM.', 60, weight=700, valign='middle')]),
    dict(id='md-lista', name='Lista', desc='Consejos o pasos en una lista.', fill=MB, photoLayer='over',
         svg=svg(rect(0, 0, W, H, 'url(#rg)'), frame(), card(60, 530, 600, 560),
                 *[rect(92, 580 + i * 100, 40, 40, MY, rx=8) + f'<path d="M101 {600 + i * 100}l8 8 15-17" fill="none" stroke="{MB}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' for i in range(5)],
                 img(MD, 60, 60, w=250), defs=rg),
         boxes=[T('Titular', 60, 250, 960, 250, size=100, color=MY, ph='Limpieza de fin de año', mx=34, valign='bottom', **H1),
                *[T(f'Punto {i + 1}', 150, 574 + i * 100, 490, 54, RB, 30, MB, p, 34, weight=700, valign='middle') for i, p in enumerate(['Ventanas y persianas', 'Pisos con Fregasuelos', 'Cocina y meseta', 'Baño reluciente', 'El cubo de agua a medianoche'])],
                P('Producto (PNG sin fondo)', 640, 700, 400, 480, fit='contain'),
                T('Pregunta', 60, 1240, 600, 40, RB, 24, ML, 'Guarda la lista · ¿tú también tiras el cubo?', 60, weight=600),
                T('Usuario', 660, 1240, 360, 40, RB, 24, MY, '@misterdamian', 30, weight=700, align='right')]),
    dict(id='md-aviso', name='Aviso', desc='Noticia corta sobre azul noche.', fill=MD_BG,
         svg=svg(rect(0, 0, W, H, 'url(#rg)'), frame(MY), rect(60, 800, 140, 10, MY, rx=5), img(MD, 60, 60, w=250), defs=rg),
         boxes=[T('Titular', 60, 280, 960, 400, size=116, color='#FFFFFF', ph='Nuevo aroma en camino', mx=36, valign='bottom', **H1),
                T('Destacado', 60, 690, 960, 100, size=84, color=MY, ph='Lavanda', mx=20, **H1),
                T('Descripción', 60, 850, 820, 220, RB, 34, ML, 'Llega a Mister Compras la próxima semana. Cuéntanos cuál quieres primero.', 140, weight=600, lh=1.35),
                T('Usuario', 60, 1240, 600, 40, RB, 26, MY, '@misterdamian', 30, weight=700)]),
])

# ======================= CASA CROQUETA =======================
CK, CW, CG, CGB, CKR, CBU, CI = '#181716', '#F4F0E8', '#A98245', '#C9A25E', '#A96C3A', '#461419', '#23201D'
CCA = ROOT + 'assets/projects/Casa Croqueta/Website/assets/'
CC_V, CC_SEAL, CC_MONO, CC_BADGE = CCA + 'logo/logo-vertical-light.png', CCA + 'logo/seal-mascot-color.png', CCA + 'logo/seal-monogram-gold.png', CCA + 'logo/badge-oval-gold.png'
CC_BODY, CC_WINK = CCA + 'mascot/fullbody-color.png', CCA + 'mascot/expr-wink.png'
CO, MR = 'Cormorant Garamond', 'Manrope'
star = lambda cx, cy, r, f: '<path d="' + ' '.join(('M' if i == 0 else 'L') + f'{cx + (r if i % 2 == 0 else r * .45) * __import__("math").sin(i * 3.14159 / 5):.1f} {cy - (r if i % 2 == 0 else r * .45) * __import__("math").cos(i * 3.14159 / 5):.1f}' for i in range(10)) + f'Z" fill="{f}"/>'
brand('casa-croqueta', 'Casa Croqueta', [('Casa Black', CK), ('Warm White', CW), ('Gold', CG), ('Bright Gold', CGB), ('Kraft', CKR), ('Burgundy', CBU)],
      [(CO, 'Headlines (italic for accents)'), (MR, 'Body and small labels')], CC_V, [
    dict(id='cc-special', name='Today’s special', desc='A dish with its name and price.', fill=CK,
         svg=svg(hole_bg(CK, [(60, 150, 960, 720)]), rect(76, 166, 928, 688, 'none', stroke=CGB, sw=1.5, op=.7), img(CC_MONO, 60, 40, w=96),
                 rect(60, 1236, 960, 1, CGB, op=.3), img(CC_BADGE, 952, 1196, w=68)),
         boxes=[P('Dish photo', 60, 150, 960, 720),
                T('Headline', 60, 910, 960, 110, CO, 84, CW, 'Croquetas de jamón', 32, weight=600, lh=1.0),
                T('Italic line', 60, 1015, 960, 80, CO, 54, CGB, 'like abuela made them', 40, italic=True, weight=500),
                T('Price or detail', 60, 1120, 700, 50, MR, 28, CW, '6 for $9 · Today only', 40, weight=600, case='upper', ls=10, opacity=.9),
                T('Footer', 60, 1258, 700, 30, MR, 17, CGB, 'Casa Croqueta · Miami', 40, case='upper', ls=24, weight=600)]),
    dict(id='cc-news', name='News from the casa', desc='An announcement with the mascot.', fill=CW,
         svg=svg(rect(0, 0, W, H, CW), rect(40, 40, W - 80, H - 80, 'none', stroke=CI, sw=1, op=.14), img(CC_MONO, 60, 70, w=110),
                 img(CC_BODY, 660, 330, w=420), rect(60, 980, 430, 84, CK)),
         boxes=[T('Headline', 60, 230, 620, 430, CO, 104, CK, 'Now open on Sundays', 40, weight=600, lh=.95, valign='bottom'),
                T('Italic line', 60, 670, 600, 90, CO, 56, CKR, 'brunch is served', 30, italic=True, weight=500),
                T('Description', 60, 780, 560, 170, MR, 30, CI, 'Pastelitos, croquetas and café con leche from 9 to 2.', 120, weight=400, lh=1.45),
                T('Button', 70, 992, 410, 60, MR, 22, CGB, 'Order ahead · link in bio', 32, case='upper', ls=12, weight=700, align='center', valign='middle'),
                T('Footer', 60, 1240, 700, 30, MR, 17, CI, 'From our table to yours', 40, case='upper', ls=24, weight=600, opacity=.75)]),
    dict(id='cc-hours', name='Hours', desc='Opening hours or a closure notice.', fill=CK,
         svg=svg(rect(0, 0, W, H, CK), rect(40, 40, W - 80, H - 80, 'none', stroke=CGB, sw=1.5, op=.6), rect(56, 56, W - 112, H - 112, 'none', stroke=CGB, sw=1, op=.3),
                 img(CC_V, 400, 110, w=280), *[rect(470, 760 + i * 110, 140, 1, CGB, op=.45) for i in range(2)]),
         boxes=[T('Headline', 100, 520, 880, 110, CO, 80, CW, 'Holiday hours', 30, weight=600, align='center', valign='middle'),
                *[T(f'Line {i + 1}', 100, 670 + i * 110, 880, 70, MR, 34, CW, v, 40, weight=500, align='center', valign='middle') for i, v in enumerate(['Dec 24 · 8am – 2pm', 'Dec 25 · Closed', 'Dec 31 · 8am – 6pm'])],
                T('Italic note', 100, 1040, 880, 80, CO, 50, CGB, 'Feliz Navidad, familia', 40, italic=True, weight=500, align='center'),
                T('Address', 100, 1200, 880, 34, MR, 18, CGB, 'Calle Ocho · Miami', 50, case='upper', ls=24, weight=600, align='center')]),
    dict(id='cc-review', name='Review', desc='A kind word from a customer.', fill=CKR,
         svg=svg(rect(0, 0, W, H, CKR), rect(70, 150, 940, 960, CW, rx=6), f'<path d="M150 330c0-70 40-110 100-118v34c-34 8-50 32-50 60h50v84h-100zM290 330c0-70 40-110 100-118v34c-34 8-50 32-50 60h50v84h-100z" fill="{CG}"/>',
                 *[star(560 + i * 64, 270, 24, CG) for i in range(5)], img(CC_WINK, 690, 840, w=270), img(CC_MONO, 488, 1170, w=104)),
         boxes=[T('Review', 140, 430, 780, 380, CO, 66, CK, 'The croquetas taste like my grandma’s kitchen in Havana.', 140, italic=True, weight=500, lh=1.12, valign='middle'),
                T('Name', 140, 860, 540, 44, MR, 26, CK, 'Maria G.', 30, case='upper', ls=16, weight=700),
                T('Where from', 140, 906, 540, 40, MR, 22, CI, 'Google review', 40, weight=500, opacity=.7)]),
])

json.dump(dict(version=1, brands=LIB), open(OUT + 'library.json', 'w'), ensure_ascii=False, indent=1)
for b in LIB: print(b['key'], len(b['templates']), sum(os.path.getsize(OUT + b['key'] + '/' + t['id'] + '.svg') for t in b['templates']) // 1024, 'KB')
