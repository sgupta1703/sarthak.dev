"""Lingua: its quetzal flies in over your shoulder, weaves through cards of the
real product and stops by the name. On its way out it sets one card spinning,
and the back of that card is a chip."""
import json, math
import bpy
from mathutils import Vector, Matrix, Euler, Quaternion
from kit import *
import quetzal

FRAMES = 132
WALL = 11.0      # how far back the wall is
NEAR = 0.5       # the chip ends this much closer (and smaller) than in its own scene
U = 0.034        # one CSS pixel of a card, in this scene's units
CARDS = dict(    # corner radius in CSS px, face colour
    recorder=(20, '#c4b5fd'), call=(20, '#1c1f26'), rubric=(18, '#ffffff'), reading=(16, '#ffadad'),
    writing=(14, '#b2f2bb'), listening=(16, '#fdba74'), quiz=(14, '#ffd966'),
)
# Where each card hangs: x, y (away from us), z, tilt (x, y, z in degrees), size.
HANG = dict(
    wide=dict(
        recorder=(-9.0, 0.0, 5.5, (4, -5, 16), 0.95), rubric=(10.8, 2.0, 5.7, (3, 5, -15), 0.95), reading=(-12.4, -4.4, 0.6, (-4, 6, 24), 0.9),
        writing=(3.4, 2.0, 6.5, (6, -7, -4), 1.0), listening=(5.0, 1.5, -5.7, (-8, 4, -5), 0.95), quiz=(-1.8, 9.0, 8.4, (6, 4, 5), 0.92), call=(11.0, -3.6, -3.4, (-3, -5, -18), 1.0)),
    tall=dict(
        recorder=(-3.0, 1.0, 9.6, (4, -6, 12), 0.95), rubric=(3.4, 3.0, 7.6, (3, 6, -13), 0.95), reading=(-3.6, -2.4, -3.6, (-4, 6, 16), 0.95),
        writing=(3.6, 1.0, 12.0, (6, -7, -8), 1.0), listening=(-2.9, 2.5, 13.2, (8, -4, 8), 0.95), quiz=(-3.6, 5.5, 5.7, (6, 4, 8), 0.9), call=(3.0, -4.2, -4.4, (-3, -5, -14), 0.92)),
)


def card_material(key, back=None):
    n = Nodes(f'card {key}')
    uv = n.n('TexCoord').outputs['UV']
    co = n.n('TexCoord').outputs['Object']
    face = n.n('TexImage', {'Vector': uv}, image=image(f'{TEX}/card_{key}.png'), extension='EXTEND')
    grain = n.n('TexNoise', {'Vector': co, 'Scale': 22.0, 'Detail': 5.0})
    b = n.n('Bump', {'Strength': 0.10, 'Distance': 0.02, 'Height': grain.outputs[0]})
    r = n.n('MapRange', {'Value': grain.outputs[0], 'To Min': 0.34, 'To Max': 0.5})
    dark = 1.0 if key == 'call' else 0.0
    return n.surface(n.n('BsdfPrincipled', {'Base Color': face, 'Roughness': r, 'Normal': b, 'Coat Weight': 0.25, 'Coat Roughness': 0.25, 'Emission Color': face, 'Emission Strength': 0.5 * dark}))


