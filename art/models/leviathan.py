"""The Leviathan: a dead capital ship, 420 m long (DESIGN.md 3.1). Writes leviathan-far.glb, leviathan.glb and leviathan.json.
Run: Blender -b --python-exit-code 1 -P art/models/leviathan.py -- [far] [near] [preview] [views=0,2]
Everything here is in three.js axes, as in the design: x to starboard, y up, z to the bow. `Shape` turns it into Blender's at the end.
One seed lays out the plates for every level of detail, so a plate keeps its place, tone and texture when the site swaps levels."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *; import kit as K_; from kit import Shape, shade, tris, unit

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
A = lambda *x: np.array(x, dtype=float)
SHIP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # three.js axes to Blender's
part_of = lambda z: int(np.clip((210 - z) // 60, 0, 6))
POWER, MID = 2.6, 13.0; UP = (0, 1, 0)


# ---------- the hull's form
def half(z): z = np.asarray(z, dtype=float); return np.where(z < -20, 22 + 15 * np.sin(pi / 2 * np.clip((z + 170) / 150, 0, 1)), 18 + 19 * (1 - np.clip((z + 20) / 170, 0, 1) ** 1.8))
def crown(z): z = np.asarray(z, dtype=float); return np.where(z < -20, 30 - 3 * np.clip((-20 - z) / 150, 0, 1) ** 2, 30 - 8 * np.clip((z + 20) / 170, 0, 1) ** 2)
def low(z): return 9 - 3.5 * np.clip((np.asarray(z, dtype=float) - 60) / 90, 0, 1)


def shell(z, v, side, inner):
    """A point of the carapace: `v` runs from the crown (at x = inner) down around the flank to the service band, in even steps of length."""
    z, v = np.broadcast_arrays(np.asarray(z, dtype=float), np.asarray(v, dtype=float)); sh = z.shape; z, v = z.ravel(), v.ravel(); w, up, dn = half(z), crown(z) - MID, low(z); e = POWER / 2
    t0, t1 = np.arccos(np.clip(inner / w, 0, 1) ** e), -np.arccos(.80 ** e); k = np.linspace(0, 1, 57); t = t0[:, None] * (1 - k) + t1 * k; c, s = np.cos(t), np.sin(t); x = w[:, None] * np.abs(c) ** (1 / e); y = MID + np.where(s > 0, up[:, None], dn[:, None]) * np.sign(s) * np.abs(s) ** (1 / e)
    L = np.concatenate([np.zeros((len(z), 1)), np.cumsum(np.hypot(np.diff(x), np.diff(y)), 1)], 1); g = v * L[:, -1]; i = np.clip((L < g[:, None]).sum(1) - 1, 0, 55); r = np.arange(len(z)); f = (g - L[r, i]) / np.maximum(L[r, i + 1] - L[r, i], 1e-9); q = lambda a: a[r, i] + (a[r, i + 1] - a[r, i]) * f; return np.stack([q(x) * side, q(y), z], 1).reshape(sh + (3,))


class Skin:
    """A sheet to lay plates on: `f(a, q)` gives points, `a` runs along (z or height), `q` 0..1 across; `inside` is a point the sheet faces away from."""
    def __init__(s, f, inside, turn=False): s.f, s.inside, s.turn = f, inside, turn
    def at(s, a, q):
        a, q = np.broadcast_arrays(np.asarray(a, dtype=float), np.asarray(q, dtype=float)); p = s.f(a, q); n = unit(np.cross(s.f(a + .05, q) - s.f(a - .05, q), s.f(a, q + .002) - s.f(a, q - .002))); o = np.asarray(s.inside(a) if callable(s.inside) else s.inside, dtype=float); return p, n * np.where(((p - o) * n).sum(-1) < 0, -1, 1)[..., None]
    def girth(s, a, q0=0, q1=1): p = s.f(np.full(9, float(a)), np.linspace(q0, q1, 9)); return np.linalg.norm(np.diff(p, axis=0), axis=1).sum()
    def find(s, a, axis, value):
        """The q where the sheet crosses a height (axis 1) or other coordinate."""
        q = np.linspace(0, 1, 200); return q[np.abs(s.f(np.full(200, float(a)), q)[:, axis] - value).argmin()]


class Lining(Skin):
    """The same sheet seen from inside: its plates stand toward the middle."""
    def at(s, a, q): p, n = Skin.at(s, a, q); return p, -n


# The wound: an oval on the port flank (middle z and y, half sizes). In `leviathan.glb` it is a real hole into the core room (inside.py).
HOLE = (75., 16.5, 15., 8.7)
torn = lambda p: ((np.asarray(p)[..., 2] - HOLE[0]) / HOLE[2]) ** 2 + ((np.asarray(p)[..., 1] - HOLE[1]) / HOLE[3]) ** 2   # under 1 is inside it
lip = lambda z: MID - low(z) * (1 - .8 ** POWER) ** (1 / POWER)   # height of the shell's lower edge


def flank(z, y, d=0.):
    """A point of the port side at a given height, `d` meters under the skin, and the way out there."""
    z, y, d = np.broadcast_arrays(np.asarray(z, dtype=float), np.asarray(y, dtype=float), np.asarray(d, dtype=float)); w = half(z); u = y - MID; h = np.where(u > 0, crown(z) - MID, low(z)); k = np.clip(np.abs(u) / h, 0, .999); x = w * (1 - k ** POWER) ** (1 / POWER); n = unit(np.stack([-(x / w) ** (POWER - 1) / w, np.sign(u) * k ** (POWER - 1) / h, np.zeros_like(z)], -1)); return np.stack([-x, y, z], -1) - n * d[..., None], n


def edge(seed, wild, n=72):
    """How far the torn edge lies from the oval, going round: a ragged line that closes."""
    D = np.random.RandomState(seed); a = np.arange(n) / n * 2 * pi; k = 1 + wild * (sum(D.uniform(-1, 1) * np.sin(f * a + D.uniform(0, 7)) for f in (3, 5, 8)) * .4 + D.uniform(-.6, .6, n)); return a, k


def around(m, d, k, z0, z1, top, slot, inward=False, rows=3):
    """The port side at depth `d` from z0 to z1 and up to height `top`, with the wound left open."""
    a = np.arange(len(k)) / len(k) * 2 * pi; c, s_ = np.cos(a), np.sin(a); zi, yi = HOLE[0] + HOLE[2] * k * c, HOLE[1] + HOLE[3] * k * s_; f = np.minimum(np.where(c > 0, z1 - HOLE[0], z0 - HOLE[0]) / np.where(c > 0, np.maximum(c, 1e-6), np.minimum(c, -1e-6)), (top - HOLE[1]) / np.maximum(s_, 1e-6)); f = np.minimum(f, (HOLE[1] - 6.) / np.maximum(-s_, 1e-6)); zo, yo = HOLE[0] + f * c, HOLE[1] + f * s_
    for e in (z0, z1):   # the corners of the frame belong to the ray nearest to them
        for y in (top, 6.): i = np.hypot(zo - e, yo - y).argmin(); zo[i], yo[i] = e, y
    q = np.linspace(0, 1, rows + 1)[:, None]; Z, Y = zi * (1 - q) + zo * q, yi * (1 - q) + yo * q; Y = np.clip(Y, lip(Z) + .02, crown(Z) - .05); p, n = flank(Z, Y, d); g = np.arange(p[..., 0].size).reshape(Z.shape); h = np.roll(g, -1, 1); m.add(p.reshape(-1, 3), (n * (-1 if inward else 1)).reshape(-1, 3), np.stack([g[:-1], h[:-1], h[1:], g[1:]], -1).reshape(-1, 4), None, slot)


class Ship:
    def __init__(s, lod):
        s.lod = lod; s.sec = [Shape(40 + i, True, (4.3, 4.3, 4.3, 4.3, 4.3, 5.2, 4.7)[i] if lod == 0 else 13) for i in range(7)]; s.T = np.random.RandomState(5); s.D = np.random.RandomState(6); s.kit = Placements("kit.glb"); s.taken = []; s.zoom = 1   # how much larger than life the hull texture lies on the next plates
        for m in s.sec: m.steps, m.grain = (4096, 256) if lod == 0 else (1024, 64); m.seal = True
    def m(s, z): return s.sec[part_of(z)]
    def new(s, m, tone=None):
        """A new loose part whose tone and texture place come from the layout, the same at every level of detail."""
        a, b = s.T.rand(), s.T.randint(0, 64, 2) / 16; m.part(a if tone is None else tone); m.shift[-1] = b; return m

    # ---------- building blocks
    def plate(s, m, skin, a0, a1, q0, q1, h0, h1, bev=.10, wall=1.0, slot="hull", cut=None, tone=None, fine=1.0):
        """One armor plate on a skin, from a0 (bow side) to a1, standing h0..h1 off it, with chamfered rim and side walls. `cut`: (corner, meters)."""
        s.new(m, tone); ga = max(skin.girth((a0 + a1) / 2), .1); wide, long = ga * (q1 - q0), abs(a1 - a0); d = np.sign(a1 - a0); bev = bev if s.lod == 0 else 0; tight = s.lod == 0
        na, nq = (max(1, int(np.ceil(long / 4.3 * fine))), max(1, int(np.ceil(wide / 3.6 * fine)))) if tight else (max(1, round(long / 14)), max(1, int(np.ceil(wide / 7))))
        la, lq = np.linspace(a0, a1, na + 1), np.linspace(q0, q1, nq + 1)
        if cut and min(wide, long) > cut[1] * 2:
            (ci, cj), c = cut; xa, xq = (a0 + d * c, a1 - d * c)[ci], (q0 + c / ga, q1 - c / ga)[cj]; la, lq = np.unique(np.append(la, xa)), np.unique(np.append(lq, xq)); la = la if d > 0 else la[::-1]
            far = lambda l, x, e: l[(np.abs(l - x) > 1.0 / (1 if l is la else ga)) | (l == x) | (np.abs(l - e) < 1e-9) | (np.abs(l - l[0]) < 1e-9) | (np.abs(l - l[-1]) < 1e-9)]; la, lq = far(la, xa, a0), far(lq, xq, q0)
        PA, PQ = np.meshgrid(la, lq, indexing="ij"); PA, PQ = PA.copy(), PQ.copy(); ni, nj = PA.shape
        if cut and min(wide, long) > cut[1] * 2: i, j = (0, -1)[ci], (0, -1)[cj]; PA[i, j] = (la[i] + xa) / 2; PQ[i, j] = (lq[j] + xq) / 2
        H = h0 + (h1 - h0) * (PA - a0) / (a1 - a0); mid_a, mid_q = (a0 + a1) / 2, (q0 + q1) / 2; TA = PA + np.clip((mid_a - PA) / (long / 2), -1, 1) * bev; TQ = PQ + np.clip((mid_q - PQ) / max((q1 - q0) / 2, 1e-6), -1, 1) * bev / ga
        top, n = skin.at(TA, TQ); top = top + n * H[..., None]; ring = [(0, j) for j in range(nj)] + [(i, nj - 1) for i in range(1, ni)] + [(ni - 1, j) for j in range(nj - 2, -1, -1)] + [(i, 0) for i in range(ni - 2, 0, -1)]; ri, rj = np.array(ring).T; k = len(ring); e = np.arange(k); f = (e + 1) % k
        base, bn = skin.at(PA[ri, rj], PQ[ri, rj]); out = base + bn * (H[ri, rj] - bev)[:, None]; foot = base - bn * wall; uv = lambda a, q: np.stack([(q * ga, a * d) if skin.turn else (a * d, q * ga)], 0)[0].T / (8 * s.zoom)
        g = np.arange(ni * nj).reshape(ni, nj); Q = [np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4)]; c = ni * nj; wn = unit(np.cross(out[f] - out[e], bn[e] + bn[f])); cen = top.reshape(-1, 3).mean(0); wn *= np.where((((out[e] + out[f]) / 2 - cen) * wn).sum(1) < 0, -1, 1)[:, None]
        U0 = uv(TA.ravel(), TQ.ravel()); Ur = uv(PA[ri, rj], PQ[ri, rj]); Uw = Ur + unit(Ur - Ur.mean(0)) * wall / (8 * s.zoom); (wall or bev) and Q.append(np.stack([c + e, c + k + e, c + 3 * k + e, c + 2 * k + e], 1))
        if not tight:   # far away: walls share their corner points, half the size for the same outline
            r1 = unit(wn + np.roll(wn, 1, 0)); Q = Q[:1] + ([np.stack([c + e, c + f, c + k + f, c + k + e], 1)] if wall else []); m.add(np.concatenate([top.reshape(-1, 3), out, foot] if wall else [top.reshape(-1, 3)]), np.concatenate([n.reshape(-1, 3), r1, r1] if wall else [n.reshape(-1, 3)]), np.concatenate(Q), None, slot, np.concatenate([U0, Ur, Uw] if wall else [U0])); return
        if bev: Q.append(np.stack([g[ri[e], rj[e]], g[ri[f], rj[f]], c + k + e, c + e], 1))
        m.add(np.concatenate([top.reshape(-1, 3), out[e], out[f], foot[e], foot[f]]), np.concatenate([n.reshape(-1, 3), wn, wn, wn, wn]), np.concatenate(Q), None, slot, np.concatenate([U0, Ur[e], Ur[f], Uw[e], Uw[f]]), np.concatenate([np.zeros(c), np.full(2 * k, 1.), np.zeros(2 * k)]))
    def sheet(s, skin, a0, a1, q0, q1, h, slot="mech", step=4.2):
        """Bare backing under the plates: what shows in every gap."""
        a = np.linspace(a0, a1, max(1, int(np.ceil(abs(a1 - a0) / (step if s.lod == 0 else 40)))) + 1); w = skin.girth((a0 + a1) / 2, q0, q1); q = np.linspace(q0, q1, max(1, int(np.ceil(w / (step if s.lod == 0 else 11)))) + 1); m = s.m((a0 + a1) / 2) if not skin.turn else s.cur; s.new(m); X, Y = np.meshgrid(a, q, indexing="ij"); p, n = skin.at(X, Y); g = np.arange(X.size).reshape(X.shape); m.add((p + n * h).reshape(-1, 3), n.reshape(-1, 3), np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4), None, slot, np.stack([-X, Y * w / max(q1 - q0, 1e-6)], -1).reshape(-1, 2) / SCALE[slot])
    def band(s, skin, a0, a1, q, tall, h, strip, tilt=0):
        """A run of trim sheet along a skin, `tall` meters high, centered on q."""
        n = max(1, int(np.ceil(abs(a1 - a0) / (4 if s.lod == 0 else 16)))); a = np.linspace(a0, a1, n + 1); ga = skin.girth((a0 + a1) / 2); p0, n0 = skin.at(a, np.full(n + 1, q + tall / 2 / ga)); p1, n1 = skin.at(a, np.full(n + 1, q - tall / 2 / ga)); p0, p1 = p0 + n0 * (h + tilt), p1 + n1 * h; lo, hi = STRIPS[strip][0] + 8 / 2048, STRIPS[strip][1] - 8 / 2048; u = -a / 4; m = s.m((a0 + a1) / 2); s.new(m); u = u - np.floor(u.min()); i = np.arange(n)
        m.add(np.concatenate([p0, p1]), np.concatenate([n0, n1]), np.stack([i, i + 1, n + 2 + i, n + 1 + i], 1), None, "trim", np.concatenate([np.stack([u, np.full(n + 1, lo)], 1), np.stack([u, np.full(n + 1, hi)], 1)]))
    def slab(s, m, lo, hi, b=.08, slot="mech", away="+y", tone=None, top=(1, 1), shift=(0, 0), closed=False, fresh_=True):
        """A chamfered block between two corners. Its hidden back faces the other way from `away`."""
        lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float); ax, sg = "xyz".index(away[1]), 1 if away[0] == "+" else -1; Z = np.eye(3)[ax] * sg; X = np.eye(3)[(ax + 1) % 3]; Y = np.cross(Z, X); R = np.stack([X, Y, Z], 1); size = hi - lo; base = (lo + hi) / 2 - Z * size[ax] / 2
        if fresh_: s.new(m, tone)
        m.box(base, np.abs(R.T @ size), b if s.lod == 0 else 0, top, shift, slot, closed, R)
    def bar(s, m, a, b, r, slot="mech", n=4): m.tube([a, b], r, n, slot, up=(.13, .97, .2), flat=n == 4)
    def trimq(s, m, a, b, c, d, strip, n): m.strip([a, b, c, d], strip, n=n) if np.linalg.norm(np.subtract(b, a)) < 4.4 or s.lod else [m.strip([a + (b - a) * i / k, a + (b - a) * (i + 1) / k, d + (c - d) * (i + 1) / k, d + (c - d) * i / k], strip, n=n) for k in [int(np.ceil(np.linalg.norm(np.subtract(b, a)) / 4))] for i in range(k)]
    def put(s, node, pos, out, up=(0, 1, 0), turn=0, scale=1, sink=.02):
        """A kit part on a surface: out of it is the part's Z, `up` its X, so doors and ladders stand upright."""
        if s.lod: return
        Z = unit(np.asarray(out, dtype=float)); u = np.asarray(up if abs(np.dot(Z, up)) < .9 else (1, 0, 0), dtype=float); X = unit(u - Z * (u @ Z)); Y = np.cross(Z, X); M = Matrix([[*r, 0] for r in np.stack([X, Y, Z], 1)] + [[0, 0, 0, 1]]) @ Matrix.Rotation(turn, 4, "Z"); M.translation = V(np.asarray(pos, dtype=float) - Z * sink); s.kit.place(f"k{node:02d}_LOD0", f"s{part_of(pos[2])}", SHIP @ M @ Matrix.Diagonal((*((scale,) * 3 if np.isscalar(scale) else scale), 1)))

    # ---------- armor
    def cuts(s, a0, a1, short, long):
        """Uneven plate lengths between two points."""
        L, out = abs(a1 - a0), [0.]
        while out[-1] < L: out.append(out[-1] + s.T.uniform(short, long))
        out = np.array(out[:-1] if L - out[-2] < short * .6 and len(out) > 2 else out); return a0 + (a1 - a0) * out / out[-1]
    def clad(s, skin, a0, a1, lanes, short=6, long=14, skip=None, slot="hull", back=-.9, rise=.3, kits=1.0, gap=.07, lined=False):
        """Covers a skin with lanes (strakes) that run along it, each with its own plate lengths; laid front over back, like slate."""
        gap = 0 if s.lod else gap
        for q0, q1, kind in lanes:
            c = s.cuts(a0, a1, short, long); base = s.T.choice([0, .10, .22]) + (.95 if kind == "belt" else 0)
            for z0, z1 in zip(c[:-1], c[1:]):
                m = s.m((z0 + z1) / 2); w = skin.girth((z0 + z1) / 2, q0, q1); g = gap / max(skin.girth((z0 + z1) / 2), .1); drop = skip and skip(skin.f(np.linspace(z0, z1, 5)[:, None].repeat(4, 1), np.linspace(q0, q1, 4)[None].repeat(5, 0)).reshape(-1, 3)); r = s.T.rand(6)
                if drop: continue
                if lined: s.sheet(Lining(skin.f, skin.inside), z0, z1, q0, q1, .015 - back)
                if s.lod == 0 or kind != "plate" and kind != "belt" or r[0] < .018: s.sheet(skin, z0, z1, q0, q1, back)
                else: s.new(m)   # far away the plates touch, so nothing behind them shows; the dice still roll the same
                if kind == "recess": s.recess(skin, z0, z1, q0, q1, back, r, kits); continue
                if kind == "bare" or r[0] < .018: s.recess(skin, z0, z1, q0, q1, back, r, kits); continue
                # Some places carry two or three narrower plates at different heights instead of one.
                n = 1 if w < 5 or r[1] < .52 else (2 if w < 9 or r[1] < .82 else 3); e = np.sort(np.concatenate([[0, 1], (np.arange(1, n) + s.T.uniform(-.22, .22, n - 1)) / n])); two = r[2] < .22 and abs(z1 - z0) > 9
                for i in range(n):
                    p0, p1 = q0 + (q1 - q0) * e[i], q0 + (q1 - q0) * e[i + 1]; up = base + (s.T.choice([0, .16, .34]) if n > 1 else 0); zs = [z0, z0 + (z1 - z0) * s.T.uniform(.35, .65), z1] if two and i % 2 == 0 else [z0, z1]
                    for j, (x0, x1) in enumerate(zip(zs[:-1], zs[1:])):
                        cut = ((s.T.randint(2), s.T.randint(2)), s.T.uniform(.8, 2.0)); cut = cut if s.T.rand() < .38 else None; d = np.sign(x1 - x0); s.plate(m, skin, x0 + d * gap * .5, x1 - d * gap * .5, p0 + g, p1 - g, up + .02, up + rise + .02, slot=slot, cut=cut if s.lod == 0 else None, bev=.10 if kind != "belt" else .16); s.dress(m, skin, x0, x1, p0, p1, up, rise, kits, slot)
    def dress(s, m, skin, z0, z1, q0, q1, up, rise, kits, slot):
        """Second layer: a doubler plate here, a hatch there. Most plates stay empty, or nothing reads."""
        r = s.T.rand(8); w, L = skin.girth((z0 + z1) / 2, q0, q1), abs(z1 - z0); f = lambda a, q: (z0 + (z1 - z0) * a, q0 + (q1 - q0) * q)
        if r[0] < .15 and w > 3.4 and L > 5:
            a, b = .12 + .3 * r[1], .16 + .25 * r[2]; (x0, p0), (x1, p1) = f(a, b), f(a + .30 + .25 * r[3], b + .35 + .2 * r[4]); h = up + rise * (a + .2); s.plate(m, skin, x0, x1, p0, p1, h + .16, h + .26, wall=0, slot=slot, bev=.07, cut=((int(r[5] < .5), int(r[6] < .5)), .8) if s.lod == 0 else None)
        elif r[0] < .15 + .17 * kits and w > 2.4 and s.lod == 0:
            a, q = f(.2 + .6 * r[1], .3 + .4 * r[2]); p, n = skin.at(a, q); s.put([20, 20, 12, 14, 21, 21, 8, 2, 17, 29, 7][int(r[3] * 11)], p + n * (up + rise * (.2 + .6 * r[1])), n, sink=.12, scale=.9 + .5 * r[4])
    def recess(s, skin, z0, z1, q0, q1, back, r, kits):
        """An open lane between plates: frames across it, trim along it, machinery standing in it."""
        m, w = s.m((z0 + z1) / 2), skin.girth((z0 + z1) / 2, q0, q1); ga = skin.girth((z0 + z1) / 2); d = np.sign(z1 - z0); L = abs(z1 - z0); qm = (q0 + q1) / 2; s.plate(m, skin, z0 - d * .3, z0 + d * .3, q0, q1, back + .75, back + .75, wall=-back - .05 if back < 0 else 0, slot="mech", bev=.06)
        k = int(r[3] * 5); tall = {0: 1.5, 1: .75, 2: .5, 3: .5, 4: .75}[k]; name = ("windows", "louvers", "pipes", "cables", "louvers")[k]
        if w > tall + .5: s.band(skin, z0 + d * .3, z1 - d * .3, qm - (w * .22 if k in (2, 3) else 0) / ga, tall, back + .10, name); s.band(skin, z0 + d * .3, z1 - d * .3, q1 - .45 / ga, .25, back + .32, "light") if r[4] < .5 else None
        if s.lod: return
        for i in range(int(L / 3.1 * kits + r[5])):
            t = s.D.rand(3); a = z0 + d * (.8 + (L - 1.6) * (i + .5 + .5 * (t[0] - .5)) / max(1, int(L / 3.1 * kits + r[5]))); q = qm + (t[1] - .5) * max(w - 2.2, 0) / ga * .8 + (w * .18 / ga if k in (2, 3) else 0); p, n = skin.at(a, q); s.put(int(s.D.choice([0, 1, 2, 3, 9, 10, 11, 13, 23, 24, 25, 28, 29, 18])), p + n * back, n, scale=float(np.clip(w / 3.2, .5, 1.15)))


    def strakes(s, skin, k):
        """Side of the keel: long plates of uneven length in rows whose seams never line up, and one dark band of machinery between two rows.
        The hull texture lies 2.8 times life size here with nearly one tone, or from 200 m its panels read as a brick wall."""
        rows, (b0, b1) = (((.008, .29), (.39, .68), (.69, .992)), (.29, .39)) if k == 2 else (((.008, .40), (.51, .992)), (.40, .51)); s.zoom = 2.8
        for i, (q0, q1) in enumerate(rows):
            c = s.cuts(156, -168, 15, 31)
            for z0, z1 in zip(c[:-1], c[1:]):
                m = s.m((z0 + z1) / 2); r = s.T.rand(6); h = (0, .12, .26)[int(r[0] * 3)] + .14 * (i % 2)
                if r[1] < .10 and z0 - z1 > 17: s.zoom = 1; s.recess(skin, z0, z0 - 8, q0, q1, -.5, r, 1.); s.zoom = 2.8; z0 = z0 - 8
                s.plate(m, skin, z0 - .06, z1 + .06, q0, q1, h, h, tone=.44 + .14 * r[2], cut=((int(r[3] * 2), int(r[4] * 2)), 1.7) if r[5] < .35 and s.lod == 0 else None); s.dress(m, skin, z0, z1, q0, q1, h, 0, .5, "hull")
        s.zoom = 1; c = s.cuts(156, -168, 8, 24); mid = (b0 + b1) / 2
        for z0, z1 in zip(c[:-1], c[1:]):
            r = s.T.rand(2); s.band(skin, z0, z1, mid, .75 if r[0] < .7 else .5, -.38, "louvers" if r[0] < .45 else "windows" if r[0] < .55 else "pipes" if r[0] < .8 else "cables"); s.plate(s.m(z0), skin, z0 + .35, z0 - .35, b0, b1, .1, .1, wall=.6, slot="mech", bev=0)
            for j in range(int((z0 - z1) / 5)): u = s.D.rand(2); p, n = skin.at(z0 - (z0 - z1) * (j + .5 + .4 * (u[0] - .5)) / int((z0 - z1) / 5), mid); s.put(int(s.D.choice([9, 3, 28, 10, 1, 11, 0, 23])), p - n * .5, n, scale=.7 + .3 * u[1])


