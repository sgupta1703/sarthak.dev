"""How things move from each frame to the next, so the page can draw the moments
in between: python film/flow.py [wide|tall ...] [scene ...]
A film frame covers some eighteen pixels of scrolling. Showing the nearest one
ticks, and fading between two shows both at once. Instead player.js slides each
of the two along these maps to where it would be by now, and they meet.
For frames a and b a map says, for each place in the picture halfway between
them, how far what's there travels from a to b (across, down), and which of the
two to believe where they disagree, because one has something in the way.
It isn't guessed from a and b alone, which goes wrong wherever things look alike
(the bars of a waveform, rings, a grid of screens): render.py --rough has drawn
the very moment in between, with Blender's own record of what moved where. What
that doesn't cover (pictures on screens, water, light) is looked up in it."""
import functools, json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__)).replace('\\', '/')
FRAMES = os.environ.get('FILM_FRAMES', f'{ROOT}/cache/frames')
ROUGH = f'{ROOT}/cache/rough'
OUT = f'{ROOT}/cache/flow-maps'
GRID = dict(wide=(640, 360), tall=(288, 576))
STEP = dict(wide=1, tall=2)
SCENES = dict(opening=48, lingua=132, qualcomm=240, verg=124, mil=124, edgeai=116, fci=156)


def stamp(x):
    """As in kit.py, which needs Blender."""
    whole = int(x + 1e-6)
    part = round((x - whole) * 10000)
    return f'{whole:04d}' + (f'_{part:04d}' if part else '')


def cuts(scene, shape):
    """Into how many parts each gap between whole frames is cut (cuts.py)."""
    n = len(range(0, SCENES[scene] - STEP[shape], STEP[shape]))
    got = json.load(open(f'{ROOT}/cuts.json')).get(shape, {}).get(scene) if os.path.exists(f'{ROOT}/cuts.json') else None
    return [int(c) for c in got or '1' * n]


@functools.lru_cache(4)
def spots(h, w):
    return np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))


