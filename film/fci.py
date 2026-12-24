"""FCI: the messy web, as paper. A storm of flyers, forms and pages circles a
blue room and files itself into a drawer of index cards. At the end one card
comes up and turns over. Its back is blank here: the page writes on it
(Film.jsx, with the corners render.py saves), and then it's the page."""
import math, random
import numpy as np
import bpy
from mathutils import Vector, Matrix, Euler
from kit import *
from opening import wall_material

FRAMES = 156
STORM = 127      # the frames the storm, and the camera, take
SHEETS = 270
CARDS = 170
DRAWER = dict(wide=(Vector((5.6, 0.6, -4.1)), 21), tall=(Vector((0.4, 0.6, -3.6)), 30))
L, D, HH = 11.5, 4.6, 2.6     # the drawer
CARD = (D - 0.7, 2.9)
LANDS = dict(wide=4.35, tall=4.2)    # how close the last card comes: just past the edges of the picture


def paper(i):
    """A page of something: a headline, maybe a picture, grey lines."""
    from PIL import Image, ImageDraw
    rnd = random.Random(40 + i)
    f = f'{TEX}/paper{i}.png'
    im = Image.new('RGB', (420, 560), rnd.choice(['#fffdf6', '#fffdf6', '#fff3d6', '#ffe1c7', '#ffd9d2', '#e4f1ff']))
    d = ImageDraw.Draw(im)
    y = 40
    d.rectangle((36, y, 36 + rnd.randrange(160, 330), y + rnd.randrange(22, 44)), fill=rnd.choice(['#10213a', '#f5862f', '#2f74de', '#d3122b']))
    y += 74
    if rnd.random() < 0.6:
        d.rectangle((36, y, 384, y + 130), fill=rnd.choice(['#a9ccff', '#ffc48c', '#bfe3c8', '#d9d3c6']))
        y += 160
    while y < 520:
        d.rectangle((36, y, 36 + rnd.randrange(180, 348), y + 9), fill='#8b93a3')
        y += 24
    im.save(f)
    n = Nodes(f'paper{i}')
    t = n.n('TexImage', {'Vector': n.n('TexCoord').outputs['UV']}, image=image(f))
    return n.surface(n.n('MixShader', {0: 0.2, 1: n.n('BsdfPrincipled', {'Base Color': t, 'Roughness': 0.75}), 2: n.n('BsdfTranslucent', {'Color': t})}))


def sheet(mat, curl):
    """A curled page, 1.5 by 2."""
    nx, ny = 8, 10
    v, uv = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            a, b = i / nx - 0.5, j / ny - 0.5
            v.append((a * 1.5, b * 2.0, curl * (math.sin(a * 3 + b * 2.4) * 0.35 + b * b * 0.9)))
            uv.append((i / nx, j / ny))
    o = mesh('sheet', v, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], [mat], smooth=True)
    layer = o.data.uv_layers.new(name='UVMap')
    for l in o.data.loops:
        layer.data[l.index].uv = uv[l.vertex_index]
    return o


def cover(o, view, away, side):
    """A page over the lens: `away` 0 covers the picture, 1 is out of it."""
    o.hide_render = away > 0.995
    x = side * away * 5.2
    at = Vector((x, (-0.18 + 0.9 * away * side) * away, -1.35 - 2.4 * away))
    turn = Euler((0.7 * away, side * -1.5 * away, side * 1.1 * away + math.pi / 2)).to_matrix().to_4x4()
    o.matrix_basis = view @ Matrix.Translation(at) @ turn @ Matrix.Scale(1.25, 4)


