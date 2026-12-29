#!/usr/bin/env python3
"""Draws the launcher icon: a closed fist holding three matchsticks over the red bar table, on the petrol-blue tiled
wall. Writes the adaptive icon's three Android vector drawables (background, foreground, themed monochrome) and an
SVG preview of the icon as a launcher crops it. Usage: python3 tools/make-icon.py"""
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res/drawable'
INK = '#1A1412'
K = 0.5523  # a quarter circle as one cubic


# ---------- paths as point lists, so a shape can be turned before it is written ----------
class Shape:
    def __init__(self, cmds): self.cmds = cmds

    def turn(self, deg, cx, cy):
        a = math.radians(deg); c, s = math.cos(a), math.sin(a)
        f = lambda p: (cx + (p[0] - cx) * c - (p[1] - cy) * s, cy + (p[0] - cx) * s + (p[1] - cy) * c)
        return Shape([(k, *[f(p) for p in pts]) for k, *pts in self.cmds])

    def move(self, dx, dy): return Shape([(k, *[(p[0] + dx, p[1] + dy) for p in pts]) for k, *pts in self.cmds])

    def __add__(self, other): return Shape(self.cmds + other.cmds)

    @property
    def d(self):
        n = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')
        return ' '.join(k + ' '.join(f'{n(x)},{n(y)}' for x, y in pts) for k, *pts in self.cmds)


def rrect(x, y, w, h, r):
    r = min(r, w / 2, h / 2); k = r * (1 - K); x2, y2 = x + w, y + h
    return Shape([('M', (x + r, y)), ('L', (x2 - r, y)), ('C', (x2 - k, y), (x2, y + k), (x2, y + r)), ('L', (x2, y2 - r)),
                  ('C', (x2, y2 - k), (x2 - k, y2), (x2 - r, y2)), ('L', (x + r, y2)), ('C', (x + k, y2), (x, y2 - k), (x, y2 - r)),
                  ('L', (x, y + r)), ('C', (x, y + k), (x + k, y), (x + r, y)), ('Z',)])


def oval(cx, cy, rx, ry):
    kx, ky = rx * K, ry * K
    return Shape([('M', (cx - rx, cy)), ('C', (cx - rx, cy - ky), (cx - kx, cy - ry), (cx, cy - ry)), ('C', (cx + kx, cy - ry), (cx + rx, cy - ky), (cx + rx, cy)),
                  ('C', (cx + rx, cy + ky), (cx + kx, cy + ry), (cx, cy + ry)), ('C', (cx - kx, cy + ry), (cx - rx, cy + ky), (cx - rx, cy)), ('Z',)])


def line(*pts): return Shape([('M', pts[0])] + [('L', p) for p in pts[1:]])
def curve(p0, c1, c2, p1): return Shape([('M', p0), ('C', c1, c2, p1)])
def lin(x1, y1, x2, y2, *stops): return ('linear', (x1, y1, x2, y2), stops)
def rad(cx, cy, r, *stops): return ('radial', (cx, cy, r), stops)


def art(shape, fill=None, stroke=None, width=0, alpha=1.0):
    return dict(shape=shape, fill=fill, stroke=stroke, width=width, alpha=alpha)


def fit(arts, k, cx, cy):
    """The same drawing, k times the size about (cx, cy): points, line widths and gradients alike."""
    at = lambda x, y: (cx + (x - cx) * k, cy + (y - cy) * k)
    def grad(g):
        if not isinstance(g, tuple): return g
        kind, box, stops = g
        return (kind, (*at(box[0], box[1]), *at(box[2], box[3])) if kind == 'linear' else (*at(box[0], box[1]), box[2] * k), stops)
    return [dict(a, shape=Shape([(c, *[at(*pt) for pt in pts]) for c, *pts in a['shape'].cmds]), fill=grad(a['fill']), width=round(a['width'] * k, 2)) for a in arts]


