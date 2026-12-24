"""The Gate: a 220 m ring of hewn basalt, a steel ring turning in it, and an avenue of standing stones (DESIGN.md 3.5). Writes art/bake/gate.glb, gate-far.glb, gate.json.
Run: Blender -b --python-exit-code 1 -P art/models/gate.py [-- look raw 0 1]     (tex_gate.py makes the stone it wears)
Blender axes: the ring stands in the x-z plane, its axis runs along y, the avenue comes in along -y. Three block designs and one stone are placed by gate.json."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from needle import *

T = Matrix.Translation; R = lambda a, ax: Matrix.Rotation(math.radians(a), 4, ax)
GAP, HALF = .6, math.radians(15); smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


# ---------- rock
def noise3(p, size, seed, octaves=3):
    """Smooth random field in 0..1 over points, `size` meters to a wave."""
    r = np.random.RandomState(seed); g = r.rand(32, 32, 32); out = 0; amp = total = 0; amp = 1.0
    for k in range(octaves):
        q = p / size * 2 ** k + 7.3 * k; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); v = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): v = v + g[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32] * np.where(a, f[..., 0], 1 - f[..., 0]) * np.where(b, f[..., 1], 1 - f[..., 1]) * np.where(c, f[..., 2], 1 - f[..., 2])
        out = out + amp * v; total += amp; amp *= .5
    return out / total


def hewn(p, size, seed):
    """Flat chips of about `size` meters, each with its own tilt: how a mason leaves stone. 0 deepest, 1 highest."""
    r = np.random.RandomState(seed); pt, tilt = r.rand(16, 16, 16, 3), r.normal(0, .42, (16, 16, 16, 3)); q = p / size; i = np.floor(q).astype(int); h = np.full(p.shape[:-1], -9.0)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1): j = i + (a, b, c); k = tuple((j % 16)[..., n] for n in range(3)); d = q - j - pt[k]; h = np.maximum(h, (tilt[k] * d).sum(-1) - .55 * (d * d).sum(-1))
    return np.clip((h + .35) / .95, 0, 1)


# ---------- blocks. `tops`: outer radius along the block as (from, to, radius at from, radius at to), -1..1 along it; between two shafts runs a split. `front`, `back`: channels as (radius, width, depth)
CH = (87.6, 2.0, .60), (92.0, 1.4, .60), (98.6, 2.0, .60), (102.0, 1.1, .45)
DESIGN = {
    "a": dict(seed=101, tops=[(-1, -.30, 106.5, 113.2), (-.30, .42, 109.0, 104.6), (.42, 1, 107.6, 111.6)], front=(CH[0], CH[1], CH[2]), back=(CH[0], CH[2], CH[3])),
    "b": dict(seed=202, tops=[(-1, .10, 108.6, 102.8), (.10, 1, 113.4, 107.0)], front=(CH[0], CH[1], CH[3]), back=(CH[0], CH[1], CH[2])),
    "c": dict(seed=303, tops=[(-1, -.52, 103.0, 106.8), (-.52, .20, 113.4, 109.2), (.20, 1, 105.6, 103.0)], front=(CH[0], CH[2]), back=(CH[0], CH[1], CH[3]))}
PAD = 95.3  # the clamps' radius: the stone stays flat there


def block_points(d, level):
    """Rows run around the section, columns along the block. Returns points, their pull inward, and which rows are channel floors."""
    fine = level == 0; step = (1.25, 3.0, 9)[level]; s = d["seed"]; cols = []
    seams = [t[1] for t in d["tops"][:-1]]
    for a, z, *_ in d["tops"]:  # columns: even along each shaft, close together at a split
        n = max(1, round((z - a) * 24.5 / (.74, 2.1, 14)[level])); e = .017 if level < 2 else 0; lo, hi = a + (e if a > -1 else 0), z - (e if z < 1 else 0); cols += list(np.linspace(lo, hi, n + 1))
        if z < 1 and level < 2: cols += [z - .008, z + .008]
    u = np.array(sorted(set(cols))); top = np.zeros_like(u)
    for a, z, r0, r1 in d["tops"]: m = (u >= a) & (u <= z); top[m] = r0 + (r1 - r0) * (u[m] - a) / (z - a)
    top = top + (noise3(np.stack([u * 24, u * 0 + s, u * 0], -1), 5, s, 2) - .5) * 1.6; split = np.max([1 - smooth(np.abs(u - k), .007, .0165) for k in seams], 0) if level < 2 else u * 0
    rows = []  # (radius, or share of the way from 100 to the top), y, channel depth, corner?
    def span(a, b, st):
        if level == 2: return []
        n = max(1, round(abs(b - a) / st)); return list(np.linspace(a, b, n + 1))[1:-1]
    def side(sign, channels):  # one face, from the inner edge outward
        q = [(82.0, 9.4, 0, 1)] + ([(83.0, 9.5, 0, 0)] if fine else []) + ([(84.4, 9.6, 0, 0), (84.6, 12.9, 0, 1)] if level < 2 else [(84.5, 13, 0, 1)]); at = 84.6; ch = channels if level < 2 else ()
        for r, w, dep in ch:
            e = .16 if fine else .25; q += [(x, 13, 0, 0) for x in span(at, r - w / 2 - e, step)]; q += [(r - w / 2 - e, 13, 0, 0), (r - w / 2 + e, 13, dep, 0)] + ([(r, 13, dep, 0)] if fine else []) + [(r + w / 2 - e, 13, dep, 0), (r + w / 2 + e, 13, 0, 0)]; at = r + w / 2 + e
        q += [(x, 13, 0, 0) for x in span(at, 103.4, step)] + ([(103.4, 13, 0, 0)] if level < 2 else []); q += [(-t, 13 - 1.8 * t, 0, 0) for t in ((.18, .36, .54, .72, .88) if fine else (.4, .8) if level else ())] + [(-1, 10.9, 0, 1)]; return [(r, sign * y, dep, c) for r, y, dep, c in q]
    f, b = side(-1, d["front"]), side(1, d["back"]); rows = f + [(-1, y, 0, 0) for y in span(-10.9, 10.9, step * 1.4)] + b[::-1] + [(82, y, 0, 0) for y in span(9.4, -9.4, step * 1.3)]
    rr = np.array([r for r, *_ in rows]); y = np.array([q[1] for q in rows]); dep = np.array([q[2] for q in rows]); corner = np.array([q[3] for q in rows]); rad = np.where(rr[:, None] > 0, rr[:, None], 103.4 + (top[None] - 103.4) * -rr[:, None])
    half = HALF - np.arcsin(GAP / rad); a = u[None] * half; Y = np.broadcast_to(y[:, None], rad.shape); P = np.stack([rad * np.sin(a), Y, rad * np.cos(a)], -1)
    return P, u, rad, Y, dep, corner, split, s


def block_shape(name, level):
    d = DESIGN[name]; P, u, rad, Y, dep, corner, split, s = block_points(d, level); mr, my = np.median(rad, 1), Y[:, 0]; tr, ty = np.roll(mr, -1) - np.roll(mr, 1), np.roll(my, -1) - np.roll(my, 1); nr, ny = ty, -tr; k = np.sign((nr * (mr - 96) + ny * my).sum()) / (np.hypot(nr, ny) + 1e-9); ang = np.arctan2(P[..., 0], P[..., 2]); n = np.stack([(nr * k)[:, None] * np.sin(ang), np.broadcast_to((ny * k)[:, None], rad.shape), (nr * k)[:, None] * np.cos(ang)], -1)  # the way in follows the section, never a split, or its corners would fold into spikes
    # how near a hard edge each point is, along the section and along the block
    seg = np.linalg.norm(np.roll(P, -1, 0) - P, axis=-1).mean(1); at = np.concatenate([[0], np.cumsum(seg)[:-1]]); whole_ = seg.sum(); c = at[corner > 0]; g = np.abs(at[:, None] - c[None]); near = np.minimum(g, whole_ - g).min(1)[:, None]; end = (1 - np.abs(u))[None] * 24.5; edge = np.minimum(near, end); ridge = np.exp(-edge / 1.5)
    pad = 1 - smooth(np.hypot(end, rad - PAD), 2.4, 5.0) * 1.0; pad = np.where(np.abs(Y) > 10, pad, 0); calm = np.where(np.abs(Y) < 9.7, np.where(rad < 84.5, .45, 1), 1) * (1 - pad)
    far = level == 2; cut = (.80 * (1 - hewn(P, 12, s)) + (0 if far else .55 * (1 - hewn(P, 4.6, s + 1))) + .16 * noise3(P, 2.2, s + 2)) * calm
    bite = smooth(noise3(P, 6.5, s + 3), .50, .72); cut = cut + ridge * (.35 + 2.1 * bite) * (1 - pad) * (rad > 83.4) + ridge * .30 * (rad <= 83.4)
    worn = smooth(noise3(P * (1, .2, 1), 9, s + 4), .24, .36); floor = dep[:, None] * worn * (1 - pad); cut = np.where(dep[:, None] > 0, cut * .85 + floor * 1.15, cut)  # a channel ends where the face around it has worn away
    if level < 2: reach = smooth(rad, 90, 101); cut = cut + split[None] * (.4 + 3.0 * reach) * np.where((rad < 84.5) | (rad < 90) & (np.abs(Y) > 9), .25, 1)
    return P - n * cut[..., None], u, rad, Y, dep, worn, n


def block(name, level):
    b = Build(); P, u, rad, Y, dep, worn, n = block_shape(name, level); Q = np.concatenate([P, P[:1]]); r, c = P.shape[:2]; i = np.arange(r * c).reshape(r, c); i = np.concatenate([i, i[:1]]); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); a = P.reshape(-1, 3); fn = np.cross(a[q[:, 2]] - a[q[:, 0]], a[q[:, 3]] - a[q[:, 1]]); out = (fn * n.reshape(-1, 3)[q[:, 0]]).sum() > 0; q = q if out else q[:, ::-1]
    # the two ends close the same skin, so the block is one solid
    pts, faces, base = [a], [tuple(x) for x in q], len(a); s = DESIGN[name]["seed"]
    for e, col in ((-1, 0), (1, c - 1)):
        loop = P[:, col]; m = np.array([loop[:, 0].mean(), 0, 95.5]); prev = i[:-1, col]; way = (out == (e < 0))
        for k in ((.62, .28) if level == 0 else (.5,) if level == 1 else ()):
            ring_ = m + (loop - m) * k; ring_[:, 0] -= e * .35 * noise3(ring_, 3, s + 9); pts.append(ring_); now = np.arange(base, base + r); base += r
            for j in range(r): w = (j + 1) % r; f = (prev[j], prev[w], now[w], now[j]); faces.append(f if way else f[::-1])
            prev = now
        pts.append(m[None]); [faces.append((prev[j], prev[(j + 1) % r], base) if way else (prev[(j + 1) % r], prev[j], base)) for j in range(r)]; base += 1
    b.add(np.concatenate(pts), faces, "stone"); dress(b, name, level, P, u, rad, Y, dep, worn, n); return b


def end_frame(e, r):
    """On the block's end wall at radius r: z out of the wall, y outward from the ring's middle."""
    a = e * HALF; out = V((math.sin(a), 0, math.cos(a))); side = V((math.cos(a), 0, -math.sin(a))) * e; p = out * r - side * GAP; x = out.cross(side); return Matrix(((x.x, out.x, side.x, p.x), (x.y, out.y, side.y, p.y), (x.z, out.z, side.z, p.z), (0, 0, 0, 1)))


def dress(b, name, level, P, u, rad, Y, dep, worn, n):
    """The metal: light rails in the gaps, clamps across them, a broken inlay in the innermost channel."""
    rnd = random.Random(DESIGN[name]["seed"])
    for e in (-1, 1):
        for y in (-8.6, 8.6):
            f = end_frame(e, 93.6) @ T((y * (1 if e < 0 else -1), 0, -.55))
            if level == 2:
                if y > 0: box(b, (3.2, 16, .5), f @ T((-y * (1 if e < 0 else -1), 0, 0)), "lampice", 0, seated=True)
                continue
            if level == 0: [box(b, (1.5, 3.9, .62), f @ T((0, k, 0)), "mech", .06) for k in (-6.3, -2.1, 2.1, 6.3)]; [box(b, (2.0, .7, .78), f @ T((0, k, 0)), "mech", .05) for k in (-8.4, -4.2, 0, 4.2, 8.4)]
            for k in (-6.3, -2.1, 2.1, 6.3) if level == 0 else (0,): box(b, (.5, 3.3 if level == 0 else 16, .08), f @ T((0, k, .62 if level == 0 else .5)), "lampice", 0)
    if level == 2: return
    for y, face in ((-13.0, 1), (13.0, -1)):  # clamps: a bow-tie of dark steel on this block's right end, reaching over to the next
        a = HALF; p = V((PAD * math.sin(a), y + face * .12, PAD * math.cos(a))); f = T(p) @ Matrix.Rotation(a, 4, "Y") @ (R(90, "X") if face > 0 else R(-90, "X"))
        slab(b, [(-3.1, -1.15), (-1.0, -.62), (1.0, -.62), (3.1, -1.15), (3.1, 1.15), (1.0, .62), (-1.0, .62), (-3.1, 1.15)], .42, f, "mech", .05)
        if level == 0: [lathe(b, [(.34, .40), (.34, .52), (.24, .58), (0, .58)], 8, f @ T((x, yy, 0)), "mech") for x in (-2.55, 2.55) for yy in (-.55, .55)]; box(b, (1.5, .16, .05), f @ T((0, 0, .42)), "lampice", 0)
    floor = np.flatnonzero((dep > 0) & (np.abs(rad[:, 0] - 87.6) < .9)); keep = [rnd.random() < .66 for _ in range(40)]
    for sign in (-1, 1):
        k = [i for i in floor if np.sign(Y[i, 0]) == sign]
        if len(k) < 2: continue
        lo, hi = k[0], k[-1]; c = 0
        while c < len(u) - 1:
            z = min(c + (4 if level == 0 else 2), len(u) - 1)
            if keep[c // (4 if level == 0 else 2) % 40] and worn[lo, c:z + 1].min() > .8: g = np.stack([(P[lo, c:z + 1] * .66 + P[hi, c:z + 1] * .34), (P[lo, c:z + 1] * .34 + P[hi, c:z + 1] * .66)]) + np.array([0, sign * .06, 0]); d = V(g[0, -1] - g[0, 0]); sheet(b, g, np.array([[0, sign, 0]]), "trim", ("light", d))
            c = z


# ---------- the steel ring
def inner(quarter):
    """A quarter of the turning ring: 12 plates over a dark core, light line on the inside edge, a counterweight block every fourth plate."""
    b = Build(); a0 = quarter * pi / 2; w = pi / 24
    def at(r, y, a): return np.stack(np.broadcast_arrays(r * np.sin(a), y, r * np.cos(a)), -1).astype(float)
    def band(r0, y0, r1, y1, a, z, slot, normal, k=2, trim=None): t = np.linspace(a, z, k + 1); g = np.stack([at(r0, y0, t), at(r1, y1, t)]); m = (a + z) / 2; nr = np.array([[normal[0] * math.sin(m), normal[1], normal[0] * math.cos(m)]]); sheet(b, g, nr, slot, (trim, (math.cos(m), 0, -math.sin(m))) if trim else None)
    for i in range(12):
        a, z = a0 + i * w, a0 + (i + 1) * w; e = .0022; heavy = i % 4 == 1
        for s in (-1, 1): band(79.1, s * .95, 80.6, s * .95, a, z, "mech", (0, s)); band(78.0, s * .62, 78.55, s * 1.30, a + e, z - e, "hullblack", (-.5, s)); band(78.55, s * 1.30, 80.2, s * 1.42, a + e, z - e, "hullblack", (0, s)); band(80.2, s * 1.42, 81.0, s * .90, a + e, z - e, "hullblack", (.7, s))
        band(81.0, -.90, 81.0, .90, a + e, z - e, "hullblack", (1, 0)); band(78.0, -.62, 78.0, .62, a, z, "trim", (-1, 0), 2, "light")
        if heavy:
            m = (a + z) / 2; f = T((79.6 * math.sin(m), 0, 79.6 * math.cos(m))) @ Matrix.Rotation(m, 4, "Y")
            for s in (-1, 1): g = f @ T((0, s * 1.3, 0)) @ R(-90 * s, "X"); slab(b, [(-2.6, -.75), (2.6, -.75), (1.9, .95), (-1.9, .95)], .55, g, "mech", .08); box(b, (2.6, .12, .05), g @ T((0, 0, .55)), "lampice", 0)
    return b


# ---------- standing stone, 14 m tall, middle at the origin; its carved face looks along -y
def standing(level=0):
    """A slab broken from its bed: a slanted top, a torn root, one carved channel with a thread of light."""
    n, m = (26, 20) if level == 0 else (4, 1); t = np.linspace(0, 1, m + 1)[:, None]; k = np.linspace(0, 1, n, endpoint=False) * 4; e = k % 1; side = k.astype(int); w = 2.3 * (1 - .20 * t) * (.45 + .55 * smooth(t, 0, .22)); d = 1.35 * (1 - .14 * t) * (.40 + .60 * smooth(t, 0, .26)); q = 2 * e - 1
    x = np.select([side == 0, side == 1, side == 2, side == 3], [q, q * 0 + 1, -q, q * 0 - 1]) * w; y = np.select([side == 0, side == 1, side == 2, side == 3], [q * 0 - 1, q, q * 0 + 1, -q]) * d; z = -7 + 14 * t + 0 * x; z = z + smooth(t, .8, 1) * (x * .42 - .5) + (1 - smooth(t, 0, .15)) * (noise3(np.stack([x, y, z * 0], -1), 1.4, 77) - .3) * 2.2
    P = np.stack([x, y, z], -1); o = np.stack([x / w, y / d, x * 0], -1); o /= np.linalg.norm(o, axis=-1, keepdims=True); cut = .42 * (1 - hewn(P, 3.0, 71)) + .22 * (1 - hewn(P, 1.1, 72)) + .1 * noise3(P, .7, 73) + .5 * smooth(np.minimum(np.abs(e - 0), np.abs(e - 1)) * -1, -.10, 0) * smooth(noise3(P, 2.4, 74), .45, .7); face = (y < -d + .01) & (np.abs(x) < .8); cut = np.where(face & (t > .2) & (t < .86), .16, cut); P = P - o * cut[..., None]
    b = Build(); i = np.arange((m + 1) * n).reshape(m + 1, n); j = np.roll(i, -1, 1); f = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4); top, bottom = P[-1].mean(0) + (0, 0, .1), P[0].mean(0) - (0, 0, .9); c = len(P.reshape(-1, 3)); b.add(np.concatenate([P.reshape(-1, 3), [top, bottom]]), [tuple(q) for q in f] + [(i[-1, k], j[-1, k], c) for k in range(n)] + [(j[0, k], i[0, k], c + 1) for k in range(n)], "stone")
    if level == 0:
        for z0 in (-3.4, -1.05, 1.3, 3.0): h = 2.1 if z0 < 3 else 1.1; f = T((0, 0, z0)); y = -1.35 * (1 - .14 * (z0 + 7 + h / 2) / 14) + .10; box(b, (.62, .16, h), f @ T((0, y, 0)), "mech", .03); box(b, (.10, .06, h - .3), f @ T((0, y - .09, .15)), "lampice", 0)
    return b


# ---------- placing
ORDER = "abcacbabcbac"; SLIP = 10  # which block has slid out (counted clockwise from the top, seen from the avenue)
def spots():
    """(design, matrix) for each block. Every other one is turned back to front, so no two neighbors match."""
    out = []; r = random.Random(5)
    for i, k in enumerate(ORDER):
        m = R(30 * i, "Y") @ T((0, r.uniform(-1.1, 1.1), r.uniform(0, 1.9)))  # settled unevenly, never inward: the steel ring turns there
        if i == SLIP: m = m @ T((0, -2.0, 14)) @ T((0, 0, 96)) @ R(3.5, "Y") @ R(2, "X") @ T((0, 0, -96))
        out.append((k, m @ R(180, "Z") if i % 2 else m))
    return out


def avenue():
    """(pair, matrix, height, place). The pairs close in from 60 to 30 m off the axis; tall and short alternate."""
    r = random.Random(9); out = []
    for i in range(12):
        far = 60 + 50 * i; off = 30 + 30 * i / 11
        for s in (-1, 1): h = min(20, max(8, 13.5 + 4.5 * math.sin(i * 2.1 + s) + r.uniform(-2.5, 2.5))); k = h / 14; p = V((s * (off + r.uniform(-1.5, 1.5)), -far + r.uniform(-3, 3), r.uniform(-4, 1))); m = T(p) @ R(s * 90 + r.uniform(-16, 16), "Z") @ R(r.uniform(-5, 5), "X") @ R(r.uniform(-4, 4), "Y") @ Matrix.Diagonal((k ** .7, k ** .7, k, 1)); out.append((i, m, h, p))
    return out


def far_gate():
    b = Build(); parts = {k: block(k, 2) for k in "abc"}
    for k, m in spots(): b.merge(parts[k], m)
    s = standing(1)
    for _, m, _, _ in avenue(): b.merge(s, m)
    a = np.linspace(0, 2 * pi, 31); g = lambda r, y: np.stack([r * np.sin(a), a * 0 + y, r * np.cos(a)], -1)
    for s_ in (-1, 1): sheet(b, np.stack([g(78, s_ * 1.3), g(81, s_ * 1.3)]), np.array([[0, s_, 0]]), "hullblack")
    sheet(b, np.stack([g(78, -1.3), g(78, 1.3)]), -g(1, 0)[:1] * 0 + np.array([[0, 0, 0]]), "trim", ("light", (1, 0, 0))); return b


if __name__ == "__main__":
    fresh(); q = "quick" in ARGS; near = [block(k, 0).make(f"block{k}_LOD0", 40, small=1.2) for k in "abc"]; mid = [block(k, 1).make(f"block{k}_LOD1", 40, small=1.2) for k in "abc"]; st = standing().make("stone_LOD0", 40, small=1.2); far = far_gate().make("gate_LOD2", 30, small=99)
    pv = empty("PV_inner", axis="z", open=360.0, time=90.0, move="spin"); steel = [inner(i).make("inner" + ("", "b", "c", "d")[i] + "_LOD0", small=1.2) for i in range(4)]
    a = np.arange(72) * 2 * pi / 72; film = obj("film_LOD0", [(0, 0, 0)] + [(r * math.sin(t), 0, r * math.cos(t)) for r in (40, 80) for t in a], [(0, 1 + (i + 1) % 72, 1 + i) for i in range(72)] + [(1 + i, 1 + (i + 1) % 72, 73 + (i + 1) % 72, 73 + i) for i in range(72)], "film", None, True); uv = film.data.uv_layers.new(name="UVMap").data
    for l in film.data.loops: c = film.data.vertices[l.vertex_index].co; uv[l.index].uv = (.5 + c.x / 160, .5 + c.z / 160)
    print({o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in near + mid + steel + [st, far, film]}, "film faces", tuple(film.data.polygons[0].normal))
    for o in near + mid: e = o.data.edges; v = np.array([w.co for w in o.data.vertices]); ij = np.array([k.vertices[:] for k in e]); print(o.name, "longest edge", round(float(np.linalg.norm(v[ij[:, 0]] - v[ij[:, 1]], axis=1).max()), 1), "size", [round(float(x), 1) for x in np.ptp(v, 0)], "nearest the axis", round(float(np.hypot(v[:, 0], v[:, 2]).min()), 2), "(steel ring ends at 81)")
    if "raw" not in ARGS:
        for o in near + mid + [st, far]: bake_vertex([o], 6, 8 if q else 48)  # one at a time: the designs share one spot in space
        bake_vertex(steel, 6, 8 if q else 48); settle(near + mid + steel + [st, far], 12, 256)
    [hang(o, pv) for o in steel]; place = Placements("gate.glb"); solid = [empty("TR_film", scale=80)]
    for i, (k, m) in enumerate(spots()):
        place.place("block" + k, f"ring{i}", m)
        for j, h in enumerate((-7.5, 7.5)): t = m @ R(h, "Y") @ T((0, 0, 96)); solid.append(empty(f"CB_block{i:02d}{'ab'[j]}", t.translation, t.to_quaternion(), (12.4, 12.8, 13.2)))
    for i, m, h, p in avenue(): place.place("stone", f"pair{i}", m); solid.append(empty(f"CC_stone{i:02d}{'l' if p.x > 0 else 'r'}", p, (0, 0, 0), (2.3 * (h / 14) ** .7, 2.3 * (h / 14) ** .7, h / 2 - 1)))
    place.save("gate")
    if "raw" not in ARGS: export("gate", near + mid + steel + [st, film] + solid); export("gate-far", [far])
    if "look" in ARGS:
        kit = [];
        for o in near + mid + [st]: o.hide_render = True
        for k, o in zip("abc", near): c = o.copy(); c.name = "block" + k; bpy.context.collection.objects.link(c); kit.append(c)
        c = st.copy(); c.name = "stone"; bpy.context.collection.objects.link(c); kit.append(c); film.hide_render = True; far.hide_render = "far" not in ARGS
        if "far" in ARGS: [setattr(o, "hide_render", True) for o in steel]
        parts = {o.name: o for o in kit}; views = [((-150, -430, 60), (0, 0, 0), 40), ((-38, -95, -52), (-60, 0, -70), 45), ((52, -30, 92), (30, -8, 92), 45), ((0, -640, 4), (0, 0, 0), 24), ((-19, -122, 3), (-31, -110, -2), 55), ((46, -36, 60), (62, -5, 74), 45), ((8, -14, 88), (25, -8, 90), 50), ((260, 160, 40), (0, 0, 0), 45)]
        for i in [int(a) for a in ARGS if a.isdigit()] or range(len(views)): preview("gate" + ("-far" if "far" in ARGS else "") + f"-v{i}", [manned(views[i])], samples=32, placements=None if "far" in ARGS else place, kit=kit, exposure=.8 if "bright" in ARGS else 0)
