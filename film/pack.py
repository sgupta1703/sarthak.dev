"""Turns raw frames into what the page downloads: python film/pack.py [wide|tall ...]
Each scene becomes a short video in a few versions, so every device gets one it
can play smoothly: full size in AV1 for computers that have it, full size in
H.264 for everyone else, and a small one for slow connections and slow machines. With each goes the
motion between its frames (flow.py). The extra frames, where things move fast
(cuts.py), are a second file with its own motion: the page fetches it after the
first and does without if it has to, so the small version has none.
They're not ordinary video files, because the page doesn't play them, it looks
frames up: a file is the header's length (4 bytes, little-endian), a JSON header
{codec, size, frames: [bytes, ...], gop} and then the frames end to end. Every
`gop`th frame stands alone, so any frame is at most gop - 1 frames of decoding away.
Needs an NVIDIA GPU that encodes AV1 (RTX 40 or later)."""
import glob, hashlib, io, json, os, struct, subprocess, sys, threading
from concurrent.futures import ThreadPoolExecutor
import imageio_ffmpeg
import numpy as np
from PIL import Image
from flow import cuts, gaps, stamp, STEP

ROOT = os.path.dirname(os.path.abspath(__file__)).replace('\\', '/')
FRAMES = os.environ.get('FILM_FRAMES', f'{ROOT}/cache/frames')
ENC = f'{ROOT}/cache/enc'
OUT = f'{ROOT}/../public/film'
SCENES = ('opening', 'lingua', 'qualcomm', 'verg', 'mil', 'edgeai', 'fci')
GOP = dict(wide=12, tall=8)
CUT_GOP = 8                     # the extra frames' own
AV1 = dict(opening=36, lingua=37, qualcomm=39, verg=42, mil=38, edgeai=38, fci=40)       # quality: lower is better and bigger
H264 = dict(opening=22, lingua=23, qualcomm=25, verg=28, mil=24, edgeai=24, fci=26)
SMALL = dict(wide=(1280, 720), tall=(576, 1152))
# (name, encoder, size). Phones all have H.264 in hardware, so theirs is only that.
VERSIONS = dict(wide=[('av1', 'av1', None), ('h264', 'h264', None), ('small', 'h264', SMALL['wide'])], tall=[('h264', 'h264', None), ('small', 'h264', SMALL['tall'])])
CARD_UP = 106                   # the wide frame of fci.py by which its last card is out of the drawer
MOTION = 27                     # the motion maps' quality (H.264)
GAMMA = 3.0                     # how the raw light is squeezed into 8 bits (player.js undoes it)
# One picture per scene for when there's no film to show: its caption's moment.
STILLS = dict(opening=0.0, lingua=0.6, qualcomm=0.32, verg=0.53, mil=0.52, edgeai=0.66, fci=0.55)
BT709 = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']


def ffmpeg(paths, args, out):
    """Frames in (by list, so every other one works too), one stream out."""
    names = f'{out}.txt'
    open(names, 'w').write(''.join(f"file '{p}'\nduration 0.0333333\n" for p in paths))
    run = [imageio_ffmpeg.get_ffmpeg_exe(), '-hide_banner', '-loglevel', 'error', '-y', '-r', '30', '-f', 'concat', '-safe', '0', '-i', names, '-fps_mode', 'passthrough', *args, *BT709, out]
    subprocess.run(run, check=True)


def scaled(size):
    return f'scale={size[0]}:{size[1]}:flags=lanczos:out_color_matrix=bt709:out_range=tv' if size else 'scale=out_color_matrix=bt709:out_range=tv'


def av1(paths, q, gop, size=None):
    # Eight bits, not ten: built-in graphics take those in nearly twice as fast,
    # and the grain player.js adds hides the difference.
    f = f'{ENC}/{threading.get_ident()}.ivf'
    ffmpeg(paths, ['-vf', f'{scaled(size)},format=nv12', '-c:v', 'av1_nvenc', '-preset', 'p7', '-tune', 'hq', '-rc', 'vbr', '-cq', str(q), '-b:v', '0', '-g', str(gop), '-forced-idr', '1', '-bf', '0', '-spatial-aq', '1', '-f', 'ivf'], f)
    data, at, out = open(f, 'rb').read(), 32, []
    while at < len(data):
        n = struct.unpack('<I', data[at:at + 4])[0]
        out.append(data[at + 12:at + 12 + n])
        at += 12 + n
    return 'av01.0.09M.08', out