def letters(shape):
    """The wordmark as real letters: sky-blue faces on deep ink sides."""
    font = bpy.data.fonts.load(f'{ROOT}/fonts/Figtree-Black.ttf')
    face = plain('letter face', '#fff8ec', 0.5, bump=0.12, bump_scale=9)
    side = plain('letter side', '#3f9cea', 0.5)
    size = 6.3 if shape == 'wide' else 3.9
    objs, x = [], 0.0
    for ch in 'LINGUA':
        cu = bpy.data.curves.new(ch, 'FONT')
        cu.body, cu.font, cu.size = ch, font, size
        cu.extrude, cu.bevel_depth, cu.bevel_resolution = size * 0.085, size * 0.011, 3
        cu.materials.append(side)
        o = link(bpy.data.objects.new(f'letter {ch}', cu))
        bpy.context.view_layer.update()
        m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        m.materials.clear()
        m.materials.append(side)
        m.materials.append(face)
        for f in m.polygons:
            f.material_index = 1 if f.normal.z > 0.9 else 0
        o = link(bpy.data.objects.new(f'letter {ch}', m))
        xs = [v.co.x for v in m.vertices]
        m.transform(Matrix.Translation((-min(xs), 0, 0)))
        o.location.x = x
        x += max(xs) - min(xs) + size * 0.055
        objs.append(o)
    total = x - size * 0.055
    word = link(bpy.data.objects.new('word', None))
    for o in objs:
        o.location.x -= total / 2
        o.location.y = -size * 0.36
        o.parent = word
    word.rotation_euler = (math.pi / 2, 0, 0)
    word.location = (0, 6.5, 0.9)
    return word


def build(shape='wide'):
    s = fresh(samples=128)
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.view_settings.look = 'None'
    q = quetzal.build()
    word = letters(shape)
    sizes = json.load(open(f'{TEX}/cards.json'))
    ink = plain('card edge', '#232326', 0.42, coat=0.25)
    cards = {}
    for key, (r, _) in CARDS.items():
        w, h = sizes[key]
        o = slab(f'card {key}', w * U, h * U, 0.42, r * U, 0.05, [ink, card_material(key), ink])
        pivot = link(bpy.data.objects.new(f'pivot {key}', None))
        o.parent = pivot
        o.rotation_euler = (math.pi / 2, 0, 0)
        cards[key] = (pivot, o)
    # The chip that turns out to be on the back of the call card.
    from qualcomm import lid_material
    lid = slab('back of the card', 14, 14, 0.95, 0.5, 0.07, [lid_material()])
    lid.parent = cards['call'][0]
    # The opening's plaster wall again, painted Lingua's orange.
    from opening import wall_material
    mesh('wall', [(-70, WALL, -45), (70, WALL, -45), (70, WALL, 45), (-70, WALL, 45)], [(0, 1, 2, 3)], [wall_material(('#f5862f', '#ff9a4a'))])
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin('#ffe9d8'), 0.85
    lights = dict(
        sun=area('sun', (-24, -20, 26), (1, 6, 0), 7, 21000, '#ffe6c6'),
        rim=area('rim', (26, -4, 12), (4, 0, 1), 9, 3600, '#cfe6ff'),
        face=area('face', (4, -36, -4), (1, 0, 1), 14, 2600, '#fff4e8'),
    )
    cam = camera((0, -30, 1), (0, 0, 1), lens=50, fstop=0.5)
    return dict(q=q, word=word, cards=cards, lid=lid, lights=lights, power={k: l.data.energy for k, l in lights.items()}, cam=cam, shape=shape)


