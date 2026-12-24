"""Machine Intelligence Lab: an autonomous submarine comes out of the blue and
holds over the sand, its four sonar beams telling it where it is. The last ping
fills the picture with rings.
The water is worked out per ray (`drown`) rather than simulated, so frames stay
clean and quick."""
import math, random
import bpy
from mathutils import Vector, Matrix, Euler
from kit import *
import board

FRAMES = 124
FLOOR = -5.2
DEEP = '#2f8fc0'          # the colour distance fades to
THICK = 0.021             # how fast it does
STOP = Vector((3.0, 0, 1.4))      # where the sub holds


def drown(materials, clear):
    """Every surface fades into the water with its distance from the camera.
    `clear` (0..1) thins the water out."""
    for m in materials:
        t = m.node_tree
        out = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
        if not out.inputs[0].links or m.get('drowned'):
            continue
        m['drowned'] = 1
        src = out.inputs[0].links[0].from_socket
        path_ = t.nodes.new('ShaderNodeLightPath')
        far = t.nodes.new('ShaderNodeMath')
        far.operation = 'MULTIPLY'
        far.inputs[1].default_value = -THICK
        t.links.new(path_.outputs['Ray Length'], far.inputs[0])
        e = t.nodes.new('ShaderNodeMath')
        e.operation = 'EXPONENT'
        t.links.new(far.outputs[0], e.inputs[0])
        inv = t.nodes.new('ShaderNodeMath')
        inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1.0
        t.links.new(e.outputs[0], inv.inputs[1])
        cam = t.nodes.new('ShaderNodeMath')
        cam.operation = 'MULTIPLY'
        t.links.new(inv.outputs[0], cam.inputs[0])
        t.links.new(path_.outputs['Is Camera Ray'], cam.inputs[1])
        thin = t.nodes.new('ShaderNodeMath')
        thin.operation = 'MULTIPLY'
        thin.inputs[1].default_value = 1.0
        t.links.new(cam.outputs[0], thin.inputs[0])
        clear.append(thin.inputs[1])
        water = t.nodes.new('ShaderNodeEmission')
        water.inputs[0].default_value = lin(DEEP)
        mixer = t.nodes.new('ShaderNodeMixShader')
        t.links.new(thin.outputs[0], mixer.inputs[0])
        t.links.new(src, mixer.inputs[1])
        t.links.new(water.outputs[0], mixer.inputs[2])
        t.links.new(mixer.outputs[0], out.inputs[0])


def tube(p, q, r, mat, seg_=24, taper=1.0):
    p, q = Vector(p), Vector(q)
    d = q - p
    bpy.ops.mesh.primitive_cone_add(vertices=seg_, radius1=r, radius2=r * taper, depth=d.length, location=(p + q) / 2)
    o = bpy.context.object
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    o.data.materials.append(mat)
    o.data.shade_smooth()
    m = o.modifiers.new('soft', 'BEVEL')
    m.width, m.segments, m.limit_method = min(r * 0.25, d.length * 0.12), 3, 'ANGLE'
    return o


