"""The Needle: two knife-thin booms holding a teardrop cockpit pod (DESIGN.md 3.2). Writes art/bake/needle.glb.
Run: Blender -b --python-exit-code 1 -P art/models/needle.py [-- look open raw 0 3]     `look` renders previews 0 and 3, `open` with everything unfolded, `mid` and `far` the lighter bodies, `raw` without baking or writing the file
The first half holds the hard-surface tools; relay.py, suitkit.py and gate.py import them from here.
How it is made: a craft is a few smooth surfaces S(u, v). Skin is laid on them as separate plates with real gaps, bevels and side walls, over a dark inner
skin. So a panel line is a real slot that light falls into, not a drawn line."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LEVEL = [0]  # 0 = every bevel, side wall and small part; 1 = the same plates, flat


# ---------- tools
class Build:
    """Collects plates and parts, then makes one mesh. Every part keeps its own points, so the baked random value differs from plate to plate."""
    def __init__(s): s.v, s.f, s.k, s.t, s.n, s.p = [], [], [], [], 0, []
    def add(s, v, f, slot, trim=None, at=None, wall=False):
        v = np.asarray(v, dtype=np.float64).reshape(-1, 3)
        if at is not None: a = np.array(at); v = v @ a[:3, :3].T + a[:3, 3]
        first = len(s.f); s.v.append(v); s.f += [tuple(int(i) + s.n for i in q) for q in f]; s.k += [slot] * len(f); s.n += len(v); s.p.append((first, len(s.f), wall))
        if trim: s.t.append((first, len(s.f), trim[0], tuple(trim[1]) if at is None else tuple(at.to_3x3() @ V(trim[1]))))
    def merge(s, o, at=None, mirror=False):
        """Adds another Build, moved by a matrix or mirrored left to right."""
        v = np.concatenate(o.v); base, first = s.n, len(s.f)
        if at is not None: a = np.array(at); v = v @ a[:3, :3].T + a[:3, 3]
        if mirror: v = v * (-1, 1, 1)
        s.v.append(v); s.f += [tuple(i + base for i in (q[::-1] if mirror else q)) for q in o.f]; s.k += o.k; s.n += len(v); s.p += [(a0 + first, a1 + first, w) for a0, a1, w in o.p]
        for a0, a1, strip, along in o.t: d = V(along) if at is None else at.to_3x3() @ V(along); s.t.append((a0 + first, a1 + first, strip, (-d.x, d.y, d.z) if mirror else tuple(d)))
        return s
    def tris(s): return sum(len(q) - 2 for q in s.f)
    def lay(s, o, small):
        """One press direction for a whole plate or small part instead of one per face. Side walls share their plate's. That saves a third of the points, and nobody sees the grain on a 3 cm edge."""
        me = o.data; n = len(me.loops); lv, co = np.empty(n, dtype=np.int32), np.empty(len(me.vertices) * 3, dtype=np.float32); me.loops.foreach_get("vertex_index", lv); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)[lv]; m = len(me.polygons); nr, ar, st, mi = np.empty(m * 3, dtype=np.float32), np.empty(m, dtype=np.float32), np.empty(m, dtype=np.int32), np.empty(m, dtype=np.int32)
        for k, a in (("normal", nr), ("area", ar), ("loop_start", st), ("material_index", mi)): me.polygons.foreach_get(k, a)
        nr = nr.reshape(-1, 3); st = np.append(st, n); d = me.uv_layers["UVMap"].data; uv = np.empty(n * 2, dtype=np.float32); d.foreach_get("uv", uv); uv = uv.reshape(-1, 2); scale = [SCALE[x.name] for x in me.materials]; names = [x.name for x in me.materials]; axis = 2
        for a, b, wall in s.p:
            if names[mi[a]] == "trim": continue
            if wall == "plain": uv[st[a]:st[b]] = .37; continue  # one point of the paint: clean, no relief
            i, j = st[a], st[b]; p = co[i:j]; size = np.sort(np.ptp(p, 0)); w = (np.abs(nr[a:b]) * ar[a:b, None]).sum(0)
            if not wall:
                axis = int(w.argmax())
                if size[1] > small and np.abs(nr[a:b, axis]).min() < .35: axis = None
            if axis is None:  # box-pressed faces: each of the six sides moves by whole tiles of its own, which no eye can tell
                f = nr[a:b]; k = np.abs(f).argmax(1); k = np.repeat(k * 2 + (np.take_along_axis(f, k[:, None], 1)[:, 0] < 0), np.diff(st[a:b + 1]))
                for g in np.unique(k): h = np.flatnonzero(k == g) + i; uv[h] -= np.round(uv[h].mean(0))
                continue
            q = (p[:, 1], p[:, 2]) if axis == 0 else (p[:, 0], p[:, 2]) if axis == 1 else (p[:, 0], p[:, 1]); t = np.stack(q, 1) / scale[mi[a]]; t = t - np.round(t.mean(0)); uv[i:j] = np.repeat(t.mean(0)[None], j - i, 0) if size[2] < small else t
        d.foreach_set("uv", uv.ravel()); me.update()
    def make(s, name, sharp=50, fine=1, small=.10):
        """The finished object: big faces shade flat, bevels carry the highlight, UVs on."""
        names = sorted(set(s.k)); me = obj("raw", np.concatenate(s.v), s.f, names, [names.index(k) for k in s.k], True); d = me.data; d.set_sharp_from_angle(angle=math.radians(sharp))
        w = me.modifiers.new("w", "WEIGHTED_NORMAL"); w.weight = 90; w.keep_sharp = True; dg = bpy.context.evaluated_depsgraph_get(); new = bpy.data.meshes.new_from_object(me.evaluated_get(dg)); new.name = name; o = bpy.data.objects.new(name, new); bpy.context.collection.objects.link(o)
        bpy.data.objects.remove(me, do_unlink=True); box_uv(o); s.lay(o, small); groups = {}
        for a, b, strip, along in s.t: groups.setdefault((strip, tuple(round(x, 3) for x in along)), []).extend(range(a, b))
        for (strip, along), faces in groups.items(): trim_uv(o, faces, strip, along)
        if fine != 1:  # paint relief drawn for a 420 m ship: on a small craft it must be smaller, or its rivets are as big as fists
            me = o.data; uv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers["UVMap"].data.foreach_get("uv", uv); mi = np.empty(len(me.polygons), dtype=np.int32); me.polygons.foreach_get("material_index", mi); tot = np.empty(len(me.polygons), dtype=np.int32); me.polygons.foreach_get("loop_total", tot)
            k = np.array([fine if m.name == "hullblack" else fine * .4 if m.name == "hull" and fine != 1 else 1 for m in me.materials], dtype=np.float32)[mi]; me.uv_layers["UVMap"].data.foreach_set("uv", uv * np.repeat(k, tot * 2)); me.update()
        return o


def curve(keys):
    """A smooth line through (x, y) keys that never overshoots them."""
    x, y = (np.array(k, dtype=float) for k in zip(*keys)); h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x) - 1):
        if d[i - 1] * d[i] > 0: a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    def f(t): t = np.clip(t, x[0], x[-1]); i = np.clip(np.searchsorted(x, t, "right") - 1, 0, len(h) - 1); s = (t - x[i]) / h[i]; return (1 + 2 * s) * (1 - s) ** 2 * y[i] + s * (1 - s) ** 2 * h[i] * m[i] + s * s * (3 - 2 * s) * y[i + 1] + s * s * (s - 1) * h[i] * m[i + 1]
    return f


class Surf:
    """A surface S(u, v) around a point `mid(u)` that lies inside it, which tells outside from inside. `nodes`: the v values where the section has corners."""
    def __init__(s, fn, mid, nodes=None, eu=.01, ev=.01): s.fn, s.mid, s.nodes, s.eu, s.ev = fn, mid, nodes, eu, ev
    def parts(s, u, v): du = (s.fn(u + s.eu, v) - s.fn(u - s.eu, v)) / (2 * s.eu); dv = (s.fn(u, v + s.ev) - s.fn(u, v - s.ev)) / (2 * s.ev); return du, dv
    def point(s, u, v, off=0):
        u, v = np.broadcast_arrays(np.asarray(u, dtype=float), np.asarray(v, dtype=float)); p = s.fn(u, v); du, dv = s.parts(u, v); n = np.cross(du, dv); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        side = np.sign(np.sum(n * (p - s.mid(u)), -1)); c = tuple(k // 2 for k in side.shape); n = n * (side[c] if side.ndim else side); return p + n * np.asarray(off)[..., None], n
    def frame(s, u, v, off=0):
        """Where a small part sits on the skin: z out of it, y along u."""
        p, n = s.point(u, v, off); y = V(s.parts(np.float64(u), np.float64(v))[0]); z = V(n); y = (y - z * y.dot(z)).normalized(); x = y.cross(z); return Matrix(((x.x, y.x, z.x, p[0]), (x.y, y.y, z.y, p[1]), (x.z, y.z, z.z, p[2]), (0, 0, 0, 1)))


def sheet(b, P, n, slot, trim=None):
    """A grid of points as faces, turned to face along `n`."""
    r, c = P.shape[:2]; i = np.arange(r * c).reshape(r, c); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); a = P.reshape(-1, 3); fn = np.cross(a[q[:, 2]] - a[q[:, 0]], a[q[:, 3]] - a[q[:, 1]]).sum(0)
    turned = np.dot(fn, np.asarray(n).reshape(-1, 3).sum(0)) < 0; b.add(a, q[:, ::-1] if turned else q, slot, trim); return turned


