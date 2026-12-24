"""Seamless pictures for the Gate and for close-ups (DESIGN.md 7.5): stone, detail, flow, energy. Writes art/bake/tex/<set>-<map>.png.
Run: Blender -b --python-exit-code 1 -P art/models/tex_gate.py [-- stone detail flow energy] [look]     `look` also writes a lit 3 x 3 check of stone and detail"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *; from common import _png

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def bend(a, dx, dy):
    """Reads picture `a` at places pushed by dx, dy pixels; wraps around, so it stays seamless."""
    n = a.shape[0]; y, x = np.mgrid[0:n, 0:n].astype(np.float32); x, y = (x + dx) % n, (y + dy) % n; i, j = np.floor(y).astype(int), np.floor(x).astype(int); f, g = y - i, x - j; i %= n; j %= n; k, l = (i + 1) % n, (j + 1) % n
    return (a[i, j] * (1 - f) * (1 - g) + a[k, j] * f * (1 - g) + a[i, l] * (1 - f) * g + a[k, l] * f * g).astype(np.float32)


def cells(n, count, seed, jitter=.9):
    """Seamless cell pattern: distance to the nearest point, to the edge between the two nearest, and one random value per cell. Distances in cells."""
    r = np.random.RandomState(seed); pt = r.rand(count, count, 2).astype(np.float32) * jitter + (1 - jitter) / 2; val = r.rand(count, count).astype(np.float32); y, x = np.mgrid[0:n, 0:n].astype(np.float32) * count / n; ci, cj = y.astype(int), x.astype(int); a = np.full((n, n), 9, np.float32); b = a.copy(); v = a.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            i, j = (ci + di) % count, (cj + dj) % count; d = np.hypot(pt[i, j, 0] + ci + di - y, pt[i, j, 1] + cj + dj - x); near = d < a; b = np.where(near, a, np.minimum(b, d)); v = np.where(near, val[i, j], v); a = np.where(near, d, a)
    return a, b - a, v


def facets(n, count, seed):
    """Hewn faces: every cell is a flat chip with a tilt of its own; the highest chip wins, so they meet in clean ridges."""
    r = np.random.RandomState(seed); pt = r.rand(count, count, 2).astype(np.float32); tilt = r.normal(0, .55, (count, count, 2)).astype(np.float32); y, x = np.mgrid[0:n, 0:n].astype(np.float32) * count / n; ci, cj = y.astype(int), x.astype(int); h = np.full((n, n), -9, np.float32)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1): i, j = (ci + di) % count, (cj + dj) % count; dy, dx = y - ci - di - pt[i, j, 0], x - cj - dj - pt[i, j, 1]; h = np.maximum(h, tilt[i, j, 0] * dy + tilt[i, j, 1] * dx - .9 * (dx * dx + dy * dy))
    return (h - h.min()) / (h.max() - h.min())


def grooves(n, count, seed, length, width, slope=.25):
    """Scratches: straight lines of random length and direction, drawn with wrap-around. 1 in the middle of a line."""
    r = np.random.RandomState(seed); out = np.zeros((n, n), np.float32)
    for _ in range(count):
        L = int(r.uniform(*length) * n); a = r.normal(0, slope); x0, y0 = r.rand(2) * n; t = np.arange(L); fade = np.sin(np.pi * (t + .5) / L) ** .6 * r.uniform(.3, 1); x, y = x0 + t * math.cos(a), y0 + t * math.sin(a) + 1.5 * np.sin(t / L * 3 + a); w = r.uniform(*width)
        for o in range(-2, 3): np.maximum.at(out, ((np.floor(y).astype(int) + o) % n, x.astype(int) % n), fade * np.clip(1 - np.abs(o - (y % 1) + .5) / w, 0, 1))
    return out


def stone(n=2048):
    """Basalt hewn long ago: chipped faces, tool strokes worn half away, flakes broken off in layers, a few split seams, gas pits in drifts. Six meters a tile."""
    big = tile_noise(n, 3, 5, 11); w1, w2 = tile_noise(n, 6, 4, 12) - .5, tile_noise(n, 6, 4, 13) - .5; swell = bend(big, w1 * 220, w2 * 220)
    _, e, v = cells(n, 7, 14); e, v = bend(e, w1 * 260, w2 * 260), bend(blur(v, 2), w1 * 260, w2 * 260); fine = tile_noise(n, 24, 5, 15, .6); mid = tile_noise(n, 11, 4, 16)
    seam = (1 - smooth(e, .0, .016 + .012 * fine)) * smooth(tile_noise(n, 4, 3, 17), .66, .80)  # cracks open only in a few places
    chip = .62 * blur(bend(facets(n, 5, 24), w1 * 120, w2 * 120), 3) + .38 * blur(bend(facets(n, 13, 25), w2 * 70, w1 * 70), 2); a = np.arange(n) / n; tool = np.sin(2 * pi * (46 * a[:, None] + 14 * a[None] + 1.4 * tile_noise(n, 5, 3, 26))); tool = tool * np.abs(tool) * smooth(tile_noise(n, 4, 3, 27), .48, .72) * (.5 + .5 * fine)
    step = blur(np.floor(np.clip(bend(mid, w2 * 90, w1 * 90), 0, .999) * 6) / 6, 1.6)  # flakes that broke off in layers
    where = smooth(tile_noise(n, 4, 4, 18), .60, .82); d, _, pv = cells(n, 74, 19); pits = (1 - smooth(d, .10, .16 + .24 * pv)) * (pv > .45) * where; d2, _, pv2 = cells(n, 170, 20); tiny = (1 - smooth(d2, .1, .34)) * (pv2 > .72) * smooth(tile_noise(n, 5, 3, 21), .35, .6)
    grain = blur(np.random.RandomState(22).rand(n, n).astype(np.float32), 1.3); grain = (grain - .5) * 4
    h = .30 * swell + .62 * chip + .15 * step + .15 * fine + .020 * tool - .22 * seam - .09 * blur(pits, 1.2) - .04 * blur(tiny, .8) + .012 * grain; h = (h - h.min()) / (h.max() - h.min())
    hollow = np.clip((blur(h, 14) - h) * 9 + .5, 0, 1); high = np.clip((h - blur(h, 30)) * 7, 0, 1); vein = np.clip(1 - np.abs(bend(tile_noise(n, 4, 4, 23), w1 * 300, w2 * 300) - .5) * 60, 0, 1) * smooth(mid, .4, .7)
    base = np.array([.062, .072, .094], np.float32); cool = np.array([.125, .150, .190], np.float32); dust = np.array([.190, .190, .196], np.float32)
    t = np.clip(.30 * swell + .45 * high + .30 * (step - .5) + .10 * v, 0, 1)[..., None]; color = base * (1 - t) + cool * t; k = (smooth(hollow, .62, .95) * .32 * smooth(big, .3, .7) + .30 * vein)[..., None]; color = color * (1 - k) + dust * k; color *= (1 - .55 * seam - .45 * pits)[..., None]
    rough = np.clip(.52 + .26 * hollow - .34 * high * smooth(big, .35, .75) + .12 * (fine - .5) + .15 * pits, .22, .92); h = .55 * h + .45 * blur(h, 1.6)  # the finest grain costs half the file and is gone at 3 m
    k = .085 * n / 6; ao = np.clip(1 - 5 * (blur(h, n / 90) - h) * k / 6 - 3 * (blur(h, n / 300) - h) * k / 6, .15, 1); save_set("stone", h, color, blur(rough, 2.2), .0, ao=blur(ao, 2.2), depth=.085)


def detail(n=512):
    """Laid over every surface up close, so it is gray on average: brushed grain, hair scratches, pin pits. Half a meter a tile."""
    r = np.random.RandomState(31); line = r.rand(n, n).astype(np.float32); f = np.fft.fftfreq(n); brushed = np.fft.irfft2(np.fft.rfft2(line) * np.exp(-2 * (pi * 18) ** 2 * np.fft.rfftfreq(n)[None] ** 2 - 2 * (pi * .55) ** 2 * f[:, None] ** 2), (n, n)).astype(np.float32); brushed = (brushed - brushed.mean()) / brushed.std()
    scr = grooves(n, 90, 32, (.05, .35), (.5, 1.0)) + .8 * grooves(n, 26, 33, (.2, .7), (.6, 1.3), .7); d, _, v = cells(n, 90, 34); pits = (1 - smooth(d, .05, .08 + .5 * np.clip(v - .8, 0, 1))) * (v > .80) * smooth(tile_noise(n, 4, 3, 36), .4, .7); soft = tile_noise(n, 5, 5, 35) - .5
    h = .5 + .035 * brushed + .07 * soft - .30 * np.clip(scr, 0, 1) - .35 * blur(pits, .6); c = .5 + .018 * brushed + .04 * soft + .10 * np.clip(scr, 0, 1) - .12 * pits; c += .5 - c.mean(); rough = .5 + .04 * brushed + .10 * soft + .16 * np.clip(scr, 0, 1) + .14 * pits; rough += .5 - rough.mean()
    save_set("detail", np.clip(h, 0, 1), np.stack([c] * 3, 2), rough, 0, ao=1, meters=.5, depth=.0011)


def flow(n=512):
    """The current in the Gate's film. UV 0..1 spans the whole disc once. R, G = direction and speed (0.5 = still), B = a noise that shifts the phase from place to place.
    It is the curl of a height field, so nothing piles up: one great swirl, fastest near the rim, broken by eddies."""
    y, x = (np.mgrid[0:n, 0:n].astype(np.float32) + .5) / n * 2 - 1; r = np.hypot(x, y); a = np.arctan2(y, x); psi = .55 * r ** 2.2 + .12 * np.sin(3 * a + 5 * r) * r * r * np.clip(1.15 - r, 0, 1); rnd = np.random.RandomState(41)
    for i in range(15): p, q, s = rnd.uniform(.25, .86), i * 2.399 + rnd.uniform(-.3, .3), rnd.uniform(.07, .19); psi += rnd.choice([-1, 1, 1]) * .34 * s * np.exp(-((x - p * math.cos(q)) ** 2 + (y - p * math.sin(q)) ** 2) / (2 * s * s))
    psi += .05 * (blur(tile_noise(n, 7, 3, 42), 4) - .5); gy, gx = np.gradient(psi, 2 / n); u, v = -gy, gx; m = np.hypot(u, v); top = np.percentile(m[r < 1], 99); k = np.minimum(1, top / np.maximum(m, 1e-6)) / top; u, v = u * k, v * k
    print("flow: fastest", round(float(np.hypot(u, v)[r < 1].max()), 3), "middle", round(float(np.hypot(u, v)[r < .1].mean()), 3)); _png(os.path.join(TEX, "flow-color.png"), np.stack([.5 + .5 * u, .5 + .5 * v, tile_noise(n, 6, 4, 43)], 2))


def energy(n=512):
    """Threads of light. R = long filaments, G = finer ones, B = soft cloud to fade them with. Seamless."""
    def threads(cells_, seed, push, sharp):
        a, b = tile_noise(n, cells_, 4, seed) - .5, tile_noise(n, cells_, 4, seed + 1) - .5; q = np.zeros((n, n), np.float32); total = 0
        for i, amp in enumerate((1, .6, .35)): f = bend(tile_noise(n, cells_ * 2 ** i, 3, seed + 3 + i, .35), a * push, b * push); f = (f - f.mean()) / f.std(); q += amp * np.exp(-np.abs(f) * sharp); total += amp
        q /= total; return np.clip((q - np.percentile(q, 8)) / (np.percentile(q, 99.7) - np.percentile(q, 8)), 0, 1) ** 1.5
    _png(os.path.join(TEX, "energy-color.png"), np.stack([threads(4, 51, 170, 7), threads(8, 61, 110, 6), blur(tile_noise(n, 4, 5, 71), 2)], 2))


def look(name, meters):
    """3 x 3 tiles on a wall in raking light: seams and repeats show here first."""
    fresh(); sc = bpy.context.scene; s = "stone"; k = meters * 3; o = obj("wall", [(-k / 2, 0, -k / 2), (k / 2, 0, -k / 2), (k / 2, 0, k / 2), (-k / 2, 0, k / 2)], [(0, 1, 2, 3)], s); box_uv(o); uv = o.data.uv_layers["UVMap"].data
    for d, (a, b) in zip(uv, ((0, 0), (3, 0), (3, 3), (0, 3))): d.uv = (a, b)
    if name != "stone": m = bpy.data.materials["stone"]; m.name = name; SCALE[name] = meters
    preview(name + "-tile", [((0, -k * 1.9, 0), (0, 0, 0), 30), ((k * .12, -k * .35, 0), (k * .02, 0, 0), 38)], (1000, 1000), 24, sun=(-.80, -.42, .45), exposure=1.5)


if __name__ == "__main__":
    fresh(); picks = [a for a in ARGS if a in ("stone", "detail", "flow", "energy")] or ["stone", "detail", "flow", "energy"]
    for p in picks: globals()[p]()
    if "look" in ARGS:
        for p, m in (("stone", 6), ("detail", .5)):
            if p in picks: look(p, m)
