"""The rooms of the Leviathan (DESIGN.md 3.1b): door, hall, reactor core, crew passage, bridge. Writes leviathan-in.glb and leviathan-in.json, in the ship's own space.
Run after leviathan.py (it needs art/bake/leviathan.glb for shade): Blender -b --python-exit-code 1 -P art/models/inside.py -- [fast] [preview] [views=core,hall] [leaks] [show=9]
Same axes and tools as leviathan.py. The walls follow the shell from inside, about 3 m under its plates. What is drawn is what is solid, so every way through is really open."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import leviathan as L; from leviathan import *; from leviathan import ring as wrap

FLOOR, HUB, UP = 7., A(0, 0, 78), A(0, 1, 0)
UPR = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float)   # turns Z up, for lathes and arcs that stand on a floor; an angle then runs from starboard to the stern
pol = lambda a, r, y, c=HUB: c + A(r * np.cos(a), y, -r * np.sin(a))
rot = lambda v, a, u=(0, 1, 0): np.array(Matrix.Rotation(a, 3, V(u))) @ np.asarray(v, dtype=float)
gap = lambda a, b: abs((a - b + pi) % (2 * pi) - pi)


def struck(p, d=2.9):
    """`torn` for points of the lining, `d` under the skin: the oval is measured on the skin above them."""
    p = np.asarray(p, dtype=float); q = p
    for _ in range(3): q = p + flank(q[..., 2], np.clip(q[..., 1], 7.5, crown(q[..., 2]) - .3))[1] * d
    return torn(q)


class Rooms(Ship):
    """The ship's plate and strip tools, all writing into the room at hand."""
    def __init__(s): super().__init__(0); s.all, s.lamps, s.now = {}, [], None
    def m(s, z): return s.now
    def room(s, name, seed, steps=4096): s.now = m = s.cur = Shape(seed, True, 4.3); m.steps = steps; s.all[name] = m; s.T, s.D = np.random.RandomState(seed), np.random.RandomState(seed + 500); return m
    def put(s, node, pos, out, up=(0, 1, 0), turn=0, scale=1, sink=.02, group="in"):
        k, s.kit = s.kit, Placements("kit.glb"); Ship.put(s, node, pos, out, up, turn, scale, sink); new, s.kit = s.kit, k
        for (n, _), v in new.sets.items(): s.kit.sets.setdefault((n, group), []).extend(v)

    def lining(s, side, d=2.9):
        """The room side of the shell: `q` runs from the crown down the flank, and on the last tenth slants in to the edge of the floor."""
        mid = lambda a: np.stack([np.zeros_like(a), np.full_like(a, 11.), a], -1); base = Skin(lambda z, q: shell(z, q, side, .02), mid)
        def f(z, q):
            z, q = np.broadcast_arrays(np.asarray(z, dtype=float), np.asarray(q, dtype=float)); p, n = base.at(z, np.clip(q / .9, 0, 1) * .9); k = np.clip((q - .9) / .1, 0, 1)[..., None]; return (p - n * d) * (1 - k) + np.stack([side * (.8 * half(z) - 1.7 - .5 - 1.1 * np.clip((z - 100) / 15, 0, 1)), np.full_like(z, FLOOR), z], -1) * k
        return Lining(f, mid)
    def beam(s, m, P, N, T, prof, slot, ends=False, wear=.0):
        """A profile drawn along a path: `prof` is a closed outline of (toward the room, along T), counterclockwise."""
        k = len(P); i = np.arange(k - 1); prof = np.asarray(prof, dtype=float); s.new(m)
        for a, b in zip(prof, np.roll(prof, -1, 0)): d = unit(b - a); n = N * d[1] - T * d[0]; m.add(np.concatenate([P + N * a[0] + T * a[1], P + N * b[0] + T * b[1]]), np.concatenate([n, n]), np.stack([i, i + 1, k + i + 1, k + i], 1), None, slot, wear=wear)
        if ends:
            for e, g in ((0, 1), (-1, -2)): c = P[e] + N[e] * prof[:, :1] + T * prof[:, 1:]; m.add(c, unit(P[e] - P[g]), None, [(0, j, j + 1) for j in range(1, len(prof) - 1)], slot)
    def arc(s, m, prof, a0, a1, n, slot, R=UPR, at=HUB, wear=.25, caps=True, tone=None):
        """A bent bar: a closed outline of (radius, height), counterclockwise, turned from a0 to a1."""
        prof = np.asarray(prof, dtype=float); a = np.linspace(a0, a1, n + 1); c, q = np.cos(a), np.sin(a); i = np.arange(n); k = n + 1; s.new(m, tone)
        for u, v in zip(prof, np.roll(prof, -1, 0)): d = unit(v - u); nn = np.stack([c * d[1], q * d[1], np.full(k, -d[0])], 1); pt = lambda w: np.stack([w[0] * c, w[0] * q, np.full(k, w[1])], 1); m.add(np.concatenate([pt(u), pt(v)]) @ R.T + at, np.concatenate([nn, nn]) @ R.T, np.stack([i, i + 1, k + i + 1, k + i], 1), None, slot, wear=wear)
        if caps:
            for x, g in ((a0, -1), (a1, 1)): m.add(np.stack([prof[:, 0] * np.cos(x), prof[:, 0] * np.sin(x), prof[:, 1]], 1) @ R.T + at, R @ A(-np.sin(x) * g, np.cos(x) * g, 0), None, [(0, j, j + 1) for j in range(1, len(prof) - 1)], slot, wear=wear)
    def lamp(s, name, at, to, hold, power, reach, angle, gold=True, kind="spot", r=.42):
        """A flood lamp on an arm, and the point the site lights it from, just in front of its glass."""
        m = s.now; at, to, hold = (np.asarray(x, dtype=float) for x in (at, to, hold)); d = unit(to - at); x = unit(np.cross(d, (.1, .2, 1) if abs(d[2]) < .9 else (0, 1, 0))); R = np.stack([x, np.cross(d, x), d], 1); s.new(m, .3); m.lathe([(.01, -.75), (r * .55, -.72), (r * .8, -.4), (r, -.35), (r, .22), (r * .9, .22), (r * .84, .02), (r * .8, .02)], 10, R, at, "mech", wear=.3); s.new(m); m.lathe([(r * .84, .02), (.01, .02)], 10, R, at, "lampgold" if gold else "lampice"); [m.box(at + R @ A(0, q * (r + .05), -.1), (.10, .10, .5), .02, R=R, bottom=True) for q in (-1, 1)]
        s.new(m, .2); s.bar(m, at - d * .5, hold, .09); s.lamps.append((name, at + d * .3, d, dict(kind=kind, color="#FFB84A" if gold else "#A9C8FF", power=power, range=reach, angle=angle)))
    def gable(s, m, z, d, hole, sill=FLOOR, bare=()):
        """An end wall that fits under the shell's lining: `hole` (x0, x1, y0, y1) stays open; `d` is the way it faces. Panels at uneven depths, ledges, strips."""
        f = s.lining(1).f; q = np.linspace(0, 1, 160); p = f(np.full(160, float(z)), q); w = p[:, 0].argmax(); hi = lambda x: float(np.interp(abs(x), p[:w + 1, 0], p[:w + 1, 1])); lo = lambda x: sill if abs(x) <= p[-1, 0] else float(np.interp(abs(x), p[w:, 0][::-1], p[w:, 1][::-1])); X = p[w, 0] - .02; out = A(0, 0, d); away = "+z" if d > 0 else "-z"
        xs = np.unique(np.round(np.concatenate([np.linspace(-X, X, 21), [hole[0], hole[1], -p[-1, 0], p[-1, 0]]]), 3))
        for a, b in zip(xs[:-1], xs[1:]):
            c = (a + b) / 2; s.new(m, .2)
            for y0, y1 in (((lo(a), lo(b)), (hole[2],) * 2), ((hole[3],) * 2, (hi(a) + .3, hi(b) + .3))) if hole[0] < c < hole[1] else (((lo(a), lo(b)), (hi(a) + .3, hi(b) + .3)),):
                if max(y1) - min(y0) > .05: m.quad([A(a, y0[0], z), A(b, y0[1], z), A(b, y1[1], z), A(a, y1[0], z)], "mech", n=out)
        rows = [r for r in ((7.1, 10.1), (10.3, 12.5), (13.3, 16.0), (16.2, 18.2), (19.1, 21.3), (21.5, 23.6))]; clear = lambda a, b, y0, y1, e=1.9: not (b > hole[0] - e and a < hole[1] + e and y0 < hole[3] + e and y1 > hole[2] - e)
        for y0, y1 in rows:
            x = -X + .4
            while x < X - 1:
                r = s.T.rand(6); b = min(x + 1.4 + 2.6 * r[0], X - .3); a, x = x, b + .12; m0 = max(abs(a), abs(b))
                if b - a < .8 or y1 > hi(m0) - .5 or y0 < lo(m0) - .2 or not clear(a, b, y0, y1) or any(a < h[1] and b > h[0] and y0 < h[3] and y1 > h[2] for h in bare): continue
                if r[1] < .56: h = .10 + .34 * r[2]; s.slab(m, A(a, y0, z), A(b, y1, z + d * h), .07, "hull" if r[3] < .55 else "mech", away); r[4] < .3 and s.put(int(s.D.choice([12, 21, 13, 2, 17])), A((a + b) / 2, (y0 + y1) / 2, z + d * h), out, scale=.6)
                elif r[1] < .80: s.trimq(m, A(a, y0 + .25, z + d * .08), A(b, y0 + .25, z + d * .08), A(b, y0 + (1.75 if r[3] < .5 else 1.0), z + d * .08), A(a, y0 + (1.75 if r[3] < .5 else 1.0), z + d * .08), "windows" if r[3] < .5 else "louvers", out); s.slab(m, A(a, y0, z), A(b, y0 + .2, z + d * .3), .05, "hull", away)
                else: s.put(int(s.D.choice([3, 9, 11, 28, 24, 23, 29])), A((a + b) / 2, (y0 + y1) / 2, z), out, scale=.75)
        for y in (13., 18.8):
            b = min(X, max([x for x in np.linspace(0, X, 90) if hi(x) > y + 1.2], default=0))
            for a, c in () if b < hole[1] + 3 else ((-b, b),) if hole[3] < y - .6 else ((-b, hole[0] - .8), (hole[1] + .8, b)):
                s.slab(m, A(a, y - .3, z), A(c, y, z + d * 1.35), .07, "hull", away, closed=True, tone=.3); s.trimq(m, A(a, y - .26, z + d * 1.36), A(c, y - .26, z + d * 1.36), A(c, y - .04, z + d * 1.36), A(a, y - .04, z + d * 1.36), "step", out); n = max(1, round((c - a) / 4)); [s.put(6, A(a + (c - a) * (i + .5) / n, y, z + d * 1.27), (0, 1, 0), turn=pi / 2, scale=(1, (c - a) / n / 4, 1)) for i in range(n)]; [s.slab(m, A(x - .14, y - 1.1, z), A(x + .14, y - .3, z + d * 1.1), .04, "mech", away, top=(1, .4), shift=(0, 0)) for x in np.arange(a + 1, c, 4.4)]


# ---------- doors
def leaf(m, s, q, x, y0, y1, z):
    """One half of a blast door, its meeting edge at x, the rest of it toward q: a thick slab, plates and bars on both faces, a slit to look through."""
    s.new(m, .35); s.slab(m, A(x + q * .02, y0 + .03, z - .13), A(x + q * 2.56, y1 - .03, z + .13), .03, "mech", "+z", closed=True); xx = lambda a, b: sorted((x + q * a, x + q * b))
    for d in (-1, 1):
        w = "+z" if d > 0 else "-z"; f = z + d * .13
        for a, b, u, v, h, slot in ((.16, 2.5, .14, 1.35, .05, "hull"), (.16, 2.5, 3.55, 4.86, .05, "hull"), (.16, .62, 1.45, 3.45, .06, "hull"), (1.86, 2.5, 1.45, 3.45, .06, "hull"), (.74, 1.74, 1.5, 2.45, .03, "mech"), (.02, .14, .08, 4.92, .055, "mech")): (l, r) = xx(a, b); s.slab(m, A(l, y0 + u, f), A(r, y0 + v, f + d * h), .025, slot, w)
        for i in range(4): (l, r) = xx(.3 + i * .55, .52 + i * .55); s.new(m); m.quad([A(l, y0 + .42, f + d * .062), A(r, y0 + .42, f + d * .062), A(r + .28, y0 + 1.05, f + d * .062), A(l + .28, y0 + 1.05, f + d * .062)], "hullblack", n=(0, 0, d))
        l, r = xx(.80, 1.68); s.trimq(m, A(l, y0 + 2.75, f + d * .012), A(r, y0 + 2.75, f + d * .012), A(r, y0 + 3.2, f + d * .012), A(l, y0 + 3.2, f + d * .012), "windows", (0, 0, d)); l, r = xx(.055, .10); s.trimq(m, A(l, y0 + .4, f + d * .062), A(l, y1 - .4, f + d * .062), A(r, y1 - .4, f + d * .062), A(r, y0 + .4, f + d * .062), "light", (0, 0, d))


def pocket(s, m, x0, x1, y0, y1, z):
    """The slot in the wall the leaves slide into, and the door's jambs. The wall it belongs to stands at `z`, the passage goes on toward the bow."""
    a, b = z + .55, z + 1.0
    for q, e in ((-1, x0), (1, x1)):
        s.slab(m, A(e, y0 - .3, z - .02), A(e + q * .5, y1 + .3, a), 0, "hull", "+x" if q < 0 else "-x", tone=.6); s.new(m); far = e + q * 2.8
        for p, n in (([A(e, y0, a), A(far, y0, a), A(far, y1, a), A(e, y1, a)], (0, 0, 1)), ([A(e, y0, b), A(far, y0, b), A(far, y1, b), A(e, y1, b)], (0, 0, -1)), ([A(far, y0, a), A(far, y0, b), A(far, y1, b), A(far, y1, a)], (-q, 0, 0)), ([A(e, y0, a), A(far, y0, a), A(far, y0, b), A(e, y0, b)], UP), ([A(e, y1, a), A(far, y1, a), A(far, y1, b), A(e, y1, b)], (0, -1, 0))): m.quad(p, "void", n=n)
    for y, n in ((y0, 1), (y1, -1)): s.slab(m, A(x0, y - n * .3, z - .02), A(x1, y, z + 1.0), 0, "mech", "+y" if n > 0 else "-y")
    s.trimq(m, A(x0, y0 + .015, z + .7), A(x1, y0 + .015, z + .7), A(x1, y0 + .015, z + .86), A(x0, y0 + .015, z + .86), "step", UP)


