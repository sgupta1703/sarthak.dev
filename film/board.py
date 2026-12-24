"""The circuit board under the chip: a made-up layout with real parts on it
(Antmicro's open hardware component library, Apache 2.0). Copper is geometry,
not a picture, so it stays sharp however close the camera gets.
Units: 1 = 1 mm. The chip sits at the origin."""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from kit import *

CHIP = 14.0          # the package's side
MIC = Vector((27.5, -16.0))
LANES = 20           # copper lanes that carry the voice to the chip
PITCH = 0.32


def part(name, scale=1.0):
    """One object per library part: origin at its foot, 1 unit = 1 mm."""
    with bpy.data.libraries.load(f'{PARTS}/{name}.blend') as (src, dst):
        dst.objects = list(src.objects)
    o = next(x for x in dst.objects if x and x.type == 'MESH')
    m = o.data.copy()
    m.transform(o.matrix_world)
    xs, ys, zs = zip(*(v.co for v in m.vertices))
    k = scale
    m.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, -min(zs))))
    size = ((max(xs) - min(xs)) * k, (max(ys) - min(ys)) * k, (max(zs) - min(zs)) * k)
    return m, size


class Copper:
    """Collects flat strips, pads and rings into one mesh per material."""
    def __init__(self):
        self.bm = {k: bmesh.new() for k in ('trace', 'gold', 'silk', 'hole')}

    def strip(self, pts, w, kind='trace', z=0.0, h=0.022):
        bm = self.bm[kind]
        pts = [Vector((p[0], p[1])) for p in pts]
        L, R = [], []
        for i, p in enumerate(pts):
            a = (p - pts[i - 1]).normalized() if i else (pts[1] - p).normalized()
            b = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else a
            n = Vector((-(a.y + b.y), a.x + b.x))
            n = n.normalized() if n.length > 1e-6 else Vector((-a.y, a.x))
            k = 1 / max(0.35, n.dot(Vector((-a.y, a.x))))
            L.append(p + n * w / 2 * k)
            R.append(p - n * w / 2 * k)
        e = w * 0.16
        rows = []
        for l, r in zip(L, R):
            d = (r - l).normalized() * e
            rows.append([bm.verts.new((*l, z)), bm.verts.new((*(l + d), z + h)), bm.verts.new((*(r - d), z + h)), bm.verts.new((*r, z))])
        for a, b in zip(rows, rows[1:]):
            for i in range(3):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i])).normal_flip()

    def disc(self, c, r, kind='gold', z=0.0, h=0.03, n=20, inner=0.0):
        bm = self.bm[kind]
        ring = lambda rad, zz: [bm.verts.new((c[0] + rad * math.cos(2 * math.pi * i / n), c[1] + rad * math.sin(2 * math.pi * i / n), zz)) for i in range(n)]
        lo, hi = ring(r, z), ring(r * 0.93, z + h)
        for i in range(n):
            bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        if inner:
            mid = ring(inner, z + h)
            deep = ring(inner, z - 0.2)
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((hi[i], hi[j], mid[j], mid[i]))
                bm.faces.new((mid[i], mid[j], deep[j], deep[i]))
            self.bm['hole'].faces.new([self.bm['hole'].verts.new((v.co.x, v.co.y, z + 0.002)) for v in deep])
        else:
            bm.faces.new(hi)

    def pad(self, c, w, h, rot=0.0, kind='gold', z=0.0, t=0.03, r=None):
        bm = self.bm[kind]
        r = min(w, h) * 0.22 if r is None else r
        ca, sa = math.cos(rot), math.sin(rot)
        at = lambda x, y, zz: bm.verts.new((c[0] + x * ca - y * sa, c[1] + x * sa + y * ca, zz))
        lo = [at(x, y, z) for x, y in rounded(w, h, r, 4)]
        hi = [at(x * 0.97, y * 0.97, z + t) for x, y in rounded(w, h, r, 4)]
        for i in range(len(lo)):
            j = (i + 1) % len(lo)
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bm.faces.new(hi)

    def finish(self, mats):
        for k, bm in self.bm.items():
            m = bpy.data.meshes.new(k)
            bm.to_mesh(m)
            bm.free()
            m.materials.append(mats[k])
            link(bpy.data.objects.new(f'copper-{k}', m))


def chamfer(points, c=1.0):
    """Right-angled corners become 45° ones, the way boards are routed."""
    pts = [Vector(p) for p in points]
    out = [pts[0]]
    for a, b, d in zip(pts, pts[1:], pts[2:]):
        u, v = (a - b), (d - b)
        k = min(c, u.length * 0.49, v.length * 0.49)
        out += [b + u.normalized() * k, b + v.normalized() * k]
    return out + [pts[-1]]


