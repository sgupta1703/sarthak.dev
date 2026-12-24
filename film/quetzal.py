"""Lingua's quetzal as a real small bird: down over a sculpted body, feathered
wings on shoulders that beat, and a long tail that streams behind it. Its
colours and face follow the mascot's drawing. 1 unit is about the bird's
half-width; it looks along -Y with +Z up."""
import math
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from kit import *

GREEN, LIME, TEAL = lin('#2fb488')[:3], lin('#a6ea8e')[:3], lin('#12806f')[:3]
RED, CORAL = lin('#e0202f')[:3], lin('#ff7a55')[:3]


def fbm(p, seed=0, octaves=3):
    """Cheap smooth noise, about -1..1."""
    rng = np.random.default_rng(seed)
    v = np.zeros(len(p))
    a, f = 0.6, 1.0
    for _ in range(octaves):
        d = rng.normal(size=(4, 3))
        d /= np.linalg.norm(d, axis=1)[:, None]
        for k in d:
            v += a / 2.2 * np.sin(p @ k * f * 3.1 + rng.uniform(0, 6.3))
        a *= 0.55
        f *= 2.1
    return v


def body_mesh():
    """Head and body: two soft balls run together."""
    mb = bpy.data.metaballs.new('body')
    mb.resolution = mb.render_resolution = 0.055
    mb.threshold = 0.35
    for co, r, size in [((0, 0.02, 0.78), 1.16, (0.98, 0.94, 0.92)), ((0, 0.10, -0.42), 1.42, (0.98, 0.95, 1.04)), ((0, 0.30, -1.02), 0.9, (0.85, 0.9, 0.7))]:
        e = mb.elements.new(type='ELLIPSOID')
        e.co, e.radius = co, r
        e.size_x, e.size_y, e.size_z = size
    o = link(bpy.data.objects.new('body-soft', mb))
    dg = bpy.context.evaluated_depsgraph_get()
    m = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    m.shade_smooth()
    return m


def body_color(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    wob = fbm(p * 1.4, 5) * 0.09
    lime = np.clip((z - 0.55) / 1.0 + fbm(p * 1.1, 2) * 0.35, 0, 1)[:, None] ** 1.3
    deep = np.clip((y - 0.1) / 1.1 - fbm(p, 3) * 0.3, 0, 1)[:, None]
    c = np.array(GREEN) * (1 - lime) + np.array(LIME) * lime
    c = c * (1 - deep * 0.75) + np.array(TEAL) * deep * 0.75
    # The red breast: below a scalloped neckline, on the front only.
    neck = -0.02 - 0.16 * np.abs(x) ** 2 + 0.05 * np.cos(x * 11) + wob
    front = 0.42 + 0.10 * z + wob
    red = np.clip((neck - z) / 0.06, 0, 1) * np.clip((front - y) / 0.10, 0, 1)
    low = np.clip((-0.12 - z) / 0.8 + fbm(p * 1.2, 7) * 0.3, 0, 1)[:, None]
    r = np.array(RED) * (1 - low) + np.array(CORAL) * low
    c = c * (1 - red[:, None]) + r * red[:, None]
    return np.clip(c * (1 + fbm(p * 5, 9)[:, None] * 0.14), 0, 1)


def hair_material(name, rough=0.42):
    n = Nodes(name)
    a = n.n('Attribute', attribute_name='tint')
    info = n.n('HairInfo')
    v = n.n('MapRange', {'Value': info.outputs['Intercept'], 'To Min': 0.62, 'To Max': 1.12})
    hsv = n.n('HueSaturation', {'Color': a.outputs['Color'], 'Value': v, 'Saturation': 1.08})
    n_ = n.n('BsdfPrincipled', {'Base Color': hsv, 'Roughness': rough, 'Specular IOR Level': 0.35, 'Sheen Weight': 0.25})
    return n.surface(n_)


def hairs(name, roots, normals, colors, length, comb, mat, points=5, radius=0.0058, seed=0, clump=0.35):
    """Down: one curve per root, leaning with `comb`, tips drawn into tufts."""
    rng = np.random.default_rng(seed)
    n = len(roots)
    L = (np.asarray(length) * rng.uniform(0.65, 1.2, n))[:, None]
    lean = comb - normals * np.sum(comb * normals, axis=1)[:, None]
    jit = rng.normal(0, 0.16, (n, 3))
    # Neighbours share a tuft: the tip leans to where the tuft's cell centre is.
    cell = np.floor(roots / 0.13)
    h = np.modf(np.sin(cell @ np.array([12.99, 78.2, 37.7])) * 43758.5)[0]
    tuft = np.stack([np.sin(h * 91.7), np.cos(h * 47.3), np.sin(h * 23.1)], 1) * 0.32
    centre = (cell + 0.5) * 0.13
    pos = np.zeros((n, points, 3))
    for i in range(points):
        t = i / (points - 1)
        d = normals * (1 - 0.62 * t) + lean * (1.15 * t) + (jit + tuft) * t
        pos[:, i] = roots + d * L * t
        pos[:, i] += (centre + normals * L * t - pos[:, i]) * clump * t * t * 0.5
    c = bpy.data.hair_curves.new(name)
    c.add_curves([points] * n)
    c.attributes['position'].data.foreach_set('vector', pos.reshape(-1).astype(np.float32))
    r = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT')
    taper = np.array([1 - (i / (points - 1)) ** 1.6 * 0.88 for i in range(points)])
    r.data.foreach_set('value', (np.tile(taper, n) * np.repeat(rng.uniform(0.75, 1.2, n), points) * radius).astype(np.float32))
    tint = c.attributes.new('tint', 'FLOAT_COLOR', 'CURVE')
    rgba = np.ones((n, 4), np.float32)
    rgba[:, :3] = np.clip(colors * rng.uniform(0.86, 1.14, n)[:, None], 0, 1)
    tint.data.foreach_set('color', rgba.reshape(-1))
    c.materials.append(mat)
    return link(bpy.data.objects.new(name, c))


def sample(m, count, seed=1):
    """Points spread evenly over a mesh, with normals."""
    m.calc_loop_triangles()
    v = np.array([x.co for x in m.vertices])
    vn = np.array([x.normal for x in m.vertices])
    t = np.array([x.vertices[:] for x in m.loop_triangles])
    ar = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1)
    rng = np.random.default_rng(seed)
    f = t[rng.choice(len(t), count, p=ar / ar.sum())]
    a, b = np.sqrt(rng.random(count))[:, None], rng.random(count)[:, None]
    w0, w1, w2 = 1 - a, a * (1 - b), a * b
    nn = vn[f[:, 0]] * w0 + vn[f[:, 1]] * w1 + vn[f[:, 2]] * w2
    return v[f[:, 0]] * w0 + v[f[:, 1]] * w1 + v[f[:, 2]] * w2, nn / np.linalg.norm(nn, axis=1)[:, None]


