"""EdgeAI Lab: rings of signal on a plaster wall, and the radio they come from.
It arrives as a drawing, white and wire, the way a simulation has it; a line of
light goes up it and leaves the real hardware behind. Then paper blows in."""
import math, random
import bpy
from mathutils import Vector, Matrix, Euler
from kit import *
from opening import wall_material
from mil import GAP, THIN
import board, fci

FRAMES = 116
MID = Vector((0, 0, 0))      # where the rings start: the middle of the first frame


def radio(root, sweep):
    before = set(bpy.data.objects)
    mats = board.materials()
    rnd = random.Random(5)
    P = {k: board.part(v, s) for k, v, s in (('c', 'c-0402-1005metric', 1.0), ('r', 'r-0402-1005metric', 1.0), ('l', 'l-0603-1608metric', 1.0), ('q', 'lfcsp-40-1ep-6x6mm-p0-5mm-ep2-8x2-8mm', 1.2), ('f', 'fbga-196-153-8x8-5mm-layout14x14-p0-5mm', 1.3), ('x', 'xtal-2520', 1.2))}
    W, H = 84, 56
    slab('pcb', W, H, 1.6, 3, 0.1, [mats['board']], z=-0.8)
    cu = board.Copper()
    taken = []

    def put(k, x, y, turn=0):
        w, h, _ = P[k][1]
        w, h = (h, w) if turn % 2 else (w, h)
        if abs(x) + w / 2 > W / 2 - 2 or abs(y) + h / 2 > H / 2 - 2 or not all(abs(x - a) > (w + c) / 2 + 0.5 or abs(y - b) > (h + d) / 2 + 0.5 for a, b, c, d in taken):
            return
        o = link(bpy.data.objects.new(k, P[k][0]))
        o.location, o.rotation_euler = (x, y, 0.03), (0, 0, turn * math.pi / 2)
        taken.append((x, y, w, h))
        cu.pad((x, y), w * 1.06, h * 1.1)
    shield = plain('shield', '#c3cad3', 0.36, 1.0, bump=0.04, bump_scale=3)
    for x, y, w, h in ((-14, 9, 24, 18), (17, 12, 20, 14)):
        slab('can', w, h, 3.0, 1.0, 0.35, [shield], z=1.6).location = (x, y, 0)
        taken.append((x, y, w, h))
    for k, x, y in (('f', -14, -14), ('q', 4, -12), ('q', 20, -6), ('x', 12, -14), ('f', 30, -14)):
        put(k, x, y)
    for _ in range(900):
        put(rnd.choice('cccrrl'), rnd.uniform(-39, 39), rnd.uniform(-25, 25), rnd.randrange(2))
    for pts, n in (([(-26, -20), (-26, -4), (-34, 4)], 10), ([(8, -22), (26, -22)], 8)):
        for p in board.lanes(pts, n, 0.5, 1.5):
            cu.strip(p, 0.22)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cu.disc((sx * (W / 2 - 4), sy * (H / 2 - 4)), 2.4, inner=1.4)
    cu.finish(mats)
    from mil import tube
    black = plain('rubber', '#17191d', 0.55, bump=0.1, bump_scale=4)
    brass = plain('brass', '#e2ab55', 0.22, 1.0)
    for x in (-24, 24):
        tube((x, H / 2 - 2, 2.5), (x, H / 2 + 9, 2.5), 3.1, brass, 6)
        tube((x, H / 2 + 9, 2.5), (x, H / 2 + 22, 2.5), 4.4, black, 48)
        tube((x, H / 2 + 22, 2.5), (x, H / 2 + 84, 2.5), 4.3, black, 48, taper=0.72)
    for x, c in ((-6, '#ff7a20'), (-3, '#ff7a20'), (0, '#48b4ff')):
        slab('led', 1.6, 0.9, 0.7, 0.1, 0.05, [glow(f'led{x}', c, 14)], z=0.4).location = (x, -20, 0)
    made = [o for o in set(bpy.data.objects) - before]
    used = {m for o in made if getattr(o, 'data', None) and hasattr(o.data, 'materials') for m in o.data.materials if m}
    for m in used:
        drawing(m, root, sweep)
    for o in made:
        if o.parent is None:
            o.parent = root