def lanes(points, count, pitch, c=1.0):
    """`count` parallel routes along a path, corners kept parallel."""
    base = [Vector(p) for p in points]
    res = []
    for i in range(count):
        off = (i - (count - 1) / 2) * pitch
        pts = []
        for j, p in enumerate(base):
            a = (p - base[j - 1]).normalized() if j else None
            b = (base[j + 1] - p).normalized() if j < len(base) - 1 else None
            na = Vector((-a.y, a.x)) if a else None
            nb = Vector((-b.y, b.x)) if b else None
            if na is None or nb is None:
                pts.append(p + (na or nb) * off)
            else:
                k = (na + nb)
                k = k / max(0.2, k.dot(na)) if k.length > 1e-5 else na
                pts.append(p + k * off)
        # Outer lanes need a wider chamfer to stay parallel round the bend.
        turn = 0
        if len(base) > 2:
            u, v = base[1] - base[0], base[2] - base[1]
            turn = 1 if u.x * v.y - u.y * v.x > 0 else -1
        res.append(chamfer(pts, max(0.2, c - turn * off * 0.586)))
    return res


def voice_lanes():
    """The bundle from the microphone to the chip. scene code lights these."""
    return lanes([(MIC.x - 0.2, MIC.y + 1.6), (MIC.x - 0.2, -2.2), (CHIP / 2 - 1.0, -2.2)], LANES, PITCH, c=5.2)


def materials():
    def mask(name, color, rough, bump):
        n = Nodes(name)
        co = n.n('TexCoord').outputs['Object']
        fine = n.n('TexNoise', {'Vector': co, 'Scale': 9.0, 'Detail': 4.0, 'Roughness': 0.55})
        dust = n.n('TexNoise', {'Vector': co, 'Scale': 0.35, 'Detail': 7.0, 'Roughness': 0.65})
        r = n.n('MapRange', {'Value': dust.outputs[0], 'From Min': 0.35, 'From Max': 0.7, 'To Min': rough - 0.07, 'To Max': rough + 0.12})
        b = n.n('Bump', {'Strength': bump, 'Distance': 0.012, 'Height': fine.outputs[0]})
        return n.surface(n.n('BsdfPrincipled', {'Base Color': lin(color), 'Roughness': r, 'Normal': b, 'Coat Weight': 0.35, 'Coat Roughness': 0.22, 'Specular IOR Level': 0.5}))
    return dict(
        board=mask('soldermask', '#1250b8', 0.42, 0.25),
        trace=mask('mask over copper', '#2f74de', 0.34, 0.12),
        gold=plain('gold pads', '#e0a24e', 0.24, 1.0, bump=0.15, bump_scale=14, rough_var=0.08),
        silk=plain('silkscreen', '#c9d2e2', 0.7),
        hole=plain('hole', '#020204', 0.9),
    )


def scatter(mesh_, spots, name, z=0.03):
    for i, (x, y, rot) in enumerate(spots):
        o = link(bpy.data.objects.new(f'{name}{i}', mesh_))
        o.location = (x, y, z)
        o.rotation_euler = (0, 0, rot)