FLY = dict(
    wide=[
        (-0.02, (-12.9, -34.2, -2.35)), (0.05, (-12.2, -29.5, -0.6)), (0.13, (-10.2, -17.0, 3.2)), (0.23, (-7.2, -4.0, 2.9)), (0.33, (0.5, 2.0, 4.6)), (0.42, (7.2, -0.4, 3.6)),
        (0.50, (10.0, -4.6, 1.9)), (0.58, (9.4, -6.4, 0.5)), (0.66, (9.1, -6.6, 0.5)), (0.73, (9.7, -7.0, 0.1)), (0.80, (11.8, -7.4, -1.0)), (0.90, (19.0, -11.0, 4.0)), (1.0, (30, -14, 9))],
    tall=[
        (-0.02, (-10.5, -43.6, -3.2)), (0.05, (-9.4, -38.0, -1.2)), (0.13, (-6.0, -20.0, 3.6)), (0.23, (-3.6, -4.0, 3.4)), (0.33, (0.2, 2.0, 4.6)), (0.42, (3.4, -0.4, 3.0)),
        (0.50, (4.0, -4.6, 4.2)), (0.58, (3.0, -6.4, 3.7)), (0.66, (2.8, -6.6, 3.6)), (0.73, (3.4, -7.0, 1.6)), (0.80, (5.4, -7.4, -2.6)), (0.90, (12.0, -11.0, 1.0)), (1.0, (20, -14, 6))],
)
CAM = dict(
    wide=[(0.0, (-13.5, -36.5, -2.6), (-1.4, 0, 0.1), 50), (0.30, (-8.5, -33.5, -3.6), (-0.4, 0, -0.5), 50), (0.62, (4.5, -32.5, -4.0), (0.6, 0, -1.0), 50), (0.76, (8.0, -31.0, -3.2), (2.2, 0, -1.1), 50), (1.0, None, None, 50)],
    tall=[(0.0, (-11, -46, -3.4), (0, 0, -1.9), 46), (0.30, (-7, -41, -4.6), (0, 0, -2.4), 46), (0.62, (3.6, -39, -4.9), (0, 0, -2.9), 46), (0.76, (5.5, -38, -4.2), (0.6, 0, -3.1), 46), (1.0, None, None, 46)],
)
# What the bird is doing: how far it leans into its flight, and where it looks.
LEAN = [(0, 40), (0.08, 62), (0.22, 58), (0.36, 48), (0.48, 34), (0.57, 8), (0.67, 4), (0.75, 40), (0.85, 60), (1, 60)]


def end_pose(shape):
    """The chip as the next scene finds it: its place relative to the camera."""
    import qualcomm as Q
    k = Q.CAM[shape][0]
    loc, look = Vector(k[1]), Vector(k[2])
    view = Matrix.Translation(loc) @ (look - loc).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
    return view.inverted() @ Q.fall(0) @ Matrix.Translation((0, 0, Q.TOP - 0.475)), float(k[3])