# ---------- furniture
def console(s, m, at, yaw, w=2.4, tall=True, seat=False, live=False):
    """A desk with a sloped board. It looks along `yaw` (0 = to the bow); who works at it stands behind."""
    f, x = rot((0, 0, 1), yaw), rot((1, 0, 0), yaw); at = np.asarray(at, dtype=float); R = np.stack([-f, A(0, 1, 0), np.cross(-f, (0, 1, 0))], 1); P = lambda a, y, b: at + x * a + A(0, y, 0) - f * b   # a across, y up, b toward the operator
    s.new(m, .35); m.prism([(-.55, 0), (.10, 0), (.55, .72), (.55, .80), (-.20, 1.08), (-.55, 1.08)], -w / 2, w / 2, .03, "hull", R, at); m.add(np.array([(-.55, 0, -w / 2), (.10, 0, -w / 2), (.55, .72, -w / 2), (.55, .80, -w / 2), (-.20, 1.08, -w / 2), (-.55, 1.08, -w / 2)]) @ R.T + at, -R[:, 2], None, [(0, j, j + 1) for j in range(1, 5)], "hull")
    n = unit(np.cross(x, P(0, 1.08, -.20) - P(0, .80, .55))); n = n * np.sign(n[1]); T = lambda a, k, h=.012: P(a, .80 + .28 * k, .55 - .75 * k) + n * h; k = max(2, int(w / .62))
    for i in range(k):
        a0, a1 = -w / 2 + .10 + (w - .2) * i / k + .03, -w / 2 + .10 + (w - .2) * (i + 1) / k - .03; c = s.T.rand(3); s.new(m, .2); m.quad([T(a0, .46), T(a1, .46), T(a1, .92), T(a0, .92)], "hullblack", n=n); m.part()
        for j in range(4): b0 = a0 + (a1 - a0) * (j + .15) / 4; b1 = a0 + (a1 - a0) * (j + .8) / 4; m.quad([T(b0, .12, .03), T(b1, .12, .03), T(b1, .32, .03), T(b0, .32, .03)], "hull" if (j + i) % 3 else "mech", n=n)
        if live and c[0] < .4 or c[0] < .1: m.part(); m.quad([T(a0 + .05, .82, .016), T(a0 + .05 + (a1 - a0) * .5 * c[1], .82, .016), T(a0 + .05 + (a1 - a0) * .5 * c[1], .86, .016), T(a0 + .05, .86, .016)], "lampgold", n=n)
    s.new(m); m.strip([P(w / 2 - .1, .16, -.56), P(-w / 2 + .1, .16, -.56), P(-w / 2 + .1, .86, -.56), P(w / 2 - .1, .86, -.56)], "louvers", n=f)
    if tall:
        for q in (-.27, .27) if w > 1.8 else (0,):
            c, t = P(q * w * .98, 1.52, -.38), s.T.uniform(-.12, .12); Q = np.stack([rot(x, t + q * .5), unit(A(0, 1, 0) - f * .14), np.cross(rot(x, t + q * .5), unit(A(0, 1, 0) - f * .14))], 1); Q[:, 2] = np.cross(Q[:, 0], Q[:, 1]); s.new(m, .25); m.box(c - Q[:, 2] * .05, (w * .42, .62, .09), 0, R=Q, bottom=True); h = -1 if Q[:, 2] @ f > 0 else 1; e = c + Q[:, 2] * h * .055 - Q[:, 2] * .005; s.new(m); m.quad([e + Q @ A(a * w * .19, b * .26, 0) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], "hullblack", n=Q[:, 2] * h); s.bar(m, P(q * w * .98, 1.0, -.40), c, .05)
    if seat: chair(s, m, P(0, 0, 1.45), yaw + s.T.uniform(-.7, .7))


def chair(s, m, at, yaw, big=1.):
    """A seat on a post, facing `yaw`."""
    f, x = rot((0, 0, 1), yaw), rot((1, 0, 0), yaw); R = np.stack([x, np.cross(x, A(0, -1, 0)), A(0, 1, 0)], 1); R[:, 1] = np.cross(R[:, 2], R[:, 0]); at = np.asarray(at, dtype=float); k = big; g = np.sign(R[:, 1] @ f); B = lambda a, y, b: at + (x * a + A(0, y, 0) + f * b) * k   # a across, y up, b ahead
    s.new(m, .2); m.lathe([(.34 * k, 0), (.34 * k, .05), (.10 * k, .10), (.07 * k, .40 * k)], 10 if k > 1.2 else 7, UPR, at, "mech", wear=.3); s.new(m, .3); m.box(B(0, .38, .02), (.56 * k, .56 * k, .13 * k), .03, bottom=True, R=R); s.new(m, .55); m.box(B(0, .50, .03), (.48 * k, .48 * k, .07 * k), .025, slot="hull", R=R); b = unit(A(0, 1, 0) - f * .22); Q = np.stack([x, np.cross(b, x), b], 1); s.new(m, .3); m.box(B(0, .46, -.27), (.56 * k, .12 * k, .86 * k), .03, (.8, 1), bottom=True, R=Q); s.new(m, .55); m.box(B(0, .56, -.27) + np.cross(b, x) * np.sign(np.cross(b, x) @ f) * .065 * k, (.42 * k, .06 * k, .62 * k), .02, (.85, 1), slot="hull", bottom=True, R=Q)
    if k > 1.2: s.new(m, .6); m.box(B(0, 1.27, -.45), (.36 * k, .11 * k, .17 * k), .03, slot="hull", bottom=True, R=Q); [(s.new(m, .5), m.box(B(sg * .30, .62, -.24), (.10 * k, .24 * k, .62 * k), .03, (.8, .8), slot="hull", bottom=True, R=Q)) for sg in (-1, 1)]
    for q in (-1, 1): m.part(); m.box(B(q * .33, .62, .0), (.09 * k, .44 * k, .06 * k), .02 if k > 1.2 else 0, bottom=True, R=R); m.box(B(q * .33, .42, -.1), (.05 * k, .08 * k, .22 * k), 0, R=R)


def hanging(s, m, at, long, seed, r=.05):
    """A torn cable that hangs where it was left, a little curled: nothing pulls it down."""
    D = np.random.RandomState(seed); k = np.linspace(0, 1, 8)[:, None]; e = D.uniform(-1, 1, 4); s.new(m, .2); m.tube(np.asarray(at) - A(0, long, 0) * k + A(e[0], 0, e[1]) * k ** 2 * long * .3 + A(np.sin(e[2] * 5), 0, np.cos(e[2] * 5)) * np.sin(k * 5 + e[3]) * .12 * long * k, r, 5, up=(0, 0, 1), caps=True)


# ---------- the hall
def hall(s):
    """From the hangar to the core: 5 by 5 m, frames every 2.4 m, pipes, dead panels, a ceiling that came open."""
    m = s.room("hall", 301); x0, x1, y0, y1 = DOOR; xm = (x0 + x1) / 2; z0, z1 = 46., 60.; pocket(s, m, x0, x1, y0, y1, z0); a = z0 + 1.0; zs = np.linspace(a, z1, 7); T = s.T; up = (0, 1, 0)
    for i, (za, zb) in enumerate(zip(zs[:-1], zs[1:])):
        s.new(m, .2); m.quad([A(x0, y0 - .12, za), A(x1, y0 - .12, za), A(x1, y0 - .12, zb), A(x0, y0 - .12, zb)], "mech", n=UP); m.quad([A(x0, y1, za), A(x1, y1, za), A(x1, y1, zb), A(x0, y1, zb)], "mech", n=(0, -1, 0)); w = (zb - za)
        for q in (-1, 1): s.slab(m, A(xm + q * .06, y0 - .12, za + .03), A(xm + q * 1.75, y0, zb - .03), .025, "hullblack", "+y", tone=.4 + .2 * T.rand()); s.trimq(m, A(xm + q * 1.8, y0 - .06, za), A(xm + q * 1.8, y0 - .06, zb), A(xm + q * 2.5, y0 - .06, zb), A(xm + q * 2.5, y0 - .06, za), "cables", up)
        for q, e in ((-1, x0), (1, x1)):
            n = A(-q, 0, 0); away = "+x" if q < 0 else "-x"; X = lambda d: e - q * d; k = [(0, 2, 1, 3, 0, 2), (1, 3, 0, 2, 1, 0)][(q + 1) // 2][i]; s.new(m, .2); m.quad([A(e, y0 - .12, za), A(e, y0 - .12, zb), A(e, y1, zb), A(e, y1, za)], "mech", n=n); u, v = za + .26, zb - .26
            s.slab(m, A(e, y0, u), A(X(.16), y0 + .55, v), .04, "hull", away); s.slab(m, A(e, y1 - .75, u), A(X(.35), y1 - .12, v), .06, "hull", away, top=(.8, .96))
            if k == 0: s.slab(m, A(e, y0 + .62, u), A(X(.14), y0 + 2.5, v), .05, "hull", away); s.trimq(m, A(X(.05), y0 + 2.6, u), A(X(.05), y0 + 2.6, v), A(X(.05), y0 + 4.1, v), A(X(.05), y0 + 4.1, u), "windows", n); s.put(12, A(X(.14), y0 + 1.55, (u + v) / 2), n, scale=.42)
            elif k == 1:
                for y, r in ((.95, .13), (1.3, .09), (1.6, .09), (3.2, .16), (3.65, .11)): s.new(m); m.tube([A(X(.24), y0 + y, za), A(X(.24), y0 + y, zb)], r, 8, up=(0, 1, 0))
                s.slab(m, A(e, y0 + .8, (u + v) / 2 - .09), A(X(.42), y0 + 3.9, (u + v) / 2 + .09), .03, "mech", away); s.trimq(m, A(X(.05), y0 + 1.9, u), A(X(.05), y0 + 1.9, v), A(X(.05), y0 + 2.65, v), A(X(.05), y0 + 2.65, u), "louvers", n)
            elif k == 2:   # a dead wall panel with its screens
                s.slab(m, A(e, y0 + .62, u), A(X(.2), y0 + 4.1, v), .05, "mech", away); s.slab(m, A(X(.2), y0 + 1.0, u + .15), A(X(.42), y0 + 1.75, v - .15), .04, "hull", away, top=(.55, .96)); [(s.new(m), m.quad([A(X(.215), y0 + 2.0 + b, u + .2 + c), A(X(.215), y0 + 2.0 + b, u + .2 + c + .72), A(X(.215), y0 + 2.62 + b, u + .2 + c + .72), A(X(.215), y0 + 2.62 + b, u + .2 + c)], "hullblack", n=n)) for b in (0, .78) for c in (0, .82)]; s.put(13, A(X(.2), y0 + 3.8, (u + v) / 2), n, scale=.4)
            else: s.put([9, 24, 3, 23][T.randint(4)], A(e, y0 + 2.2, (u + v) / 2), n, scale=.55); s.put(1, A(e, y0 + 3.6, (u + v) / 2), n, turn=0, scale=(.5, .28, .5)); s.trimq(m, A(X(.05), y0 + .7, u), A(X(.05), y0 + .7, v), A(X(.05), y0 + 1.2, v), A(X(.05), y0 + 1.2, u), "pipes", n)
            s.trimq(m, A(X(.17), y0 + .30, u + .1), A(X(.17), y0 + .30, v - .1), A(X(.17), y0 + .40, v - .1), A(X(.17), y0 + .40, u + .1), "light", n)
        # The ceiling: trays and a duct; one panel hangs open and its cables with it.
        s.trimq(m, A(xm - 1.9, y1 - .06, za), A(xm - 1.9, y1 - .06, zb), A(xm - 1.2, y1 - .06, zb), A(xm - 1.2, y1 - .06, za), "cables", (0, -1, 0)); s.new(m); m.tube([A(xm + 1.35, y1 - .26, za), A(xm + 1.35, y1 - .26, zb)], .2, 8)
        if i != 3: s.slab(m, A(xm - 1.0, y1 - .1, za + .3), A(xm + .95, y1, zb - .3), .03, "hull", "-y")
        else: s.new(m, .5); m.box(A(xm - .95, y1 - .1, (za + zb) / 2), (1.9, w - .7, .07), .02, slot="hull", bottom=True, R=np.array(Matrix.Rotation(-1.15, 3, "Z")) @ np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])); [hanging(s, m, A(xm - 1.7 + .3 * j, y1, za + .6 + .33 * j), (1.1, 1.5, .8, .9)[j], 40 + j, .035) for j in range(4)]
    for i, z in enumerate(zs):   # frames, proud of the walls
        lo, hi_ = (z - .02, z + .25) if i == 0 else (z - .25, z) if i == 6 else (z - .25, z + .25)
        for q, e in ((-1, x0), (1, x1)):
            s.slab(m, A(e, y0 - .1, lo), A(e - q * .40, y1, hi_), .06, "hull", "+x" if q < 0 else "-x", tone=.62); s.slab(m, A(e - q * .3, y0 + 1.2, lo + .09), A(e - q * .52, y0 + 3.7, hi_ - .09), .04, "mech", "+x" if q < 0 else "-x")
            c = [A(e - q * .38, y1 - 1.05, 0), A(e - q * 1.35, y1 - .28, 0), A(e - q * .38, y1 - .28, 0)]; s.new(m, .6); [m.add([p + A(0, 0, zz) for p in c], (0, 0, d), None, [(0, 1, 2)], "hull") for zz, d in ((lo + .05, -1), (hi_ - .05, 1))]; m.quad([c[0] + A(0, 0, lo + .05), c[1] + A(0, 0, lo + .05), c[1] + A(0, 0, hi_ - .05), c[0] + A(0, 0, hi_ - .05)], "hull", n=unit(A(-q * .77, -.97, 0)), wear=.4)
        s.slab(m, A(x0 + .3, y1 - .32, lo), A(x1 - .3, y1, hi_), .06, "hull", "-y", tone=.62); s.slab(m, A(x0 + .3, y0 - .11, lo + .05), A(x1 - .3, y0 + .03, hi_ - .05), .02, "mech", "+y")
    for i, (z, gold) in enumerate(((zs[1], True), (zs[3], True), (zs[5], False))): s.lamp(f"hall{i + 1}", A(xm + (1.5, -1.4, 1.4)[i], y1 - .62, z), A(xm - (.6, -.9, .5)[i], y0, z + (1.2, -1.6, 1.8)[i]), A(xm + (1.5, -1.4, 1.4)[i], y1 - .1, z), (190, 160, 130)[i], 16, 95, gold, r=.24)
    [hanging(s, m, A(x, y1 - .1, z), l, i, .03) for i, (x, z, l) in enumerate(((x0 + .75, zs[1] + .7, 1.5), (x1 - .62, zs[4] + .8, 1.9), (x1 - .55, zs[4] + 1.2, 1.2), (x0 + .8, zs[5] + .9, 1.0)))]; sag(m, A(x0 + .55, y1 - .5, zs[1]), A(x0 + .55, y1 - .4, zs[3]), .5, .045); sag(m, A(x1 - .55, y1 - .5, zs[3]), A(x1 - .5, y1 - .45, zs[5]), .7, .045)