def submarine():
    """After the lab's RoboSub entries, not a copy of one: a clear hull of
    electronics in an orange frame, eight ducted thrusters, a sonar underneath."""
    root = link(bpy.data.objects.new('sub', None))
    before = set(bpy.data.objects)
    frame = plain('frame', '#ff9a1f', 0.35, coat=0.5, bump=0.05, bump_scale=6)
    black = plain('black', '#171b22', 0.38, bump=0.1, bump_scale=12)
    alu = plain('alu', '#c9d0d8', 0.28, 1.0, rough_var=0.06, bump_scale=6)
    duct = plain('duct', '#f4f1ea', 0.35, coat=0.4)
    lens = plain('lens', '#0a1230', 0.03, coat=1.0)
    n = Nodes('acrylic')
    clear = n.surface(n.n('MixShader', {0: n.math('ADD', n.math('MULTIPLY', n.n('LayerWeight', {'Blend': 0.25}).outputs[1], 0.55), 0.06), 1: n.n('BsdfTransparent', {'Color': lin('#eaf8ff')}), 2: n.n('BsdfGlossy', {'Color': lin('#ffffff'), 'Roughness': 0.04})}))
    tube((-0.95, 0, 0), (0.95, 0, 0), 0.38, clear, 64)
    for x in (-0.98, 0.98):
        tube((x - 0.07, 0, 0), (x + 0.07, 0, 0), 0.42, duct, 64)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.36, location=(1.03, 0, 0))
    bpy.context.object.data.materials.append(clear)
    bpy.context.object.data.shade_smooth()
    tube((1.02, 0, 0), (1.16, 0, 0), 0.24, black, 40)
    for y in (-0.10, 0.10):
        tube((1.14, y, 0), (1.27, y, 0), 0.085, black, 32)
        tube((1.265, y, 0), (1.28, y, 0), 0.066, lens, 32)
    pcb = board.materials()
    slab('tray', 1.7, 0.56, 0.03, 0.03, 0.005, [pcb['board']])
    gold = plain('gold', '#e0a24e', 0.25, 1.0)
    rnd = random.Random(2)
    for _ in range(34):
        o = slab('ic', rnd.uniform(0.06, 0.24), rnd.uniform(0.05, 0.13), rnd.uniform(0.03, 0.13), 0.01, 0.004, [rnd.choice([black, black, alu, gold])])
        o.location = (rnd.uniform(-0.75, 0.75), rnd.uniform(-0.20, 0.20), 0.05)
    for y in (-0.19, 0.19):
        o = slab('led', 1.5, 0.018, 0.014, 0.004, 0.002, [glow('leds', '#aef2ff', 9)])
        o.location = (0, y, 0.03)
    for y in (-0.62, 0.62):
        for z in (-0.52, 0.52):
            tube((-1.25, y, z), (1.25, y, z), 0.045, frame)
        for x in (-1.25, 0, 1.25):
            tube((x, y, -0.52), (x, y, 0.52), 0.045, frame)
    for x in (-1.25, 0, 1.25):
        for z in (-0.52, 0.52):
            tube((x, -0.62, z), (x, 0.62, z), 0.04, frame)
    for y in (-0.36, 0.36):
        tube((-0.8, y, -0.74), (0.7, y, -0.74), 0.16, black, 40)
    props = []

    def thruster(c, ax, i):
        c, ax = Vector(c), Vector(ax).normalized()
        q = ax.to_track_quat('Z', 'Y')
        bpy.ops.mesh.primitive_torus_add(major_radius=0.215, minor_radius=0.02, major_segments=64, minor_segments=14, location=c)
        o = bpy.context.object
        o.rotation_mode, o.rotation_quaternion, o.scale = 'QUATERNION', q, (1, 1, 5.2)
        o.data.materials.append(duct)
        o.data.shade_smooth()
        tube(c - ax * 0.15, c + ax * 0.12, 0.06, alu)
        hub = link(bpy.data.objects.new(f'prop{i}', None))
        hub.location, hub.rotation_mode, hub.rotation_quaternion = c, 'QUATERNION', q
        for k in range(4):
            a = k * math.pi / 2
            d, e = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
            z = Vector((0, 0, 1))
            b = mesh('blade', [tuple(p) for p in (d * 0.05 - e * 0.03 + z * 0.02, d * 0.18 - e * 0.055 + z * 0.035, d * 0.18 + e * 0.055 - z * 0.035, d * 0.05 + e * 0.03 - z * 0.02)], [(0, 1, 2, 3)], [frame])
            b.parent = hub
        props.append((hub, q))
    i = 0
    for x in (-1.0, 1.0):
        for y in (-0.85, 0.85):
            thruster((x, y, 0.56), (0, 0, 1), i)
            thruster((x * 1.18, y, -0.05), (0.7, 0.7 * (1 if x * y < 0 else -1), 0), i + 1)
            i += 2
    tube((0, 0, -0.52), (0, 0, -0.72), 0.16, alu, 40)
    for a in range(4):
        d = Vector((math.cos(a * math.pi / 2 + math.pi / 4), math.sin(a * math.pi / 2 + math.pi / 4), 0)) * 0.075
        tube(Vector((0, 0, -0.72)) + d, Vector((0, 0, -0.745)) + d, 0.045, frame)
    tube((1.2, 0, -0.6), (1.55, 0, -0.72), 0.05, alu)
    for y in (-0.08, 0.08):
        tube((1.52, 0, -0.71), (1.78, y * 1.4, -0.82), 0.028, frame)
    for o in set(bpy.data.objects) - before:
        if o.parent is None and o is not root:
            o.parent = root
    return root, props


