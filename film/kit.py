"""Shared by the film's scenes: Blender set-up, materials, small geometry helpers.
Every scene works in millimetres-as-units and writes frames to film/cache/renders."""
import math, os, sys, time
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

ROOT = os.path.dirname(os.path.abspath(__file__)).replace('\\', '/')
CACHE = f'{ROOT}/cache'
PARTS = f'{CACHE}/parts'
TEX = f'{CACHE}/tex'

# One complementary pair, blue and orange, over a cool near-black.
INK = '#0a0c11'
PAPER = '#f4ede2'
LINGUA = dict(orange='#ff914d', blue='#5bb3f6', yellow='#ffd966', ink='#2d2d2d', cream='#fefaf2')
QUALCOMM = '#0a5ab0'


def lin(hex_, a=1.0):
    h = hex_.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c], a)


def fresh(w=1920, h=1080, samples=96, fps=30):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    c = s.cycles
    c.device = 'GPU'
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.02
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_use_gpu = True
    c.max_bounces = 8
    c.glossy_bounces = 4
    c.transmission_bounces = 8
    c.sample_clamp_indirect = 6
    c.caustics_reflective = c.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.use_persistent_data = True
    s.render.fps = fps
    s.render.image_settings.file_format = 'PNG'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    world = bpy.data.worlds.new('World')
    s.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background') or world.node_tree.nodes.new('ShaderNodeBackground')
    out = world.node_tree.nodes.get('World Output') or world.node_tree.nodes.new('ShaderNodeOutputWorld')
    world.node_tree.links.new(bg.outputs[0], out.inputs[0])
    bg.inputs[0].default_value = lin('#0b0e16')
    bg.inputs[1].default_value = 0.25
    return s


