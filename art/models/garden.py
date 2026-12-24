"""The Garden (DESIGN.md 3.4): a glass dome on an asteroid, nine gold trees, a still pool. Writes garden.glb, garden-far.glb, garden.json.
Blender axes: the entrance looks along -Y, so section 3's (x, y, z) is (x, -z, y) here. Words after `--`: `far` skips the far file,
`rock`, `arch` preview only that part, `quick` bakes with few samples."""
import os, sys, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *
from mathutils import kdtree
from rocks import beds, cell3, chunks, craters, noise3, settle, shade, solid, step, stone_uv, thin, tone
from trees import KINDS, ground, show_leaves, skeleton, tree

DOME, RISE = 22.0, 3.0                     # radius, height of its center: the dome springs from the top of the collar
POOL = (0.0, 3.0, 10.0, 6.5)               # center x, y, half sizes
GATE_Z, HOLE = 4.0, 4.0                    # center height and clear radius of the entrance iris
FLOOR = 18.6                               # radius where the steps begin
# kind, x, y, turn, size. The middle stays open: from the entrance you see pool, tall tree and the sky above it.
TREES = [("c", 0, 9.7, .3, 1), ("b", -13.3, 1.6, 2.2, 1), ("b", 13.5, 5.2, 4.4, .94), ("b", 10.9, -10.2, 1.0, .86), ("a", -9.4, -11.2, .4, 1.08), ("a", -15.2, -5.4, 3.0, .92), ("a", 15.5, -3.4, 5.1, 1), ("a", -9.2, 13.4, 1.9, 1.12), ("a", 9.6, 13.7, 3.9, .96)]
rng = np.random.RandomState(41)


def polar(r, a, z=0): return np.array([r * math.cos(a), r * math.sin(a), z])
def dome_at(az, el, r=DOME): return np.array([r * math.cos(el) * math.cos(az), r * math.cos(el) * math.sin(az), RISE + r * math.sin(el)])


def volume(v, f):
    """Signed volume inside a skin: below zero when its faces look inward."""
    v = np.array(v, float); v = v - v.mean(0); return sum(float(np.dot(v[q[0]], np.cross(v[q[i]], v[q[i + 1]]))) for q in f for i in range(1, len(q) - 1))


class Build:
    """Collects plain geometry with a slot per face and, where wanted, its own UVs."""
    def __init__(s): s.v, s.f, s.s, s.uv = [], [], [], {}
    def add(s, v, f, slot_, uv=None):
        b = len(s.v); s.v += [tuple(map(float, p)) for p in v]
        for i, q in enumerate(f):
            if uv is not None: s.uv[len(s.f)] = uv[i]
            s.f.append(tuple(b + k for k in q)); s.s.append(slot_ if isinstance(slot_, str) else slot_[i])
    def sweep(s, rings, slot_, closed=False, caps=True, strip=None, hide=()):
        """A skin over rings with the same number of points. `strip` maps the side with that number onto a strip of the trim sheet: {side: strip}.
        `hide` names sides nobody can see."""
        n, m = len(rings), len(rings[0]); v = [p for g in rings for p in g]; f, sl, uv, along = [], [], [], 0; own = strip or {}
        for i in range(n if closed else n - 1):
            j = (i + 1) % n; go = float(np.linalg.norm(np.array(rings[j][0]) - np.array(rings[i][0]))) / SCALE["trim"]
            for k in range(m):
                l = (k + 1) % m; f.append((i * m + k, i * m + l, j * m + l, j * m + k))
                if k in own: a, b = STRIPS[own[k]]; sl.append("trim"); uv.append(((along, a + .004), (along, b - .004), (along + go, b - .004), (along + go, a + .004)))
                else: sl.append(slot_); uv.append(None)
            along += go
        sides = len(f); f += [] if closed else [tuple(range(m))[::-1], tuple(range((n - 1) * m, n * m))]; turn = volume(v, f) < 0; keep = [i for i in range(len(f)) if (i % m not in hide if i < sides else caps)]; sl += [slot_] * 2; uv += [None] * 2
        f, sl, uv = ([q[i] for i in keep] for q in (f, sl, uv))
        if turn: f = [q[::-1] for q in f]; uv = [q and q[::-1] for q in uv]  # every skin looks outward, whichever way its rings run
        base = len(s.f); s.add(v, f, sl)
        for i, q in enumerate(uv):
            if q is not None: s.uv[base + i] = q
    def make(s, name, sharp=34, skip=("trim", "leaf", "water", "film", "bark")):
        names = sorted(set(s.s)); o = obj(name, s.v, s.f, names, [names.index(q) for q in s.s]); me = o.data; box_uv(o, skip); bm = bmesh.new(); bm.from_mesh(me); lay = bm.loops.layers.uv["UVMap"]; bm.faces.ensure_lookup_table()
        for i, q in s.uv.items():
            for l, c in zip(bm.faces[i].loops, q): l[lay].uv = c
        bm.to_mesh(me); bm.free(); shade(me, sharp); return o


# ---------- the asteroid
# Broken slabs that stand up behind and beside the dome: center, half sizes, turn (degrees about x, y, z). All lean the same way, as beds do.
CRAG = [((33, 31, -3), (9, 15, 8), (24, 14, 35)), ((25, 40, -3), (6, 11, 6), (18, 20, 20)), ((44, 22, -4), (7, 10, 7), (30, 8, 50)), ((-6, 45, -4), (7, 12, 6), (26, 14, 75)), ((-27, 39, -3), (9, 14, 8), (24, 14, 100)), ((-41, 26, -4), (6, 11, 6), (20, 20, 125)), ((52, 4, -5), (6, 9, 7), (26, 12, 12))]


