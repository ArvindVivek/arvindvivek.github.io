"""Texture sets of the Leviathan and every other man-made thing: hull (aged bone paint), mech (dark machinery), trim (strips).
Run: Blender -b --python-exit-code 1 -P art/models/tex_ship.py -- [hull mech trim] [size]
All three start from one height map drawn with distance fields, so relief, dirt, chips and shine always agree with each other.
U runs toward the stern on plates, so every streak and chip here points to +U."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SIZE = next((int(a) for a in ARGS if a.isdigit()), 2048)
BONE, STEEL, DARK = np.array([.663, .686, .722]), np.array([.490, .529, .588]), np.array([.275, .300, .345])


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def mix3(c, d, t): return c + (np.asarray(d, dtype=np.float32) - c) * t[..., None]


def smear(a, px):
    """Pulls everything toward +U with a fading tail: rain, dust and exhaust all ran aft."""
    n = a.shape[1]; k = np.exp(-np.arange(n) / px); k /= k.sum(); return np.fft.irfft(np.fft.rfft(a, axis=1) * np.fft.rfft(k)[None], n, axis=1).astype(np.float32)


def seam_distance(lab, reach):
    """Pixels to the nearest seam between two labels, wrapped, by jump flooding."""
    n = lab.shape[0]; far = 1e4; edge = (lab != np.roll(lab, 1, 0)) | (lab != np.roll(lab, 1, 1)); dy = np.where(edge, 0, far).astype(np.float32); dx = dy.copy(); best = dx * dx + dy * dy; step = 1
    while step * 2 <= reach: step *= 2
    while step:
        for oy in (-step, 0, step):
            for ox in (-step, 0, step):
                if not (oy or ox): continue
                cy, cx = np.roll(dy, (oy, ox), (0, 1)) + oy, np.roll(dx, (oy, ox), (0, 1)) + ox; d = cx * cx + cy * cy; w = d < best; best[w] = d[w]; dy[w] = cy[w]; dx[w] = cx[w]
        step //= 2
    return np.sqrt(best)


def layout(cells, sizes, r, tries=60):
    """Rectangles of many sizes packed on a wrapped grid, leftovers grown into their neighbors as L shapes: plates, never bricks."""
    g = -np.ones((cells, cells), dtype=int); rects = []
    for w, h, count in sizes:
        done = 0
        for _ in range(tries * count):
            if done >= count: break
            x, y = r.randint(cells), r.randint(cells); iy, ix = np.ix_((y + np.arange(h)) % cells, (x + np.arange(w)) % cells)
            if (g[iy, ix] >= 0).any(): continue
            g[iy, ix] = len(rects); rects.append((x, y, w, h)); done += 1
    while (g < 0).any():
        for y, x in zip(*np.where(g < 0)):
            q = [g[(y + a) % cells, (x + b) % cells] for a, b in ((0, 1), (0, -1), (1, 0), (-1, 0))]; q = [v for v in q if v >= 0]
            if q: g[y, x] = q[0]
    return g, rects


class Sheet:
    """A wrapped picture with stamps. Lengths in pixels."""
    def __init__(s, n): s.n = n; s.h = np.zeros((n, n), dtype=np.float32); s.dirt = np.zeros((n, n), dtype=np.float32); s.src = np.zeros((n, n), dtype=np.float32); s.bare = np.zeros((n, n), dtype=np.float32)
    def win(s, cx, cy, hw, hh):
        x0, x1, y0, y1 = int(cx - hw - 3), int(cx + hw + 4), int(cy - hh - 3), int(cy + hh + 4); x, y = np.arange(x0, x1), np.arange(y0, y1); return np.ix_(y % s.n, x % s.n), x[None] + .5 - cx, y[:, None] + .5 - cy
    @staticmethod
    def box(X, Y, hw, hh, r=0): qx, qy = np.abs(X) - hw + r, np.abs(Y) - hh + r; return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    def hatch(s, cx, cy, hw, hh, r, line, depth, step=0, bolts=True):
        """An access panel: a scored outline, a slight step, bolts in the corners and along the long sides."""
        w, X, Y = s.win(cx, cy, hw + 6, hh + 6); d = s.box(X, Y, hw, hh, r); s.h[w] += step * ss(1, -1, d) - depth * ss(line, line - 1.4, np.abs(d)); s.dirt[w] = np.maximum(s.dirt[w], .5 * ss(9, 0, np.abs(d)))
        if bolts:
            m = r + line + 5; nx, ny = max(2, int((2 * hw - 2 * m) / 46) + 1), max(2, int((2 * hh - 2 * m) / 46) + 1)
            for i in range(nx): [s.bolt(cx - hw + m + (2 * hw - 2 * m) * i / (nx - 1), cy + q * (hh - m)) for q in (-1, 1)]
            for i in range(1, ny - 1): [s.bolt(cx + q * (hw - m), cy - hh + m + (2 * hh - 2 * m) * i / (ny - 1)) for q in (-1, 1)]
    def bolt(s, cx, cy, r=3.6, up=.10):
        w, X, Y = s.win(cx, cy, r + 4, r + 4); d = np.hypot(X, Y) - r; s.h[w] += up * ss(1.2, -1.8, d) - up * .7 * ss(2.4, 0, np.abs(d - 1.6)); s.src[w] = np.maximum(s.src[w], .5 * ss(1, -1, d)); s.dirt[w] = np.maximum(s.dirt[w], .5 * ss(5, 0, np.abs(d)))
    def vent(s, cx, cy, hw, hh, slats, depth, along=True):
        """A sunk louver field."""
        w, X, Y = s.win(cx, cy, hw + 4, hh + 4); d = s.box(X, Y, hw, hh, 5); q = (Y / (2 * hh) if along else X / (2 * hw)) + .5; f = (q * slats) % 1; inside = ss(1, -1, d + 6); s.h[w] += -depth * ss(1.5, -1.5, d) + depth * .85 * inside * ss(0, .72, f) * ss(1, .86, f); s.dirt[w] = np.maximum(s.dirt[w], inside * .75 * ss(.4, 0, f)); s.src[w] = np.maximum(s.src[w], .5 * ss(3, 0, np.abs(d)))
    def pocket(s, cx, cy, hw, hh, r, depth, wall=3):
        w, X, Y = s.win(cx, cy, hw + 4, hh + 4); d = s.box(X, Y, hw, hh, r); s.h[w] -= depth * ss(wall / 2, -wall / 2, d); s.dirt[w] = np.maximum(s.dirt[w], .8 * ss(14, 0, np.abs(d)) * (d < 2))
    def pad(s, cx, cy, hw, hh, r, up, wall=4):
        w, X, Y = s.win(cx, cy, hw + 6, hh + 6); d = s.box(X, Y, hw, hh, r); s.h[w] += up * ss(wall / 2, -wall / 2, d); s.dirt[w] = np.maximum(s.dirt[w], .45 * ss(12, 0, d) * (d > -1)); s.bare[w] = np.maximum(s.bare[w], .8 * ss(3.5, 0, np.abs(d + 1)))


def warped(cells, n, r, amount):
    """Grid line positions that are not evenly spaced, still wrapped."""
    p = (np.arange(cells) + (r.rand(cells) - .5) * amount) * n / cells; return np.sort(p)


def plates(n, g, r, amount):
    """The label picture of a grid whose lines sit at uneven places; also each cell's pixel edges."""
    c = g.shape[0]; lx, ly = warped(c, n, r, amount), warped(c, n, r, amount); at = lambda l: (np.searchsorted(l, np.arange(n) + .5) - 1) % c; ix, iy = at(lx), at(ly); return g[np.ix_(iy, ix)], lx, ly