# ---------- the parts of the ship
def lanes(q, kinds): return [(a, b, k) for a, b, k in zip(q[:-1], q[1:], kinds)]


def carapace(s):
    mid = lambda a: np.stack([np.zeros_like(a), np.full_like(a, 11.), a], -1); plan = []
    for side in (-1, 1):
        T = s.T
        for a0, a1, inner in ((150, 98, 2.2), (98, 91.5, 2.2), (91.5, 58.5, 2.2), (58.5, 50, 2.2), (50, -4, 2.2), (-4, -92, 9.2), (-92, -170, 9.2)):
            sk = Skin(lambda z, q, side=side, inner=inner: shell(z, q, side, inner), mid); j = lambda x: x + T.uniform(-.012, .012); skip = None
            if inner > 5: q, k = [0, .055, j(.21), j(.26), j(.41), j(.50), j(.555), j(.72), j(.86), 1], ["belt", "plate", "recess", "plate", "plate", "recess", "belt", "plate", "plate"]
            elif a0 == 50 : hi, lo_ = sk.find(22, 1, 25.0), sk.find(22, 1, 5.4); q, k = [0, j(.16), j(.20), hi, (hi + lo_) / 2 - .03, (hi + lo_) / 2 + .03, lo_, 1], ["plate", "recess", "plate", "belt", "recess", "belt", "plate"]
            else: q, k = [0, j(.13), j(.18), j(.36), j(.46), j(.515), j(.70), j(.84), 1], ["plate", "recess", "plate", "plate", "recess", "belt", "plate", "plate"]
            if side < 0 and a0 == 50: skip = lambda p: ((p[:, 2] > -3.4) & (p[:, 2] < 47.4) & (p[:, 1] > 5.9) & (p[:, 1] < 24.4)).any()
            if side < 0 and a0 == 91.5:
                # Around the wound the armor is broken into small pieces, so the hole has a torn edge and not a cut one.
                hi, lo_ = sk.find(75, 1, 25.0), sk.find(75, 1, 5.0); e = np.linspace(hi, lo_, 9); q, k = [0, j(.10), hi, *e[1:], 1], ["plate", "plate"] + ["plate"] * 8 + ["plate"]; tear = np.random.RandomState(3); s.clad(sk, a0 - .1, a1 + .1, lanes(q[:3], k[:2])); s.clad(sk, a0 - .1, a1 + .1, [(lo_, 1, "plate")])
                s.clad(sk, a0 - .1, a1 + .1, lanes(e, ["plate"] * 8), 1.8, 4.6, skip=lambda p: torn(p.mean(0)) < tear.uniform(.80, 1.12), kits=0, rise=.1, lined=s.lod == 0); continue
            s.clad(sk, a0 - .1, a1 + .1, lanes(q, k), skip=skip); plan.append((side, a0, a1, sk))
            # Frames around the whole girth, on the section seams: they carry the hull and hide the joints.
            for z in [z for z in (126, 98, 90, 50, 30, -30, -50, -90, -128, -150) if a1 < z <= a0]:
                if side < 0 and 0 < z < 48 or (side < 0 and 60 < z < 91): qs = [0, sk.find(z, 1, 25)]
                else: qs = [0, .34, .67, 1]
                for q0, q1 in zip(qs[:-1], qs[1:]): s.plate(s.m(z - .1 if z in (90, 30, -30, -90, -150) else z), sk, z + .75, z - .75, q0 + .002, q1 - .002, .62, .62, bev=.14, wall=1.2, slot="hull", tone=.15)
    # The spine: a low stepped ridge over the seam of the two halves, forward of the trench.
    c = s.cuts(148, -2, 7, 13); s.cuts(148, -2, 7, 13)   # the second roll only keeps the dice of older layouts
    for z0, z1 in zip(c[:-1], c[1:]):
        z = (z0 + z1) / 2; m = s.m(z); y = float(crown(z)); t = s.T.rand(4); s.slab(m, A(-2.6, y - 1.6, z1 + .1), A(2.6, y + .55, z0 - .1), .12, "hull", tone=.3 + .4 * t[0]); s.slab(m, A(-1.35, y + .5, z1 + .7), A(1.35, y + 1.1 + .7 * t[1], z0 - .7), .12, "hull" if t[2] < .5 else "mech", top=(.8, .96))
        for q in (-1, 1): s.trimq(m, A(q * 2.61, y + .02, z0 - .2), A(q * 2.61, y + .02, z1 + .2), A(q * 2.61, y + .42, z1 + .2), A(q * 2.61, y + .42, z0 - .2), "pipes", (q, 0, 0))   # ends where the chamfer starts
        if t[3] < .8: s.put(int(s.D.choice([7, 8, 28, 9, 26, 10, 3, 27])), A(0, y + 1.1 + .7 * t[1], z), (0, 1, 0), scale=.8)
        for q in (-1, 1): s.put(int(s.D.choice([0, 1, 13, 25])), A(q * 2.0, y + .55, z), (0, 1, 0), scale=.6)
    return plan


def belly(s):
    """The service band under the shell, set in 5 m, and its flat underside."""
    w = lambda z: half(z) * .80 - 1.6; i_ = lambda z: 14.2 - 9.5 * np.clip((z - 60) / 96, 0, 1) ** 1.6   # from the keel, which narrows toward the bow, to the band
    for side in (-1, 1):
        wall = Skin(lambda z, q, side=side: np.stack([side * w(z), 5.2 - 4.2 * q, z], -1), lambda a: np.stack([np.zeros_like(a), np.full_like(a, 3.), a], -1)); under = Skin(lambda z, q, side=side: np.stack([side * (i_(z) + (w(z) - i_(z)) * q), np.full_like(z, 1.), z], -1), lambda a: np.stack([np.zeros_like(a) + side * 20, np.full_like(a, 9.), a], -1)); c = s.cuts(150, -170, 9, 13); soffit = Skin(lambda z, q, side=side: shell(z, 1, side, 2.2) * (1 - q)[..., None] + np.stack([side * (w(z) + .02), np.full_like(z, 5.1), z], -1) * q[..., None] + np.array([-side * .25, .35, 0]) * (1 - q)[..., None], lambda a: np.stack([np.zeros_like(a), np.full_like(a, 9.), a], -1))   # closes the space between the shell's lower edge and the band
        for z0, z1 in zip(c[:-1], c[1:]):
            m, z = s.m((z0 + z1) / 2), (z0 + z1) / 2; x = side * float(w(z)); r = s.T.rand(6)
            if z0 < -152: continue   # inside the engine block
            s.sheet(wall, z0, z1, 0, 1, 0); s.band(wall, z0, z1, .22, .5, .14, "pipes"); s.band(wall, z0, z1, .55, (.75, .75, 1.3)[int(r[0] * 3)], .10, ("louvers", "louvers", "windows")[int(r[0] * 3)]); s.band(wall, z0, z1, .86, .5, .18, "cables")
            s.slab(m, A(x - side * .4, .8, z0 - .45), A(x + side * 1.5, 5.0, z0 + .45), .10, "mech", "-x" if side < 0 else "+x", top=(1, 1))
            s.plate(m, under, z0 - .1, z1 + .1, .06, .50, .05, .25, wall=.4, slot="mech"); s.plate(m, under, z0 - .1, z1 + .1, .52, .985, .25, .05, wall=.4, slot="hull")
            s.sheet(Skin(lambda z, q, side=side: wall.f(z, q) - np.multiply.outer(1 - q, A(side * .2, 0, 0)), lambda a, side=side: np.stack([np.zeros_like(a) + side * 99, np.full_like(a, 3.), a], -1)), z0, z1, .86, 1, 0)   # its other side, seen up through the slit beside the underside
            e = [shell(np.float64(v), 1, side, 2.2) for v in (z0, z1)]; h = [Skin(lambda v, q, side=side: shell(v, q, side, 2.2), lambda a: np.stack([np.zeros_like(a), np.full_like(a, 11.), a], -1)).at(np.float64(v), np.float64(1.)) for v in (z0, z1)]; i0, i1 = (p + A(-side * .25, .35, 0) for p in e); o0, o1 = (p - n * .95 for p, n in h); up = unit(np.cross(i1 - i0, o0 - i0)); up = up * np.sign(up[1]); s.new(m); side < 0 and (z0 > -4 and z1 < 48 or z0 > 58 and z1 < 92) or [m.quad([v + up * k * .01 for v in (i0, i1, o1, o0)], "mech", n=up * k) for k in (-1, 1)]   # from the soffit to the floor of an open lane above it; the mouth and the wound have edges of their own
            s.sheet(soffit, z0, z1, 0, 1, 0); s.lod == 0 and side < 0 and z0 > 58 and z1 < 92 and (dice := s.T.get_state(), s.sheet(Lining(lambda z, q, k=soffit.f: k(z, q) + np.multiply.outer(q, A(0, .06, 0)), soffit.inside), z0, z1, 0, 1, 0), s.T.set_state(dice)); s.band(soffit, z0, z1, .45, .5, .12, "pipes"); s.sheet(under, z0, z1, -.1, 1.02, -.35, "void", 99)
            if s.lod == 0:
                for t in (.25, .75):
                    lz = z0 + (z1 - z0) * t; m.part(); m.box(A(x + side * .1, 4.0, lz), A(.16, .5, 1.5), .03, slot="mech", bottom=True); m.part(); m.quad([A(x + side * .20, 3.88, lz - .6), A(x + side * .20, 3.88, lz + .6), A(x + side * .20, 4.12, lz + .6), A(x + side * .20, 4.12, lz - .6)], "lampice", n=(side, 0, 0))
                for i in range(6): t = s.D.rand(2); s.put(int(s.D.choice([0, 1, 2, 9, 10, 11, 13, 23, 24, 28, 3, 25, 18, 4])), A(x, 1.9 + 1.2 * t[0], z0 + (z1 - z0) * (i + .5) / 6), (side, 0, 0), scale=.85)
                for i in range(4): t = s.D.rand(2); s.put(int(s.D.choice([0, 1, 3, 9, 15, 17, 19, 25, 28])), A(side * (float(i_(z)) + 1.8 + (abs(x) - float(i_(z)) - 4) * t[0]), .78, z0 + (z1 - z0) * (i + .5) / 4), (0, -1, 0))


def keel(s):
    """A deep blade under the ship: long armor strakes, a machinery band sunk in each face, two ledges, a machined shoe along its edge."""
    bot = lambda z: np.where(z < -60, -31 - 3 * np.sin(pi / 2 * np.clip((z + 170) / 110, 0, 1)), -34 + 22 * np.clip((z + 60) / 210, 0, 1) ** 1.5); top = lambda z: 15 - 9.5 * np.clip((z - 60) / 96, 0, 1) ** 1.6; foot = lambda z: 4 - 1.6 * np.clip((z - 20) / 130, 0, 1)
    y = lambda z, k: np.stack([np.full_like(z, 1.2), np.full_like(z, -2.6), np.full_like(z, -3.2), -3.2 + (bot(z) + 5.4) * .55, -3.2 + (bot(z) + 5.4) * .55 - .7, bot(z) + 2.2, bot(z)], 0)[k]; x = lambda z, k: np.stack([top(z), top(z) - .3, top(z) - 1.9, top(z) + (foot(z) - top(z)) * .62 - .4, top(z) + (foot(z) - top(z)) * .62 - 1.4, foot(z) + .3, foot(z)], 0)[k]
    for side in (-1, 1):
        for k, (kind, slot, wide) in enumerate((("trim", "mech", 12), ("ledge", "mech", 12), ("clean", "hull", 12), ("ledge", "mech", 12), ("clean", "hull", 12), ("shoe", "mech", 8))):
            sk = Skin(lambda z, q, k=k, side=side: np.stack([side * (x(z, k) * (1 - q) + x(z, k + 1) * q), y(z, k) * (1 - q) + y(z, k + 1) * q, z], -1), lambda a: np.stack([np.zeros_like(a), np.full_like(a, 2.) if k in (1, 3) else np.full_like(a, -10.), a], -1)); c = np.linspace(156, -168, round(324 / wide) + 1)
            for i, (z0, z1) in enumerate(zip(c[:-1], c[1:])):
                m = s.m((z0 + z1) / 2); g = sk.girth((z0 + z1) / 2)
                if kind == "ledge": s.sheet(sk, z0, z1, 0, 1, 0); continue
                s.sheet(sk, z0, z1, 0, 1, -.5)
                if kind == "trim": s.band(sk, z0, z1, .30, .75, .02, "louvers") if i % 3 else s.band(sk, z0, z1, .3, 1.5, .02, "windows"); s.band(sk, z0, z1, .80, .5, .05, "pipes"); s.plate(m, sk, z0 + .5, z0 - .5, .0, 1, .35, .35, wall=.6, slot="mech"); continue
                if kind == "shoe": s.plate(m, sk, z0 - .08, z1 + .08, .02, .999, .10, .10, wall=.7, slot="mech"); continue
            if kind == "clean": s.strakes(sk, k)
        # The flat bottom of the shoe.
    sk = Skin(lambda z, q: np.stack([(q * 2 - 1) * foot(z), bot(z), z], -1), lambda a: np.stack([np.zeros_like(a), np.zeros_like(a), a], -1))
    for z0, z1 in zip(np.linspace(156, -168, 28)[:-1], np.linspace(156, -168, 28)[1:]): s.sheet(sk, z0, z1, 0, 1, 0)
    # The stem: a sharp bow edge that closes the blade.
    z = 156.; m = s.m(z); s.new(m); yy, xx = [float(y(A(z), k)[0]) for k in range(7)], [float(x(A(z), k)[0]) for k in range(7)]
    for k in range(6):
        for q in (-1, 1): e0, e1 = 180 - 1.7 * abs(yy[k] - 1), 180 - 1.7 * abs(yy[k + 1] - 1); p = [A(q * xx[k], yy[k], z), A(q * xx[k + 1], yy[k + 1], z), A(q * .5, yy[k + 1], e1), A(q * .5, yy[k], e0)]; s.new(m); m.quad(p, "hull" if k in (2, 4) else "mech", n=unit(A(q * 1., 0, xx[k] / 6)))
    e6 = 180 - 1.7 * abs(yy[6] - 1); m.quad([A(-.5, yy[0], 180), A(.5, yy[0], 180), A(.5, yy[6], e6), A(-.5, yy[6], e6)], "mech", n=(0, -.5, .86)); m.quad([A(-xx[6], yy[6], z), A(xx[6], yy[6], z), A(.5, yy[6], e6), A(-.5, yy[6], e6)], "mech", n=(0, -1, 0)); m.quad([A(-xx[0], yy[0], z), A(xx[0], yy[0], z), A(.5, yy[0], 180), A(-.5, yy[0], 180)], "mech", n=(0, 1, 0))


