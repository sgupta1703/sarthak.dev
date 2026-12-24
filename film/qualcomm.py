"""Qualcomm: the chip lands on its board. A voice message plays; its waveform runs
down the copper into the chip, the lid lifts, and the bars come up out of the
silicon that understands them, to be turned into words (by the page: Film.jsx).
The light the message brings stays inside the chip; the rest goes dark."""
import math, random
import bpy, bmesh
from mathutils import Vector, Euler, Matrix
from kit import *
import board

FRAMES = 240
K = board.CHIP
DIE = 8.8
SKYLIGHT = 0.75
TOP = 1.55       # the lid's top face


def lid_material():
    n = Nodes('mold')
    uv = n.n('TexCoord').outputs['UV']
    co = n.n('TexCoord').outputs['Object']
    mark = n.n('TexImage', {'Vector': uv}, image=image(f'{TEX}/etching.png', False), extension='CLIP')
    grain = n.n('TexNoise', {'Vector': co, 'Scale': 26.0, 'Detail': 5.0, 'Roughness': 0.7})
    worn = n.n('TexNoise', {'Vector': co, 'Scale': 0.5, 'Detail': 8.0, 'Roughness': 0.7})
    speck = n.math('MULTIPLY', grain.outputs[0], 0.35)
    ink = n.math('MULTIPLY', mark.outputs[0], n.math('SUBTRACT', 1.12, speck), clamp=True)
    col = n.n('MixRGB', {'Fac': ink, 'Color1': lin('#0b0c0f'), 'Color2': lin('#c3d2ea')})
    r0 = n.n('MapRange', {'Value': worn.outputs[0], 'From Min': 0.35, 'From Max': 0.65, 'To Min': 0.34, 'To Max': 0.52})
    r = n.n('MixRGB', {'Fac': ink, 'Color1': r0.outputs[0], 'Color2': (0.62, 0.62, 0.62, 1)})
    h = n.math('SUBTRACT', n.math('MULTIPLY', grain.outputs[0], 0.5), n.math('MULTIPLY', mark.outputs[0], 1.4))
    b = n.n('Bump', {'Strength': 0.32, 'Distance': 0.02, 'Height': h})
    return n.surface(n.n('BsdfPrincipled', {'Base Color': col, 'Roughness': r, 'Normal': b}))


def die_material():
    """Silicon: a mirror with a thin film whose thickness, and so colour,
    changes from block to block. `heat` (0..1) lights the blocks one by one."""
    n = Nodes('silicon')
    uv = n.n('TexCoord').outputs['UV']
    tex = lambda f: n.n('TexImage', {'Vector': uv}, image=image(f'{TEX}/{f}.png', False))
    tone, film = tex('die_tone'), tex('die_film')
    sep = n.n('SeparateColor', {0: tex('die_lines').outputs[0]})
    # Real silicon is every colour at once; this one keeps to the film's pair,
    # deep blues through violet to copper.
    ramp = n.n('ValToRGB', {'Fac': film.outputs[0]})
    stops = [(0.0, '#0d2a6b'), (0.3, '#2c6fe0'), (0.5, '#4a4fc4'), (0.68, '#7a4a9c'), (0.84, '#c8743e'), (1.0, '#f0b070')]
    e = ramp.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for el, (at, c) in zip(e, stops):
        el.position, el.color = at, lin(c)
    col = n.n('MixRGB', {'Fac': n.math('MULTIPLY', tone.outputs[0], 1.7, clamp=True), 'Color1': lin('#070a12'), 'Color2': ramp.outputs[0]})
    thick = n.n('MapRange', {'Value': film.outputs[0], 'To Min': 120.0, 'To Max': 170.0})
    b = n.n('Bump', {'Strength': 0.35, 'Distance': 0.004, 'Height': tone.outputs[0]})
    p = n.n('BsdfPrincipled', {'Base Color': col, 'Metallic': 1.0, 'Roughness': 0.2, 'Normal': b, 'Thin Film Thickness': thick, 'Thin Film IOR': 1.35})
    heat = n.n('Value')
    heat.name = 'heat'
    # A block wakes when the heat passes its own number.
    wake = n.n('MapRange', {'Value': n.math('SUBTRACT', n.math('MULTIPLY', heat, 1.5), sep.outputs[1]), 'From Min': 0.0, 'From Max': 0.45}, interpolation_type='SMOOTHSTEP')
    lines = n.math('ADD', n.math('MULTIPLY', sep.outputs[0], 1.0), n.math('MULTIPLY', sep.outputs[2], 0.55))
    amount = n.math('MULTIPLY', wake.outputs[0], n.math('ADD', n.math('MULTIPLY', lines, 5.5), n.math('MULTIPLY', tone.outputs[0], 0.10)))
    warm = n.n('MixRGB', {'Fac': sep.outputs[1], 'Color1': lin('#ff7a26'), 'Color2': lin('#ffb466')})
    n.set(p, 'Emission Color', warm)
    n.set(p, 'Emission Strength', amount)
    return n.surface(p), heat


