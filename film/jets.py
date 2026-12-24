"""The film inside the film: four jets crossing a summer sky, for the wall of
screens in verg.py. python film/jets.py renders it to cache/tex/sky. The jets
are nobody's in particular; the sky is Poly Haven's (CC0)."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
from kit import *

FRAMES = 124
OUT = f'{TEX}/sky'


def jet(paint, glass, dark):
    """Nose toward +X, about 15 long."""
    root = link(bpy.data.objects.new('jet', None))
    bm = bmesh.new()
    prof = [(7.6, 0.02, 0.02), (6.9, 0.20, 0.19), (5.6, 0.44, 0.46), (4.0, 0.62, 0.72), (2.0, 0.78, 0.86), (0, 0.86, 0.84), (-2.5, 0.84, 0.78), (-5.0, 0.72, 0.68), (-6.6, 0.56, 0.56), (-7.2, 0.50, 0.50)]
    rings = [[bm.verts.new((x, math.cos(a) * ry, math.sin(a) * rz - (0.16 if math.sin(a) < 0 and -2 < x < 3.6 else 0) * abs(math.sin(a)))) for a in [2 * math.pi * i / 32 for i in range(32)]] for x, ry, rz in prof]
    for p, q in zip(rings, rings[1:]):
        for i in range(32):
            bm.faces.new((p[i], p[(i + 1) % 32], q[(i + 1) % 32], q[i])).smooth = True
    bm.faces.new(rings[-1])
    m = bpy.data.meshes.new('fuselage')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(m)
    m.materials.append(paint)
    link(bpy.data.objects.new('fuselage', m)).parent = root

    def fin(pts, thick, normal):
        n = Vector(normal).normalized() * thick / 2
        v = [tuple(Vector(p) + n) for p in pts] + [tuple(Vector(p) - n) for p in pts]
        k = len(pts)
        o = mesh('fin', v, [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, i + k, (i + 1) % k + k, (i + 1) % k) for i in range(k)], [paint])
        b = o.modifiers.new('soft', 'BEVEL')
        b.width, b.segments = thick * 0.4, 2
        o.parent = root
    for s in (-1, 1):
        fin([(3.6, s * 0.6, 0.05), (1.2, s * 1.5, 0.05), (-2.2, s * 4.7, 0.02), (-3.7, s * 4.7, 0.02), (-3.6, s * 0.7, 0.05)], 0.16, (0, 0, 1))
        fin([(-4.9, s * 0.5, -0.05), (-6.4, s * 2.6, -0.12), (-7.5, s * 2.6, -0.12), (-7.0, s * 0.5, -0.05)], 0.11, (0, 0, 1))
    fin([(-3.4, 0, 0.6), (-5.9, 0, 3.3), (-7.2, 0, 3.3), (-6.7, 0, 0.5)], 0.13, (0, 1, 0))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(4.0, 0, 0.55))
    c = bpy.context.object
    c.scale = (1.7, 0.42, 0.55)
    c.data.materials.append(glass)
    c.data.shade_smooth()
    c.parent = root
    o = slab('intake', 3.0, 0.9, 0.62, 0.3, 0.1, [dark])
    o.location, o.parent = (1.9, 0, -0.88), root
    bpy.ops.mesh.primitive_cylinder_add(radius=0.42, depth=0.5, location=(-7.3, 0, 0), rotation=(0, math.pi / 2, 0))
    bpy.context.object.data.materials.append(dark)
    bpy.context.object.parent = root
    return root


def trail_material():
    n = Nodes('trail')
    co = n.n('TexCoord').outputs['Object']
    noise = n.n('TexNoise', {'Vector': co, 'Scale': 0.32, 'Detail': 6.0, 'Roughness': 0.62})
    face = n.n('LayerWeight', {'Blend': 0.5}).outputs[1]
    body = n.math('POWER', n.math('SUBTRACT', 1.0, face), 1.3)
    a = n.math('MULTIPLY', body, n.n('MapRange', {'Value': noise.outputs[0], 'From Min': 0.30, 'From Max': 0.62}).outputs[0], clamp=True)
    x = n.n('SeparateXYZ', {0: co}).outputs[2]
    a = n.math('MULTIPLY', a, n.n('MapRange', {'Value': x, 'From Min': -140.0, 'From Max': 120.0, 'To Min': 0.0, 'To Max': 0.95}).outputs[0])
    return n.surface(n.n('MixShader', {0: a, 1: n.n('BsdfTransparent'), 2: n.n('Emission', {'Color': lin('#ffffff'), 'Strength': 1.15})}))


def main():
    s = fresh(1600, 800, 40)
    s.view_settings.view_transform, s.view_settings.look = 'Khronos PBR Neutral', 'None'
    s.cycles.transparent_max_bounces = 16
    w = s.world.node_tree
    env = w.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(f'{TEX}/sky.hdr')
    turn = w.nodes.new('ShaderNodeMapping')
    turn.inputs['Rotation'].default_value = (0, 0, math.radians(200))
    w.links.new(w.nodes.new('ShaderNodeTexCoord').outputs['Generated'], turn.inputs[0])
    w.links.new(turn.outputs[0], env.inputs[0])
    w.links.new(env.outputs[0], w.nodes['Background'].inputs[0])
    w.nodes['Background'].inputs[1].default_value = 0.86
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.angle, sun.color = 4.0, 0.01, (1, 0.95, 0.86)
    so = link(bpy.data.objects.new('sun', sun))
    so.rotation_euler = (math.radians(40), math.radians(30), 0)
    paint = plain('paint', '#8d99a8', 0.42, bump=0.05, bump_scale=1.5, coat=0.2)
    glass = plain('canopy', '#1b2430', 0.06, coat=1.0)
    dark = plain('dark', '#23272d', 0.6)
    trail = trail_material()
    fleet = link(bpy.data.objects.new('fleet', None))
    for x, y in ((0, 0), (-13, 10.5), (-13, -10.5), (-26, 21)):
        j = jet(paint, glass, dark)
        j.location, j.parent = (x, y, 0), fleet
        bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=2.6, radius2=0.42, depth=280, location=(x - 147.5, y, 0), rotation=(0, math.pi / 2, 0))
        c = bpy.context.object
        c.data.materials.append(trail)
        c.data.shade_smooth()
        c.parent = fleet
    camera((0, 0, 0), (0, 100, 34), lens=35)
    os.makedirs(OUT, exist_ok=True)
    # Whole frames first, then the halves and quarters verg.py needs in between.
    for f in sorted((i / 4 for i in range((FRAMES - 1) * 4 + 1)), key=lambda f: (f % 1 > 0, f % 0.5 > 0, f)):
        t = f / (FRAMES - 1)
        # From the lower left, across and away.
        fleet.location = path([(0, (-92, 118, 10)), (0.5, (22, 128, 52)), (1, (175, 160, 104))], t)
        fleet.scale = (1.55,) * 3
        fleet.rotation_euler = (math.radians(38 - 14 * t), math.radians(-18), math.radians(9))
        p = f'{OUT}/{stamp(f)}.png'
        if not os.path.exists(p):
            shoot(p)


if __name__ == '__main__':
    main()