def ring(s, m, R, at, p0, p1, n, strip, r, rows=1):
    """Trim sheet wrapped inside a bell: rings of louvers and steps instead of plates."""
    if s.lod and strip in ("step", "bolts"): s.new(m); return
    a = np.linspace(0, 2 * pi, n + 1); lo, hi = STRIPS[strip][0] + 8 / 2048, STRIPS[strip][1] - 8 / 2048; p0, p1 = A(*p0), A(*p1); u = a / (2 * pi) * round(2 * pi * r / 4)
    for i in range(rows):
        q0, q1 = p0 + (p1 - p0) * i / rows, p0 + (p1 - p0) * (i + 1) / rows; d = unit(q1 - q0); v = np.concatenate([np.stack([q[0] * np.cos(a), q[0] * np.sin(a), np.full(n + 1, q[1])], 1) for q in (q0, q1)]); k = np.stack([d[1] * np.cos(a), d[1] * np.sin(a), np.full(n + 1, -d[0])], 1); j = np.arange(n); s.new(m); m.add(v @ R.T + at, np.concatenate([k, k]) @ R.T, np.stack([j, j + 1, n + 2 + j, n + 1 + j], 1), None, "trim", np.concatenate([np.stack([u, np.full(n + 1, lo)], 1), np.stack([u, np.full(n + 1, hi)], 1)]))


def octagon(cx, cy, hx, hy, c): return np.stack([np.stack([cx + a, cy + b], -1) for a, b in ((-hx + c, hy), (hx - c, hy), (hx, hy - c), (hx, -hy + c), (hx - c, -hy), (-hx + c, -hy), (-hx, -hy + c), (-hx, hy - c))], 0)


PANE = (6.4, 8.6, 16.2)   # the bridge's window: half width, sill, top


def clip(o, ax, sg, at):
    """The part of a convex outline where sg * coordinate `ax` is over `at`."""
    out = []; o = np.reshape(o, (-1, 2)); v = sg * o[:, ax] - at
    for i in range(len(o)):
        j = (i + 1) % len(o)
        if v[i] >= 0: out.append(o[i])
        if v[i] * v[j] < 0: out.append(o[i] + (o[j] - o[i]) * v[i] / (v[i] - v[j]))
    return np.array(out)


def prow(s):
    """Two armored tines around a dark throat, with a dead lens hung between their roots."""
    buried = lambda p: p[:, 2].max() < 139.5 or ((p[:, 2] < 151.2) & np.where(p[:, 1] < MID, (np.abs(p[:, 0]) < .8 * half(p[:, 2]) + .4) & (p[:, 1] > 2), False) | (p[:, 2] < 151.2) & ((np.abs(p[:, 0]) / (half(p[:, 2]) - .3)) ** POWER + (np.abs(p[:, 1] - MID) / (np.where(p[:, 1] > MID, crown(p[:, 2]) - MID, low(p[:, 2])) - .3)) ** POWER < 1)).all()   # roots of the tines deep in the hull, or over its closed belly: the rooms are there
    # The hull ends in a stepped bulkhead that the tines grow out of.
    m = s.sec[0]; k = 33
    for z, f, d, slot in ((150.2, .985, 1.6, "hull"), (151.9, .90, 2.4, "mech"), (154.3, .78, 2.0, "hull"), (156.3, .62, 1.6, "mech")):
        a = np.linspace(0, 2 * pi, 41)[:-1]; w, up, dn = float(half(150)) * f, (float(crown(150)) - MID) * f, float(low(150)) * f; sp = lambda t: np.sign(t) * np.abs(t) ** (2 / POWER); o = np.stack([w * sp(np.cos(a)), np.where(np.sin(a) > 0, up, dn) * sp(np.sin(a))], 1)[:: 1 if s.lod == 0 else 2]
        if s.lod: s.new(m, .4); m.prism(o, 0, d, 0, slot, at=(0, MID, z - .4), smooth=True); continue
        # The bridge looks out here: four pieces around its window.
        x, y0, y1 = PANE[0], PANE[1] - MID, PANE[2] - MID
        for ax, sg, at_, rest in ((0, 1, x, ()), (0, -1, x, ()), (1, 1, y1, ((0, x),)), (1, -1, -y0, ((0, x),))): s.new(m, .4); q = clip(o, ax, sg, at_); q = clip(clip(q, 0, 1, -x), 0, -1, -x) if rest else q; len(q) > 2 and m.prism(q, 0, d, .12, slot, at=(0, MID, z - .4))
    for side in (-1, 1):
        t = lambda z: np.clip((z - 146) / 64, 0, 1); grow = lambda z: .70 + .30 * np.sin(pi / 2 * np.clip((z - 122) / 34, 0, 1)); hx, hy, cy = lambda z: (6.5 - 4.0 * t(z) ** 1.15) * grow(z), lambda z: (8.6 - 4.1 * t(z) ** 1.25) * grow(z), lambda z: 12.5 - .5 * t(z); P = lambda z: octagon(side * (7 + hx(z)), cy(z), hx(z), hy(z), 1.7 - .7 * t(z)); inn = lambda a: np.stack([side * (7 + hx(a)), cy(a), a], -1)
        for f in range(8):
            sk = Skin(lambda z, q, f=f: np.concatenate([P(z)[f] * (1 - q)[..., None] + P(z)[(f + 1) % 8] * q[..., None], z[..., None]], -1), inn); mouth = (f == 6) == (side > 0) and f in (2, 6); mouth = f == (6 if side > 0 else 2)
            if f % 2: [s.clad(sk, a, b, [(0, 1, "plate")], 7, 15, back=-.5, rise=.12, kits=0, slot="mech" if f in (3, 5) else "hull", skip=buried) for a, b in ((126, 133), (133, 139), (139, 145), (145, 151), (151, 206))]; continue
            if mouth: s.clad(sk, 157, 205, [(0, .30, "plate"), (.30, .52, "recess"), (.52, .70, "plate"), (.70, 1, "plate")], 6, 11, back=-.7, slot="mech", kits=1.4)
            elif f in (0, 4): [s.clad(sk, a, b, [(0, .46, "plate"), (.46, .60, "recess"), (.60, 1, "plate")], 7, 14, back=-.7, kits=.8, skip=buried) for a, b in ((126, 133), (133, 139), (139, 145), (145, 151), (151, 206))]
            else: [s.clad(sk, a, b, [(0, .27, "plate"), (.27, .37, "recess"), (.37, .74, "belt"), (.74, 1, "plate")], 6, 13, back=-.7, kits=.8, skip=buried) for a, b in ((126, 133), (133, 139), (139, 145), (145, 151), (151, 206))]
        # The tip: a blunt machined snout with a socket, cut back at an angle.
        z = 206.; p = P(A(z))[::-1, 0]; q = p.mean(0); s.new(m); m.prism(p - q, 0, 3.6, .25 if s.lod == 0 else 0, "hull", at=(*q, z - .6), inset=.7); s.new(m); m.prism((p - q) * .66, 0, 2.6, .2 if s.lod == 0 else 0, "mech", at=(*q, z + 2.0), inset=.6); s.new(m); m.prism((p - q) * .36, 0, 1.0, .1 if s.lod == 0 else 0, "mech", at=(*q, z + 4.2), inset=.2); s.new(m); [m.tube([(q[0] + side * a, q[1] + b, z - 1), (q[0] + side * a, q[1] + b, z + 4), (q[0] + side * a, q[1] + b, z + l)], [.24, .16, .05], 5, "mech", up=(0, 1, 0)) for a, b, l in ((-1.2, 3.1, 13), (1.4, 2.6, 8), (1.0, -3.2, 10))]
        for i in range(7): k, x, y = int(s.D.choice([28, 9, 10, 2, 23, 29])), 3 + 2.0 * (i % 3), 7 + 1.7 * i; y > PANE[2] + 1.6 and s.put(k, A(side * x, y, 157.7), (0, 0, 1), scale=.7)
    if s.lod == 0:   # the frame of the bridge's window
        x, y0, y1 = PANE; z = 157.8; [s.slab(m, A(sg * x, y0 - .7, z - .3), A(sg * (x + .7), y1 + .7, z + .45), .1, "hull", "+z", tone=.6) for sg in (-1, 1)]; [s.slab(m, A(-x, a, z - .3), A(x, b, z + .45), .1, "hull", "+z", tone=.6) for a, b in ((y0 - .7, y0), (y1, y1 + .7))]; [s.trimq(m, A(-x + .3, y, z + .462), A(x - .3, y, z + .462), A(x - .3, y + .12, z + .462), A(-x + .3, y + .12, z + .462), "light", (0, 0, 1)) for y in (y0 - .3, y1 + .2)]; [s.trimq(m, A(sg * (x + .22), y0 + .2, z + .462), A(sg * (x + .22), y1 - .2, z + .462), A(sg * (x + .34), y1 - .2, z + .462), A(sg * (x + .34), y0 + .2, z + .462), "light", (0, 0, 1)) for sg in (-1, 1)]
    # The lens: a braced ring, twelve closed shutter blades, a dead black eye.
    c = A(0, 12.3, 163.5); n = 32 if s.lod == 0 else 20; s.new(m, .5); m.lathe([(6.0, -1.2), (6.0, 1.0), (5.6, 1.4), (5.0, 1.4), (4.6, .7), (4.6, -1.2), (6.0, -1.2)], n, None, c, "hull", wear=.35); s.new(m); m.lathe([(4.62, .5), (4.2, .2), (4.0, -.5), (3.9, -.5)] + ([] if s.lod else [(3.9, -.62), (4.62, -.62)]), n, None, c, "mech"); s.new(m, .1)
    for i in range(12):   # shutter blades, two of them stuck half way: the bridge looks out through the ring
        a = i * pi / 6; r = np.array(Matrix.Rotation(a, 3, "Z")); far = (3.6, 3.7, 3.5, 3.7, 2.0, 3.6, 3.7, 3.4, 3.7, 3.6, 2.7, 3.6)[i]; q = np.array([[4.0, -1.1, -.45], [4.0, 1.15, -.45], [far, .75 * far / 3 + .1, -.75], [far, -.45 * far / 3 - .1, -.65]]); o = A(0, 0, .05); s.new(m, .1 + .2 * (i % 3 == 0)); m.quad((q + o) @ r.T + c, "mech", wear=.3); s.lod or (m.quad(((q - o) @ r.T + c)[::-1], "mech", wear=.3), [m.quad([(v @ r.T) + c for v in (q[k] + o, q[(k + 1) % 4] + o, q[(k + 1) % 4] - o, q[k] - o)], "mech", n=unit(((q[k] + q[(k + 1) % 4]) / 2 - q.mean(0)) @ r.T), wear=.3) for k in range(4)])
    if s.lod: m.part(); m.lathe([(4.3, -1.0), (.01, -1.3)], 12, None, c, "void")
    for a in (0, 1, 2, 3, 4, 5): t = a * pi / 3 + .52; d = A(np.cos(t), np.sin(t), 0); s.new(m); s.bar(m, c + d * 5.8, c + d * (8.0 if a % 3 else 9.5) + A(0, 0, -3), .38); s.slab(m, c + d * 6.0 - A(.7, .7, 1.0), c + d * 6.0 + A(.7, .7, 1.2), .12, closed=True)