# How loud each moment of the message is: ten words, with the gaps between them.
LOUD = [.55, .95, .7, .2, .6, 1, .75, .5, .15, .45, .85, .6, .15, .5, .4, .7, .2, .65, .9, .5, .75, .95, .6, .25, .7, .4]
BUBBLE = 0.95      # the message's size
AT = Vector((27.4, -19.2, 1.75))    # its foot, by the microphone
LEAN = math.radians(48)             # it leans back, like a card on the board
STEP = 0.60        # between two bars on their way
# How far the first bar has got along the copper, by frame: the message plays
# (a bar leaves as it's heard), then they hurry to the chip.
RUN = [(88, 0.0), (120, 26 * STEP), (150, 52.0)]


def outline(w, h, radii, n=14):
    """A rounded box, each corner its own radius: top left, top right, bottom right, bottom left."""
    pts = []
    for (cx, cy), r, a in zip(((-1, 1), (1, 1), (1, -1), (-1, -1)), radii, (180, 90, 0, -90)):
        for i in range(n + 1):
            t = math.radians(a - 90 * i / n)
            pts.append((cx * (w / 2 - r) + r * math.cos(t), cy * (h / 2 - r) + r * math.sin(t)))
    return pts


def plate(name, pts, thick, mat, z=0.0, bevel=0.04):
    """A flat shape with some thickness, its face at `z`."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.fill_mode, cu.extrude, cu.bevel_depth, cu.bevel_resolution = '2D', 'BOTH', thick / 2 - bevel, bevel, 3
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts):
        p.co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    cu.materials.append(mat)
    o = link(bpy.data.objects.new(name, cu))
    o.location.z = z - thick / 2
    return o


def lettering(text, size, mat, x, y, z, align='LEFT'):
    cu = bpy.data.curves.new(text, 'FONT')
    cu.body, cu.size, cu.align_x, cu.extrude = text, size, align, 0.01
    cu.font = bpy.data.fonts.load(f'{ROOT}/fonts/Figtree.ttf', check_existing=True)
    cu.materials.append(mat)
    o = link(bpy.data.objects.new(text, cu))
    o.location = (x, y, z)
    return o


def bar_material(name):
    """A bar of the waveform. Its object's colour says how lit it is (alpha)."""
    n = Nodes(name)
    info = n.n('ObjectInfo')
    lit = info.outputs['Alpha']
    col = n.n('MixRGB', {'Fac': lit, 'Color1': lin('#7f9cc0'), 'Color2': lin('#ff5a00')})
    p = n.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.4, 'Emission Color': lin('#ff6a00')})
    n.set(p, 'Emission Strength', n.math('MULTIPLY', lit, 0.95))
    return n.surface(p)