# ---------- the core
RIBS = (66., 72., 78., 84., 90.); STRIKE = 2.95   # the angle from the reactor to the middle of the wound


def nave(s):
    """The room itself: walls in bays between deep ribs, floor of radial plates around a pit, end walls. The port side is torn open."""
    m = s.room("corea", 311); T = s.T; bays = [60.] + list(RIBS) + [96.]
    s.new(m, .2); around(m, 2.55, edge(3, .05)[1], 59.6, 96.4, 26.6, "mech", inward=True, rows=5)
    for side in (1, -1):
        sk = s.lining(side); skip = (lambda p: struck(p.mean(0)) < 1.12 or struck(p).min() < .93) if side < 0 else None
        for i, (a, b) in enumerate(zip(bays[:-1], bays[1:])):
            k = (i + (side < 0)) % 2; q = ([0, .07, .19, .30, .37, .52, .66, .73, .90, 1], [0, .07, .21, .28, .42, .50, .64, .80, .90, 1])[k]; kind = (["recess", "plate", "plate", "recess", "plate", "belt", "recess", "plate", "plate"], ["recess", "plate", "recess", "plate", "recess", "plate", "plate", "belt", "plate"])[k]
            s.clad(sk, b - .5, a + .5, lanes(q, kind), *((2.2, 5.4) if side > 0 else (1.6, 3.)), skip=skip, slot="hull", back=-.45, rise=.07, kits=.8, gap=.05)
        if side > 0: [s.sheet(sk, 96.4, 59.6, u, v, -.5) for u, v in ((0, .9), (.9, 1))]   # seen through the joints of the plates
        for z in (60., 96.): s.sheet(sk, z + (.6 if z < 70 else 0), z - (0 if z < 70 else .6), 0, 1, -.2); side < 0 and (dice := s.T.get_state(), s.sheet(Skin(sk.f, sk.inside), z + (.6 if z < 70 else 0), z - (0 if z < 70 else .6), 0, 1, .22), s.T.set_state(dice))   # the port ends show from outside, through the wound
    # Deep ribs. Where the shell was hit they end in the air, bent inward by the blast.
    for j, z in enumerate((60.35,) + RIBS + (95.65,)):
        big = 60.4 < z < 95.6; q = np.linspace(0, 1, 19); P, N = [], []
        for side in (-1, 1): p, n = s.lining(side).at(np.full(19, z), q); (P.append(p[::-1][:-1]), N.append(n[::-1][:-1])) if side < 0 else (P.append(p), N.append(n))
        P, N = np.concatenate(P), np.concatenate(N); N[18] = unit(A(0, -1, 0)); g = struck(P) * (P[:, 0] < 0) + 9 * (P[:, 0] >= 0); keep = g > 1.12; runs = np.split(np.arange(len(P)), np.where(np.diff(keep.astype(int)))[0] + 1); D = 1.7 if big else .7
        for r in runs:
            if not keep[r[0]] or len(r) < 2: continue
            p, n = P[r].copy(), N[r].copy(); hurt = [e for e in (0, -1) if len(runs) > 1 and r[e] not in (0, len(P) - 1)]
            for e in hurt: k = np.clip(1 - np.abs(np.arange(len(r)) - (len(r) - 1 if e else 0)) / 3.2, 0, 1)[:, None] ** 2; p += (n * T.uniform(.8, 1.6) + A(0, 0, T.uniform(-1.4, 1.4))) * k
            Z = A(0, 0, 1); s.beam(m, p, n, Z, [(-.3, -.17), (D, -.17), (D, .17), (-.3, .17)], "mech", bool(hurt)); s.beam(m, p, n, Z, [(D, -.55), (D + .26, -.48), (D + .26, .48), (D, .55)], "hull", bool(hurt), .5); s.beam(m, p, n, Z, [(-.1, -.5), (.24, -.44), (.24, .44), (-.1, .5)], "hull", bool(hurt), .3)
            if big:
                c, e = (p[1:] + p[:-1]) / 2, unit(p[1:] - p[:-1])
                for i in range(len(c)):
                    nn = unit(n[i] + n[i + 1])
                    for q_ in (-1, 1): s.new(m); m.quad([c[i] + nn * .2 + Z * q_ * .17, c[i] + nn * .2 + Z * q_ * .46, c[i] + nn * D + Z * q_ * .50, c[i] + nn * D + Z * q_ * .17], "mech", n=e[i], wear=.3); m.quad([c[i] + nn * .2 + Z * q_ * .17 - e[i] * .06, c[i] + nn * .2 + Z * q_ * .46 - e[i] * .06, c[i] + nn * D + Z * q_ * .50 - e[i] * .06, c[i] + nn * D + Z * q_ * .17 - e[i] * .06], "mech", n=-e[i], wear=.3); m.quad([c[i] + nn * .2 + Z * q_ * .46, c[i] + nn * D + Z * q_ * .50, c[i] + nn * D + Z * q_ * .50 - e[i] * .06, c[i] + nn * .2 + Z * q_ * .46 - e[i] * .06], "mech", n=Z * q_, wear=.6)
                    lo, hi_ = (STRIPS["light" if j in (2, 4) and 2 < i % 9 < 7 else "bolts"]); s.new(m); o = nn * (D + .272); h = .11 if j in (2, 4) and 2 < i % 9 < 7 else .16; L_ = np.linalg.norm(p[i + 1] - p[i]) / 4; m.quad([p[i] + n[i] * (D + .272) - Z * h, p[i + 1] + n[i + 1] * (D + .272) - Z * h, p[i + 1] + n[i + 1] * (D + .272) + Z * h, p[i] + n[i] * (D + .272) + Z * h], "trim", uv=[(0, lo + .004), (L_, lo + .004), (L_, hi_ - .004), (0, hi_ - .004)], n=nn)
    # Under the tear: from the edge of the floor to what is left of the hull's lip.
    zz = np.arange(60., 96.1, 2.); p0 = np.stack([-(.8 * half(zz) - 1.7 + .1), np.full(len(zz), 6.95), zz], 1); p1 = flank(zz, lip(zz) + .02, 1.05)[0]; s.new(m, .1); [m.quad([p0[i], p0[i + 1], p1[i + 1], p1[i]], "mech", n=unit(A(.5, 1, 0))) for i in range(len(zz) - 1)]; p2 = flank(zz, lip(zz) + .05, 2.5)[0]; p3 = p2 * [1, 0, 1] + A(0, 6.9, 0); s.new(m, .2); [m.quad([p3[i], p3[i + 1], p2[i + 1], p2[i]], "hull", n=(1, 0, 0)) for i in range(len(zz) - 1)]
    # A keel beam overhead, with pipes at its sides.
    for a, b in zip(bays[:-1], bays[1:]):
        y = min(float(s.lining(1).f(A(z), A(0.))[0, 1]) for z in (a, b)); s.slab(m, A(-1.1, y - 1.5, a), A(1.1, y + .3, b), .12, "mech", "-y"); s.slab(m, A(-.7, y - 1.9, a + .7), A(.7, y - 1.5, b - .7), .08, "hull", "-y", tone=.3)
        for x, r in ((-1.75, .28), (1.7, .22), (2.3, .16)): s.new(m); m.tube([A(x, y - .6, a), A(x, y - .6, b)], r, 7)
    # Floor: plates in rings around the pit, cut off under the walls.
    X = lambda z: .8 * float(half(z)) - 1.7 + .35
    def rim_(a):
        c, q = np.cos(a), -np.sin(a); f = 18 / max(abs(q), 1e-6)
        for _ in range(6): f = min(18 / max(abs(q), 1e-6), X(78 + np.clip(f * q, -18, 18)) / max(abs(c), 1e-6))
        return f
    cor = [math.atan2(-dz, sx * X(78 + dz)) % (2 * pi) for dz in (-18, 18) for sx in (-1, 1)]; an = np.linspace(0, 2 * pi, 53)[:-1]; an = np.sort(np.array([min([x for x in cor if gap(x, a) < .055] + [a], key=lambda x: x not in cor) for a in an])); an = np.append(an, an[0] + 2 * pi)
    for i, (a, b) in enumerate(zip(an[:-1], an[1:])):
        fa, fb = rim_(a), rim_(b); R0 = [(11.02, 11.02), (13.4, 13.4), (16.2, 16.2), (fa, fb)] if min(fa, fb) > 17.6 else [(11.02, 11.02), (13.4, 13.4), (fa, fb)]
        R0 = R0[:-1] + ([((R0[-2][0] + fa) / 2, (R0[-2][1] + fb) / 2)] if min(fa, fb) > 21.5 else []) + [R0[-1]]; s.new(m, .1); m.quad([pol(a, 11.0, 6.72), pol(b, 11.0, 6.72), pol(b, fb, 6.72), pol(a, fa, 6.72)], "mech", n=UP)
        for j, ((r0, r1), (r2, r3)) in enumerate(zip(R0[:-1], R0[1:])):
            c = [pol(a, r0, 0), pol(b, r1, 0), pol(b, r3, 0), pol(a, r2, 0)]; mid = sum(c) / 4; g = [x + unit(mid - x) * .05 for x in c]; o = [(x[0], -x[2]) for x in g]; o = o if (o[1][0] - o[0][0]) * (o[2][1] - o[1][1]) > (o[1][1] - o[0][1]) * (o[2][0] - o[1][0]) else o[::-1]; t = T.rand(); near = torn(mid + A(0, 16.5, 0)) < 1 and mid[0] < -17
            if near and t < .35: continue   # torn out by the blast
            s.new(m, .3 + .4 * T.rand()); m.prism(o, 6.72, 7.0 - (.05 if near and t < .7 else 0), .025, "mech" if j == 0 or t < .22 else "hullblack", UPR, wear=.6)
        s.trimq(m, *(pol(x, r, 7.012) for x, r in ((a, 13.25), (b, 13.25), (b, 13.5), (a, 13.5))), "step", UP) if i % 4 else None
    s.gable(m, 60., 1, DOOR, bare=((-16.4, -7.6, 7, 13),)); gateway(s, m, *DOOR, 60., 1, deep=.9); s.gable(m, 96., -1, DOOR2, bare=((-4.6, 4.6, 7, 13.2),)); gateway(s, m, *DOOR2, 96., -1, deep=.9)
    # What the blast threw in, and what grew loose since.
    D = s.D
    for i in range(26): an_ = np.sort(D.uniform(0, 2 * pi, 5)); x, z = -21.5 + 6.5 * D.rand() ** 1.6, D.uniform(64, 90); r = D.uniform(.2, .9); np.ptp(an_) > 3.6 and (s.new(m), m.prism(np.stack([np.cos(an_), np.sin(an_)], 1) * r, 0, .06, .015, "hull" if D.rand() < .5 else "mech", np.array(Euler((D.uniform(-.25, .25), 0, D.uniform(-.25, .25))).to_matrix()) @ UPR, A(x, 7.06 + r * .12, z)))
    for i, (x, z, l) in enumerate(((-17, 69, 4.2), (-14, 75, 3.1), (-16, 81, 5.0), (-9, 64, 2.6), (9, 90, 3.6), (14, 70, 2.8), (17, 86, 3.3))): hanging(s, m, A(x, 22.6 - abs(x) * .10, z), l, 60 + i, .07)
    for x0_, x1_, z in ((-15, -3, 69), (3, 16, 81), (2, 14, 63.4), (-14, -3, 87)): sag(m, A(x0_, 21.4, z), A(x1_, 22.4, z + 1.5), 1.3, .08)


DOOR2 = (-2.5, 2.5, 7., 12.)


def back(m, o, z, R, at, slot):
    """The far side of a prism that both sides are seen of."""
    m.add(np.column_stack([o, np.full(len(o), z)]) @ R.T + at, -R[:, 2], None, [(0, j + 1, j) for j in range(1, len(o) - 1)], slot)


def gyro(s, m, r, at, R, w=.5, h=.75, n=14, dark=.3, light=False):
    """One of the reactor's great rings: a dark hoop in armored segments, some of them gone."""
    s.new(m, .1); m.lathe([(r - w * .3, -h * .34), (r - w * .3, h * .34), (r + w * .3, h * .34), (r + w * .3, -h * .34), (r - w * .3, -h * .34)][::-1], 60, R, at, "mech")
    if light: wrap(s, m, R, at, (r - w * .3 - .012, .10), (r - w * .3 - .012, -.10), 42, "light", r)
    b = .07; prof = [(r - w / 2 + b, -h / 2), (r + w / 2 - b, -h / 2), (r + w / 2, -h / 2 + b), (r + w / 2, h / 2 - b), (r + w / 2 - b, h / 2), (r - w / 2 + b, h / 2), (r - w / 2, h / 2 - b), (r - w / 2, -h / 2 + b)]
    for i in range(n):
        t = s.T.rand(4); a = i * 2 * pi / n
        if t[0] < .10: continue
        s.arc(m, prof, a + .03, a + 2 * pi / n - .03, 6, "hull" if t[1] > dark else "mech", R, at, .55); c = a + pi / n; K = R @ np.array(Matrix.Rotation(c, 3, "Z"))
        if t[2] < .5: s.new(m); m.box(at + K @ A(r + w / 2 - .02, 0, 0), (.34, .7, .22), .03, R=K @ np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], dtype=float))
        elif t[2] < .75: s.new(m); [m.box(at + K @ A(r, q * .3, h / 2 - .01), (.2, .16, .10), 0, R=K) for q in (-1, 0, 1)]