def link(o, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def mesh(name, verts, faces, mats=(), smooth=False):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.update()
    for x in mats:
        m.materials.append(x)
    if smooth:
        m.shade_smooth()
    return link(bpy.data.objects.new(name, m))


class Nodes:
    """A short way to write a material's node tree."""
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputMaterial')

    def n(self, kind, _in=None, **props):
        node = self.t.nodes.new(f'ShaderNode{kind}')
        for k, v in props.items():
            setattr(node, k, v)
        for k, v in (_in or {}).items():
            self.set(node, k, v)
        return node

    def set(self, node, k, v):
        sock = node.inputs[k]
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif isinstance(v, bpy.types.Node):
            self.t.links.new(v.outputs[0], sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, c=None, clamp=False):
        x = self.n('Math', {0: a, 1: b}, operation=op, use_clamp=clamp)
        if c is not None:
            self.set(x, 2, c)
        return x.outputs[0]

    def surface(self, node):
        self.t.links.new(node.outputs[0], self.out.inputs[0])
        return self.m


def plain(name, color, rough=0.5, metal=0.0, bump=0.0, bump_scale=40.0, rough_var=0.0, coat=0.0, spec=0.5, **extra):
    n = Nodes(name)
    inputs = {'Base Color': lin(color) if isinstance(color, str) else color, 'Roughness': rough, 'Metallic': metal, 'Coat Weight': coat, 'Specular IOR Level': spec}
    inputs.update(extra)
    p = n.n('BsdfPrincipled', inputs)
    if bump or rough_var:
        co = n.n('TexCoord').outputs['Object']
        noise = n.n('TexNoise', {'Vector': co, 'Scale': bump_scale, 'Detail': 6.0, 'Roughness': 0.6})
        if bump:
            b = n.n('Bump', {'Strength': bump, 'Distance': 0.02, 'Height': noise.outputs[0]})
            n.set(p, 'Normal', b)
        if rough_var:
            big = n.n('TexNoise', {'Vector': co, 'Scale': bump_scale * 0.12, 'Detail': 5.0})
            r = n.n('MapRange', {'Value': big.outputs[0], 'From Min': 0.35, 'From Max': 0.65, 'To Min': rough - rough_var, 'To Max': rough + rough_var})
            n.set(p, 'Roughness', r)
    return n.surface(p)


def glow(name, color, strength=5.0):
    n = Nodes(name)
    return n.surface(n.n('Emission', {'Color': lin(color), 'Strength': strength}))


def rounded(w, h, r, seg=8):
    """A rounded rectangle's outline, counter-clockwise, centred."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def slab(name, w, h, d, r, bevel, mats, seg=10, z=0.0):
    """A rounded box with soft edges. Material 0 is the body, 1 (if given) the
    top face, 2 the bottom; the top and bottom faces carry a 0..1 UV."""
    bm = bmesh.new()
    rings = []
    steps = 4
    prof = [(bevel * (1 - math.sin(math.radians(90 * i / steps))), -d / 2 + bevel * (1 - math.cos(math.radians(90 * i / steps)))) for i in range(steps + 1)]
    prof += [(x, -y) for x, y in reversed(prof)]
    for inset, y in prof:
        rings.append([bm.verts.new((px, py, y + z)) for px, py in rounded(w - inset * 2, h - inset * 2, max(r - inset, 0.0005), seg)])
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
            f.smooth = True
    bottom = bm.faces.new(list(reversed(rings[0])))
    top = bm.faces.new(rings[-1])
    top.material_index = min(1, len(mats) - 1)
    bottom.material_index = min(2, len(mats) - 1)
    uv = bm.loops.layers.uv.new('UVMap')
    for f, flip in ((top, 1), (bottom, -1)):
        for l in f.loops:
            l[uv].uv = (0.5 + flip * l.vert.co.x / w, 0.5 + l.vert.co.y / h)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    for x in mats:
        m.materials.append(x)
    return link(bpy.data.objects.new(name, m))


class Ring:
    """A hoop whose radius and thickness are set separately, facing +Z."""
    def __init__(self, mat, name='ring'):
        c = bpy.data.curves.new(name, 'CURVE')
        c.dimensions, c.resolution_u, c.bevel_resolution, c.use_fill_caps = '3D', 40, 5, False
        s = c.splines.new('BEZIER')
        s.bezier_points.add(3)
        s.use_cyclic_u = True
        c.materials.append(mat)
        self.c, self.o = c, link(bpy.data.objects.new(name, c))

    def set(self, r, thick):
        self.o.hide_render = r < 0.01 or thick < 0.001
        self.c.bevel_depth = max(0.0005, thick)
        k = 0.5522847 * r
        for i, b in enumerate(self.c.splines[0].bezier_points):
            a = i * math.pi / 2
            p, d = Vector((math.cos(a), math.sin(a), 0)) * r, Vector((-math.sin(a), math.cos(a), 0)) * k
            b.handle_left_type = b.handle_right_type = 'FREE'
            b.co, b.handle_left, b.handle_right = p, p - d, p + d


def area(name, loc, target, size, power, color='#ffffff', size_y=None, spread=180, visible=False):
    l = bpy.data.lights.new(name, 'AREA')
    l.energy = power
    l.color = lin(color)[:3]
    l.size = size
    if size_y:
        l.shape = 'RECTANGLE'
        l.size_y = size_y
    l.spread = math.radians(spread)
    o = link(bpy.data.objects.new(name, l))
    o.location = loc
    aim(o, target)
    o.visible_camera = visible
    return o


def aim(o, target, roll=0.0):
    d = Vector(target) - Vector(o.location)
    q = d.to_track_quat('-Z', 'Y')
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = q @ Euler((0, 0, roll)).to_quaternion()


def camera(loc, target, lens=50, fstop=None, focus=None, roll=0.0):
    c = bpy.data.cameras.new('Camera')
    c.lens = lens
    c.clip_start = 0.01
    c.clip_end = 5000
    o = link(bpy.data.objects.new('Camera', c))
    bpy.context.scene.camera = o
    o.location = loc
    aim(o, target, roll)
    if fstop:
        c.dof.use_dof = True
        c.dof.aperture_fstop = fstop
        c.dof.focus_distance = (Vector(focus if focus is not None else target) - Vector(loc)).length
        c.dof.aperture_blades = 9
    return o


def image(path, color=True):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return img


def stamp(x):
    """A moment's file name: 0132, or 0132_5000 for halfway to the next."""
    whole = int(x + 1e-6)
    part = round((x - whole) * 10000)
    return f'{whole:04d}' + (f'_{part:04d}' if part else '')


def shoot(path, scale=100, samples=None):
    s = bpy.context.scene
    s.render.resolution_percentage = scale
    if samples:
        s.cycles.samples = samples
    s.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(f'{os.path.basename(path)} {time.time() - t:.1f}s', flush=True)


# ─── Motion ────────────────────────────────────────────────────────────────
def clamp(v, a=0.0, b=1.0):
    return min(b, max(a, v))


def smooth(t):
    t = clamp(t)
    return t * t * t * (t * (t * 6 - 15) + 10)


def seg(t, a, b):
    return smooth((t - a) / (b - a))


def mix(a, b, t):
    if isinstance(a, (int, float)):
        return a + (b - a) * t
    return Vector(a).lerp(Vector(b), t)


def path(keys, t):
    """A smooth curve through (time, value) keys (Catmull-Rom on uneven times)."""
    vec = not isinstance(keys[0][1], (int, float))
    v = [Vector(k[1]) if vec else k[1] for k in keys]
    x = [k[0] for k in keys]
    if t <= x[0]:
        return v[0]
    if t >= x[-1]:
        return v[-1]
    i = max(j for j in range(len(x) - 1) if x[j] <= t)
    def slope(j):
        if j == 0 or j == len(x) - 1:
            return v[0] * 0
        return (v[j + 1] - v[j - 1]) / (x[j + 1] - x[j - 1])
    d = x[i + 1] - x[i]
    u = (t - x[i]) / d
    m0, m1 = slope(i) * d, slope(i + 1) * d
    return v[i] * (2 * u ** 3 - 3 * u ** 2 + 1) + m0 * (u ** 3 - 2 * u ** 2 + u) + v[i + 1] * (-2 * u ** 3 + 3 * u ** 2) + m1 * (u ** 3 - u ** 2)
