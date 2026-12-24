"""Pictures the scenes use, drawn with numpy and Pillow: the chip's etched
marking and the silicon. Run once before rendering."""
import os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.abspath(__file__)).replace('\\', '/')
TEX = f'{ROOT}/cache/tex'
os.makedirs(TEX, exist_ok=True)


def etching(size=4096):
    """White where the laser marked the lid."""
    im = Image.new('L', (size, size), 0)
    logo = Image.open(f'{ROOT}/qualcomm.png').convert('RGBA')
    a = np.asarray(logo).astype(float)
    # Blue ink on white or on nothing: how far from white, times opacity.
    mark = np.clip((255 - a[..., 0]) / 245, 0, 1) * (a[..., 3] / 255)
    logo = Image.fromarray((mark * 255).astype('uint8'))
    logo = logo.crop(logo.point(lambda v: 255 if v > 60 else 0).getbbox())
    w = int(size * 0.70)
    logo = logo.resize((w, round(logo.height * w / logo.width)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(3))
    logo = logo.point(lambda v: int(np.clip((v - 128) * 5 + 128, 0, 255)))
    x = (size - w) // 2
    im.paste(logo, (x, int(size * 0.335)))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(f'{ROOT}/fonts/Figtree.ttf', int(size * 0.083))
    f.set_variation_by_axes([500])
    d.text((x + int(size * 0.004), int(size * 0.585)), 'Snapdragon', font=f, fill=235)
    f2 = ImageFont.truetype(f'{ROOT}/fonts/Figtree.ttf', int(size * 0.027))
    f2.set_variation_by_axes([500])
    r = int(size * 0.016)
    c = int(size * 0.07)
    d.ellipse((c - r, c - r, c + r, c + r), fill=200)
    im.save(f'{TEX}/etching.png')


def silicon(size=6144, seed=4):
    """Three maps of a made-up die: tone, film thickness (its rainbow), and
    circuitry (R fine lines, G each block's own number, B edges)."""
    rnd = random.Random(seed)
    rng = np.random.default_rng(seed)
    tone = np.full((size, size), 0.30, np.float32)
    film = np.full((size, size), 0.5, np.float32)
    lines = np.zeros((size, size), np.float32)
    ident = np.zeros((size, size), np.float32)
    edge = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)

    def split(x0, y0, x1, y1, depth):
        w, h = x1 - x0, y1 - y0
        small = min(w, h) < size * 0.055
        if depth == 0 or small or (depth < 4 and max(w, h) < size * 0.3 and rnd.random() < 0.3):
            return [(x0, y0, x1, y1)]
        k = rnd.uniform(0.32, 0.68)
        if w * rnd.uniform(0.8, 1.25) > h:
            m = int(x0 + w * k)
            return split(x0, y0, m, y1, depth - 1) + split(m, y0, x1, y1, depth - 1)
        m = int(y0 + h * k)
        return split(x0, y0, x1, m, depth - 1) + split(x0, m, x1, y1, depth - 1)

    pad = int(size * 0.045)
    blocks = split(pad, pad, size - pad, size - pad, 8)
    for i, (x0, y0, x1, y1) in enumerate(blocks):
        g = 9
        x0, y0, x1, y1 = x0 + g, y0 + g, x1 - g, y1 - g
        if x1 - x0 < 30 or y1 - y0 < 30:
            continue
        X, Y = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
        kind = rnd.choice(['memory', 'memory', 'logic', 'logic', 'logic', 'array', 'analog'])
        base = rnd.uniform(0.22, 0.62)
        hue = rnd.random()
        ident[y0:y1, x0:x1] = rnd.random()
        if kind == 'memory':
            bank = rnd.choice([96, 128, 180])
            gx, gy = (X - x0) % bank, (Y - y0) % (bank * 1.5)
            t = np.where((gx < 9) | (gy < 11), 0.35, 1.0)
            fine = 0.85 + 0.15 * ((X % 6) < 3)
            ln = ((gx < 5) | (gy < 5)).astype(np.float32)
        elif kind == 'logic':
            c = rnd.choice([10, 14, 20])
            n = rng.random(((y1 - y0) // c + 2, (x1 - x0) // (c * 3) + 2)).astype(np.float32)
            t = 0.62 + 0.5 * n[((Y - y0) // c).astype(int), ((X - x0) // (c * 3)).astype(int)]
            fine = 0.9 + 0.1 * ((Y % c) < c * 0.6)
            m = rng.random(n.shape).astype(np.float32)
            ln = (m[((Y - y0) // c).astype(int), ((X - x0) // (c * 3)).astype(int)] > 0.86).astype(np.float32) * ((Y % c) < c * 0.35)
        elif kind == 'array':
            c = rnd.choice([64, 88])
            gx, gy = (X - x0) % c, (Y - y0) % c
            t = np.where((gx > c * 0.16) & (gy > c * 0.16), 1.05, 0.45)
            fine = 0.9 + 0.1 * (((X + Y) % 8) < 4)
            ln = (((gx < c * 0.08) | (gy < c * 0.08))).astype(np.float32)
        else:
            t = np.full(X.shape, 0.8, np.float32)
            for _ in range(rnd.randrange(6, 16)):
                bx, by = rnd.randrange(x0, x1), rnd.randrange(y0, y1)
                bw, bh = rnd.randrange(30, 260), rnd.randrange(30, 200)
                t[(np.abs(X - bx) < bw / 2) & (np.abs(Y - by) < bh / 2)] = rnd.uniform(0.4, 1.25)
            fine = 1.0
            ln = np.zeros(X.shape, np.float32)
        tone[y0:y1, x0:x1] = base * t * fine
        film[y0:y1, x0:x1] = np.clip(hue + (X - x0) / size * 0.5 + (t - 0.8) * 0.12, 0, 1)
        lines[y0:y1, x0:x1] = ln
        b = 7
        e = (X < x0 + b) | (X >= x1 - b) | (Y < y0 + b) | (Y >= y1 - b)
        edge[y0:y1, x0:x1] = e
    # The ring of contacts round the rim.
    p = int(size * 0.0135)
    for i in range(int(pad * 1.0), size - pad, int(p * 1.6)):
        for a, b in ((i, int(pad * 0.42)), (i, size - int(pad * 0.42) - p), (int(pad * 0.42), i), (size - int(pad * 0.42) - p, i)):
            tone[b:b + p, a:a + p] = 0.95
            film[b:b + p, a:a + p] = 0.12
    Image.fromarray((np.clip(tone, 0, 1) * 255).astype('uint8')).save(f'{TEX}/die_tone.png')
    Image.fromarray((film * 255).astype('uint8')).save(f'{TEX}/die_film.png')
    Image.fromarray((np.dstack([lines, ident, edge]) * 255).astype('uint8')).save(f'{TEX}/die_lines.png')


if __name__ == '__main__':
    etching(); silicon()
    print('drawn')