def asteroid(voxel):
    """160 x 130 x 110 m: a wide flat top, cliffs in beds of uneven thickness that step inward below, a broken keel off center."""
    r = np.random.RandomState(77); a = np.arange(13) / 13 * 2 * pi + r.uniform(-.17, .17, 13); tilt = r.uniform(-.62, -.10, 13); n = np.stack([np.cos(a) * np.cos(tilt), np.sin(a) * np.cos(tilt), np.sin(tilt)], 1); off = np.sqrt((n[:, 0] * 85) ** 2 + (n[:, 1] * 70) ** 2) * r.uniform(.86, 1.0, 13)
    a2 = np.arange(9) / 9 * 2 * pi + r.uniform(-.25, .25, 9); t2 = r.uniform(-1.05, -.72, 9); n2 = np.stack([np.cos(a2) * np.cos(t2), np.sin(a2) * np.cos(t2), np.sin(t2)], 1); keel = np.array([12, 6, -104.0]); off2 = n2 @ keel + r.uniform(1, 7, 9); N = np.vstack([n, n2]).astype(np.float32); O = np.r_[off, off2].astype(np.float32)
    turns = [np.array(Euler([math.radians(q) for q in t]).to_matrix(), np.float32) for _, _, t in CRAG]

    @chunks
    def field(p):
        w = p + 5.5 * np.stack([noise3(p, 1 / 48, 2, 300 + k) for k in range(3)], 1); d = (w @ N.T - O).max(1); q = np.hypot(p[:, 0], p[:, 1]); rim = step(30, 46, q)
        fall = noise3(p * (1, 1, 0), 1 / 26, 3, 310); top = -rim * (2.2 + 2.6 * np.round(np.clip(fall * 2.2 + .6, 0, 3))) + .22 * noise3(p * (1, 1, 0), 1 / 5, 3, 311) * step(24.5, 28, q) - 2.6 * (1 - step(21.8, 22.6, q)) - .06
        top = np.where((np.abs(p[:, 0]) < 3.6) & (p[:, 1] < 0) & (q < 25.2), -1.6, top); d = np.maximum(d, p[:, 2] - top)  # room for the lower curve of the entrance ring
        for (c, half, turn), T in zip(CRAG, turns):
            near = np.abs(p - np.array(c, np.float32)).max(1) < 34
            if near.any(): e = (p[near] + .30 * (w[near] - p[near]) - np.array(c, np.float32)) @ T; e = e + .9 * cell3(p[near], 1 / 6.5, 325, (1, 1, 1.6))[2][:, None] * np.array([1, .8, .5], np.float32); k = np.abs(e) - np.array(half, np.float32); ledge = beds(e[:, 2], 2.2, 326, 24) * 1.3; box = np.maximum(np.maximum(k[:, 0], k[:, 1]) + ledge, np.maximum(k[:, 2], (e[:, 0] * .55 + e[:, 1] * .25 + e[:, 2] * .80) - half[2] * .95)); d[near] = np.minimum(d[near], np.maximum(box, 25.6 - q[near]))
        return d.astype(np.float32)
    spots = []
    for i in range(20):
        c = polar(1, r.uniform(0, 2 * pi)) * (80, 66, 0) * 1.2; c[2] = -r.uniform(4, 80); away = np.array([10, 5, -45.0]); t = np.linspace(0, 1, 160)[:, None]; line = (c * (1 - t) + away * t).astype(np.float32); spots.append((line[np.argmax(field(line) < 0)], 3 + 11 * r.rand() ** 1.8, r.uniform(.20, .34)))
    spots += [((-33, -24, -2.6), 6, .3), ((22, -40, -3.2), 7.5, .28), ((-14, -47, -4), 4, .3)]
    def detail(p, d):
        w = p + 3.2 * np.stack([noise3(p, 1 / 27, 3, 330 + k) for k in range(3)], 1); q = np.hypot(p[:, 0], p[:, 1]); keep = np.maximum(.42 * step(27, 40, q), step(-4, -11, p[:, 2])); keep = np.maximum(keep, .10 * step(1.5, 4, p[:, 2])); hard = step(-.4, .5, noise3(p, 1 / 40, 2, 340)); torn = step(-.2, .4, noise3(p, 1 / 30, 2, 341))
        side = step(-1, -7, p[:, 2]); d = d + side * 5.6 * beds(w[:, 2] + w[:, 0] * .07 - w[:, 1] * .05, 8.5, 350) * (.3 + .7 * hard)
        for f, amp, k in ((1 / 27, 4.4, 0), (1 / 11, 1.9, 1), (1 / 4.6, .8, 2)):
            f1, f2, face, _ = cell3(w, f, 360 + k, (1, 1, 1.45)); g = amp * ((.9, .30, .15)[k] + (.1, .70, .85)[k] * torn) * keep; d = d + g * face + g * .5 * (1 - step(0, .09, f2 - f1)) * step(-.1, .5, noise3(p, 1 / 28, 2, 370 + k))
        return craters(p, d, spots) + .16 * noise3(p, 1 / 2.6, 2, 380) * keep
    o = solid(field, (-96, -82, -120), (96, 82, 18), voxel, 8.0, "asteroid", detail); print("asteroid", len(o.data.polygons), "faces, size", [round(x) for x in o.dimensions]); return o


# ---------- inside: floor, pool, steps, mounds, fallen leaves
def ring_block(b, profile, a0, a1, segs, slot_, wear=.02, seed=0, joint=.02, chip=0, center=(0, 0), caps=True, hide=()):
    """One stone of a ring: a section turned about the middle, with its two ends drawn in a little so the joint is a real groove, and worn unevenly."""
    gap = joint if caps else 0; pro = np.array(profile, float);  # without end faces the stones touch at the bottom of the groove
    mid = pro.mean(0); r0 = pro[:, 0].mean(); ch = joint * 1.6 / r0; angles = np.r_[a0 + gap / 2 / r0, np.linspace(a0 + gap / 2 / r0 + ch, a1 - gap / 2 / r0 - ch, segs + 1), a1 - gap / 2 / r0]; rings = []
    for i, a in enumerate(angles):
        end = i in (0, len(angles) - 1); q = pro - np.sign(pro - mid) * (joint * 1.1 if end else 0); g = np.stack([center[0] + q[:, 0] * math.cos(a), center[1] + q[:, 0] * math.sin(a), q[:, 1]], 1); k = noise3((g * 1.0).astype(np.float32), 1.3, 3, 500 + seed); g = g + (g - np.array([center[0] + mid[0] * math.cos(a), center[1] + mid[0] * math.sin(a), mid[1]])) * (np.clip(-np.abs(k) * wear * 2.2, -.4, 0))[:, None]
        if chip and end: g[-2:] += (0, 0, -chip); g[0] += (0, 0, -chip * .4)
        rings.append(g[::-1])
    b.sweep(rings, slot_, caps=caps, hide=hide)