def sand():
    """Rippled sand with the surface's net of light sliding over it."""
    n = Nodes('sand')
    co = n.n('TexCoord').outputs['Object']
    rip = n.n('TexNoise', {'Vector': co, 'Scale': 0.55, 'Detail': 6.0, 'Distortion': 1.2})
    grit = n.n('TexNoise', {'Vector': co, 'Scale': 30.0, 'Detail': 4.0})
    time_ = n.n('Value')
    warp = n.n('TexNoise', {'Vector': n.n('VectorMath', {0: co, 1: n.n('CombineXYZ', {2: time_}).outputs[0]}, operation='ADD').outputs[0], 'Scale': 0.35, 'Detail': 2.0})
    at = n.n('VectorMath', {0: co, 1: warp.outputs[1]}, operation='ADD').outputs[0]
    lines = []
    for scale in (0.55, 0.83):
        v = n.n('TexVoronoi', {'Vector': at, 'Scale': scale}, feature='DISTANCE_TO_EDGE').outputs[0]
        lines.append(n.n('MapRange', {'Value': v, 'From Max': 0.10, 'To Min': 1.0, 'To Max': 0.0}, interpolation_type='SMOOTHSTEP').outputs[0])
    level = n.n('Value')
    net = n.math('MULTIPLY', n.math('MULTIPLY', n.math('ADD', *lines), 0.30), level)
    tone = n.n('Value')
    base = n.n('MixRGB', {'Fac': rip.outputs[0], 'Color1': lin('#cdb684'), 'Color2': lin('#f0dfb4')})
    # At the end it pales to the plaster of the next scene's wall.
    col = n.n('MixRGB', {'Fac': tone, 'Color1': base, 'Color2': lin('#f7ead4')})
    b = n.n('Bump', {'Strength': n.math('SUBTRACT', 0.7, n.math('MULTIPLY', tone, 0.62)), 'Distance': 0.25, 'Height': n.math('ADD', rip.outputs[0], n.math('MULTIPLY', grit.outputs[0], 0.03))})
    m = n.surface(n.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.95, 'Normal': b, 'Emission Color': lin('#fff6dc'), 'Emission Strength': net}))
    N, size = 130, 170
    v = [((i / N - 0.5) * size, (j / N - 0.25) * size) for j in range(N + 1) for i in range(N + 1)]
    flat = lambda x, y: min(1, (max(0, math.hypot(x - STOP.x, y) - 15)) / 12)
    v = [(x, y, FLOOR + flat(x, y) * (0.55 * math.sin(x * 0.25 + y * 0.16) * math.sin(y * 0.13) + 0.22 * math.sin(x * 0.7))) for x, y in v]
    mesh('floor', v, [(j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i) for j in range(N) for i in range(N)], [m], smooth=True)
    return dict(time=time_, level=level, tone=tone)


FEET = [Vector((STOP.x + math.cos(i * math.pi / 2 + math.pi / 4 + 0.5) * 2.7, math.sin(i * math.pi / 2 + math.pi / 4 + 0.5) * 2.7, FLOOR)) for i in range(4)]