def span(l, a, w, n):
    """Pixel start and length of `w` cells from cell `a`."""
    c = len(l); p, q = l[a % c], l[(a + w) % c]; return p, (q - p) % n if w < c else n


def dogleg(sub, s, x0, y0, w, h, r, label):
    """Splits a plate with a seam that steps sideways through 45 degrees, the cheapest thing that stops panels from reading as tiles."""
    idx, X, Y = s.win(x0 + w / 2, y0 + h / 2, w / 2 - 4, h / 2 - 4); k = r.uniform(.12, .3) * min(w, h); a = r.uniform(-.22, .22)
    side = (X - a * w + np.clip(Y - r.uniform(-.2, .2) * h, -k, k) > 0) if w > h * .9 else (Y - a * h + np.clip(X - r.uniform(-.2, .2) * w, -k, k) > 0); sub[idx] = np.where(side, label, sub[idx])
    return a


def finish(s, n, lab, d, r, seed, wear, chip_px):
    """What time did to a plated surface: dirt in the seams, chips on the edges that face the bow, streaks that run aft from both."""
    k = n / 2048; fine, mid, wide = tile_noise(n, 96, 4, seed + 1, .6), tile_noise(n, 22, 5, seed + 2), tile_noise(n, 5, 4, seed + 3)
    front = smear((lab != np.roll(lab, 1, 1)).astype(np.float32), 9 * k); front /= max(front.max(), 1e-6)
    edge = np.exp(-np.maximum(d - 3 * k, 0) / (chip_px * k)); patch = ss(.50, .78, mid)
    chip = ss(.0, .07, edge * (.35 + .75 * front) * (.30 + patch) + s.bare * .5 + (fine - .5) * .62 - (.62 - .24 * wear))
    # Loose hits on open plate, rare and small.
    hits = ss(.80, .84, fine) * ss(.62, .80, tile_noise(n, 40, 3, seed + 4)); chip = np.maximum(chip, hits * (d > 6 * k)); halo = np.clip(blur(chip, 2.2 * k) * 1.8, 0, 1) * (1 - chip)
    lines = tile_noise(n, 200, 2, seed + 5); src = np.maximum(chip * ss(.45, .8, lines), s.src * .8) + ss(.93, .99, lines) * .35 * patch
    long, short = smear(src, 330 * k), smear(src, 70 * k); long, short = np.clip(blur(long, 1.1 * k) * 9, 0, 1), np.clip(short * 4, 0, 1)
    seam = np.maximum(ss(18 * k, 1 * k, d) ** 1.6 * (.15 + .95 * mid), s.dirt); aft = np.clip(smear(seam * (.3 + mid), 26 * k) * 1.5, 0, 1)
    return dict(fine=fine, mid=mid, wide=wide, chip=chip, halo=halo, long=long, short=short, seam=np.maximum(seam, aft * .8))