def paving(b, near):
    """Polished slabs laid from the oval pool out to the round steps, each with its own stone, a hair out of level, heaved where roots push."""
    rows, x0, y0, ax, ay = 5, *POOL; ax += .72; ay += .72; inner = lambda a: np.array([x0 + ax * math.cos(a), y0 + ay * math.sin(a)]); outer = lambda a: np.array([math.cos(a), math.sin(a)]) * (FLOOR + .05)
    def pt(a, t):  # the ring lines bend from oval to round; outer angles are matched by the direction from the middle of the pool
        i = inner(a); d = i - (x0, y0); d = d / np.linalg.norm(d); o = np.array([x0, y0]); k = o @ d; far = o + d * (-k + math.sqrt(k * k - o @ o + (FLOOR + .05) ** 2)); return i * (1 - t) + far * t
    if not near: b.add([(0, 0, 0)] + [polar(FLOOR + 1, i / 32 * 2 * pi) for i in range(32)], [(0, 1 + i, 1 + (i + 1) % 32) for i in range(32)], "floor", [((0, 0), (1, 0), (1, 1))] * 32); return
    foot = [(np.array([x, y]), KINDS[k]["mound"][0] * s) for k, x, y, _, s in TREES]
    for i in range(rows):
        n = (30, 34, 38, 42, 46)[i]; shift = rng.rand()
        for j in range(n):
            q = [pt((j + shift + u) / n * 2 * pi, (i + v) / rows) for u, v in ((0, 0), (0, 1), (1, 1), (1, 0))]; c = np.mean(q, 0); near_ = min(((np.linalg.norm(c - f) - R), R) for f, R in foot); push = float(1 - step(-.6, 1.5, near_[0]))
            if near_[0] < -1.25: continue  # the mound stands here
            if push > .5 and rng.rand() < .28: continue  # a slab gone, bare rock below
            h = rng.uniform(-.006, .006) + push * rng.uniform(.01, .11); gx, gy = rng.normal(0, .0016, 2) + push * rng.normal(0, .045, 2); turn = rng.randint(4) * pi / 2 + rng.normal(0, .06); ou, ov = rng.rand(2) * 3; up, uv = [], []
            for w, z in ((.010, -.14), (.010, -.012), (.022, 0)):
                for p in q: e = p + (c - p) / np.linalg.norm(c - p) * w * 1.4; dx, dy = e - c; up.append((*e, z + h + gx * dx + gy * dy))
            v = np.array(up); tex = lambda p: ((p[0] * math.cos(turn) - p[1] * math.sin(turn)) / 3 + ou, (p[0] * math.sin(turn) + p[1] * math.cos(turn)) / 3 + ov); f = [(8, 9, 10, 11)] + [(l + k, l + (k + 1) % 4, l + 4 + (k + 1) % 4, l + 4 + k) for l in ((0, 4) if push > .05 else (4,)) for k in range(4)]; f = f if volume(v, f) > 0 else [g[::-1] for g in f]; b.add(v, f, "floor", [[tex(v[k]) for k in g] for g in f])
    for x in np.arange(-3.9, 3.8, 1.3):  # the short way from the entrance to the first ring
        for y in (-20.4, -19.4): v = np.array([(x + .01, y + .01, -.012), (x + 1.29, y + .01, -.012), (x + 1.29, y + .99, -.012), (x + .01, y + .99, -.012)]) + (0, 0, rng.uniform(0, .008)); v = np.vstack([v, v[:2] - (0, 0, .25)]); b.add(v, [(0, 1, 2, 3), (4, 5, 1, 0)][:2 if y < -20 else 1], "floor", [[(v[k][0] / 3 + x, (v[k][1] + v[k][2]) / 3) for k in q] for q in ((0, 1, 2, 3), (4, 5, 1, 0))])
    m = 48  # bare rock under the slabs, seen where one is gone
    g = [[(*pt(i / m * 2 * pi, t), -.13 + .05 * rng.rand()) for i in range(m)] for t in (0, .33, .66, 1.03)] + [[(*polar(21.5, math.atan2(*(pt(i / m * 2 * pi, 1)[::-1])))[:2], -.13) for i in range(m)]]; v = [p for q in g for p in q]; b.add(v, [(i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(4) for j in range(m)], "rock")


def oval(k, z, n, grow=0): return [(POOL[0] + (POOL[2] * k + grow) * math.cos(i / n * 2 * pi), POOL[1] + (POOL[3] * k + grow) * math.sin(i / n * 2 * pi), z) for i in range(n)]


def pool(b, near):
    """The rim stones, a stepped basin, and lamps set into its wall, waiting under the water."""
    n = 64 if near else 24
    if not near: g = oval(1, .05, n); b.add(g, [tuple(range(n))], "lampgold"); return  # from far the pool is the gold spark in the glass
    for j in range(36):
        a0, a1 = j / 36 * 2 * pi, (j + 1) / 36 * 2 * pi; rings = []; lift = rng.uniform(-.008, .014)
        for i, t in enumerate((0, .03, .5, .97, 1)):
            a = a0 + (a1 - a0) * t; e = .018 if i in (0, 4) else 0; at = lambda g, z: np.array([POOL[0] + (POOL[2] + g) * math.cos(a), POOL[1] + (POOL[3] + g) * math.sin(a), z]); wear = abs(float(noise3(at(0, 0)[None].astype(np.float32), 1.1, 3, 520)[0])) * .03; rings.append([at(.70, -.2), at(.70, .030 + lift - e), at(.66, .045 + lift - e), at(.05 + wear, .045 + lift - e), at(wear * .6, .012 + lift - e - wear * .5), at(0, -.2)])
        b.sweep(rings, "stone", caps=False, hide=(5,))
    rows = [oval(1, -.10, n, .01), oval(1, -.50, n), oval(1, -.52, n, -.62), oval(1, -1.15, n, -.70), oval(.55, -1.22, n), oval(.1, -1.24, n)]; v = [p for q in rows for p in q]; f = [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n)[::-1] for i in range(5) for j in range(n)] + [tuple(range(5 * n, 6 * n))]
    b.add(v, f, ["stone"] * (3 * n) + ["floor"] * (2 * n + 1), [[(v[k][0] / 3, v[k][1] / 3) for k in q] for q in f])
    for j in range(20):  # lamps: a small dark frame with a lit face, on the wall under the ledge
        a = (j + .5) / 20 * 2 * pi; c = np.array([POOL[0] + (POOL[2] - .69) * math.cos(a), POOL[1] + (POOL[3] - .69) * math.sin(a), -.80]); nrm = np.array([-math.cos(a) / (POOL[2] - .7), -math.sin(a) / (POOL[3] - .7), 0]); nrm /= np.linalg.norm(nrm); t = np.array([-nrm[1], nrm[0], 0]); u = np.array([0, 0, 1.0]); box = lambda w, h, d: [c + t * x * w + u * y * h + nrm * d for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        b.sweep([box(.30, .10, -.06), box(.30, .10, .05), box(.27, .07, .06), box(.27, .07, .035)], "mech", caps=False); b.add(box(.27, .07, .035), [(0, 1, 2, 3)], "lampgold")


def water():
    n = 64; v = [(POOL[0], POOL[1], -.045)] + oval(.5, -.045, n) + oval(1, -.045, n, .012); f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]; o = obj("pool_LOD0", v, f, "water", smooth=True); uv = o.data.uv_layers.new(name="UVMap")
    for l in o.data.loops: p = o.data.vertices[l.vertex_index].co; uv.data[l.index].uv = (.5 + (p.x - POOL[0]) / (2 * POOL[2] + .03), .5 + (p.y - POOL[1]) / (2 * POOL[3] + .03))
    return o


def tiers(b):
    """Four rows of worn stone steps around the garden. In two places they have fallen in, and the pieces lie below."""
    skip = math.asin(5.6 / 20); fallen = [(2.55, .30), (.42, .22)]; tops = {}
    for i in range(4):
        r0, z1 = FLOOR + .02 + .66 * i, .5 * (i + 1); n = 40 + 2 * i; shift = rng.rand(); start = -pi / 2 + skip; span = 2 * pi - 2 * skip
        for j in range(n):
            a0, a1 = start + span * j / n, start + span * (j + 1) / n; am = (a0 + a1) / 2; hurt = max(1 - abs((am - c + pi) % (2 * pi) - pi) / w for c, w in fallen)
            if hurt > 0 and rng.rand() < .30 + .5 * hurt and i > 0: continue
            drop = rng.uniform(0, .02) + max(hurt, 0) * rng.uniform(0, .12); w = .035 + .05 * rng.rand(); prof = [(r0, -.12), (r0 + .012, z1 - .5), (r0 + .03, z1 - w * 1.2), (r0 + w, z1 - .015), (r0 + w + .16, z1), (r0 + .74, z1), (r0 + .74, -.12)]; prof = [(x, z - drop) for x, z in prof]
            ring_block(b, prof, a0, a1, 1, "stone", .06, seed=i * 50 + j, joint=.022, chip=rng.uniform(.02, .10) if rng.rand() < .3 else 0, hide=(0, 6))
    for c, w in fallen:
        for _ in range(16): a = c + rng.normal(0, w * .55); size = rng.uniform(.14, .48); chunk(b, polar(FLOOR - .15 - rng.rand() ** 1.6 * 1.9, a, size * .32), size, "stone")