def plate(b, S, u0, u1, v0, v1, slot="hullblack", us=1, vs=1, gap=.003, lift=0, depth=.03, bev=.004, trim=None, wall=True):
    """One skin plate. `gap` is this plate's half of the slot around it, one number or (u0, u1, v0, v1); `us`, `vs` how often it is cut."""
    g = ((0,) * 4 if LEVEL[0] and max(gap if isinstance(gap, tuple) else (gap,)) < .015 else (gap,) * 4 if isinstance(gap, (int, float)) else gap); um, vm = (u0 + u1) / 2, (v0 + v1) / 2; lu = np.linalg.norm(S.parts(np.float64(um), np.float64(vm))[0]); la, lb = (np.linalg.norm(S.parts(np.float64(um), np.float64(v))[1]) for v in (v0 + S.ev * 2, v1 - S.ev * 2)); full = LEVEL[0] == 0
    def line(a, b, ga, gb, bb, inner): e = [a + ga, a + ga + bb[0], b - gb - bb[1], b - gb] if full else [a + ga, b - gb]; lo, hi = (e[1], e[-2]); k = [x for x in inner if lo + bb[0] * .8 < x < hi - bb[1] * .8]; return np.array(e[:len(e) // 2] + k + e[len(e) // 2:])
    U = line(u0, u1, g[0] / lu, g[1] / lu, (bev / lu, bev / lu), np.linspace(u0, u1, us + 1)[1:-1]); inner = [x for x in S.nodes if v0 < x < v1] if S.nodes is not None and vs == 1 else np.linspace(v0, v1, vs + 1)[1:-1]
    W = line(v0, v1, g[2] / la, g[3] / lb, (bev / la, bev / lb), inner); off = np.full((len(U), len(W)), float(lift))
    if full: off[0] = off[-1] = lift - bev; off[:, 0] = off[:, -1] = lift - bev
    P, n = S.point(U[:, None], W[None], off); turned = sheet(b, P, n, slot, trim)
    if full and wall:
        r, c = off.shape; ring = [(0, j) for j in range(c)] + [(i, c - 1) for i in range(1, r)] + [(r - 1, j) for j in range(c - 2, -1, -1)] + [(i, 0) for i in range(r - 2, 0, -1)]; t = np.array([P[i] for i in ring]); d = np.array([P[i] - n[i] * (depth + off[i]) for i in ring]); k = len(ring)
        f = [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]; b.add(np.concatenate([t, d]), [q if turned else q[::-1] for q in f], slot if slot != "trim" else "mech", wall=True)


def under(b, S, u0, u1, v0, v1, us, vs, off=.026, slot="mech", inward=False):
    """The dark skin beneath the plates, or with `inward` a wall seen from inside. The light version closes its gaps and leaves this out: cut coarser, it would come up through the plates."""
    if LEVEL[0] and off < .06 and not inward: return
    v = np.array([v0] + [x for x in S.nodes if v0 < x < v1] + [v1]) if S.nodes is not None and vs == 1 else np.linspace(v0, v1, vs + 1); P, n = S.point(np.linspace(u0, u1, us + 1)[:, None], v[None], np.float64(-off)); sheet(b, P, -n if inward else n, slot)


def louvers(b, S, u0, u1, v0, v1, count, deep=.05, slot="mech", vs=2, back="void"):
    """A row of slanted blades in an open bay of the skin."""
    under(b, S, u0, u1, v0, v1, 1, vs, deep + .012, back)
    if LEVEL[0]: return
    step = (u1 - u0) / count; W = np.linspace(v0, v1, vs + 1)
    for i in range(count):
        a = u0 + step * (i + .12); U = np.array([a, a + step * .12, a + step * .95, a + step * .80])[:, None]; off = np.array([-.006, -.001, -deep * .85, -deep])[:, None] * np.ones(len(W)); P, n = S.point(U, W[None], off); sheet(b, P[:3], n[:3], slot); sheet(b, P[[3, 0]], -n[:2], slot)


def box(b, size, at=Matrix(), slot="mech", bev=.004, trim=None, base=True, seated=False):
    """A block with cut edges, standing on the origin of `at` (or around it with base=False). `seated`: it lies flat on something, so it needs no underside."""
    x, y, z = (k / 2 for k in size); o = V((0, 0, z if base else 0)); at = at @ Matrix.Translation(o)
    if LEVEL[0] or bev <= 0: b.add([(i * x, j * y, k * z) for k in (-1, 1) for j in (-1, 1) for i in (-1, 1)], [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)][seated:], slot, trim, at); return
    e = min(bev, x * .45, y * .45, z * .45); pts, ids = [], {}
    for i in (-1, 1):
        for j in (-1, 1):
            for k in (-1, 1):
                for a, p in enumerate(((x, y - e, z - e), (x - e, y, z - e), (x - e, y - e, z))): ids[i, j, k, a] = len(pts); pts.append((p[0] * i, p[1] * j, p[2] * k))
    f = []
    for s in (-1, 1):
        f.append([ids[s, j, k, 0] for j, k in ((-1, -1), (1, -1), (1, 1), (-1, 1))][::s]); f.append([ids[i, s, k, 1] for i, k in ((-1, -1), (-1, 1), (1, 1), (1, -1))][::s]); f.append([ids[i, j, s, 2] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))][::s])
        for t in (-1, 1): f += [[ids[s, t, -1, 0], ids[s, t, -1, 1], ids[s, t, 1, 1], ids[s, t, 1, 0]][::s * t], [ids[s, -1, t, 0], ids[s, 1, t, 0], ids[s, 1, t, 2], ids[s, -1, t, 2]][::s * t], [ids[-1, s, t, 1], ids[-1, s, t, 2], ids[1, s, t, 2], ids[1, s, t, 1]][::s * t]]
        for j in (-1, 1): f += [[ids[s, j, k, 0], ids[s, j, k, 1], ids[s, j, k, 2]][::s * j * k] for k in (-1, 1)]
    if seated: pts = [(x_, y_, -z if z_ < 0 else z_) for x_, y_, z_ in pts]; f = [q for q in f if any(pts[i][2] > 0 for i in q)]
    b.add(pts, f, slot, trim, at)


def lathe(b, prof, seg=16, at=Matrix(), slot="mech", arc=1.0, trim=None, wall=False):
    """A turned part around local z from (radius, height) points, going up along its outside."""
    seg = seg if not LEVEL[0] else max(6, seg // 2); closed = arc >= 1; n = seg if closed else seg + 1; a = np.arange(n) * 2 * pi * arc / seg; P = np.array([[(r * math.cos(t), r * math.sin(t), z) for t in a] for r, z in prof]).reshape(-1, 3); f = []
    for i in range(len(prof) - 1):
        for j in range(seg):
            k = (j + 1) % n; q = [i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j]
            if prof[i][0] < 1e-6: q = [q[0], q[2], q[3]]
            elif prof[i + 1][0] < 1e-6: q = q[:3]
            f.append(q)
    b.add(P, f, slot, trim, at, wall)


def aim(p, d, up=(0, 0, 1)):
    """A matrix at p whose z runs along d."""
    z = V(d).normalized(); u = V(up); u = u if abs(z.dot(u)) < .95 else V((0, 1, 0)); x = u.cross(z).normalized(); y = z.cross(x); return Matrix(((x.x, y.x, z.x, p[0]), (x.y, y.y, z.y, p[1]), (x.z, y.z, z.z, p[2]), (0, 0, 0, 1)))


def rod(b, p, q, r, seg=8, slot="mech", r2=None, bev=0, caps=True):
    """A straight bar from p to q."""
    L = (V(q) - V(p)).length; r2 = r if r2 is None else r2; prof = [(r, 0), (r2, L)] if not bev else [(r - bev, 0), (r, bev), (r2, L - bev), (r2 - bev, L)]
    if caps: prof = [(0, 0)] + prof + [(0, L)]
    lathe(b, prof, seg, aim(p, V(q) - V(p)), slot)


def spline(pts, n=6):
    """Rounded path through points (Catmull-Rom)."""
    q = [np.array(p, dtype=float) for p in pts]; q = [2 * q[0] - q[1]] + q + [2 * q[-1] - q[-2]]; out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        for k in range(n): t = k / n; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [q[-2]])


def tube(b, pts, r, seg=6, slot="mech", trim=None):
    """A pipe or cable along a path."""
    pts = [V(p) for p in pts]; seg = seg if not LEVEL[0] else 4; rings = []; t = (pts[1] - pts[0]).normalized(); x = t.orthogonal().normalized()
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); x = (x - t * x.dot(t)).normalized(); y = t.cross(x); rings.append([p + (x * math.cos(a) + y * math.sin(a)) * r for a in (2 * pi * k / seg for k in range(seg))])
    f = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(pts) - 1) for j in range(seg)]; b.add([p for r_ in rings for p in r_], f + [tuple(range(seg))[::-1], tuple(range((len(pts) - 1) * seg, len(pts) * seg))], slot, trim)