def feather_material(name, root, tip, edge, sheen='#6fe8ff'):
    """Barbs slanting off a pale shaft, with a little of a real quetzal's shimmer."""
    n = Nodes(name)
    s = n.n('SeparateXYZ', {0: n.n('TexCoord').outputs['UV']})
    u, v = s.outputs[0], s.outputs[1]
    off = n.math('ABSOLUTE', n.math('SUBTRACT', u, 0.5))
    slant = n.math('SUBTRACT', n.math('MULTIPLY', v, 95.0), n.math('MULTIPLY', off, 46.0))
    barb = n.math('ABSOLUTE', n.math('SINE', slant))
    rnd = n.n('ObjectInfo').outputs['Random']
    noise = n.n('TexNoise', {'Vector': n.n('CombineXYZ', {0: n.math('MULTIPLY', off, 5.0), 1: n.math('MULTIPLY', slant, 0.22), 2: n.math('MULTIPLY', rnd, 40.0)}), 'Scale': 1.6, 'Detail': 4.0})
    base = n.n('MixRGB', {'Fac': n.math('ADD', n.math('MULTIPLY', v, 0.9), n.math('MULTIPLY', n.math('SUBTRACT', noise.outputs[0], 0.5), 0.7), clamp=True), 'Color1': lin(root), 'Color2': lin(tip)})
    rim = n.n('MapRange', {'Value': off, 'From Min': 0.26, 'From Max': 0.5, 'To Max': 0.75})
    col = n.n('MixRGB', {'Fac': rim, 'Color1': base, 'Color2': lin(edge)})
    dark = n.n('MapRange', {'Value': barb, 'To Min': 0.62, 'To Max': 1.08})
    hsv = n.n('HueSaturation', {'Color': col, 'Value': dark})
    shaft = n.n('MapRange', {'Value': off, 'From Min': 0.018, 'From Max': 0.034, 'To Min': 1.0, 'To Max': 0.0})
    col = n.n('MixRGB', {'Fac': n.math('MULTIPLY', shaft, 0.7), 'Color1': hsv, 'Color2': lin('#e9f3cf')})
    b = n.n('Bump', {'Strength': 0.55, 'Distance': 0.01, 'Height': n.math('ADD', barb, n.math('MULTIPLY', shaft, 2.0))})
    p = n.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.42, 'Normal': b, 'Sheen Weight': 0.35, 'Sheen Tint': lin(sheen), 'Coat Weight': 0.12, 'Coat Roughness': 0.35})
    # Frayed edges: the outer barbs come apart here and there.
    fray = n.math('GREATER_THAN', n.math('ADD', off, n.math('MULTIPLY', n.math('SUBTRACT', noise.outputs[0], 0.5), 0.34)), 0.488)
    thin = n.n('MixShader', {0: 0.22, 1: p, 2: n.n('BsdfTranslucent', {'Color': col})})
    return n.surface(n.n('MixShader', {0: fray, 1: thin, 2: n.n('BsdfTransparent')}))