def chunk(b, at, size, slot_):
    """A broken piece of stone: the hull of a few points of a box."""
    bm = bmesh.new(); s = np.array([1, .8, .55]) * size
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1): bm.verts.new((s * (x, y, z) * .5 * rng.uniform(.62, 1.0, 3)).tolist())
    for _ in range(4): bm.verts.new((s * rng.uniform(-.5, .5, 3)).tolist())
    out = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS"); bm.normal_update(); bm.verts.index_update(); m = Euler((rng.normal(0, .22), rng.normal(0, .22), rng.uniform(0, 6.3))).to_matrix(); b.add([V(at) + m @ v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], slot_); bm.free()


def mounds(b):
    """Living rock that breaks through the floor under each tree, shaped by the function the roots follow."""
    for kind, x, y, turn, s in TREES:
        R, H = KINDS[kind]["mound"]; n, rows = (34, 10) if kind == "c" else (26, 8) if kind == "b" else (18, 6); q = np.r_[np.linspace(0, 1, rows) ** .85, 1.12, 1.32]; g = []
        for i, t in enumerate(q):
            a = np.arange(n) / n * 2 * pi + (i % 2) * pi / n; wob = 1 + .16 * noise3(np.stack([np.cos(a), np.sin(a), 0 * a + i * .1], 1).astype(np.float32), 1.6, 3, 540 + int(x * 3)) * (t > .5); px, py = np.cos(a) * R * t * wob, np.sin(a) * R * t * wob; z = ground(kind, px, py) + H; z -= (.22 if i == rows else 1.25 if i > rows and kind == "c" else .4 if i > rows else 0); c, d = math.cos(turn), math.sin(turn); g.append(np.stack([x + (px * c - py * d) * s, y + (px * d + py * c) * s, z * s], 1))
        v = np.vstack(g); f = []
        for i in range(len(q) - 1):
            for j in range(n): k = (j + 1) % n; f += [(i * n + j, (i + 1) * n + j, (i + 1) * n + k), (i * n + j, (i + 1) * n + k, i * n + k)] if i % 2 else [(i * n + j, (i + 1) * n + j, i * n + k), (i * n + k, (i + 1) * n + j, (i + 1) * n + k)]
        f = [t for t in f if len({tuple(np.round(v[k], 5)) for k in t}) == 3]; b.add(v, f, "rock", [[(v[k][0] / 4, v[k][1] / 4) for k in t] for t in f])  # a finer cut of the stone picture, since people stand right here


def litter():
    """Leaves that have fallen: thick along the steps and around the trees, a few on the water. A mesh of its own, so the site can keep it out of the wind."""
    v, f, uv, col = [], [], [], []; fans = json.load(open(os.path.join(TEX, "leaf-single.json")))
    def fan(x, y, z, size, tilt):
        """One leaf: five corners cut close around one leaf of the picture."""
        m = Euler((rng.normal(0, tilt), rng.normal(0, tilt), rng.uniform(0, 2 * pi))).to_matrix(); b = len(v); pts = fans[rng.randint(len(fans))]; curl = rng.uniform(-.25, .55) * size; v.extend(V((x, y, z)) + m @ V((q[0] * size, (q[1] - .5) * size, curl * (abs(q[0]) + .3 * (q[1] > .9)) * .4)) for q in pts); f.append(tuple(range(b, b + 5))); uv.extend((q[2], q[3]) for q in pts); col.append((rng.uniform(.55, 1), rng.rand()))
    def drop(x, y, z, size, tilt=.10):
        """A few leaves lying together, now and then a whole twig."""
        if rng.rand() < .16: return lay(x, y, z, size, tilt)
        for _ in range(rng.randint(1, 4)): dx, dy = rng.normal(0, .16, 2); fan(x + dx, y + dy, z + rng.uniform(0, .02) * (tilt > .05), rng.uniform(.105, .15), tilt * 1.6)
    def lay(x, y, z, size, tilt=.10):
        a = rng.uniform(0, 2 * pi); m = Euler((rng.normal(0, tilt), rng.normal(0, tilt), a)).to_matrix(); b = len(v); fold = rng.uniform(.02, .10) * size
        v.extend(V((x, y, z)) + m @ V((sx * size / 2, sy * size / 2, fold * (sx == sy))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))); f.append((b, b + 1, b + 2, b + 3)); cu, cv = rng.randint(2), rng.randint(2); uv.extend(((cu + p) / 2, (cv + q) / 2) for p, q in ((.01, .01), (.99, .01), (.99, .99), (.01, .99))); col.append((rng.uniform(.55, 1), rng.rand()))
    drift = [(a, rng.uniform(.05, .22)) for a in (2.6, .5, 3.9, 5.6, 1.6, 3.2, .1, 2.1)]
    for i in range(150):  # drifts blown against the lowest step, many deep in the middle, single leaves at the edge
        a, w = drift[min(int(rng.rand() ** 1.3 * 8), 7)]; a += rng.normal(0, w); d = rng.exponential(.40)
        if abs((a + pi / 2 + pi) % (2 * pi) - pi) > .36 and FLOOR - .12 - d > 12: drop(*polar(FLOOR - .12 - d, a)[:2], .03 + rng.uniform(0, .10) * math.exp(-d), rng.uniform(.26, .42), .16)
    for i in range(55): a = rng.uniform(0, 2 * pi); k = rng.randint(1, 4); drop(*polar(FLOOR + .02 + .66 * k + rng.uniform(.2, .5), a)[:2], .5 * (k + 1) + .035, rng.uniform(.24, .38), .08) if abs((a + pi / 2 + pi) % (2 * pi) - pi) > .36 else None
    for kind, x, y, turn, s in TREES:
        R, H = KINDS[kind]["mound"]
        for _ in range(18 if kind == "a" else 32):
            a, d = rng.uniform(0, 2 * pi), R * rng.uniform(.35, 1.9); lx, ly = d * math.cos(a), d * math.sin(a); c, e = math.cos(turn), math.sin(turn); px, py = x + (lx * c - ly * e) * s, y + (lx * e + ly * c) * s; z = float(ground(kind, np.array([lx]), np.array([ly]))[0] + H) * s if d < R else 0; wet = ((px - POOL[0]) / (POOL[2] + .1)) ** 2 + ((py - POOL[1]) / (POOL[3] + .1)) ** 2 < 1 and d > R
            if wet and rng.rand() < .55 or math.hypot(px, py) > FLOOR - .2: continue
            drop(px, py, -.030 if wet else z + .045, rng.uniform(.24, .42), .012 if wet else .12)
    o = obj("litter_LOD0", v, f, "leaf"); o.data.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uv, np.float32).ravel()); c = o.data.color_attributes.new("Col", "FLOAT_COLOR", "CORNER"); c.data.foreach_set("color", np.concatenate([np.tile((a, 0, p, 1), (len(g), 1)) for (a, p), g in zip(col, f)]).astype(np.float32).ravel()); o.data.color_attributes.active_color = c; o.data.color_attributes.render_color_index = 0
    o.data.normals_split_custom_set_from_vertices([(0, 0, 1)] * len(v)); return o