def slab(b, outline, thick, at=Matrix(), slot="mech", bev=.004, seated=False):
    """A flat outline (counterclockwise, seen from its front) made thick, front edges cut."""
    p = [V((*q, 0)) for q in outline]; n = len(p); inner = []
    for i in range(n): a, c, d = p[i - 1], p[i], p[(i + 1) % n]; e, f = (c - a).normalized(), (d - c).normalized(); m = V((-e.y - f.y, e.x + f.x, 0)); m = m.normalized() / max(.35, m.normalized().dot(V((-e.y, e.x, 0)))); inner.append(c + m * bev)
    v = [(q.x, q.y, 0) for q in p] + [(q.x, q.y, thick - bev) for q in p] + [(q.x, q.y, thick) for q in inner]; f = [tuple(range(n))[::-1], tuple(range(2 * n, 3 * n))][seated:]
    for i in range(n): j = (i + 1) % n; f += [(i, j, j + n, i + n), (i + n, j + n, j + 2 * n, i + 2 * n)]
    b.add(v, f, slot, None, at)


def hinge(b, at, length=.16, r=.011, slot="mech"):
    """Three knuckles and two leaves, along local y."""
    if LEVEL[0]: return
    for i in range(3): a = -length / 2 + length * i / 3 + .002; rod(b, at @ V((0, a, r * .6)), at @ V((0, a + length / 3 - .004, r * .6)), r, 6, slot)
    for s in (-1, 1): box(b, (.034, length * .8, .005), at @ Matrix.Translation((s * .024, 0, 0)), slot, 0)


def latch(b, at, slot="mech"):
    """A flush catch: a small plate with a bar across it."""
    if LEVEL[0]: return
    box(b, (.045, .075, .004), at, slot, 0); box(b, (.014, .052, .009), at, "hull", .002)


def airfoil(v):
    """Thin wing section. v 0..1 runs from the trailing edge over the top to the nose (.5) and back below. Returns (chord 0..1, thickness -1..1)."""
    x = (1 + np.cos(2 * pi * v)) / 2; t = 2.6 * (.2969 * np.sqrt(np.maximum(x, 0)) - .126 * x - .3516 * x ** 2 + .2843 * x ** 3 - .1015 * x ** 4) / .26; t = np.maximum(t, .035); return x, np.where(v % 1 <= .5, t, -t)


def wing(le, chord, thick, up=lambda u: np.stack([u * 0, u * 0, u * 0 + 1], -1)):
    """A blade: leading edge point, chord (toward +Y) and half thickness as functions of u."""
    def fn(u, v): x, t = airfoil(v); p = le(u) + up(u) * (t * thick(u))[..., None]; p[..., 1] += x * chord(u); return p
    def mid(u): p = le(u).copy(); p[..., 1] += .35 * chord(u); return p
    return Surf(fn, mid, None, .01, .004)


def dress_wing(b, S, u0, u1, cuts, flap=None, edge="hull", nose=(.40, .60), us=2):
    """Plates over a blade: a bone nose strip, skins above and below, and a hinged flap between the two u values of each `flap`."""
    under(b, S, u0, u1, .02, .98, max(3, us * len(cuts)), 8, .007); a, z = nose
    seams = [u0, *cuts, u1]
    for i in range(len(seams) - 1):
        p, q = seams[i], seams[i + 1]; f = next((f for f in flap or () if f[0] <= (p + q) / 2 <= f[1]), None); h = .165 if f else .012
        plate(b, S, p, q, a, z, edge, us, 6, .003, .001, .010, .003); plate(b, S, p, q, h, a, "hullblack", us, 3, .003, 0, .008, .003); plate(b, S, p, q, z, 1 - h, "hullblack", us, 3, .003, 0, .008, .003)
        if f: plate(b, S, p, q, .012, h, "hullblack", us, 2, (.006, .006, .003, .007), 0, .006, .003); plate(b, S, p, q, 1 - h, .988, "hullblack", us, 2, (.006, .006, .007, .003), 0, .006, .003)
    P, n = S.point(np.linspace(u0, u1, us * 4 + 1)[:, None], np.array([.012, .0121, .988])[None]); e = P[:, [0, 2]]; sheet(b, e, np.array([[0, 1., 0]]), "mech")


def settle(objs, steps=20, grain=512):
    """Makes the baked shade small to download: corners that meet at one point with one normal get one value, in a few steps. The bake's noise otherwise splits every point."""
    for o in objs:
        me = o.data; n = len(me.loops); vi = np.empty(n, dtype=np.int64); me.loops.foreach_get("vertex_index", vi); nr = np.empty(n * 3, dtype=np.float32); me.corner_normals.foreach_get("vector", nr); c = me.color_attributes["Col"]; col = np.empty(n * 4, dtype=np.float32); c.data.foreach_get("color", col); col = col.reshape(-1, 4)
        q = np.round(nr.reshape(-1, 3) * 12).astype(np.int64) + 20; _, inv, cnt = np.unique(vi * 1000000 + q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2], return_inverse=True, return_counts=True)
        for k in (0, 1): col[:, k] = np.round((np.bincount(inv, col[:, k]) / cnt)[inv] * steps) / steps
        c.data.foreach_set("color", col.ravel()); uv = me.uv_layers["UVMap"].data; t = np.empty(n * 2, dtype=np.float32); uv.foreach_get("uv", t); uv.foreach_set("uv", np.round(t * grain) / grain); me.update()


# ---------- the craft. x right, y back, z up; nose at y = -9.5
BX = 2.7  # boom center line, so that the outer blades end 9 m apart
# Half of the boom section, top to keel, for full width: a knife with a hard chine. Every corner is cut in two so light rolls over it.
CORNERS = [(0, .60), (.13, .60), (.42, .37), (.55, .05), (.40, -.40), (.055, -1.0), (0, -1.0)]
def section_nodes(cut=.022):
    out = [V((0, .60))]
    for i in range(1, 6):
        p, a, c = (V(CORNERS[k]) for k in (i, i - 1, i + 1)); r = cut * (2.6 if i == 4 else 1); out += [p + (a - p).normalized() * min(r, (a - p).length * .4), p + (c - p).normalized() * min(r, (c - p).length * .4)]
    return np.array(out + [V((0, -1.0))])
NODE = section_nodes()  # 0 top middle, 1 2 deck edge, 3 4 shoulder, 5 6 chine, 7 8 flank bend, 9 10 keel edge, 11 keel middle
NV = len(NODE) - 1
bw = curve([(-9.05, .035), (-8.6, .12), (-7, .42), (-5, .76), (-3.2, 1), (3.2, 1), (6, .97), (8.6, .84), (9.6, .8)])
bh = curve([(-9.05, .05), (-8.6, .13), (-7, .40), (-5, .74), (-3.2, 1), (3.2, 1), (6, .98), (8.6, .90), (9.6, .86)])
bk = curve([(-9.05, .03), (-8.6, .09), (-7, .33), (-5, .68), (-3.2, 1), (3.2, 1), (6, .98), (8.6, .80), (9.6, .74)])
SLEEVE = (3.15, 8.55)
FINE = 3  # black skin relief at a third of its size: 2.7 m a tile, so 1 cm lines and sharp pixels at 2 m. The narrow bone edges stay calmer


def boom_fn(grow=0):
    """Boom skin. u = y; v = section node, positive on the outer side, negative on the inner, going on around the keel past the last node."""
    def fn(u, v):
        w = (v + NV) % (2 * NV) - NV; s = np.where(w < 0, -1, 1); a = np.abs(w); i = np.clip(a.astype(int), 0, NV - 1); t = (a - i)[..., None]; p = NODE[i] * (1 - t) + NODE[i + 1] * t; x = p[..., 0] * bw(u); z = p[..., 1]; z = np.where(z > 0, z * bh(u), z * bk(u))
        if grow: k = 1 + grow; x = x * (k + .06); z = z * k
        return np.stack([BX + s * x, u + 0 * v, z], -1)
    return Surf(fn, lambda u: np.stack([u * 0 + BX, u, u * 0 - .02], -1), np.arange(-NV, 2 * NV + 1), .02, .03)
BOOM, COWL = boom_fn(), boom_fn(.085)


