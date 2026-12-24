"""VERG: two hundred screens, one for each training video. All static at first,
they tune in one by one until the wall is a single summer sky with jets crossing
from screen to screen (jets.py), and the camera goes in through one of them."""
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix
from kit import *
from opening import wall_material

FRAMES = 124
COLS, ROWS = 20, 10
W, H, GAP = 1.62, 0.90, 0.13
R = 24.0        # the wall of screens is a piece of a drum this big
IN = (12, 4)    # the screen we leave through


def spot(c, r):
    """A screen's centre and the way it faces, on the curve."""
    a = (c - (COLS - 1) / 2) * (W + GAP) / R
    return Vector((math.sin(a) * R, (1 - math.cos(a)) * -R + 0.0, (r - (ROWS - 1) / 2) * (H + GAP))), -a


def picture():
    n = Nodes('picture')
    uv = n.n('UVMap', uv_map='own').outputs[0]
    whole = n.n('UVMap', uv_map='whole').outputs[0]
    sky = n.n('TexImage', {'Vector': whole}, image=image(f'{TEX}/sky/0000.png'), extension='EXTEND')
    sky.name = 'sky'
    a = n.n('SeparateXYZ', {0: n.n('Attribute', attribute_name='nature').outputs['Vector']})
    tuned, flick, clips = n.n('Value'), n.n('Value'), n.n('Value')
    tuned.name, flick.name, clips.name = 'tuned', 'flick', 'clips'
    # The training footage: six moments side by side, one to a screen.
    u6 = n.math('DIVIDE', n.math('ADD', n.n('SeparateXYZ', {0: uv}).outputs[0], n.math('FLOOR', n.math('MULTIPLY', a.outputs[2], 5.99))), 6.0)
    clip = n.n('TexImage', {'Vector': n.n('CombineXYZ', {0: u6, 1: n.n('SeparateXYZ', {0: uv}).outputs[1]})}, image=image(f'{CACHE}/flow/strip.jpg'), extension='EXTEND')
    at = n.n('VectorMath', {0: uv, 1: (92, 52, 1)}, operation='MULTIPLY').outputs[0]
    cell = n.n('VectorMath', {0: at}, operation='FLOOR').outputs[0]
    seed = n.n('CombineXYZ', {0: n.math('MULTIPLY', a.outputs[0], 91.0), 1: flick, 2: 0.0})
    grain = n.n('TexWhiteNoise', {'Vector': n.n('VectorMath', {0: cell, 1: seed}, operation='ADD').outputs[0]}, noise_dimensions='3D')
    y = n.n('SeparateXYZ', {0: uv}).outputs[1]
    band = n.math('MULTIPLY', n.math('SINE', n.math('ADD', n.math('MULTIPLY', y, 9.0), n.math('ADD', n.math('MULTIPLY', flick, 0.7), n.math('MULTIPLY', a.outputs[0], 40.0)))), 0.16)
    static = n.n('MixRGB', {'Fac': n.math('ADD', grain.outputs[0], band, clamp=True), 'Color1': lin('#20283a'), 'Color2': lin('#dfe6f2')})
    # A screen finds its picture when `tuned` passes its number: snow thins out.
    own = n.n('MapRange', {'Value': n.math('SUBTRACT', n.math('MULTIPLY', tuned, 1.25), a.outputs[0]), 'From Min': 0.0, 'From Max': 0.16}).outputs[0]
    keep = n.math('GREATER_THAN', own, n.math('MULTIPLY', grain.outputs[0], 0.999))
    showing = n.n('MixRGB', {'Fac': n.math('MULTIPLY', n.math('LESS_THAN', a.outputs[1], 0.22), n.math('GREATER_THAN', clips, a.outputs[0])), 'Color1': sky.outputs[0], 'Color2': clip.outputs[0]})
    c = n.n('MixRGB', {'Fac': keep, 'Color1': static, 'Color2': showing})
    p = n.n('BsdfPrincipled', {'Base Color': (0.01, 0.011, 0.014, 1), 'Roughness': 0.13, 'Emission Color': c, 'Emission Strength': 1.0, 'Coat Weight': 0.2})
    return n.surface(p), dict(tuned=tuned, flick=flick, clips=clips, sky=sky)