# ---------- the shell: collar, entrance, ribs, glass
def collar(b, near):
    skip = math.asin(5.0 / 24); start, span = -pi / 2 + skip, 2 * pi - 2 * skip; n = 36 if near else 30; prof = [(24.95, -1.4), (24.95, .32), (24.72, .52), (24.30, .62), (24.12, 2.28), (24.42, 2.46), (24.42, 2.92), (24.34, 3.0), (21.42, 3.0), (21.34, 2.94), (21.34, -.2)] if near else [(24.9, -1.4), (24.8, .5), (24.15, 2.3), (24.4, 3), (21.4, 3), (21.4, -.2)]
    if not near: b.sweep([[(r * math.cos(a), r * math.sin(a), z) for r, z in prof[::-1]] for a in np.linspace(start, start + span, n + 1)], "stone"); return
    for j in range(n): ring_block(b, [(r, z - (0 if z < 0 else rng.uniform(0, .01))) for r, z in prof], start + span * j / n, start + span * (j + 1) / n, 2, "stone", .012, seed=300 + j, joint=.035, chip=rng.uniform(.05, .22) if rng.rand() < .25 else 0, caps=False, hide=(10,))


def drum(profile, a, off=0):
    """A ring section around the entrance axis: (radius, y) at angle `a`."""
    return [(r * math.cos(a), y, GATE_Z + r * math.sin(a)) for r, y in profile]


def entrance(b, near):
    """A round stone gate with a steel iris drawn back into its wall. Clear opening 8 m."""
    out = [(5.25, -20.1), (5.25, -24.6), (5.05, -24.95), (4.72, -25.0), (4.66, -25.35), (4.38, -25.4), (4.24, -25.2), (4.24, -20.1)]
    if not near: b.sweep([drum(out[::1], i / 24 * 2 * pi) for i in range(24)], "stone", closed=True); b.sweep([drum([(4.23, -23.3), (4.02, -23.2), (4.02, -22.8), (4.23, -22.7)][::-1], i / 24 * 2 * pi) for i in range(24)], "mech", closed=True); return
    for side in (-1, 1): foot = [(4.8 * math.cos(math.radians(a)) * side, GATE_Z + 4.8 * math.sin(math.radians(a))) for a in (-60, -45, -30, -15)] + [(5.75 * side, 2.76), (5.75 * side, -1), (2.4 * side, -1)]; b.sweep([[(x, y, z) for x, z in foot] for y in (-24.4, -20.35)], "stone")  # shoulders that carry the ring and close the wall beside it
    for j in range(18):  # wedge stones
        rings = []; a0, a1 = j / 18 * 2 * pi, (j + 1) / 18 * 2 * pi; push = rng.uniform(-.03, .03)
        for i, t in enumerate((.006, .035, .35, .65, .965, .994)):
            e = .03 if i in (0, 5) else 0; a = a0 + (a1 - a0) * t; k = noise3(np.array(drum(out, a), np.float32), 1.2, 3, 560); rings.append(drum([(r + (-e if r > 4.5 else e) - .035 * abs(q) * (r > 4.3), y + (e if y < -22 else 0) + push * (y < -22) + .05 * abs(q) * (y < -24)) for (r, y), q in zip(out, k)], a))
        b.sweep(rings, "stone")
    for y, w in ((-23.75, .16), (-22.25, .16)):  # two steel hoops, bolts on their inner faces, a line of light between hoop and iris
        s = 1 if y < -23 else -1; b.sweep([drum([(4.25, y + w), (4.10, y + w), (4.07, y + w - .03), (4.07, y - w + .03), (4.10, y - w), (4.25, y - w)], i / 48 * 2 * pi) for i in range(48)], "mech", closed=True, strip={2: "bolts"}, hide=(5,)); b.sweep([drum([(4.232, y + s * (w + .075)), (4.232, y + s * (w + .02))][::s] + [(4.26, y + s * (w + .05))], i / 48 * 2 * pi) for i in range(48)], "lampgold", closed=True)
    for j in range(12):  # iris leaves: thin curved plates, each over the next, only their edges out of the wall
        a = j / 12 * 2 * pi; m = 9; rings = []
        for i in range(m): t = i / (m - 1); q = a + t * .80; inner = 4.03 + .22 * t ** 1.5; y = -23.35 + .62 * t + .02; rings.append(drum([(4.30, y), (4.30, y + .035), (inner + .012, y + .035), (inner, y + .0175), (inner + .012, y)], q))
        b.sweep(rings, "mech")


def ribs(b, near):
    sec = [(22.12, -.17), (22.12, .17), (22.065, .17), (22.04, .05), (21.70, .05), (21.675, .13), (21.62, .13), (21.62, -.13), (21.675, -.13), (21.70, -.05), (22.04, -.05), (22.065, -.17)] if near else [(22.12, -.17), (22.12, .17), (21.62, .15), (21.62, -.15)]
    top = math.radians(80); steps = 17 if near else 8; ring = lambda az, el, pts: [dome_at(az, el, r) + np.array([-math.sin(az), math.cos(az), 0]) * t for r, t in pts]
    for k in range(12):
        az = math.radians(15 + 30 * k); b.sweep([ring(az, top * i / steps, sec) for i in range(steps + 1)], "mech", caps=False)
        if not near: continue
        for el in (25, 48):  # castings where ribs and rings cross
            e = math.radians(el); d = .42 / DOME; big = [(22.20, -.24), (22.20, .24), (22.14, .30), (21.62, .30), (21.55, .22), (21.55, -.22), (21.62, -.30), (22.14, -.30)]; b.sweep([ring(az, e + q * d, [(21.875 + (r - 21.875) * g, t * g) for r, t in big]) for q, g in ((-1, .86), (-.82, 1), (.82, 1), (1, .86))], "mech")
        for el in (12.5, 36.5, 64): e = math.radians(el); d = .13 / DOME; b.sweep([ring(az, e + q * d, [(22.15, -.2), (22.15, .2), (21.59, .165), (21.59, -.165)]) for q in (-1, 1)], "mech")  # splice plates
        shoe = [(-.62, 0), (-.62, .22), (-.40, .34), (-.30, 1.05), (.24, 1.05), (.34, .34), (.62, .22), (.62, 0)]; u, t = np.array([math.cos(az), math.sin(az), 0]), np.array([-math.sin(az), math.cos(az), 0])
        for w, g in (((-.36, -.34, .34, .36), 1),): b.sweep([[u * (21.93 + x * (1 if abs(q) < .35 else .96)) + t * q + np.array([0, 0, 2.99 + z * (1 if abs(q) < .35 else .97)]) for x, z in shoe] for q in w], "mech")
    n = 72 if near else 36
    for el, half, hi in ((25, .11, .10), (48, .10, .09)):
        e = math.radians(el); sq = ((-half, 21.84 - hi), (-half, 21.84 + hi), (half, 21.84 + hi), (half, 21.84 - hi)); b.sweep([[dome_at(i / n * 2 * pi, e + q / DOME, r) for q, r in sq] for i in range(n)], "mech", closed=True)
    e = top; n = 48 if near else 16; sq = [(-.24, 21.55), (-.28, 21.62), (-.28, 22.16), (-.22, 22.22), (.22, 22.22), (.22, 21.55)]; b.sweep([[dome_at(i / n * 2 * pi, e + q / DOME, r) for q, r in sq] for i in range(n)], "mech", closed=True, strip={0: "bolts"} if near else None)
    if not near: return
    for k in range(6): a = k / 6 * pi; g = [(q, r) for q, r in ((-.05, 21.72), (-.05, 21.98), (.05, 21.98), (.05, 21.72))]; b.sweep([[dome_at(a, pi / 2 + x, r) + np.array([-math.sin(a), math.cos(a), 0]) * q for q, r in g] for x in np.linspace(-.17, .17, 7)], "mech", caps=False)
    tri = [(21.80, 0), (22.02, .036), (22.02, -.036)]
    inside = lambda p: p[1] < 0 and math.hypot(p[0], p[2] - GATE_Z) < 4.9
    def bar(points):  # a glazing bar, cut where it would run into the entrance
        run = []
        for g in points + [None]:
            if g is None or inside(np.mean(g, 0)):
                if len(run) > 1: b.sweep(run, "mech", caps=False)
                run = []
            else: run.append(g)
    for k in range(12):
        for t in (25, 35): az = math.radians(t + 30 * k); bar([ring(az, math.radians(el), tri) for el in ROWS])
    for el in ROWS:
        if el in (0, 25, 48, 80): continue
        e = math.radians(el); bar([[dome_at(-pi / 2 + math.radians(5) + i / 36 * 2 * pi, e + q / DOME, r) for r, q in ((21.84, 0), (22.0, .032), (22.0, -.032))] for i in range(37)])