def printed():
    """The front of an index card: a name, a red rule, blue lines, some of it filled in."""
    from PIL import Image, ImageDraw
    rnd = random.Random(3)
    im = Image.new('RGB', (1560, 1160), '#fffaf0')
    d = ImageDraw.Draw(im)
    d.rectangle((90, 90, 700, 160), fill='#10213a')
    d.rectangle((0, 226, 1560, 234), fill='#e4483a')
    for y in range(340, 1120, 112):
        d.rectangle((0, y, 1560, y + 5), fill='#a9ccff')
        x = 90
        while x < 1300 - rnd.randrange(0, 500):
            w = rnd.randrange(90, 260)
            d.rectangle((x, y - 52, x + w, y - 26), fill='#8b93a3')
            x += w + 34
    im.save(f'{TEX}/printed.png')
    n = Nodes('printed')
    return n.surface(n.n('BsdfPrincipled', {'Base Color': n.n('TexImage', {'Vector': n.n('TexCoord').outputs['UV']}, image=image(f'{TEX}/printed.png')), 'Roughness': 0.7}))


def drawer(shape):
    n = Nodes('wood')
    co = n.n('TexCoord').outputs['Object']
    g = n.n('TexNoise', {'Vector': n.n('Mapping', {'Vector': co, 'Scale': (0.35, 5.0, 5.0)}).outputs[0], 'Scale': 1.6, 'Detail': 8.0, 'Distortion': 0.6})
    wood = n.surface(n.n('BsdfPrincipled', {'Base Color': n.n('MixRGB', {'Fac': g.outputs[0], 'Color1': lin('#a8683a'), 'Color2': lin('#dfa468')}), 'Roughness': 0.42, 'Coat Weight': 0.25}))
    root = link(bpy.data.objects.new('drawer', None))
    kids = []
    for size, loc in (((L, D, 0.25), (0, 0, -HH / 2)), ((L, 0.25, HH), (0, -D / 2, 0)), ((L, 0.25, HH), (0, D / 2, 0)), ((0.3, D, HH + 0.5), (-L / 2, 0, 0.2)), ((0.3, D, HH), (L / 2, 0, 0))):
        o = slab('plank', *size, 0.05, 0.03, [wood])
        o.location = loc
        kids.append(o)
    brass = plain('brass', '#e8b04f', 0.45, 0.35, coat=0.3)
    o = slab('label', 0.10, 1.9, 0.95, 0.04, 0.03, [brass])
    o.location = (-L / 2 - 0.17, 0, 0.25)
    kids.append(o)
    stock = [plain(f'card{i}', c, 0.7) for i, c in enumerate(('#fffaf0', '#fff6e4', '#fffdf8'))]
    tabs = [plain(f'tab{i}', c, 0.5) for i, c in enumerate(('#ff8a3c', '#2f74de', '#ffd166', '#e4483a', '#38b48b'))]
    rnd = random.Random(8)
    cards = []
    for i in range(CARDS):
        x = -L / 2 + 0.45 + i * (L - 0.9) / (CARDS - 1)
        o = slab('card', D - 0.7, 2.9 + 0.12 * rnd.random(), 0.03, 0.08, 0.008, [stock[i % 3]], seg=3)
        o.rotation_euler = (math.pi / 2 + rnd.gauss(0, 0.012) - 0.16, 0, math.pi / 2)
        o.location = (x, rnd.gauss(0, 0.02), 0.55)
        group = [o]
        if i % 10 == 0:
            t = slab('tab', 1.05, 0.62, 0.05, 0.12, 0.01, [tabs[(i // 10) % 5]], seg=4)
            t.rotation_euler = o.rotation_euler
            t.location = (x + 0.28, -1.4 + ((i // 10) % 4) * 0.93, 2.2)
            group.append(t)
        kids += group
        cards.append([(c, c.location.copy()) for c in group])
    for o in kids:
        o.parent = root
    at, turn = DRAWER[shape]
    root.location, root.rotation_euler, root.scale = at, (0, 0, math.radians(turn)), (0.92,) * 3
    return root, cards


def build(shape='wide'):
    s = fresh(samples=88)
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin('#d5e6fb'), 0.8
    mesh('wall', [(-80, 12, -50), (80, 12, -50), (80, 12, 50), (-80, 12, 50)], [(0, 1, 2, 3)], [wall_material(('#4f9be0', '#69adea'))])
    root, cards = drawer(shape)
    rng = np.random.default_rng(8)
    papers = [paper(i) for i in range(12)]
    sheets = []
    for i in range(SHEETS):
        o = sheet(papers[i % 12], rng.uniform(-0.5, 0.5))
        o['moves'] = 1
        sheets.append(dict(o=o, lands=0.16 + 0.66 * ((i + 0.5) / SHEETS) ** 0.85, k=rng.uniform(0.62, 0.95), ring=rng.uniform(0, 1), phase=rng.uniform(0, 6.283), high=rng.normal(0, 1), depth=rng.normal(0, 1), spin=rng.uniform(-3, 3, 3), start=rng.uniform(-3.1, 3.1, 3), slot=rng.uniform(-0.45, 0.45)))
    lens = sheet(papers[3], 0.35)
    lens['moves'] = 1
    # The card that becomes the page: printed in front, and behind it the page's own colour.
    n = Nodes('blank')
    blank = n.surface(n.n('BsdfPrincipled', {'Base Color': lin('#fbf7ef'), 'Roughness': 0.9, 'Specular IOR Level': 0.1, 'Emission Color': lin('#fbf7ef'), 'Emission Strength': 0.0}))
    last = slab('last card', *CARD, 0.03, 0.08, 0.008, [blank, blank, printed()], seg=5)
    last['moves'] = 1
    area('sun', (-18, -22, 24), (2, 0, -1), 6, 14000, '#ffe9cb')
    area('rim', (22, -8, 8), (4, 0, -2), 8, 1900, '#ffffff')
    cam = camera((0, -27, 3), (0, 0, 0), lens=46, fstop=3.2)
    return dict(root=root, cards=cards, sheets=sheets, lens=lens, last=last, cam=cam, shape=shape)


CAM = dict(
    wide=[(0.0, (-1.2, -24.5, 1.0), (-1.0, 0, 1.2), 46), (0.34, (0.2, -28.0, 2.6), (0.1, 0, -0.7), 46), (0.72, (1.0, -27.0, 3.0), (0.4, 0, -0.9), 46), (1.0, (2.6, -24.0, 3.6), (2.2, 0, -1.2), 46)],
    tall=[(0.0, (-0.6, -33.0, 1.0), (-0.4, 0, 1.8), 44), (0.34, (0.2, -39.0, 1.6), (0.2, 0, -3.4), 44), (0.72, (0.5, -38.0, 2.0), (0.3, 0, -3.5), 44), (1.0, (0.7, -34.0, 3.0), (0.5, 0, -3.4), 44)],
)


def pose(w, t, frame):
    f = t * (FRAMES - 1)
    t = min(1.0, f / STORM)
    root = w['root']
    shape = w['shape']
    R = Matrix.LocRotScale(root.location, root.rotation_euler, root.scale)
    wide = shape == 'wide'
    eye = Vector((-6.5, 2.0, 5.0)) if wide else Vector((0, 2.0, 6.6))
    span = (9.5, 4.0, 3.4) if wide else (4.6, 5.6, 3.4)
    done = 0
    for s in w['sheets']:
        o = s['o']
        # Round and round the room...
        a = s['phase'] + t * 5.2 * (0.7 + 0.6 * s['ring'])
        r = 0.35 + 0.75 * s['ring']
        free = eye + Vector((math.cos(a) * span[0] * r, s['depth'] * 1.7 + math.sin(a) * 2.6, math.sin(a * 1.0 + 0.7) * span[1] * r + s['high'] * 1.3))
        spin = Euler([s['start'][k] + s['spin'][k] * t * 3.2 for k in range(3)]).to_quaternion()
        # ...then into line, over the drawer and down.
        u = clamp((t - (s['lands'] - 0.17)) / 0.17)
        if u >= 1:
            o.hide_render = True
            o.location = R @ Vector((s['slot'] * L, 0, 0.2))
            done += 1
            continue
        o.hide_render = False
        slot = R @ Vector((s['slot'] * L, 0, 1.0))
        above = slot + Vector((-1.6 if wide else -0.4, 0, 6.4))
        e = smooth(u)
        p0, p1, p2 = free, above, slot
        o.location = p0 * (1 - e) ** 2 + p1 * 2 * e * (1 - e) + p2 * e * e
        flat = (R.to_3x3().normalized() @ Euler((math.pi / 2 - 0.16, 0, math.pi / 2)).to_matrix()).to_quaternion()
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = spin.slerp(flat, seg(u, 0.15, 0.8))
        o.scale = (s['k'] * mix(1, 0.95, e), s['k'], s['k'] * (1 - 0.9 * seg(u, 0.4, 0.85)))
    # The drawer fills from the front as they land.
    full = 0.16 + 0.84 * done / SHEETS
    for i, group in enumerate(w['cards']):
        q = clamp(full * CARDS * 1.02 - i)
        for c, home in group:
            c.hide_render = q <= 0
            c.location = home + Vector((0, 0, 0.7 * (1 - smooth(q))))
    keys = CAM[shape]
    loc, look = path([(k[0], k[1]) for k in keys], t), path([(k[0], k[2]) for k in keys], t)
    w['cam'].location = loc
    aim(w['cam'], look)
    w['cam'].data.lens = keys[0][3]
    view = Matrix.Translation(loc) @ w['cam'].rotation_quaternion.to_matrix().to_4x4()
    cover(w['lens'], view, seg(t, 0.0, 0.16), side=-1)
    # One card rises, turns over, and comes to us.
    up, near, turn = seg(f, 101, 117), seg(f, 110, 154), seg(f, 107, 131)
    home = R @ Matrix.Translation((0.6, 0, 0.62)) @ Euler((math.pi / 2 - 0.16, 0, math.pi / 2)).to_matrix().to_4x4()
    raised = Matrix.Translation((-0.3 * up, -0.6 * up, 4.3 * up)) @ home
    # Phones are tall, so there it lands standing up.
    face = view @ Matrix.Translation((0, 0, -LANDS[shape])) @ Matrix.Rotation(0 if wide else math.pi / 2, 4, 'Z')
    l0, r0, s0 = raised.decompose()
    l1, r1, _ = face.decompose()
    c = w['last']
    c.hide_render = up <= 0
    c.rotation_mode = 'QUATERNION'
    # In even shares of its size on screen, not of the way: that would be all at the end.
    d0, d1 = (l0 - loc).length, LANDS[shape]
    far = 1 / mix(1 / d0, 1 / d1, near)
    c.location = l0.lerp(l1, clamp((d0 - far) / (d0 - d1)))
    c.rotation_quaternion = r0.slerp(r1, turn)
    c.scale = s0.lerp(Vector((1, 1, 1)), near)
    c.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = mix(0.10, 0.55, near) if wide else mix(0.25, 0.95, near)
    w['cam'].data.dof.focus_distance = (27.0 if wide else 40.0) if up <= 0 else mix(27.0 if wide else 40.0, (c.location - loc).length, seg(f, 101, 110))
    w['cam'].data.dof.aperture_fstop = 3.6


def corners(w):
    """The back of the last card: its corners as it's read, from the top left round."""
    x, y = CARD[0] / 2, CARD[1] / 2
    pts = [(-x, y), (x, y), (x, -y), (-x, -y)]
    if w['shape'] == 'tall':
        pts = [(x, y), (x, -y), (-x, -y), (-x, y)]
    m = w['last'].matrix_basis
    return [m @ Vector((a, b, 0.016)) for a, b in pts]