def boom(b):
    S = BOOM; full = LEVEL[0] == 0
    # The inner skin stops at the edges of the radiator bay, the pipe bay and the vents: one piece would close them.
    for u0, u1, v0, v1, n in ((-8.6, -2.9, -NV, NV, 6), (-2.9, 2.75, -6.9, 6.9, 6), (-2.9, 2.75, 8.62, NV, 6), (-2.9, 2.75, -NV, -8.35, 6), (-2.9, -1.2, -8.35, -6.9, 2), (.95, 1.9, -8.35, -6.9, 1), (2.6, 2.75, 6.9, 8.62, 1), (2.75, 3.6, -NV, NV, 1)): under(b, S, u0, u1, v0, v1, n, 1)
    # nose: bone tip, probe, collar
    plate(b, S, -9.05, -8.35, 0, NV, "hull", 2, 1, (.001, .003, 0, 0)); plate(b, S, -9.05, -8.35, -NV, 0, "hull", 2, 1, (.001, .003, 0, 0)); rod(b, (BX, -9.5, -.005), (BX, -9.0, -.005), .006, 8, "mech", .018)
    if full: rod(b, (BX, -9.26, -.005), (BX, -9.22, -.005), .020, 10, "hull", bev=.004); [rod(b, (BX + s * .05, -8.95, .0), (BX + s * .075, -9.16, .01), .003, 5) for s in (-1, 1)]
    # deck and upper shoulder: long quiet plates
    for a, z in ((-8.35, -6.4), (-6.4, -4.1), (-4.1, -1.7), (-1.7, .55), (.55, SLEEVE[0] + .15)): plate(b, S, a, z, -2.5, 2.5, "hullblack", 3)
    line = .5 * .55  # the gold line lies on the outer upper flank, seen from above and from the side
    for a, z in ((-8.35, -5.3), (-5.3, -2.9), (-2.9, .1), (.1, SLEEVE[0] + .15)): plate(b, S, a, z, 2.5, 4 + line, "hullblack", 3, 1, (.003, .003, .003, .020)); plate(b, S, a, z, 4 + line, 6.6, "hullblack", 3, 1, (.003, .003, .020, .003))
    P, n = S.point(np.linspace(-8.35, SLEEVE[0] + .1, 13)[:, None], np.array([4 + line - .075, 4 + line + .075])[None], np.float64(-.007)); sheet(b, P, n, "lampgold")
    for a, z in ((-8.35, -6.0), (-6.0, -3.6), (-3.6, -.9), (-.9, 1.5), (1.5, SLEEVE[0] + .15)): plate(b, S, a, z, -6.6, -2.5, "hullblack", 3)
    # keel: a bone edge along the front, dark further back
    for a, z, s in ((-8.35, -5.6, "hull"), (-5.6, -2.95, "hull"), (-2.95, -.3, "hullblack"), (-.3, 2.6, "hullblack"), (2.6, SLEEVE[0] + .15, "hullblack")): plate(b, S, a, z, 8.6, 2 * NV - 8.6, s, 3)
    # lower flanks in front of the radiators
    for s in (1, -1):
        for a, z in ((-8.35, -6.7), (-6.7, -4.9), (-4.9, -2.95)): plate(b, S, a, z, *sorted((s * 6.6, s * 8.6)), "hullblack", 3)
    # inner lower flank: an equipment row with vents, one open bay of pipes
    for a, z in ((-2.95, -1.2), (.95, 1.9), (2.75, SLEEVE[0] + .15)): plate(b, S, a, z, -8.6, -6.6, "hullblack", 2)
    louvers(b, S, 1.9, 2.75, -8.25, -6.95, 13); plate(b, S, 1.9, 2.75, -6.95, -6.6, "hullblack"); plate(b, S, 1.9, 2.75, -8.6, -8.25, "hullblack")
    pipes_bay(b, S, -1.2, .95, -8.3, -6.95); plate(b, S, -1.2, .95, -6.95, -6.6, "hullblack", 2); plate(b, S, -1.2, .95, -8.6, -8.3, "hullblack", 2)
    # outer lower flank: the radiator bay. The blades themselves hang on a pivot
    plate(b, S, 2.62, SLEEVE[0] + .15, 6.6, 8.6, "hullblack"); bay(b, S)
    if full:
        for y, v in ((-7.6, 2.52), (-4.9, 2.52), (-2.2, 2.52), (-.4, 2.52), (2.2, 2.52), (-6.9, -4.6), (-4.4, -4.6), (-1.9, -4.6), (.6, -4.6)): latch(b, S.frame(y, v + .35 * np.sign(v)))
        for y in (-7.9, -5.9, -3.4): hinge(b, S.frame(y, 6.6)); hinge(b, S.frame(y, -6.6))
        jets(b, S, -6.1, 7.2); jets(b, S, -6.1, -7.2)
        for i, y in enumerate((-5.75, -5.55, -5.35)): t = S.frame(y, 0); slab(b, [(-.004, -.07), (.004, -.07), (.003, .06), (-.003, .06)], .10 - .018 * i, t, "mech", .001)
        t = S.frame(-3.35, 0); slab(b, [(-.05, -.24), (.05, -.24), (.036, .26), (0, .33), (-.036, .26)], .012, t, "hullblack", .006); box(b, (.018, .30, .005), t @ Matrix.Translation((0, 0, .012)), "glass", .002)  # a flush sensor strip
    sleeve(b); nozzle(b)


def jets(b, S, u, v):
    """A small steering cluster: four throats in a dark plate."""
    t = S.frame(u, v); box(b, (.15, .34, .010), t, "mech", .004)
    for i in range(4): lathe(b, [(.030, .008), (.033, .018), (.024, .020), (.012, -.004), (0, -.004)], 10, t @ Matrix.Translation((0, -.12 + .08 * i, .001)), "hull" if i % 3 else "mech")


def pipes_bay(b, S, u0, u1, v0, v1):
    """An uncovered service bay: pipes, clamps and two boxes under the skin line."""
    under(b, S, u0, u1, v0, v1, 2, 2, .085, "mech")
    if LEVEL[0]: return
    for k, r in ((.14, .016), (.30, .010), (.40, .010), (.62, .022), (.84, .013)):
        v = v0 + (v1 - v0) * k; us = np.linspace(u0 + .01, u1 - .01, 9); wob = .05 * np.sin(us * 5 + k * 20) * (r < .012); P, _ = S.point(us, v + wob, np.float64(-.062 + r)); tube(b, P, r, 6, "mech" if r != .010 else "hull")
    for u in np.linspace(u0 + .2, u1 - .2, 5):
        P, n = S.point(np.array([u - .012, u + .012])[:, None], np.linspace(v0, v1, 4)[None], np.float64(-.018)); sheet(b, P, n, "mech"); P2, _ = S.point(np.array([u - .012, u + .012])[:, None], np.linspace(v0, v1, 4)[None], np.float64(-.07)); [sheet(b, np.stack([P[i], P2[i]]), np.array([[0, d, 0]]), "mech") for i, d in ((0, -1), (1, 1))]
    vm = v0 + (v1 - v0) * .72; box(b, (.24, .30, .055), S.frame(u0 + .55, vm, -.08), "mech", .008); box(b, (.20, .22, .062), S.frame(u1 - .62, vm, -.08), "hullblack", .008)


RAD = (-2.9, 2.6, 6.95, 8.6)  # the radiator bay: y from, to, section from, to
def bay(b, S):
    y0, y1, v0, v1 = RAD; plate(b, S, -2.95, 2.62, 6.6, v0, "hullblack", 3); under(b, S, y0, y1, v0, v1, 3, 3, .10, "mech")
    P, n = S.point(np.array([y0, y1])[:, None], np.array([v0 + .12, v0 + .42])[None], np.float64(-.094)); sheet(b, P, n, "trim", ("pipes", (0, 1, 0)))
    if LEVEL[0]: return
    for i in range(3): plate(b, blade(i, True), 0, 1, v0, v1, "hullblack", 1, 1, (.002, .002, .003, .003), 0, .09, .004)
    for y in (y0 + .02, y1 - .02): P, n = S.point(np.array([y - .018, y + .018])[:, None], np.linspace(v0, v1, 4)[None], np.float64(-.030)); sheet(b, P, n, "mech")
    for k in (.45, .62, .80): v = v0 + (v1 - v0) * k; P, _ = S.point(np.linspace(y0 + .02, y1 - .02, 8), v, np.float64(-.088)); tube(b, P, .013, 6, "mech")  # low enough for the ribs of a closed blade


def blade(i, filler=False):
    """The skin under radiator blade i, as a surface of its own: u 0..1 across a blade that narrows toward its tip, or the fixed wedge after it."""
    y0, y1, v0, v1 = RAD; L = (y1 - y0) / 4
    def fn(u, v):
        t = np.clip((v - v0) / (v1 - v0), -.05, 1.05); a, z = y0 + L * i + .02 + .10 * t, y0 + L * (i + 1) - .02 - .30 * t
        if filler: a, z = z, a + L
        return BOOM.fn(a + (z - a) * u, v)
    y = y0 + L * (i + (1 if filler else .5)); return Surf(fn, lambda u: np.stack([u * 0 + BX, u * 0 + y, u * 0 - .02], -1), BOOM.nodes, .02, .03)


def radiators():
    """Four blades in their closed place: skin outside, cooling ribs inside."""
    b = Build(); y0, y1, v0, v1 = RAD
    for i in range(4):
        S = blade(i); plate(b, S, 0, 1, v0, v1, "hullblack", 1, 1, (.006, .006, .010, .008), 0, .022, .004); W = np.array([v0 + .03, 7, 8, v1 - .02]); P, n = S.point(np.array([.01, .99])[:, None], W[None], np.float64(-.022)); sheet(b, P, -n, "trim", ("louvers", (0, 1, 0)))
        if LEVEL[0]: continue
        for y in np.linspace(.10, .90, 9): Q, _ = S.point(np.array([[y]]), W[None] * [1, 1, 1, .995], np.float64(-.022)); R, _ = S.point(np.array([[y]]), W[None] * [1.012, 1, 1, .985], np.float64(-.036)); q = np.concatenate([Q, R]); sheet(b, q + (0, .003, 0), np.array([[0, 1., 0]]), "mech"); sheet(b, q - (0, .003, 0), np.array([[0, -1., 0]]), "mech")
        P, _ = S.point(np.linspace(.05, .95, 3), v0 + .16, np.float64(-.036)); tube(b, P, .012, 6, "mech")
        for y in (.2, .8): hinge(b, S.frame(y, v0 + .01), .15, .012)
        latch(b, S.frame(.5, v1 - .12, -.001))
    return b