ROWS = [0, 8.3, 16.6, 25, 32.7, 40.3, 48, 58, 69, 80]; GONE = [(30, 5), (13, 6), (20, 3)]  # missing panes: column, row


def glazing(near):
    """Flat panes, each a hair out of line with the next, so reflections break from pane to pane. Three are gone; splinters stay in their frames."""
    v, f, uv, col = [], [], [], []; cols = 36 if near else 12; rows = [math.radians(e) for e in (ROWS if near else ROWS[::3])]; edge = lambda p: p if not (p[1] < 0 and math.hypot(p[0], p[2] - GATE_Z) < 4.72) else np.array([p[0] * 4.72 / max(math.hypot(p[0], p[2] - GATE_Z), .01), p[1], GATE_Z + (p[2] - GATE_Z) * 4.72 / max(math.hypot(p[0], p[2] - GATE_Z), .01)])
    def pane(q): b = len(v); v.extend(q); f.append(tuple(range(b, b + len(q)))); r = rng.rand(); col.extend([r] * len(q)); uv.extend((k / 4 * (1 + r), z / 4) for k, z in ((0, 0), (2, 0), (2, 2), (0, 2))[:len(q)])
    for j in range(cols):
        a0, a1 = (math.radians(15) + 2 * pi * (j + d) / cols for d in (0, 1))
        for i in range(len(rows) - 1):
            c = [dome_at(a, e, 21.93 + rng.normal(0, .006)) for a, e in ((a0, rows[i]), (a1, rows[i]), (a1, rows[i + 1]), (a0, rows[i + 1]))]
            if near and (j, i) in GONE:
                mid = np.mean(c, 0)
                for k in range(4):
                    for t0, t1, d in ((0, .35, .45), (.3, .62, .22), (.6, 1, .38)):
                        if rng.rand() < .72: p, q = c[k], c[(k + 1) % 4]; e0, e1 = p + (q - p) * t0, p + (q - p) * t1; pane([e0, e1, e0 + (e1 - e0) * rng.rand() + (mid - (p + q) / 2) * d * rng.uniform(.4, 1.3)])
                continue
            m = [edge(p) for p in c]
            if all(np.linalg.norm(p - q) > 1e-6 for p, q in zip(c, m)): continue
            pane(m)
    n = 24 if near else 8; b = len(v); v.extend(dome_at(i / n * 2 * pi, rows[-1], 21.93) for i in range(n)); f.append(tuple(range(b, b + n))); col.extend([.5] * n); uv.extend((p[0] / 4, p[1] / 4) for p in v[b:])
    o = obj("glass_LOD0" if near else "glass", v, f, "glass"); o.data.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uv, np.float32).ravel()); c = o.data.color_attributes.new("Col", "FLOAT_COLOR", "CORNER"); c.data.foreach_set("color", np.array([(1, 0, r, 1) for r in col], np.float32).ravel()); return o


