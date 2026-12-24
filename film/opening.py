"""The opening: the name in cream plaster on a sky-blue wall, the quetzal sitting
on its a. The page adds the first moment up from separate lights, so the sun can
follow the cursor; scrolling, the bird takes off straight at us, until its
feathers fill the picture."""
import math
import bpy
from mathutils import Vector, Matrix, Euler
from kit import *
import quetzal

FRAMES = 48
FONT = f'{ROOT}/fonts/Name.ttf'
SIZE = 5.4
LINE = 0.86        # line height, in ems
AMBIENT = 0.8      # daylight from everywhere
SKY = ('#5fa3e0', '#79b6ec')
X_HEIGHT = 0.3734  # the font's x-height as Blender sizes it


def words(shape, font_path):
    font = bpy.data.fonts.load(font_path)
    plaster = plain('plaster', '#fdf6ea', 0.72, bump=0.35, bump_scale=7.0, rough_var=0.08, spec=0.35)
    spots = {}
    for line, text in enumerate(('Sarthak', 'Gupta')):
        x = 0.0
        prev = None
        for i, ch in enumerate(text):
            cu = bpy.data.curves.new(ch, 'FONT')
            cu.body, cu.font, cu.size = text[:i + 1], font, SIZE
            o = link(bpy.data.objects.new('tmp', cu))
            bpy.context.view_layer.update()
            # Set inside the whole word, so the type's own spacing is kept.
            cu.extrude, cu.bevel_depth, cu.bevel_resolution = SIZE * 0.10, SIZE * 0.008, 3
            bpy.context.view_layer.update()
            m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            bpy.data.objects.remove(o)
            xs = [v.co.x for v in m.vertices]
            spots[(line, i)] = (max(xs), m)
        m = spots[(line, len(text) - 1)][1]
        m.materials.clear()
        m.materials.append(plaster)
        o = link(bpy.data.objects.new(text, m))
        o.rotation_euler = (math.pi / 2, 0, 0)
        o.location = (0, -SIZE * 0.10 - 0.04, -line * SIZE * LINE)
    return spots


def build(shape='wide', font=FONT):
    s = fresh(samples=160)
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.view_settings.look = 'None'
    s.world.node_tree.nodes['Background'].inputs[1].default_value = AMBIENT
    s.world.node_tree.nodes['Background'].inputs[0].default_value = lin('#cfe3fb')
    spots = words(shape, font)
    wall = wall_material()
    mesh('wall', [(-60, 0, -40), (70, 0, -40), (70, 0, 40), (-60, 0, 40)], [(0, 1, 2, 3)], [wall])
    q = quetzal.build()
    # The bird sits on the a, between the tall strokes of the h and the k.
    a_top = X_HEIGHT * SIZE
    stem, k = spots[(0, 3)][0] + 0.17 * SIZE, spots[(0, 5)][0]
    scale = 0.82
    seat = Vector(((stem + k) / 2 + 0.05, -SIZE * 0.11, a_top))
    lights = dict(rim=area('rim', (25, -8, 7), (7, 0, -3), 8, 700, '#ffffff'))
    cam = camera((0, -34, 0), (0, 0, 0), lens=50, fstop=1.6, focus=(0, -1, 0))
    # The bird is lit on its way to us; the wall behind it isn't.
    flock = bpy.data.collections.new('bird')
    todo = [q['root']]
    while todo:
        o = todo.pop()
        flock.objects.link(o)
        todo += o.children
    lights['bird'] = area('bird light', (VIEW[shape][0][0] - 12, VIEW[shape][0][1] * 0.55, 9), (8, -8, 1), 7, 1500, '#fff1df')
    lights['bird'].light_linking.receiver_collection = flock
    return dict(q=q, seat=seat, scale=scale, lights=lights, cam=cam, shape=shape, width=max(v[0] for v in spots.values()))