# ---------- the drawing, in the adaptive icon's 108 x 108 box (a launcher shows about the middle 72) ----------
def background():
    wall = art(rrect(-2, -2, 112, 112, 0), rad(54, 44, 78, (0, '#3285B3'), (0.55, '#17405A'), (1, '#0B1E2E')))
    tiles = Shape([])
    for row, y in enumerate(range(0, 110, 12)):
        for x in range(0 if row % 2 else 12, 110, 24):
            tiles += Shape([('M', (x, y - 7)), ('L', (x + 7, y)), ('L', (x, y + 7)), ('L', (x - 7, y)), ('Z',)])
    glow = art(oval(54, 50, 36, 36), rad(54, 50, 36, (0, '#FFD98A', 0.55), (0.6, '#FFC24A', 0.16), (1, '#FFC24A', 0)))
    top = Shape([('M', (-4, 84)), ('C', (30, 77), (78, 77), (112, 84)), ('L', (112, 112)), ('L', (-4, 112)), ('Z',)])
    table = art(top, lin(0, 78, 0, 108, (0, '#E8563F'), (1, '#9C2A1E')), INK, 2.4)
    shine = art(curve((4, 86.6), (34, 80.6), (74, 80.6), (104, 86.6)), None, '#FF9C80', 1.3, 0.75)
    shadow = art(oval(54, 90.5, 24, 4.2), '#000000', alpha=0.28)
    return [wall, art(tiles, '#FFFFFF', alpha=0.055), glow, table, shine, shadow]


STICKS = [(-25, 1.5), (0, -3), (25, 1.5)]  # lean in degrees, lift
PIVOT = (54, 70)
SKIN = lin(0, 40, 0, 86, (0, '#FBD6B4'), (0.55, '#EDB78F'), (1, '#D2946A'))
SHADE = '#B4764F'


def sticks(mono=False):
    out = []
    for lean, lift in STICKS:
        top = 20 + lift
        turn = lambda s: s.turn(lean, *PIVOT)
        wood, head = turn(line((54, 66), (54, top + 6))), turn(oval(54, top + 2.6, 4.5, 5.7))
        if mono:
            out += [art(wood, None, '#FFFFFF', 5.6), art(head, '#FFFFFF')]
            continue
        out += [art(wood, None, INK, 7.6), art(wood, None, '#E9CB8C', 4.6),
                art(turn(line((52.9, 64), (52.9, top + 9))), None, '#FFF4D2', 1.1, 0.9), art(turn(line((55.5, 64), (55.5, top + 9))), None, '#B98F4E', 1.0, 0.75),
                art(head, rad(*turn(Shape([('M', (52.6, top + 0.8))])).cmds[0][1], 7.5, (0, '#FF8566'), (0.45, '#DE4630'), (1, '#9E2417')), INK, 2.2),
                art(turn(oval(52.4, top + 0.6, 1.25, 1.7)), '#FFFFFF', alpha=0.8)]
    return out


FINGERS = [(32.6, 46.4), (43.3, 43.2), (54.0, 43.9), (64.7, 47.2)]  # left edge and top of each curled finger