def hull(n=SIZE, seed=11):
    """8 m of aged bone paint: plates of 0.5 to 3.5 m, scored sub-panels, a few hatches and vents, most of it quiet."""
    r = np.random.RandomState(seed); k = n / 2048; s = Sheet(n)
    g, rects = layout(32, [(15, 8, 1), (12, 7, 2), (9, 11, 1), (13, 5, 2), (8, 6, 3), (6, 8, 2), (11, 3, 3), (6, 4, 5), (4, 6, 3), (7, 2, 4), (3, 4, 6), (4, 2, 7), (2, 3, 7), (2, 2, 6)], r)
    lab, lx, ly = plates(n, g, r, .55); sub = lab.copy(); count = len(rects); up = r.rand(count); tone = r.normal(0, .020, count) - .045 * (r.rand(count) < .10)   # small steps: this tile covers a 420 m ship, and strong ones read as brick from afar
    shine = r.normal(0, .05, count); nxt = count; subtone = [tone[i] for i in range(count)]
    boxes = []
    for i, (x, y, w, h) in enumerate(rects):
        x0, pw = span(lx, x, w, n); y0, ph = span(ly, y, h, n); boxes.append((x0, y0, pw, ph))
        if w * h >= 24 and r.rand() < .75: dogleg(sub, s, x0, y0, pw, ph, r, nxt); subtone.append(tone[i] + r.normal(0, .014)); nxt += 1
    d, ds = seam_distance(lab, 64), seam_distance(sub, 16); subtone = np.array(subtone, dtype=np.float32)
    # Plates sit at slightly different heights and bulge a little between their frames.
    seam = r.choice([.45, .6, .8, 1.15], count, p=[.3, .3, .25, .15])[lab].astype(np.float32); s.h += .5 + .20 * (up[lab] - .5); s.h -= .42 * ss(3.2 * k * seam, 1.0 * k * seam, d) + .05 * ss(6 * k, 3 * k, d); s.h -= .20 * ss(1.7 * k, .5 * k, ds) * (d > 4 * k)
    for i in r.permutation(count):
        x0, y0, w, h = boxes[i]; big = w * h / (256 * k) ** 2; u = r.rand(); cx, cy = x0 + w / 2, y0 + h / 2
        if big > 2.2:
            # Large plates stay quiet: one feature near an end, bolts along one edge.
            ex = x0 + (.16 if r.rand() < .5 else .84) * w; ey = y0 + r.uniform(.3, .7) * h
            if u < .34: s.hatch(ex, ey, r.uniform(48, 74) * k, r.uniform(38, 60) * k, 12 * k, 1.8 * k, .22, .05)
            elif u < .55: s.vent(ex, ey, r.uniform(50, 80) * k, r.uniform(26, 40) * k, r.randint(5, 8), .42)
            elif u < .72: s.pocket(ex, ey, 60 * k, 20 * k, 20 * k, .34, 5 * k); s.bolt(ex, ey, 7 * k, .25)
            if r.rand() < .6:
                e = r.choice([13 * k, h - 13 * k]); m = int((w - 60 * k) / (30 * k)); [s.bolt(x0 + 30 * k + (w - 60 * k) * j / m, y0 + e, 3.0 * k, .09) for j in range(m + 1)]
        elif big > .5:
            if u < .16: s.hatch(cx, cy, w / 2 - 22 * k, h / 2 - 22 * k, 14 * k, 2 * k, .24, -.10)
            elif u < .27: s.vent(cx, cy, w * .36, h * .30, r.randint(5, 9), .45)
            elif u < .36: s.pad(cx, cy, w / 2 - 26 * k, h / 2 - 26 * k, 8 * k, .20, 5 * k)
            elif u < .46: [s.bolt(cx + a * (w / 2 - 14 * k), cy + b * (h / 2 - 14 * k), 4 * k) for a in (-1, 1) for b in (-1, 1)]
        elif u < .20: s.pocket(cx, cy, w * .30, h * .30, 6 * k, .40, 4 * k)
        elif u < .34: s.pad(cx, cy, w * .33, h * .33, 5 * k, .22, 4 * k)
        elif u < .60: [s.bolt(cx + a * (w / 2 - 13 * k), cy + b * (h / 2 - 13 * k), 3.6 * k) for a in (-1, 1) for b in (-1, 1)]
    m = finish(s, n, lab, d, r, seed * 10, .80, 13); wash = tile_noise(n, 9, 5, seed + 70, .55); s.h -= .035 * m["chip"]; s.h += .05 * (tile_noise(n, 7, 2, seed + 71) - .5)
    lum = 1 + subtone[sub] + .10 * (wash - .5) + .035 * (m["fine"] - .5); c = BONE[None, None] * lum[..., None]
    # Old paint yellows a little where it is thick and turns blue-gray where it is thin.
    c = c * (1 + (m["wide"] - .5)[..., None] * np.array([.05, .012, -.05])); c = mix3(c, [.27, .28, .305], .80 * m["long"] * (.35 + .65 * m["mid"])); c = mix3(c, [.30, .30, .315], .45 * m["short"]); c = mix3(c, [.80, .815, .84], .16 * np.roll(m["long"], int(n * .37), 0) * m["wide"])
    c = mix3(c, [.115, .125, .15], .30 * m["seam"]); c = mix3(c, [.33, .35, .39], .75 * m["halo"]); c = mix3(c, STEEL * 1.18, m["chip"]); c = mix3(c, [.17, .18, .20], np.clip(.95 * seam, .3, .9) * .6 * ss(2.8 * k * seam, 1.0 * k * seam, d))
    scuff = smear(ss(.70, .92, tile_noise(n, 256, 2, seed + 72)) * ss(.45, .7, tile_noise(n, 12, 4, seed + 73)), 40 * k) * 5; c = c * (1 + .05 * scuff[..., None]); s.h += .012 * (tile_noise(n, 180, 3, seed + 74) - .5); ro = .40 - .09 * scuff + shine[lab] + .20 * (wash - .5) + .10 * (m["mid"] - .5) + .10 * m["long"] + .16 * m["seam"]; ro = mix(ro, .33 + .12 * m["fine"], m["chip"]); save_set("hull", s.h, c, np.clip(ro, .26, .66), .72 * m["chip"], depth=.045)