def fetch(img, f):
    """The picture as seen from `f` away, everywhere."""
    X, Y = spots(*f.shape[:2])
    return cv2.remap(img, X + f[..., 0], Y + f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def off(img, real, f):
    """How far off the real picture it is once slid by `f`."""
    return cv2.GaussianBlur(np.abs(fetch(img, f) - real).mean(2), (0, 0), 1.5)


def look(a, b, finest=0):
    """Where what's in `a` is in `b`, by eye. `finest` 1 is a quarter of the work for nearly the same."""
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    dis.setFinestScale(finest)
    dis.setVariationalRefinementIterations(5 if finest else 8)
    return dis.calc(*(cv2.cvtColor(x.clip(0, 255).astype('uint8'), cv2.COLOR_BGR2GRAY) for x in (a, b)), None)


def level(real, known):
    """The page moves things at an even pace from a to b. Something speeding up
    is a little off the middle of its way at the real halfway moment, so that is
    bent until it's in the middle: half a pixel off is already a blur."""
    c = (known[..., :2] + known[..., 2:]) / 2
    f = fetch(known[..., 2:] - known[..., :2], -c)
    return fetch(real, -c), np.dstack([-f / 2, f / 2])


def travel(a, b, real, known):
    """From a to b, for each place in `real`, the picture halfway."""
    before, after = look(real, a), look(real, b)
    ways = [known[..., 2:] - known[..., :2], after - before, 2 * after, -2 * before, np.zeros_like(after)]
    # Blender's record unless something else fits clearly better, and over a
    # patch, not a pixel: changing its mind all over makes a map nine times the
    # size, and the picture is no better for it.
    odds = [0, 4, 5, 5, 3]
    score = []
    for f, extra in zip(ways, odds):
        e = off(a, real, -f / 2), off(b, real, f / 2)
        score.append(cv2.GaussianBlur(np.minimum(*e) * 0.75 + np.maximum(*e) * 0.25 + extra, (0, 0), 2.5))
    best = np.take_along_axis(np.stack(ways), np.stack(score).argmin(0)[None, ..., None], 0)[0]
    return np.dstack([cv2.medianBlur(best[..., i].astype(np.float32), 5) for i in (0, 1)])


def polish(a, b, f):
    """`f` was worked out at half size, and a pixel or two out on a fast move is
    enough to blur it. So the two are slid by it at full size, and whatever still
    parts them is added, where that brings them closer."""
    h, w = a.shape[:2]
    big = cv2.resize(f, (w, h), interpolation=cv2.INTER_LINEAR) * np.array([w / f.shape[1], h / f.shape[0]], np.float32)
    p, q = fetch(a, -big / 2), fetch(b, big / 2)
    left = look(p, q, 1)
    left = cv2.GaussianBlur(np.dstack([cv2.medianBlur(left[..., i], 5) for i in (0, 1)]), (0, 0), 3)
    left *= np.minimum(1, 8 / (np.linalg.norm(left, axis=2) + 1e-6))[..., None]
    better = big + left
    apart = lambda x, y: cv2.GaussianBlur(np.abs(x - y).mean(2), (0, 0), 4)
    gain = apart(p, q) - apart(fetch(a, -better / 2), fetch(b, better / 2))
    return big + left * cv2.GaussianBlur((gain > 0).astype(np.float32), (0, 0), 2)[..., None]


def believe(a, b, real, f):
    """0 for a, 1 for b, half for both alike, which is wherever it hardly matters."""
    ea, eb = off(a, real, -f / 2) + 3, off(b, real, f / 2) + 3
    sure = cv2.GaussianBlur(np.clip((np.abs(ea - eb) - 5) / 10, 0, 1), (0, 0), 1.5)
    return 0.5 + (ea ** 2 / (ea ** 2 + eb ** 2) - 0.5) * sure


def read(path, size=None):
    # Half size is all it takes, and quicker to read as such.
    img = cv2.imread(path, cv2.IMREAD_REDUCED_COLOR_2 if size else cv2.IMREAD_COLOR)
    if size and (img.shape[1], img.shape[0]) != size:
        img = cv2.resize(img, size, interpolation=cv2.INTER_AREA)
    return img.astype(np.float32)


def record(mid):
    """Blender's record of a moment. Something brushing past the lens can have no end to its speed."""
    return np.clip(np.nan_to_num(np.load(f'{mid}.npy').astype(np.float32), nan=0, posinf=4000, neginf=-4000), -4000, 4000)


def pair(job):
    pa, pb, mid, out, grid = job
    if os.path.exists(out) and os.path.getmtime(out) > max(map(os.path.getmtime, (pa, pb, f'{mid}.npy'))):
        return
    cv2.setNumThreads(1)
    real = read(f'{mid}.png')
    h, w = real.shape[:2]
    a, b = read(pa, (w, h)), read(pb, (w, h))
    real, known = level(real, record(mid))
    f = polish(read(pa), read(pb), travel(a, b, real, known))
    # Belief is worked out for the map as it'll be, not as it was.
    f = cv2.resize(f, grid, interpolation=cv2.INTER_AREA) * np.array([w / f.shape[1], h / f.shape[0]], np.float32)
    t = believe(a, b, real, cv2.resize(f, (w, h), interpolation=cv2.INTER_LINEAR))
    t = cv2.resize(t, grid, interpolation=cv2.INTER_AREA)
    # In shares of the picture's width and height.
    np.save(out, np.dstack([f / np.array([w, h], np.float32), t]).astype(np.float16))


def gaps(scene, shape, fine):
    """The gaps between whole frames, or (`fine`) those between the parts of the ones that are cut."""
    step = STEP[shape]
    for i, n in enumerate(cuts(scene, shape)):
        if not fine:
            yield i * step, step
        elif n > 1:
            for k in range(n):
                yield (i + k / n) * step, step / n


def jobs(scene, shape, fine):
    os.makedirs(f'{OUT}/{scene}-{shape}', exist_ok=True)
    for x, g in gaps(scene, shape, fine):
        a, b = (f'{FRAMES}/{scene}-{shape}/{stamp(v)}.png' for v in (x, x + g))
        yield a, b, f'{ROUGH}/{scene}-{shape}/{stamp(x + g / 2)}', f'{OUT}/{scene}-{shape}/{stamp(x + g / 2)}.npy', GRID[shape]


def main(shapes, scenes):
    for shape in shapes:
        for scene in scenes:
            t = time.time()
            todo = [j for fine in (False, True) for j in jobs(scene, shape, fine)]
            with ProcessPoolExecutor(int(os.environ.get('WORKERS', 12))) as pool:
                list(pool.map(pair, todo, chunksize=2))
            print(shape, scene, len(todo), 'maps', f'{time.time() - t:.0f}s', flush=True)


if __name__ == '__main__':
    main([s for s in sys.argv[1:] if s in GRID] or list(GRID), [s for s in sys.argv[1:] if s in SCENES] or list(SCENES))