def h264(paths, q, gop, size=None):
    f = f'{ENC}/{threading.get_ident()}.h264'
    ffmpeg(paths, ['-vf', f'{scaled(size)},format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(q), '-bf', '0', '-g', str(gop), '-keyint_min', str(gop), '-sc_threshold', '0', '-x264-params', 'aud=1:repeat-headers=1', '-profile:v', 'high', '-level', '4.2', '-f', 'h264'], f)
    return 'avc1.64002A', split(open(f, 'rb').read())


def split(data):
    """An H.264 stream, frame by frame."""
    mark = b'\x00\x00\x00\x01\x09'
    cuts = []
    i = data.find(mark)
    while i >= 0:
        cuts.append(i)
        i = data.find(mark, i + 5)
    return [data[a:b] for a, b in zip(cuts, cuts[1:] + [len(data)])]


def write(name, head, chunks):
    head = json.dumps(head, separators=(',', ':')).encode()
    data = struct.pack('<I', len(head)) + head + b''.join(chunks)
    file = f'{name}.{hashlib.sha1(data).hexdigest()[:8]}.bin'
    open(f'{OUT}/{file}', 'wb').write(data)
    return dict(file=file, bytes=len(data))


def lights(shape):
    """The opening's lamps, one picture each, still as raw light."""
    import bpy
    raw = []
    for p in sorted(glob.glob(f'{FRAMES}/lights-{shape}/*.exr')):
        img = bpy.data.images.load(p)
        w, h = img.size
        a = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(a)
        raw.append(a.reshape(h, w, 4)[::-1, :, :3])
        bpy.data.images.remove(img)
    top = round(max(float(np.percentile(a, 99.98)) for a in raw), 3)
    chunks = []
    for a in raw:
        v = np.clip(a / top, 0, 1) ** (1 / GAMMA)
        im = Image.fromarray((v * 255 + 0.5).astype('uint8')).resize((1600, 900) if shape == 'wide' else (720, 1440), Image.LANCZOS)
        b = io.BytesIO()
        im.save(b, 'AVIF', quality=58, speed=5)
        # Browsers without AVIF get this set as WebP: bigger, same light.
        c = io.BytesIO()
        im.save(c, 'WEBP', quality=80, method=5)
        chunks.append((b.getvalue(), c.getvalue()))
    kinds = {}
    for i, kind in enumerate(('avif', 'webp')):
        pics = [c[i] for c in chunks]
        kinds[kind] = write(f'{shape}-lights-{kind}', dict(frames=[len(p) for p in pics]), pics)
    return dict(kinds, count=len(raw), range=top)


def sweep(f):
    """What most of a map has in common, usually the camera's own move: each of
    across and down as a curve, c0 + c1 x + c2 y + c3 xx + c4 xy + c5 yy."""
    h, w = f.shape[:2]
    y, x = [v.ravel() for v in np.mgrid[2:h:5, 2:w:5]]
    X, Y = (x + 0.5) / w, (y + 0.5) / h
    A = np.stack([np.ones_like(X), X, Y, X * X, X * Y, Y * Y], 1)
    out = []
    for k in (0, 1):
        v = f[y, x, k].astype(np.float64)
        c = np.array([np.median(v), 0, 0, 0, 0, 0])
        # Again and again, each time minding less whatever goes its own way.
        for loose in (0.02, 0.01, 0.005, 0.003, 0.002, 0.001, 0.001, 0.001):
            sure = 1 / (1 + ((v - A @ c) / loose) ** 2)
            c = np.linalg.lstsq(A * sure[:, None], v * sure, rcond=None)[0]
        # Only if it's of use: a picture standing still has none.
        out.append(c if np.median(np.abs(v - A @ c)) < np.median(np.abs(v)) else c * 0)
    return np.round(np.array(out), 6)


def swept(c, h, w):
    y, x = np.mgrid[0:h, 0:w]
    X, Y = (x + 0.5) / w, (y + 0.5) / h
    return np.dstack([k[0] + k[1] * X + k[2] * Y + k[3] * X * X + k[4] * X * Y + k[5] * Y * Y for k in c]).astype(np.float32)


def motion(shape, scene, name, places, gop):
    """flow.py's maps as one more little video, for every version of the scene.
    Small movements matter most, so distance is kept as its square root, and
    each group of maps has a scale of its own: with one for the whole scene, the
    calm parts would be out by a pixel, and that's enough to blur them. For the
    same reason a sweep of the camera is kept as numbers, and only what differs
    from it as a picture: eight bits of eighty pixels are steps of two."""
    maps = [f'{ROOT}/cache/flow-maps/{scene}-{shape}/{stamp(x + g / 2)}.npy' for x, g in places]
    if missing := [m for m in maps if not os.path.exists(m)]:
        raise SystemExit(f'{scene} {shape}: run film/flow.py first ({len(missing)} of {len(maps)} maps missing)')
    a = np.stack([np.load(m).astype(np.float32) for m in maps])
    base = [sweep(m) for m in a]
    for m, c in zip(a, base):
        m[..., :2] -= swept(c, *m.shape[:2])
    base = [[float(v) for v in c.ravel()] for c in base]
    reach = []
    for i in range(0, len(a), gop):
        part = np.abs(a[i:i + gop, ..., :2])
        # A scale at a time, in steps, so a group most often shares its neighbour's.
        top = [2 ** (np.ceil(np.log2(max(0.002, np.percentile(part[..., k], 99.95) * 1.03)) * 2) / 2) for k in (0, 1)]
        reach.append([round(float(v), 4) for v in top])
        v = a[i:i + gop, ..., :2] / np.array(top, np.float32)
        a[i:i + gop, ..., :2] = np.sign(v) * np.sqrt(np.clip(np.abs(v), 0, 1)) * 0.5 + 0.5
    all_ = (np.concatenate([a[..., k] for k in range(3)], axis=1).clip(0, 1) * 255 + 0.5).astype('uint8')     # n, 3h, w
    n, h, w = all_.shape
    stamp_ = hashlib.sha1(all_.tobytes() + json.dumps(base).encode()).hexdigest()[:12]
    kept = f'{ENC}/{scene}-{shape}-{name}-{MOTION}-{gop}-{stamp_}.json'
    if not (os.path.exists(kept) and os.path.exists(f"{OUT}/{json.load(open(kept))['file']}")):
        f = f'{ENC}/{scene}-{shape}-{name}.h264'
        run = [imageio_ffmpeg.get_ffmpeg_exe(), '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', f'{w}x{h}', '-r', '30', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(MOTION), '-bf', '0', '-g', str(gop), '-keyint_min', str(gop), '-sc_threshold', '0', '-x264-params', 'aud=1:repeat-headers=1', '-profile:v', 'high', '-level', '4.2', *BT709, '-f', 'h264', f]
        subprocess.run(run, input=all_.tobytes(), check=True)
        chunks = split(open(f, 'rb').read())
        assert len(chunks) == n
        json.dump(write(f'{shape}-{scene}-{name}', dict(codec='avc1.64002A', size=(w, h), gop=gop, base=base, frames=[len(c) for c in chunks]), chunks), open(kept, 'w'))
    return dict(json.load(open(kept)), size=(w, h), reach=reach)


def video(shape, scene, name, kind, size, paths, gop, full):
    q = (AV1 if kind == 'av1' else H264)[scene]
    # Encoding again is only for frames or settings that changed.
    made = hashlib.sha1(json.dumps([[p, os.stat(p).st_mtime_ns, os.stat(p).st_size] for p in paths] + [gop]).encode()).hexdigest()[:12]
    kept = f"{ENC}/{scene}-{shape}-{name}8-{q}-{'x'.join(map(str, size or full))}-{made}.json"
    if not (os.path.exists(kept) and os.path.exists(f"{OUT}/{json.load(open(kept))['file']}")):
        codec, chunks = dict(av1=av1, h264=h264)[kind](paths, q, gop, size)
        assert len(chunks) == len(paths), f'{scene} {shape} {name}: {len(chunks)} frames out of {len(paths)}'
        json.dump(write(f'{shape}-{scene}-{name}', dict(codec=codec, size=size or full, gop=gop, frames=[len(c) for c in chunks]), chunks), open(kept, 'w'))
    return json.load(open(kept))


def pack(shape, scene):
    folder = f'{FRAMES}/{scene}-{shape}'
    whole = [x for x, _ in gaps(scene, shape, False)]
    paths = [f'{folder}/{stamp(x)}.png' for x in [*whole, whole[-1] + STEP[shape]]]
    if missing := [p for p in paths if not os.path.exists(p)]:
        raise SystemExit(f'{scene} {shape}: {len(missing)} frames missing, from {missing[0]}')
    entry = dict(count=len(paths), gop=GOP[shape])
    full = Image.open(paths[0]).size
    for name, kind, size in VERSIONS[shape]:
        entry[name] = video(shape, scene, name, kind, size, paths, GOP[shape], full)
    # The last map again, so there's one to every frame.
    places = list(gaps(scene, shape, False))
    entry['flow'] = motion(shape, scene, 'flow', places + places[-1:], GOP[shape])
    # The gaps that are cut.
    fine = list(gaps(scene, shape, True))
    if fine:
        entry['cuts'] = ''.join(map(str, cuts(scene, shape)))
        between = [f'{folder}/{stamp(x)}.png' for x, _ in fine if x not in set(whole)]
        entry['cut'] = {name: video(shape, scene, f'cut-{name}', kind, size, between, CUT_GOP, full) for name, kind, size in VERSIONS[shape] if name != 'small'}
        entry['cut'] |= dict(gop=CUT_GOP, flow=motion(shape, scene, 'cut-flow', fine, CUT_GOP))
    b = io.BytesIO()
    im = Image.open(paths[round(STILLS[scene] * (len(paths) - 1))]).convert('RGB')
    im.save(b, 'WEBP', quality=80, method=6)
    entry['still'] = f'{shape}-{scene}.webp'
    open(f"{OUT}/{entry['still']}", 'wb').write(b.getvalue())
    mb = lambda e: f"{e['bytes'] / 1e6:.2f}"
    print(shape, scene, len(paths), 'frames', {v[0]: mb(entry[v[0]]) for v in VERSIONS[shape]}, 'motion', mb(entry['flow']), *(['| extra', len(between), {k: mb(v) for k, v in entry['cut'].items() if k != 'gop'}] if fine else []), 'MB', flush=True)
    return entry


def card(shape):
    """Where the last card is, for the page to write on it: its corners in every
    frame that has it (render.py saves them), from the first."""
    seen = json.load(open(f'{FRAMES}/fci-{shape}/corners.json'))
    first = round(CARD_UP / 155 * (len(seen) - 1))
    return {'from': first, 'at': [[round(v, 4) for v in c] for c in seen[first:]]}


def veil(shape):
    """veil.py's picture of which screen shows when."""
    b = io.BytesIO()
    Image.open(f'{ROOT}/cache/veil-{shape}.png').convert('L').save(b, 'WEBP', lossless=True, method=6)
    name = f'{shape}-veil.{hashlib.sha1(b.getvalue()).hexdigest()[:8]}.webp'
    open(f'{OUT}/{name}', 'wb').write(b.getvalue())
    return name


def main(shapes):
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(ENC, exist_ok=True)
    path = f'{ROOT}/../src/site/film/manifest.json'
    manifest = json.load(open(path)) if os.path.exists(path) else {}
    for shape in shapes:
        # Side by side: each spends its time waiting for an encoder.
        with ThreadPoolExecutor(3) as pool:
            scenes = dict(zip(SCENES, pool.map(lambda s: pack(shape, s), SCENES)))
        size = Image.open(f'{FRAMES}/opening-{shape}/0000.png').size
        manifest[shape] = dict(size=size, small=SMALL[shape], extraGop=CUT_GOP, scenes=scenes, lights=lights(shape), card=card(shape), veil=veil(shape))
    json.dump(manifest, open(path, 'w'), separators=(',', ':'))
    # Anything no longer listed is from an older render.
    keep = json.dumps(manifest)
    for f in os.listdir(OUT):
        if f not in keep:
            os.remove(f'{OUT}/{f}')
    for shape, m in manifest.items():
        print(shape, 'in all', {k: f"{(sum(s[k]['bytes'] + s['flow']['bytes'] + (sum(s['cut'][c]['bytes'] for c in (k, 'flow')) if k in s.get('cut', {}) else 0) for s in m['scenes'].values()) + m['lights']['avif']['bytes']) / 1e6:.1f} MB" for k in ('av1', 'h264', 'small') if all(k in s for s in m['scenes'].values())})


if __name__ == '__main__':
    main(sys.argv[1:] or ['wide', 'tall'])