def reactor(s):
    """The dead heart: a pit, a stepped foot, a dark glass column with one ember left, twelve vanes, three rings stopped at odd angles, two rings of catwalks, ducts to the walls."""
    m = s.room("coreb", 312); T = s.T; c = HUB; n = 44
    s.new(m, .3); m.lathe([(11.75, 7.05), (11.0, 7.05), (11.0, 6.45), (11.3, 6.35), (11.3, 4.55), (11.0, 4.45), (11.0, 3.85), (10.45, 3.65), (10.45, 2.2)], n, UPR, c, "hull", wear=.12); s.new(m, .1); m.lathe([(10.45, 2.2), (8.2, 2.2), (8.2, 2.05), (6.4, 2.05), (6.4, 2.2), (5.0, 2.2)], n, UPR, c, "mech")
    for p0, p1, name in (((11.28, 6.25), (11.28, 5.5), "louvers"), ((11.28, 5.3), (11.28, 4.8), "pipes"), ((10.985, 6.9), (10.985, 6.72), "light"), ((10.44, 3.3), (10.44, 2.55), "louvers")): wrap(s, m, UPR, c, p0, p1, n, name, 11)
    s.new(m, .35); m.lathe([(5.5, 2.2), (5.5, 3.1), (5.0, 3.45), (5.0, 4.5), (4.3, 4.9), (4.3, 5.6), (3.4, 5.95), (2.7, 6.1), (2.7, 6.9), (2.0, 7.2)], 32, UPR, c, "hull", wear=.25); s.new(m, .1); m.lathe([(2.0, 7.2), (.02, 7.2)], 24, UPR, c, "mech"); wrap(s, m, UPR, c, (5.02, 3.6), (5.02, 4.35), 32, "louvers", 5); wrap(s, m, UPR, c, (2.72, 6.2), (2.72, 6.8), 24, "bolts", 2.7)
    s.new(m, .35); m.lathe([(2.0, 20.4), (2.7, 20.65), (2.7, 21.3), (3.5, 21.6), (3.5, 22.5), (4.9, 23.0), (4.9, 25.0)], 32, UPR, c, "hull", wear=.25); s.new(m, .1); m.lathe([(.02, 20.4), (2.0, 20.4)], 24, UPR, c, "mech"); wrap(s, m, UPR, c, (3.52, 21.7), (3.52, 22.4), 32, "louvers", 3.5)
    # The column: black disks with a last glow between the lowest ones, in a tube of glass.
    s.new(m); m.lathe([(1.8, 7.2), (1.8, 20.4)], 24, UPR, c, "glass"); s.new(m); m.lathe([(.78, 7.2), (.78, 9.9)], 14, UPR, c, "lampgold"); s.new(m, .1); m.lathe([(.78, 9.9), (.78, 20.4)], 14, UPR, c, "mech")
    for i in range(15): y = 7.35 + i * .87; g = .05 + .025 * i if i < 4 else .16; s.new(m, .2 + .3 * T.rand()); m.lathe([(.7, y + g), (1.22, y + g), (1.32, y + g + .08), (1.32, y + .74 - g), (1.22, y + .82 - g), (.7, y + .82 - g)], 18, UPR, c, "hullblack", wear=.3)
    for i in range(12):   # vanes; two have broken
        a = i * pi / 6 + .13; R = np.stack([A(np.cos(a), 0, -np.sin(a)), A(0, 1, 0), A(np.sin(a), 0, np.cos(a))], 1); top = (13.2 if i == 5 else 16.1 if i == 9 else 21.2); s.new(m, .25 + .3 * T.rand()); o = [(2.15, 6.7), (3.6, 5.8), (4.7, 8.2), (4.95, 11.2), (4.95, 16.0), (4.6, 19.0), (3.3, 21.5), (2.15, 20.9)]; o = clip(np.array(o), 1, -1, -top) if top < 21 else np.array(o); m.prism(o, -.10, .10, .035, "mech", R, c); back(m, o, -.10, R, c, "mech"); y0, y1 = 9.0, min(top - .8, 17.6); s.new(m, .3 + .5 * T.rand()); s.beam(m, np.array([c + R @ A(r_, y, 0) for r_, y in ((4.72, y0), (4.93, 11.2), (4.93, 15.8), (4.75, y1))][:4 if y1 > 16 else 3]), np.tile(R[:, 0], (4 if y1 > 16 else 3, 1)), R[:, 2], [(-.35, -.17), (.10, -.12), (.10, .12), (-.35, .17)], "hull", True, .6)
        for q in (-1, 1): s.new(m); p = lambda r, y, k=q: c + R @ A(r, y, k * .115); y1 = min(top - .6, 18.4); m.quad([p(2.5, 8.6), p(3.3, 8.6), p(3.3, y1), p(2.5, y1)], "mech", n=R[:, 2] * q); s.trimq(m, p(3.95, 8.8), p(3.95, y1), p(3.7, y1), p(3.7, 8.8), "bolts", R[:, 2] * q)
    for y in (8.0, 14.0, 19.2): s.new(m, .1); m.lathe([(4.15, y - .14), (4.42, y - .14), (4.42, y + .14), (4.15, y + .14), (4.15, y - .14)], 36, UPR, c, "mech", wear=.4)
    tilt = lambda a, b: np.array(Matrix.Rotation(a, 3, "Y") @ Matrix.Rotation(b, 3, "Z")) @ UPR; mid = c + A(0, 13.6, 0); gyro(s, m, 8.1, mid, tilt(.6, .40), .62, .95, 16); gyro(s, m, 6.95, mid, tilt(2.3, -.27), .5, .8, 14, light=True); gyro(s, m, 5.85, mid, tilt(4.4, .17), .42, .62, 12, dark=.6)
    for a, b, r0, r1 in ((.6, .40, 7.2, 7.8), (2.3, -.27, 6.05, 6.75)):   # the axles between them
        K = tilt(a, b)
        for q in (-1, 1): s.new(m, .4); m.cyl(mid + K @ A(0, q * r0, 0), .24, r1 - r0, 10, .03, R=K @ np.array([[1, 0, 0], [0, 0, q], [0, -q, 0]], dtype=float))
    for a in (1.25, 5.05, .02):   # three stands that carry the outer ring
        R = np.stack([A(np.cos(a), 0, -np.sin(a)), A(0, 1, 0), A(np.sin(a), 0, np.cos(a))], 1)
        for o, t, slot in (([(11.7, 6.9), (13.7, 6.9), (13.0, 9.6), (12.2, 11.4), (10.6, 11.4), (11.1, 9.0)], .62, "hull"), ([(10.6, 11.35), (12.2, 11.35), (11.0, 14.4), (9.6, 15.2), (8.95, 14.6), (8.95, 12.9)], .5, "hull"), ([(12.0, 7.4), (13.95, 6.9), (13.3, 9.4), (12.5, 10.8)], .3, "mech")): o = np.array(o); s.new(m, .3); m.prism(o, -t, t, .07, "mech", R, c); back(m, o, -t, R, c, "mech"); k = o.mean(0); i_ = k + (o - k) * .80; slot == "hull" and [(s.new(m, .5), m.prism(i_ if q > 0 else i_[::-1] * [1, -1], 0, .07, .03, "hull", R if q > 0 else R @ np.diag([1., -1., -1.]), c + R[:, 2] * q * t)) for q in (-1, 1)]
        for q in (-1, 1): s.trimq(m, *(c + R @ A(r, y, q * .70) for r, y in ((11.9, 7.5), (11.9 + .35, 10.6), (12.25 + .5, 10.6), (12.9, 7.5))), "louvers", R[:, 2] * q)
        s.new(m, .3); m.cyl(c + R @ A(9.0, 13.75, 0), .5, .75, 12, .06, R=np.stack([R[:, 1], R[:, 2], R[:, 0]], 1) @ np.diag([1., 1., -1.]) @ np.diag([1., -1., 1.]))
    # Catwalks. The blast took the side toward the wound; what is left there sags.
    for y, r0, r1, N, open_, ladder in ((13., 11.75, 13.7, 26, .74, (.75, 3.9)), (18.8, 12.4, 14.1, 28, 1.12, (4.3, 1.5))):
        for i in range(N):
            a, b = i * 2 * pi / N, (i + 1) * 2 * pi / N; g = gap((a + b) / 2, STRIKE)
            if g < open_: continue
            end = g < open_ + .25; K = UPR if not end else np.array(Matrix.Rotation(-.12, 3, V(unit(pol((a + b) / 2, 1, 0, A(0, 0, 0)))))) @ UPR; at = c if not end else c + A(0, -.18, 0)
            if end: p = pol((a + b) / 2, r0, y); at = p - K @ UPR.T @ (p - c) + A(0, -.12, 0)
            s.arc(m, [(r0 + .1, y - .1), (r1 - .1, y - .1), (r1 - .1, y), (r0 + .1, y)], a + .003, b - .003, 2, "mech", K, at, .2); s.arc(m, [(r0, y - .34), (r0 + .13, y - .34), (r0 + .13, y + .07), (r0, y + .07)], a, b, 2, "hull", K, at, .5, end); s.arc(m, [(r1 - .13, y - .34), (r1, y - .34), (r1, y + .07), (r1 - .13, y + .07)], a, b, 2, "hull", K, at, .5, end)
            u = K @ UPR.T; q = u @ (pol(a, r0 + .1, y - .3) - c) + at; w = u @ (pol(a, r1 - .1, y - .3) - c) + at; s.new(m); s.bar(m, q, w, .10)
            if end: continue
            for r, k in ((r1 - .07, 0), (r0 + .07, 1)): k and gap((a + b) / 2, ladder[0]) < .12 or s.put(6, pol((a + b) / 2, r * np.cos(pi / N), y + .06), (0, 1, 0), turn=(a + b) / 2, scale=(1, 2 * r * np.sin(pi / N) / 4, 1))
            if i % 3 == 1: s.new(m); top = pol(a, (r0 + r1) / 2, 0); h = 24.0 - .012 * top[0] ** 2; m.tube([pol(a, r1 - .1, y), pol(a, r1 - .1, h)], .05, 4, flat=True)
        for a in ladder: s.put(5, pol(a, r1 + .28, y - 3.0), pol(a, 1., 0, A(0, 0, 0)), scale=(1, 1.3, 1))
        # Beams that carry them, out to the ribs.
        for z in (66., 72., 78., 84., 90.):
            for q in (-1, 1):
                x0 = math.sqrt(max(r1 ** 2 - (z - 78) ** 2, 1)); p = s.lining(q).f(np.full(120, z), np.linspace(0, .97, 120)); x1 = abs(p[np.abs(p[:, 1] - y)[p[:, 0] * q > 14].argmin() + np.argmax(p[:, 0] * q > 14), 0]) - .5
                if q < 0 and (struck(A(-x1, y, z)) < 1.35 or gap(math.atan2(78 - z, -x0), STRIKE) < open_ + .2): continue
                s.slab(m, A(q * (x0 - .3), y - .75, z - .22), A(q * x1, y - .2, z + .22), .05, "hull", "+y", closed=True, tone=.5); s.new(m); s.bar(m, A(q * (x1 - 3), y - .6, z), A(q * (x1 - .2), y - 2.6, z), .12)
    s.new(m, .2); hanging(s, m, pol(STRIKE - .78, 13, 12.9), 3.4, 91, .06); hanging(s, m, pol(STRIKE + .8, 12.6, 12.9), 2.4, 92, .05); hanging(s, m, pol(STRIKE - 1.16, 13.4, 18.7), 4.0, 93, .06)
    # Ducts from the collar: to starboard, fore and aft; the one to port is torn off.
    for P in ([A(2., 22.0, 76), A(8, 22.0, 75), A(13, 21.6, 75), A(17.6, 20.3, 75), A(20.4, 18.2, 75)], [A(2., 22.0, 80), A(8, 22.0, 81), A(13, 21.6, 81), A(17.2, 20.3, 81), A(20.0, 18.2, 81)], [A(-1.8, 21.9, 80), A(-3.4, 21.8, 83.6), A(-4.0, 21.6, 88), A(-4.0, 21.2, 92), A(-4, 21.2, 96)], [A(1.8, 21.9, 76), A(3.4, 21.8, 72.4), A(4.0, 21.8, 67), A(4.0, 21.8, 60)], [A(-2., 22.0, 76), A(-7, 22.0, 75), A(-10.5, 21.6, 75.4), A(-12.5, 20.8, 76)]):
        P = np.array(P); s.new(m, .45); m.tube(P, .82, 12, "hull", up=(0, 1, .01), wear=.1); d = unit(P[-1] - P[-2]); d0 = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        if P[-1][0] < -10: x = unit(np.cross(d, (0, 0, 1))); s.new(m); m.lathe([(.82, 0), (.7, .05), (.66, -.5), (.02, -.6)], 12, np.stack([x, np.cross(d, x), d], 1), P[-1], "mech", wear=.8)
        for t in np.arange(1.4, d0[-1] - .3, 2.6): i = np.searchsorted(d0, t) - 1; e = unit(P[i + 1] - P[i]); x = unit(np.cross(e, (0, 0, 1) if abs(e[2]) < .9 else (0, 1, 0))); s.new(m, .2); m.lathe([(.8, -.16), (.95, -.12), (.95, .12), (.8, .16)], 12, np.stack([x, np.cross(e, x), e], 1), P[i] + e * (t - d0[i]), "mech", wear=.5)
    # The pit's machines, desks around it, cables between them.
    for i in range(18): a = i * pi / 9 + .1; k = int(s.D.choice([9, 10, 11, 23, 28, 3, 24])); s.put(k, pol(a, 9.1 + .3 * s.D.rand(), 2.2), (0, 1, 0), turn=a + (pi / 2 if s.D.rand() < .3 else 0), scale=.8)
    for i in range(14): a = i * 2 * pi / 14 + .2; r, p = 11.3, pol(a, 11.24, 5.5); s.put(int(s.D.choice([13, 21, 23, 2, 11])), p, -pol(a, 1, 0, A(0, 0, 0)), scale=.6)
    for i in range(22): a, b = i * 2 * pi / 22, (i + 1) * 2 * pi / 22; g = gap((a + b) / 2, STRIKE); g > .5 and all(gap((a + b) / 2, x) > .16 for x in (1.25, 5.05, .02)) and s.put(6, pol((a + b) / 2, 11.45 * np.cos(pi / 22), 7.05), (0, 1, 0), turn=(a + b) / 2, scale=(1, 2 * 11.45 * np.sin(pi / 22) / 4, 1))
    for i, a in enumerate((.62, 1.02, 1.95, 4.35, 5.45, 5.85)): d = -pol(a, 1, 0, A(0, 0, 0)); console(s, m, pol(a, 15.6, 7.0), math.atan2(d[0], d[2]), 2.6, seat=i % 2 == 0, live=i == 1)
    for i in range(9): a = (.5, .9, 1.7, 2.1, 2.3, 4.2, 4.6, 5.4, 5.8)[i]; k = np.linspace(0, 1, 9); b = a + .15 * np.sin(i * 2.); s.new(m, .15); m.tube(np.stack([pol(a + (b - a) * t + .06 * np.sin(t * 7 + i), 15.2 - 4.4 * t, 7.1 - 2.2 * max(0, t - .86) / .14 + .12 * (t > .7)) for t in k]), .08, 6)
    s.lamp("core1", pol(1.95, 9.6, 21.6), HUB + A(1.0, 9.0, 0), pol(1.95, 9.9, 23.9), 1100, 40, 78); s.lamp("core2", pol(5.35, 13.2, 21.0), HUB + A(-1.5, 8.0, 2), pol(5.35, 13.6, 22.7), 800, 44, 84, gold=False); s.lamp("core3", pol(STRIKE - .2, 9.9, 3.6), HUB + A(-2.5, 9.5, 0), pol(STRIKE - .2, 10.6, 2.6), 520, 26, 105)