def sleeve(b):
    """The engine cowl: a second skin around the boom. Its open front edge is the intake."""
    S, (y0, y1) = COWL, SLEEVE; full = LEVEL[0] == 0; f = boom_fn(.060); under(b, S, y0 + .25, y1, -NV, NV, 6, 1)
    # intake: bone lip, dark throat with splitter vanes
    for v0, v1 in ((-8.6, -2.5), (-2.5, 2.5), (2.5, 8.6), (8.6, 2 * NV - 8.6)): plate(b, S, y0, y0 + .30, v0, v1, "hull", 1, 1, (0, .003, .002, .002), .004, .012, .007)
    under(b, f, y0 + .004, y0 + .95, -NV, NV, 2, 1, .0, "mech", inward=True)
    P, n = S.point(np.array([[y0 + .95]]), np.arange(-NV, NV + 1.)[None], np.float64(-.01)); Q, _ = BOOM.point(np.array([[y0 + .95]]), np.arange(-NV, NV + 1.)[None], np.float64(-.02)); sheet(b, np.concatenate([P, Q]), np.array([[0, -1., 0]]), "void"); under(b, BOOM, y0 - .02, y0 + .95, -NV, NV, 1, 1, .002, "mech")
    if full:
        for v in np.arange(-10.5, 11, .75): A, _ = f.point(np.array([y0 + .10, y0 + .5]), v, np.float64(0)); B, n = BOOM.point(np.array([y0 + .16, y0 + .5]), v, np.float64(-.004)); d = np.cross(n[0], (0, 1, 0)); q = np.stack([A, B]); sheet(b, q + d * .004, d[None], "hull"); sheet(b, q - d * .004, -d[None], "hull")
    # skin
    rows = [(-2.5, 2.5, (4.7, 6.1, 7.6)), (2.5, 6.6, (5.0, 7.3)), (6.6, 8.6, (4.3, 6.6)), (8.6, 2 * NV - 8.6, (5.6,)), (-6.6, -2.5, (4.4, 6.9)), (-8.6, -6.6, (5.2, 7.0))]
    for v0, v1, cuts in rows:
        s = [y0 + .30, *cuts, y1]
        for i in range(len(s) - 1):
            a, z = s[i], s[i + 1]; vent = (v0, i) in ((6.6, 1), (-8.6, 1), (2.5, 0))
            if vent and v0 != 2.5: m = (v1 - v0) * .17; louvers(b, S, a + .16, z - .16, v0 + m, v1 - m, 22); plate(b, S, a, z, v0, v0 + m, "hullblack", 2); plate(b, S, a, z, v1 - m, v1, "hullblack", 2); plate(b, S, a, a + .16, v0 + m, v1 - m, "hullblack"); plate(b, S, z - .16, z, v0 + m, v1 - m, "hullblack")
            else: plate(b, S, a, z, v0, v1, "hullblack", 2)
    P, n = S.point(np.linspace(y0 + .32, y1 - .02, 5)[:, None], np.array([4.2, 4.35])[None], np.float64(.0025)); sheet(b, P, n, "lampgold")
    if full:
        for y, v in ((4.0, 2.9), (5.6, 2.9), (6.8, 2.9), (4.0, -2.9), (5.7, -2.9), (7.9, -2.9), (4.9, 7.9), (7.8, 7.9)): latch(b, S.frame(y, v))
        for y in (3.9, 5.9, 7.6): hinge(b, S.frame(y, 6.6), .2, .013)
        for s in (-1, 1):  # drain masts under the engine
            t = S.frame(6.2 + s * .5, NV); slab(b, [(-.007, -.10), (.007, -.10), (.004, .09), (-.004, .09)], .13, t, "mech", .002)


def slit(u, v, grow=0):
    """The nozzle's shape at section node v: a slot 0.5 wide and 1.2 high around z = -.14."""
    w = (v + NV) % (2 * NV) - NV; s = np.where(w < 0, -1, 1); a = np.abs(w); k = np.array([(0, .60), (.15, .60), (.19, .595), (.245, .54), (.25, .50), (.25, .10), (.25, .05), (.25, -.30), (.25, -.36), (.20, -.59), (.15, -.60), (0, -.60)]); i = np.clip(a.astype(int), 0, NV - 1); t = (a - i)[..., None]; p = k[i] * (1 - t) + k[i + 1] * t
    return np.stack([BX + s * p[..., 0] * (1 + grow * 2), u + 0 * v, -.14 + p[..., 1] * (1 + grow)], -1)


def nozzle(b):
    y0 = SLEEVE[1]; full = LEVEL[0] == 0
    def shell(a, z, p0, p1, power=1.3):
        def fn(u, v): t = np.clip((u - a) / (z - a), 0, 1) ** power; t = p0 + (p1 - p0) * t; return COWL.fn(np.minimum(u, y0 + .02) * 0 + y0, v) * (1 - t[..., None]) * (1, 0, 1) + slit(u, v, .09) * t[..., None] * (1, 0, 1) + np.stack([u * 0, u + 0 * v, u * 0], -1)
        return Surf(fn, lambda u: np.stack([u * 0 + BX, u, u * 0 - .14], -1), np.arange(-NV, 2 * NV + 1), .01, .03)
    A, B = shell(y0, 9.18, .04, .72), shell(8.9, 9.44, .60, 1.0)
    under(b, A, y0 - .05, 9.1, -NV, NV, 3, 1, .03)
    cuts = [-8.6, -6.6, -4.5, -2.5, 0, 2.5, 4.5, 6.6, 8.6, NV, 2 * NV - 8.6]
    for i in range(len(cuts) - 1): plate(b, A, y0, 9.18, cuts[i], cuts[i + 1], "hullblack", 3, 1, (.012, 0, .006, .006), 0, .022, .004)
    cuts = [-NV, -7.5, -5.5, -3.5, -1.2, 1.2, 3.5, 5.5, 7.5, NV]
    for i in range(len(cuts) - 1): plate(b, B, 9.0, 9.44, cuts[i], cuts[i + 1], "mech", 2, 1, (0, 0, .004, .004), 0, .018, .004)
    under(b, B, 8.9, 9.43, -NV, NV, 2, 1, .016)
    # throat: stepped liner, vanes, and the dark burner behind
    v = np.arange(-NV, NV + 1.); rings = [(9.44, .055), (9.50, .02), (9.49, 0), (9.30, -.03), (9.29, -.10), (8.98, -.12), (8.97, -.20), (8.62, -.22)]; R = [slit(np.full_like(v, y), v, g) for y, g in rings]
    for i in range(len(R) - 1):
        p = np.stack(R[i:i + 2]); c = np.array([BX, 0, -.14]); d = (c - p) * (1, 0, 1); n = d if i > 1 else -d; n = n + (0, 1e-3 if abs(rings[i][0] - rings[i + 1][0]) > .02 else 9, 0); sheet(b, p, n, "hull" if i in (0, 1) else "mech")
    c = slit(np.full_like(v, 8.62), v, -.22); b.add(np.concatenate([c[:-1], [[BX, 8.62, -.14]]]), [(i, (i + 1) % (len(v) - 1), len(v) - 1) for i in range(len(v) - 1)][::1], "void")
    for x in (-.10, .10): box(b, (.028, .05, .92), Matrix.Translation((BX + x, 8.66, -.60)), "lampice", 0)  # two thin burners, not a glowing wall
    if full:
        for i in range(6): box(b, (.40, .05, .05), Matrix.Translation((BX, 8.68, -.62 + .175 * i)), "mech", .01)
        for i in range(9): z = -.62 + .96 * i / 8; slab(b, [(-.215, 0), (.215, 0), (.215, .26), (-.215, .20)], .010, Matrix.Translation((BX, 8.98 + .02 * (i % 2), z)) @ Matrix.Rotation(math.radians(4 - i), 4, "X"), "mech", .003)
        for s in (-1, 1): rod(b, (BX + s * .13, 9.05, -.66), (BX + s * .13, 9.05, .38), .010, 6)
        for v_ in (-5.5, -3.5, 3.5, 5.5): t = A.frame(8.72, v_, .0); box(b, (.05, .16, .022), t, "mech", .005); P, _ = A.point(np.array([8.78, 8.9, 9.02]), v_, np.float64(.018)); tube(b, P, .009, 6, "hull")