def approach(b):
    """What is left of the way to the gate: worn slabs that break off toward the edge of the rock, and four posts, one of them fallen."""
    y = -26.2
    for i in range(9):
        for side in (-1, 1):
            if i > 3 and rng.rand() < .18 * (i - 2): continue
            w, d = rng.uniform(1.9, 2.5), rng.uniform(1.3, 1.65); z = .16 - .012 * i + rng.uniform(-.03, .03); tilt = Euler((rng.normal(0, .012 * i), rng.normal(0, .012 * i), rng.normal(0, .02 * i))).to_matrix(); c = V((side * (w / 2 + .03), y - d / 2, z)); hx, hy = w / 2, d / 2; g = [[c + tilt @ V((x * (hx - e), q * (hy - e), h)) for x, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for e, h in ((0, -.7), (0, -.06), (.02, -.012), (.07, 0))]; b.sweep(g, "stone")
        y -= 1.62
    for x, py, ok in ((-3.6, -28.5, 1), (3.6, -28.5, 1), (-3.7, -35.5, 1), (3.9, -35.2, 0)):
        turn = Euler((0, 0, .1)).to_matrix() if ok else Euler((1.47, .1, .7)).to_matrix(); at = V((x, py, -.2 if ok else .1)); rad = [(-.3, .30), (.0, .30), (.05, .24), (1.75, .17), (1.80, .20), (1.86, .20)]; g = [[at + turn @ V((r * q[0], r * q[1], h)) for q in ((-1, -.6), (-.6, -1), (.6, -1), (1, -.6), (1, .6), (.6, 1), (-.6, 1), (-1, .6))] for h, r in rad]; b.sweep(g, "stone"); l = [[at + turn @ V((r * q[0], r * q[1], h)) for q in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for h, r in ((1.86, .10), (2.12, .10))]; b.sweep(l, "lampgold"); b.sweep([[at + turn @ V((r * q[0], r * q[1], h)) for q in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for h, r in ((2.12, .17), (2.20, .17), (2.26, .08))], "mech")


# ---------- colliders, and the proof that they do what they should
def colliders(rock):
    out = []; n = 0; even = lambda q: [round(float(x) * 64) / 64 for x in q]  # sixty-fourths write as short numbers
    def box(at, half, rot=(0, 0, 0)): nonlocal n; out.append(empty(f"CB_{n:03d}", even(at), rot, even(half))); n += 1
    def ball(at, r): nonlocal n; out.append(empty(f"CS_{n:03d}", even(at), (0, 0, 0), even([r])[0])); n += 1
    def rod(at, r, half, rot=(0, 0, 0)): nonlocal n; out.append(empty(f"CC_{n:03d}", even(at), rot, even((r, r, half)))); n += 1
    box((0, 0, -1), (22, 22, 1)); skip = math.asin(5.0 / 24)
    for r, half, z0, z1 in ((23.1, 1.75, -1, 3), (20.5, .95, -1, 1.1)):  # collar, steps
        for j in range(14): w = (2 * pi - 2 * skip) / 14; a = -pi / 2 + skip + w * (j + .5); box(polar(r, a, (z0 + z1) / 2), (half, (r + half) * math.tan(w / 2) * .97, (z1 - z0) / 2), (0, 0, a))
    for el, count in ((11.25, 16), (33.75, 14), (56.25, 10), (78.75, 5)):  # glass shell: flat boxes, thick enough to hold the curve
        for j in range(count):
            e, a = math.radians(el), -pi / 2 + 2 * pi * (j + (0 if el < 12 else .5)) / count
            if el < 12 and j == 0: continue
            box(dome_at(a, e, DOME + .05), (.5, DOME * math.cos(math.radians(el - 11.25)) * math.tan(pi / count), DOME * math.tan(math.radians(11.25))), (Euler((0, 0, a)).to_matrix() @ Euler((0, -e, 0)).to_matrix()).to_euler())
    box((0, -21.0, 10.4), (4.6, .8, 1.5))
    for j in range(14): a = (j + .5) / 14 * 2 * pi; rod((4.72 * math.cos(a), -22.7, GATE_Z + 4.72 * math.sin(a)), .55, 2.1, (pi / 2, 0, 0))
    for kind, x, y, turn, s in TREES: k = KINDS[kind]; rod((x, y, k["h"] * s * .20), k["r"] * s * 1.15, k["h"] * s * .16)
    me = rock.data; pts = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", pts); pts = pts.reshape(-1, 3); nr = np.empty(len(pts) * 3, np.float32); me.vertices.foreach_get("normal", nr); nr = nr.reshape(-1, 3); kd = kdtree.KDTree(len(pts)); [kd.insert(p, i) for i, p in enumerate(pts)]; kd.balance(); r = np.random.RandomState(8); cand = []
    for p in r.uniform(pts.min(0), pts.max(0), (9000, 3)):  # balls that just fit inside the rock; each time the one that covers most bare surface wins
        q, i, d = kd.find(p)
        if d > 1.6 and (p - np.array(q)) @ nr[i] < 0 and not (math.hypot(p[0], p[1]) < 24 and p[2] + d > -.1): cand.append((*p, d + .4))
    cand = np.array(cand); sub = pts[r.choice(len(pts), 6000, replace=False)]; sub = sub[~((np.hypot(sub[:, 0], sub[:, 1]) < 24) & (sub[:, 2] > -4))]; dist = np.full(len(sub), 99.0); room = 158 - n
    D = np.sqrt(((sub[None] - cand[:, None, :3]) ** 2).sum(2)) - cand[:, 3:]
    for _ in range(room): gain = np.clip(dist[None] - np.maximum(D, 0), 0, 12).sum(1); i = int(gain.argmax()); ball(cand[i, :3], cand[i, 3]); dist = np.minimum(dist, np.maximum(D[i], 0))
    print(f"colliders {n}, rock surface to nearest ball: median {np.median(dist):.2f} m, 95% under {np.percentile(dist, 95):.2f} m"); return out


def gap(cols, p):
    """Distance from a point to the nearest collider (negative inside)."""
    best = 99.0
    for o in cols:
        s = o.scale; q = o.matrix_world.to_quaternion().inverted() @ (V(p) - o.matrix_world.translation)
        if o.name[1] == "S": d = q.length - s.x
        elif o.name[1] == "C": q.z -= max(-s.z, min(s.z, q.z)); d = q.length - s.x
        else: e = [abs(q[i]) - s[i] for i in range(3)]; d = V([max(x, 0) for x in e]).length + min(max(e), 0)
        best = min(best, d)
    return best


def prove(cols):
    R = .9; way = [gap(cols, (x, y, GATE_Z + z)) for y in np.arange(-34, 6, .5) for x, z in ((0, 0), (2.4, 0), (-2.4, 0), (0, 2.4), (0, -2.4))]; print(f"way in, 8 m iris: least free distance {min(way):.2f} m (needs over {R})")
    r = np.random.RandomState(1); trunk = [(x, y, KINDS[k]["r"] * s * 1.15) for k, x, y, _, s in TREES]; inner = []
    for _ in range(1500):
        p = np.array([*r.uniform(-20, 20, 2), r.uniform(1.0, 22)])
        if np.linalg.norm(p - (0, 0, RISE)) < 20.2 and not (math.hypot(p[0], p[1]) > 18.4 and p[2] < 4.2) and all(math.hypot(p[0] - x, p[1] - y) > q + R for x, y, q in trunk): inner.append(gap(cols, p))
    print(f"inside: {len(inner)} free points, least {min(inner):.2f} m")
    solid_ = {"floor": [(x, y, .3) for x, y in r.uniform(-12, 12, (80, 2))], "pool": [(POOL[0] + 9 * math.cos(a) * q, POOL[1] + 6 * math.sin(a) * q, .3) for a, q in r.uniform(0, 1, (80, 2)) * (6.28, 1)], "dome": [p for p in (dome_at(a, e) for a, e in r.uniform(0, 1, (600, 2)) * (2 * pi, pi / 2)) if not (p[1] < 0 and math.hypot(p[0], p[2] - GATE_Z) < 5)]}
    for k, pts in solid_.items(): d = [gap(cols, p) for p in pts]; print(f"{k}: stops a 0.9 m flyer at {sum(x < R for x in d)} of {len(d)} points")


# ---------- all together
def architecture(near):
    b = Build(); collar(b, near); entrance(b, near); ribs(b, near); paving(b, near); pool(b, near)
    if near: tiers(b); mounds(b); approach(b)
    return b.make("arch_LOD0" if near else "arch", skip=("trim", "leaf", "water", "film", "bark", "floor"))


def crowns():
    """Far stand-ins for the trees: gold masses, their UVs on one solid leaf so no hole of the leaf picture shows."""
    im = bpy.data.images.load(os.path.join(TEX, "leaf-color.png"), check_existing=True); px = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(px); a = px.reshape(im.size[1], im.size[0], 4)[..., 3]; y, x = np.unravel_index(blur((a > .9).astype(np.float32), 9).argmax(), a.shape); u, v = x / im.size[0], y / im.size[1]; objs = []
    for kind, tx, ty, turn, s in TREES:  # one ragged clump for each big limb of the real tree, and its trunk, so the change to the near model is small
        k = KINDS[kind]; segs, _ = skeleton(k); bm = bmesh.new(); put = Matrix.LocRotScale(V((tx, ty, k["mound"][1] * s)), Euler((0, 0, turn)), V((s, s, s)))
        for limb in [q for q in segs if q.level == 2]:
            ends, todo = [], [limb]
            while todo: q = todo.pop(); todo += q.kids; ends += [q.pts[-1]] * (q.level == 5)
            ends = np.array(ends); mid, wide = ends.mean(0), ends.std(0) * 1.15 + k["card"] * .75; made = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)["verts"]
            for q in made: q.co = put @ V(mid + np.array(q.co) * wide * (1 + .55 * noise.noise(q.co * 1.7 + V(mid))))
        me = bpy.data.meshes.new("crown"); lay = bm.loops.layers.uv.new("UVMap"); [setattr(l[lay], "uv", (u, v)) for f in bm.faces for l in f.loops]; bm.to_mesh(me); bm.free(); me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.materials.append(slot("leaf")); o = bpy.data.objects.new("crown", me); bpy.context.collection.objects.link(o); objs.append(o)
        line = segs[0]; wood = [line.pts[0], line.pts[-1], line.kids[0].pts[-1]]; b = Build(); b.sweep([[put @ V(p + np.array([math.cos(a), math.sin(a), 0]) * w) for a in (0, 2.1, 4.2)] for p, w in zip(wood, (k["r"] * 1.3, k["r"] * .8, k["r"] * .4))], "bark", caps=False); objs.append(b.make("trunk"))
    return objs


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []; quick = "quick" in args; fresh(); bpy.context.scene.cycles.device = "CPU"; full = asteroid(1.5 if quick else .8); sun = (-.613, -.486, .62); n = 12 if quick else 48
    co = np.empty(len(full.data.vertices) * 3, np.float32); full.data.vertices.foreach_get("co", co); co = co.reshape(-1, 3); q = np.hypot(co[:, 0], co[:, 1]); show = np.clip(.62 + .16 * (co[:, 2] > -14) * (q < 60) - .62 * ((q < 21.5) & (co[:, 2] > -5)), 0, 1)  # more triangles on the top, where people fly close; none to waste under the floor
    if "asteroid" in args:
        for o in (thin(full, 17500, "a", 52, show), thin(full, 5600, "b", 55, show)): stone_uv(o, 10); o.location.x = 0 if o.name == "a" else 230
        full.hide_render = True; bpy.context.scene.cycles.device = "GPU"; preview("garden-ast", [((-95, -150, 48), (0, 0, -24), 45), ((60, -92, 14), (0, 0, 0), 45), ((4, -4, 13), (36, 32, 3), 45, (26, 22, .5)), ((-6, 6, 12), (-30, 36, 1), 50)], sun=sun, exposure=.6, samples=24, size=(1200, 720)); return
    rock0 = thin(full, 12900, "rock_LOD0", 52, show); cols = colliders(full); prove(cols); arch = architecture(True); print("arch", sum(len(p.vertices) - 2 for p in arch.data.polygons)); glass, sheet, fallen = glazing(True), water(), litter()
    stone_uv(rock0, 10); bake_vertex([rock0], 10, n, others=[arch]); tone(rock0, lambda p: .5 + .45 * noise3(p, 1 / 20, 3, 390) + .3 * (beds(p[:, 2] + p[:, 0] * .07 - p[:, 1] * .05, 8.5, 350) - .5)); settle(rock0); bake_vertex([arch], 6, n, others=[rock0]); settle(arch)
    m = 40; skin = obj("skin_LOD0", [drum([(4.03, -23.0)], i / m * 2 * pi)[0] for i in range(m)], [tuple(range(m))], "film"); lay = skin.data.uv_layers.new(name="UVMap"); [setattr(lay.data[l.index], "uv", (.5 + skin.data.vertices[l.vertex_index].co.x / 8.06, .5 + (skin.data.vertices[l.vertex_index].co.z - GATE_Z) / 8.06)) for l in skin.data.loops]
    trees = [tree(k, near, n) for k in "abc" for near in (True, False)]; place = Placements("garden.glb")
    for kind, x, y, turn, s in TREES: place.place("tree" + kind, "garden", Matrix.LocRotScale(V((x, y, KINDS[kind]["mound"][1] * s)), Euler((0, 0, turn)), V((s, s, s))))
    points = [empty(f"LT_pool{i + 1}", at, (pi, 0, 0), 1, kind="point", color="#FFB84A", power=60, range=14, angle=180) for i, at in enumerate(((-5.8, 3, -.75), (5.8, 3, -.75), (0, -1.6, -.75)))] + [empty("VL_dome", (0, 0, 11.5), (0, 0, 0), (21, 21, 11.5), density=.02), empty("TR_inside", (0, 0, 8), (0, 0, 0), 19)]
    place.save("garden"); export("garden", [rock0, arch, glass, sheet, fallen, skin, *trees, *points, *cols])
    if "far" not in args:
        rock1 = thin(full, 3250, "rock_LOD1", 62, show); stone_uv(rock1, 10); rock1.location.x = 400; bake_vertex([rock1], 10, n); tone(rock1, lambda p: .5 + .45 * noise3(p, 1 / 20, 3, 390)); settle(rock1); parts = [architecture(False), glazing(False), *crowns()]; [bpy.context.view_layer.update()]; far = join(parts, "arch_LOD1"); far.location.x = 400; bake_vertex([far], 6, n, wear=False, others=[rock1]); settle(far); rock1.location.x = far.location.x = 0; bpy.context.view_layer.update(); export("garden-far", [rock1, far]); far.hide_render = rock1.hide_render = True
    bpy.data.objects.remove(full, do_unlink=True); show_leaves(); bpy.context.scene.cycles.device = "GPU"
    for o in trees: o.hide_render = True
    lods = {o.name[:5]: o for o in trees if o.name.endswith("0")}; view = [bpy.data.objects.new("t", lods["tree" + k].data) for k, *_ in TREES]
    for o, (kind, x, y, turn, s) in zip(view, TREES): bpy.context.collection.objects.link(o); o.matrix_world = Matrix.LocRotScale(V((x, y, KINDS[kind]["mound"][1] * s)), Euler((0, 0, turn)), V((s, s, s)))
    w = slot("water").node_tree.nodes["Principled BSDF"]; w.inputs["Roughness"].default_value = .015; w.inputs["Specular IOR Level"].default_value = 1; f = slot("film").node_tree.nodes["Principled BSDF"]; f.inputs["Alpha"].default_value = .06
    g = slot("glass").node_tree.nodes["Principled BSDF"]; g.inputs["Specular IOR Level"].default_value = .6
    shots = {"far": [((-95, -150, 48), (0, 0, -24), 45), ((60, -92, 14), (0, 0, 0), 45)], "gate": [((-13, -46, 7), (0, -20, 6), 45, (-1.2, -29, 1.2)), ((0, -30, 4.5), (0, 0, 5.5), 50)], "in": [((0, -19.2, 3.4), (0, 9, 6.6), 55, (-3, -6, 1)), ((-7.5, -7.5, 1.7), (3, 9, 4.2), 50)], "near": [((4.6, 2.0, 1.5), (0, 9.4, 1.6), 45), ((9.5, 11.0, 2.3), (17.5, 9.0, 1.0), 50, (15.6, 9.2, .95)), ((10, -14, 7), (-3, 8, 9), 60)], "lod": [((-140, -190, 60), (0, 0, -20), 35), ((-60, -330, 60), (0, 0, -15), 20)]}
    for k in [k for k in shots if k in args] or [k for k in shots if k != "lod" or "far" not in args]:
        if k == "lod":
            for o in bpy.context.scene.objects: o.hide_render = o.name not in ("rock_LOD1", "arch_LOD1")
        for i, shot in enumerate(shots[k]):
            for wait in (15, 40, 90, 0):  # other builders use the same graphics chip, and it can run out of memory for a moment
                before = set(bpy.data.objects)
                try: preview(f"garden-{k}{i}", [shot], sun=sun, exposure=.35, samples=40, size=(1280, 760), tint=(.012, .018, .036)); break
                except RuntimeError:
                    for o in set(bpy.data.objects) - before: bpy.data.objects.remove(o, do_unlink=True)
                    print("no graphics memory, waiting", wait); time.sleep(wait)


if __name__ == "__main__": main()