def wall_material(paint=SKY):
    """Trowelled plaster, painted: sky blue here, other colours in other scenes."""
    n = Nodes('wall')
    co = n.n('TexCoord').outputs['Object']
    sweep = n.n('TexNoise', {'Vector': co, 'Scale': 0.32, 'Detail': 9.0, 'Roughness': 0.62, 'Distortion': 1.6})
    grit = n.n('TexNoise', {'Vector': co, 'Scale': 9.0, 'Detail': 5.0, 'Roughness': 0.7})
    col = n.n('MixRGB', {'Fac': sweep.outputs[0], 'Color1': lin(paint[0]), 'Color2': lin(paint[1])})
    h = n.math('ADD', n.math('MULTIPLY', sweep.outputs[0], 6.0), n.math('MULTIPLY', grit.outputs[0], 0.35))
    b = n.n('Bump', {'Strength': 0.5, 'Distance': 0.06, 'Height': h})
    return n.surface(n.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.8, 'Normal': b, 'Specular IOR Level': 0.3}))


KEYS = [(x, z) for z in (10.0, -5.0) for x in (-8.0, 1.0, 10.0, 19.0, 28.0)]
START = {0: 0.65, 1: 0.35}     # the sun before anyone moves it: up and to the left
POWER = 5600


def key(x, z, power=POWER):
    """One place the sun can be."""
    return area('key', (x, -13.0, z), (mix(x, 7, 0.7), 0, mix(z, -2, 0.75)), 3.0, power, '#ffe0b8')


def keys(w):
    w['keys'] = [key(x, z) for x, z in KEYS]
    w['power'] = {k: l.data.energy for k, l in w['lights'].items()}
    return w


VIEW = dict(wide=((11.3, -37.6, -0.2), (11.1, 0, -0.72), 50), tall=((6.8, -48.0, -4.6), (6.75, 0, -5.4), 50))


def fly(w, t):
    """Off the a, a dip, then straight into the lens."""
    s = w['seat'] + Vector((0, -0.25, 1.40 * w['scale']))
    c = Vector(VIEW[w['shape']][0])
    to = (Vector(VIEW[w['shape']][1]) - c).normalized()
    return path([(0.0, s), (0.16, s + Vector((0, 0, -0.16))), (0.30, s + Vector((-0.1, -2.0, 0.35))), (0.54, s.lerp(c, 0.42) + Vector((0, 0, -0.7))), (0.78, s.lerp(c, 0.76) + Vector((0, 0, -0.35))), (1.0, c + to * 2.05 + Vector((0, 0, -0.12)))], t)


def pose(w, t, frame, light=True):
    q, k = w['q'], w['scale']
    open_ = seg(t, 0.06, 0.26)
    root = q['root']
    root.scale = (k,) * 3
    here = fly(w, t)
    v = fly(w, min(1, t + 0.02)) - fly(w, max(0, t - 0.02))
    root.location = here
    go = seg(t, 0.22, 0.45)
    head = math.atan2(v.x, -v.y) if v.length > 1e-4 else 0
    root.rotation_euler = (mix(mix(math.radians(-5), math.radians(46), go), math.radians(84), seg(t, 0.76, 0.99)), math.radians(3) * (1 - go), mix(math.radians(-16), head, go))
    beat = math.sin(frame * 2 * math.pi / 10 + 0.6)
    quetzal.beat(q, mix(0.75, 0.25 + 0.78 * beat, seg(t, 0.2, 0.32)), 1 - open_, 0.0)
    for hub in (q['left'], q['right']):
        hub.rotation_euler.x += 0.55 * open_
    q['tail'].pose(0.4 + frame * 0.3 * open_, curl=mix(0.35, 0.8, open_), sway=mix(0.05, 0.17, open_))
    loc, look, lens = VIEW[w['shape']]
    push = seg(t, 0.1, 1.0)
    w['cam'].location = Vector(loc) + Vector((0, 1.6 * push * (1 - seg(t, 0.7, 1.0)), 0))
    aim(w['cam'], look)
    w['cam'].data.lens = lens
    near = -loc[1] - 1.0
    bird = here.y - w['cam'].location.y
    w['cam'].data.dof.focus_distance = max(3.0, mix(near, bird, seg(t, 0.2, 0.42)))
    w['cam'].data.dof.aperture_fstop = mix(1.8, 0.9, seg(t, 0.2, 0.5))
    if light:
        for i, l in enumerate(w['keys']):
            l.data.energy = POWER * START.get(i, 0.0)
            l.hide_render = i not in START