# ---------- pod
pf = curve([(-3.5, .015), (-3.35, .15), (-3.1, .33), (-2.75, .55), (-2.2, .81), (-1.55, .975), (-1.2, 1), (-.6, .98), (.1, .895), (1, .70), (1.65, .53), (2.4, .29), (2.9, .10), (3, .05)])
pu = curve([(-3.5, .012), (-3.1, .24), (-2.75, .42), (-2.2, .72), (-1.55, .955), (-1.0, 1), (-.6, .99), (.1, .90), (1, .68), (1.65, .50), (2.4, .27), (2.9, .10), (3, .05)])
pc = curve([(-3.5, -.24), (-2.75, -.13), (-1.55, -.02), (-.6, 0), (3, .06)])
SILL = .06; TRAVEL = 1.55; SLIDE = math.radians(4)  # how far the canopy slides, and how steeply it climbs over the spine
def pod_fn(grow=0):
    """u = y; v runs in quarter turns: 0 right edge, 1 top, 2 left edge, 3 belly, 4 right edge."""
    def fn(u, v):
        a = v * pi / 2; c, s = np.cos(a), np.sin(a); p = np.where(s > 0, 2 / 2.2, 2 / 1.75); x = np.sign(c) * np.abs(c) ** p * (.95 * pf(u) + grow); z = np.sign(s) * np.abs(s) ** p * np.where(s > 0, .98 * pu(u) + grow, 1.03 * pf(u) + grow); return np.stack([x, u + 0 * v, z + pc(u)], -1)
    return Surf(fn, lambda u: np.stack([u * 0, u, pc(u)], -1), None, .01, .01)
POD = pod_fn()


def arch(b, S, y, w, v0, v1, slot="hullblack", lift=.012, depth=.045, vs=None): vs = vs or (14 if LEVEL[0] == 0 else 6); plate(b, S, y - w / 2, y + w / 2, v0, v1, slot, 1, vs, 0, lift, depth, .006)
def rail(b, S, u0, u1, v, w, slot="hullblack", lift=.012, depth=.045, us=6): plate(b, S, u0, u1, v - w / 2, v + w / 2, slot, us, 1, 0, lift, depth, .006)


def pod(b):
    S = POD; full = LEVEL[0] == 0; cut = -2.75; op = .12
    # nose
    under(b, S, -3.4, cut, 0, 4, 3, 16, .02); under(b, S, cut, op, 2 - SILL, 4 + SILL, 8, 12, .028); under(b, S, op, 2.9, 0, 4, 7, 16, .062)
    for v in (0, 1, 2, 3): plate(b, S, -3.5, -3.06, v, v + 1, "hull", 3, 4, (.0005, .003, .0, .0))
    for v0, v1 in ((.0, .62), (.62, 1.38), (1.38, 2)): plate(b, S, -3.06, cut, v0, v1, "hullblack", 2, 4)
    lower = [2 - SILL, 2.36, 2.76, 3.24, 3.64, 4 + SILL]; cuts = [(-3.06, -2.3, -1.45, -.55, .45, 1.35, 2.2, 2.92), (-3.06, -1.9, -.9, .2, 1.1, 2.0, 2.92), (-3.06, -2.0, -.35, .9, 1.9, 2.92)]
    for i in range(5):
        c = cuts[(0, 1, 2, 1, 0)[i]]
        for k in range(len(c) - 1):
            a, z = c[k], c[k + 1]; top = a >= op - .7 and i in (0, 4); v0, v1 = lower[i], lower[i + 1]
            if i in (1, 3) and k == 3: louvers(b, S, a + .12, z - .12, v0 + .07, v1 - .07, 12); [plate(b, S, *q, "hullblack", 2, 3) for q in ((a, z, v0, v0 + .07), (a, z, v1 - .07, v1), (a, a + .12, v0 + .07, v1 - .07), (z - .12, z, v0 + .07, v1 - .07))]
            else: plate(b, S, a, z, v0, v1, "hullblack", 2, 4)
    # spine behind the cockpit, split by the slot the canopy rides in
    for v0, v1 in ((SILL, .52), (1.48, 2 - SILL)):
        for a, z in ((op, 1.0), (1.0, 1.95), (1.95, 2.92)): plate(b, S, a, z, v0, v1, "hullblack", 2, 4, lift=-.036)  # sunk a little: the canopy passes over it
    for a, z in ((op, .85), (.85, 1.75)): plate(b, S, a, z, .52, .955, "hullblack", 2, 4, (.003, .003, .003, .012), -.036); plate(b, S, a, z, 1.045, 1.48, "hullblack", 2, 4, (.003, .003, .012, .003), -.036)
    plate(b, S, 1.75, 2.92, .52, 1.48, "hullblack", 2, 4, lift=-.036); lathe(b, [(.062, -.03), (.066, .0), (.05, .04), (.03, .05), (.028, .0), (0, 0)], 14, aim((0, 2.93, .055), (0, 1, 0)), "hull")
    # the strake: one thin bone blade around the waist, swelling where the struts leave
    ys = np.linspace(-3.46, 2.88, 33 if full else 15); e = curve([(-3.46, .012), (-2.6, .035), (-1.6, .06), (-.6, .16), (.3, .12), (1.2, .07), (1.9, .13), (2.6, .06), (2.88, .01)])(ys); x = .95 * pf(ys); zc = pc(ys)
    for s in (-1, 1):
        P = np.stack([np.stack([s * (x + k * e), ys, zc + h], -1) for k, h in ((-.25, .030), (.55, .012), (1, .003), (1, -.003), (.55, -.012), (-.25, -.030))], 1); sheet(b, P[:, :3], np.array([[0, 0, 1.]]), "hull"); sheet(b, P[:, 2:4], np.array([[s * 1., 0, 0]]), "hull"); sheet(b, P[:, 3:], np.array([[0, 0, -1.]]), "hull")
    cockpit(b)
    # windscreen
    for v0, v1 in ((SILL, .60), (.60, 1.40), (1.40, 2 - SILL)): glass(b, S, cut, -1.55, v0, v1, 5, 6)
    arch(b, S, cut + .025, .06, SILL, 2 - SILL); arch(b, S, -1.55 - .032, .055, SILL, 2 - SILL)
    for v in (.60, 1.40): rail(b, S, cut, -1.56, v, .040, us=6)
    for v, s in ((SILL, 1), (2 - SILL, -1)): rail(b, S, cut, op, v - s * .012, .045, "hull", .010, .06, 9)
    if full:
        for s, v in ((1, 3.80), (-1, 2.20)):  # three toe steps, and a grab rail by the sill
            for k in range(3): t = S.frame(-.62, v - s * .17 * k); box(b, (.11, .19, .006), t, "mech", .002); box(b, (.07, .15, .004), t @ Matrix.Translation((0, 0, .004)), "void", 0)
            g = [S.point(np.float64(y), np.float64(4 - .10 if s > 0 else 2.10), np.float64(h))[0] for y, h in ((-1.42, -.01), (-1.41, .04), (-1.36, .055), (-1.0, .055), (-.95, .04), (-.94, -.01))]; tube(b, spline(g, 3), .009, 6, "hull")
        t = S.frame(-3.0, 3.0, 0); lathe(b, [(.085, 0), (.085, .03), (.07, .045), (.055, .045), (.05, .02), (0, .028)], 20, t, "mech"); lathe(b, [(.05, .024), (.03, .036), (0, .040)], 16, t, "glass")
        for y, v in ((-1.9, 2.9), (-.9, 2.62), (.5, 2.86), (1.5, 2.9), (-1.9, 3.1), (-.9, 3.38), (1.5, 3.1), (.6, .62), (.6, 1.38), (1.5, .62), (1.5, 1.38)): latch(b, S.frame(y, v))
        for y in (-1.65, -.7): hinge(b, S.frame(y, 2.76), .2); hinge(b, S.frame(y, 3.24), .2)
        t = S.frame(2.25, 1.0); slab(b, [(-.006, -.12), (.006, -.12), (.004, .10), (-.004, .10)], .26, t, "mech", .002)


def glass(b, S, u0, u1, v0, v1, us, vs):
    us, vs = (us, vs) if LEVEL[0] == 0 else (4, 6); P, n = S.point(np.linspace(u0, u1, us + 1)[:, None], np.linspace(v0, v1, vs + 1)[None], np.float64(-.004)); sheet(b, P, n, "glass")


def canopy():
    """Closed place. It slides straight back over the spine on one foot."""
    b = Build(); S = POD; a, z = -1.55, .10; m = SILL + .024  # clear of the sill rail, which is not quite level
    glass(b, S, a, z, m, .965, 8, 9); glass(b, S, a, z, 1.035, 2 - m, 8, 9)
    arch(b, S, a + .030, .055, m, 2 - m); arch(b, S, z - .035, .07, m, 2 - m, depth=.016); rail(b, S, a, z, 1, .045, us=8)
    for v, s in ((m, 1), (2 - m, -1)): rail(b, S, a + .05, z - .06, v + s * .024, .05, us=8)
    if LEVEL[0] == 0:
        top = 0.98 * float(pu(z)) + float(pc(z)); box(b, (.050, .30, .05), Matrix.Translation((0, z + .02, top - .20)), "mech", .006); slab(b, [(-.03, 0), (.03, 0), (.016, .13), (-.016, .13)], .05, Matrix.Translation((0, z - .02, top - .17)) @ Matrix.Rotation(pi / 2, 4, "X"), "mech", .004)
        for v in (.35, 1.65): t = S.frame(a + .03, v, .012); box(b, (.05, .035, .014), t, "mech", .004)
        for s, v in ((-1, m + .024), (1, 2 - m - .024)): latch(b, S.frame(-.75, v, .012))
    return b