def fist():
    out = [art(rrect(41.5, 76, 25, 26, 3), lin(0, 78, 0, 100, (0, '#E2A67C'), (1, '#C98B60')), INK, 2.4)]           # wrist
    out += [art(rrect(36.5, 91.5, 35, 24, 4.5), lin(0, 92, 0, 110, (0, '#FFD766'), (1, '#E19F26')), INK, 2.4),      # cuff
            art(line((38.5, 98.2), (69.5, 98.2)), None, '#B87A14', 1.4, 0.7), art(line((39.5, 94.4), (68.5, 94.4)), None, '#FFF0B5', 1.1, 0.8)]
    out += [art(rrect(32.6, 52, 42.8, 33, 13.5), SKIN, INK, 2.4)]                                                   # the hand's body
    for i, (x, top) in enumerate(FINGERS):
        out += [art(rrect(x, top, 10.7, 66 - top, 5.35), SKIN, INK, 2.4),
                art(curve((x + 2.6, top + 6.4), (x + 2.7, top + 3.9), (x + 3.9, top + 2.7), (x + 5.6, top + 2.5)), None, '#FFF3E3', 1.5, 0.85)]
    out += [art(rrect(34, 60.5, 40.2, 8.5, 0), SKIN)]                                                               # fingers run into the hand
    for x, top in FINGERS[1:]:
        out += [art(line((x, top + 9), (x, 57.2)), None, INK, 2.2)]
    out += [art(curve((36.5, 57.2), (46, 60.2), (62, 60.2), (71.5, 57.2)), None, SHADE, 1.6, 0.6)]                  # knuckle fold
    out += [art(rrect(35, 62.6, 28.6, 13.6, 6.8).turn(9, 45, 68).move(0.5, 2.6), '#5E2E14', alpha=0.24)]          # thumb's shadow
    thumb = rrect(26.4, 59.4, 36.5, 14.2, 7.1).turn(9, 45, 68)
    out += [art(thumb, lin(0, 58, 0, 80, (0, '#FCDCBD'), (0.6, '#EFBC94'), (1, '#D69A70')), INK, 2.4),
            art(rrect(51.6, 61.9, 9.3, 8.2, 3.6).turn(9, 45, 68), '#FFEBD8', '#D9A480', 1.0, 0.95),                 # thumbnail
            art(curve((31, 65.6), (36, 63), (42, 62.9), (47.5, 63.9)).turn(9, 45, 68).move(0, -0.4), None, '#FFF3E3', 1.5, 0.8),
            art(curve((65.5, 78.5), (69.6, 77), (71.6, 74.2), (72.2, 70.5)), None, SHADE, 1.6, 0.6)]
    return out


def monochrome():
    """The themed icon: one flat colour, so the parts are told apart by the gaps between them."""
    out = sticks(mono=True)
    out += [art(rrect(x + 0.8, top + 0.3, 9.1, 57.6 - top, 4.5), '#FFFFFF') for x, top in FINGERS]
    out += [art(rrect(26.4, 59.8, 36.5, 12.4, 6.2).turn(9, 45, 68), '#FFFFFF')]
    palm = Shape([('M', (33.2, 72.7)), ('L', (62.6, 77.4)), ('C', (66.4, 75.2), (67.2, 68.5), (65.8, 60.2)), ('L', (75.4, 60.2)), ('L', (75.4, 72)), ('C', (75.4, 79.5), (69.2, 85), (61.4, 85)),
                  ('L', (46.6, 85)), ('C', (39.5, 85), (33.8, 79.8), (33.2, 72.7)), ('Z',)])
    out += [art(palm, '#FFFFFF'), art(rrect(42.2, 86.6, 23.6, 4.6, 0), '#FFFFFF'), art(rrect(36.5, 92.6, 35, 22, 4.5), '#FFFFFF')]
    return out


# ---------- writers ----------
def argb(color, alpha=1.0): return f'#{round(alpha * 255):02X}{color[1:].upper()}'