def stern(s):
    """The engine block: a burnt armored box, five great bells, vanes around each."""
    k = lambda z: .60 + .40 * np.clip((-146 - z) / 26, 0, 1) ** .8
    def P(z): w = np.stack([np.stack([a * k(z), 8 - (8 - b) * (.55 + .45 * k(z))], -1) for a, b in ((-28.5, 8), (28.5, 8), (31, 5), (31, -13), (18, -34), (-18, -34), (-31, -13), (-31, 5))], 0); return w
    s.kit_floor = 8.; inn = lambda a: np.stack([np.zeros_like(a), np.full_like(a, -10.), a], -1)
    for f in range(8):
        sk = Skin(lambda z, q, f=f: np.concatenate([P(z)[f] * (1 - q)[..., None] + P(z)[(f + 1) % 8] * q[..., None], z[..., None]], -1), inn)
        if f == 0: s.clad(sk, -166, -197, [(0, .16, "plate"), (.16, .24, "recess"), (.24, .42, "plate"), (.42, .58, "plate"), (.58, .76, "plate"), (.76, .84, "recess"), (.84, 1, "plate")], 5, 9, back=-1.1, rise=.15); continue
        if f in (1, 7): s.clad(sk, -147, -197, [(0, 1, "plate")], 6, 12, back=-.6, kits=0); continue
        if f in (2, 6): L = [(0, .2, "plate"), (.2, .32, "recess"), (.32, .72, "belt"), (.72, .82, "recess"), (.82, 1, "plate")]; L = L if f == 2 else [(1 - b, 1 - a, c) for a, b, c in L]
        elif f in (3, 5): L = [(0, .28, "plate"), (.28, .40, "recess"), (.40, .75, "belt"), (.75, 1, "plate")]; L = L if f == 3 else [(1 - b, 1 - a, c) for a, b, c in L]
        else: L = [(0, .3, "plate"), (.3, .4, "recess"), (.4, .6, "plate"), (.6, .7, "recess"), (.7, 1, "plate")]
        s.clad(sk, -147, -197, L, 9, 16, back=-1.0)
    m = s.sec[6]; aft = np.array([[1, 0, 0], [0, -1, 0], [0, 0, -1]], dtype=float); p = P(A(-197.))[:, 0]; q = p.mean(0); s.new(m, .1); m.prism((p - q) * [1, -1], 0, 1.2, 0, "mech", aft, (*q, -196.)); s.new(m, .1); m.prism((p - q) * [.94, -.90], 0, 1.6, .2 if s.lod == 0 else 0, "mech", aft, (*q, -196.9))
    n = 30 if s.lod == 0 else 12
    for x, y, r in ((-20.4, -5.6, 1), (0, -5.6, 1), (20.4, -5.6, 1), (-8.6, -23.6, .54), (8.6, -23.6, .54)):
        at = A(x, y, -210); nn = n if r == 1 else n * 2 // 3; j = lambda q: [(a * r, b * r + (0 if r == 1 else -.0)) for a, b in q]; deep = -12.8 / r if r < 1 else -12.8
        s.new(m, .35); m.lathe(j([(9.0, deep), (9.7, deep + 1), (9.7, -8.2), (9.25, -7.6), (9.25, -5.0), (9.8, -4.4)]), nn, aft, at, "hull", wear=.2); s.new(m, .1); m.lathe(j([(9.8, -4.4), (9.8, -1.6), (9.5, -.6)]), nn, aft, at, "mech", wear=.2); s.new(m, .1); m.lathe(j([(9.5, -.6), (9.2, 0), (8.6, 0), (8.35, -.7)]), nn, aft, at, "mech", wear=.12); [ring(s, m, aft, at, *j(q), nn, name, 8 * r, rows if s.lod == 0 else 1) for q, name, rows in ((((8.35, -.7), (7.95, -5.0)), "louvers", 3), (((7.95, -5.0), (8.2, -5.3)), "step", 1), (((8.2, -5.3), (7.5, -8.9)), "louvers", 3), (((7.5, -8.9), (7.0, -9.4)), "bolts", 1), (((7.0, -9.4), (5.6, -11.6)), "pipes", 2), (((5.6, -11.6), (2.4, -12.2)), "step", 1))]; s.new(m, .2); m.lathe(j([(2.9, -12.4), (2.7, -7.2), (2.2, -6.0), (1.3, -5.2), (.02, -4.9)]), nn // 2, aft, at, "mech", wear=.15); s.new(m); m.lathe(j([(6.4, -11.2), (2.6, -11.2)]), nn // 2, aft, at, "void")
        for i in range(18 if r == 1 else 12):
            a = i * 2 * pi / (18 if r == 1 else 12); R = aft @ np.array(Matrix.Rotation(a, 3, "Z")); s.new(m, .2 + .5 * s.T.rand()); short = s.T.rand() < .12
            # Vanes: outer petals, each a tapered blade; a few are burnt short.
            m.box(at + R @ A(9.55 * r, 0, -3.4 * r), A(.8, 2.75 if r == 1 else 3.9, 5.6 if not short else 3.4) * r, .08 if s.lod == 0 and r == 1 else 0, (.45, .72), (-.35 * r, 0), "mech", False, R)
            if s.lod == 0: blade = (np.array([[2.6, -.15, -8.6], [6.9, -.5, -8.9], [6.9, .5, -7.6], [2.6, .25, -7.2]]) * r) @ R.T + at; n_ = unit(np.cross(blade[2] - blade[0], blade[3] - blade[1])); [m.add(blade + n_ * g * .01, n_ * g, None, [(0, 1, 2)[::g], (0, 2, 3)[::g]], "mech") for g in (1, -1)]   # both sides split along the same corner line
    # Between the bells: struts, tanks and pipes on the bulkhead.
    for i in range(46): t = s.D.rand(3); x, y = (t[0] - .5) * 54, 5 - 34 * t[1]; ok = all(np.hypot(x - a, y - b) > r for a, b, r in ((-20.4, -5.6, 10.6), (0, -5.6, 10.6), (20.4, -5.6, 10.6), (-8.6, -23.6, 6.4), (8.6, -23.6, 6.4))) and abs(x) < 28 - max(0, -13 - y) * .62; s.put(int(s.D.choice([9, 3, 10, 11, 16, 28, 29, 23, 15])), A(x, y, -198.5), (0, 0, -1), turn=float(int(t[2] * 4)) * pi / 2, scale=1.3) if ok else None
    for x, y, w, h in ((-10.2, 4.2, 5, 5), (10.2, 4.2, 5, 5), (-22, -21, 7, 9), (22, -21, 7, 9), (0, -20.5, 7, 6), (0, -30, 8, 5), (-28.3, -8, 3, 16), (28.3, -8, 3, 16), (0, 6.4, 14, 1.6)): s.slab(m, A(x - w / 2, y - h / 2, -199.8), A(x + w / 2, y + h / 2, -198), .15, "hull", "-z", top=(.92, .92), tone=.15)
    for x in (-10.2, 10.2): s.new(m); s.slab(m, A(x - .9, -20, -206), A(x + .9, 6.5, -198), .2, "mech", "-z", top=(1, .8))
    for i in range(38): t = s.D.rand(3); x = (12 + 14 * t[0]) * (1 if t[1] < .5 else -1); s.put(int(s.D.choice([9, 3, 10, 0, 1, 18, 28, 29, 15, 20])), A(x, 8.15, -172 - 23 * t[2]), (0, 1, 0))


def trench(s):
    """A clean cut along the ship's back, open to the stern: ledges every 4 m, crowded walls, a quiet floor with one line of light."""
    zs = np.linspace(-4, -170, 29); back = 9.7; [setattr(m, "seal", False) for m in s.sec]   # its blocks stand against a wall
    for i, (z0, z1) in enumerate(zip(zs[:-1], zs[1:])):
        z = (z0 + z1) / 2; m = s.m(z); top = float(shell(z, 0, 1, 9.2)[1]) - .4; t = s.T.rand(3)
        # Floor: two long plates and a sunk line of light.
        for q in (-1, 1): s.slab(m, A(q * .55, 8.2, z1 + .04), A(q * 5.6, 9.0, z0 - .04), 0, "hull", tone=.1 + .3 * t[0]); s.slab(m, A(q * 5.68, 8.2, z1 + .04), A(q * 7.3, 9.12, z0 - .04), 0, "mech", tone=.2); s.trimq(m, *(A(x, 8.72, zz) for x, zz in ((q * 7.32, z0), (q * 7.32, z1), (q * 8.2, z1), (q * 8.2, z0))), "cables", UP)
        s.trimq(m, A(-.3, 8.9, z0), A(-.3, 8.9, z1), A(.3, 8.9, z1), A(.3, 8.9, z0), "light", UP); m.quad([A(-9.8, 8.35, z0), A(9.8, 8.35, z0), A(9.8, 8.35, z1), A(-9.8, 8.35, z1)], "void", n=UP)   # black under the slits of the floor
        for q in (-1, 1):
            out = A(-q, 0, 0); X = lambda d: q * (back - d); s.new(m); m.quad([A(X(0), 8, z0), A(X(0), 8, z1), A(X(0), top, z1), A(X(0), top, z0)], "mech", n=out)
            for lv, y in enumerate((9, 13, 17, 21, 25)):
                h = min(4., top - y)
                if h < 1.2: continue
                r = s.T.rand(6)
                if lv: s.slab(m, A(X(0), y - .34, z1 + .02), A(q * 8.0, y, z0 - .02), 0, "hull" if lv % 2 else "mech", "-x" if q > 0 else "+x"); (lv == 2 or s.lod == 0) and s.trimq(m, A(q * 7.99, y - .30, z0), A(q * 7.99, y - .30, z1), A(q * 7.99, y - .05, z1), A(q * 7.99, y - .05, z0), "light" if lv == 2 else "step", out)
                if h < 2.2: continue
                kind = int(r[0] * 6)
                if kind == 0: s.trimq(m, A(X(.25), y + 1.0, z0), A(X(.25), y + 1.0, z1), A(X(.25), y + 2.5, z1), A(X(.25), y + 2.5, z0), "windows", out); s.slab(m, A(X(0), y, z1 + .1), A(X(.55), y + .95, z0 - .1), .08, "hull", "-x" if q > 0 else "+x"); s.slab(m, A(X(0), y + 2.55, z1 + .1), A(X(.6), min(y + 3.4, top), z0 - .1), .08, "hull", "-x" if q > 0 else "+x")
                elif kind == 1: s.trimq(m, A(X(.2), y + .3, z0), A(X(.2), y + .3, z1), A(X(.2), y + 1.05, z1), A(X(.2), y + 1.05, z0), "louvers", out); s.trimq(m, A(X(.2), y + 1.2, z0), A(X(.2), y + 1.2, z1), A(X(.2), y + 1.95, z1), A(X(.2), y + 1.95, z0), "louvers", out); s.trimq(m, A(X(.35), y + 2.3, z0), A(X(.35), y + 2.3, z1), A(X(.35), y + 2.8, z1), A(X(.35), y + 2.8, z0), "pipes", out)
                elif kind == 2: c = z0 + (z1 - z0) * (.3 + .4 * r[1]); s.slab(m, A(X(0), y + .1, c + .06), A(X(.7), y + min(3.3, h - .4), z0 - .2), .10, "hull", "-x" if q > 0 else "+x", top=(.94, .96)); s.slab(m, A(X(0), y + .1, z1 + .2), A(X(.4), y + min(2.6, h - .4), c - .06), 0, "mech", "-x" if q > 0 else "+x")
                elif kind == 3: [s.trimq(m, A(X(.1), y + a, z0), A(X(.1), y + a, z1), A(X(.1), y + a + b, z1), A(X(.1), y + a + b, z0), n, out) for a, b, n in ((.2, .5, "cables"), (2.6, .5, "pipes"))]
                elif kind == 4: s.slab(m, A(X(0), y + .2, z1 + .5), A(X(1.1), y + 1.5, z0 - .5), 0, "mech", "-x" if q > 0 else "+x", top=(.8, .94)); s.trimq(m, A(X(.12), y + 1.9, z0), A(X(.12), y + 1.9, z1), A(X(.12), y + 2.65, z1), A(X(.12), y + 2.65, z0), "louvers", out)
                if s.lod == 0:
                    for j in range({0: 1, 1: 1, 2: 0, 3: 4, 4: 2, 5: 5}[kind]):
                        u = s.D.rand(3); s.put(int(s.D.choice([0, 1, 2, 3, 9, 10, 11, 13, 16, 23, 24, 25, 28, 29, 4, 18] if kind != 0 else [6, 13, 21])), A(X(.02 if kind else .3), y + (1.7 if kind in (3, 5) else 2.2) + (u[0] - .5) * .9, z0 + (z1 - z0) * (j + .5) / max(1, {0: 1, 1: 1, 3: 4, 4: 2, 5: 5}.get(kind, 1))), out, scale=.85 + .3 * u[1])
                    if lv and s.D.rand() < .35: s.put(6, A(q * 8.25, y, z), (0, 1, 0), scale=(1, 1.2, 1))
                    if s.D.rand() < .12: s.put(5, A(X(.75), y + 1.2, z0 - 1), out, scale=(.66, 1, 1))
            s.slab(m, A(q * 9.95, top - .95, z1), A(q * 9.02, top - .35, z0), 0, "mech", "-x" if q > 0 else "+x", tone=.2)   # coping: the shell's edge rests on it
            # A frame every second bay, full height.
            if i % 2 == 0: s.slab(m, A(X(0), 8.6, z0 - .55), A(q * 7.75, top + .3, z0 + .55), .14, "hull", "-x" if q > 0 else "+x", tone=.12)
    [setattr(m, "seal", True) for m in s.sec]
    for j, z in enumerate((-30, -62, -95, -125, -152)):
        m = s.m(z); y = (22.0, 20.6, 22.6, 20.8, 21.6)[j]; s.new(m); s.slab(m, A(-9, y, z - 1.7), A(9, y + .7, z + 1.7), .12, "hull", closed=True, tone=.3); s.slab(m, A(-9, y + .7, z - 1.9), A(9, y + 1.15, z - 1.5), .06, "mech"); s.slab(m, A(-9, y + .7, z + 1.5), A(9, y + 1.15, z + 1.9), .06, "mech")
        for q in (-1, 1): s.trimq(m, A(-9, y + .13, z + q * 1.71), A(9, y + .13, z + q * 1.71), A(9, y + .57, z + q * 1.71), A(-9, y + .57, z + q * 1.71), "pipes", (0, 0, q)); s.new(m); [s.bar(m, A(k * 9, y - 2.6, z + q * 1.2), A(k * 4.6, y + .1, z + q * 1.2), .20) for k in (-1, 1)]; [s.put(6, A(x, y + 1.1, z + q * 1.6), (0, 1, 0), turn=pi / 2) for x in (-6, -2, 2, 6)]
        [s.put(int(s.D.choice([1, 13, 0, 19, 25])), A(x, y, z), (0, -1, 0), turn=pi / 2) for x in (-4, 4)]
    # The shell's cut aft end, both sides: decks and ribs seen in section.
    m = s.sec[6]
    for q in (-1, 1):
        a = np.linspace(0, 1, 13); p = shell(np.full(13, -170.), a, q, 9.2); p2 = np.vstack([p, A(q * 9.2, 4.6, -170)[None]]); c = p2.mean(0); s.new(m, .1); s_in = c + (p2 - c) * .985; s_in[:, 2] = -168.6; m.add(s_in, (0, 0, -1), None, [(0, i, i + 1) for i in range(1, len(s_in) - 1)], "mech")
        for y in (8.5, 12.5, 16.5, 20.5): x = float(half(-170)) * .93 if y < 18 else float(half(-170)) * .82; s.slab(m, A(q * 9.3, y, -170.4), A(q * x, y + .5, -168.4), 0, "hull", "-z"); [s.trimq(m, A(q * x0, y + .75, -168.75), A(q * x1, y + .75, -168.75), A(q * x1, y + 2.25, -168.75), A(q * x0, y + 2.25, -168.75), "windows", (0, 0, -1)) for x0, x1 in ((9.6, x - 1.2),) if y < 20]
        for x in (9.8, 14.2, 18.4): s.slab(m, A(q * (x - .35), 5, -170.6), A(q * (x + .35), 25.5 - (x - 9.8) * .35, -168.5), 0, "mech", "-z")
        for i in range(9): t = s.D.rand(2); s.put(int(s.D.choice([9, 11, 23, 28, 13, 2])), A(q * (10.5 + 8.5 * t[0]), 6.2 + 4 * (i % 4) + .8 + t[1], -168.8), (0, 0, -1), scale=.8)


FINS = [(q, z, 22 + 12 * i / 6) for q in (-1, 1) for i, z in enumerate(np.linspace(-99, -159, 7))]; BROKEN = (-1, 3)


def fin(s, m, base, height, lean, chord, thick, a0=0., a1=1., jag=0):
    """A raked blade: spar, skin plates, a bright worn leading edge."""
    up = unit(A(lean, np.cos(math.radians(20)), -np.sin(math.radians(20)))); c = lambda t: chord * (1 - .66 * np.maximum(t, 0) ** 1.15); th = lambda t: thick * (1 - .70 * t); sweep = lambda t: A(0, 0, -1) * (height * .16 * np.maximum(t, 0) ** 2.2)[..., None]; q = [(0, 0), (.20, .5), (.74, .5), (1, .16), (1, -.16), (.74, -.5), (.20, -.5)]
    def P(t, k): x, y = q[k % 7]; o = A(1, 0, 0); return base + sweep(t) + up * (t * height)[..., None] + (o * (y * th(t))[..., None]) + A(0, 0, 1) * (chord * .5 - x * c(t))[..., None]
    inn = lambda t: base + sweep(t) + up * (np.asarray(t) * height)[..., None] + A(0, 0, 1) * (chord * .5 - .5 * c(np.asarray(t)))[..., None]; H = height
    s.cur = m; e = np.array([0, .13, .155, .52, 1.] if s.lod == 0 else [0, .2, .6, 1.]); e = np.unique(np.clip(e, a0, a1))
    for k in range(7):
        sk = Skin(lambda t, r, k=k: P(t / H, k) * (1 - r)[..., None] + P(t / H, k + 1) * r[..., None], lambda t: inn(t / H), turn=True)
        for t0, t1 in zip(e[:-1], e[1:]):
            slim = t1 - t0 < .035; s.plate(m, sk, t0 * H + (.05 if s.lod == 0 else 0), t1 * H - (.05 if s.lod == 0 else 0), *((.004, .996) if s.lod == 0 else (0, 1)), *((-.10, -.10) if slim and s.lod == 0 else (.03, .03) if s.lod == 0 else (0, 0)), bev=.05 if k in (1, 2, 4, 5) else 0, wall=0, slot="mech" if slim or k == 3 else "hull", tone=None if k not in (0, 6) else .8)
    ks = np.linspace(a0 + .004, a1 - .004, 3 if a1 - a0 < .9 else 4); core_ = [(lambda r: r.mean(0) + (r - r.mean(0)) * [.72, 1, .93])(np.stack([P(np.array(t), i) for i in range(7)])) for t in ks]
    for r0, r1 in zip(core_[:-1], core_[1:]) if s.lod == 0 else (): s.new(m, .1); heart = (r0.mean(0) + r1.mean(0)) / 2; [m.quad([r0[i], r1[i], r1[(i + 1) % 7], r0[(i + 1) % 7]], "void", n=((r0[i] + r1[(i + 1) % 7]) / 2 - heart) * [1, 0, .15]) for i in range(7)]
    for t, sg in ((a0, -1), (a1, 1)):
        ring = np.stack([P(np.array(t), k) for k in range(7)]); s.new(m); cen = ring.mean(0); r = s.T.uniform(-1, 1, 7) * jag; m.add(np.vstack([ring + up * r[:, None] * .0, [cen + up * jag * sg * .4]]), up * sg, None, [(7, i, (i + 1) % 7) for i in range(7)], "mech")
        if jag and (sg > 0) == (a0 == 0): [m.box(cen + A(s.T.uniform(-.5, .5), 0, s.T.uniform(-.38, .38) * chord), A(.35, .35, s.T.uniform(1, 2.6)), 0, (.3, .3), (s.T.uniform(-.4, .4), s.T.uniform(-.4, .4)), "mech", R=np.stack([A(1, 0, 0), np.cross(up * sg, A(1, 0, 0)), up * sg], 1)) for _ in range(6)]
    return up


def fins(s):
    loose = None
    for i, (q, z, h) in enumerate(FINS):
        s.T = np.random.RandomState(200 + i); m = s.m(z); x = 13.2; b = A(q * x, float(shell(z, .10, q, 9.2)[1]) - 1.4, z); gone = (q, i % 7) == BROKEN; chord = 9.4
        s.slab(m, b + A(-1.9, .6, -5.4), b + A(1.9, 2.4, 5.0), .22, "hull", top=(.8, .92), tone=.2); s.slab(m, b + A(-2.5, .4, -3.6), b + A(2.5, 1.7, 3.4), .15, "mech", top=(.8, .9))
        for e in (-1, 1): s.put(int(s.D.choice([10, 9, 23])), b + A(e * 3.1, 1.3, 0), (0, 1, 0), scale=.8); s.put(16, b + A(e * 1.75, 1.9, -1), (e, .25, 0), scale=.8)
        if gone:
            fin(s, m, b, h, q * .10, chord, 2.2, 0., .46, .8); piece = Shape(77, True, 4.3 if s.lod == 0 else 13); piece.steps = 2048; piece.seal = True; up = unit(A(q * .10, .94, -.342)); mid = b + up * h * .73; tgt = piece if s.lod == 0 else m
            # The broken half hangs beside its stump, turned a little: it has been doing so for a very long time.
            R = Matrix.Rotation(.42, 4, V((.3, .5, 1))) @ Matrix.Rotation(-.35, 4, "X"); tgt.at = Matrix.Translation(V(mid + A(q * 7.5, 4.5, -2.0))) @ R @ Matrix.Translation(V(-mid)); fin(s, tgt, b, h, q * .10, chord, 2.2, .50, 1., .8); tgt.at = None; loose = (piece, mid + A(q * 7.5, 4.5, -2.0))
        else: fin(s, m, b, h, q * .10, chord, 2.2)
    return loose


def core(s):
    """What stands behind every groove and gap: a closed black body 1.5 m under the plates, and the bulkheads that end it."""
    slot = "mech" if s.sec[0] is s.sec[1] else "void"; zs = np.concatenate([np.linspace(149, -4.2, 13), np.linspace(-4.2, -169, 14)[1:]])
    for side in (-1, 1):
        for a, b in zip(zs[:-1], zs[1:]):
            m = s.m((a + b) / 2); aft = b < -5; sk = Skin(lambda z, q, side=side, aft=aft: shell(z, q, side, 9.3 if aft else .02), lambda a: np.stack([np.zeros_like(a), np.full_like(a, 11.), a], -1)); end = 1.
            if side < 0 and a > -4 and b < 50 or side < 0 and a > 58 and b < 92: end = min(sk.find(z, 1, 25.6) for z in (a, b))   # the mouth and the wound stay open
            q = np.linspace(.02 if aft else 0, end, 9 if end == 1 else 4); X, Y = np.meshgrid([a, b], q, indexing="ij"); p, n = sk.at(X, Y); p = p - n * 1.5; s.new(m, .1); [m.quad([p[0, i], p[1, i], p[1, i + 1], p[0, i + 1]], slot, n=n[0, i] + n[1, i + 1]) for i in range(len(q) - 1)]
    if slot == "void" and s.lod == 0: s.new(s.sec[2], .1); around(s.sec[2], 1.5, edge(2, .05)[1] + .05, 58.9, 98., 26., slot)
    bot = lambda z: float(np.where(z < -60, -31 - 3 * np.sin(pi / 2 * np.clip((z + 170) / 110, 0, 1)), -34 + 22 * np.clip((z + 60) / 210, 0, 1) ** 1.5)); top = lambda z: float(15 - 9.5 * np.clip((z - 60) / 96, 0, 1) ** 1.6); foot = lambda z: float(4 - 1.6 * np.clip((z - 20) / 130, 0, 1))
    def blade(z): d = bot(z) + 5.4; return [(top(z) - 2.7, 1.1), (top(z) - 3.0, -3.4), (top(z) + (foot(z) - top(z)) * .62 - 2.6, -3.2 + d * .55), (foot(z) - 1.1, bot(z) + 1.2)]
    zs = np.linspace(155, -166, 23)
    for a, b in zip(zs[:-1], zs[1:]):
        m = s.m((a + b) / 2); P0, P1 = blade(a), blade(b); s.new(m, .1)
        for q in (-1, 1): [m.quad([A(q * P0[i][0], P0[i][1], a), A(q * P1[i][0], P1[i][1], b), A(q * P1[i + 1][0], P1[i + 1][1], b), A(q * P0[i + 1][0], P0[i + 1][1], a)], slot, n=(q, -.25, 0)) for i in range(3)]
        m.quad([A(-P0[3][0], P0[3][1], a), A(P0[3][0], P0[3][1], a), A(P1[3][0], P1[3][1], b), A(-P1[3][0], P1[3][1], b)], slot, n=(0, -1, 0)); m.quad([A(-P0[0][0], 1.1, a), A(P0[0][0], 1.1, a), A(P1[0][0], 1.1, b), A(-P1[0][0], 1.1, b)], slot, n=UP)
    # The same inside the engine block, the tines and the fins, whose plates also have joints.
    def loft(m, rings):
        for r0, r1 in zip(rings[:-1], rings[1:]): c = (r0.mean(0) + r1.mean(0)) / 2; s.new(m, .1); [m.quad([r0[i], r1[i], r1[(i + 1) % len(r0)], r0[(i + 1) % len(r0)]], slot, n=unit((r0[i] + r1[(i + 1) % len(r0)]) / 2 - c)) for i in range(len(r0))]
    def block(z): k = .60 + .40 * np.clip((-146 - z) / 26, 0, 1) ** .8; o = np.array([(a * k, 8 - (8 - b) * (.55 + .45 * k), z) for a, b in ((-28.5, 8), (28.5, 8), (31, 5), (31, -13), (18, -34), (-18, -34), (-31, -13), (-31, 5))]); c = o.mean(0); return c + (o - c) * [.93, .93, 1]
    loft(s.sec[6], [block(z) for z in (-148.5, -154, -162, -172, -184, -196.5)])
    if slot == "void":
        for side in (-1, 1):
            t = lambda z: np.clip((z - 146) / 64, 0, 1); loft(s.sec[0], [np.column_stack([octagon(side * (7 + 6.5 - 4 * t(z) ** 1.15), 12.5 - .5 * t(z), (6.5 - 4 * t(z) ** 1.15) - 1.0, (8.6 - 4.1 * t(z) ** 1.25) - 1.0, 1.2), np.full(8, z)]) for z in (150.5, 165., 180., 195., 206.5)])
    # The bow end under the prow, and the wall where the engine block grows out of the keel.
    bev = .2 if s.lod == 0 else 0; m = s.sec[0] if slot == "void" else s.m(150); w = float(half(150)); e = shell(150., 1., 1, 2.2); s.new(m, .2); m.prism([(-w * .8 + 1.5, .9), (w * .8 - 1.5, .9), (w * .8 - 1.45, 5.1), (e[0] - .1, e[1] + .6), (-e[0] + .1, e[1] + .6), (-w * .8 + 1.45, 5.1)], 148.6, 150.2, bev, "mech")
    if slot == "void": s.new(m, .5); m.prism([(-w * .62, 1.9), (w * .62, 1.9), (w * .62, 4.6), (w * .5, 6.6), (-w * .5, 6.6), (-w * .62, 4.6)], 150.1, 150.7, bev, "hull"); s.trimq(m, A(-w * .55, 2.5, 150.72), A(w * .55, 2.5, 150.72), A(w * .55, 4.0, 150.72), A(-w * .55, 4.0, 150.72), "windows", (0, 0, 1))
    k = .60; o = [(a * k, 8 - (8 - b) * (.55 + .45 * k)) for a, b in ((-28.5, 8), (28.5, 8), (31, 5), (31, -13), (18, -34), (-18, -34), (-31, -13), (-31, 5))][::-1]; m = s.m(-147); s.new(m, .2); m.prism(np.array(o) * [1.0, 1.0], -149.2, -146.6, bev, "mech")
    if slot == "void": q = np.array(o); c = q.mean(0); s.new(m, .5); m.prism(c + (q - c) * .86, -146.7, -146.1, bev, "hull"); [s.trimq(m, A(x0, y, -146.08), A(x1, y, -146.08), A(x1, y + .75, -146.08), A(x0, y + .75, -146.08), "louvers", (0, 0, 1)) for y in (-7, -13) for x0, x1 in ((-14, -9.6), (9.6, 14))]
    # Over the portal, where the shell steps back to let the trench begin.
    m = s.m(-4) if slot == "void" else s.sec[0]; s.new(m, .2); x = np.linspace(-9.9, 9.9, 7); y = [float(shell(-4., 0., 1, max(abs(v), .02))[1]) - .5 for v in x]
    for i in range(6): m.quad([A(x[i], 23.6, -4.25), A(x[i + 1], 23.6, -4.25), A(x[i + 1], y[i + 1], -4.25), A(x[i], y[i], -4.25)], "mech", n=(0, 0, -1)); s.lod or m.quad([A(x[i], 23.6, -4.23), A(x[i + 1], 23.6, -4.23), A(x[i + 1], y[i + 1], -4.25), A(x[i], y[i], -4.25)], "mech", n=(0, 0, 1))   # its front shows over the end of the spine
    if slot == "void": s.trimq(m, A(-7, 25.2, -4.3), A(7, 25.2, -4.3), A(7, 26.7, -4.3), A(-7, 26.7, -4.3), "windows", (0, 0, -1)); s.slab(m, A(-9.6, 27.2, -4.2), A(9.6, 27.8, -4.9), .1, "hull", "-z", tone=.5)


def mouth(s):
    """The hangar's outer frame, and for far views a plain dark room behind it."""
    m2, m3 = s.sec[2], s.sec[3]; y0, y1, z0, z1 = 7., 23., -2., 46.; X = lambda y: -float(np.interp(y, *zip(*[(p[1], -p[0]) for p in shell(np.full(60, 22.), np.linspace(1, .1, 60), -1, 2.2)])))
    for a, b, m in ((46.0, 30.02, m2), (29.98, 14, m3), (13.96, -2.0, m3)):
        s.slab(m, A(-33, y1, b), A(-38.0, y1 + 2.1, a), .25, "hull", "-x", tone=.75); s.slab(m, A(-33, y1 + .3, b + .5), A(-38.7, y1 + 1.3, a - .5), .15, "mech", "-x"); s.slab(m, A(-33, y0 - 1.7, b), A(-38.6, y0, a), .25, "hull", "-x", tone=.75); s.slab(m, A(-36, y0 - 1.3, b + .4), A(-39.3, y0 - .5, a - .4), .15, "mech", "-x")
        s.trimq(m, A(-33, y1 - .01, a), A(-33, y1 - .01, b), A(-33.4, y1 - .01, b), A(-33.4, y1 - .01, a), "light", (0, -1, 0)); s.trimq(m, A(-38.02, y1 + .2, a), A(-38.02, y1 + .2, b), A(-38.02, y1 + .45, b), A(-38.02, y1 + .45, a), "light", (-1, 0, 0)); s.trimq(m, A(-38.62, y0 - .4, a), A(-38.62, y0 - .4, b), A(-38.62, y0 - .15, b), A(-38.62, y0 - .15, a), "light", (-1, 0, 0))
    for z, d, m in ((z1, 1, m2), (z0, -1, m3)):
        s.slab(m, A(-33, y0 - 1.7, z), A(-38.4, y1 + 2.1, z + d * 1.9), .25, "hull", "-x", tone=.75); s.slab(m, A(-33, y0 + 1, z + d * .5), A(-39.1, y1 - 1, z + d * 1.4), .15, "mech", "-x"); s.trimq(m, A(-38.42, y0, z + d * .2), A(-38.42, y1, z + d * .2), A(-38.42, y1, z + d * .45), A(-38.42, y0, z + d * .45), "light", (-1, 0, 0))
        for yy in (8.5, 12.2, 15.9, 19.6): s.put(int(s.D.choice([27, 26, 13, 2])), A(-38.4, yy + 1.2, z + d * 1.0), (-1, 0, 0), scale=.7)
    for i in range(11): s.put([26, 8, 14, 13, 21, 2][i % 6], A(-36.5, y1 + 2.1, z0 + 2 + i * 4.4), (0, 1, 0), scale=.8)
    if s.lod == 0:
        # Ribs inside the frame: without them its faces are flat walls, and nothing tells how big the opening is.
        def rib(m, lo, hi, b, slot, away): m.part(); s.slab(m, lo, hi, b, slot, away, fresh_=False)
        for z, d, m in ((z1, -1, m2), (z0, 1, m3)):
            for y in (9.2, 13.2, 17.2, 21.2): rib(m, A(-37.6, y - .7, z), A(-33.6, y + .7, z + d * .34), .07, "hull", "+z" if d > 0 else "-z"); rib(m, A(-36.9, y - .4, z), A(-34.4, y + .4, z + d * .52), .05, "mech", "+z" if d > 0 else "-z")
            for y in (11.2, 15.2, 19.2): s.put(int(s.D.choice([13, 21, 2, 17])), A(-35.5, y, z + d * .02), (0, 0, d), scale=.75)
            for y in (6.2, 10.4, 14.6, 18.8, 23.6): rib(m, A(-38.3, y - .55, z - d * .15), A(-38.95, y + .55, z - d * 1.8), .08, "hull", "-x")
        for i in range(8):
            z = z0 + 3 + i * 6; m = s.m(z); rib(m, A(-37.4, y1, z - .8), A(-33.6, y1 - .30, z + .8), .07, "hull", "-y"); rib(m, A(-38.0, y1 + .1, z - .9), A(-38.95, y1 + 1.9, z + .9), .10, "hull", "-x"); rib(m, A(-38.5, y0 - 1.55, z - .9), A(-39.5, y0 - .15, z + .9), .10, "hull", "-x")
            for q in (-1, 1): rib(m, A(-36.8, y0, z + q * 1.6 - .35), A(-33.4, y0 + .10, z + q * 1.6 + .35), .03, "mech", "+y")
    # Skirts: they close the space between the frame and the hull plates around it.
    for a, b, m in ((49.5, 30, m2), (30, 14, m3), (14, -4.4, m3)): s.slab(m, A(-20, y1 + 1.0, b), A(X(25.5) + .5, y1 + 2.6, a), 0, "mech", "+y"); s.slab(m, A(-20, y0 - 2.6, b), A(X(6.) + .4, y0 - 1.2, a), 0, "mech", "-y"); s.slab(m, A(-28, y1 + 1.0, b), A(-34.5, y1 + 1.9, a), 0, "mech", "+y"); s.slab(m, A(-26, y0 - 1.6, b), A(-34.5, y0 - .8, a), 0, "mech", "-y")
    for z, m in ((49.0, m2), (-4.0, m3)): s.slab(m, A(-24, 4.5, z - 1.0), A(-35.4, 25.0, z + 1.0), .1, "hull", "-x", tone=.4)
    if s.lod:
        for (a, b, m) in ((46.4, 30, m2), (30, -2.4, m3)):
            s.new(m, .2); x0, x1 = -33.2, 9.4; ya, yb = 6.6, 23.4; m.quad([A(x0, ya, a), A(x0, ya, b), A(x1, ya, b), A(x1, ya, a)], "mech", n=(0, 1, 0)); m.quad([A(x0, yb, a), A(x0, yb, b), A(x1, yb, b), A(x1, yb, a)], "mech", n=(0, -1, 0)); m.quad([A(x1, ya, a), A(x1, ya, b), A(x1, yb, b), A(x1, yb, a)], "mech", n=(-1, 0, 0))
        m2.quad([A(x0, ya, 46.4), A(x1, ya, 46.4), A(x1, yb, 46.4), A(x0, yb, 46.4)], "mech", n=(0, 0, -1)); [m3.quad([A(a, ya, -2.4), A(b, ya, -2.4), A(b, yb, -2.4), A(a, yb, -2.4)], "mech", n=(0, 0, 1)) for a, b in ((x0, -7), (7, x1))]; [m3.quad([A(q * 7, ya, -2.5), A(q * 10, ya, -2.5), A(q * 10, 24.4, -2.5), A(q * 7, 24.4, -2.5)], "mech", n=(0, 0, -1)) for q in (-1, 1)]


def roof(x, z): return float(MID + (crown(z) - MID) * (1 - np.clip(abs(x) / half(z), 0, 1) ** POWER) ** (1 / POWER))   # height of the skin over a point


def wound(s):
    """Something struck the port flank from inside: bare ribs, torn decks, plates peeled outward, shards that never left."""
    sk = Skin(lambda z, q: shell(z, q, -1, 2.2), lambda a: np.stack([np.zeros_like(a), np.full_like(a, 11.), a], -1)); z0, z1 = 91.5, 58.5; D, E = np.random.RandomState(81), np.random.RandomState(82)
    for z in np.arange(60, 91, 3.):
        # Near the ends of the tear the ribs are only bent; in the middle they are gone, and there one can fly in.
        m = s.m(z); mid = 67 < z < 83; q = np.linspace(sk.find(z, 1, 25.5), sk.find(z, 1, 4.6), 13 if s.lod == 0 else 5); p, n = sk.at(np.full(len(q), z), q); u, L = np.linspace(0, 1, len(q)), D.uniform(.10, .34, 2); r = D.uniform(-1, 1, 4)
        for run, t in ((u < L[0], u / L[0]), (u > 1 - L[1], (1 - u) / L[1])) if mid else ((u > -1, np.sin(pi * u)),):
            if run.sum() < 2: run = np.arange(len(u)) < 2 if run[0] else np.arange(len(u)) > len(u) - 3
            c = p[run] - n[run] * 1.3 + (n[run] * (1.4 * abs(r[0]) + .3) + A(0, 0, r[1] * 1.2)) * (np.clip(t[run], 0, 1) ** 2)[:, None]; s.new(m)
            for o in (-.28, .28): m.tube(c + A(0, 0, o), .16, 4, "mech", up=(0, 0, 1), flat=True, caps=mid)
            m.tube(c - n[run] * .5, .24, 4, "mech", up=(0, 0, 1), flat=True, caps=mid)
    if s.lod == 0: rim(s)
    for a, b in ((z0, 75), (75, z1)) if s.lod else ():   # from afar: decks and a wall
        m = s.m((a + b) / 2); s.new(m, .1); m.quad([A(-21, 4.6, a), A(-21, 4.6, b), A(-21, roof(21, b) - .8, b), A(-21, roof(21, a) - .8, a)], "mech", n=(-1, 0, 0))
        for y in (8, 12, 16, 20):
            # Decks with torn outer edges: a jagged row of floor slabs.
            for z in np.arange(b, a - .1, 5.5): w = 5.4; x = -23.5 - E.uniform(0, 1) ** .7 * (8.2 - abs(z - 75) * .05); s.slab(m, A(-21, y - .35, z + .05), A(x, y, min(z + w, a)), 0, "mech", "-x", tone=.3)
            s.trimq(m, A(-21.05, y + .8, a), A(-21.05, y + .8, b), A(-21.05, y + 2.3, b), A(-21.05, y + 2.3, a), "windows" if y in (12, 20) else "louvers", (-1, 0, 0))
    for z, m in ((z0, s.sec[1]), (z1, s.sec[2])) if s.lod else (): s.new(m, .1); pp, nn = sk.at(np.full(9, z), np.linspace(sk.find(z, 0, -21), .995, 9)); pp = np.vstack([[A(-21, 4.6, z)], pp - nn * .8]); pp[:, 2] = z; m.add(pp, (0, 0, -1 if z > 75 else 1), None, [(0, i, i + 1) for i in range(1, 9)], "mech")
    # Peeled plates: each hinges on the rim and curls away from the ship.
    for i in range(18):
        t = i / 18 * 2 * pi + D.uniform(-.12, .12); zc, yc = 75 + 14.8 * np.cos(t), HOLE[1] + 8.4 * np.sin(t); q = sk.find(zc, 1, yc); p, n = sk.at(zc, q); d = unit(A(0, yc - HOLE[1], (zc - 75) * .7)); d = unit(d - n * (d @ n)); w = np.cross(n, d); L, rad, wide = D.uniform(3, 7.5), D.uniform(3.5, 9), D.uniform(1.6, 3.6); tw = D.uniform(-.35, .35)
        f = lambda a, b, p=p, n=n, d=d, w=w, L=L, rad=rad, wide=wide, tw=tw: p + d * (-.8 + rad * np.sin(a / rad) * .8)[..., None] + n * (.3 + rad * (1 - np.cos(a / rad)) + a * .25)[..., None] + (w + n * tw * 0) * ((b - .5) * wide * (1 - .35 * a / L) + a * tw)[..., None]; sk2 = Skin(f, p + n * 30 - d * 6); s.plate(s.m(zc), sk2, 0, L, 0, 1, .06, .06, bev=.03, wall=.11, slot="hull", fine=1.6); sk3 = Skin(f, p - n * 30 + d * 6); e, h = (-.012, .155) if s.lod == 0 else (0, .12); s.plate(s.m(zc), sk3, e, L - e, e / 2, 1 - e / 2, h, h, bev=.03, wall=0, slot="mech", fine=1.6)
    for i in range(60):
        z = 75 + D.normal(0, 11); m = s.m(np.clip(z, 58, 92)); r = 2 + 17 * D.rand() ** 1.4; pos = A(-34 - r, 14 + D.normal(0, 5.5), z); sz = .5 + 2.6 * D.rand() ** 3; k = D.randint(4, 7); an = np.sort(D.rand(k)) * 1.2 + np.arange(k) * 2 * pi / k; R = np.array(Euler(D.uniform(-3, 3, 3)).to_matrix()); s.new(m); m.prism(np.stack([np.cos(an) * D.uniform(.6, 1.2, k), np.sin(an) * D.uniform(.5, .9, k)], 1) * sz, -.05, .05, 0, "hull" if i % 3 else "mech", R, pos); m.prism(np.stack([np.cos(an) * .5, -np.sin(an) * .5], 1)[::-1] * sz, .04, .07, 0, "mech", R @ np.diag([1., -1., -1.]), pos)


def rim(s):
    """The torn edge of the wound seen from the side: armor, a dark layer, the wall of the room behind, each torn along its own line; pipes and bars stick out of it."""
    D = np.random.RandomState(83); a, kA = edge(1, .05); kB, kC = edge(2, .05)[1] + .05, edge(3, .05)[1]; P = lambda k, d: flank(HOLE[0] + HOLE[2] * k * np.cos(a), np.maximum(HOLE[1] + HOLE[3] * k * np.sin(a), lip(HOLE[0] + HOLE[2] * k * np.cos(a)) + .02), d); mid = A(-22, HOLE[1], HOLE[0]); L = [P(kA, -.1), P(kA, 1.), P(kB, 1.), P(kB, 2.1), P(kC, 2.1), P(kC, 2.56)]; j = np.roll(np.arange(72), -1); K = (kA, kA, kB, kB, kC, kC)
    for i, slot in enumerate(("hull", "mech", "mech", "mech", "hull")):
        p, q, n = L[i][0], L[i + 1][0], L[i][1]
        for f in range(72): c = (p[f] + q[j[f]]) / 2; w = np.cross(p[j[f]] - p[f], q[f] - p[f]); w = w * np.sign(w @ (mid - c) if i % 2 == 0 else w @ n[f] * (K[i][f] - K[i + 1][f])); f % 6 == 0 and s.new(s.m(c[2]), .1 + .3 * D.rand()); s.m(c[2]).quad([p[f], p[j[f]], q[j[f]], q[f]], slot, n=unit(w), wear=.5 if i in (0, 4) else 0); (i < 2 or c[1] < HOLE[1]) and s.m(c[2]).quad([x - unit(w) * .02 for x in (p[f], p[j[f]], q[j[f]], q[f])], "mech", n=-unit(w))   # its far side shows where plates are gone
    for i in range(34):
        f = D.randint(72); z, y = HOLE[0] + HOLE[2] * 1.08 * np.cos(a[f]), HOLE[1] + HOLE[3] * 1.08 * np.sin(a[f]); p, n = flank(z, max(y, lip(z) + .1), D.uniform(1.1, 2.8)); d = unit(A(p[0] * 0 - n[1] * 0, HOLE[1] - y, HOLE[0] - z)); d = unit(d - n * (d @ n)); L_ = D.uniform(1.2, 3.4); k = np.linspace(0, 1, 5)[:, None]; e = D.uniform(-1, 1, 3); thick = D.choice([.05, .08, .16]); m = s.m(p[2]); s.new(m); m.tube(p + d * L_ * k + (n * (.3 + e[0]) * 1.1 + np.cross(d, n) * e[1]) * k ** 2.2 * L_ * .35, thick, 6 if thick > .1 else 4, "mech", up=(.2, .3, .9), flat=thick < .06, caps=True)


def lifter(s, m, at, seed, parts=range(5), whole=True):
    """An 11 m cargo lifter, nose to -x: a dark core in eight-sided shells, a black canopy, engine pods at its sides. Without `whole` it has lost shells, a pod and its fins."""
    S = [(-5.6, .35, 1.5, 2.1, .15), (-4.4, .95, 1.15, 2.75, .4), (-2.4, 1.45, .95, 3.35, .6), (-.2, 1.6, .9, 3.5, .65), (2.2, 1.55, .9, 3.45, .65), (4.2, 1.15, 1.15, 3.1, .5)]; D = np.random.RandomState(seed); m.at = at; turn = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], dtype=float)
    def ring(f, g): x, w, lo, hi, c = np.array(S[int(f)]) * (1 - f % 1) + np.array(S[min(int(f) + 1, 5)]) * (f % 1); w, lo, hi = w - g, lo + g, hi - g; return np.array([(x, y, z) for y, z in ((lo, -w + c), (lo, w - c), (lo + c, w), (hi - c, w), (hi, w - c), (hi, -w + c), (hi - c, -w), (lo + c, -w))])
    def shell_(f0, f1, g, slot, keep):
        a, b = ring(f0, g), ring(f1, g); mid = (a.mean(0) + b.mean(0)) / 2
        for j in range(8):
            if D.rand() > keep: continue
            k = (j + 1) % 8; n = unit(np.cross(b[j] - a[j], a[k] - a[j])); n = n * np.sign(n @ ((a[j] + b[k]) / 2 - mid)); w = np.linalg.norm(a[k] - a[j]) / 2; o = j * .37; m.quad([a[j], b[j], b[k], a[k]], slot, n=n, wear=.3, uv=[(a[j][0] / 3.2, o), (b[j][0] / 3.2, o), (b[k][0] / 3.2, o + w / 1.6), (a[k][0] / 3.2, o + w / 1.6)] if slot == "hull" else None)   # a small craft wears small panels
            if slot == "hull": a_, b_ = ring(f0, .14), ring(f1, .14); [m.quad([o_[j], o_[k], i_[k], i_[j]], "mech", n=(d, 0, 0)) for o_, i_, d in ((a, a_, -1), (b, b_, 1))]; whole or [m.quad([a[u], b[u], b_[u], a_[u]], "mech", n=unit(a[u] - a[v])) for u, v in ((j, k), (k, j))]   # the thickness of the plate; a wreck's plates have lost their neighbors, so their long edges show too
            if slot == "hull" and w > .45 and D.rand() < .62:   # a hatch, a vent or a box on it, from the ship's own kit
                u = D.uniform(.3, .7); c = (a[j] + a[k]) / 2 * (1 - u) + (b[j] + b[k]) / 2 * u; q = at.to_3x3(); s.put(int(D.choice([21, 13, 12, 8, 2, 17, 20, 0])), np.array(at @ V(c)), np.array(q @ V(n)), up=np.array(q @ V((1, 0, 0))), scale=D.uniform(.32, .55), sink=.01)
    for i in parts: m.part(.35 + .3 * D.rand()); shell_(i + .03, i + .97, 0, "hull", 1 if whole else .62); m.part(.3); shell_(i, i + 1, .13, "mech", 1)
    for f, d in ((parts[0], -1), (parts[-1] + 1, 1)): r = ring(f, .13); m.part(.2); m.add(r, (d, 0, 0), None, [(0, j, j + 1) for j in range(1, 7)], "mech")
    if not whole:   # the frames and stringers that stick out of the tear
        f, d = (parts[0], -1) if parts[0] else (parts[-1] + 1, 1); r = ring(f, .10)
        for e, keep in ((.55, .85), (1.15, .5)): q = r + A(d * e, 0, 0); [m.part(.2) and m.tube([q[j], q[(j + 1) % 8]], .07, 4, flat=True, up=(1, 0, 0), caps=True) for j in range(8) if D.rand() < keep]
        for j in range(8): L = D.uniform(.5, 1.9); m.part(.3); m.tube([r[j], r[j] + A(d * L * .6, 0, 0), r[j] + A(d * L, *D.uniform(-.35, .35, 2))], .05, 4, flat=True, up=(.1, .9, .3), caps=True)
    box = lambda lo, hi, slot, top=(1, 1), b=.06: (m.part(), m.box(A((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2), (hi[2] - lo[2], hi[0] - lo[0], hi[1] - lo[1]), b, top, (0, 0), slot, True, turn))
    if 1 in parts: box((-3.9, 2.75, -.8), (-1.1, 3.95, .8), "hullblack", (.6, .5))
    if 4 not in parts: m.at = None; return
    box((-.5, 3.4, -.5), (3.7, 3.95, .5), "mech", (.7, .85))
    for q in (-1, 1):
        if not whole and q > 0: continue
        pod(m, A(.3, 2.5, q * 3.05)); box((-.9, 2.25, min(q * 1.4, q * 2.4)), (1.5, 2.65, max(q * 1.4, q * 2.4)), "hull"); box((-.4, 2.38, min(q * 3.8, q * 4.9)), (1.6, 2.6, max(q * 3.8, q * 4.9)), "hull"); m.part(); x = (.1, 2.0)[::q]; m.strip([A(x[0], 1.75, q * 1.62), A(x[1], 1.75, q * 1.62), A(x[1], 2.5, q * 1.62), A(x[0], 2.5, q * 1.62)], "louvers")
        if whole: box((2.9, 3.1, q * .95 - .09), (4.5, 4.15, q * .95 + .09), "hull", (1, .55), .03)
    m.at = None


def pod(m, c):
    """One lifter engine: a banded drum with a deep intake and a nozzle."""
    m.part(.55); m.lathe([(.02, -1.7), (.62, -2.5), (.80, -2.5), (.92, -2.0), (.96, -.5), (.86, -.5)], 12, A(0, 0, 1, 1, 0, 0, 0, 1, 0).reshape(3, 3), c, "hull", wear=.2); m.part(.3); m.lathe([(.86, -.5), (.86, -.2), (.96, -.2), (.90, 1.5), (.62, 2.5), (.50, 2.5), (.34, 1.4), (.02, 1.4)], 12, A(0, 0, 1, 1, 0, 0, 0, 1, 0).reshape(3, 3), c, "mech", wear=.3)


def sag(m, a, b, drop, r=.07, n=9):
    """A cable between two points, hanging `drop` meters in the middle."""
    k = np.linspace(0, 1, n)[:, None]; m.part(.2); m.tube(np.asarray(a) * (1 - k) + np.asarray(b) * k - A(0, 1, 0) * drop * 4 * k * (1 - k), r, 5, up=(.13, .2, .97))


LAMPS = ((-21, 15), (-5, 21), (-5, 38.4)); LAMP_Y = 19.1   # below every girder, or its own ceiling would shade the light


def furnish(s, m, x0, x1, y0, y1, z0, z1):
    """What the crew left behind: painted lanes, lamps, parked lifters, one that came in broken, a hanging engine, crates, tanks, cables."""
    D = np.random.RandomState(77); up = (0, 1, 0); f = y0 + .02
    def paint(*p): m.quad([A(x, f, z) for x, z in p], "hull", n=up)
    def line(a, b, w=.18, dash=0):
        a, b = np.array(a, dtype=float), np.array(b, dtype=float); L = np.linalg.norm(b - a); d = (b - a) / L; o = A(-d[1], d[0]) * w / 2
        for k in np.arange(0, L, dash * 1.5) if dash else [0]: p, q = a + d * k, a + d * min(L, k + (dash or L)); paint(p + o, q + o, q - o, p - o)
    # A lane from the mouth to the portal, with arrows and lamps set in the deck.
    m.part(.55); [line((-31, z), (-7, z), .2, 2.4) for z in (11.4, 18.0)]; [line((x, 11.4), (x, 2.8), .2, 2.4) for x in (-4.6, 4.6)]
    for x in (-26, -20, -14): [paint((x, 14.7 + q * 1.5), (x + .7, 14.7 + q * 1.5), (x + 2.2, 14.7), (x + 1.5, 14.7)) for q in (-1, 1)]
    for z in (8.6, 5.6): [paint((q * 1.5, z), (q * 1.5, z - .7), (0, z - 2.2), (0, z - 1.5)) for q in (-1, 1)]
    a = np.linspace(0, 2 * pi, 33); C = np.stack([np.cos(a), np.sin(a)], 1); c = A(-1.2, 14.4); [paint(c + C[i] * r0, c + C[i + 1] * r0, c + C[i + 1] * r1, c + C[i] * r1) for r0, r1 in ((3.5, 3.72),) for i in range(32)]; [paint(c + C[i] * 3.9, c + C[i + 1] * 3.9, c + C[i + 1] * 4.5, c + C[i] * 4.5) for i in range(0, 32, 4)]
    for x, z in [(x, z) for x in np.arange(-30, -7, 3.6) for z in (10.9, 18.5)] + [(x, z) for z in (10, 6.6, 3.2) for x in (-5.1, 5.1)]: m.quad([A(x - .13, f, z - .13), A(x + .13, f, z - .13), A(x + .13, f, z + .13), A(x - .13, f, z + .13)], "lampgold", n=up)
    # Slanted bars where the deck ends, corner marks and a number at each cradle.
    m.part(.5); [paint((-32.6, z), (-32.6, z + .7), (-31.5, z + 1.5), (-31.5, z + .8)) for z in np.arange(z0 + 1, z1 - 2, 1.6)]
    for i, (x, z) in enumerate(CRADLES):
        for p in (-1, 1):
            for q in (-1, 1): X, Z = x + p * 7.4, z + q * 4.1; line((X, Z), (X - p * 2, Z)); line((X, Z), (X, Z - q * 1.4))
        g = {0: "bc", 1: "abged", 2: "abgcd"}[i]; X, Z, w, h = x - 9.6, z + 1.6, .75, .75; bars = {"a": ((1, 0), (1, 1)), "b": ((.5, 1), (1, 1)), "c": ((0, 1), (.5, 1)), "d": ((0, 0), (0, 1)), "e": ((0, 0), (.5, 0)), "g": ((.5, 0), (.5, 1))}   # read with the nose of the ship ahead
        for b in g: (p, q), (u, v) = bars[b]; line((X + p * 2.4, Z - 3 + q * 1.3), (X + u * 2.4, Z - 3 + v * 1.3), .32)
    # Lamps: a flood in a hood under the ceiling, where the engine puts its light.
    for x, z in LAMPS:
        y = LAMP_Y + .2; s.slab(m, A(x - 1.2, y, z - .75), A(x + 1.2, y + .55, z + .75), .06, "mech", "-y"); m.part(); m.quad([A(x - 1, y - .01, z - .55), A(x + 1, y - .01, z - .55), A(x + 1, y - .01, z + .55), A(x - 1, y - .01, z + .55)], "lampgold", n=(0, -1, 0)); [s.slab(m, A(x - 1.25, y - .45, z + q * .8 - .04), A(x + 1.25, y + .3, z + q * .8 + .04), 0, "hull", "+z" if q > 0 else "-z", closed=True) for q in (-1, 1)]
        for a in (-.9, .9): s.new(m); s.bar(m, A(x + a, y + .5, z), A(x + a, y1, z), .07)
    # Two lifters asleep in their cradles, a third that never made it to one.
    for i, (x, z) in enumerate(CRADLES[1:]): lifter(s, m, Matrix.Translation((x, y0 + .5, z)), 5 + i)
    lie = lambda x, y, z, yaw, roll, pitch=0: Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Y") @ Matrix.Rotation(pitch, 4, "Z") @ Matrix.Rotation(roll, 4, "X")
    lifter(s, m, lie(-18.2, y0 - .35, 7.0, .16, -.42), 21, range(2, 5), False); lifter(s, m, lie(-20.6, y0 - .75, 7.6, -.42, .30, .05), 22, range(0, 2), False); m.at = lie(-13.0, y0 - .02, 9.6, 1.1, .5); pod(m, A(0, .95, 0)); m.at = None
    for i in range(22):
        a = np.sort(D.uniform(0, 2 * pi, 5)); r = D.uniform(.25, .85); L = np.stack([np.cos(a), np.sin(a)], 1) * r * D.uniform(.7, 1.1, (5, 1)); x, z = -19 + 7.5 * D.normal() * .55, 7 + D.uniform(-3.4, 3.6)
        if np.ptp(a) > 3.6: s.new(m); m.prism(L, 0, .07, 0, "hull" if D.rand() < .6 else "mech", np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]]) @ np.eye(3), A(x, y0, z))
    # An engine on the first gantry's hook, and the cab of whoever ran it.
    y = 11.8; pod(m, A(-14, y, 30)); [s.bar(m, A(-14 + a, y1 - 9.8, 30), A(-14 + a, y + .85, 30), .05) for a in (-.9, .9)]; s.new(m, .5); s.slab(m, A(-18.6, 14.6, 28.8), A(-16.2, 17.4, 31.2), .12, "hull", "-y", closed=True); s.trimq(m, A(-16.4, 15.5, 28.78), A(-18.4, 15.5, 28.78), A(-18.4, 16.9, 28.78), A(-16.4, 16.9, 28.78), "windows", (0, 0, -1))
    # Crates by the far wall, tanks by the forward one.
    for x, z, w, h, y, k in ((5.6, 9.0, 2.3, 1.9, 0, 0), (5.4, 11.7, 2.4, 2.2, 0, 1), (5.7, 14.4, 2.2, 1.7, 0, 0), (5.6, 9.4, 1.9, 1.5, 1.9, 1), (3.5, 14.8, 1.5, 1.2, 0, 1)): s.slab(m, A(x - w / 2, y0 + y, z - w / 2), A(x + w / 2, y0 + y + h, z + w / 2), .09, ("hull", "mech")[k], tone=.3 + .4 * D.rand()); [s.trimq(m, *(A(x - w / 2 - .01, y0 + y + v, z + u * (w / 2 - .2)) for u, v in ((-1, .3), (1, .3), (1, .3 + .55), (-1, .3 + .55))), "louvers", (0, 0, -1))]
    for x in (-25.8, -22.6, -19.4): s.new(m, .4 + .2 * D.rand()); m.lathe([(.9, 0), (.9, .5), (1.25, .5), (1.25, 2.3), (1.18, 2.3), (1.18, 2.5), (1.25, 2.5), (1.25, 4.3), (.8, 5.1), (.3, 5.1), (.3, 5.5), (.01, 5.5)], 14, A(1, 0, 0, 0, 0, 1, 0, -1, 0).reshape(3, 3), A(x, y0, 43), "hull", wear=.2)
    m.part(.2); m.tube([A(-25.8, y0 + 5.4, 43), A(-25.8, y0 + 6.1, 43), A(-19.4, y0 + 6.1, 43), A(-19.4, y0 + 5.4, 43)], .16, 7, up=(0, 0, 1))
    # Cables: slack runs between the girders, torn ends over the wreck, power lines to the sleepers.
    for z in (5, 9.5, 13, 24.5, 35.5): sag(m, (-21, y1 - 3.2, z), (-9, y1 - 3.2, z + D.uniform(-1.5, 1.5)), D.uniform(.7, 1.6), D.choice([.06, .10])); sag(m, (-9, y1 - 3.2, z), (3, y1 - 2.2, z + D.uniform(-2, 2)), D.uniform(.4, .9))
    for i in range(7): x, z, L = -21 + D.uniform(-1, 1) + 12 * (i % 2) * .5, 4 + 6 * D.rand(), D.uniform(2.5, 6.5); k = np.linspace(0, 1, 7)[:, None]; e = D.uniform(-1, 1, 2); m.part(.2); m.tube(A(x, y1 - 2.4, z) - A(0, L, 0) * k + A(e[0], 0, e[1]) * k ** 2.5, .06, 5, up=(0, 0, 1))
    for x, z in CRADLES[1:]:
        for q in (-.4, .4): k = np.linspace(0, 1, 10); m.part(.2); m.tube(np.stack([x + 7.2 - 2.8 * k, y0 + .08 + 2.2 * np.clip(k - .6, 0, 1) ** 1.3 * 2.2, z + q + .5 * np.sin(k * 7 + q * 9) * (1 - k)], 1), .07, 5, up=(0, 0, 1))