def mech(n=SIZE, seed=23):
    """4 m of dark machinery: small milled plates, pockets, fins, bolt rings. Dark oxide with narrow bright edges."""
    r = np.random.RandomState(seed); k = n / 2048; s = Sheet(n)
    g, rects = layout(32, [(12, 6, 1), (8, 8, 1), (10, 4, 3), (5, 9, 2), (7, 5, 4), (6, 3, 6), (3, 7, 3), (4, 4, 6), (9, 2, 4), (3, 3, 8), (2, 5, 4), (4, 2, 8), (2, 2, 10)], r)
    lab, lx, ly = plates(n, g, r, .5); count = len(rects); up = r.rand(count); tone = r.choice([.84, .92, 1, 1, 1.05, 1.14], count); shine = r.normal(0, .07, count); d = seam_distance(lab, 64)
    s.h += .55 + .26 * (up[lab] - .5) - .42 * ss(4.5 * k, 2 * k, d) - .10 * ss(12 * k, 4 * k, d)
    for i in r.permutation(count):
        x, y, w, h = rects[i]; x0, w = span(lx, x, w, n); y0, h = span(ly, y, h, n); cx, cy, u = x0 + w / 2, y0 + h / 2, r.rand(); big = w * h / (512 * k) ** 2
        if big > .55:
            if u < .30: s.vent(cx, cy, w * .40, h * .34, int(h / (34 * k)), .50)
            elif u < .55: s.pocket(cx, cy, w / 2 - 30 * k, h / 2 - 30 * k, 26 * k, .34, 8 * k); s.pad(cx - w * .15, cy, w * .14, h * .16, 8 * k, .26, 6 * k); [s.bolt(cx + w * .2, cy + q * h * .14, 9 * k, .2) for q in (-1, 0, 1)]
            elif u < .80: s.hatch(cx, cy, w / 2 - 34 * k, h / 2 - 34 * k, 22 * k, 3 * k, .30, .10)
        elif big > .16:
            if u < .24: s.vent(cx, cy, w * .36, h * .32, max(4, int(h / (30 * k))), .46)
            elif u < .42: s.pad(cx, cy, w / 2 - 20 * k, h / 2 - 20 * k, 10 * k, .28, 7 * k); [s.bolt(cx + a * (w / 2 - 38 * k), cy + b * (h / 2 - 38 * k), 7 * k, .14) for a in (-1, 1) for b in (-1, 1)]
            elif u < .60: s.pocket(cx, cy, w / 2 - 24 * k, h / 2 - 24 * k, 12 * k, .36, 7 * k)
        elif u < .30: s.bolt(cx, cy, min(w, h) * .22, .30); s.bolt(cx, cy, min(w, h) * .11, .16)
        elif u < .55: [s.bolt(cx + a * (w / 2 - 17 * k), cy + b * (h / 2 - 17 * k), 6 * k, .14) for a in (-1, 1) for b in (-1, 1)]
    m = finish(s, n, lab, d, r, seed * 10, .85, 9); oil = ss(.52, .80, tile_noise(n, 7, 5, seed + 70, .55)); s.h -= .02 * m["chip"]
    c = DARK[None, None] * (tone[lab] * (1 + .16 * (m["mid"] - .5) + .06 * (m["fine"] - .5)))[..., None]; c = c * (1 + (m["wide"] - .5)[..., None] * np.array([.12, .02, -.10])); c = mix3(c, [.10, .10, .115], .28 * oil); c = mix3(c, [.36, .355, .36], .22 * m["long"]); c = mix3(c, [.075, .082, .098], .60 * m["seam"])
    c = mix3(c, [.34, .36, .40], .7 * m["halo"]); c = mix3(c, STEEL * 1.08, m["chip"]); ro = .40 + shine[lab] + .16 * (m["mid"] - .5) - .11 * oil + .22 * m["seam"] + .08 * m["long"]; ro = mix(ro, .27 + .1 * m["fine"], m["chip"])
    save_set("mech", s.h, c, np.clip(ro, .22, .72), np.clip(.66 - .4 * m["seam"] + .24 * m["chip"], 0, 1), depth=.05)