def cockpit(b):
    """Tub, seat for a man with a pack on his back, consoles and three small screens."""
    S = POD; full = LEVEL[0] == 0; y0, y1 = -2.62, .12; under(b, S, y0, y1, 2 - SILL, 4 + SILL, 7 if full else 3, 12 if full else 6, .075, "mech", inward=True)
    def wall(y, d, slot="mech", top=None):
        v = np.linspace(2 - SILL, 4 + SILL, 13) if top is None else np.linspace(0, 4, 21); P, _ = S.point(np.full_like(v, y), v, np.float64(-.05)); c = np.array([[0, y, float(pc(y)) - (.1 if top is None else 0)]]); f = [(i, i + 1, len(v)) for i in range(len(v) - 1)]; f += [(len(v) - 1, 0, len(v))] if top is None else []; b.add(np.concatenate([P, c]), f if d > 0 else [q[::-1] for q in f], slot)
    wall(y0, 1); wall(y1 + .02, -1, top=1); T = Matrix.Translation; X = lambda a: Matrix.Rotation(math.radians(a), 4, "X")
    P, n = S.point(np.linspace(y0, y1, 7)[:, None], np.array([4 + SILL, 4 + SILL + .0001])[None], np.float64(-.004)); Q, _ = S.point(np.linspace(y0, y1, 7)[:, None], np.array([4 + SILL, 4 + SILL + .0001])[None], np.float64(-.077)); e = np.stack([P[:, 0], Q[:, 0]], 1); sheet(b, e, np.array([[0, 0, 1.]]), "mech"); sheet(b, e * (-1, 1, 1), np.array([[0, 0, 1.]]), "mech")
    if not full: box(b, (.8, .16, 1.1), T((0, -.22, -.85)), "mech"); return
    # seat: pan, bolsters, a back frame that leaves room for the pack
    box(b, (.62, .52, .09), T((0, -.72, -.90)) @ X(-6), "mech", .02); [box(b, (.09, .54, .15), T((s * .33, -.72, -.90)) @ X(-6), "hullblack", .025) for s in (-1, 1)]
    box(b, (.70, .07, .66), T((0, -.20, -.86)) @ X(-7), "mech", .02); [box(b, (.09, .20, .56), T((s * .35, -.28, -.80)) @ X(-7), "hullblack", .03) for s in (-1, 1)]
    for k in range(3): box(b, (.52, .035, .16), T((0, -.245 + .022 * k, -.76 + .20 * k)) @ X(-7), "hullblack", .015)
    for s in (-1, 1): tube(b, spline([(s * .24, -.13, -.24), (s * .24, -.06, .10), (s * .20, -.02, .42), (0, .0, .56)], 4), .016, 7); box(b, (.05, .03, .30), T((s * .16, -.27, -.62)) @ X(-7), "hull", .006)
    # consoles along both sides, each a stack of sloped panels with real keys
    r = random.Random(4)
    for s in (-1, 1):
        for k, (y, l) in enumerate(((-1.72, .50), (-1.18, .50), (-.62, .54))):
            w = .20; x = s * (.95 * float(pf(y)) - .075 - w / 2 - .035); t = T((x, y, -.30)) @ Matrix.Rotation(-s * math.radians(16), 4, "Y"); box(b, (w, l, .06), t, "mech", .008); box(b, (w - .03, l - .04, .008), t @ T((0, 0, .06)), "hullblack", .002); box(b, (.05, l - .02, .34), T((x - s * .06, y, -.62)), "mech", .01)
            for i in range(3):
                for j in range(7):
                    if r.random() < .72: h = r.choice((.006, .009, .016)); box(b, (.026, .034, h), t @ T(((i - 1) * .048, (j - 3) * .062, .067)), r.choice(("mech", "mech", "hull", "hullblack")), .002)
            if k == 1: box(b, (.10, .002, .10), t @ T((0, .20, .07)) @ X(-35), "lampice", 0)
        x = s * .50; tube(b, spline([(x, -1.52, -.26), (x, -1.50, -.14), (x - s * .01, -1.53, -.06)], 3), .014, 7); box(b, (.05, .06, .11), T((x, -1.54, -.08)) @ X(18), "hullblack", .015)
        box(b, (.15, .03, .22), T((s * .17, -2.18, -.70)) @ X(30), "mech", .008)
    # front panel and its hood
    slab(b, [(-.50, -.16), (.50, -.16), (.60, .10), (.38, .20), (-.38, .20), (-.60, .10)], .05, T((0, -2.02, -.14)) @ X(68), "mech", .01)
    for x, w, h in ((-.33, .24, .17), (0, .32, .22), (.33, .24, .17)): t = T((x, -2.055, -.115)) @ X(68); box(b, (w + .03, h + .03, .012), t @ T((0, 0, .0)), "hullblack", .004); box(b, (w, h, .002), t @ T((0, 0, .013)), "lampice" if x else "lampgold", 0)
    slab(b, [(-.58, -.18), (.58, -.18), (.42, .22), (-.42, .22)], .020, T((0, -2.20, .075)) @ X(7) @ Matrix.Rotation(pi, 4, "Z"), "hullblack", .006)