DOOR = (-14.5, -9.5, 7., 12.)   # the way into the ship's rooms: x from and to, floor, top, in the wall at z = 46


def gateway(s, m, x0, x1, y0, y1, z, d, deep=1.1):
    """A heavy blast-door frame around an opening in a wall at `z`; `d` is the way the wall faces. Slanted warning bars, a line of light, lamps, a control box."""
    w, out = ("+z" if d > 0 else "-z"), A(0, 0, d); F = lambda a, b, h, slot, bev=.12, tone=None: s.slab(m, A(*a, z), A(*b, z + d * h), bev, slot, w, tone=tone)
    for q, e in ((-1, x0), (1, x1)):
        F((e, y0), (e + q * 1.1, y1 + 1.1), deep, "hull", .16, .62); F((e + q * 1.05, y0), (e + q * 1.65, y1 + .7), deep * .62, "mech"); F((e + q * .38, y0 + 1.5), (e + q * .95, y0 + 3.4), deep + .16, "mech", .07); s.new(m, .5)
        for i in range(5): y = y0 + .12 + i * .24; m.quad([A(e + q * .12, y, z + d * (deep + .012)), A(e + q * .98, y + .30, z + d * (deep + .012)), A(e + q * .98, y + .42, z + d * (deep + .012)), A(e + q * .12, y + .12, z + d * (deep + .012))], "hullblack", n=out)
        s.trimq(m, A(e + q * .30, y0 + 1.4, z + d * (deep + .01)), A(e + q * .30, y1 - .1, z + d * (deep + .01)), A(e + q * .19, y1 - .1, z + d * (deep + .01)), A(e + q * .19, y0 + 1.4, z + d * (deep + .01)), "light", out)
    F((x0 - 1.1, y1), (x1 + 1.1, y1 + 1.35), deep + .1, "hull", .16, .62); F((x0 + .5, y1 + .25), (x1 - .5, y1 + 1.1), deep + .28, "mech", .07); s.trimq(m, A(x0 + .8, y1 + .42, z + d * (deep + .30)), A(x1 - .8, y1 + .42, z + d * (deep + .30)), A(x1 - .8, y1 + .92, z + d * (deep + .30)), A(x0 + .8, y1 + .92, z + d * (deep + .30)), "louvers", out)
    for x in (x0 - .2, x1 + .2): s.new(m); m.quad([A(x - .16, y1 + .5, z + d * (deep + .115)), A(x + .16, y1 + .5, z + d * (deep + .115)), A(x + .16, y1 + .78, z + d * (deep + .115)), A(x - .16, y1 + .78, z + d * (deep + .115))], "lampgold", n=out)
    F((x1 + 1.75, y0 + 1.1), (x1 + 2.3, y0 + 1.9), .3, "mech", .04); s.slab(m, A(x0, y0 - .3, z), A(x1, y0 + .012, z + d * 1.2), .01, "mech", "+y"); s.new(m, .5); [m.quad([A(x, y0 + .02, z + d * .25), A(x + .3, y0 + .02, z + d * .25), A(x + .75, y0 + .02, z + d * .95), A(x + .45, y0 + .02, z + d * .95)], "hull", n=UP) for x in np.arange(x0 + .1, x1 - .7, .62)]
    s.put(13, A(x1 + 1.35, y0 + 3.3, z + d * deep * .62), out, scale=.5); s.put(21, A(x0 - 1.35, y0 + 3.6, z + d * deep * .62), out, scale=.5)


