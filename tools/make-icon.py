#!/usr/bin/env python3
"""Writes the launcher icon (a closed fist with three matchsticks showing) as Android vector drawables and an SVG
preview. Usage: python3 tools/make-icon.py"""
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res/drawable'
INK, SKIN, SHADE, WOOD, HEAD, CUFF = '#1C1613', '#E7B48D', '#CB9169', '#ECD49A', '#D8452F', '#F4C04B'

def ell(cx, cy, rx, ry):
    return f'M{cx - rx},{cy} a{rx},{ry} 0 1 0 {2 * rx},0 a{rx},{ry} 0 1 0 {-2 * rx},0 Z'

# (path, fill, stroke, width) in the fist's own 72 x 118 box, the same drawing as src/hands.js.
FIST = [
    ('M24,76 h24 v34 H24 Z', SKIN, INK, 3),
    ('M17,92 h38 a3,3 0 0 1 3,3 v22 H14 V95 a3,3 0 0 1 3,-3 Z', CUFF, INK, 3),
    ('M11,40 c0,-17 6,-25 14,-27 c3,-6 19,-6 22,0 c8,2 14,10 14,27 v14 c0,16 -10,27 -25,27 S11,70 11,54 Z', SKIN, INK, 3),
    ('M24.5,15 v17 M36,11.5 v19 M47.5,15 v17', None, SHADE, 2.6),
    ('M17,34 q7,5 19,5 t19,-5', None, SHADE, 2.4),
    ('M8,55 c-2,-9 3,-15 11,-14 c10,1 19,6 25,13 c3,4 1,9 -4,10 c-9,2 -21,1 -28,-2 c-2,-1 -3,-3 -4,-7 Z', SKIN, INK, 3),
    ('M31,51 q5,3 8,7', None, SHADE, 2.2),
]
STICKS = [(-24, 2), (0, -4), (24, 2)]  # tilt, lift
S, FX, FY = 0.52, 35.3, 39  # the fist's scale and where its box starts in the 108 viewport

def stick(mono):
    top, bottom = -26, 58
    if mono: return [(f'M36,{bottom} V{top + 6}', None, '#FFFFFF', 7), (ell(36, top + 4, 5.4, 6.2), '#FFFFFF', None, 0)]
    return [(f'M36,{bottom} V{top + 6}', None, INK, 8.6), (f'M36,{bottom} V{top + 6}', None, WOOD, 4.6),
            (ell(36, top + 4, 5.2, 6), HEAD, INK, 2.6)]

def vec_path(d, fill, stroke, w):
    a = f'android:pathData="{d}"'
    if fill: a += f' android:fillColor="#FF{fill[1:]}"'
    if stroke: a += f' android:strokeColor="#FF{stroke[1:]}" android:strokeWidth="{w}" android:strokeLineJoin="round" android:strokeLineCap="round"'
    return f'        <path {a} />'

def svg_path(d, fill, stroke, w):
    return f'<path d="{d}" fill="{fill or "none"}"' + (f' stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"' if stroke else '') + '/>'

def foreground(mono=False):
    fist = [(d, '#FFFFFF' if f else None, None if f else '#000000', w) for d, f, s, w in FIST] if mono else FIST
    if mono:  # one flat silhouette: filled shapes only
        fist = [(d, '#FFFFFF', None, 0) for d, f, s, w in FIST if f]
    vec, svg = [], []
    vec.append(f'    <group android:translateX="{FX}" android:translateY="{FY}" android:scaleX="{S}" android:scaleY="{S}">')
    svg.append(f'<g transform="translate({FX} {FY}) scale({S})">')
    for tilt, lift in STICKS:
        vec.append(f'      <group android:rotation="{tilt}" android:pivotX="36" android:pivotY="66" android:translateY="{lift}">')
        svg.append(f'<g transform="translate(0 {lift}) rotate({tilt} 36 66)">')
        for p in stick(mono): vec.append('  ' + vec_path(*p)); svg.append(svg_path(*p))
        vec.append('      </group>'); svg.append('</g>')
    for p in fist: vec.append(vec_path(*p)); svg.append(svg_path(*p))
    vec.append('    </group>'); svg.append('</g>')
    return '\n'.join(vec), ''.join(svg)

def background():
    vec = ['    <!-- Petrol-blue wall with azulejo diamonds. -->', '    <path android:pathData="M0,0 H108 V108 H0 Z" android:fillColor="#FF17405A" />']
    svg = ['<rect width="108" height="108" fill="#17405A"/>']
    for y in range(0, 109, 27):
        for x in range(0, 109, 27):
            d = f'M{x},{y - 7} L{x + 7},{y} L{x},{y + 7} L{x - 7},{y} Z'
            vec.append(f'    <path android:pathData="{d}" android:fillColor="#FF1F5272" />'); svg.append(f'<path d="{d}" fill="#1F5272"/>')
    # A red table top across the lower third, as in the game.
    d = 'M-4,78 H112 V112 H-4 Z'
    vec.append(f'    <path android:pathData="{d}" android:fillColor="#FFC8392B" />'); svg.append(f'<path d="{d}" fill="#C8392B"/>')
    d = 'M-4,78 H112'
    vec.append(f'    <path android:pathData="{d}" android:strokeColor="#FF1C1613" android:strokeWidth="3" />'); svg.append(f'<path d="{d}" stroke="#1C1613" stroke-width="3"/>')
    return '\n'.join(vec), ''.join(svg)

HEADER = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Written by tools/make-icon.py -->\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="108dp" android:height="108dp"\n    android:viewportWidth="108" android:viewportHeight="108">\n'
fg, fg_svg = foreground(); mono, _ = foreground(True); bg, bg_svg = background()
(RES / 'ic_launcher_foreground.xml').write_text(HEADER + fg + '\n</vector>\n')
(RES / 'ic_launcher_monochrome.xml').write_text(HEADER + mono + '\n</vector>\n')
(RES / 'ic_launcher_background.xml').write_text(HEADER + bg + '\n</vector>\n')
# The preview is the icon as a launcher crops it: the middle 72 of 108, rounded.
(ROOT / 'assets-src' / 'icon.svg').write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72" width="512" height="512"><defs><clipPath id="c"><rect x="18" y="18" width="72" height="72" rx="17"/></clipPath></defs>'
    f'<g clip-path="url(#c)">{bg_svg}{fg_svg}</g></svg>\n')
print('icon written')