# ---------- the crew passage
def inner(s, m, x0, x1, y0, y1, z0, z1, q, slot="mech", ends=True):
    """The five faces of a niche cut into a side wall: open toward the passage at x0, its back at x1. `q` is the side it lies on."""
    s.new(m, .15); m.quad([A(x1, y0, z0), A(x1, y0, z1), A(x1, y1, z1), A(x1, y1, z0)], slot, n=(-q, 0, 0))
    for y, n in ((y0, 1), (y1, -1)): m.quad([A(x0, y, z0), A(x1, y, z0), A(x1, y, z1), A(x0, y, z1)], slot, n=(0, n, 0))
    for z, n in ((z0, 1), (z1, -1)): m.quad([A(x0, y0, z), A(x1, y0, z), A(x1, y1, z), A(x0, y1, z)], slot, n=(0, 0, n))


def crew(s):
    """Where they slept: two tiers of bunks and lockers along a low passage from the core to the bridge."""
    m = s.room("crew", 313); T, D = s.T, s.D; pocket(s, m, *DOOR2, 96.); z0, z1, y0, y1, w = 97., 118., 7., 11.4, 2.5; zs = np.linspace(z0, z1, 6); s.new(m, .3); m.quad([A(-w, y1, z0), A(w, y1, z0), A(w, 12, z0), A(-w, 12, z0)], "mech", n=(0, 0, -1))
    plan = {-1: "blbbl", 1: "lbblb"}
    for i, (a, b) in enumerate(zip(zs[:-1], zs[1:])):
        s.new(m, .2); m.quad([A(-w, y0 - .12, a), A(w, y0 - .12, a), A(w, y0 - .12, b), A(-w, y0 - .12, b)], "mech", n=UP); m.quad([A(-w, y1, a), A(w, y1, a), A(w, y1, b), A(-w, y1, b)], "mech", n=(0, -1, 0)); c = (a + b) / 2
        for q in (-1, 1):
            s.slab(m, A(q * .06, y0 - .12, a + .03), A(q * 1.55, y0, c - .03), .025, "hullblack", "+y", tone=.5); s.slab(m, A(q * .06, y0 - .12, c + .03), A(q * 1.55, y0, b - .03), .025, "hullblack", "+y", tone=.35); s.trimq(m, A(q * 1.6, y0 - .04, a), A(q * 1.6, y0 - .04, b), A(q * 2.3, y0 - .04, b), A(q * 2.3, y0 - .04, a), "louvers", UP)
            s.slab(m, A(q * .75, y1 - .12, a + .35), A(q * 1.9, y1, b - .35), .03, "hull", "-y"); s.trimq(m, A(q * .7, y1 - .02, a), A(q * .7, y1 - .02, b), A(q * .1, y1 - .02, b), A(q * .1, y1 - .02, a), "cables", (0, -1, 0)); away = "-x" if q > 0 else "+x"; n = A(-q, 0, 0); u, v = a + .32, b - .32; W = lambda ya, yb, za, zb, d=.10, slot="hull": s.slab(m, A(q * w, ya, za), A(q * (w - d), yb, zb), .03, slot, away)
            if plan[q][i] == "b":
                for (lo, hi) in ((7.45, 9.10), (9.35, 11.0)):
                    x1 = q * 4.75; inner(s, m, q * w, x1, lo, hi, u, v, q, "hull"); s.slab(m, A(q * 2.72, lo, u + .08), A(q * 4.7, lo + .2, v - .08), .06, "hull", "+y", tone=.75); head = u + .12 if D.rand() < .5 else v - .72; s.slab(m, A(q * 2.95, lo + .2, head), A(q * 4.4, lo + .34, head + .6), .06, "hull", "+y", tone=.95)
                    if D.rand() < .75:   # a blanket, left as it was thrown off
                        g = np.linspace(0, 1, 7); X_, Z_ = np.meshgrid(g, g, indexing="ij"); f = D.uniform(0, 6, 4); zz = u + .5 + (v - u - 1.4) * Z_ + .15 * np.sin(5 * X_ + f[0]); H = lo + .24 + .12 * np.abs(np.sin(4 * X_ + 6 * Z_ + f[1])) + .16 * np.clip(np.sin(3 * Z_ + f[2]), 0, 1) * X_; pts = np.stack([q * (2.85 + 1.7 * X_), H, zz], -1).reshape(-1, 3); k = np.arange(49).reshape(7, 7); F = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], -1).reshape(-1, 4); s.new(m, .1 + .3 * D.rand())
                        for f_ in F: e = pts[f_]; nn = unit(np.cross(e[1] - e[0], e[3] - e[0])); g = 1 if nn[1] > 0 else -1; [m.add(e - UP * h, nn * g * w_, None, [(0, 1, 2)[::g * w_], (0, 2, 3)[::g * w_]], "mech") for h, w_ in ((0, 1), (.012, -1))]
                    s.trimq(m, A(x1 - q * .012, hi - .30, u + .3), A(x1 - q * .012, hi - .30, u + 1.5), A(x1 - q * .012, hi - .18, u + 1.5), A(x1 - q * .012, hi - .18, u + .3), "light", n) if D.rand() < .6 else None; s.slab(m, A(x1, lo + .75, c + .1), A(x1 - q * .28, lo + .82, v - .15), .015, "hull", away); [s.slab(m, A(x1 - q * .02, lo + .82, z), A(x1 - q * .2, lo + .82 + h, z + .14), .01, "mech", "+y") for z, h in zip(np.arange(c + .2, v - .4, .24), D.uniform(.1, .34, 9))]
                    if D.rand() < .6:   # a curtain on its rail, half drawn
                        e = np.arange(0, D.uniform(.8, 2.0), .13); z = (u + e) if D.rand() < .5 else (v - e); x = q * (w + .10) + .05 * (-1) ** np.arange(len(e)); s.new(m, .5)
                        for d in (-1, 1): [m.quad([A(x[k] + d * .008, lo + .05, z[k]), A(x[k + 1] + d * .008, lo + .05, z[k + 1]), A(x[k + 1] + d * .008, hi - .05, z[k + 1]), A(x[k] + d * .008, hi - .05, z[k])], "hull", n=unit(A(d, 0, 0))) for k in range(len(e) - 1)]
                    s.new(m); m.tube([A(q * (w + .10), hi - .04, u), A(q * (w + .10), hi - .04, v)], .025, 5)
                W(6.85, 7.45, a, b, .14); W(9.10, 9.35, a, b, .16); W(11.0, 11.4, a, b); W(7.45, 9.10, a, u); W(7.45, 9.10, v, b); W(9.35, 11.0, a, u); W(9.35, 11.0, v, b); s.new(m); [s.bar(m, A(q * (w - .24), 7.3 + .4 * k, u - .22), A(q * (w - .24), 7.3 + .4 * k, u + .22), .035) for k in range(1, 6)]; [m.tube([A(q * (w - .24), 7.2, u + g), A(q * (w - .24), 9.9, u + g)], .03, 5, caps=True) for g in (-.22, .22)]; s.trimq(m, A(q * (w - .145), 7.18, u), A(q * (w - .145), 7.18, v), A(q * (w - .145), 7.28, v), A(q * (w - .145), 7.28, u), "light", n)
            else:
                W(6.85, 7.3, a, b, .3); W(10.9, 11.4, a, b, .3); W(7.3, 10.9, a, u, .2); W(7.3, 10.9, v, b, .2); inner(s, m, q * w, q * 3.15, 7.3, 10.9, u, v, q, "hullblack"); k = 5; dz = (v - u) / k
                for j in range(k):
                    za, zb = u + dz * j, u + dz * (j + 1); s.slab(m, A(q * (w + .02), 7.3, zb - .02), A(q * 3.13, 10.9, zb + .02), 0, "mech", away) if j < k - 1 else None
                    for ya, yb in ((7.34, 9.7), (9.76, 10.86)):
                        g = D.rand()
                        if g < .72: s.slab(m, A(q * (w + .04), ya, za + .04), A(q * (w - .05), yb, zb - .04), .025, "hull", away, tone=.35 + .5 * D.rand()); s.trimq(m, A(q * (w - .056), yb - .42, za + .14), A(q * (w - .056), yb - .42, zb - .14), A(q * (w - .056), yb - .18, zb - .14), A(q * (w - .056), yb - .18, za + .14), "louvers", n); s.slab(m, A(q * (w - .05), (ya + yb) / 2 - .12, zb - .18), A(q * (w - .09), (ya + yb) / 2 + .12, zb - .13), .01, "mech", away)
                        else:   # swung open: dark inside, a shelf, something left behind
                            an = D.uniform(.5, 1.5); d = A(-q * np.sin(an), 0, np.cos(an)); o = A(q * w, (ya + yb) / 2, za + .04); s.new(m, .6); L_ = dz - .08; R = np.stack([d, UP, np.cross(d, UP)], 1); m.box(o + d * L_ / 2 - R[:, 2] * .02, (L_, yb - ya, .04), .01, slot="hull", R=R, bottom=True); s.slab(m, A(q * 2.56, ya + (yb - ya) * .62, za + .03), A(q * 3.12, ya + (yb - ya) * .62 + .03, zb - .03), .005, "mech", "+y", closed=True); s.slab(m, A(q * 2.7, ya + .02, za + .12), A(q * 3.0, ya + .02 + .35 * D.rand() + .12, zb - .16), .04, "mech", "+y")
        s.new(m); m.tube([A(-2.2, y1 - .22, a), A(-2.2, y1 - .22, b)], .11, 8); m.tube([A(2.25, y1 - .2, a), A(2.25, y1 - .2, b)], .08, 7)
    for i, z in enumerate(zs):
        lo, hi = (z, z + .3) if i == 0 else (z - .3, z) if i == 5 else (z - .22, z + .22)
        for q in (-1, 1):
            s.slab(m, A(q * w, y0 - .1, lo), A(q * (w - .42), y1, hi), .07, "hull", "+x" if q < 0 else "-x", tone=.62); c = [A(q * (w - .4), y1 - .85, 0), A(q * (w - 1.2), y1 - .22, 0), A(q * (w - .4), y1 - .22, 0)]; s.new(m, .6); [m.add([p + A(0, 0, zz) for p in c], (0, 0, d), None, [(0, 1, 2)], "hull") for zz, d in ((lo + .05, -1), (hi - .05, 1))]; m.quad([c[0] + A(0, 0, lo + .05), c[1] + A(0, 0, lo + .05), c[1] + A(0, 0, hi - .05), c[0] + A(0, 0, hi - .05)], "hull", n=unit(A(-q * .63, -.8, 0)), wear=.4)
        s.slab(m, A(-w + .3, y1 - .26, lo), A(w - .3, y1, hi), .06, "hull", "-y", tone=.62); s.slab(m, A(-w + .3, y0 - .11, lo + .04), A(w - .3, y0 + .03, hi - .04), .02, "mech", "+y")
    [hanging(s, m, A(x, y1 - .1, z), l, 70 + k, .028) for k, (x, z, l) in enumerate(((-1.7, 103.6, 1.3), (1.8, 108.2, 1.6), (1.95, 114.6, 1.0)))]
    for i, z in enumerate((zs[1], zs[3], zs[4])): s.lamp(f"crew{i + 1}", A((1.5, -1.5, 1.5)[i], y1 - .55, z), A((-.8, 1.2, -.6)[i], y0, z + (1.2, -1.5, 1.4)[i]), A((1.5, -1.5, 1.5)[i], y1 - .1, z), (34, 14, 30)[i], 11, 150, True, "point", r=.20)


# ---------- the bridge
ROWS, WELL, WING = [118., 121., 125., 129., 133.5, 138., 142.5, 147., 149.6], 5.8, 8.4


def level(x, z): return WING if abs(x) > 9 and z < 129 else WELL if abs(x) < 9 and 129 < z < 147 else FLOOR