CRADLES = ((-22., 21.), (-5., 21.), (-5., 39.))


def hangar(s):
    """The room behind the mouth: 46 m deep, ribbed ceiling, two gantries, three cradles, a polished dark deck."""
    m = Shape(90, True, 4.3); m.steps = 4096; m.seal = True; x0, x1, y0, y1, z0, z1 = -33., 9., 7., 23., -2., 46.; D = np.random.RandomState(12); put = s.put
    for i in range(7):
        for j in range(8): a, b = x0 + 6 * i, z0 + 6 * j; s.new(m, .5 + .1 * D.rand()); m.box(A(a + 3, y0 - .4, b + 3), A(5.94, .4, 5.94)[[0, 2, 1]], .03, slot="hullblack", R=np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float))
    s.new(m); [m.quad(p, "mech", n=n) for p, n in (([A(x0, y0 - .3, z1), A(x1, y0 - .3, z1), A(x1, y0 - .3, z0), A(x0, y0 - .3, z0)], (0, 1, 0)), ([A(x0, y1, z1), A(x1, y1, z1), A(x1, y1, z0), A(x0, y1, z0)], (0, -1, 0)), ([A(x1, y0 - .3, z1), A(x1, y1, z1), A(x1, y1, z0), A(x1, y0 - .3, z0)], (-1, 0, 0)), *(([A(a, b, z1), A(c, b, z1), A(c, y1, z1), A(a, y1, z1)], (0, 0, -1)) for a, b, c in ((x0, y0 - .3, DOOR[0]), (DOOR[0], DOOR[3], DOOR[1]), (DOOR[1], y0 - .3, x1))), ([A(x0, y0 - .3, z0), A(-7.6, y0 - .3, z0), A(-7.6, y1, z0), A(x0, y1, z0)], (0, 0, 1)), ([A(-7.6, 22.7, z0), A(7.6, 22.7, z0), A(7.6, y1, z0), A(-7.6, y1, z0)], (0, 0, 1)), ([A(7.6, y0 - .3, z0), A(x1, y0 - .3, z0), A(x1, y1, z0), A(7.6, y1, z0)], (0, 0, 1)))]
    # Ceiling: deep ribs across, girders along, light between them.
    for i in range(8):
        x = x0 + 2 + i * 5.6; s.slab(m, A(x - .55, y1 - 2.0, z0), A(x + .55, y1, z1), .10, "mech", "-y"); s.slab(m, A(x - .85, y1 - 2.35, z0), A(x + .85, y1 - 2.0, z1), .07, "hull", "-y", tone=.2)
        if i < 7: s.trimq(m, A(x + 2.6, y1 - .3, z0 + 1), A(x + 2.6, y1 - .3, z1 - 1), A(x + 3.0, y1 - .3, z1 - 1), A(x + 3.0, y1 - .3, z0 + 1), "light", (0, -1, 0)); [s.trimq(m, A(x + a, y1 - .12, z0), A(x + a, y1 - .12, z1), A(x + a + .5, y1 - .12, z1), A(x + a + .5, y1 - .12, z0), n, (0, -1, 0)) for a, n in ((1.2, "pipes"), (3.8, "cables"))]
        if i < 7: [put(int(D.choice([3, 9, 28, 1, 10, 18])), A(x + 2.8, y1 - .1, z), (0, -1, 0), scale=.8) for z in (3, 11, 19, 27, 35, 43)]
    for x in (-21, -9): s.slab(m, A(x - 1.1, y1 - 3.3, z0), A(x + 1.1, y1 - 2.35, z1), .1, "mech", "-y")
    # Two gantries that ride along the room.
    for z in (30., 41.):
        for x in (-29., 5.): s.slab(m, A(x - .8, y0, z - 1.3), A(x + .8, y1 - 4.6, z + 1.3), .15, "hull", "+y", top=(.7, .8), tone=.6); s.slab(m, A(x - 1.3, y0, z - 2), A(x + 1.3, y0 + .9, z + 2), .12, "mech"); s.trimq(m, *(A(x - .83 + .02 * h, y0 + 1 + h, z + e) for h, e in ((0, -.9), (9.6, -.7), (9.6, -.2), (0, -.4))), "pipes", (-1, 0, 0))
        s.slab(m, A(-30.5, y1 - 5.6, z - 1.0), A(6.5, y1 - 4.0, z + 1.0), .15, "hull", "+y", tone=.6, closed=True); s.trimq(m, A(-30, y1 - 5.3, z + 1.01), A(6, y1 - 5.3, z + 1.01), A(6, y1 - 4.55, z + 1.01), A(-30, y1 - 4.55, z + 1.01), "louvers", (0, 0, 1)); s.trimq(m, A(-30, y1 - 5.3, z - 1.01), A(6, y1 - 5.3, z - 1.01), A(6, y1 - 4.55, z - 1.01), A(-30, y1 - 4.55, z - 1.01), "louvers", (0, 0, -1)); s.trimq(m, A(-30, y1 - 5.61, z - .12), A(6, y1 - 5.61, z - .12), A(6, y1 - 5.61, z + .12), A(-30, y1 - 5.61, z + .12), "light", (0, -1, 0))
        x = -14. if z < 35 else -4.; s.slab(m, A(x - 1.8, y1 - 7.2, z - 1.6), A(x + 1.8, y1 - 5.6, z + 1.6), .15, "mech", "-y", top=(.8, .8)); s.new(m); [m.tube([A(x + a, y1 - 7.2, z + b), A(x + a, y1 - 9.4, z + b)], .06, 4, flat=True, up=(1, 0, 0)) for a in (-.9, .9) for b in (-.7, .7)]; s.slab(m, A(x - 1.3, y1 - 9.8, z - 1.0), A(x + 1.3, y1 - 9.4, z + 1.0), .06, "mech", closed=True)
    # Walls: decks, windows, doors a person fits through.
    for y in (11.2, 15.2, 19.2):
        s.slab(m, A(x1 - 1.6, y - .3, z0), A(x1, y, z1), .06, "hull", "-x"); s.trimq(m, A(x1 - 1.61, y - .27, z1), A(x1 - 1.61, y - .27, z0), A(x1 - 1.61, y - .02, z0), A(x1 - 1.61, y - .02, z1), "light" if y < 12 else "step", (-1, 0, 0)); s.trimq(m, A(x1 - .06, y + .7, z1), A(x1 - .06, y + .7, z0), A(x1 - .06, y + 2.2, z0), A(x1 - .06, y + 2.2, z1), "windows", (-1, 0, 0)); [put(6, A(x1 - 1.4, y, z), (0, 1, 0), scale=(1, 1.2, 1)) for z in np.arange(z0 + 3, z1, 4.8)]
        for a, b in ((x0 + 3, DOOR[0] - 1.7), (DOOR[1] + 1.7, x1)) if y < 12 else ((x0 + 3, x1),): s.slab(m, A(a, y - .3, z1 - 1.3), A(b, y, z1), .06, "hull", "-z"); s.trimq(m, A(a, y + .7, z1 - .06), A(b, y + .7, z1 - .06), A(b, y + (2.2 if y < 18 else 1.45), z1 - .06), A(a, y + (2.2 if y < 18 else 1.45), z1 - .06), "windows" if y < 18 else "louvers", (0, 0, -1))
        for a, b in ((x0 + 3, -9.4),): s.trimq(m, A(a, y + .7, z0 + .06), A(b, y + .7, z0 + .06), A(b, y + 1.45, z0 + .06), A(a, y + 1.45, z0 + .06), "louvers", (0, 0, 1)); s.slab(m, A(a, y - .3, z0), A(b, y, z0 + 1.0), .06, "hull", "+z")
    for i in range(7): z = z0 + 3.4 + i * 6.9; s.slab(m, A(x1 - 1.9, y0, z - .5), A(x1, y1 - 2, z + .5), .12, "mech", "-x"); put([4, 3, 9, 4, 28, 11, 4][i], A(x1 - .02, y0 + (1.35 if i in (0, 3, 6) else 2), z + 3), (-1, 0, 0))
    for i in range(7): x = x0 + 3.5 + i * 6; s.slab(m, A(x - .5, y0 if i != 3 else DOOR[3] + 1.5, z1 - 1.6), A(x + .5, y1 - 2, z1), .12, "mech", "-z"); i in (2, 3) or put([9, 4, 11, 28, 3, 4, 10][i], A(x + 3, y0 + (1.35 if i in (1, 5) else 2), z1 - .02), (0, 0, -1)); i < 4 and (s.slab(m, A(x - .5, y0, z0), A(x + .5, y1 - 2, z0 + 1.3), .12, "mech", "+z"), put([3, 9, 28, 4][i], A(x + 3, y0 + (1.35 if i == 3 else 2), z0 + .02), (0, 0, 1)))
    # Panels between the columns, in three tiers, set at uneven depths so the walls never read as one flat sheet.
    for y, tall in ((7.3, 3.3), (11.5, 3.1), (15.5, 3.1)):
        for i in range(4):
            x = x0 + 4.2 + i * 6; w = 4.5 if i < 3 else 1.6; c = D.uniform(.35, .65); k = D.rand(3)
            if y > 8 or i in (1, 2): s.slab(m, A(x, y + .1, z0), A(x + w * c - .08, y + tall * (.55 + .4 * k[0]), z0 + .22 + .3 * k[1]), .07, "hull" if k[2] < .6 else "mech", "+z"); s.slab(m, A(x + w * c + .08, y + .1, z0), A(x + w, y + tall * .9, z0 + .16 + .2 * k[0]), .07, "mech" if k[2] < .6 else "hull", "+z")
            put(int(D.choice([13, 21, 0, 23, 2])), A(x + w * .75, y + tall * .5, z0 + .3), (0, 0, 1), scale=.6)
        for i in range(7):
            x = x0 + 4.2 + i * 6; w = 4.5 if i < 6 else 2; c = D.uniform(.35, .65); k = D.rand(3)
            if y > 12 or i in (0, 6): s.slab(m, A(x, y - .1, z1), A(x + w * c - .08, y + .55, z1 - .5), .06, "hull", "-z"); s.slab(m, A(x + w * c + .08, y - .1, z1), A(x + w, y + .55, z1 - .3 - .3 * k[0]), .06, "mech", "-z")
        for i in range(6): z = z0 + 4.2 + i * 6.9; s.slab(m, A(x1, y - .1, z), A(x1 - .35 - .3 * D.rand(), y + .5, z + 5.6), .06, "hull", "-x")
    # The portal to the trench: a deep eight-sided frame with a line of light.
    for q in (-1, 1): s.slab(m, A(q * 7.0, y0, -4.6), A(q * 8.6, 22.6, z0 + .9), .2, "hull", "+z", tone=.7); s.slab(m, A(q * 7.0, y0 + .5, z0 + .5), A(q * 9.6, 21.8, z0 + 1.5), .15, "mech", "+z"); s.trimq(m, A(q * 6.99, y0 + 2.2, z0 + .2), A(q * 6.99, 21.4, z0 + .2), A(q * 6.99, 21.4, z0 + .45), A(q * 6.99, y0 + 2.2, z0 + .45), "light", (-q, 0, 0))
    s.slab(m, A(-8.6, 22.6, -4.6), A(8.6, 24.2, z0 + .9), .2, "hull", "+z", tone=.7); s.trimq(m, A(-6.8, 22.59, z0 + .2), A(6.8, 22.59, z0 + .2), A(6.8, 22.59, z0 + .45), A(-6.8, 22.59, z0 + .45), "light", (0, -1, 0)); s.slab(m, A(-7, y0 - .3, -4.6), A(7, 9., -3.4), .1, "mech", "+y"); s.new(m); m.quad([A(-7, y0, z0 + 4.4), A(7, y0, z0 + 4.4), A(7, 9., -3.4), A(-7, 9., -3.4)], "mech"); [m.quad([A(q * 7, y0, z0 + 4.4), A(q * 7, y0, -3.4), A(q * 7, 9., -3.4), A(q * 7, 9., -3.4)], "mech", n=(q, 0, 0)) for q in (-1, 1)]
    # Three cradles; the nearest to the mouth is empty.
    for i, (x, z) in enumerate(CRADLES):
        s.slab(m, A(x - 5.5, y0, z - 2.6), A(x + 5.5, y0 + .5, z + 2.6), .12, "hull", tone=.3, top=(.96, .9)); s.trimq(m, A(x - 5, y0 + .1, z + 2.62), A(x + 5, y0 + .1, z + 2.62), A(x + 5, y0 + .35, z + 2.58), A(x - 5, y0 + .35, z + 2.58), "light", (0, 0, 1))
        for a in (-3.8, 0, 3.8):
            for q in (-1, 1): s.new(m); m.box(A(x + a, y0 + .5, z + q * 1.9), A(.7, .7, 1.7), .08, (.7, .5), (0, 0), "mech", R=np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float))
        put(27, A(x - 4.6, y0 + .5, z), (0, 1, 0), turn=pi / 2); put(13, A(x + 5.8, y0, z + 1.5), (0, 1, 0)); put(28, A(x + 7.4, y0, z), (0, 1, 0), scale=.8)
    for i in range(16):
        t = D.rand(3); x, z = -31 + 38 * t[0], z1 - 3.2 if i % 2 else 1.6
        if i % 2 == 0 or not -28.5 < x < -7.4: put(int(D.choice([29, 28, 9, 11, 2])), A(x if i % 2 else -31 + 20 * t[0], y0, z), (0, 1, 0), scale=.8, turn=float(int(t[2] * 4)) * pi / 2)
    furnish(s, m, x0, x1, y0, y1, z0, z1); gateway(s, m, *DOOR, z1, -1)
    for z in (4, 16, 28, 40): s.new(m); m.box(A(-26, y1 - 2.35, z), A(1.2, 1.8, .25), .04, slot="mech", R=np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float)); m.part(); m.quad([A(-26.45, y1 - 2.61, z - .7), A(-25.55, y1 - 2.61, z - .7), A(-25.55, y1 - 2.61, z + .7), A(-26.45, y1 - 2.61, z + .7)], "lampgold", n=(0, -1, 0))
    return m