def build(seed=7):
    rnd = random.Random(seed)
    mats = materials()
    W, H = 96.0, 72.0
    slab('board', W, H, 1.6, 3.0, 0.08, [mats['board']], z=-0.8)
    cu = Copper()
    P = {
        'c01': part('c-0402-1005metric', 0.62), 'c02': part('c-0402-1005metric'), 'c06': part('c-0603-1608metric'),
        'r01': part('r-0402-1005metric', 0.62), 'r02': part('r-0402-1005metric'), 'l02': part('l-0402-1005metric'),
        'l06': part('l-0603-1608metric'), 'ind': part('l-coilcraft-xel4020', 0.8), 'l08': part('l-0806-2016metric'),
        'xtal': part('xtal-2520'), 'ram': part('fbga-196-153-8x8-5mm-layout14x14-p0-5mm'), 'qfn': part('lfcsp-40-1ep-6x6mm-p0-5mm-ep2-8x2-8mm'),
        'qfn3': part('qfn-16-1ep-3x3mm-p0-5mm'), 'csp': part('dsbga-12-1-39x1-65mm-layout3x4-p0-4mm'), 'ufl': part('coax-conn-u-fl'), 'led': part('led-0402-1005metric-w'),
    }
    taken = []   # (x0, y0, x1, y1) of everything placed

    def free(x, y, w, h, gap=0.18):
        a = (x - w / 2 - gap, y - h / 2 - gap, x + w / 2 + gap, y + h / 2 + gap)
        if abs(x) + w / 2 > W / 2 - 1 or abs(y) + h / 2 > H / 2 - 1:
            return False
        return all(a[2] <= b[0] or a[0] >= b[2] or a[3] <= b[1] or a[1] >= b[3] for b in taken)

    def reserve(x0, y0, x1, y1):
        taken.append((min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))

    placed = {k: [] for k in P}

    def put(kind, x, y, turn=0, force=False, ends=True):
        """turn counts quarter turns. Small parts get their two gold pads."""
        w, h, _ = P[kind][1]
        if turn % 2:
            w, h = h, w
        if not force and not free(x, y, w, h):
            return False
        placed[kind].append((x, y, turn * math.pi / 2 + (0 if not ends else rnd.uniform(-0.02, 0.02))))
        reserve(x - w / 2, y - h / 2, x + w / 2, y + h / 2)
        if ends and kind[0] in 'crl' and kind not in ('csp',):
            L, S, _ = P[kind][1]
            for s in (-1, 1):
                d = s * L * 0.46
                cu.pad((x + (0 if turn % 2 else d), y + (d if turn % 2 else 0)), L * 0.44, S * 1.22, turn * math.pi / 2)
        return True

    # The chip's own ground, and the voice bundle, stay clear.
    k = CHIP / 2
    reserve(-k - 0.5, -k - 0.5, k + 0.5, k + 0.5)
    vl = voice_lanes()
    half = LANES * PITCH / 2 + 0.25
    reserve(k, -2.2 - half, MIC.x + half, -2.2 + half)
    reserve(MIC.x - half, MIC.y, MIC.x + half, -2.2 + half)
    for p in vl:
        cu.strip(p, 0.13)

    # Memory above the chip, on length-matched wiggles.
    put('ram', -4.6, 15.6, force=True, ends=False)
    put('ram', 4.6, 15.6, force=True, ends=False)
    for side in (-1, 1):
        for i in range(15):
            x = side * 4.6 + (i - 7) * 0.5
            y0, y1 = k - 0.4, 11.6
            amp = 0.0 if i % 3 == 0 else 0.11 * (1 + i % 2)
            pts = [(x, y0), (x, y0 + 1.1)]
            y = y0 + 1.1
            while amp and y < y1 - 1.0:
                pts += [(x + amp, y + 0.14), (x + amp, y + 0.34), (x - amp, y + 0.48), (x - amp, y + 0.68)]
                y += 0.68
            pts += [(x, min(y + 0.2, y1 - 0.2)), (x, y1)]
            cu.strip(pts, 0.11)
    reserve(-9, k, 9, 11.4)

    # A ring of decoupling capacitors, two deep, as close to the chip as they go.
    for side in range(4):
        for row in range(3):
            for i in range(17):
                u = (i - 8) * 0.86
                d = k + 1.05 + row * 1.12
                x, y = [(u, d), (d, u), (u, -d), (-d, u)][side]
                if rnd.random() < 0.93:
                    put('c01' if row < 2 else rnd.choice(['c02', 'r01', 'c01']), x, y, 1 if side in (0, 2) else 0)

    # Power: a controller with a block of inductors.
    put('qfn', -18.5, -9.0, force=True, ends=False)
    for i, (x, y) in enumerate([(-24.6, -14.5), (-24.6, -10.4), (-24.6, -6.3), (-24.6, -2.2), (-20.4, -14.9), (-16.2, -14.9), (-12.0, -14.9), (-20.4, -2.9), (-16.2, -2.9)]):
        put('ind', x, y, i % 2)
    put('qfn', 17.5, 13.5, force=True, ends=False)
    put('xtal', 12.6, 9.6, force=True, ends=False)
    put('qfn3', 24.5, 7.0, force=True, ends=False)
    put('qfn3', -15.0, 8.0, force=True, ends=False)
    put('qfn3', 14.0, -13.5, force=True, ends=False)
    put('ram', -20.5, 17.0, 1, force=True, ends=False)
    put('ufl', 31.0, 18.5, force=True, ends=False)
    put('ufl', 25.0, 18.5, force=True, ends=False)
    put('qfn', 2.0, -18.0, force=True, ends=False)
    put('csp', -9.0, -11.4, force=True, ends=False)
    put('csp', 11.0, -17.2, force=True, ends=False)

    # Each chip gets its own little crowd.
    hubs = [(-18.5, -9, 3), (17.5, 13.5, 3), (24.5, 7, 1.6), (-15, 8, 1.6), (14, -13.5, 1.6), (-20.5, 17, 4.3), (2, -18, 3), (-9, -11.4, 0.9), (11, -17.2, 0.9), (-4.6, 15.6, 4.4), (4.6, 15.6, 4.4)]
    for hx, hy, r in hubs:
        for _ in range(170):
            side = rnd.randrange(4)
            d = r + rnd.choice([0.75, 0.75, 1.75, 2.8])
            u = round(rnd.uniform(-r - 1.4, r + 1.4) / 0.82) * 0.82
            x, y = [(hx + u, hy + d), (hx + d, hy + u), (hx + u, hy - d), (hx - d, hy + u)][side]
            put(rnd.choice(['c01', 'c01', 'c02', 'r01', 'r02', 'c02', 'l02', 'c06']), x, y, 1 if side in (0, 2) else 0)

    # Buses between them, in the space that's left.
    def bus(points, n, pitch=0.24, w=0.11):
        for p in lanes(points, n, pitch, c=1.6):
            cu.strip(p, w)
            for e in (p[0], p[-1]):
                cu.disc(e, 0.17, 'gold', inner=0.08, n=14)
        for a, b in zip(points, points[1:]):
            hw = n * pitch / 2 + 0.1
            reserve(min(a[0], b[0]) - hw, min(a[1], b[1]) - hw, max(a[0], b[0]) + hw, max(a[1], b[1]) + hw)
    bus([(-11.4, 3.0), (-30, 3.0), (-30, 24.0)], 14)
    bus([(-11.4, -5.2), (-14.5, -5.2)], 8)
    bus([(-3, -11.6), (-3, -14.4)], 10)
    bus([(5.5, -11.6), (5.5, -23.5), (30, -23.5)], 12)
    bus([(11.6, 4.0), (32, 4.0)], 9)
    bus([(-13, 21.5), (11, 21.5)], 12)
    bus([(-32, -20), (-6, -20), (-6, -30)], 16)
    bus([(35, -30), (35, 28)], 12)

    # The rest: loose groups, test points and stitching vias.
    for _ in range(420):
        x, y = rnd.uniform(-46, 46), rnd.uniform(-34, 34)
        turn = rnd.randrange(2)
        kind = rnd.choice(['c01', 'r01', 'c02', 'r02', 'l02', 'l06', 'c06', 'l08'])
        run = rnd.randrange(2, 7)
        step = P[kind][1][1] * 1.75
        for i in range(run):
            put(kind, x + (0 if turn == 0 else i * step), y + (i * step if turn == 0 else 0), turn)
    for _ in range(900):
        x, y = round(rnd.uniform(-46, 46) / 0.9) * 0.9, round(rnd.uniform(-34, 34) / 0.9) * 0.9
        if free(x, y, 0.4, 0.4, 0.05):
            if rnd.random() < 0.07:
                cu.disc((x, y), 0.42)
            else:
                cu.disc((x, y), 0.2, inner=0.09, n=14)
            reserve(x - 0.2, y - 0.2, x + 0.2, y + 0.2)

    # Short tails from the small parts to a via, so nothing floats alone.
    for kind in ('c02', 'r02', 'l02'):
        for x, y, rot in placed[kind]:
            if rnd.random() < 0.6:
                s = rnd.choice([-1, 1])
                L = P[kind][1][0]
                dx, dy = math.cos(rot) * s, math.sin(rot) * s
                a = (x + dx * L * 0.6, y + dy * L * 0.6)
                b = (a[0] + dx * 0.6, a[1] + dy * 0.6)
                cu.strip([a, b], 0.16)

    # The chip's outline and corner marks in silkscreen.
    for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        q = k + 0.32
        cu.strip([(sx * (q - 1.4), sy * q), (sx * q, sy * q), (sx * q, sy * (q - 1.4))], 0.09, 'silk', h=0.012)
    cu.disc((-k - 0.75, k + 0.1), 0.16, 'silk', h=0.012)
    cu.finish(mats)
    for kind, spots in placed.items():
        scatter(P[kind][0], spots, kind)

    # The microphone: a small gold-rimmed can with a hole in it.
    can = plain('mic can', '#c7a468', 0.3, 1.0, bump=0.12, bump_scale=6, rough_var=0.08)
    mic = slab('mic', 4.0, 3.0, 1.1, 0.35, 0.12, [can], z=0.6)
    mic.location = (*MIC, 0)
    hole = mesh('mic hole', [(MIC.x + 0.9 + 0.32 * math.cos(i * math.pi / 14), MIC.y + 0.32 * math.sin(i * math.pi / 14), 1.153) for i in range(28)], [list(range(28))], [mats['hole']])
    return mats, vl
