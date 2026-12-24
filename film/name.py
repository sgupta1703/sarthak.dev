"""The name's outline as the opening's camera sees it, for the loading screen to
pour its plaster into: python film/name.py
Writes src/site/film/name.json: one path a letter and the box around it, in the
wide picture's own pixels, and how to scale and move them for the tall one. Run
it again if the letters or the camera in opening.py move."""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import pathops
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view
from kit import *
from opening import FONT, LINE, SIZE, VIEW

LINES = ('Sarthak', 'Gupta')
PICTURE = dict(wide=(1920, 1080), tall=(864, 1728))
EDGE = 5.0      # twice how far the letters' rounded edge stands out past the face
s = fresh(samples=1)
font = bpy.data.fonts.load(FONT)


def outline(text):
    """Splines of the whole word, so the spacing is the one that was cast."""
    cu = bpy.data.curves.new(text, 'FONT')
    cu.body, cu.font, cu.size = text, font, SIZE
    o = link(bpy.data.objects.new(text, cu))
    bpy.context.view_layer.update()
    splines = [[(p.handle_left.copy(), p.co.copy(), p.handle_right.copy()) for p in sp.bezier_points] for sp in o.to_curve(bpy.context.evaluated_depsgraph_get()).splines]
    o.to_curve_clear()
    bpy.data.objects.remove(o)
    return splines


def seen(shape):
    """Every letter's splines where the camera puts them on the picture."""
    w, h = PICTURE[shape]
    s.render.resolution_x, s.render.resolution_y = w, h
    loc, look, lens = VIEW[shape]
    cam = camera(loc, look, lens=lens)
    bpy.context.view_layer.update()
    letters = []
    for line, text in enumerate(LINES):
        # The front of the letters: words() in opening.py, plus how thick they are.
        place = Matrix.Translation((0, -SIZE * 0.10 - 0.04, -line * SIZE * LINE)) @ Matrix.Rotation(math.pi / 2, 4, 'X')

        def spot(p):
            v = world_to_camera_view(s, cam, place @ Vector((p.x, p.y, SIZE * 0.108)))
            return v.x * w, (1 - v.y) * h
        before = 0
        for i in range(len(text)):
            splines = outline(text[:i + 1])
            letters.append([[tuple(spot(p) for p in knot) for knot in sp] for sp in splines[before:]])
            before = len(splines)
    return letters


def path(splines):
    """One clean outline: the font draws a letter as strokes that overlap."""
    p = pathops.Path()
    for sp in splines:
        p.moveTo(*sp[0][1])
        for a, b in zip(sp, sp[1:] + sp[:1]):
            p.cubicTo(*a[2], *b[0], *b[1])
        p.close()
    p.simplify(fix_winding=True)
    edge = pathops.Path(p)
    edge.stroke(EDGE, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    edge.convertConicsToQuads()
    p = pathops.op(p, edge, pathops.PathOp.UNION)
    d, here = '', (0, 0)
    n = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.').replace('-0.', '-.').removeprefix('0') or '0'

    def rel(*pts):
        out = ''
        for x, y in pts:
            for v in (round(x - here[0], 1), round(y - here[1], 1)):
                t = n(v)
                out += t if t[0] == '-' or not out else ' ' + t
        return out
    for verb, pts in p.segments:
        if verb in ('closePath', 'endPath'):
            d += 'z'
            here = start
            continue
        if verb == 'qCurveTo':     # a run of quads with the points between left out
            mids = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(pts, pts[1:-1])] + [pts[-1]]
            runs = [('q', (c, m)) for c, m in zip(pts[:-1], mids)]
        else:
            runs = [(dict(moveTo='m', lineTo='l', curveTo='c')[verb], pts)]
        for letter, q in runs:
            q = [tuple(v) for v in q]
            if letter == 'l' and max(abs(q[0][0] - here[0]), abs(q[0][1] - here[1])) < 0.1:
                continue
            d += letter + rel(*q)
            here = (here[0] + round(q[-1][0] - here[0], 1), here[1] + round(q[-1][1] - here[1], 1))
            if letter == 'm':
                start = here
    d = 'M' + d[1:]     # so letters can follow one another in one path
    x0, y0, x1, y1 = p.bounds
    return dict(d=d, box=[round(v, 1) for v in (x0, y0, x1, y1)])


wide, tall = seen('wide'), seen('tall')
knots = lambda letters: np.array([k[1] for l in letters for sp in l for k in sp])
a, b = knots(wide), knots(tall)
fit = [np.polyfit(a[:, k], b[:, k], 1) for k in (0, 1)]
print('tall is wide, scaled and moved, to within', round(max(abs(np.polyval(fit[k], a[:, k]) - b[:, k]).max() for k in (0, 1)), 2), 'pixels')
out = dict(size=PICTURE, letters=[path(l) for l in wide], tall=[round(float(v), 5) for v in (fit[0][0], fit[1][0], fit[0][1], fit[1][1])])
to = f'{ROOT}/../src/site/film/name.json'
with open(to, 'w', newline='\n') as f:
    json.dump(out, f, separators=(',', ':'))
print(os.path.getsize(to), 'bytes', out['tall'])