def trim(n=SIZE, seed=31):
    """The strips that sell the size of the ship: windows a person fits behind, louvers, pipes, cables, a light line, edges."""
    r = np.random.RandomState(seed); k = n / 2048; s = Sheet(n); X, Y = np.meshgrid(np.arange(n) + .5, np.arange(n) + .5); X, Y = X / k, Y / k   # all sizes below are in 2048ths
    c = np.broadcast_to(DARK * 1.05, (n, n, 3)).astype(np.float32).copy(); ro = np.full((n, n), .42, dtype=np.float32); me = np.full((n, n), .64, dtype=np.float32); glow = np.zeros((n, n), dtype=np.float32); h = np.full((n, n), .5, dtype=np.float32); lab = np.zeros((n, n), dtype=int)
    row = lambda name: (STRIPS[name][0] * 2048, STRIPS[name][1] * 2048); S = Sheet
    def bx(x, y, hw, hh, rr=0): dx = (X - x + 1024) % 2048 - 1024; return S.box(dx, Y - y, hw, hh, rr), dx
    # windows: 0.88 m wide, 1.18 m tall, in deep frames; one bay is a shutter, one a service panel
    a, b = row("windows"); z = (Y >= a) & (Y < b); y = Y - a; h[z] = .60; h = np.where(z & (y < 74), .60 + .22 * ss(74, 62, y) - .22 * ss(14, 8, y), h); h = np.where(z & (y > 694), .60 + .26 * ss(694, 706, y) - .26 * ss(752, 760, y), h); h = np.where(z & (np.abs(y - 40) < 3), h - .15, h)
    for j, x in enumerate((262, 774, 1286, 1782)):
        hw = 226 if j < 3 else 196; dd, dx = bx(x, 384, hw, 296, 34); q = z & (dd < 3); lab[z & (np.abs(dx) < 256)] = j + 1
        h = np.where(z, h + .14 * ss(30, 22, dd) - .30 * ss(2, -4, dd) - .16 * ss(-24, -30, dd), h); pane = ss(-32, -35, dd) * z
        if j == 3:
            f = ((y - 90) / 42) % 1; h = np.where(q, h + pane * (.30 * ss(0, .8, f) * ss(1, .9, f)), h); continue
        bar = np.minimum(np.abs(dx - (-60 if j != 1 else 72)) - 7, np.abs(y - 470) - 6); m = ss(1, -1, bar) * pane; h = h + .14 * m; gl = pane * (1 - m); c = mix3(c, [.012, .016, .024], gl); ro = mix(ro, .07, gl); me = mix(me, 0, gl)
        # Behind the glass: a ceiling light, a far wall, dark racks standing in front of it.
        u = dx / hw; v = (y - 88) / 592; lamp = np.exp(-((v - .87) / .05) ** 2) * (np.abs((u * 2.2 + j * .3) % 1 - .5) < .36); wall = .30 + .30 * ss(.1, .95, v); rk = np.zeros_like(wall)
        for t in range(5): p, ww, hh = r.uniform(-1, 1), r.uniform(.05, .22), r.uniform(.25, .72); rk = np.maximum(rk, ss(.02, -.02, np.maximum(np.abs(u - p) - ww, v - hh)) * r.uniform(.6, .95))
        glow += gl * np.clip((wall * (1 - rk) + lamp * .9) * (1, .8, .55)[j], 0, 1); shade = z & (v > (.55 if j == 2 else 2)) & (dd < -32); h[shade] += .1; glow[shade] = 0; c[shade] = DARK * .8; ro[shade] = .5; me[shade] = .7
    for x in (6, 518, 1030, 1540): [s.bolt(x * k, (a + q) * k, 7 * k, .10) for q in (110, 200, 290, 480, 570, 660)]
    # louvers: eight blades that lean down, a post every 512
    a, b = row("louvers"); z = (Y >= a) & (Y < b); y = Y - a; f = (y - 32) / 40; inn = z & (y > 32) & (y < 352); fr = f % 1; bl = .16 + .50 * ss(0, .80, fr) * ss(1, .90, fr); post = np.minimum(np.abs((X + 256) % 512 - 256), np.abs((X + 128) % 1024 - 512) + 0) < 16
    h[z] = .72; h = np.where(inn, bl, h); h = np.where(inn & post, .74, h); c = np.where((inn & ~post)[..., None], c * (.40 + .75 * ss(.1, .9, fr))[..., None], c); lab[z] = 10
    # pipes: true half rounds with collars
    a, b = row("pipes"); z = (Y >= a) & (Y < b); y = Y - a; h[z] = .30; c[z] = DARK * .45; ro[z] = .62; lab[z] = 11
    for yc, rad, t, step, off in ((52, 38, 1.5, 512, 90), (112, 15, 2.1, 1024, 300), (152, 19, .85, 683, 500), (208, 34, 1.15, 1024, 760)):
        q = np.abs(y - yc) / rad; p = z & (q < 1); round_ = np.sqrt(np.clip(1 - q * q, 0, 1)); h = np.where(p, .30 + round_ * rad / 61, h); c = np.where(p[..., None], DARK * t, c); ro = np.where(p, .30 + .07 * (t < 1), ro)
        dx = np.abs((X - off + step / 2) % step - step / 2); q2 = np.abs(y - yc) / (rad + 7); cl = z & (q2 < 1) & (dx < 26); h = np.where(cl, .34 + np.sqrt(np.clip(1 - q2 * q2, 0, 1)) * (rad + 7) / 61 - .06 * (np.abs(dx - 13) < 3), h); c = np.where(cl[..., None], DARK * .8, c); s.src += cl * .15
    # cables: loose bundles in a ladder tray, tied down
    a, b = row("cables"); z = (Y >= a) & (Y < b); y = Y - a; h[z] = .26; rung = z & (np.abs(X % 128 - 64) < 12); h[rung] = .34; c[z] = DARK * .5; ro[z] = .6; lip = z & ((y < 26) | (y > 230)); h[lip] = .62; c[lip] = DARK; lab[z] = 12
    for j in range(13):
        yc = 40 + 176 * (j % 7 + .5) / 7 + r.uniform(-9, 9); rad = r.uniform(7, 14); w = sum(r.uniform(2, 11) / q * np.sin(2 * pi * q * X / 2048 + r.uniform(0, 6)) for q in (1, 2, 3, 5)); q = np.abs(y - np.clip(yc + w, 36, 220)) / rad; up = .28 + (j // 7) * .10 + np.sqrt(np.clip(1 - q * q, 0, 1)) * rad / 61; p = z & (q < 1) & (up > h); h = np.where(p, up, h); t = r.choice([.5, .7, .9, 1.5]); c = np.where(p[..., None], DARK * t, c); ro = np.where(p, r.uniform(.42, .62), ro); me = np.where(p, .1, me)
    tie = z & (np.abs((X - 210) % 410 - 205) < 9) & (y > 34) & (y < 222); h[tie] = np.maximum(h[tie] + .05, .60); c[tie] = STEEL * .75; me[tie] = .9; ro[tie] = .35
    # light line: a frosted bar in a channel, broken every half meter
    a, b = row("light"); z = (Y >= a) & (Y < b); y = Y - a - 64; h = np.where(z, .62 - .26 * ss(34, 28, np.abs(y)), h); seg = np.abs((X % 512) - 256); bar = z & (np.abs(y) < 17) & (seg < 244); q = np.clip(np.abs(y) / 17, 0, 1); h = np.where(bar, .40 + .14 * np.sqrt(1 - q * q), h); c[bar] = (.62, .66, .72); ro[bar] = .25; me[bar] = 0; glow = np.where(bar, .75 + .25 * np.sqrt(1 - q * q), glow); glow = np.where(z & ~bar, .22 * ss(46, 18, np.abs(y)) * ss(270, 236, seg), glow); lab[z] = 13
    # step edge, bolt row, bevel
    a, b = row("step"); z = (Y >= a) & (Y < b); y = Y - a; h = np.where(z, .24 + .20 * ss(22, 27, y) + .20 * ss(56, 61, y) + .20 * ss(92, 97, y), h); nt = z & (np.abs((X - 128) % 512 - 256) < 40) & (y > 62) & (y < 90); h[nt] -= .13; lab[z] = 14
    a, b = row("bolts"); z = (Y >= a) & (Y < b); y = Y - a - 32; h[z] = .5; dx = (X % 64) - 32; hexa = np.maximum(np.abs(dx) * .866 + np.abs(y) * .5, np.abs(y)); d2 = np.hypot(dx, y); h = np.where(z, h + .07 * ss(18.5, 16.5, d2) + .12 * ss(12.5, 11, hexa) - .05 * ss(5, 3, d2), h); lab[z] = 15; s.src += z * ss(13, 11, hexa) * .4
    a, b = row("bevel"); z = (Y >= a) & (Y < b); y = (Y - a) / 64; h = np.where(z, .5 + .10 * np.sin(pi * np.clip(y, 0, 1)), h); c[z] = DARK * 1.7; ro[z] = .33; lab[z] = 16
    h += s.h; s.h = h; hp = blur(h, 7 * k); convex, hollow = np.clip((h - hp) * 5, 0, 1), np.clip((hp - h) * 4.5, 0, 1); fine, mid = tile_noise(n, 110, 4, seed + 1, .6), tile_noise(n, 18, 5, seed + 2)
    solid = 1 - np.clip(glow * 8, 0, 1); solid *= ro > .1; chip = ss(.0, .08, convex * .95 * (.35 + .8 * mid) + (fine - .5) * .55 - .40) * solid; run = np.clip(smear(chip * (fine > .5) + s.src * .5, 120 * k) * 5, 0, 1) * solid
    c = c * (1 + .22 * (mid - .5) + .06 * (fine - .5))[..., None]; c = mix3(c, [.04, .045, .055], .75 * hollow * solid); c = mix3(c, [.33, .33, .345], .25 * run); c = mix3(c, STEEL * 1.08, chip); ro = np.clip(ro + solid * (.18 * (mid - .5) + .2 * hollow + .08 * run) - chip * .12, .05, .75); me = np.clip(np.where(chip > .5, .95, me - .35 * hollow), 0, 1)
    # A groove of equal height between strips keeps one strip from bleeding into the next in the small mips.
    for p, q in STRIPS.values():
        e = np.minimum(np.abs(Y - p * 2048), np.abs(Y - q * 2048)); s.h = mix(s.h, .5, ss(9, 5, e))
    save_set("trim", s.h, c, ro, me, glow=np.clip(glow, 0, 1), depth=.10)


if __name__ == "__main__":
    fresh()
    for name in [a for a in ARGS if not a.isdigit()] or ["hull", "mech", "trim"]: {"hull": hull, "mech": mech, "trim": trim}[name]()