def deck(s):
    """The floor in three levels: wings at the back, the main deck, a sunken middle."""
    m = s.now; f = s.lining(1).f; q = np.linspace(.5, 1, 90)
    def X(z, y): p = f(np.full(90, float(z)), q); return float(np.interp(y, p[::-1, 1], p[::-1, 0])) + .3
    for a, b in zip(ROWS[:-1], ROWS[1:]):
        c = (a + b) / 2
        for sd in (-1, 1):
            for k, (u, v) in enumerate(((0, 3), (3, 6), (6, 9), (9, None))):
                y = level(sd * (u + 1), c); xa, xb = (v, v) if v else (X(a, y), X(b, y)); s.new(m, .1); m.quad([A(sd * u, y - .1, a), A(sd * xa, y - .1, a), A(sd * xb, y - .1, b), A(sd * u, y - .1, b)], "mech", n=UP); parts = [(0., .5), (.5, 1.)] if v is None and min(xa, xb) - u > 4.5 else [(0., 1.)]
                for g, h in parts: P = [(u + (xa - u) * g, a), (u + (xa - u) * h, a), (u + (xb - u) * h, b), (u + (xb - u) * g, b)]; mid = np.mean(P, 0); o = np.array([mid + (np.array(p_) - mid) * (1 - .035 / max(1, abs(np.array(p_) - mid).min()) * 1.2) for p_ in P]) * [sd, -1]; o = o[::-1] if sd > 0 else o; s.new(m, .25 + .45 * s.T.rand()); m.prism(o, y - .1, y, .02, "hullblack" if s.T.rand() < .72 else "mech", UPR, wear=.6)
    def riser(a, b, y0, y1, n):
        a, b = A(*a), A(*b); n = A(*n); s.new(m, .3); m.quad([a + UP * (y0 - .1), b + UP * (y0 - .1), b + UP * y1, a + UP * y1], "hull", n=n); up = UP * (y1 + .004); m.quad([a + up, b + up, b + up - n * .16, a + up - n * .16], "hull", n=UP); e = n * .012; s.trimq(m, a + e + UP * (y0 + .25), b + e + UP * (y0 + .25), b + e + UP * (y1 - .4), a + e + UP * (y1 - .4), "louvers", n); s.trimq(m, a + e + UP * (y1 - .17), b + e + UP * (y1 - .17), b + e + UP * (y1 - .07), a + e + UP * (y1 - .07), "light", n)
    riser((-9, 0, 129), (9, 0, 129), WELL, FLOOR, (0, 0, 1)); riser((-9, 0, 147), (9, 0, 147), WELL, FLOOR, (0, 0, -1))
    for sd in (-1, 1):
        riser((sd * 9, 0, 129), (sd * 9, 0, 147), WELL, FLOOR, (-sd, 0, 0)); riser((sd * 9, 0, 118), (sd * 9, 0, 129), FLOOR, WING, (-sd, 0, 0)); riser((sd * 9, 0, 129), (sd * X(129, WING), 0, 129), FLOOR, WING, (0, 0, 1))
        for i in range(4): s.put(6, A(sd * 9.12, FLOOR, 131.25 + 4.5 * i), UP, turn=0, scale=(1, 1.1, 1))
        for i in range(2): s.put(6, A(sd * 9.12, WING, 122 + 4.4 * i), UP, turn=0, scale=(1, 1.08, 1))
        n_ = 2; W_ = X(129, WING) - 9.6; [s.put(6, A(sd * (9.3 + W_ * (i + .5) / n_), WING, 128.88), UP, turn=pi / 2, scale=(1, W_ / n_ / 4, 1)) for i in range(n_)]
        for z, d in ((129, 1), (147, -1)): [s.put(6, A(sd * x, FLOOR, z - d * .12), UP, turn=pi / 2, scale=(1, .8, 1)) for x in (4.0, 7.3)]
        [s.slab(m, A(sd * 9, FLOOR, 126.6 - .0), A(sd * (8.6 - .4 * k), FLOOR + 1.4 - .35 * (k + 1), 128.4), .02, "mech", "+y") for k in range(3)]
    for z, d in ((129, 1), (147, -1)): [s.slab(m, A(-1.6, WELL, z), A(1.6, FLOOR - .4 * (k + 1), z + d * .42 * (k + 1)), .02, "mech", "+y") for k in range(2)]


def bridge(s):
    """A command deck in tiers, facing one wide window: the captain above the door, a dead chart table in the middle, two rows of desks."""
    m = s.room("bridge", 314); T, D = s.T, s.D; bays = [118., 123.3, 128.6, 133.9, 139.2, 144.5, 149.6]; ks = s.lining(1); deck(s)
    for side in (1, -1):
        sk = s.lining(side)
        for i, (a, b) in enumerate(zip(bays[:-1], bays[1:])): k = (i + (side < 0)) % 2; q = ([0, .10, .24, .36, .44, .60, .74, .82, .92, 1], [0, .12, .24, .32, .48, .58, .72, .84, .92, 1])[k]; kind = (["recess", "plate", "recess", "plate", "belt", "plate", "recess", "plate", "plate"], ["plate", "recess", "plate", "plate", "recess", "plate", "belt", "recess", "plate"])[k]; s.clad(sk, b - .3, a + .3, lanes(q, kind), 3.4, 7.0, slot="hull", back=-.4, rise=.07, kits=.9, gap=.05)
        [s.sheet(sk, 149.9, 117.8, u, v, -.45) for u, v in ((0, .9), (.9, 1))]
        for z in (118., 149.6): s.sheet(sk, z + (.5 if z < 130 else 0), z - (0 if z < 130 else .5), 0, 1, -.2)
    for j, z in enumerate([118.35] + bays[1:-1] + [149.2]):
        big = 0 < j < 6; q = np.linspace(0, 1, 13); P, N = [], []
        for side in (-1, 1): p, n = s.lining(side).at(np.full(13, z), q); (P.append(p[::-1][:-1]), N.append(n[::-1][:-1])) if side < 0 else (P.append(p), N.append(n))
        P, N = np.concatenate(P), np.concatenate(N); N[12] = unit(A(0, -1, 0)); Z = A(0, 0, 1); d = 1.15 if big else .5; s.beam(m, P, N, Z, [(-.3, -.15), (d, -.15), (d, .15), (-.3, .15)], "mech"); s.beam(m, P, N, Z, [(d, -.42), (d + .22, -.36), (d + .22, .36), (d, .42)], "hull", False, .5); s.beam(m, P, N, Z, [(-.1, -.4), (.2, -.34), (.2, .34), (-.1, .4)], "hull", False, .3)
        lo, hi_ = STRIPS["light" if big and j % 2 else "bolts"]; h = .09 if big and j % 2 else .14
        for i in range(len(P) - 1): a, b = P[i] + N[i] * (d + .232), P[i + 1] + N[i + 1] * (d + .232); L_ = np.linalg.norm(b - a) / 4; s.new(m); m.quad([a - Z * h, b - Z * h, b + Z * h, a + Z * h], "trim", uv=[(0, lo + .004), (L_, lo + .004), (L_, hi_ - .004), (0, hi_ - .004)], n=unit(N[i] + N[i + 1]))
    # Overhead: a spine of boxes and cable trays, and two long light troughs.
    for a, b in zip(bays[:-1], bays[1:]):
        y = min(float(ks.f(A(z), A(0.))[0, 1]) for z in (a, b)); s.slab(m, A(-1.3, y - 1.3, a), A(1.3, y + .3, b), .12, "mech", "-y"); s.slab(m, A(-.85, y - 1.7, a + .6), A(.85, y - 1.3, b - .6), .08, "hull", "-y", tone=.3); s.put(int(D.choice([28, 2, 9, 23])), A(0, y - 1.7, (a + b) / 2), (0, -1, 0), scale=.7)
        for x, r_ in ((-2.0, .24), (2.0, .2), (2.6, .14)): s.new(m); m.tube([A(x, y - .5, a), A(x, y - .5, b)], r_, 7)
        for sd in (-1, 1): s.slab(m, A(sd * 5.4, y - 1.75, a + .5), A(sd * 6.6, y + .1, b - .5), .10, "hull", "-y", tone=.4); s.trimq(m, A(sd * 5.7, y - 1.765, a + .8), A(sd * 5.7, y - 1.765, b - .8), A(sd * 6.3, y - 1.765, b - .8), A(sd * 6.3, y - 1.765, a + .8), "louvers", (0, -1, 0))
    # The way in.
    way = (-2.5, 2.5, 7., 11.4); s.gable(m, 118., 1, way, bare=((-4.6, 4.6, 7, 12.8),)); gateway(s, m, *way, 118., 1, deep=.7)
    # The window: a deep frame, four leaning panes between heavy mullions.
    w, y0, y1 = PANE; s.gable(m, 149.4, -1, (-w, w, y0, y1), bare=((-w - 1.3, w + 1.3, y0 - 1.0, y1 + 1.3),)); zf, zb = 148.7, 150.0
    for sd in (-1, 1): s.slab(m, A(sd * w, y0 - .8, zf), A(sd * (w + .9), y1 + .9, 149.4), .12, "hull", "-z", tone=.6); s.new(m); m.quad([A(sd * w, y0, 149.35), A(sd * w, y1, 149.35), A(sd * w, y1, 150.05), A(sd * w, y0, 150.05)], "mech", n=(-sd, 0, 0)); s.trimq(m, A(sd * (w + .12), y0 + .3, zf - .012), A(sd * (w + .12), y1 - .3, zf - .012), A(sd * (w + .24), y1 - .3, zf - .012), A(sd * (w + .24), y0 + .3, zf - .012), "light", (0, 0, -1))
    for ya, yb, n in ((y0 - .8, y0, 1), (y1, y1 + .9, -1)): s.slab(m, A(-w - .02, ya, zf), A(w + .02, yb, 149.4), .12, "hull", "-z", tone=.6); s.new(m); y = y0 if n > 0 else y1; m.quad([A(-w, y, 149.35), A(w, y, 149.35), A(w, y, 150.05), A(-w, y, 150.05)], "mech", n=(0, n, 0))
    for x in (-3.2, 0, 3.2): s.slab(m, A(x - .19, y0 - .1, 149.0), A(x + .19, y1 + .1, 150.3), .06, "hull", "-z", closed=True, tone=.55); s.slab(m, A(x - .32, y0 - .1, 149.55), A(x + .32, y1 + .1, 149.85), .05, "mech", "-z", closed=True)
    s.slab(m, A(-w - .05, 13.6, 149.2), A(w + .05, 13.9, 150.2), .05, "hull", "-z", closed=True, tone=.55); s.new(m); [m.quad([A(a, y0, 150.05), A(b, y0, 150.05), A(b, y1, 150.05), A(a, y1, 150.05)], "glass", n=(0, 0, -1)) for a, b in ((-w, -3.2), (-3.2, 0), (0, 3.2), (3.2, w))]
    # The captain: a round stand between door and window, the seat, two arm desks.
    c = A(0, FLOOR, 124.4); s.new(m, .4); m.lathe([(3.0, 0), (3.0, .3), (2.5, .34), (2.5, .68), (2.05, .72), (2.05, 1.0)], 28, UPR, c, "hull", wear=.35); s.new(m, .2); m.lathe([(2.05, 1.0), (.02, 1.0)], 28, UPR, c, "hullblack"); wrap(s, m, UPR, c, (3.012, .10), (3.012, .20), 28, "light", 3); wrap(s, m, UPR, c, (2.512, .40), (2.512, .64), 28, "louvers", 2.5); chair(s, m, c + UP * 1.0, 0, 1.55)
    for sd in (-1, 1): d = A(sd * 1.32, 1.0, .75); s.new(m, .3); m.box(c + d + UP * .40, (.34, .84, .8), .05, R=np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1]], dtype=float), bottom=True); R = np.array(Euler((-.45, sd * -.35, 0)).to_matrix()); s.new(m, .5); m.box(c + d + UP * .82, (.62, .08, .72), .02, slot="hull", R=R, bottom=True); s.new(m); m.quad([c + d + UP * .82 + R @ A(a * .26, .046, b * .30) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))], "hullblack", n=R @ UP); m.quad([c + d + UP * .82 + R @ A(a, .052, b) for a, b in ((-.2, -.1), (.02, -.1), (.02, -.14), (-.2, -.14))], "lampgold", n=R @ UP)
    # The chart table: a dead glass disk, its rings and marks raised on it, a cracked rim.
    c = A(0, WELL, 135.6); s.new(m, .3); m.lathe([(1.5, 0), (1.5, .12), (1.05, .2), (.8, .62), (1.5, .80), (2.35, .86), (2.45, .92), (2.45, 1.08), (2.3, 1.12), (2.22, 1.06)], 32, UPR, c, "hull", wear=.35); s.new(m, .05); m.lathe([(2.22, 1.06), (.02, 1.06)], 32, UPR, c, "hullblack"); wrap(s, m, UPR, c, (2.462, .95), (2.462, 1.05), 32, "light", 2.4)
    for r_ in (.55, 1.0, 1.45, 1.9): s.arc(m, [(r_ - .012, 1.06), (r_ + .012, 1.06), (r_ + .012, 1.075), (r_ - .012, 1.075)][:4], r_, r_ + 4.6, 10, "hull", at=c)
    for k in range(9): a = k * .73; r0, r1 = .6 + .3 * (k % 3), 1.0 + .3 * (k % 4); s.new(m, .8); m.lathe([(.05, 0), (.05, .08), (.01, .08)], 6, UPR, pol(a, r1, 1.06, c), "lampgold" if k == 4 else "hull"); s.bar(m, pol(a, r0, 1.068, c), pol(a + .5, r1, 1.068, c), .012)
    for k in range(6): a = k * pi / 3 + .3; s.new(m, .3); m.box(pol(a, 2.75, .92, c), (.7, .10, .42), .03, slot="hull", R=np.array(Matrix.Rotation(a + pi / 2, 3, "Y")), bottom=True); s.bar(m, pol(a, 2.75, .8, c), pol(a, 2.75, 0, c), .10)
    # What hangs over it: a ring of dark screens on arms from the ceiling.
    o = A(0, 13.0, 135.6); gyro(s, m, 2.7, o, UPR, .34, .42, 10, light=True)
    for k in range(5):
        a = k * 2 * pi / 5 + .4; R = np.stack([A(np.sin(a), 0, np.cos(a)), unit(A(np.cos(a) * -.25, 1, np.sin(a) * .25)), A(0, 0, 0)], 1); R[:, 2] = np.cross(R[:, 0], R[:, 1]); e = pol(a, 2.75, -.75, o); s.new(m, .3); m.box(e, (1.7, 1.0, .10), .03, slot="hull", R=R, bottom=True); [(s.new(m), m.quad([e + R @ A(u * .76, v * .42, q * .056) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], "hullblack", n=R[:, 2] * q)) for q in (-1, 1)]
    for a in (.4, 2.5, 4.6): s.new(m); s.bar(m, pol(a, 2.7, .1, o), pol(a, 1.0, 6.2, o), .14)
    # Desks: one row on the edge of the well, one in it, and stations along the walls.
    for x, z, y, w_ in ((-7.2, 127.2, FLOOR, 2.4), (7.2, 127.2, FLOOR, 2.4), (-6.4, 131.6, WELL, 3.0), (6.4, 131.6, WELL, 3.0), (-6.3, 143.2, WELL, 2.8), (-2.6, 144.3, WELL, 2.8), (2.6, 144.3, WELL, 2.8), (6.3, 143.2, WELL, 2.8)): console(s, m, A(x, y, z), -x * .045, w_, seat=True, live=T.rand() < .7)
    for sd in (-1, 1):
        for z in (122.2, 126.2): console(s, m, A(sd * 13.6, WING, z), sd * pi / 2, 2.6, seat=True, live=z < 124)
        for z in (132.2, 136.6, 141.2): console(s, m, A(sd * (11.9 - (z - 132) * .10), FLOOR, z), sd * pi / 2, 2.8, seat=True, live=T.rand() < .5)
    [hanging(s, m, A(x, y, z), l, 80 + k, .045) for k, (x, y, z, l) in enumerate(((-4.2, 19.6, 127, 3.8), (7.5, 18.6, 134.5, 3.0), (-7.8, 18.0, 141, 3.6), (3.4, 18.6, 146, 2.0)))]; sag(m, A(-6, 18.4, 129), A(-1.2, 19.0, 134), 1.2, .06); sag(m, A(6, 17.6, 139), A(1.2, 18.2, 144), 1.0, .06)
    for k in range(5): a = D.uniform(0, 6); s.new(m, .15); q = np.linspace(0, 1, 8); m.tube(np.stack([A(-7 + 3.4 * k + .5 * np.sin(a + 5 * t), WELL + .05, 132.2 + 11 * t) for t in q]), .05, 5)
    s.lamp("bridge1", A(-3.6, 16.6, 120.6), A(.3, 8.2, 125.4), A(-3.8, 19.6, 120.2), 950, 28, 78); s.lamp("bridge2", A(4.3, 16.2, 138.6), A(-.6, 6.6, 135.2), A(4.5, 18.6, 138.9), 950, 28, 80); s.lamp("bridge3", A(-8.6, 15.8, 146.2), A(-1.5, 6.5, 140.4), A(-9.0, 17.6, 146.4), 900, 34, 88, gold=False)