def drawing(m, root, sweep):
    """Above the sweep the thing is a drawing of itself; on it, a line of light."""
    t = m.node_tree
    out = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
    if not out.inputs[0].links or m.get('drawn'):
        return
    m['drawn'] = 1
    real = out.inputs[0].links[0].from_socket
    new = lambda kind, **k: [t.nodes.new(f'ShaderNode{kind}'), [None for _ in k]][0]
    co = new('TexCoord')
    co.object = root
    y = new('SeparateXYZ')
    t.links.new(co.outputs['Object'], y.inputs[0])
    line = new('Value')
    line.name = 'sweep'
    line.outputs[0].default_value = 0
    sweep.append(line.outputs[0])

    def math_(op, a, b):
        x = new('Math')
        x.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, bpy.types.NodeSocket):
                t.links.new(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v
        return x.outputs[0]
    above = math_('GREATER_THAN', y.outputs[1], line.outputs[0])
    on = math_('LESS_THAN', math_('ABSOLUTE', math_('SUBTRACT', y.outputs[1], line.outputs[0]), 0), 0.9)
    clay = new('BsdfPrincipled')
    clay.inputs['Base Color'].default_value = lin('#fdf8ee')
    clay.inputs['Roughness'].default_value = 0.8
    wire = new('Wireframe')
    wire.use_pixel_size = True
    wire.inputs[0].default_value = 0.7
    ink = new('BsdfDiffuse')
    ink.inputs[0].default_value = lin('#2f74de')
    sketch = new('MixShader')
    t.links.new(wire.outputs[0], sketch.inputs[0])
    t.links.new(clay.outputs[0], sketch.inputs[1])
    t.links.new(ink.outputs[0], sketch.inputs[2])
    a = new('MixShader')
    t.links.new(above, a.inputs[0])
    t.links.new(real, a.inputs[1])
    t.links.new(sketch.outputs[0], a.inputs[2])
    light = new('Emission')
    light.inputs[0].default_value, light.inputs[1].default_value = lin('#ff8a2a'), 3.0
    b = new('MixShader')
    t.links.new(on, b.inputs[0])
    t.links.new(a.outputs[0], b.inputs[1])
    t.links.new(light.outputs[0], b.inputs[2])
    t.links.new(b.outputs[0], out.inputs[0])


def build(shape='wide'):
    s = fresh(samples=96)
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin('#dfe9ff'), 0.8
    mesh('wall', [(-70, 0.4, -50), (70, 0.4, -50), (70, 0.4, 50), (-70, 0.4, 50)], [(0, 1, 2, 3)], [wall_material(('#f2e4cc', '#fbf0dd'))])
    root = link(bpy.data.objects.new('radio', None))
    sweep = []
    radio(root, sweep)
    orange, blue = plain('ring', '#ff8a3c', 0.4, coat=0.4), plain('ring blue', '#3f8fe6', 0.4, coat=0.4)
    rings = [(Ring(blue), Ring(orange)) for _ in range(16)]
    for pair in rings:
        for r in pair:
            r.o.rotation_euler = (math.pi / 2, 0, 0)
    sheet = fci.sheet(fci.paper(3), 0.35)
    sheet['moves'] = 1
    area('sun', (-18, -22, 22), (2, 0, 0), 5, 9500, '#ffe9cb')
    area('rim', (22, -6, 8), (4, 0, 0), 7, 1400, '#cfe2ff')
    cam = camera((0, -20, 0), (0, 0, 0), lens=45, fstop=5)
    return dict(root=root, sweep=sweep, rings=rings, sheet=sheet, cam=cam, shape=shape)


CAM = dict(
    wide=[(0.0, (0, -20.6, 0), (0, 0, 0), 45), (0.10, (0, -20.6, 0), (0, 0, 0), 45), (0.36, (-3.6, -28.5, -1.2), (-3.4, 0, -1.2), 45), (0.72, (-2.8, -27.5, -1.0), (-3.0, 0, -1.2), 45), (1.0, (-2.4, -26.8, -0.9), (-2.8, 0, -1.2), 45)],
    tall=[(0.0, (0, -26.2, 0), (0, 0, 0), 42), (0.10, (0, -26.2, 0), (0, 0, 0), 42), (0.36, (0.2, -38.0, -5.0), (0.3, 0, -5.4), 42), (0.72, (0.3, -37.0, -4.8), (0.3, 0, -5.3), 42), (1.0, (0.3, -36.4, -4.7), (0.3, 0, -5.3), 42)],
)


def pose(w, t, frame):
    k = 0.088
    up = seg(t, 0.10, 0.34)
    root = w['root']
    root.scale = (k,) * 3
    # It comes up from below, antennas first, until they flank the middle.
    root.location = Vector((0.1, -1.5, -5.2)) + Vector((0, -0.4, -13)) * (1 - up)
    root.rotation_euler = (math.radians(84 - 14 * (1 - up)), math.radians(-5 + 6 * math.sin(frame * 0.045)), math.radians(-6 + 3 * math.sin(frame * 0.037)))
    line = mix(-34, 122, clamp((t - 0.38) / 0.27))
    for s in w['sweep']:
        s.default_value = line
    # Rings leave the middle for good, blue every third.
    out = max(0, t - 0.06) * 7.5
    for i, (blue, orange) in enumerate(w['rings']):
        n = i - out
        while n < -0.45:
            n += len(w['rings'])
        n = (i + out) % len(w['rings'])
        r = (0.45 + n) * GAP
        live, rest = (blue, orange) if i % 3 == 0 else (orange, blue)
        thin = THIN * (1 - min(n, 11) * 0.03) * (seg(n, 0, 0.35) if out > 0 and n < 0.4 else 1)
        live.set(r, thin)
        rest.set(0, 0)
        live.o.location = (MID.x, MID.y - 0.10, MID.z)
    # A page blows across the lens.
    u = seg(t, 0.80, 1.0)
    loc, look = path([(c[0], c[1]) for c in CAM[w['shape']]], t), path([(c[0], c[2]) for c in CAM[w['shape']]], t)
    w['cam'].location = loc
    aim(w['cam'], look)
    w['cam'].data.lens = CAM[w['shape']][0][3]
    view = Matrix.Translation(loc) @ w['cam'].rotation_quaternion.to_matrix().to_4x4()
    fci.cover(w['sheet'], view, 1 - u, side=1)
    w['cam'].data.dof.focus_distance = (Vector((0, -1.5, -4)) - loc).length