# ---------- struts, tail and outer blades
A3 = lambda x, y, z: np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
FRONT = wing(lambda u: A3(.72 + 1.75 * u, -1.22 + .88 * u, -.055 + .03 * u), lambda u: 1.78 - .52 * u, lambda u: .080 - .022 * u)
REAR = wing(lambda u: A3(.20 + 2.25 * u, 1.32 + 1.10 * u, -.02 + .02 * u), lambda u: .92 - .22 * u, lambda u: .045 - .010 * u)
bow = curve([(0, 1.45), (.8, 1.38), (1.6, 1.10), (2.2, .72), (2.52, .43)])
def bow_up(u): d = np.sign(u) * (bow(np.abs(u) + .02) - bow(np.maximum(np.abs(u) - .02, 0))) / .04; n = np.stack([-d, u * 0, u * 0 + 1], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
tail_chord = lambda u: 2.4 - .16 * np.abs(u)
TAIL = wing(lambda u: A3(u, 7 - .2126 * np.abs(u) - .5 * tail_chord(u), bow(np.abs(u))), tail_chord, lambda u: .095 - .008 * np.abs(u), bow_up)
OUTER = wing(lambda u: A3(u, 7.05 - .2126 * u - .55 * (1.65 - .62 * (u - 3.2)), .02 - .11 * (u - 3.2)), lambda u: 1.65 - .62 * (u - 3.2), lambda u: .060 - .022 * (u - 3.2))


def collar(b, S, u, w=.10, lift=.014):
    """A cuff where a blade enters another body, bolted on."""
    for v0, v1 in ((.02, .26), (.26, .5), (.5, .74), (.74, .98)): plate(b, S, u - w / 2, u + w / 2, v0, v1, "mech", 1, 4, .002, lift, .03, .005)


def frame(b):
    full = LEVEL[0] == 0; k = 2 if full else 1; half = Build()
    dress_wing(half, FRONT, .02, .92, (.32, .64), None, us=k); dress_wing(half, REAR, .10, .98, (.52,), None, us=k); collar(half, FRONT, .78, .075, .012); collar(half, FRONT, .175, .06, .012); collar(half, REAR, .85, .05, .010)
    dress_wing(half, OUTER, 3.18, 4.42, (3.75,), ((3.75, 4.42),), us=k); collar(half, OUTER, 3.36, .14, .012)
    # tip: a slim bullet with a lamp, and a small blade below
    ty = 7.05 - .2126 * 4.45; lathe(half, [(0, 0), (.018, .06), (.040, .22), (.046, .5), (.040, .85), (.026, 1.02), (0, 1.03)], 12, aim((4.45, ty - .62, -.117), (0, 1, 0)), "hullblack"); rod(half, (4.45, ty + .38, -.117), (4.45, ty + .425, -.117), .014, 8, "lampice", .010)
    if full:
        for y in (.06, .30): t = FRONT.frame(.5, .5 - .3 - y * .2); latch(half, t)
        for s in np.linspace(3.9, 4.3, 2): hinge(half, OUTER.frame(s, .165) @ Matrix.Rotation(pi / 2, 4, "Z"), .11, .009)
        P = [FRONT.point(np.float64(u), np.float64(.72), np.float64(.012))[0] for u in np.linspace(.2, .76, 6)]; tube(half, P, .010, 6, "mech")
        P = [FRONT.point(np.float64(u), np.float64(.745), np.float64(.010))[0] for u in np.linspace(.2, .76, 6)]; tube(half, P, .007, 6, "hull")
    b.merge(half); b.merge(half, mirror=True)
    dress_wing(b, TAIL, -2.50, 2.50, (-1.9, -1.05, 0, 1.05, 1.9), ((-1.9, 0), (0, 1.9)), us=k + 1)
    for s in (-1, 1): collar(b, TAIL, s * 2.30, .16, .014)
    if full:
        for u in (-1.6, -1.2, -.8, -.3, .3, .8, 1.2, 1.6): t = TAIL.frame(u, .165) @ Matrix.Rotation(pi / 2, 4, "Z"); hinge(b, t, .13, .012)
        for u in (-1.05, 1.05): t = TAIL.frame(u, .86); slab(b, [(-.022, -.20), (.022, -.20), (.012, .20), (-.012, .20)], .055, t, "mech", .008)  # hinge fairings below
        t = TAIL.frame(0, .33); box(b, (.26, .07, .012), t, "mech", .005); box(b, (.20, .022, .004), t @ Matrix.Translation((0, 0, .012)), "lampice", .001)


def far_body():
    """The whole craft for 400 m and beyond."""
    b = Build(); h = Build(); y = np.array([-9.3, -8.35, -5, -3, 3.1, 3.2, 8.5, 9.45]); v = np.array([-10.5, -6.6, -5.5, -3, -1.5, 1.5, 3, 5.5, 6.6, 10.5, 11.5]); S = BOOM; P = np.stack([(COWL if a > 3.15 else S).fn(np.full_like(v, a), v) if a < 9 else slit(np.full_like(v, a), v, .08) for a in y]); n = P - np.array([BX, 0, -.1]) * (1, 1, 1) - np.stack([y * 0, y, y * 0], -1)[:, None]
    for i in range(len(y) - 1): sheet(h, P[i:i + 2], n[i:i + 2], "hull" if i in (0, 4) else "hullblack")
    h.add(P[-1], [tuple(range(len(v)))], "lampice"); q, m = S.point(np.array([-8.3, 0, 8.5])[:, None], np.array([4.1, 4.5])[None], np.float64(.03)); q[0] = P[1, 7] + (.03, 0, .03); q[1] = q[2] * (1, 0, 1) + (0, 3.1, 0); q[2] += (.10, 0, .07); sheet(h, q, m, "lampgold")
    for S, u0, u1, us in ((FRONT, .02, .92, 1), (REAR, .10, .98, 1), (OUTER, 3.18, 4.5, 1)):
        for a, z, s in ((.42, .58, "hull"), (.01, .42, "hullblack"), (.58, .99, "hullblack")): p, m = S.point(np.linspace(u0, u1, us + 1)[:, None], np.linspace(a, z, 3)[None]); sheet(h, p, m, s)
    b.merge(h); b.merge(h, mirror=True)
    for a, z, s in ((.42, .58, "hull"), (.01, .42, "hullblack"), (.58, .99, "hullblack")): p, m = TAIL.point(np.linspace(-2.5, 2.5, 9)[:, None], np.linspace(a, z, 3)[None]); sheet(b, p, m, s)
    yy = np.array([-3.5, -3.1, -2.75, -2.2, -1.55, -.7, .1, 1, 2, 2.95]); p, m = POD.point(yy[:, None], np.linspace(0, 4, 17)[None]); sheet(b, p[:, 8:], m[:, 8:], "hullblack"); sheet(b, p[:3, :9], m[:3, :9], "hullblack"); sheet(b, p[6:, :9], m[6:, :9], "hullblack"); sheet(b, p[2:7, :9], m[2:7, :9], "hullblack")
    return b


def manned(view, side=1.15):
    """The view with a 1.9 m figure beside its target, for scale: at the target's distance, near the edge of the picture."""
    eye, at, fov = view; d = V(at) - V(eye); return (*view, tuple(V(at) + d.cross(V((0, 0, 1))).normalized() * d.length * math.tan(math.radians(fov / 2)) * side))


def moving(body, can, rl):
    """Turns the blades and slides the canopy through their whole travel, and puts a 1.3 m helmet on the seat, counting faces that cut into each other. Joints are left out."""
    from mathutils.bvhtree import BVHTree
    tree = lambda o, m=Matrix(), keep=lambda c: True: BVHTree.FromPolygons([m @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons if keep(p.center)]); b = tree(body); y0, y1, v0, _ = RAD; h = V(BOOM.point(np.float64((y0 + y1) / 2), np.float64(v0 + .005))[0]); T = Matrix.Translation; near = lambda c: math.hypot(c.x - h.x, c.z - h.z) > .09
    lift = Matrix.Rotation(SLIDE, 3, "X") @ V((0, 1, 0)); hit = lambda d: len(b.overlap(tree(can, T(lift * d), lambda c: abs(c.x) > .13)))
    print("blades cut at", {a: len(b.overlap(tree(rl, T(h) @ Matrix.Rotation(math.radians(-a), 4, "Y") @ T(-h), near))) for a in (4, 10, 20, 40, 60, 82)}); print("canopy cuts at", {round(float(d), 2): hit(float(d)) for d in np.linspace(.02, TRAVEL, 40) if hit(float(d))}, "of 40 places")
    c = V((0, -.75, -.36 + .98 * .59)); wide = Matrix.Diagonal((1, 1, .65 / .58, 1)) @ T(-c); print("helmet, 1.3 m wide and 1.16 m high: room to spare", round(min(tree(o, wide).find_nearest(V())[3] for o in (body, can)) - .65, 3), "m")


def whole(level):
    LEVEL[0] = level; b = Build(); h = Build(); boom(h); print("boom", h.tris()); b.merge(h); b.merge(h, mirror=True); n = b.tris(); pod(b); print("pod", b.tris() - n); n = b.tris(); frame(b); print("frame", b.tris() - n); return b


if __name__ == "__main__":
    fresh(); T = {}; quick = "quick" in ARGS
    body = whole(0).make("body_LOD0", fine=FINE); can = canopy().make("canopy_LOD0", fine=FINE); rl = radiators(); rr = Build().merge(rl, mirror=True); rl, rr = rl.make("radl_LOD0", fine=FINE), rr.make("radr_LOD0", fine=FINE); near = [body, can, rl, rr]
    print("LOD0", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in near}); moving(body, can, rl)
    LEVEL[0] = 1; one = whole(1); one.merge(canopy()); r = radiators(); one.merge(r); one.merge(r, mirror=True); mid = one.make("body_LOD1", fine=FINE); far = far_body().make("body_LOD2", fine=FINE); LEVEL[0] = 0
    s = 8 if quick else 48
    if "raw" not in ARGS: bake_vertex(near, 1.5, s); bake_vertex([mid], 1.5, s); bake_vertex([far], 1.5, s); settle(near + [mid, far])
    # The blades turn on the line along their upper edge; the canopy slides. `axis` names the pivot's own axis in three.js, `move` says how to read `open`.
    y0, y1, v0, _ = RAD; h = V(BOOM.point(np.float64((y0 + y1) / 2), np.float64(v0 + .005))[0]); pl = empty("PV_radl", h, axis="z", open=82.0, time=2.2, move="turn"); pr = empty("PV_radr", (-h.x, h.y, h.z), axis="z", open=-82.0, time=2.2, move="turn"); pc_ = empty("PV_canopy", (0, -.7, .1), (SLIDE, 0, 0), axis="z", open=-TRAVEL, time=1.8, move="slide")
    hang(rl, pl); hang(rr, pr); hang(can, pc_); back = V((0, -1, 0)).to_track_quat("Z", "Y"); extra = [empty("NZ_l", (BX, 9.5, -.14), back, size=1.2), empty("NZ_r", (-BX, 9.5, -.14), back, size=1.2), empty("TR_board", (0, 0, 0), scale=12), empty("SEAT", (0, -.75, -.36))]
    q = Matrix.Rotation(pi / 2, 4, "X").to_quaternion(); extra += [empty("CC_boom" + n, (s * BX, 0, -.18), q, (.8, .8, 9.2)) for n, s in (("l", 1), ("r", -1))] + [empty("CC_pod", (0, -.2, 0), q, (1.0, 1.0, 2.9)), empty("CB_strut", (0, .3, -.05), scale=(2.6, 1.2, .12)), empty("CB_tail", (0, 6.75, .95), scale=(2.6, 1.2, .55))]
    if "raw" not in ARGS: export("needle", near + [mid, far] + extra)
    if "look" in ARGS:
        level = 1 if "mid" in ARGS else 2 if "far" in ARGS else 0
        for i, group in enumerate((near, [mid], [far])):
            for o in group: o.hide_render = i != level
        opened = "open" in ARGS
        if opened: pl.rotation_euler = (0, math.radians(-82), 0); pr.rotation_euler = (0, math.radians(82), 0); pc_.location += pc_.matrix_world.to_3x3() @ V((0, TRAVEL, 0))
        views = [((-13, -17, 6.5), (0, -.6, 0), 45), ((3.4, -4.6, 1.5), (.6, -.9, .15), 45), ((5.0, -.2, .9), (2.7, 1.8, -.1), 45), ((5.2, 12.6, 1.9), (2.5, 8, .1), 40), ((0, -20, .6), (0, 0, .2), 24), ((-1.2, -2.0, 2.6), (0, -1.0, -.2), 50), ((9, 13, -4), (0, 1, 0), 40), ((3.2, 11.2, .25), (2.7, 9.2, -.1), 40), ((4.3, 1.4, 1.1), (2.9, 3.4, .1), 40), ((5.6, -2.6, -.6), (3.0, -.4, -.4), 45), ((.9, 1.6, -.1), (2.4, .1, -.4), 50), ((1.4, 10.4, 2.6), (.5, 7.2, 1.0), 45), ((3.6, -9.6, .7), (2.7, -7.2, 0), 40), ((0, -.2, 6), (0, -.7, 0), 40)]
        pick = [int(a) for a in ARGS if a.isdigit()]; sc = bpy.context.scene
        for i in pick or range(len(views)): preview(f"needle{'-open' if opened else ('', '-mid', '-far')[level]}-v{i}", [manned(views[i])], samples=32 if quick else 48, exposure=1.0 if "bright" in ARGS else 0)
