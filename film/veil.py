"""How the chip gives way to the wall of screens: python film/veil.py
A picture of verg.py's first frame that says when each part of it shows: what's
between the screens first (black), so they cut the chip up between them, and then
the screens one by one, each its own grey. Written to cache/veil-<shape>.png."""
import os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from kit import *
import verg

SIZE = dict(wide=(960, 540), tall=(432, 864))
for shape, (w, h) in SIZE.items():
    built = verg.build(shape)
    verg.pose(built, 0, 0)
    s = bpy.context.scene
    n = Nodes('turn')
    n.surface(n.n('Emission', {'Color': n.n('Attribute', attribute_name='turn').outputs['Color'], 'Strength': 1.0}))
    black = Nodes('black')
    black.surface(black.n('Emission', {'Color': (0, 0, 0, 1), 'Strength': 0.0}))
    for o in s.collection.objects:
        if o.type != 'MESH':
            continue
        if o.name == 'screens':
            layer = o.data.color_attributes.new('turn', 'FLOAT_COLOR', 'CORNER')
            rnd = random.Random(21)
            for f in o.data.polygons:
                if f.material_index == 1:
                    v = 0.22 + 0.78 * rnd.random()
                    for i in f.loop_indices:
                        layer.data[i].color = (v, v, v, 1)
            o.data.materials[0], o.data.materials[1] = black.m, n.m
        else:
            o.data.materials.clear()
            o.data.materials.append(black.m)
    for o in s.collection.objects:
        if o.type == 'LIGHT':
            o.hide_render = True
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    s.view_settings.view_transform = 'Raw'
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.use_motion_blur = False
    built['cam'].data.dof.use_dof = False
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 0
    s.render.image_settings.color_mode = 'BW'
    shoot(f'{CACHE}/veil-{shape}.png', samples=32)