def feather_grid(length, width, cup=0.10, bend=0.12, tip=0.55, nu=8, nv=26):
    """Vertices of a flat feather lying along +X, its face up."""
    v, uv = [], []
    for j in range(nv + 1):
        t = j / nv
        w = width * min(1, (t / 0.10) ** 0.6 if t > 0 else 0.0) * (1 - max(0, (t - tip) / (1 - tip)) ** 2.6) ** 0.5 if t < 1 else 0.0
        w = max(w, width * 0.02)
        for i in range(nu + 1):
            s = i / nu * 2 - 1
            v.append((t * length, s * w, -cup * width * s * s * 2 - bend * length * t * t))
            uv.append((i / nu, t))
    f = [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(nv) for i in range(nu)]
    return v, uv, f


def feather_mesh(name, mat, *a, **k):
    v, uv, f = feather_grid(*a, **k)
    m = bpy.data.meshes.new(name)
    m.from_pydata(v, [], f)
    layer = m.uv_layers.new(name='UVMap')
    for l in m.loops:
        layer.data[l.index].uv = uv[l.vertex_index]
    m.materials.append(mat)
    m.shade_smooth()
    return m


def wing(side, mats, parent):
    """Three rows of feathers fanned from a shoulder. `side` is +1 or -1."""
    hub = link(bpy.data.objects.new(f'wing{side}', None))
    hub.parent = parent
    hub.location = (side * 0.80, 0.22, 0.16)
    rng = np.random.default_rng(11)
    rows = [   # count, length, width, spread of angles, how far along the arm, lift, material
        (11, (2.35, 1.35), 0.27, (12, -78), (0.62, 0.0), 0.00, mats['flight']),
        (10, (1.45, 0.95), 0.24, (16, -70), (0.60, 0.0), 0.055, mats['cover']),
        (9, (0.86, 0.62), 0.21, (20, -62), (0.58, 0.02), 0.105, mats['small']),
    ]
    for r, (n, L, w, ang, arm, z, mat) in enumerate(rows):
        for i in range(n):
            t = i / (n - 1)
            a = math.radians(mix(ang[0], ang[1], t ** 0.9) + rng.normal(0, 1.2))
            m = feather_mesh(f'f{r}{i}', mat, mix(L[0], L[1], t) * rng.uniform(0.96, 1.04), w, bend=0.10)
            o = link(bpy.data.objects.new(f'feather{side}{r}{i}', m))
            o.parent = hub
            out = mix(arm[0], arm[1], t)
            # X is outward; the feathers trail toward +Y (behind the bird).
            M = Matrix.Translation((side * out, 0.10 * r - 0.02 + 0.10 * t, z + 0.007 * (n - i))) @ Matrix.Rotation(-a * side if side > 0 else math.pi - (-a), 4, 'Z')
            if side < 0:
                M = Matrix.Translation((-out, 0.10 * r - 0.02 + 0.10 * t, z + 0.007 * (n - i))) @ Matrix.Rotation(math.pi + a, 4, 'Z')
            o.matrix_local = M
    # The arm itself: a downy ridge over the feathers' roots.
    N = 9000
    u = rng.random(N)
    th = rng.uniform(-0.6, math.pi + 0.6, N)
    rad = 0.17 * (1 - 0.55 * u)
    roots = np.stack([side * (u * 0.98 - 0.12), 0.02 + np.cos(th) * rad * -1.0 + 0.05 * u, 0.09 + np.sin(th) * rad * 0.7], 1)
    nn = np.stack([np.zeros(N) + side * 0.15, -np.cos(th), np.sin(th)], 1)
    nn /= np.linalg.norm(nn, axis=1)[:, None]
    mixv = np.clip(u + fbm(roots * 2, 4) * 0.4, 0, 1)[:, None]
    col = np.array(GREEN) * (1 - mixv) + np.array(LIME) * mixv
    comb = np.tile(np.array([side * 0.7, 0.8, -0.1]), (N, 1))
    h = hairs(f'arm{side}', roots, nn, col, np.full(N, 0.17), comb, mats['down'], seed=5)
    h.parent = hub
    return hub