def pose(w, t, frame):
    shape = w['shape']
    q = w['q']
    P = lambda u: path(FLY[shape], u)
    here = P(t)
    v = (P(min(1, t + 0.012)) - P(max(-0.02, t - 0.012)))
    a = (P(min(1, t + 0.03)) - here * 2 + P(max(-0.02, t - 0.03)))
    # Yaw: along the flight, except by the name, where it turns to face us.
    head = math.atan2(v.x, -v.y)
    hello = seg(t, 0.47, 0.58) * (1 - seg(t, 0.68, 0.75))
    face = -0.16 if shape == 'wide' else 0.0
    d = (face - head + math.pi) % (2 * math.pi) - math.pi
    yaw = head + d * hello
    lean = math.radians(path(LEAN, t))
    bank = clamp(a.cross(Vector((0, 0, 1))).dot(v.normalized()) * -0.55, -0.75, 0.75) * (1 - hello)
    root = q['root']
    root.location = here + Vector((0, 0, 0.16 * math.sin(frame * 0.52) * (0.4 + hello)))
    root.rotation_mode = 'QUATERNION'
    root.rotation_quaternion = Euler((0, 0, yaw)).to_quaternion() @ Euler((lean, 0, 0)).to_quaternion() @ Euler((0, bank, 0)).to_quaternion()
    root.scale = (1.12,) * 3 if shape == 'wide' else (0.98,) * 3
    # A beat every eleven frames; between beats, on the glide in, wings held out.
    beat = math.sin(frame * 2 * math.pi / 11)
    glide = seg(t, 0.02, 0.10) * (1 - seg(t, 0.20, 0.27)) * 0.75
    quetzal.beat(q, mix(0.22 + 0.72 * beat, 0.16, glide), 0, mix(-0.10, 0.10, (1 + math.cos(frame * 2 * math.pi / 11)) / 2))
    for hub in (q['left'], q['right']):
        hub.rotation_euler.x += 0.55 * hello + 0.15
    q['tail'].pose(phase=frame * 0.30, curl=mix(0.55, 1.0, hello), sway=0.17)
    # Cards hang still until the bird goes by, then rock in its wake.
    for key, (pivot, o) in w['cards'].items():
        x, y, z, tilt, k = HANG[shape][key]
        push = 0
        for i in range(1, 60):
            u = t - i / FRAMES
            if u < -0.02:
                break
            near = math.exp(-((P(u) - Vector((x, y, z))).length / 3.6) ** 2)
            push += near * math.exp(-i / 17) * math.sin(i * 0.36) * 0.085
        drift = frame * 0.045 + len(key) * 1.7
        pivot.location = (x, y + push * 1.2, z + 0.16 * math.sin(drift))
        rx, ry, rz = (math.radians(d) for d in tilt)
        pivot.rotation_mode = 'XYZ'
        pivot.rotation_euler = (rx + push * 0.9 + 0.02 * math.sin(drift * 1.3), ry + push * 0.7, rz - push * 1.5 + 0.03 * math.sin(drift * 0.8))
        pivot.scale = (k,) * 3
        o.hide_render = False
    # Camera, and the last card.
    keys = CAM[shape]
    a0 = [(k[0], k[1]) for k in keys[:-1]]
    b0 = [(k[0], k[2]) for k in keys[:-1]]
    loc, look = path(a0, t), path(b0, t)
    cam = w['cam']
    cam.location = loc
    aim(cam, look)
    cam.data.lens = keys[0][3]
    rel, lens = end_pose(shape)
    call, front = w['cards']['call']
    spin = seg(t, 0.765, 1.0)
    w['lid'].hide_render = True
    if t > 0.765:
        M0 = Matrix.LocRotScale(call.location, call.rotation_euler, call.scale)
        view = Matrix.Translation(loc) @ cam.rotation_quaternion.to_matrix().to_4x4()
        # In the end it sits where the chip will be, seen by the same lens.
        # The two scenes' lenses differ; size makes up for it.
        zoom = lens / cam.data.lens
        at = rel.to_translation() * NEAR
        M1 = view @ Matrix.Translation((at.x * zoom, at.y * zoom, at.z)) @ rel.to_3x3().to_4x4() @ Matrix.Rotation(-math.pi / 2, 4, 'X')
        l0, r0, s0 = M0.decompose()
        l1, r1, s1 = M1.decompose()
        # Half a turn about its own upright axis; the chip is on the far side.
        flip = seg(t, 0.765, 0.955)
        call.rotation_mode = 'QUATERNION'
        call.location = l0.lerp(l1, seg(t, 0.765, 1.0)) + view.to_3x3() @ Vector((0, 0, 1.2 * math.sin(math.pi * spin)))
        # Before the edge passes us the card shows; after it, the chip.
        shown = flip < 0.5
        front.hide_render = not shown
        w['lid'].hide_render = shown
        if shown:
            call.rotation_quaternion = r0.slerp(r1, spin) @ Quaternion((0, 0, 1), math.pi * flip)
            call.scale = (s0.x + spin * 0.4,) * 3
        else:
            call.rotation_quaternion = r0.slerp(r1, spin) @ Quaternion((0, 0, 1), math.pi * flip - math.pi)
            call.scale = (mix(0.36 * (s0.x + 0.4), NEAR * zoom, seg(t, 0.86, 1.0)),) * 3
        w['lid'].rotation_euler = (math.pi / 2, 0, 0)
    # Focus follows the bird, then the name and the bird, then the card.
    fwd = cam.rotation_quaternion @ Vector((0, 0, -1))
    near = max(1.2, (here - loc).dot(fwd))
    card = max(4.0, (Vector(call.location) - loc).dot(fwd))
    want = mix(mix(near, near + 2.0, hello), card, seg(t, 0.74, 0.82))
    cam.data.dof.focus_distance = want
    cam.data.dof.aperture_fstop = mix(mix(mix(4.0, 0.9, seg(t, 0.02, 0.12)), 1.3, seg(t, 0.2, 0.5)), 2.8, seg(t, 0.8, 1.0))