def build(shape='wide'):
    s = fresh(samples=88)
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin(DEEP), 1.0
    sea = sand()
    sub, props = submarine()
    sub.scale = (2.3,) * 3
    # Beams, each with its own light, and rings that spread where they land.
    beams = []
    for i, g in enumerate(FEET):
        n = Nodes(f'beam{i}')
        face = n.n('LayerWeight', {'Blend': 0.35}).outputs[1]
        power = n.n('Value')
        a = n.math('MULTIPLY', n.math('MULTIPLY', n.math('SUBTRACT', 1.0, face), 0.42), power)
        m = n.surface(n.n('MixShader', {0: a, 1: n.n('BsdfTransparent'), 2: n.n('Emission', {'Color': lin('#ffb055'), 'Strength': 1.5})}))
        o = tube(STOP + Vector((0, 0, -1.75)), g, 0.05, m, 40, taper=10.0)
        o.visible_shadow = False
        beams.append((o, power))
    ring = plain('ring', '#ff8a3c', 0.4, coat=0.4, **{'Emission Color': lin('#ff7a20'), 'Emission Strength': 0.35})
    blue = plain('ring blue', '#3f8fe6', 0.4, coat=0.4, **{'Emission Color': lin('#3f8fe6'), 'Emission Strength': 0.4})
    rings = [Ring(blue if k >= 12 and (k - 12) % 3 == 0 else ring) for k in range(4 * 3 + 12)]
    # Shafts of sun from the surface.
    n = Nodes('shaft')
    x = n.n('SeparateXYZ', {0: n.n('TexCoord').outputs['UV']})
    soft = n.math('MULTIPLY', n.math('SINE', n.math('MULTIPLY', x.outputs[0], math.pi)), n.math('MULTIPLY', x.outputs[1], 0.13))
    shaft = n.surface(n.n('MixShader', {0: soft, 1: n.n('BsdfTransparent'), 2: n.n('Emission', {'Color': lin('#d8f4ff'), 'Strength': 1.0})}))
    rnd = random.Random(6)
    for i in range(9):
        x0, w_ = -26 + i * 6.2 + rnd.uniform(-1.5, 1.5), rnd.uniform(1.6, 4.2)
        o = mesh('shaft', [(x0 - 9, 14 + i % 3 * 4, FLOOR), (x0 - 9 + w_ * 1.5, 14 + i % 3 * 4, FLOOR), (x0 + w_, 14 + i % 3 * 4, 24), (x0, 14 + i % 3 * 4, 24)], [(0, 1, 2, 3)], [shaft])
        uv = o.data.uv_layers.new(name='UVMap')
        for l, p in zip(o.data.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            uv.data[l.index].uv = p
        o.visible_shadow = False
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.angle, sun.color = 3.4, 0.03, (1, 0.97, 0.88)
    so = link(bpy.data.objects.new('sun', sun))
    so.rotation_euler = (math.radians(26), math.radians(-22), 0)
    lamps = [area('front', (-7, -14, 7), STOP, 7, 2600, '#fff7ea'), area('side', (13, -7, 5), STOP, 7, 1100, '#d8f3ff')]
    clear = []
    drown([m for m in bpy.data.materials if m.use_nodes and m.name not in ('shaft',) and not m.name.startswith('beam')], clear)
    cam = camera((0, -20, 0), (0, 0, 0), lens=42, fstop=8)
    return dict(sub=sub, props=props, beams=beams, rings=rings, sea=sea, sun=sun, lamps=lamps, clear=clear, cam=cam, shape=shape)


CAM = dict(
    wide=[(0.0, (-2.0, -15.0, 6.5), (-1.2, 4, 7.6), 42), (0.18, (-2.4, -16.5, 2.4), (-0.4, 0, 1.6), 42), (0.36, (-3.6, -20.5, -0.6), (-1.3, 0, -1.0), 42), (0.62, (-2.2, -20.0, -0.4), (-1.1, 0, -1.1), 42), (0.80, (1.2, -11.5, 5.5), (2.6, -0.8, -3.6), 42), (1.0, (STOP.x, -0.02, 15.4), (STOP.x, 0, FLOOR), 42)],
    tall=[(0.0, (-1.0, -22.0, 7.0), (0.6, 4, 8.6), 42), (0.18, (0.0, -24.0, 2.6), (2.0, 0, 1.4), 42), (0.36, (0.6, -26.0, 0.4), (2.9, 0, -2.3), 42), (0.62, (1.6, -25.4, 0.6), (3.0, 0, -2.5), 42), (0.80, (2.4, -15.0, 8.0), (3.0, -0.8, -3.6), 42), (1.0, (STOP.x, -0.02, 21.0), (STOP.x, 0, FLOOR), 42)],
)
GAP, THIN = 1.3, 0.085      # the last ping's rings; edgeai.py starts with the same


def pose(w, t, frame):
    sub = w['sub']
    far = Vector((17, 40, 5.5)) if w['shape'] == 'wide' else Vector((9, 42, 6.5))
    away = Vector((-26, -6, 5)) if w['shape'] == 'wide' else Vector((-16, -4, 7))
    at = lambda u: path([(0.0, far), (0.20, STOP + Vector((3.2, 9, 1.2))), (0.36, STOP), (0.66, STOP + Vector((-0.2, 0, 0.05))), (0.80, STOP + Vector((-6.5, -1.2, 2.0))), (1.0, STOP + away)], u)
    here = at(t)
    sub.location = here + Vector((0, 0, 0.10 * math.sin(frame * 0.17)))
    arrive = seg(t, 0.10, 0.36)
    leave = seg(t, 0.66, 0.78)
    yaw = mix(mix(math.radians(-118), math.radians(-131), arrive), math.radians(-176), leave)
    sub.rotation_euler = (math.radians(3 + 2 * math.sin(frame * 0.13)), math.radians(mix(mix(10, 4, arrive), 9, leave) + 1.5 * math.sin(frame * 0.11)), yaw)
    for i, (hub, q) in enumerate(w['props']):
        hub.rotation_quaternion = q @ Euler((0, 0, frame * (0.9 + 0.13 * i) * (1 if i % 2 else -1))).to_quaternion()
    # Pings: the beams pulse, quicker and quicker, and their rings spread.
    on = seg(t, 0.33, 0.40) * (1 - seg(t, 0.64, 0.70))
    u = max(0, t - 0.34) * 11 * (1 + max(0, t - 0.34) * 1.6)
    for i, (o, power) in enumerate(w['beams']):
        beat = 0.55 + 0.45 * math.cos(2 * math.pi * (u - 0.06 * i))
        power.outputs[0].default_value = on * beat
        o.hide_render = on < 0.01
    for k, o in enumerate(w['rings']):
        if k < 12:
            g = FEET[k // 3]
            p = (u + (k % 3) / 3) % 1
            o.o.location = (g.x, g.y, FLOOR + 0.05)
            o.set(0.25 + p * 1.9, 0.034 * on * math.sin(math.pi * p) ** 0.6)
        else:
            # The last one: rings from the middle that fill the picture.
            j = k - 12
            grow = clamp((t - 0.72 - j * 0.008) / 0.24)
            grow = 1 - (1 - grow) ** 3
            o.o.location = (STOP.x, 0, FLOOR + 0.08)
            o.set((0.45 + j) * GAP * grow, THIN * (1 - j * 0.03) * seg(grow, 0, 0.25))
    pale = seg(t, 0.74, 0.97)
    w['sea']['time'].outputs[0].default_value = frame * 0.03
    w['sea']['level'].outputs[0].default_value = 1 - pale
    w['sea']['tone'].outputs[0].default_value = pale
    for c in w['clear']:
        c.default_value = 1 - pale
    keys = CAM[w['shape']]
    loc, look = path([(k[0], k[1]) for k in keys], t), path([(k[0], k[2]) for k in keys], t)
    w['cam'].location = loc
    aim(w['cam'], look)
    w['cam'].data.lens = 42
    w['cam'].data.dof.focus_distance = max(2, (Vector(sub.location) - loc).length if t < 0.7 else mix((Vector(sub.location) - loc).length, (look - loc).length, seg(t, 0.7, 0.78)))
