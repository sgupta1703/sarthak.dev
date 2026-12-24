"""Renders the film: python film/render.py <scene> <shape> [--rough] [--from N] [--to N] [--samples N] [--scale N] [--out DIR]
   scene: opening | lingua | qualcomm | verg | mil | edgeai | fci, or
          lights (the opening's first moment, one light at a time)
   shape: wide (1920x1080) | tall (864x1728, for phones)
Where things move fast there are extra frames between the whole ones: cuts.json
says into how many parts each gap is cut (cuts.py works that out).
--rough renders the moment halfway between every two frames instead, small and
quick, and with it how far everything in it has come since the frame before and
has to go to the next: flow.py's raw material.
Frames already on disk are skipped, so a run can stop and carry on."""
import argparse, json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from kit import *

STEP = dict(wide=1, tall=2)     # phones get every other frame


def gaps(scene, shape, frames):
    """Every gap between two frames of the film: where it starts, how long it is."""
    step = STEP[shape]
    starts = range(0, frames - step, step)
    cuts = json.load(open(f'{ROOT}/cuts.json')).get(shape, {}).get(scene) if os.path.exists(f'{ROOT}/cuts.json') else None
    cuts = cuts or '1' * len(starts)
    assert len(cuts) == len(starts), f'cuts.json has {len(cuts)} gaps for {scene} {shape}, not {len(starts)}'
    return [(a + step * i / int(n), step / int(n)) for a, n in zip(starts, cuts) for i in range(int(n))]


def main():
    a = argparse.ArgumentParser()
    a.add_argument('scene')
    a.add_argument('shape')
    a.add_argument('--rough', action='store_true')
    a.add_argument('--at', help='only these moments, or start:length gaps with --rough, comma separated')
    a.add_argument('--from', dest='first', type=float, default=0)
    a.add_argument('--to', type=float, default=10 ** 6)
    a.add_argument('--samples', type=int, default=0)
    a.add_argument('--scale', type=int, default=0)
    a.add_argument('--out', default='')
    a = a.parse_args()
    samples = a.samples or (12 if a.rough else 40)
    scale = a.scale or (50 if a.rough else 100)

    film = __import__('opening' if a.scene == 'lights' else a.scene)
    w = film.build(a.shape)
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = (1920, 1080) if a.shape == 'wide' else (864, 1728)
    s.render.resolution_percentage = scale
    s.cycles.samples = samples
    out = os.path.abspath(f"{a.out or CACHE + ('/rough' if a.rough else '/frames')}/{a.scene}-{a.shape}").replace('\\', '/')
    os.makedirs(out, exist_ok=True)
    if a.scene == 'lights':
        lights(film, w, out, max(a.samples, 160), scale)
        return
    if a.scene == 'opening':
        film.keys(w)

    N = film.FRAMES
    # No motion blur: the page draws the moments in between, so nothing jumps,
    # and what's smeared in a frame stays smeared however slowly it's scrolled.
    s.render.use_motion_blur = False
    moving = [o for o in s.collection.objects if o.type in ('EMPTY', 'CAMERA') or o.name == 'lid' or o.get('moves')]

    def pose(x):
        x = clamp(x, 0, N - 1)
        film.pose(w, x / (N - 1), a.shape if a.scene == 'qualcomm' else x)
        bpy.context.view_layer.update()

    if hasattr(film, 'corners') and not a.rough:
        # Where the page has to write: a card's four corners on the picture, each whole frame.
        seen = []
        for x in range(0, N, STEP[a.shape]):
            pose(x)
            spots = [world_to_camera_view(s, w['cam'], p) for p in film.corners(w)]
            seen.append([round(v, 5) for p in spots for v in (p.x, 1 - p.y)])
        json.dump(seen, open(f'{out}/corners.json', 'w'))
    if a.at and a.rough:
        jobs = [(x + g / 2, g / 2) for x, g in (map(float, j.split(':')) for j in a.at.split(','))]
    elif a.at:
        jobs = [(float(x), 0) for x in a.at.split(',')]
    else:
        cut = gaps(a.scene, a.shape, N)
        jobs = [(x + g / 2, g / 2) for x, g in cut] if a.rough else [(x, 0) for x in [g[0] for g in cut] + [sum(cut[-1])]]
    start = time.time()
    done = 0
    for x, reach in jobs:
        name = f'{out}/{stamp(x)}'
        if not a.first <= x <= a.to or os.path.exists(f'{name}.png'):
            continue
        if a.rough:
            halfway(s, moving, pose, x, reach, name)
        else:
            pose(x)
            shoot(f'{name}.png', scale)
        done += 1
    print(f'{a.scene} {a.shape}: {done} in {time.time() - start:.0f}s', flush=True)