class Tail:
    """Long feathers along a curve that lags behind the bird's movement."""
    def __init__(self, parent, mats):
        self.items = []
        specs = [(5.6, 0.25, 0.00, 0.0, 'tail'), (5.0, 0.23, 0.16, 0.7, 'tail'), (4.6, 0.23, -0.16, -0.6, 'tail'), (2.6, 0.24, 0.24, 1.2, 'cover'), (2.4, 0.24, -0.24, -1.2, 'cover'), (1.7, 0.27, 0.09, 0.4, 'white'), (1.6, 0.27, -0.09, -0.5, 'white')]
        for i, (L, w, x, ph, mat) in enumerate(specs):
            m = feather_mesh(f'tail{i}', mats[mat], L, w, cup=0.16, bend=0.0, tip=0.72, nv=44)
            o = link(bpy.data.objects.new(f'tail{i}', m))
            o.parent = parent
            flat = np.array([v.co for v in m.vertices])
            self.items.append((o, flat, L, x, ph))

    def pose(self, phase=0.0, curl=1.0, sway=0.16, drop=0.55):
        """Rebuild each feather along its curve: back and down, then curling up."""
        for o, flat, L, x0, ph in self.items:
            s = flat[:, 0]
            t = s / L
            n = 90
            ts = np.linspace(0, 1, n)
            pitch = -1.12 + 0.45 * ts + curl * 1.9 * ts ** 2.6 * (L / 5.6) + sway * np.sin(phase - ts * 4.2 + ph * 0.4) * (0.25 + ts)
            yaw = x0 * 1.1 + sway * 1.5 * np.sin(phase * 0.8 - ts * 3.6 + ph) * ts + ph * 0.16 * ts
            ds = L / (n - 1)
            d = np.stack([np.sin(yaw) * np.cos(pitch), np.cos(yaw) * np.cos(pitch), np.sin(pitch)], 1)
            c = np.concatenate([np.zeros((1, 3)), np.cumsum((d[:-1] + d[1:]) / 2 * ds, 0)]) + np.array([x0, 0.62, -0.98 - abs(x0) * 0.2])
            idx = np.clip(t * (n - 1), 0, n - 1)
            pick = lambda arr: np.stack([np.interp(idx, np.arange(n), arr[:, k]) for k in range(3)], 1)
            P, T = pick(c), pick(d)
            T /= np.linalg.norm(T, axis=1)[:, None]
            side = np.cross(T, np.array([0, 0, 1.0]))
            side /= np.linalg.norm(side, axis=1)[:, None]
            up = np.cross(side, T)
            v = P + side * flat[:, 1:2] + up * flat[:, 2:3]
            o.data.vertices.foreach_set('co', v.reshape(-1).astype(np.float32))
            o.data.update()


