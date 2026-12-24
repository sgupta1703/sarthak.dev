"""Where the film needs more frames than it has: python film/cuts.py [wide|tall ...] [scene ...]
Draws the moment halfway through every gap between two whole frames as the page
would (player.js, `between`) and holds it against what Blender says it looks
like. A gap that comes out wrong, or whose map can't be trusted away from its
middle, is cut into 2 or 4. Writes film/cuts.json, for render.py, flow.py and
pack.py. Needs `render.py --rough` first. `--check` only says how it is now,
extra frames and all, and writes nothing."""
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from flow import *

WRONG = 14              # how far off a patch of picture has to be to count (of 255)


# The waveform on its way to the chip: little of the picture, but it's what
# everyone is watching, and its bars go by faster than they're wide.
AT_LEAST = dict(qualcomm=[(118, 146, 4)])


def parts(wrong, whole, half, _):
    """How many to cut a gap into, from what `wrong` says of it. More frames only
    help where it's motion that goes wrong: a fine pattern that merely comes out
    a little different has next to nothing astray."""
    if half > 2.6 or (wrong > 6 and half > 1):
        return 4
    return 2 if whole > 1.2 or (wrong > 1 and whole > 0.5) else 1


def between(a, b, f, w, t, apart=False):
    """player.js's `between`: a and b slid along `f` to the moment `t` (`apart`: and how far the two disagree)."""
    late = 0.5 - t
    m = fetch(f, f * late)
    w = np.clip(fetch(w, m * late), 0.02, 0.98)
    k = (t * w / (t * w + (1 - t) * (1 - w) + 1e-5))[..., None]
    p, q = fetch(a, -m * t), fetch(b, m * (1 - t))
    drawn = p * (1 - k) + q * k
    return (drawn, np.abs(p - q).mean(2)) if apart else drawn


def smear(real, f, shutter):
    """What the camera's open shutter would have done to it."""
    return sum(fetch(real, f * shutter * s) for s in (-0.5, -0.25, 0, 0.25, 0.5)) / 5 if shutter else real


def wrong(job):
    """Percent of the picture that's off halfway; and that the map gets wrong a fifth of the way, whole, cut in 2 and in 4."""
    pa, pb, mid, out, _, shutter = job
    cv2.setNumThreads(1)
    real, _ = level(read(f'{mid}.png'), record(mid))
    h, w = real.shape[:2]
    a, b = read(pa, (w, h)), read(pb, (w, h))
    m = cv2.resize(np.load(out).astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR)
    f, t = m[..., :2] * np.array([w, h], np.float32), m[..., 2]
    # The real one is rough: fine patterns come out a little lighter or darker
    # in it, all over. A mistake in the motion shows in the two disagreeing too.
    drawn, apart = between(a, b, f, t, 0.5, True)
    d = np.abs(drawn - smear(real, f, shutter)).mean(2)
    d = np.minimum(cv2.GaussianBlur(d, (0, 0), 2), cv2.GaussianBlur(apart, (0, 0), 2) * 1.5)
    # A map that's wrong about a plain wall does no harm: it takes something to see.
    grey = cv2.GaussianBlur(real.mean(2), (0, 0), 1)
    steep = np.hypot(cv2.Sobel(grey, cv2.CV_32F, 1, 0, scale=1 / 8), cv2.Sobel(grey, cv2.CV_32F, 0, 1, scale=1 / 8))
    astray = []
    for n in (1, 2, 4):
        g = f / n
        one = fetch(g, g * 0.3)
        slip = np.linalg.norm(fetch(g, one * 0.3) - one, axis=2) * 0.5
        astray.append(float((cv2.GaussianBlur(np.minimum(slip, 12) * steep, (0, 0), 2) > WRONG).mean() * 100))
    return float((d > WRONG).mean() * 100), *astray


def score(shape, scene, fine, shutter):
    todo = [(*j, shutter) for j in jobs(scene, shape, fine)]
    with ProcessPoolExecutor(int(os.environ.get('WORKERS', 12))) as pool:
        return np.array(list(pool.map(wrong, todo, chunksize=2)) or np.zeros((0, 4)))


def main(args):
    shapes, scenes = [s for s in args if s in GRID] or list(GRID), [s for s in args if s in SCENES] or list(SCENES)
    path = f'{ROOT}/cuts.json'
    kept = json.load(open(path)) if os.path.exists(path) else {}
    shutter = float(os.environ.get('SHUTTER', 0))
    for shape in shapes:
        for scene in scenes:
            s = score(shape, scene, False, shutter)
            if '--check' in args:
                n = np.array(cuts(scene, shape))
                fine = score(shape, scene, True, shutter)
                left = np.concatenate([s[n == 1, 0], fine[:, 0]])
                print(f'{shape} {scene:9} whole frames alone: {s[:, 0].mean():.2f}% wrong, worst {s[:, 0].max():.1f}% | with the extra ones: {left.mean():.2f}%, worst {left.max():.1f}%, {(left > 2).sum()} of {len(left)} gaps over 2%', flush=True)
                continue
            n = np.array([parts(*r) for r in s])
            for a, b, least in AT_LEAST.get(scene, ()):
                i = slice(a // STEP[shape], b // STEP[shape])
                n[i] = np.maximum(n[i], least)
            kept.setdefault(shape, {})[scene] = ''.join(map(str, n))
            print(f'{shape} {scene:9} {len(n)} gaps, {(n - 1).sum()} frames more | wrong halfway {s[:, 0].mean():.2f}%, worst {s[:, 0].max():.1f}% | {kept[shape][scene]}', flush=True)
            # Straight away, on top of what's there: scenes may be done side by side.
            now = json.load(open(path)) if os.path.exists(path) else {}
            now.setdefault(shape, {})[scene] = kept[shape][scene]
            json.dump(now, open(path, 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1:])