def halfway(s, moving, pose, x, reach, name):
    """A small picture of moment `x`, and for each of its pixels how far it was
    `reach` earlier and will be later (Blender's own record, so it's exact for
    whatever moves as a whole; flow.py looks at the pictures for the rest)."""
    import OpenEXR
    seen = []
    modes = [o.rotation_mode for o in moving]
    for k in (-1, 1, 0):
        pose(x + k * reach)
        seen.append((k, [o.matrix_basis.decompose() for o in moving]))
    seen.sort(key=lambda p: p[0])
    for i, o in enumerate(moving):
        o.animation_data_clear()
        at = [p[1][i] for p in seen]
        if all((m[0] - at[0][0]).length < 1e-6 and abs(m[1].dot(at[0][1])) > 1 - 1e-10 and (m[2] - at[0][2]).length < 1e-6 for m in at):
            continue
        o.rotation_mode = 'QUATERNION'
        last = None
        for (k, _), (loc, rot, size) in zip(seen, at):
            if last is not None and rot.dot(last) < 0:
                rot = -rot
            last = rot
            o.location, o.rotation_quaternion, o.scale = loc, rot, size
            for ch in ('location', 'rotation_quaternion', 'scale'):
                o.keyframe_insert(ch, frame=k + 1)
    s.frame_set(1)
    s.view_layers[0].use_pass_vector = True
    kind = s.render.image_settings
    kind.media_type, kind.file_format, kind.color_depth = 'MULTI_LAYER_IMAGE', 'OPEN_EXR_MULTILAYER', '16'
    s.render.filepath = f'{name}.exr'
    bpy.ops.render.render(write_still=True)
    for part in OpenEXR.File(f'{name}.exr', separate_channels=True).parts:
        ch = {k.split('.')[-1]: v for k, v in part.channels.items() if '.Vector.' in k}
        if ch:
            x0, y0, x1, y1 = (ch[k].pixels for k in 'XYZW')
            # Blender counts up from the bottom, pictures down from the top.
            np.save(f'{name}.npy', np.dstack([x0, -y0, -x1, y1]).astype(np.float16))
    os.remove(f'{name}.exr')
    # Back to how the scene had them, or the next pose is only half heard.
    for o, mode in zip(moving, modes):
        o.animation_data_clear()
        o.rotation_mode = mode
    kind.media_type, kind.file_format, kind.color_depth = 'IMAGE', 'PNG', '8'
    bpy.data.images['Render Result'].save_render(f'{name}.png')


def lights(film, w, out, samples, scale):
    """Raw light, one lamp at a time, for the page to add up itself."""
    s = bpy.context.scene
    film.keys(w)
    film.pose(w, 0, 0)
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format = 'OPEN_EXR'
    s.render.image_settings.color_depth = '16'
    s.cycles.samples = samples
    lamps = dict(enumerate(w['keys']))
    for i in range(len(lamps) + 1):
        for k, l in lamps.items():
            l.hide_render = k != i
            l.data.energy = film.POWER
        # The last one is everything that doesn't move.
        for n, l in w['lights'].items():
            l.data.energy = w['power'][n] if i == len(lamps) else 0
        s.world.node_tree.nodes['Background'].inputs[1].default_value = film.AMBIENT if i == len(lamps) else 0
        shoot(f'{out}/{i:02d}.exr', scale)
    print('done', flush=True)


if __name__ == '__main__':
    main()