# ---------- loose things
def things():
    """Twelve small things people left, each around its own middle. They drift, so every side is closed."""
    out = []
    def new(tone=.5): m = Shape(400 + len(out), True, 4.3); m.steps, m.grain, m.seal = 256, 64, True; m.part(tone); out.append(m); return m
    X_, I = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], dtype=float), np.eye(3); box = lambda m, c, d, b=.02, slot="hull", R=I: m.box(np.asarray(c, dtype=float) - R[:, 2] * d[2] / 2, d, b, slot=slot, bottom=True, R=R)
    m = new(.6); box(m, (0, 0, 0), (1.04, .74, .74), .03); [(m.part(.3), box(m, (x, 0, 0), (.09, .80, .80), .015, "mech")) for x in (-.46, .46)]; m.part(.3); box(m, (0, .39, 0), (.3, .04, .12), 0, "mech"); m.part(); box(m, (0, 0, .375), (.5, .28, .02), 0, "hullblack")   # crate
    m = new(.8); box(m, (0, 0, 0), (.50, .30, .36), .02); m.part(.4); L_ = np.array(Matrix.Rotation(.5, 3, "X")); box(m, (0, .235, .02), (.52, .05, .38), .012, "mech", L_); [(m.part(.2), box(m, (x, .02, 0), (.03, .05, .16), 0, "mech")) for x in (-.265, .265)]   # small crate, its lid sprung
    m = new(.7); m.lathe([(.01, 0), (.13, 0), (.18, .05), (.18, .62), (.12, .72), (.05, .75), (.05, .80), (.01, .80)], 12, UPR, (0, 0, 0), "hull", wear=.4); m.part(.2); m.lathe([(.18, .14), (.195, .14), (.195, .20), (.18, .20)], 12, UPR, (0, 0, 0), "mech"); m.lathe([(.18, .48), (.195, .48), (.195, .54), (.18, .54)], 12, UPR, (0, 0, 0), "mech"); m.part(.2); box(m, (0, .83, 0), (.16, .04, .05), 0, "mech")   # canister
    m = new(.35)   # wrench
    for o in ([(-.13, -.016), (.13, -.016), (.13, .016), (-.13, .016)], [(.12, -.026), (.19, -.045), (.24, -.040), (.20, -.012), (.12, .012)], [(.12, -.012), (.20, .012), (.24, .040), (.19, .045), (.12, .026)]): m.prism(o, -.010, .010, 0, "mech", I, (0, 0, 0), wear=.7); back(m, np.array(o), -.010, I, np.zeros(3), "mech")
    m.part(.35); m.lathe([(.024, -.014), (.044, -.014), (.044, .014), (.024, .014), (.024, -.014)], 10, I, (-.165, 0, 0), "mech", wear=.8)
    m = new(.75); m.lathe([(.01, -.13), (.045, -.13), (.05, -.10), (.05, .07), (.032, .11), (.026, .16), (.01, .16)], 10, I, (0, 0, 0), "hull", wear=.5); m.part(.2); m.lathe([(.009, .15), (.009, .30), (.001, .32)], 6, I, (0, 0, 0), "mech"); m.part(.2); box(m, (0, -.11, -.05), (.045, .15, .06), .008, "mech"); m.part(.6); box(m, (0, -.20, -.04), (.075, .06, .12), .01)   # drill
    m = new(.75); box(m, (0, 0, 0), (.52, .11, .50), .035); m.part(.3); box(m, (0, -.055, 0), (.44, .03, .42), 0, "mech"); [(m.part(.5), box(m, (0, .055, z), (.44, .02, .10), 0)) for z in (-.14, 0, .14)]; [(m.part(.2), box(m, (x, -.075, 0), (.05, .012, .46), 0, "mech")) for x in (-.15, .15)]   # seat cushion, its straps torn off the seat
    m = new(.2); box(m, (0, 0, 0), (.27, .018, .19), .004, "mech"); m.part(); m.quad([(-.12, .0105, -.08), (.12, .0105, -.08), (.12, .0105, .08), (-.12, .0105, .08)], "hullblack", n=UP); m.part(); m.quad([(-.10, .012, .05), (-.03, .012, .05), (-.03, .012, .056), (-.10, .012, .056)], "lampgold", n=UP); [(m.part(.6), box(m, (x, 0, 0), (.02, .028, .20), 0)) for x in (-.14, .14)]; [(m.part(.3), box(m, (x, .012, -.088), (.03, .008, .010), 0, "hull")) for x in (-.06, 0, .06)]   # tablet
    m = new(.45); D = np.random.RandomState(77); a = np.linspace(0, 2 * pi, 13); a0, a1 = np.append(D.uniform(-.62, -.50, 12), 0), np.append(D.uniform(.48, .66, 12), 0); a0[12], a1[12] = a0[0], a1[0]; ring_ = lambda r, i, z: (r * np.cos(a[i]), r * np.sin(a[i]), z)   # cut pipe
    for i in range(12):
        n = np.array([np.cos((a[i] + a[i + 1]) / 2), np.sin((a[i] + a[i + 1]) / 2), 0]); m.quad([ring_(.11, i, a0[i]), ring_(.11, i + 1, a0[i + 1]), ring_(.11, i + 1, a1[i + 1]), ring_(.11, i, a1[i])], "mech", n=n); m.quad([ring_(.095, i, a0[i]), ring_(.095, i + 1, a0[i + 1]), ring_(.095, i + 1, a1[i + 1]), ring_(.095, i, a1[i])], "hullblack", n=-n)
        for e, d in ((a0, -1), (a1, 1)): m.quad([ring_(.11, i, e[i]), ring_(.11, i + 1, e[i + 1]), ring_(.095, i + 1, e[i + 1]), ring_(.095, i, e[i])], "mech", n=(0, 0, d), wear=.9)
    m.lathe([(.11, -.06), (.15, -.06), (.15, .0), (.11, .0)], 12, I, (0, 0, .1), "mech", wear=.5)
    m = new(.7); u = np.linspace(0, 1, 7); f = lambda a, b, h: np.array([(a - .5) * 1.5, .34 * a ** 2 - .16 * a * b + h, (b - .5) * (.95 - .25 * a)])   # bent plate
    for i in range(6):
        for j in range(3):
            c = [(u[i], j / 3), (u[i + 1], j / 3), (u[i + 1], (j + 1) / 3), (u[i], (j + 1) / 3)]
            for h, g, slot in ((.022, 1, "hull"), (-.022, -1, "mech")): q = np.array([f(*x, h) for x in c]); n = unit(np.cross(q[2] - q[0], q[3] - q[1])); n = n * np.sign(n[1]) * g; m.add(q, n, None, [(0, 1, 2)[::-g], (0, 2, 3)[::-g]], slot, wear=.3)
    rim_ = [(x, 0.) for x in u] + [(1., k / 3) for k in (1, 2, 3)] + [(x, 1.) for x in u[::-1][1:]] + [(0., k / 3) for k in (2, 1, 0)]
    for p, q in zip(rim_[:-1], rim_[1:]): e = f(*p, 0) + f(*q, 0); m.quad([f(*p, -.022), f(*q, -.022), f(*q, .022), f(*p, .022)], "mech", n=unit(e / 2 - f(.5, .5, 0) * [1, 0, 1] - [0, e[1] / 2, 0]), wear=.9)
    m = new(.4); m.lathe([(.125, -.13), (.150, -.13), (.165, -.10), (.150, -.08), (.172, -.02), (.175, .05), (.150, .12), (.095, .165), (.01, .18)], 14, UPR, (0, 0, 0), "mech", wear=.5); m.part(.1); m.lathe([(.01, .14), (.10, .11), (.135, .03), (.125, -.13)], 12, UPR, (0, 0, 0), "hullblack"); m.part(.05)   # an empty helmet, dark, its visor scratched
    for i in range(6):
        p = lambda t, y, r: np.array([r * np.sin(t), y, r * np.cos(t)]); t0, t1 = -1.05 + i * .35, -.70 + i * .35; q = [p(t0, -.05, .180), p(t1, -.05, .180), p(t1, .035, .186), p(t0, .035, .186)]; w = [p(t0, .035, .186), p(t1, .035, .186), p(t1, .095, .170), p(t0, .095, .170)]; n = p((t0 + t1) / 2, 0, 1); m.quad(q, "hullblack", n=n); m.quad(w, "hullblack", n=unit(n + A(0, .4, 0)))
    [(m.part(.6), box(m, (x, -.01, 0), (.03, .10, .09), .008)) for x in (-.178, .178)]
    m = new(.25); a = np.linspace(0, 6 * pi, 34); m.tube(np.stack([(.27 + .02 * np.sin(a * 2.3)) * np.cos(a), .022 * a / pi - .06 + .012 * np.sin(a * 1.7), (.27 + .02 * np.sin(a * 2.3)) * np.sin(a)], 1), .02, 5, up=(0, 1, 0), caps=True); m.part(.7); box(m, (.27, 0, 0), (.09, .15, .06), .008)   # cable coil
    m = new(.55); a = np.linspace(0, 2 * pi, 17); m.tube(np.stack([.23 * np.cos(a), .23 * np.sin(a), a * 0], 1), .022, 6, up=(0, 0, 1)); m.part(.3); m.lathe([(.01, -.05), (.045, -.05), (.05, -.03), (.05, .03), (.04, .045), (.01, .045)], 10, I, (0, 0, 0), "mech", wear=.5); [m.tube([A(.04 * np.cos(x), .04 * np.sin(x), 0), A(.22 * np.cos(x), .22 * np.sin(x), 0)], .013, 5, up=(0, 0, 1)) for x in np.arange(5) * 2 * pi / 5]   # valve wheel
    objs = []
    for i, m in enumerate(out):
        o = m.build(f"f{i:02d}_LOD0"); w = np.array([p.area for p in o.data.polygons]); c = np.array([p.center for p in o.data.polygons]); o.data.transform(Matrix.Translation(-V((c * w[:, None]).sum(0) / w.sum()))); o.data.update(); objs.append(o)
    return objs


DRIFT = {  # where they float: box, how many, and which (more of what belongs there)
    "hangar": ((-28, 9, 3), (5, 19, 43), 18, (0, 0, 0, 1, 2, 2, 3, 4, 7, 8, 10, 11)), "hall": ((-14, 7.6, 48), (-10, 11.4, 59), 7, (1, 3, 4, 6, 7, 10, 11)), "core": ((-22, 7.8, 62), (19, 20.5, 94), 26, (0, 1, 2, 3, 4, 7, 7, 8, 8, 8, 10, 11)), "crew": ((-2.3, 7.6, 98), (2.3, 11, 117.5), 9, (1, 2, 5, 5, 6, 6, 9)), "bridge": ((-14, 7.4, 119.5), (14, 17, 148), 14, (3, 5, 5, 6, 6, 6, 9, 9, 10, 1, 2))}