def vector(shapes, note):
    rows = ['<?xml version="1.0" encoding="utf-8"?>', '<!-- Written by tools/make-icon.py: change the drawing there. -->',
            '<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"',
            '    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">', f'    <!-- {note} -->']
    for s in shapes:
        a = [f'android:pathData="{s["shape"].d}"']
        if isinstance(s['fill'], str):
            a.append(f'android:fillColor="{argb(s["fill"])}"')
            if s['alpha'] < 1: a.append(f'android:fillAlpha="{s["alpha"]}"')
        if s['stroke']:
            a += [f'android:strokeColor="{argb(s["stroke"])}"', f'android:strokeWidth="{s["width"]}"', 'android:strokeLineCap="round"', 'android:strokeLineJoin="round"']
            if s['alpha'] < 1 and not isinstance(s['fill'], str): a.append(f'android:strokeAlpha="{s["alpha"]}"')
        if not isinstance(s['fill'], tuple):
            rows.append('    <path ' + ' '.join(a) + ' />'); continue
        kind, box, stops = s['fill']
        g = (f'android:type="linear" android:startX="{box[0]:.2f}" android:startY="{box[1]:.2f}" android:endX="{box[2]:.2f}" android:endY="{box[3]:.2f}"' if kind == 'linear'
             else f'android:type="radial" android:centerX="{box[0]:.2f}" android:centerY="{box[1]:.2f}" android:gradientRadius="{box[2]:.2f}"')
        rows += ['    <path ' + ' '.join(a) + '>', '        <aapt:attr name="android:fillColor">', f'            <gradient {g}>']
        rows += [f'                <item android:offset="{st[0]}" android:color="{argb(st[1], st[2] if len(st) > 2 else 1)}" />' for st in stops]
        rows += ['            </gradient>', '        </aapt:attr>', '    </path>']
    return '\n'.join(rows + ['</vector>', ''])


def svg(shapes, prefix):
    defs, body = [], []
    for i, s in enumerate(shapes):
        fill = s['fill'] or 'none'
        if isinstance(fill, tuple):
            kind, box, stops = fill; gid = f'{prefix}{i}'
            head = (f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{box[0]:.2f}" y1="{box[1]:.2f}" x2="{box[2]:.2f}" y2="{box[3]:.2f}">' if kind == 'linear'
                    else f'<radialGradient id="{gid}" gradientUnits="userSpaceOnUse" cx="{box[0]:.2f}" cy="{box[1]:.2f}" r="{box[2]:.2f}">')
            defs.append(head + ''.join(f'<stop offset="{st[0]}" stop-color="{st[1]}" stop-opacity="{st[2] if len(st) > 2 else 1}"/>' for st in stops) + f'</{kind}Gradient>')
            fill = f'url(#{gid})'
        a = f'd="{s["shape"].d}" fill="{fill}"'
        if isinstance(s['fill'], str) and s['alpha'] < 1: a += f' fill-opacity="{s["alpha"]}"'
        if s['stroke']:
            a += f' stroke="{s["stroke"]}" stroke-width="{s["width"]}" stroke-linecap="round" stroke-linejoin="round"'
            if s['alpha'] < 1 and not isinstance(s['fill'], str): a += f' stroke-opacity="{s["alpha"]}"'
        body.append(f'<path {a}/>')
    return ''.join(defs), ''.join(body)


# The fist was drawn large; a launcher's round mask keeps only a circle 66 across, so it is set inside that.
bg, fg, mono = background(), fit(sticks() + fist(), 0.84, 54, 63), fit(monochrome(), 0.84, 54, 63)
(RES / 'ic_launcher_background.xml').write_text(vector(bg, 'The tiled wall, the lamp light and the red table top.'))
(RES / 'ic_launcher_foreground.xml').write_text(vector(fg, 'Three matchsticks in a closed fist.'))
(RES / 'ic_launcher_monochrome.xml').write_text(vector(mono, 'The same fist as one flat shape, for themed icons.'))
(d1, b1), (d2, b2), (_, b3) = svg(bg, 'b'), svg(fg, 'f'), svg(mono, 'm')
# The preview is the icon as a launcher crops it: the middle 72 of 108, with rounded corners.
(ROOT / 'assets-src' / 'icon.svg').write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72" width="512" height="512"><defs>' + d1 + d2
    + '<clipPath id="crop"><rect x="18" y="18" width="72" height="72" rx="17"/></clipPath></defs>' + f'<g clip-path="url(#crop)">{b1}{b2}</g></svg>\n')
(ROOT / 'assets-src' / 'icon-monochrome.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72" width="512" height="512">{b3}</svg>\n')
print('icon written')