def pill(name, r, mat):
    """A capsule one unit tall between its round ends, standing on its foot."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=r)
    for v in bm.verts:
        if v.co.z > 1e-5:
            v.co.z += 1.0
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    m.materials.append(mat)
    m.shade_smooth()
    o = link(bpy.data.objects.new(name, m))
    return o


def message():
    """The voice message: a chat bubble with a play button, its waveform, how long
    it is. And the same bars again, to leave it for the chip."""
    root = link(bpy.data.objects.new('message', None))
    glow = lambda name, c, e: plain(name, c, 0.55, spec=0.3, **{'Emission Color': lin(c), 'Emission Strength': e})
    paper, ink, button = glow('bubble', '#fbf4e8', 0.75), plain('bubble ink', '#12284a', 0.6), glow('play', '#ff5a00', 0.6)
    kids = [plate('bubble', outline(15.6, 5.9, (2.3, 2.3, 2.3, 0.45)), 0.6, paper, bevel=0.12)]
    disc = plate('play', [(1.42 * math.cos(-i * math.pi / 24), 1.42 * math.sin(-i * math.pi / 24)) for i in range(48)], 0.16, button, 0.12)
    disc.location.x, disc.location.y = -5.6, 0.35
    going = [plate('going', outline(0.36, 1.3, (0.1,) * 4), 0.1, paper, 0.2, 0.02) for _ in (0, 1)]
    for k, o in zip((-1, 1), going):
        o.location.x, o.location.y = -5.6 + 0.34 * k, 0.35
    ready = plate('ready', [(-0.42, 0.72), (0.74, 0), (-0.42, -0.72)], 0.1, paper, 0.2, 0.03)
    ready.location.x, ready.location.y = -5.6, 0.35
    kids += [disc, ready, *going, lettering('Voice message', 1.05, ink, -3.55, -2.12, 0.02), lettering('0:04', 1.05, ink, 6.75, -2.12, 0.02, 'RIGHT')]
    mat = bar_material('bar')
    bars = []
    for i, a in enumerate(LOUD):
        o = pill('bar', 0.125, mat)
        tall = a * 2.55
        o.rotation_euler = (-math.pi / 2, 0, 0)     # up the bubble's face
        o.location = (-3.4 + i * 0.4, 0.55 - tall / 2, 0.1)
        o.scale = (1, 1, tall)
        kids.append(o)
        bars.append(o)
    for o in kids:
        o.parent = root
    root.location, root.rotation_euler, root.scale = AT, (math.pi / 2 - LEAN, 0, 0), (BUBBLE,) * 3
    M = Matrix.Translation(AT) @ Euler((math.pi / 2 - LEAN, 0, 0)).to_matrix().to_4x4() @ Matrix.Scale(BUBBLE, 4) @ Matrix.Translation((0, 2.95, 0))
    root.matrix_world = M
    runners = []
    for i, a in enumerate(LOUD):
        o = pill('runner', 0.17, mat)
        o['moves'] = 1
        o.color = (1, 1, 1, 1)
        runners.append(o)
    return dict(root=root, bars=bars, ready=ready, going=going, runners=runners, face=M)


def road():
    """The middle of the bundle of lanes, from the microphone to the chip's edge."""
    x, y, bend = board.MIC.x - 0.2, -2.2, 5.0
    pts = [Vector((x, board.MIC.y + 2.4, 0)), Vector((x, y - bend, 0)), Vector((x - bend, y, 0)), Vector((K / 2 - 0.4, y, 0))]
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        k = max(1, int((b - a).length / 0.25))
        out += [a.lerp(b, j / k) for j in range(1, k + 1)]
    for _ in range(14):     # round the corners off
        out = [out[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(out, out[1:], out[2:])] + [out[-1]]
    run = [0.0]
    for a, b in zip(out, out[1:]):
        run.append(run[-1] + (b - a).length)
    return out, run


ROAD = None


def along(s):
    global ROAD
    ROAD = ROAD or road()
    pts, run = ROAD
    s = clamp(s, 0, run[-1])
    i = max(0, min(len(run) - 2, int(s / run[-1] * (len(run) - 1))))
    while i > 0 and run[i] > s:
        i -= 1
    while i < len(run) - 2 and run[i + 1] < s:
        i += 1
    return pts[i].lerp(pts[i + 1], (s - run[i]) / max(1e-6, run[i + 1] - run[i])), run[-1]


def play(w, f):
    """The message at frame `f`: heard, on its way, and out of the silicon."""
    m = w['message']
    head = path(RUN, f) if f > RUN[0][0] else -1.0
    on = RUN[0][0] - 3 <= f < RUN[1][0] + 4
    m['ready'].hide_render = on
    for o in m['going']:
        o.hide_render = not on
    hidden = f < 60 or f > 160
    for o in [m['root'], *m['root'].children]:
        if o not in (m['ready'], *m['going']):
            o.hide_render = hidden
    for i, (bar, run, a) in enumerate(zip(m['bars'], m['runners'], LOUD)):
        s = head - i * STEP
        heard = clamp(s / 0.5)
        bar.color = (1, 1, 1, heard)
        tall = a * 2.55
        near = math.exp(-(s / 1.1) ** 2) if head > 0 else 0      # the one being heard swells
        bar.scale = (1 + near * 0.3, 1 + near * 0.3, tall * (1 + 0.22 * near))
        bar.location.y = 0.55 - bar.scale.z / 2
        # Off the top of the bubble, over its edge and down onto the copper.
        up = 5.0
        d = s - 0.2
        run.rotation_mode = 'QUATERNION'
        run.color = (1, 1, 1, 1)
        big = a * 2.5
        if d <= 0 or f < RUN[0][0]:
            run.location, run.scale = m['face'] @ Vector((-3.4 + i * 0.4, 0.5, 0.3)), (0.001,) * 3
        elif d < up:
            k = d / up
            e = smooth(k)
            start = m['face'] @ Vector((-3.4 + i * 0.4, 0.5 - tall / 2, 0.45))
            end, _ = along(0)
            top = start.lerp(end, 0.5) + Vector((0, 0.4, 3.6))
            run.location = start * (1 - e) ** 2 + top * 2 * e * (1 - e) + (end + Vector((0, 0, 0.2))) * e * e
            tilt = Euler((-LEAN * (1 - e), 0, 0)).to_quaternion()
            run.rotation_quaternion = tilt
            size = seg(k, 0, 0.18)
            run.scale = (size, size, max(0.001, mix(tall * BUBBLE, big, e) * size))
        else:
            at, whole = along(d - up)
            left = whole - (d - up)
            sink = clamp(left / 1.6)
            run.location = at + Vector((0, 0, 0.2 - 1.0 * (1 - sink)))
            run.rotation_quaternion = Euler((0, 0, 0)).to_quaternion()
            pulse = 1 + 0.12 * math.sin(f * 0.9 + i * 1.7)
            run.scale = (1, 1, max(0.001, big * pulse * smooth(sink))) if d - up < whole else (0.001,) * 3
        # Then up out of the silicon, all in a row, until their words are said.
        if f > 152:
            rise = seg(f, 160 + i * 0.35, 170 + i * 0.35)
            said = seg(f, SAID[0] + (SAID[1] - SAID[0]) * i / len(LOUD), SAID[0] + (SAID[1] - SAID[0]) * i / len(LOUD) + 3.5)
            live = rise * (1 - said)
            row = ROW[w['shape']]
            pulse = 1 + 0.16 * math.sin(f * 0.8 + i * 2.1)
            run.location = (mix(-row[0], row[0], i / (len(LOUD) - 1)) + row[1], row[2], 1.02 - 0.3 * (1 - live))
            run.rotation_quaternion = Euler((math.radians(-row[4]), 0, 0)).to_quaternion()
            run.scale = (row[3] * live + 0.001, row[3] * live + 0.001, max(0.001, a * row[5] * live * pulse))

        run.hide_render = run.scale.z < 0.02

SAID = (182, 200)      # the frames over which the words replace the bars
# The row on the silicon: half its length, its middle, how thick, how far it leans back, how tall.
ROW = dict(wide=(3.05, 1.2, 0.9, 0.44, 20, 1.4), tall=(3.2, 0.0, 0.2, 0.5, 20, 1.6))


def package(parent):
    """Substrate, silicon and lid, all riding on `parent`."""
    rnd = random.Random(3)
    base = slab('substrate', K, K, 0.5, 0.45, 0.05, [plain('substrate', '#0b2f2a', 0.38, coat=0.4, bump=0.1, bump_scale=8)], z=0.38)
    cu = board.Copper()
    gold = plain('substrate gold', '#e8b469', 0.22, 1.0, rough_var=0.06, bump_scale=10)
    z = 0.63
    caps, _ = board.part('c-0402-1005metric', 0.6)
    spots = []
    for side in range(4):
        for i in range(11):
            u, d = (i - 5) * 0.95, DIE / 2 + 1.35
            x, y = [(u, d), (d, u), (u, -d), (-d, u)][side]
            turn = 0 if side in (1, 3) else math.pi / 2
            spots.append((x, y, turn))
            for s in (-1, 1):
                o = Vector((math.cos(turn), math.sin(turn))) * 0.27 * s
                cu.pad((x + o.x, y + o.y), 0.26, 0.4, turn, z=z - 0.005, t=0.02)
        for i in range(30):
            u, d = (i - 14.5) * 0.2 * 1.45, DIE / 2 + 0.42
            x, y = [(u, d), (d, u), (u, -d), (-d, u)][side]
            cu.disc((x, y), 0.055, z=z - 0.005, h=0.012, n=10)
    for sx, sy in ((1, 1), (-1, 1), (-1, -1)):
        cu.disc((sx * 6.3, sy * 6.3), 0.24, z=z - 0.005, h=0.012)
    cu.finish(dict(trace=gold, gold=gold, silk=gold, hole=gold))
    kids = [base] + [o for o in bpy.context.scene.collection.objects if o.name.startswith('copper-') and o.parent is None and not o.get('board')]
    before = set(bpy.context.scene.collection.objects)
    board.scatter(caps, spots, 'subcap', z=z + 0.01)
    kids += [o for o in bpy.context.scene.collection.objects if o not in before]
    silicon, heat = die_material()
    side = plain('silicon edge', '#3a4150', 0.3, 0.9)
    kids.append(slab('underfill', DIE + 0.7, DIE + 0.7, 0.16, 0.5, 0.075, [plain('underfill', '#12161f', 0.25, coat=0.6)], z=z + 0.06))
    kids.append(slab('die', DIE, DIE, 0.34, 0.03, 0.012, [side, silicon], seg=2, z=z + 0.2))
    lid = slab('lid', K, K, 0.95, 0.5, 0.07, [lid_material()], z=TOP - 0.475)
    kids.append(lid)
    for o in kids:
        o.parent = parent
    return lid, heat


def build(shape='wide'):
    s = fresh()
    board.build()
    for o in bpy.context.scene.collection.objects:
        o['board'] = 1
    chip = link(bpy.data.objects.new('chip', None))
    lid, heat = package(chip)
    sky = s.world.node_tree.nodes['Background']
    sky.inputs[0].default_value, sky.inputs[1].default_value = lin('#cfe2ff'), SKYLIGHT
    lights = dict(
        key=area('key', (-34, 26, 40), (0, 0, 0), 22, 26000, '#fff1dd'),
        back=area('back', (0, 58, 22), (0, 0, 0), 60, 24000, '#a9ccff', size_y=10),
        rim=area('rim', (46, 6, 15), (4, 0, 0), 16, 16000, '#ffc48f'),
        front=area('front', (-14, -46, 34), (0, 0, 0), 24, 9000, '#e8f1ff'),
        inner=area('inner', (3, 9, 13), (0, 0, 1), 7, 0, '#dbe8ff'),
    )
    cam = camera((0, -30, 20), (0, 0, 0), lens=50, fstop=1.0)
    return dict(chip=chip, lid=lid, heat=heat, message=message(), shape=shape, lights=lights, cam=cam, sky=sky, power={k: l.data.energy for k, l in lights.items()})


def fall(t):
    """Where the chip is on its way down: level, turning a little, then home."""
    k = clamp(t / 0.2)
    z = 16.0 * (1 - k * k * (1.6 - 0.6 * k))
    turn = math.sin(math.pi * k) * (1 - k * 0.4)
    return Matrix.Translation((0, 0, z)) @ Euler((math.radians(15) * turn, math.radians(-10) * turn, math.radians(7) * turn)).to_matrix().to_4x4()


CAM = dict(   # frame: where the camera is, what it looks at, its lens, what's sharp
    wide=[
        (0, (0.0, -0.4, 33.3), (0.0, -0.1, 17.5), 50, (0, 0, 17.5)),
        (10.02, (0.0, -3.5, 36.0), (0.0, -0.1, 14.0), 50, (0, 0, 16)),
        (23.38, (1.2, -18.0, 28.5), (-0.4, 0.0, 4.5), 50, (0, -3, 6)),
        (40.08, (3.0, -25.5, 16.5), (-1.4, 0.4, 0.6), 50, (-1, -1, TOP)),
        (63.46, (1.6, -22.5, 15.6), (-1.5, 0.3, 0.8), 50, (-1, 0, TOP)),
        (90, (26.0, -47.0, 26.5), (22.6, -12.6, 1.0), 45, (27, -18, 3)),
        (120, (24.6, -45.0, 25.5), (21.6, -11.2, 1.0), 45, (26.5, -15, 2.5)),
        (140, (12.0, -29.0, 18.0), (7.6, -2.6, 1.0), 46, (11, -3, 1.4)),
        (156, (3.6, -17.5, 15.5), (0.7, 0.3, 1.2), 50, (0, -1, 1.2)),
        (176, (0.9, -9.3, 11.2), (1.3, 0.25, 1.0), 50, (0.6, 0.6, 1.4)),
        (200, (0.6, -8.4, 10.3), (1.45, 0.2, 0.9), 50, (0.4, 0.1, 1.1)),
        (239, (0.2, -7.0, 9.3), (1.5, 0.25, 0.9), 50, (0.3, -0.4, 1.0)),
    ],
    tall=[
        (0, (0.0, -0.4, 45.0), (0.0, -0.3, 17.5), 38, (0, 0, 17.5)),
        (10.02, (0.0, -6.0, 46.0), (0.0, -0.6, 14.0), 38, (0, 0, 16)),
        (23.38, (0.6, -27.0, 37.0), (0.0, -1.6, 4.5), 38, (0, -3, 6)),
        (40.08, (1.4, -33.0, 25.5), (0.0, -3.4, 0.6), 38, (0, -1, TOP)),
        (63.46, (0.6, -30.0, 24.5), (0.0, -3.2, 0.8), 38, (0, 0, TOP)),
        (86, (28.3, -42.6, 29.0), (26.4, -14.4, 0.0), 36, (27, -18, 3)),
        (104, (28.4, -42.3, 28.8), (26.5, -14.2, 0.0), 36, (27, -17, 3)),
        (120, (27.4, -41.4, 28.4), (25.6, -13.0, 0.0), 36, (26.5, -15, 2.5)),
        (140, (12.0, -32.0, 25.0), (8.0, -5.0, 0.8), 37, (11, -3, 1.4)),
        (156, (2.0, -24.0, 22.5), (0.2, -2.2, 1.2), 38, (0, -1, 1.2)),
        (176, (0.4, -14.0, 18.0), (0.0, -1.9, 0.9), 38, (0, 0.2, 1.3)),
        (200, (0.3, -13.0, 17.0), (0.0, -1.8, 0.9), 38, (0, -0.3, 1.1)),
        (239, (0.1, -11.4, 16.0), (0.0, -1.7, 0.9), 38, (0, -0.4, 1.0)),
    ],
)


def pose(w, t, shape='wide'):
    """The whole scene at time t, 0 to 1."""
    f = t * (FRAMES - 1)
    # Down it comes, and settles.
    u = f / 167
    m = fall(u)
    settle = math.exp(-26 * max(0, u - 0.2)) * math.sin(max(0, u - 0.2) * 120) * 0.035 if u > 0.2 else 0
    w['chip'].location = m.to_translation() + Vector((0, 0, settle))
    w['chip'].rotation_euler = m.to_euler()
    play(w, f)
    lift = clamp((f - 145) / 25)
    lift = lift * lift * (2 - lift)
    w['lid'].location = (0.4 * lift, -3.0 * lift, 17 * lift)
    w['lid'].rotation_euler = (math.radians(-34) * lift, math.radians(7) * lift, 0)
    w['heat'].outputs[0].default_value = seg(f, 152, 206)
    # The room dims as the message plays, and more as the chip wakes.
    level = 1 - 0.62 * seg(f, 66, 88) - 0.10 * seg(f, 118, 140) - 0.02 * seg(f, 160, 180)
    for k, l in w['lights'].items():
        l.data.energy = w['power'][k] * level
    w['sky'].inputs[1].default_value = SKYLIGHT * level
    w['lights']['inner'].data.energy = 620 * seg(f, 150, 176)
    keys = CAM[shape]
    loc = path([(k[0], k[1]) for k in keys], f)
    look = path([(k[0], k[2]) for k in keys], f)
    sharp = path([(k[0], k[4]) for k in keys], f)
    w['cam'].location = loc
    aim(w['cam'], look)
    w['cam'].data.lens = path([(k[0], float(k[3])) for k in keys], f)
    fwd = (look - loc).normalized()
    w['cam'].data.dof.focus_distance = max(1.0, (sharp - loc).dot(fwd))
    # Closer needs a smaller opening to keep the same feel.
    w['cam'].data.dof.aperture_fstop = path([(0, 1.1), (40.08, 1.0), (63.46, 1.1), (90, 1.6), (120, 1.5), (156, 1.3), (180, 2.2), (239, 2.4)], f)