def scatter(s, objs, around_):
    """About 70 copies in the free air of the rooms: a good hand's width from walls, from kit parts and from each other."""
    size = [max(v.co.length for v in o.data.vertices) for o in objs]; tree = everything(s, around_); D, put, axes = np.random.RandomState(909), [], [V(a) for a in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
    for room, (lo, hi, count, kinds) in DRIFT.items():
        n = tries = 0
        while n < count and tries < 4000:
            tries += 1; p = D.uniform(lo, hi); k = int(kinds[(n + D.randint(3)) % len(kinds)]); big = D.uniform(.92, 1.12); r_ = size[k] * big; e = V(B(p)); q = Quaternion(V(unit(D.normal(size=3))), D.uniform(0, 2 * pi)); near = tree.find_nearest(e)
            if near[3] < r_ + .15 or any(np.linalg.norm(p - a) < r_ + b + .25 for a, b in put) or any((h := tree.ray_cast(e, a))[0] is None and room != "core" and room != "hangar" or h[0] is not None and h[1].dot(a) > 1e-4 for a in axes) or room == "core" and torn(p) < 1.2 and p[0] < -20: continue
            s.kit.place(f"f{k:02d}", "loose", Matrix.LocRotScale(e, q, V((big,) * 3))); put.append((p, r_)); n += 1
        print("loose", room, n)


def everything(s, around_):
    """A search tree over all that is solid near the rooms, kit parts included."""
    from mathutils.bvhtree import BVHTree
    kits = K_.make(False); parts = {o.name.split("_")[0]: (np.array([v.co[:] for v in o.data.vertices]), [tuple(p.vertices) for p in o.data.polygons]) for o in kits}; vs, fs, c = [], [], 0
    for o in around_: M = np.array(o.matrix_world); v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; vs.append(v); fs += [tuple(c + i for i in p.vertices) for p in o.data.polygons]; c += len(v)
    old = json.load(open(os.path.join(OUT, "leviathan.json")))["sets"]
    for node, k in [(x["node"], x["m"]) for x in old] + [(n, v) for (n, _), v in s.kit.sets.items()]:
        for i in range(0, len(k), 10):
            x, y, z = k[i:i + 3]
            if not (-32 < x < 28 and 4 < y < 27 and -3 < z < 152) or node.split("_")[0] not in parts: continue
            T = Placements.TURN.inverted() @ Matrix.LocRotScale(V((x, y, z)), Quaternion((k[i + 6], *k[i + 3:i + 6])), V(k[i + 7:i + 10])) @ Placements.TURN; T = np.array(T); v, f = parts[node.split("_")[0]]; vs.append(v @ T[:3, :3].T + T[:3, 3]); fs += [tuple(c + j for j in q) for q in f]; c += len(v)
    [bpy.data.objects.remove(o, do_unlink=True) for o in kits]
    return BVHTree.FromPolygons(np.concatenate(vs).tolist(), fs)


# ---------- all together
VIEWS = {  # eye, target, vertical field of view; three.js axes
    "door": ((-14, 11, 33), (-11.8, 9.6, 50), 58), "hall": ((-12.6, 9.4, 47.6), (-11.7, 9.4, 60), 66), "core": ((-13, 9.6, 61.6), (2, 13.5, 82), 70), "core2": ((17, 16, 92), (-6, 12, 74), 66), "wound": ((10.5, 16.2, 94), (-24, 14, 74), 66), "pit": ((-9, 15.5, 90), (0, 7, 77), 62), "in": ((-46, 20, 66), (-10, 14, 78), 50), "crew": ((-.4, 9.3, 98.2), (.1, 9.0, 118), 66), "bunk": ((1.2, 9.4, 103), (-3.4, 8.8, 107), 66), "bridge": ((-1.6, 10.6, 119.6), (.4, 9.6, 149), 72), "bridge2": ((7.5, 10.5, 146), (-3, 9.5, 126), 74), "chair": ((3.4, 9.6, 129.5), (-.4, 8.8, 123), 60), "front": ((0, 12.6, 172), (0, 12.2, 150), 50), "bow": ((5, 16, 160.5), (0, 11.5, 148), 66), "loose": ((-1.2, 9.0, 0), (0, 9.0, 0), 60), "up": ((-6.5, 8.2, 66.5), (0, 19, 79), 78)}
ROOMS = {"hall": ((-13.6, 7.6, 47.4), (-10.4, 11.3, 59.8)), "core": ((-20, 7.6, 62), (20, 21, 94)), "crew": ((-2, 7.6, 98), (2, 10.9, 117)), "bridge": ((-9, 7.6, 120), (9, 17.5, 147.5))}
def by_wound(e, d):
    """Whether a ray leaves the hull through the torn hole: the point where it passes the skin is within the hole's ragged edge."""
    p = e + d * np.arange(0, 60, .1)[:, None]; z = p[:, 2]; w = (np.abs(p[:, 0]) / half(z)) ** POWER + (np.abs(p[:, 1] - MID) / np.where(p[:, 1] > MID, crown(z) - MID, low(z))) ** POWER > 1; q = p[w.argmax()]; return w.any() and q[0] < 0 and torn(q) < 1.25


OUTS = dict(wound=by_wound)


def build(s):
    hall(s); nave(s); reactor(s); crew(s); bridge(s)


WAYS = [V(w) for w in unit(np.random.RandomState(1).normal(size=(60, 3)))]


def look(objs, show, n=40000):
    """The leak check of leviathan.py from inside the rooms: backs of faces, and sky seen anywhere but through the wound or the bridge's window."""
    from mathutils.bvhtree import BVHTree
    vs, fs, own, c = [], [], [], 0
    for o in objs: M = np.array(o.matrix_world); v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; vs.append(v); fs += [tuple(c + i for i in p.vertices) for p in o.data.polygons]; own += [(o.name, i) for i in range(len(o.data.polygons))]; c += len(v)
    tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), fs); D = np.random.RandomState(8); worst = 0; clear_ = lambda w: (o := bpy.data.objects[w[0]]).data.materials[o.data.polygons[w[1]].material_index].name.startswith("glass"); ax = [V(a) for a in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
    for room, (lo, hi) in ROOMS.items():
        back = sky = count = 0; names = {}
        for e, d in zip(D.uniform(lo, hi, (n, 3)), unit(D.normal(size=(n, 3)))):
            p, g = V(B(e)), V(B(d)); near = tree.find_nearest(p); shut = sum((h := tree.ray_cast(p, a))[0] is not None and h[1].dot(a) > 0 for a in ax)
            if shut >= (2 if (p - near[0]).dot(near[1]) < 0 else 4): continue
            count += 1; at, nor, f, _ = tree.ray_cast(p, g); bad = None
            if at is None: bad = None if any(k(e, d) for k in OUTS.values()) else "SKY"; sky += bad is not None; at = p + g * 12
            elif nor.dot(g) > 1e-4 and not clear_(own[f]) and not L.thin(tree, at, g):
                if np.mean([(h := tree.ray_cast(p, w))[0] is not None and h[1].dot(w) > 0 for w in WAYS]) > .3: count -= 1; continue   # the eye is inside a stand or a ring, which the six looks above can miss: real eyes see under 6% backs, these 38% and more
                back += 1; bad = own[f]
            if bad and show:
                if bad != "SKY": o = bpy.data.objects[bad[0]]; tr = K_.TRACE.get(bad[0]); q = o.data.polygons[bad[1]]; bad = f"{bad[0]} {tr[1][tr[0][q.vertices[0]]] if tr else ''} {o.data.materials[q.material_index].name}"
                names.setdefault(bad, []).append((at.x, at.z, -at.y))
        print(f"LEAKS {room}: {count} rays, back {back / count:.3%}, sky {sky / count:.3%}", flush=True); worst = max(worst, (back + sky) / count)
        for who, h in sorted(names.items(), key=lambda x: -len(x[1]))[:show]: h = np.array(h); print(f"   {len(h):5d} {who} from {np.percentile(h, 10, 0).round(1).tolist()} to {np.percentile(h, 90, 0).round(1).tolist()}, e.g. {[x.round(1).tolist() for x in h[:: max(1, len(h) // 3)][:3]]}", flush=True)
    return worst


def free(objs, s):
    """How much room the flyer has: the least clearance along the way through, and parts of the ship itself that stick into the rooms."""
    from mathutils.bvhtree import BVHTree
    way = [A(*p) for p in ((-12, 9.5, 40), (-12, 9.5, 62.5), (-16.4, 9.8, 70), (-16.4, 9.8, 84), (-9, 10.6, 90.6), (-3, 10.3, 91.8), (0, 9.7, 93.4), (0, 9.4, 97), (0, 9.2, 119.5), (5, 9.6, 123.4), (4.0, 9.8, 129), (4.4, 9.2, 135.6), (0, 9.6, 146))]; out = [A(-8, 10, 64), A(-17, 14, 74), A(-38, 16.5, 75)]; trees = []
    for o in objs: M = np.array(o.matrix_world); v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; trees.append((o.name, BVHTree.FromPolygons(v.tolist(), [tuple(p.vertices) for p in o.data.polygons]), v))
    for path in (way, out):
        for a, b in zip(path[:-1], path[1:]): d, who, at = min(((h[3], n, tuple(p)) for t in np.linspace(0, 1, 24) for p in [a + (b - a) * t] for n, tree, _ in trees if not n.startswith("door") for h in [tree.find_nearest(V(B(p)))] if h[0] is not None)); print(f"free {a.round(1).tolist()} to {b.round(1).tolist()}: {d:.2f} m, nearest {who} at {np.round(at, 1).tolist()}")
    whole = everything(s, [o for o in objs if not o.name.startswith("door")])
    for path in (way, out): print("free with kit parts:", [round(min(whole.find_nearest(V(B(a + (b - a) * t)))[3] for t in np.linspace(0, 1, 40)), 2) for a, b in zip(path[:-1], path[1:])])
    f = Rooms().lining(1).f
    for n, _, v in trees:
        if n.split("_")[0] not in ("s0", "s1", "s2", "s3", "hangar"): continue
        x, y, z = np.abs(v[:, 0]), v[:, 2], -v[:, 1]; k = (z > 96.2) & (z < 117.8) & (x < 4.8) & (y > 7) & (y < 11.4) | (z > 118.2) & (z < 148.6) & (y > 7) & (x < .8 * half(z) - 1.7) & (y < crown(z) - 6); print("inside the rooms:", n, int(k.sum()), np.round([x[k].min(), y[k].min(), z[k].min(), x[k].max(), y[k].max(), z[k].max()], 1).tolist() if k.any() else "")


def hull():
    """The finished ship around the rooms, for shade and for looking through the holes."""
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, "leviathan.glb")); bpy.context.view_layer.update(); return [o for o in bpy.context.scene.objects if o.type == "MESH"]


if __name__ == "__main__":
    show = next((int(a[5:]) for a in ARGS if a.startswith("show=")), 0); K_.TRACE.update({"on": True} if "leaks" in ARGS else {}); fresh(); ship_ = hull(); s = Rooms(); build(s); objs = {k: m.build(f"{k}_LOD0") for k, m in s.all.items()}
    ex = []
    for i, (x0, x1, y0, y1), z in ((1, DOOR, 46.), (2, DOOR2, 96.)):
        for q, side in ((-1, "l"), (1, "r")): m = s.room(f"door{i}{side}", 320 + i, 1024); xm = (x0 + x1) / 2; leaf(m, s, q, xm, y0, y1, z + .775); o = m.build(f"door{i}{side}_LOD0"); pv = empty(f"PV_door{i}{side}", B((xm + q * 1.25, (y0 + y1) / 2, z + .775)), axis="x" if q > 0 else "-x", move="slide", open=2.48, time=1.6); hang(o, pv); objs[f"door{i}{side}"] = o; ex.append(pv)
        ex.append(empty(f"TR_door{i}", B(((x0 + x1) / 2, (y0 + y1) / 2, z + .8)), scale=14))
    for name, at, d, extra in s.lamps: ex.append(empty(f"LT_{name}", B(at), V(B(d)).to_track_quat("-Z", "Y"), **extra))
    ex += [empty("TR_hall", B((-12, 9.5, 53)), scale=8.5), empty("TR_core", B((0, 14, 78)), scale=27), empty("VL_core", B((0, 13.5, 78)), scale=(24, 18, 11.5), density=.02), empty("TR_bridge", B((0, 12, 134)), scale=20), empty("VL_bridge", B((0, 12.5, 134)), scale=(17, 15.5, 7.5), density=.02)]
    small = things(); scatter(s, small, ship_ + list(objs.values())); print("things", [tris(o) for o in small]); [setattr(o, "hide_render", True) for o in small]
    print("lamps", [(n, np.round(a, 1).tolist(), e["kind"], e["power"]) for n, a, _, e in s.lamps])
    print("rooms", {k: tris(o) for k, o in objs.items()}, sum(tris(o) for o in objs.values())); s.kit.save("leviathan-in")
    if "leaks" in ARGS: still = [o for k, o in objs.items()]; look(ship_ + still, show); L.leaks(ship_ + still, "ship with rooms", show=show); free(ship_ + still, s); sys.exit()
    if "fast" not in ARGS: every = list(objs.values()); [shade([o], 6, 48, [p for p in every if p is not o] + ship_) for o in every]; [shade([o], .5, 48) for o in small]
    export("leviathan-in", list(objs.values()) + small + ex)
    if "preview" in ARGS:
        kits = K_.make(False); [setattr(o, "hide_render", True) for o in kits]; pick = next((a[6:].split(",") for a in ARGS if a.startswith("views=")), ["core"]); old = json.load(open(os.path.join(OUT, "leviathan.json"))); [s.kit.sets.setdefault((x["node"], "old" + x["group"]), x["m"]) for x in old["sets"]]
        for (n, g), v in list(s.kit.sets.items()):
            if g == "loose": s.kit.sets[(n + "_LOD0", g)] = s.kit.sets.pop((n, g))
        for name, at, d, e in s.lamps: l = bpy.data.lights.new("in", "SPOT" if e["kind"] == "spot" else "POINT"); l.energy = e["power"] * 11; l.color = (1, .62, .25) if e["color"] == "#FFB84A" else (.5, .7, 1); l.shadow_soft_size = .2; o = bpy.data.objects.new("in", l); bpy.context.collection.objects.link(o); o.location = B(at); o.rotation_euler = V(B(d)).to_track_quat("-Z", "Y").to_euler(); setattr(l, "spot_size", math.radians(e["angle"])) if e["kind"] == "spot" else None
        if "open" in ARGS: [setattr(o, "location", o.location + V(((1 if k[-1] == "r" else -1) * 2.48, 0, 0))) for k, o in objs.items() if k.startswith("door")]
        preview("in", [(B(e), B(t), f) for e, t, f in (VIEWS[k] for k in pick)], size=(1200, 700), samples=40, sun=B(spawn_view()[1]), placements=s.kit, kit=kits + small, exposure=next((float(a[4:]) for a in ARGS if a.startswith("exp=")), .6)); [print(f"in-{i}.png is {k}") for i, k in enumerate(pick)]