def wall(mat, edge):
    """All two hundred as one mesh: bodies first, then their faces."""
    rnd, which = random.Random(12), random.Random(5)
    bm = bmesh.new()
    own, whole = bm.loops.layers.uv.new('own'), bm.loops.layers.uv.new('whole')
    nature = bm.verts.layers.float_vector.new('nature')
    for r in range(ROWS):
        for c in range(COLS):
            p, turn = spot(c, r)
            M = Matrix.Translation(p) @ Matrix.Rotation(turn, 4, 'Z')
            me = Vector((rnd.random(), rnd.random(), which.random()))     # when it tunes in, whether to footage, which moment
            if (c, r) == IN:
                me = Vector((0.3, 1, 0))
            out = rounded(W, H, 0.07, 5)
            loop = lambda k, y: [bm.verts.new(M @ Vector((x * k, y, z * k))) for x, z in out]
            back, front, lip, inner = loop(0.985, 0.12), loop(1, 0.08), loop(1, -0.02), loop(0.965, -0.035)
            glass = [bm.verts.new(M @ Vector((x * 0.955, -0.028, z * 0.94))) for x, z in out]
            for v in back + front + lip + inner + glass:
                v[nature] = me
            k = len(out)
            for a, b in ((back, front), (front, lip), (lip, inner), (inner, glass)):
                for i in range(k):
                    f = bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
                    f.smooth = False
            bm.faces.new(back)
            f = bm.faces.new(glass)
            f.material_index = 1
            for l, (x, z) in zip(f.loops, out):
                u, v = x / W + 0.5, z / H + 0.5
                l[own].uv = (u, v)
                l[whole].uv = ((c + u) / COLS, (r + v) / ROWS)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new('screens')
    bm.to_mesh(m)
    bm.free()
    m.materials.append(edge)
    m.materials.append(mat)
    return link(bpy.data.objects.new('screens', m))


def build(shape='wide'):
    s = fresh(samples=96)
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin('#ffeadb'), 0.85
    mat, dials = picture()
    wall(mat, plain('screen edge', '#2a3040', 0.35, coat=0.4))
    mesh('wall', [(-80, 7, -45), (80, 7, -45), (80, 7, 45), (-80, 7, 45)], [(0, 1, 2, 3)], [wall_material(('#ffb98d', '#ffcba6'))])
    area('sun', (-24, -20, 24), (0, 5, 0), 8, 15000, '#fff0dd')
    area('rim', (24, -8, 10), (4, 4, 0), 9, 2200, '#d5e6ff')
    cam = camera((0, -30, 0), (0, 0, 0), lens=45, fstop=4)
    return dict(cam=cam, dials=dials, shape=shape)


def cams(shape):
    p, turn = spot(*IN)
    out = Matrix.Rotation(turn, 3, 'Z') @ Vector((0, -1, 0))
    near = p + out * 0.9
    if shape == 'wide':
        return [
            (0.00, (6.6, -7.4, -3.6), (3.4, 0, 1.4), 45), (0.20, (3.0, -17.0, -2.6), (0.4, 0, 0.4), 45),
            (0.42, (-7.5, -37.5, -2.6), (-5.4, 0, -2.75), 45), (0.66, (-5.6, -36.0, -2.2), (-4.9, 0, -2.55), 45),
            (0.84, tuple(p + out * 13 + Vector((-0.4, 0, 0))), tuple(p + Vector((-0.3, 0, 0))), 45), (1.00, tuple(near), tuple(p), 45)]
    return [
        (0.00, (5.2, -9.5, -4.0), (3.4, 0, 0.6), 45), (0.20, (3.0, -24.0, -3.0), (1.0, 0, 0.0), 45),
        (0.42, (-1.6, -37.0, -5.2), (0.2, 0, -5.6), 45), (0.66, (0.2, -36.0, -5.0), (1.0, 0, -5.4), 45),
        (0.84, tuple(p + out * 13), tuple(p), 45), (1.00, tuple(near * 0.5 + p * 0.5), tuple(p), 45)]


def pose(w, t, frame):
    d = w['dials']
    d['tuned'].outputs[0].default_value = seg(t, 0.10, 0.52) * 0.98
    d['flick'].outputs[0].default_value = float(frame // 3 % 97)     # three frames a flicker: snow is dear to compress
    # Some show the footage first, then join the sky.
    d['clips'].outputs[0].default_value = 1.05 * (1 - seg(t, 0.36, 0.52))
    was = d['sky'].image
    d['sky'].image = image(f"{TEX}/sky/{stamp(round(min(frame, FRAMES - 1) * 4) / 4)}.png")
    if was and was != d['sky'].image:
        bpy.data.images.remove(was)
    keys = cams(w['shape'])
    loc, look = path([(k[0], k[1]) for k in keys], t), path([(k[0], k[2]) for k in keys], t)
    w['cam'].location = loc
    aim(w['cam'], look)
    w['cam'].data.lens = 45
    w['cam'].data.dof.focus_distance = max(0.4, (look - loc).length)
    w['cam'].data.dof.aperture_fstop = mix(5.6, 11, seg(t, 0.8, 1))
