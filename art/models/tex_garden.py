"""Texture sets of the Garden and the rocks: rock, floor, bark, leaf (DESIGN.md 7.5). Name sets after `--` to make only those."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *

S = 1024
Y, X = np.mgrid[0:S, 0:S].astype(np.float32) / S  # row 0 is V = 0


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t): return a + (b - a) * t
def hexa(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)
def norm(a): return (a - a.min()) / max(a.max() - a.min(), 1e-6)


def cells(nx, ny, seed, u=X, v=Y, jitter=.9, count=4):
    """Seamless cell pattern: distance to the nearest and second point (in cells), offset from the nearest, and random numbers of that cell."""
    r = np.random.RandomState(seed); pts = r.rand(ny, nx, 2).astype(np.float32) * jitter + (1 - jitter) / 2; rnd = r.rand(ny, nx, count).astype(np.float32)
    gx, gy = u * nx, v * ny; ix, iy = np.floor(gx).astype(int), np.floor(gy).astype(int); f1 = np.full(u.shape, 9, np.float32); f2 = f1.copy(); dx, dy = f1.copy(), f1.copy(); who = np.zeros(u.shape + (count,), np.float32)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = ix + ox, iy + oy; p = pts[cy % ny, cx % nx]; ex, ey = gx - cx - p[..., 0], gy - cy - p[..., 1]; d = np.sqrt(ex * ex + ey * ey); near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d)); f1 = np.where(near, d, f1); dx = np.where(near, ex, dx); dy = np.where(near, ey, dy); who[near] = rnd[cy % ny, cx % nx][near]
    return f1, f2, dx, dy, who


def rock():
    """Broken basalt, 10 m a tile: tilted break faces in three sizes, thin beds, cracks, pits, and pale dust where dust would settle."""
    wx, wy = tile_noise(S, 5, 5, 1) - .5, tile_noise(S, 5, 5, 2) - .5; u, v = X + wx * .10, Y + wy * .10; h = np.zeros((S, S), np.float32); crack = h.copy(); tone = h.copy()
    for i, (nx, ny, amp, wide) in enumerate(((4, 7, 1, .035), (11, 17, .42, .05), (29, 41, .15, .07))):  # wider than tall: the rock splits along its beds
        f1, f2, dx, dy, w = cells(nx, ny, 20 + i, u, v); h += amp * ((w[..., 0] - .5) * .8 + dx * (w[..., 1] - .5) * 1.5 + dy * (w[..., 2] - .5) * 1.5); tone += (w[..., 3] - .5) * (.55, .35, .2)[i]
        crack = np.maximum(crack, (1 - step(0, wide, f2 - f1)) * step((.50, .58, .64)[i], (.72, .80, .85)[i], tile_noise(S, 6, 4, 30 + i)) * (1, .6, .3)[i])
    bw = tile_noise(S, 3, 3, 41) - .5; beds = np.interp(((Y + bw * .05) % 1) * 64, np.arange(65), np.r_[(q := np.random.RandomState(43).rand(64)), q[:1]]).astype(np.float32); h += .20 * (step(.35, .65, beds) - .5) * step(.40, .65, tile_noise(S, 4, 3, 40))
    h = h * .72 + blur(h, 5) * .28; h -= crack * .30
    f1, _, _, _, w = cells(9, 9, 50, X + wx * .02, Y + wy * .02); size = .10 + .26 * w[..., 0] ** 3; q = f1 / size; pit = (w[..., 1] > .45) * (np.where(q < 1, -(1 - q * q) * .8, 0) + .25 * np.exp(-((q - 1.08) / .16) ** 2)); h += pit * size * .75
    grain = tile_noise(S, 90, 2, 60, .5); h += (grain - .5) * .035 + (tile_noise(S, 24, 3, 61) - .5) * .12
    hollow = blur(h, 14) - h; dust = step(.02, .16, hollow + (tile_noise(S, 8, 5, 62) - .5) * .22) * (1 - crack); h = mix(h, blur(h, 3) + .015, dust * .75)
    edge = step(.03, .14, h - blur(h, 4)); c = hexa("2A2E37") * (1 + .55 * tone + .30 * (tile_noise(S, 7, 6, 63) - .5) + .55 * (tile_noise(S, 3, 3, 66) - .5) + .22 * (grain - .5))[..., None]
    c = mix(c, hexa("343239") * (1 + .4 * tone)[..., None], (step(.55, .8, tile_noise(S, 3, 4, 64)) * .7)[..., None])  # a few warmer beds
    c = mix(c, hexa("4C515B"), (edge * .55)[..., None]); c = mix(c, hexa("4A4B50") * (1 + .15 * (grain - .5))[..., None], (dust * .6)[..., None]); c = c * (1.18 - .75 * crack)[..., None]
    h = norm(blur(h, .9)); ao = blur(np.clip(1 - 2.2 * np.maximum(blur(h, 12) - h, 0) - 2.5 * np.maximum(blur(h, 4) - h, 0), .25, 1), 1.2)  # softened: grain here would only cost download
    save_set("rock", h, c, blur(np.clip(.80 + .12 * dust - .16 * edge - .10 * tone, .5, 1), 1.2), 0, ao=ao, depth=.42)


def floor():
    """Black stone polished by a long time: pale veins, healed cracks, dull patches where dust lies. The joints between slabs are real geometry (garden.py)."""
    wx, wy = tile_noise(S, 4, 6, 7) - .5, tile_noise(S, 4, 6, 8) - .5; vein = np.zeros((S, S), np.float32)
    for i, (n, wide) in enumerate(((2, .012), (4, .012), (9, .016))):
        f1, f2, _, _, w = cells(n, n + 1, 11 + i, X + wx * .34, Y + wy * .34); vein = np.maximum(vein, (1 - step(0, wide * (.4 + 3 * tile_noise(S, 11, 3, 9)), f2 - f1)) * step(.46, .72, tile_noise(S, 3, 4, 13 + i)) * (1, .55, .3)[i])
    cloud = tile_noise(S, 3, 7, 17); dust = step(.40, .95, tile_noise(S, 4, 6, 15)); fine = tile_noise(S, 160, 2, 16); pit = step(.80, .92, tile_noise(S, 130, 2, 18)) * step(.5, .8, tile_noise(S, 7, 3, 19)); vein = blur(vein, .7)
    h = .8 + .10 * vein - .35 * pit + .10 * (tile_noise(S, 5, 3, 20) - .5); h = blur(h, .8)
    c = hexa("15181F") * (.70 + .75 * cloud)[..., None]; c = mix(c, hexa("6A717C"), (vein * .60)[..., None]); c = mix(c, hexa("26282D"), (dust * .28)[..., None]) * (1 - .4 * pit)[..., None]
    save_set("floor", h, c, np.clip(.07 + .22 * dust * (.7 + .6 * fine) + .35 * pit + .06 * vein, .05, 1), 0, ao=1 - .3 * pit, depth=.006)


def bark():
    """Ivory bark, U around and V along: long ridges that part and join again, furrows between them, cross cracks, fine fibers."""
    fy, fx = np.fft.fftfreq(S)[:, None], np.fft.rfftfreq(S)[None]
    def streak(seed, along, across):
        t = np.fft.irfft2(np.fft.rfft2(np.random.RandomState(seed).rand(S, S)) * np.exp(-2 * pi ** 2 * ((fy * along) ** 2 + (fx * across) ** 2)), (S, S)).astype(np.float32); return (t - t.mean()) / t.std()
    # Furrows are the zero lines of a stretched noise: such lines run long, wander, and join, as real furrows do.
    deep = step(.0, .80, np.abs(streak(3, 105, 15) + .22 * streak(4, 26, 7))); small = step(0, .55, np.abs(streak(5, 60, 7))); fiber = np.clip(.5 + .16 * (streak(6, 30, 4) + .7 * streak(7, 16, 2) + .35 * streak(8, 9, 1)), 0, 1)
    wx = tile_noise(S, 4, 5, 1) - .5; plate = np.clip(.5 + .25 * streak(9, 60, 30), 0, 1); band = (Y * 11 + plate * 3 + wx * 1.5) % 1
    cross = (1 - step(0, .07, np.abs(band - .5))) * step(.50, .70, tile_noise(S, 9, 3, 7)) * deep
    h = deep * (.55 + .30 * plate) + .24 * small * (.35 + .65 * deep) + .30 * (fiber - .5) - .20 * cross + .06 * (tile_noise(S, 60, 3, 8) - .5); h = norm(blur(h, .9))
    low = 1 - step(.12, .72, h); c = hexa("CFC8BA") * (.95 + .12 * (plate - .5) + .30 * (fiber - .5) + .16 * (tile_noise(S, 5, 5, 9) - .5))[..., None]
    c = mix(c, hexa("A3A4A3"), (step(.5, .85, tile_noise(S, 4, 5, 10)) * .40)[..., None]); c = mix(c, hexa("5A4E42"), (low * .62)[..., None]); c = mix(c, hexa("E8E1D1"), (step(.72, .95, h) * .45)[..., None]) * (1 - .35 * cross)[..., None]
    save_set("bark", h, c, blur(np.clip(.74 + .15 * low - .12 * step(.7, .95, h), .5, 1), .8), 0, ao=blur(.30 + .70 * step(.05, .62, h), 1), depth=.040)


def leaf():
    """Four cards, each a short shoot with nine fan leaves on thin stalks. Drawn at double size, then halved, so the cut edge is smooth."""
    n = 1024; big = []; fans = []; rnd = random.Random(12); yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    for card in range(4):
        rgb = np.zeros((n, n, 3), np.float32); a = np.zeros((n, n), np.float32); z = np.zeros((n, n), np.float32); top = .40 + rnd.uniform(-.03, .05); lean = rnd.uniform(-.06, .06)
        def stroke(p, q, bend, w0, w1, tone):
            """A stalk: a bent line with width."""
            ts = np.linspace(0, 1, 26); best = np.full((n, n), 9, np.float32); width = np.zeros((n, n), np.float32)
            nx, ny = -(q[1] - p[1]), q[0] - p[0]; pts = [(p[0] + (q[0] - p[0]) * t + nx * bend * 4 * t * (1 - t), p[1] + (q[1] - p[1]) * t + ny * bend * 4 * t * (1 - t)) for t in ts]
            for (ax, ay), (bx, by), t in zip(pts, pts[1:], ts):
                ex, ey = bx - ax, by - ay; k = np.clip(((xx - ax) * ex + (yy - ay) * ey) / (ex * ex + ey * ey), 0, 1); d = np.hypot(xx - ax - ex * k, yy - ay - ey * k); near = d < best; best = np.where(near, d, best); width[near] = w0 + (w1 - w0) * t
            m = np.clip((width - best) * n * .7 + .5, 0, 1); lit = np.sqrt(np.clip(1 - (best / np.maximum(width, 1e-5)) ** 2, 0, 1))
            return m, lit, hexa(tone)
        def lay(m, col, height):
            nonlocal rgb, a, z
            under = np.clip(1 - .5 * blur(m, 9), 0, 1); rgb = rgb * under[..., None] * (1 - m[..., None]) + col * m[..., None]; z = np.where(m > .5, height, z); a = np.maximum(a, m)
        m, lit, c = stroke((.5, -.02), (.5 + lean, top), .05, .0075, .005, "8A6A45"); lay(m, c * (.55 + .45 * lit)[..., None], .15 + .05 * lit)
        order = list(range(9)); rnd.shuffle(order)
        for i in order:
            f = i / 8; root = (.5 + lean * (.35 + .6 * (1 - abs(f - .5) * 2)), top * (.45 + .55 * (1 - abs(f - .5) * 1.5))); turn = math.radians(-108 + 216 * f + rnd.uniform(-10, 10)); far = rnd.uniform(.17, .25) if i % 2 else rnd.uniform(.05, .12); R = rnd.uniform(.19, .235)
            at = (root[0] + math.sin(turn) * far, root[1] + math.cos(turn) * far); face = turn + rnd.uniform(-.55, .55); tip = (at[0] + math.sin(face) * R * .62, at[1] + math.cos(face) * R * .62); at = (at[0] + min(max(tip[0], .19), .81) - tip[0], at[1] + min(max(tip[1], .19), .81) - tip[1])
            m, lit, c = stroke(root, at, rnd.uniform(-.12, .12), .0036, .0036, "C99A3A"); lay(m, c * (.6 + .4 * lit)[..., None], .3 + .05 * lit)
            sx, sy = rnd.uniform(.72, 1), rnd.uniform(.80, 1); dx, dy = xx - at[0], yy - at[1]; px = (dx * math.cos(face) - dy * math.sin(face)) / sx; py = (dx * math.sin(face) + dy * math.cos(face)) / sy; r = np.hypot(px, py) + 1e-6; phi = np.arctan2(px, py); q = r / R
            ph = [rnd.uniform(0, 6.3) for _ in range(6)]; open_ = rnd.uniform(1.02, 1.30); rim = 1 + .035 * np.sin(phi * 9 + ph[0]) + .025 * np.sin(phi * 17 + ph[1]) + .012 * np.sin(phi * 37 + ph[2]) - .06 * (phi / open_) ** 4 - rnd.uniform(.12, .42) * np.exp(-((phi - rnd.uniform(-.1, .1)) / rnd.uniform(.035, .07)) ** 2)
            side = open_ * (.62 + .38 * np.clip(q, 0, 1) ** .7); soft = n * R * .7; m = np.clip((rim - q) * soft + .5, 0, 1) * np.clip((side - np.abs(phi)) * r * n * .7 + .5, 0, 1)
            split = np.where(q < .34, 13, np.where(q < .66, 26, 52)); vein = np.abs(np.sin(phi * split + ph[3])) ** 6; wave = .5 + .5 * np.sin(phi * 4.2 + ph[4]) * np.clip(q, 0, 1)
            warm = rnd.random(); base = mix(hexa("F6BC1E"), hexa("E89C12"), warm * .8) if rnd.random() < .88 else hexa("CF7A0E"); col = base * (.80 + .28 * np.clip(q, 0, 1) + .10 * (wave - .5))[..., None]; col = mix(col, hexa("FFD04E"), (step(.70, 1, q) * .18)[..., None]); col = mix(col, hexa("FFE07A"), (vein * .12 * step(.05, .3, q))[..., None])
            old = step(.86, 1.0, q / np.maximum(rim, .05) + .10 * np.sin(phi * 11 + ph[5])) * rnd.uniform(0, .75); col = mix(col, hexa("8A4A18"), (old * .7)[..., None]); lay(m, np.clip(col, 0, 1), .45 + .3 * rnd.random() + .16 * wave + .03 * vein + .10 * (1 - q) * rnd.uniform(-1, 1))
        # The leaf drawn last lies on top, so it is whole: its outline is kept for the single leaves on the garden floor (x, y in leaf lengths, then UV).
        out = [(0, -.10), (1.06 * math.sin(open_ * .97), 1.0 * math.cos(open_)), (.66, .98), (-.66, .98), (-1.06 * math.sin(open_ * .97), 1.0 * math.cos(open_))]; c, w = math.cos(face), math.sin(face); fans.append([(x, y, (card % 2 + at[0] + (x * sx * c + y * sy * w) * R) / 2, (card // 2 + at[1] + (y * sy * c - x * sx * w) * R) / 2) for x, y in out])
        big.append((rgb, a, z))
    whole = [np.vstack([np.hstack([big[0][k], big[1][k]]), np.hstack([big[2][k], big[3][k]])]) for k in range(3)]; half = lambda t: (t[::2, ::2] + t[1::2, ::2] + t[::2, 1::2] + t[1::2, 1::2]) / 4
    a = half(whole[1]); rgb = half(whole[0] * whole[1][..., None]) / np.maximum(a, 1e-3)[..., None]; z = half(whole[2]); solid = (a > .6).astype(np.float32); fill, got = rgb * solid[..., None], solid.copy()
    for px in (1.5, 4, 12, 40, 160):  # color runs on past the cut, so no dark line shows at the rim
        k = blur(solid, px); more = np.dstack([blur(rgb[..., c] * solid, px) for c in range(3)]) / np.maximum(k, 1e-5)[..., None]; new = (got < .5) & (k > .02); fill[new] = more[new]; got[new] = 1
    fill[got < .5] = hexa("DE9A2C"); z = mix(blur(z * solid, 3) / np.maximum(blur(solid, 3), .05), z, solid); z = blur(z, 1.2)
    # Alpha never reaches 0: the packer's webp drops the color of fully clear pixels, and the dark rim would come back.
    json.dump(fans, open(os.path.join(TEX, "leaf-single.json"), "w"))
    save_set("leaf", norm(z), fill, .58, 0, ao=1, meters=1, depth=.05, alpha=np.maximum(a, 5 / 255))


fresh(); todo = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for name in todo or ["rock", "floor", "bark", "leaf"]: globals()[name]()