# ---------- the whole ship as one light mesh, for views past 700 m
def distant():
    s = Ship(1); s.sec = [Shape(3, True, 0)] * 7; m = s.sec[0]; m.steps, m.grain = 4096, 64; m.seal = True; core(s); mid = lambda a: np.stack([np.zeros_like(a), np.full_like(a, 11.), a], -1); T = np.random.RandomState(9)
    def loft(sk, a, q, h, slot):
        """One strake. Its long edges have walls down past the neighbors, which lie at other heights, so nobody looks in between them."""
        h = h + T.uniform(-.25, .35); X, Y = np.meshgrid(a, q, indexing="ij"); p, n = sk.at(X, Y); lo, U = p - n * 1.7, lambda i: np.stack([-X[i:i + 2], Y[i:i + 2] * sk.girth(a[i])], -1).reshape(-1, 2) / 8; p = p + n * h; g = np.arange(2 * len(q)).reshape(2, -1); f = np.stack([g[0, :-1], g[1, :-1], g[1, 1:], g[0, 1:]], -1)
        for i in range(len(a) - 1): s.new(m); m.add(p[i:i + 2].reshape(-1, 3), n[i:i + 2].reshape(-1, 3), f, None, slot, U(i))
        for e, o in ((0, 1), (-1, -2)): w = p[0, e] - p[0, o]; s.new(m); k = np.arange(len(a) - 1); L = len(a); m.add(np.concatenate([p[:, e], lo[:, e]]), unit(w), np.stack([k, k + 1, L + k + 1, L + k], 1), None, slot)
        for e, d in ((0, 1), (-1, -1)): s.new(m); k = np.arange(len(q) - 1); L = len(q); m.add(np.concatenate([p[e], lo[e]]), (0, 0, d), np.stack([k, k + 1, L + k + 1, L + k], 1), None, slot)
    for side in (-1, 1):
        for a0, a1, inner in ((150, 50, 0.), (50, -4, 0.), (-4, -170, 9.2)):
            sk = Skin(lambda z, q, side=side, inner=inner: shell(z, q, side, inner), mid); L = [(0, .2, 0, "hull"), (.2, .24, -.9, "mech"), (.24, .5, 0, "hull"), (.5, .54, -.9, "mech"), (.54, .72, .9, "hull"), (.72, 1, 0, "hull")]
            if side < 0 and a0 == 50: hi, lo_ = sk.find(22, 1, 24.5), sk.find(22, 1, 6); L = [(0, .2, 0, "hull"), (.2, .24, -.9, "mech"), (.24, hi, 0, "hull"), (lo_, 1, 0, "hull")]
            for q0, q1, h, slot in L: loft(sk, np.linspace(a0, a1, max(2, round((a0 - a1) / 11) + 1)), np.linspace(q0, q1, 3), h, slot)
        w = lambda z: float(half(z)) * .8 - 1.6; [m.quad([shell(a, 1., side, 0.) + A(-side * .3, .6, 0), shell(b, 1., side, 0.) + A(-side * .3, .6, 0), A(side * (w(b) - .2), 4.6, b), A(side * (w(a) - .2), 4.6, a)], "mech", n=(side, -.4, 0)) for a, b in zip(np.linspace(150, -170, 33)[:-1], np.linspace(150, -170, 33)[1:])]; [s.slab(m, A(side * 9.9, 8, a), A(side * 8, float(shell(a, 0, 1, 9.2)[1]) + .1, b), 0, "mech", "-x" if side > 0 else "+x") for a, b in zip(np.linspace(-170, -4, 5)[:-1], np.linspace(-170, -4, 5)[1:])]; e = np.vstack([shell(np.full(9, -169.6), np.linspace(0, 1, 9), side, 9.2), A(side * 9.2, 4.6, -169.6)[None]]); m.add(e, (0, 0, -1), None, [(0, i, i + 1) for i in range(1, 9)], "mech"); [(m.quad([A(side * w(a), 1, a), A(side * w(b), 1, b), A(side * w(b), 5, b), A(side * w(a), 5, a)], "mech", n=(side, 0, 0)), m.quad([A(0, 1, a), A(0, 1, b), A(side * w(b), 1, b), A(side * w(a), 1, a)], "mech", n=(0, -1, 0))) for a, b in zip(np.linspace(150, -170, 17)[:-1], np.linspace(150, -170, 17)[1:])]
        for z in np.arange(150, 204, 13.5): t0, t1 = (z - 150) / 60, (z + 13.5 - 150) / 60; s.slab(m, A(side * 7, 12.3 - 8.4 + 4 * t0, z), A(side * (20 - 7.6 * t0), 12.3 + 8.4 - 4 * t0, z + 13.4), 0, "hull", "+z", top=(1, 1))
    for lo, hi in ((A(-38, 23, -4), A(-25, 25.2, 50.2)), (A(-38.6, 5.3, -4), A(-26, 7, 50.2)), (A(-38.4, 7, 46), A(-31, 23, 50.2)), (A(-38.4, 7, -4), A(-31, 23, -2))): s.slab(m, lo, hi, 0, "hull", "-x")
    sk = Skin(lambda z, q: shell(z, q, -1, 2.2), mid); a = np.linspace(0, 2 * pi, 12)[:-1]; pp, nn = sk.at(75 + 14 * np.cos(a) * (1 + .15 * np.sin(5 * a)), np.array([sk.find(75, 1, HOLE[1] + 8 * np.sin(x)) for x in a])); pp = np.vstack([pp + nn * .7, [A(-31, HOLE[1], 75)]]); s.new(m); m.add(pp, (-1, 0, 0), None, [(11, i, (i + 1) % 11) for i in range(11)], "void")
    for side in (-1, 1):
        for z, inner in ((126, 0), (98, 0), (50, 0), (-30, 9.2), (-50, 9.2), (-90, 9.2), (-128, 9.2)): sk = Skin(lambda z, q, side=side, inner=inner: shell(z, q, side, inner), mid); loft(sk, np.array([z + .9, z - .9]), np.linspace(0, .3 if side < 0 and z == 50 else 1, 5), 1.0, "hull")
    m.quad([A(-33, 7, 46), A(-33, 7, -2), A(-33, 23, -2), A(-33, 23, 46)], "void", n=(-1, 0, 0)); s.slab(m, A(-8, 8, -170), A(8, 9, -4), 0, "mech"); s.slab(m, A(-16, 4, 149), A(16, 21, 156), 0, "mech", "+z", top=(.8, .8))
    bot = lambda z: -34 + 22 * max(0, (z + 60) / 210) ** 1.5 if z > -60 else -33.
    for a, b in zip(np.linspace(156, -168, 16)[:-1], np.linspace(156, -168, 16)[1:]):
        w = 15 - 9.5 * max(0, (a - 60) / 96) ** 1.6
        v = 15 - 9.5 * max(0, (b - 60) / 96) ** 1.6
        for q in (-1, 1):
            # The same strakes as up close: dark top strip, two clean faces with a ledge between, a dark shoe.
            L = ((0, .10, 0, "mech"), (.10, .24, -.6, "hull"), (.24, .28, -1.1, "mech"), (.28, .55, -.6, "hull"), (.55, .58, -1.6, "mech"), (.58, .72, -.6, "hull"), (.72, .76, -1.1, "mech"), (.76, .93, -.6, "hull"), (.93, 1, 0, "mech"))
            for (_, f, e, _), (_, _, e2, _) in zip(L, L[1:]): h = lambda k, zz, ww: A(q * (ww + (3.4 - ww) * f + k), 1.2 + (bot(zz) - 1.2) * f, zz); s.new(m); m.quad([h(e, a, w), h(e, b, v), h(e2, b, v), h(e2, a, w)], "mech", n=(0, 1 if e2 > e else -1, 0))   # the steps between them
            for f0, f1, e, name in L: s.new(m); g = lambda f, zz, ww: A(q * (ww + (3.4 - ww) * f + e), 1.2 + (bot(zz) - 1.2) * f, zz); m.quad([g(f0, a, w), g(f0, b, v), g(f1, b, v), g(f1, a, w)], name, n=(q, -.3, 0), uv=[(-zz / 22.4, f * 36 / 22.4) for zz, f in ((a, f0), (b, f0), (b, f1), (a, f1))] if name == "hull" else None)
        s.new(m); m.quad([A(-3.4, bot(a), a), A(3.4, bot(a), a), A(3.4, bot(b), b), A(-3.4, bot(b), b)], "mech", n=(0, -1, 0))
    s.new(m); m.quad([A(-5.5, 1.2, 155.8), A(5.5, 1.2, 155.8), A(3.4, bot(156), 155.8), A(-3.4, bot(156), 155.8)], "mech", n=(0, 0, 1)); m.quad([A(-10, 8, -4.1), A(10, 8, -4.1), A(10, 24.5, -4.1), A(-10, 24.5, -4.1)], "void", n=(0, 0, -1))   # the bow end of the keel, and the trench's end wall
    for z0, z1, k in ((-148, -160, .8), (-160, -172, .92), (-172, -184, 1), (-184, -197, 1)): s.new(m); [(s.new(m), m.prism(np.array(sorted(((x * k, y) for x, y in o), key=lambda p: math.atan2(p[1] - (a + b) / 2, p[0]))), z1, z0, 0, name)) for a, b, name, o in ((-1, 8, "hull", [(-28.5, 8), (-31, 5), (-31, -1), (31, -1), (31, 5), (28.5, 8)]), (-2.4, -1, "mech", [(-30, -1), (30, -1), (30, -2.4), (-30, -2.4)]), (-13, -2.4, "hull", [(-31.4, -2.4), (-31.4, -13), (31.4, -13), (31.4, -2.4)]), (-15, -13, "mech", [(-30, -13), (30, -13), (28.5, -15), (-28.5, -15)]), (-34, -15, "hull", [(-29.5, -15), (29.5, -15), (18, -34), (-18, -34)]))]
    aft = np.array([[1, 0, 0], [0, -1, 0], [0, 0, -1]], dtype=float); s.new(m); m.prism((np.array([(-28.5, 8), (28.5, 8), (31, 5), (31, -13), (18, -34), (-18, -34), (-31, -13), (-31, 5)]) * [1, -1]), 0, .5, 0, "mech", aft, (0, 0, -197))
    for x, y, r in ((-20.4, -5.6, 1), (0, -5.6, 1), (20.4, -5.6, 1), (-8.6, -23.6, .54), (8.6, -23.6, .54)): s.new(m); m.lathe([(9.8 * r, -12.8), (9.7 * r, 0), (8.5 * r, 0), (6.5 * r, -10 * r), (.02, -10 * r)], 18, aft, A(x, y, -210), "mech")
    for i, (q, z, h) in enumerate(FINS):
        k = .46 if (q, i % 7) == BROKEN else 1; b = A(q * 13.2, float(shell(z, .1, q, 9.2)[1]) - 1.4, z); up = A(q * .1, .94, -.342 - .16 * k) * h * k; c, d = 9.4, 9.4 * (1 - .66 * k); s.new(m); lo, hi = [b + A(x, 0, y) for x, y in ((0, 4.1), (1.1, 0), (0, -4.1), (-1.1, 0))], [b + up + A(x * (1 - .55 * k), 0, y) for x, y in ((0, 4.1), (1.1, 4.1 - d * .5), (0, 4.1 - d), (-1.1, 4.1 - d * .5))]
        for j in range(4): m.quad([lo[j], lo[(j + 1) % 4], hi[(j + 1) % 4], hi[j]], "hull", n=unit(A(1 if j < 2 else -1, 0, .5 if j in (0, 3) else -.5)))
        m.quad(hi, "mech", n=unit(up))
    for z in (-30, -62, -95, -125, -152): s.slab(m, A(-9, 21, z - 1.7), A(9, 22.2, z + 1.7), 0, "hull", closed=True)
    for a in np.linspace(0, 2 * pi, 13)[:-1]: p, q = [A(5.5 * np.cos(x), 12.3 + 5.5 * np.sin(x), 163.5) for x in (a, a + pi / 6)]; s.bar(m, p, q, .8, "hull")
    return m