def build(down=170000, name='quetzal'):
    root = link(bpy.data.objects.new(name, None))
    mats = dict(
        down=hair_material('down'),
        flight=feather_material('flight', '#0f7c70', '#37c49a', '#0b5a5c'),
        cover=feather_material('cover', '#1c9a7c', '#7fdc92', '#17806f'),
        small=feather_material('small', '#2fb488', '#b4f08f', '#2a9f7c'),
        tail=feather_material('tail', '#118a78', '#3fd0a6', '#0c6a78'),
        white=feather_material('white', '#fff4ea', '#ffffff', '#f06a50', '#ffffff'),
    )
    m = body_mesh()
    skin = plain('skin', '#1d3b34', 0.9)
    m.materials.append(skin)
    body = link(bpy.data.objects.new('body', m))
    body.parent = root
    p, nn = sample(m, down)
    col = body_color(p)
    x, y, z = p.T
    # Shorter round the eyes and beak, longest on the crown and chest.
    face = np.exp(-(((np.abs(x) - 0.44) / 0.2) ** 2 + ((z - 0.80) / 0.2) ** 2)) * (y < 0)
    bill = np.exp(-((x / 0.24) ** 2 + ((z - 0.62) / 0.2) ** 2)) * (y < 0)
    length = 0.175 * (1 - 0.72 * np.maximum(face, bill)) * (1 + 0.35 * (z > 1.25)) * (1 + 0.25 * fbm(p * 2, 6))
    comb = np.stack([x * 0.25, np.full(len(p), 0.75) + y * 0.2, np.full(len(p), -0.75)], 1)
    crown = np.clip((z - 1.05) / 0.4, 0, 1)[:, None]
    comb = comb * (1 - crown) + np.stack([x * 0.3, np.full(len(p), 1.0), np.full(len(p), 0.25)], 1) * crown
    hairs('down', p, nn, col, length, comb, mats['down'], seed=2).parent = root
    # The crest: a few long tufts standing up and back.
    rng = np.random.default_rng(8)
    N = 1500
    cx, cy = rng.normal(0, 0.10, N), rng.uniform(-0.28, 0.34, N)
    cz = 1.52 - (cx ** 2 + (cy - 0.02) ** 2) * 0.62
    roots = np.stack([cx, cy, cz], 1)
    up = np.stack([cx * 1.6, cy * 0.5 + 0.2, np.ones(N)], 1)
    up /= np.linalg.norm(up, axis=1)[:, None]
    light = rng.random(N)[:, None] < 0.4
    hairs('crest', roots, up, np.where(light, np.array(LIME), np.array(GREEN) * 0.8), np.full(N, 0.42), np.tile([0.0, 0.8, 0.5], (N, 1)), mats['down'], radius=0.008, seed=3, clump=1.5).parent = root
    # Face.
    eye = plain('eye', '#050505', 0.04, coat=1.0)
    for s in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.138)
        o = bpy.context.object
        o.name = f'eye{s}'
        o.data.materials.append(eye)
        o.data.shade_smooth()
        o.location = (s * 0.455, -0.735, 0.80)
        o.scale = (1, 0.72, 1)
        o.rotation_euler = (0, 0, s * 0.42)
        o.parent = root
    beak = plain('beak', '#ffb03c', 0.32, coat=0.35, bump=0.08, bump_scale=9, **{'Subsurface Weight': 0.25, 'Subsurface Radius': (0.1, 0.05, 0.02)})
    prof = [(0.0, 0.158), (0.07, 0.165), (0.16, 0.140), (0.25, 0.098), (0.32, 0.052), (0.355, 0.016), (0.36, 0.0)]
    for top in (1, 0):
        bm = bmesh.new()
        rings = []
        for d, r in prof:
            k = 1 if top else 0.74
            ring = []
            for i in range(24):
                a = 2 * math.pi * i / 24
                h = math.sin(a)
                ring.append(bm.verts.new((math.cos(a) * r * (0.98 if top else 0.8), -d * (1 if top else 0.72), (h * r * (0.86 if h > 0 else 0.34) if top else h * r * (0.2 if h > 0 else 0.62)) - (0.42 * d * d * 1.6 if top else 0.045 + d * 0.10))))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(24):
                bm.faces.new((a[i], a[(i + 1) % 24], b[(i + 1) % 24], b[i]))
        me = bpy.data.meshes.new('beak')
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(beak)
        me.shade_smooth()
        o = link(bpy.data.objects.new(f'beak{top}', me))
        o.location = (0, -0.90, 0.64)
        o.parent = root
    # Feet, tucked up while it flies.
    feet = []
    for s in (-1, 1):
        f = link(bpy.data.objects.new(f'foot{s}', None))
        f.parent = root
        f.location = (s * 0.36, -0.42, -1.36)
        for a in (-26, 0, 26):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.085)
            o = bpy.context.object
            o.data.materials.append(beak)
            o.data.shade_smooth()
            o.scale = (0.8, 2.0, 0.8)
            o.rotation_euler = (0.25, 0, math.radians(a))
            o.location = (math.sin(math.radians(a)) * 0.13, -0.10, 0)
            o.parent = f
        feet.append(f)
    return dict(root=root, left=wing(-1, mats, root), right=wing(1, mats, root), tail=Tail(root, mats), feet=feet, mats=mats)


def beat(q, a, fold=0.0, sweep=0.0):
    """Wings at angle `a` (radians up from level); fold 1 tucks them in."""
    for hub, s in ((q['right'], 1), (q['left'], -1)):
        hub.rotation_mode = 'XYZ'
        # Folded, the wing swings back and lies down along the side.
        hub.rotation_euler = (mix(0.10, 0.15, fold), mix(-a, 1.38, fold) * s, mix(sweep, 0.62, fold) * s)
        k = mix(1.0, 0.72, fold)
        hub.scale = (k, k, k)