# ---------- solids for flying against
def solids():
    """Boxes (middle, half sizes, turn) that hold the ship; a bit inside the plates, so nobody hits air."""
    out = []; box = lambda lo, hi, rot=None: out.append(((np.asarray(lo, dtype=float) + hi) / 2, np.abs(np.asarray(hi, dtype=float) - lo) / 2, rot))
    for a, b in zip(np.linspace(-170, -5, 9)[:-1], np.linspace(-170, -5, 9)[1:]):
        w = float(half((a + b) / 2)); c = float(crown((a + b) / 2))
        for q in (-1, 1): box((q * 8.0, 6.5, a), (q * w * .985, 19.5, b)); box((q * 8.0, 19.5, a), (q * w * .84, c - 3, b)); box((q * 8.0, c - 3, a), (q * w * .56, c + .4, b))
    for a, b in zip(np.linspace(48, 150, 8)[:-1], np.linspace(48, 150, 8)[1:]):
        w = float(half((a + b) / 2)); c = float(crown((a + b) / 2)); hole = a > 55 and b < 95; box((-22 if hole else -w * .98, 6.5, a), (w * .98, 19, b)); box((-w * .80, 19 if not hole else 24.5, a), (w * .80, c - 1.6, b)); box((-w * .5, c - 1.6, a), (w * .5, c + 1.2, b))
    w = 36.5; box((-34, 23.4, -5), (28, 28, 48)); box((-22, 28, -5), (22, 31, 48)); box((9.2, 4, -5), (w, 21, 48)); box((-37.5, 4, -5), (9.2, 6.7, 48)); box((-37.6, 6.7, -5), (-7.4, 23.4, -2.2)); box((7.4, 6.7, -5), (9.4, 23.4, -2.2)); box((-37.6, 6.7, 46.4), (9.2, 23.4, 48.2)); box((-8, 5, -170), (8, 8.9, -3.4)); box((-7.4, 6, -5), (7.4, 8.9, -3.4))
    for a, b in zip(np.linspace(-170, 150, 9)[:-1], np.linspace(-170, 150, 9)[1:]):
        z = (a + b) / 2; k = max(0, (z - 60) / 96) ** 1.6; t = 15 - 9.5 * k; y = -33 if z < -60 else -34 + 22 * ((z + 60) / 210) ** 1.5; box((-float(half(z)) * .8 + 1.6, 1, a), (float(half(z)) * .8 - 1.6, 6.5, b)); [box((-(t + (3.4 - t) * f), y * g1, a), (t + (3.4 - t) * f, 1 + (y - 1) * g0, b)) for f, g0, g1 in ((.18, 0, .36), (.5, .36, .7), (.82, .7, 1))]
    box((-29, -14, -197), (29, 7.9, -168)); box((-24, -34, -197), (24, -14, -168)); box((-25, -26, -168), (25, 4, -150))
    for x, y, r in ((-20.4, -5.6, 9.7), (0, -5.6, 9.7), (20.4, -5.6, 9.7), (-8.6, -23.6, 5.2), (8.6, -23.6, 5.2)): d = r * .85; box((x - d, y - d, -209), (x + d, y + d, -197))
    for q in (-1, 1):
        for a, b in ((150, 165), (165, 180), (180, 195), (195, 209)): t = ((a + b) / 2 - 146) / 64; box((q * 7, 12.4 - 8.6 + 4.1 * t, a), (q * (20 - 8 * t), 12.4 + 8.6 - 4.1 * t, b))
    box((-14, 5, 150), (14, 20.5, 158)); box((-5.6, 6.7, 162), (5.6, 17.9, 165))
    for i, (q, z, h) in enumerate(FINS): k = .46 if (q, i % 7) == BROKEN else 1; up = unit(A(q * .1, .94, -.342)); b = A(q * 13.2, float(shell(z, .1, q, 9.2)[1]) - 1.4, z); R = np.stack([unit(np.cross(up, A(0, 0, 1))), up, np.cross(unit(np.cross(up, A(0, 0, 1))), up)], 1); out.append((b + up * h * k / 2 + A(0, 0, .8), A(1.0, h * k / 2, 3.2 if k == 1 else 3.7), R))
    for z, y in ((-30, 22.0), (-62, 20.6), (-95, 22.6), (-125, 20.8), (-152, 21.6)): box((-8, y, z - 1.8), (8, y + 1.2, z + 1.8))
    for z in (30., 41.): box((-30.5, 17.3, z - 1), (6.5, 19.1, z + 1)); [box((x - .8, 7, z - 1.3), (x + .8, 17.4, z + 1.3)) for x in (-29., 5.)]
    for i, (x, z) in enumerate(CRADLES): w = 2.6 if i == 0 else 4.2; box((x - 5.6, 6.7, z - w), (x + 5.5, 8.6 if i == 0 else 11.6, z + w))
    # The broken lifter, the hanging engine with its cab, the crates, the tanks.
    box((-25.5, 6.7, 4.2), (-12.4, 10.4, 10.2)); box((-18.6, 10.8, 28.8), (-11.8, 17.4, 31.2)); box((3, 6.7, 7.8), (6.9, 10.3, 15.6)); box((-27.1, 6.7, 41.8), (-18.1, 12.6, 44.3))
    return out


PATH = [(-80, 15, 22), (-45, 15.2, 22), (-30, 13.6, 17), (-15, 13.6, 15), (-2, 14.6, 12), (0, 15.6, 2), (0, 15.6, -6), (0, 14.8, -60), (0, 14.8, -170), (0, 16, -230)]


def fly(boxes, r=3.0):
    """Moves a sphere along the tour and gives the least free space to any solid."""
    p = np.concatenate([np.linspace(a, b, 200) for a, b in zip(np.array(PATH[:-1], dtype=float), np.array(PATH[1:], dtype=float))]); best = 1e9, None
    for i, (c, h, R) in enumerate(boxes): q = (p - c) @ (np.eye(3) if R is None else R); d = np.linalg.norm(np.maximum(np.abs(q) - h, 0), axis=1) - r; k = d.argmin(); best = min(best, (float(d[k]), (i, p[k].round(1).tolist())), key=lambda x: x[0])
    return best


# ---------- all together
def ship(lod):
    s, loose = Ship(lod), None
    # Each part rolls its own dice, so a detail that only near views have cannot shift the layout of the next part.
    for i, f in enumerate((carapace, belly, keel, prow, stern, trench, fins, mouth, wound, core)): s.T = np.random.RandomState(50 + i); loose = f(s) if f is fins else (f(s), loose)[1]
    return s, loose


def quiet(kit, parts):
    """Share of the outer hull with no kit part on it. Every footprint counts in full, indoor ones too, so the real share is higher."""
    hull = distant().build("measure"); area = sum(p.area for p in hull.data.polygons if hull.data.materials[p.material_index].name.startswith("hull")); bpy.data.objects.remove(hull, do_unlink=True)
    foot = {o.name: o.dimensions.x * o.dimensions.y for o in parts}; used = sum(foot[n] * m[i + 7] * m[i + 9] for (n, _), m in kit.sets.items() for i in range(0, len(m), 10))
    print(f"hull free of kit parts: {1 - used / area:.0%} of {area:.0f} m2"); assert used < .4 * area


OPEN = "outside", "hangar", "trench"


def thin(tree, at, g):
    """The back of a thin sheet, with its own front no more than 12 cm behind: backs are not drawn, so the visitor sees that front and no hole."""
    p, n, _, _ = tree.ray_cast(at + g * 1e-3, g, .12); return p is not None and n.dot(g) < 0


def leaks(objs, label, n=60000, show=0, near=True):
    """Looks at the ship along `n` rays from each of three places (all round it, inside the hangar, inside the trench) and counts what a visitor must never see:
    the back of a face, or the sky straight through the body. Prints the shares; `show` lists the lines of code behind the worst."""
    from mathutils.bvhtree import BVHTree
    vs, fs, own, c = [], [], [], 0
    for o in objs: M = np.array(o.matrix_world); v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; vs.append(v); fs += [tuple(c + i for i in p.vertices) for p in o.data.polygons]; own += [(o.name, i) for i in range(len(o.data.polygons))]; c += len(v)
    tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), fs); D = np.random.RandomState(4); solid = [b for b in solids() if b[2] is None]; C, H = np.array([b[0] for b in solid]), np.array([b[1] for b in solid]); inside = lambda p, m=0.: (np.abs(p[:, None] - C) < H + m).all(2).any(1); out, names, total = {}, {}, 0
    def eyes(place):
        if place == "hangar": return D.uniform((-31, 8, -.5), (7, 20, 44.5), (n, 3))
        if place == "trench": return D.uniform((-7, 10, -168), (7, 26, -6), (n, 3))
        # From 2 m off the plates to 150 m away, on every side, each with the way that leads off the ship.
        a = unit(D.normal(size=(n * 3, 3))); k = D.choice(len(C), n * 3, p=H.prod(1) ** .6 / (H.prod(1) ** .6).sum()); p = C[k] + H[k] * a / np.abs(a).max(1, keepdims=True) + a * (2 + 148 * D.rand(n * 3)[:, None] ** 2.5); g = ~inside(p, 1.); return np.concatenate([p, a], 1)[g][:n * 2]
    def way_in(e, d):
        """Where the ray goes through the skin of the shell (or its place of start, for the other parts)."""
        p = e + d * np.arange(0, 400, .25)[:, None]; z = p[:, 2]; ok = (np.abs(z + 10) < 159.9) & (p[:, 1] > low_end(z)) & ((np.abs(p[:, 0]) / half(z)) ** POWER + (np.abs(p[:, 1] - MID) / np.where(p[:, 1] > MID, crown(z) - MID, low(z))) ** POWER < .97); return p[ok.argmax()] if ok.any() else e
    low_end = lambda z: MID - low(z) * .729; glass = lambda w: (o := bpy.data.objects[w[0]]).data.materials[o.data.polygons[w[1]].material_index].name.startswith("glass")   # drawn from both sides
    for place in OPEN if near else OPEN[:1]:
        # Nobody floats inside a tank or a beam: an eye that sees backs on four of its six sides, or on two while it is behind the surface nearest to it, is dropped.
        e = eyes(place); keep = []
        if place == "outside": e = np.array([p[:3] for p in e if tree.ray_cast(V((p[0], -p[2], p[1])), V((p[3], -p[5], p[4])))[0] is None])[:n]   # really outside: nothing between it and the stars
        for p in e: p = V((p[0], -p[2], p[1])); g = tree.find_nearest(p); shut = sum((h := tree.ray_cast(p, V(a)))[0] is not None and h[1].dot(V(a)) > 0 for a in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))); keep.append(shut < (2 if (p - g[0]).dot(g[1]) < 0 else 4))
        e = e[keep]
        k = D.choice(len(C), len(e), p=(H.prod(1) ** .5) / (H.prod(1) ** .5).sum()); t = C[k] + H[k] * D.uniform(-1, 1, (len(e), 3)); d = unit(t - e) if place == "outside" else unit(D.normal(size=(len(e), 3))); back = through = 0; E, G = np.stack([e[:, 0], -e[:, 2], e[:, 1]], 1), np.stack([d[:, 0], -d[:, 2], d[:, 1]], 1)
        # A ray that meets the middle of a solid must hit something.
        with np.errstate(divide="ignore", invalid="ignore"): a, b = (C - H * .5 - e[:, None]) / d[:, None], (C + H * .5 - e[:, None]) / d[:, None]
        lo, hi = np.minimum(a, b).max(2), np.maximum(a, b).min(2); body = ((hi > np.maximum(lo, 0)) & (lo > 0)).any(1)
        for i in range(len(e)):
            at, nor, f, _ = tree.ray_cast(E[i], G[i])
            if at is None: through += bool(body[i]) and place == "outside"; bad = "SKY" if body[i] and place == "outside" else None; at = V(E[i])
            else: bad = nor.dot(V(G[i])) > 1e-4 and not glass(own[f]) and not thin(tree, at, V(G[i])) and own[f]; back += bool(bad)
            if bad and show:
                if bad != "SKY": o = bpy.data.objects[bad[0]]; tr = K_.TRACE.get(bad[0]); q = o.data.polygons[bad[1]]; bad = f"{bad[0][:5]} {tr[1][tr[0][q.vertices[0]]] if tr else ''} {o.data.materials[q.material_index].name}"
                names.setdefault((place, bad), []).append((at.x, at.z, -at.y, *way_in(e[i], d[i])))
        out[place] = (back / len(e), through / len(e))
    print(f"LEAKS {label}:", ", ".join(f"{k} {len(e)} rays, back {a:.3%}, through {b:.3%}" for k, (a, b) in out.items()), flush=True)
    for (place, who), h in sorted(names.items(), key=lambda x: -len(x[1]))[:show]: h = np.array(h); print(f"   {len(h):5d} {place[:3]} {who}  from {np.percentile(h[:, :3], 10, 0).round(0).tolist()} to {np.percentile(h[:, :3], 90, 0).round(0).tolist()}, e.g. {h[0, :3].round(1).tolist()} in at {[x[3:].round(1).tolist() for x in h[:: max(1, len(h) // 4)][:4]]}", flush=True)
    return max(sum(x) for x in out.values())


def B(p): return (float(p[0]), -float(p[2]), float(p[1]))


def spawn_view():
    """The visitor's first look, turned into the ship's own axes: camera places and the sun."""
    R = Euler((math.radians(4), math.radians(50), math.radians(-10)), "XYZ").to_matrix(); R = (Matrix.Rotation(math.radians(50), 3, "Y") @ Matrix.Rotation(math.radians(4), 3, "X") @ Matrix.Rotation(math.radians(-10), 3, "Z")).inverted(); loc = lambda p: R @ (V(p) - V((-95, 25, -330))); return loc, R @ V((-.70, .62, -.35)).normalized()


if __name__ == "__main__":
    if "leaks" in ARGS:
        K_.TRACE["on"] = True; show = next((int(a[5:]) for a in ARGS if a.startswith("show=")), 0); fresh()
        if "far" in ARGS or "near" not in ARGS: s, _ = ship(1); objs = [m.build(f"s{i}_LOD1") for i, m in enumerate(s.sec)]; full = distant().build("ship_LOD2"); print([tris(o) for o in objs], tris(full)); leaks(objs, "LOD1", show=show, near=False); leaks([full], "LOD2", show=show, near=False); [bpy.data.objects.remove(o) for o in objs + [full]]
        if "near" in ARGS or "far" not in ARGS: s, (piece, _) = ship(0); objs = [m.build(f"s{i}_LOD0") for i, m in enumerate(s.sec)] + [hangar(s).build("hangar_LOD0"), piece.build("fin_LOD0")]; print({o.name: tris(o) for o in objs}, sum(tris(o) for o in objs)); leaks(objs, "LOD0", show=show)
        sys.exit()
    loc, sun = spawn_view(); sun = B(sun); path = fly(solids()); print("flight path: least free space around a 3 m sphere", round(path[0], 2), "m", path[1], "solids", len(solids())); assert path[0] > 0
    VIEWS = {"mid": (B((-190, -30, 120)), B((0, -6, -10)), 45), "wreck": (B((-29, 11, 17)), B((-17, 8.2, 6)), 55), "spawn": (B(loc((0, 1.5, 8.5))), B(loc((0, 1.5, -100))), 45), "near": (B((-150, 34, 150)), B((-20, 8, 40)), 45), "m30": (B((-66, 24, 74)), B((-34, 14, 34)), 45, B((-46, 15, 50))), "m2": (B((-40.6, 17, -26)), B((-34, 17.5, -40)), 50, B((-39.6, 16.8, -31))), "stern": (B((-95, 50, -290)), B((0, 8, -170)), 45), "trench": (B((0, 15, -12)), B((0, 14.6, -200)), 50, B((0, 13.6, -26))), "hangar": (B((-62, 16, 30)), B((-10, 14, 18)), 50, B((-40, 14, 25))), "prow": (B((-60, 22, 235)), B((0, 10, 165)), 45), "wound": (B((-72, 20, 96)), B((-30, 14, 75)), 45), "room": (B((-26, 11, 26)), B((0, 13.5, 0)), 62, B((-14, 8, 12))), "side": (B((-420, 60, 0)), B((0, 8, 0)), 40), "under": (B((-90, -45, 90)), B((0, -8, 10)), 45), "fins": (B((-60, 62, -60)), B((0, 38, -125)), 50)}
    pick = next((a[6:].split(",") for a in ARGS if a.startswith("views=")), ["spawn", "near", "m30"]); fast = "fast" in ARGS; sun = B((-.8, .15, .25)) if "lit" in ARGS else sun   # `lit`: sun on the port side, to judge what is else in shade
    if "far" in ARGS or not ARGS:
        fresh(); s, _ = ship(1); objs = [m.build(f"s{i}_LOD1") for i, m in enumerate(s.sec)]; full = distant().build("ship_LOD2"); print("LOD1", [tris(o) for o in objs], "LOD2", tris(full))
        if not fast: full.hide_render = True; [shade([o], 6, 48, [p for p in objs if p is not o]) for o in objs]; full.hide_render = False; shade([full], 6, 48)
        ex = [empty("TR_wake", B((-38, 15, 22)), scale=140)]
        for i, (c, h, R) in enumerate(solids()): M = SHIP.to_3x3() @ (Matrix(R.tolist()) if R is not None else Matrix.Identity(3)) @ SHIP.to_3x3().inverted(); r16 = lambda q: tuple(round(x * 16) / 16 for x in q); ex.append(empty(f"CB_{i}", r16(B(c)), M.to_quaternion() if R is not None else (0, 0, 0), r16((h[0], h[2], h[1]))))   # sixteenths are short in the file
        export("leviathan-far", objs + [full] + ex)
        if "lod2" in ARGS: [setattr(o, "hide_render", True) for o in objs]; preview("lev-lod2", [VIEWS[k] for k in pick], sun=sun); sys.exit()
        near, _ = ship(0); near.hangar = hangar(near); near.kit.save("leviathan")
        if "preview" in ARGS: full.hide_render = True; kits = K_.make(False); [setattr(o, "hide_render", True) for o in kits]; preview("lev-far", [VIEWS[k] for k in pick], sun=sun, placements=near.kit, kit=kits)
    if "near" in ARGS or not ARGS:
        fresh(); s, (piece, at) = ship(0); room = hangar(s); s.kit.save("leviathan"); objs = [m.build(f"s{i}_LOD0") for i, m in enumerate(s.sec)] + [room.build("hangar_LOD0"), piece.build("fin_LOD0")]; print("LOD0", {o.name: tris(o) for o in objs}, sum(tris(o) for o in objs))
        if not fast: [shade([o], 6, 48, [p for p in objs if p is not o]) for o in objs]
        pv = empty("PV_fin", B(at), axis="z", open=8, time=60); hang(objs[-1], pv); ex = [pv, empty("TR_hangar", B((-14, 14, 22)), scale=26), empty("TR_trench", B((0, 15, -80)), scale=84), empty("VL_hangar", B((-13, 15, 22)), scale=(22, 24, 8), density=.03)] + [empty(f"LT_hangar{i + 1}", B((x, LAMP_Y, z)), kind="spot", color="#FFB84A", power=900, range=45, angle=60) for i, (x, z) in enumerate(LAMPS)]
        export("leviathan", objs + ex)
        kits = K_.make(False); quiet(s.kit, kits)
        if "preview" in ARGS:
            [setattr(o, "hide_render", True) for o in kits]
            for x, z in LAMPS: l = bpy.data.lights.new("in", "SPOT"); l.energy = 9000; l.color = (1, .62, .25); l.spot_size = 2.1; l.shadow_soft_size = .6; o = bpy.data.objects.new("in", l); bpy.context.collection.objects.link(o); o.location = B((x, LAMP_Y, z))
            preview("lev", [VIEWS[k] for k in pick], sun=sun, placements=s.kit, kit=kits)
