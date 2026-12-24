"""The greeble kit of the Leviathan: 30 machine parts, slot `mech`, base at the origin.
Local axes on a surface: Z away from it, Y toward the stern, X up the wall (Blender axes). leviathan.py places them.
Also holds `Shape`, the mesh writer both scripts use: every part gets its own bevels, shading normals, wear, UV shift and random tone,
which modifiers cannot do at this triangle budget.
Run: Blender -b --python-exit-code 1 -P art/models/kit.py -- [preview]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *

TRACE = {}   # set TRACE["on"] and every part remembers the line that made it: `leaks` in leviathan.py names the culprit with it


def _who():
    f = sys._getframe(2); skip = ("part", "new", "slab", "trimq", "plate", "sheet", "band", "<lambda>", "<listcomp>", "rib", "box", "put")
    while f.f_back and f.f_code.co_name in skip: f = f.f_back
    return f"{f.f_code.co_name}:{f.f_lineno}"


unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


class Shape:
    """Collects points with normals. `three=True` means the caller works in three.js axes (x, y up, z to the bow)."""
    def __init__(s, seed=1, three=False, longest=0):
        s.r = np.random.RandomState(seed); s.three, s.longest = three, longest; s.v, s.n, s.uv, s.w, s.p, s.quads, s.tris, s.qs, s.ts = ([] for _ in range(9)); s.count = 0; s.slots = []; s.tone = []; s.shift = []; s.at = None; s.seal = False; s.steps, s.grain = 512, 256; s.part()   # `seal`: blocks and prisms get a plain back, for parts whose back can be seen
    def part(s, tone=None):
        """Starts a new loose part: its own random tone and its own place on the texture, so no two plates look alike."""
        s.tone.append(s.r.rand() if tone is None else tone); s.shift.append(s.r.randint(0, 64, 2) / 16)
        if TRACE: s.src = getattr(s, "src", []) + [_who()] if len(s.tone) < 2 else (s.src.append(_who()) or s.src)
        return s
    def _slot(s, name):
        if name not in s.slots: s.slots.append(name)
        return s.slots.index(name)
    def add(s, v, n, quads=None, tris=None, slot="mech", uv=None, wear=0):
        """`uv` None: pressed on from the nearest side. Quads and triangles index into this call's points."""
        v, n = np.asarray(v, dtype=float).reshape(-1, 3), np.broadcast_to(np.asarray(n, dtype=float), (len(np.asarray(v, dtype=float).reshape(-1, 3)), 3))
        if s.at is not None: A = np.array(s.at.to_3x3()); v = v @ A.T + np.array(s.at.translation); n = unit(n @ np.linalg.inv(A))
        s.v.append(v); s.n.append(n); s.uv.append(np.full((len(v), 2), np.nan) if uv is None else np.asarray(uv, dtype=float) + s.shift[-1] * (slot != "trim")); s.w.append(np.broadcast_to(np.asarray(wear, dtype=float), (len(v),))); s.p.append(np.full(len(v), len(s.tone) - 1)); k = s._slot(slot)
        if quads is not None and len(quads): q = np.asarray(quads, dtype=int).reshape(-1, 4) + s.count; s.quads.append(q); s.qs.append(np.full(len(q), k))
        if tris is not None and len(tris): t = np.asarray(tris, dtype=int).reshape(-1, 3) + s.count; s.tris.append(t); s.ts.append(np.full(len(t), k))
        s.count += len(v)

    # ---------- solids. `base` is the middle of the bottom face
    def box(s, base, size, b=0, top=(1, 1), shift=(0, 0), slot="mech", bottom=False, R=None, wear=.8):
        """A block with chamfered edges; `top` scales and `shift` moves its upper face."""
        hx, hy, hz = np.asarray(size, dtype=float) / 2; C = np.array([[x, y, z] for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)], dtype=float); P = C * [hx, hy, hz]; P[4:, 0] = P[4:, 0] * top[0] + shift[0]; P[4:, 1] = P[4:, 1] * top[1] + shift[1]; P[:, 2] += hz
        F = [(4, 5, 7, 6), (0, 1, 5, 4), (3, 2, 6, 7), (2, 0, 4, 6), (1, 3, 7, 5), (2, 3, 1, 0)][: 6 if bottom else 5]; v, n, q, t, own = [], [], [], [], {}
        for i, f in enumerate(F):
            p = P[list(f)]; m = unit(np.cross(p[1] - p[0], p[3] - p[0])); e = unit(np.roll(p, -1, 0) - p); inn = p.copy()
            for j in range(4):
                a, c = (F_open(f, j, bottom), F_open(f, (j - 1) % 4, bottom)); inn[j] = p[j] + (e[j] * (0 if c else b)) - e[j - 1] * (0 if a else b)
            q.append([len(v) + j for j in range(4)]); [own.__setitem__((f[j], i), len(v) + j) for j in range(4)]; v.extend(inn); n.extend([m] * 4)
        if b:
            seen = {}
            for i, f in enumerate(F):
                for j in range(4): seen.setdefault(frozenset((f[j], f[(j + 1) % 4])), []).append((i, f[j], f[(j + 1) % 4]))
            for e in seen.values():
                if len(e) == 2: (i, a, c), (k, _, _) = e; q.append([own[c, i], own[a, i], own[a, k], own[c, k]])
            for c in range(8):
                o = [own[c, i] for i in range(len(F)) if (c, i) in own]
                if len(o) == 3: a = np.cross(np.array(v[o[1]]) - v[o[0]], np.array(v[o[2]]) - v[o[0]]); t.append(o if a @ (n[o[0]] + n[o[1]] + n[o[2]]) > 0 else o[::-1])
        if s.seal and not bottom: q.append([len(v) + j for j in range(4)]); v.extend(P[[2, 3, 1, 0]]); n.extend([np.array([0, 0, -1.])] * 4)
        v = np.array(v); n = np.array(n)
        if s.longest > 10 and not b and np.sort(size)[1] < 2.6:   # small far blocks: eight shared corners do
            v, n, q = P, unit(C + [0, 0, .3]), [list(f) for f in F] + ([[2, 3, 1, 0]] if s.seal and not bottom else [])
        if R is not None: v, n = v @ np.asarray(R).T, n @ np.asarray(R).T
        s.add(v + base, n, q, t, slot, wear=wear if b else .15); return s

    def prism(s, line, z0, z1, b=0, slot="mech", R=None, at=(0, 0, 0), smooth=False, wear=.8, cap=True, inset=0):
        """A convex outline (counterclockwise) pushed up from z0 to z1 with a chamfered rim. `inset` slopes the walls inward."""
        L = np.asarray(line, dtype=float); k = len(L); e = unit(np.roll(L, -1, 0) - L); o = np.stack([e[:, 1], -e[:, 0]], 1); mit = (o + np.roll(o, 1, 0)); mit = mit / np.maximum((mit * o).sum(1, keepdims=True), .2); up = lambda p, z: np.column_stack([p, np.full(k, z)]); T = L - mit * inset; v, n, q, t, w = [], [], [], [], []; c = 0
        lo, hi = up(L, z0), up(T, z1 - b); tp = up(T - mit * b, z1); on = np.column_stack([o, np.full(k, 0.)]); on[:, 2] = inset / max(z1 - z0, 1e-6); on = unit(on); sn = unit(on + np.roll(on, 1, 0))
        if cap: v.append(tp); n.append(np.tile([0, 0, 1.], (k, 1))); w.append(np.full(k, wear * .4 if b else 0)); t += [(0, i, i + 1) for i in range(1, k - 1)]; c = k
        i = np.arange(k); j = (i + 1) % k
        if smooth: v += [lo, hi]; n += [sn, sn]; w += [np.zeros(k), np.full(k, wear)]; q += list(np.column_stack([c + i, c + j, c + k + j, c + k + i])); rim = (c + k + i, c + k + j)
        else: v += [lo, lo[j], hi[j], hi]; n += [on] * 4; w += [np.zeros(2 * k), np.full(2 * k, wear)]; q += list(np.column_stack([c + i, c + k + i, c + 2 * k + i, c + 3 * k + i])); rim = (c + 3 * k + i, c + 2 * k + i)
        if b and cap: q += list(np.column_stack([rim[0], rim[1], j, i]))
        if s.seal: c = sum(map(len, v)); v.append(lo); n.append(np.tile([0, 0, -1.], (k, 1))); w.append(np.zeros(k)); t += [(c, c + i + 1, c + i) for i in range(1, k - 1)]
        v, n = np.concatenate(v), np.concatenate(n)
        if R is not None: v, n = v @ np.asarray(R).T, n @ np.asarray(R).T
        s.add(v + np.asarray(at), n, q, t, slot, wear=np.concatenate(w)); return s

    def cyl(s, at, r, h, n=12, b=0, R=None, slot="mech", r1=None, wear=.7): a = np.arange(n) * 2 * pi / n; return s.prism(np.column_stack([np.cos(a), np.sin(a)]) * r, 0, h, b, slot, R, at, True, wear, inset=0 if r1 is None else r - r1)

    def lathe(s, prof, n=16, R=None, at=(0, 0, 0), slot="mech", a0=0, a1=2 * pi, wear=0, soft=False):
        """Turns a list of (radius, height) around Z. Every step is its own band with hard shading, or one smooth skin when `soft`."""
        prof = np.asarray(prof, dtype=float); full = abs(a1 - a0 - 2 * pi) < 1e-6; a = np.linspace(a0, a1, n + 1); cs, sn = np.cos(a), np.sin(a); d = prof[1:] - prof[:-1]; m = unit(np.column_stack([d[:, 1], -d[:, 0]])); V_, N_, Q, U = [], [], [], []; c = 0
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(d, axis=1))])
        if soft: pn = unit(np.vstack([m[:1], m[:-1] + m[1:], m[-1:]]))
        for i in range(len(d)):
            if np.linalg.norm(d[i]) < 1e-6: continue
            for e in (i, i + 1):
                nn = pn[e] if soft else m[i]; V_.append(np.column_stack([prof[e, 0] * cs, prof[e, 0] * sn, np.full(n + 1, prof[e, 1])])); N_.append(np.column_stack([nn[0] * cs, nn[0] * sn, np.full(n + 1, nn[1])])); U.append(np.column_stack([a * max(prof[:, 0].max(), .1), np.full(n + 1, run[e])]) / SCALE.get(slot, 4))
            k = np.arange(n); Q.append(np.column_stack([c + k, c + k + 1, c + n + 2 + k, c + n + 1 + k])); c += 2 * (n + 1)
        v, nn = np.concatenate(V_), np.concatenate(N_)
        if R is not None: v, nn = v @ np.asarray(R).T, nn @ np.asarray(R).T
        s.add(v + np.asarray(at), nn, np.concatenate(Q), None, slot, uv=np.concatenate(U), wear=wear); return s

    def tube(s, path, r, n=8, slot="mech", up=(0, 0, 1), wear=0, flat=False, caps=False):
        """A pipe along a path; `flat` with 4 sides gives square bar."""
        P = np.asarray(path, dtype=float); d = unit(np.gradient(P, axis=0)) if len(P) > 2 else np.repeat(unit(P[1:] - P[:1]), 2, 0); r = np.broadcast_to(np.asarray(r, dtype=float), (len(P),)); side = np.cross(d, up); bad = np.linalg.norm(side, axis=1) < .05
        if bad.any(): side[bad] = np.cross(d[bad], (1, 0, 0) if abs(up[0]) < .9 else (0, 1, 0))
        side = unit(side); nor = np.cross(side, d); run = np.concatenate([[0], np.cumsum(np.linalg.norm(P[1:] - P[:-1], axis=1))]); a = np.linspace(0, 2 * pi, n + 1) + (pi / n if flat else 0); k = len(P)
        # Bends keep their thickness: widen each ring by how sharply the path turns there.
        turn = np.ones(k)
        if k > 2: q = unit(P[1:] - P[:-1]); turn[1:-1] = 1 / np.maximum(np.sqrt((1 + (q[1:] * q[:-1]).sum(1)) / 2), .5)
        if flat:
            for i in range(n):
                am = (a[i] + a[i + 1]) / 2; N = side * np.cos(am) + nor * np.sin(am); ring = [P + (side * np.cos(x) + nor * np.sin(x)) * r[:, None] for x in (a[i], a[i + 1])]; j = np.arange(k - 1); s.add(np.concatenate(ring), np.concatenate([N, N]), np.column_stack([j + 1, j, j + k, j + k + 1]), None, slot, wear=wear)
        else:
            C = np.cos(a)[None, :, None] * side[:, None] * turn[:, None, None] + np.sin(a)[None, :, None] * nor[:, None]; v = P[:, None] + C * r[:, None, None]; i, j = np.meshgrid(np.arange(k - 1), np.arange(n), indexing="ij"); w = n + 1; q = np.stack([(i + 1) * w + j, i * w + j, i * w + j + 1, (i + 1) * w + j + 1], -1); uv = np.stack(np.broadcast_arrays(run[:, None], a[None] * r.max()), -1) / SCALE.get(slot, 4)
            s.add(v.reshape(-1, 3), unit(C).reshape(-1, 3), q.reshape(-1, 4), None, slot, uv=uv.reshape(-1, 2), wear=wear)
        if caps:
            for e, sg in ((0, -1), (k - 1, 1)): v = P[e] + (np.cos(a[:-1])[:, None] * side[e] + np.sin(a[:-1])[:, None] * nor[e]) * r[e]; t = [(0, i, i + 1) for i in range(1, n - 1)]; s.add(v, d[e] * sg, None, [x[::-1] for x in t] if sg > 0 else t, slot, wear=wear)
        return s

    def quad(s, p, slot="mech", uv=None, wear=0, n=None): p = np.asarray(p, dtype=float); s.add(p, unit(np.cross(p[1] - p[0], p[2] - p[0])) if n is None else n, [(0, 1, 2, 3)], None, slot, uv=uv, wear=wear); return s
    def strip(s, p, name, slot="trim", wear=0, n=None):
        """A quad (a, b, c, d) wearing one strip of the trim sheet: the strip runs a to b, its lower edge on a-b."""
        p = np.asarray(p, dtype=float); lo, hi = STRIPS[name]; lo, hi = lo + 8 / 2048, hi - 8 / 2048; run = np.linalg.norm(p[1] - p[0]) / 4; x = s.r.randint(0, 8) / 8; return s.quad(p, slot, [(x, lo), (x + run, lo), (x + run, hi), (x, hi)], wear, n)

    # ---------- output
    def _split(s, V_, N_, U, W, P, Q, QS):
        """Cuts quads until no edge passes `longest`, or the baked shade has no points to live on."""
        L = s.longest; e = lambda a, b: np.linalg.norm(V_[Q[:, a]] - V_[Q[:, b]], axis=1); flat = QS == (s.slots.index("void") if "void" in s.slots else -1); nu, nv = np.ceil(np.maximum(e(0, 1), e(3, 2)) / L - .02).astype(int).clip(1), np.ceil(np.maximum(e(1, 2), e(0, 3)) / L - .02).astype(int).clip(1); nu[flat] = nv[flat] = 1; keep = nu * nv == 1; out, oq, os_ = [(V_, N_, U, W, P)], [Q[keep]], [QS[keep]]; c = len(V_)
        for a, b in set(zip(nu[~keep], nv[~keep])):
            f = np.where((nu == a) & (nv == b))[0]; x, y = np.meshgrid(np.linspace(0, 1, a + 1), np.linspace(0, 1, b + 1)); k = np.stack([(1 - x) * (1 - y), x * (1 - y), x * y, (1 - x) * y], -1).reshape(-1, 4); m = len(k); g = lambda A: np.einsum("mk,fk...->fm...", k, A[Q[f]]).reshape((-1,) + A.shape[1:]); out.append((g(V_), unit(g(N_)), g(U), g(W), np.repeat(P[Q[f, 0]], m)))
            i, j = np.meshgrid(np.arange(a), np.arange(b)); i, j = i.ravel(), j.ravel(); t = np.stack([j * (a + 1) + i, j * (a + 1) + i + 1, (j + 1) * (a + 1) + i + 1, (j + 1) * (a + 1) + i], 1); oq.append((t[None] + (c + np.arange(len(f)) * m)[:, None, None]).reshape(-1, 4)); os_.append(np.repeat(QS[f], len(t))); c += len(f) * m
        return [np.concatenate([o[i] for o in out]) for i in range(5)] + [np.concatenate(oq), np.concatenate(os_)]
    def build(s, name):
        """The Blender object, with UVs, shading normals, and wear and tone kept for `shade`."""
        V_, N_, U, W, P = (np.concatenate(x) for x in (s.v, s.n, s.uv, s.w, s.p)); Q = np.concatenate(s.quads) if s.quads else np.zeros((0, 4), int); QS = np.concatenate(s.qs) if s.qs else np.zeros(0, int); T = np.concatenate(s.tris) if s.tris else np.zeros((0, 3), int); TS = np.concatenate(s.ts) if s.ts else np.zeros(0, int)
        if s.three: V_, N_ = np.stack([V_[:, 0], -V_[:, 2], V_[:, 1]], 1), np.stack([N_[:, 0], -N_[:, 2], N_[:, 1]], 1)
        # A face always looks the way its shading normals do, so mirrored halves need no care from the caller.
        g = np.cross(V_[Q[:, 2]] - V_[Q[:, 0]], V_[Q[:, 3]] - V_[Q[:, 1]]); f = (g * N_[Q].sum(1)).sum(1) < 0; Q[f] = Q[f][:, ::-1]; g = np.cross(V_[T[:, 1]] - V_[T[:, 0]], V_[T[:, 2]] - V_[T[:, 0]]); f = (g * N_[T].sum(1)).sum(1) < 0; T[f] = T[f][:, ::-1]
        slot_of = np.zeros(len(V_), int); slot_of[Q.ravel()] = np.repeat(QS, 4); slot_of[T.ravel()] = np.repeat(TS, 3); auto = np.isnan(U[:, 0]); ax = np.abs(N_).argmax(1); uv = np.where((ax == 0)[:, None], V_[:, [1, 2]], np.where((ax == 2)[:, None], V_[:, [1, 0]], V_[:, [0, 2]])) / np.array([SCALE[n] for n in s.slots])[slot_of][:, None] + np.array(s.shift)[P]; U = np.where(auto[:, None], uv, U)
        if s.longest: V_, N_, U, W, P, Q, QS = s._split(V_, N_, U, W, P, Q, QS)
        # Points snap to a grid that the 16-bit packing maps to round numbers, which halves their size in the file.
        lo, hi = V_.min(0), V_.max(0); step = (hi - lo).max() / 2 / s.steps; V_ = (lo + hi) / 2 + np.round((V_ - (lo + hi) / 2) / step) * step
        lv = np.concatenate([Q.ravel(), T.ravel()]).astype(np.int32); tot = np.concatenate([np.full(len(Q), 4), np.full(len(T), 3)]).astype(np.int32); me = bpy.data.meshes.new(name); me.vertices.add(len(V_)); me.vertices.foreach_set("co", V_.astype(np.float32).ravel()); me.loops.add(len(lv)); me.loops.foreach_set("vertex_index", lv); me.polygons.add(len(tot)); me.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(tot)[:-1]]).astype(np.int32)); [me.materials.append(slot(n)) for n in s.slots]; me.polygons.foreach_set("material_index", np.concatenate([QS, TS]).astype(np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(tot), dtype=bool)); me.update(calc_edges=True)
        # Whole-unit shift per part keeps UVs near zero.
        part0 = np.zeros((len(s.tone), 2)); np.add.at(part0, P, U); num = np.bincount(P, minlength=len(s.tone))[:, None].clip(1); U = U - np.round(part0 / num)[P] * [1, 1]; trimv = np.zeros(len(U), bool); names = np.array([n == "trim" for n in s.slots]); so = np.zeros(len(U), int); so[Q.ravel()] = np.repeat(QS, 4); so[T.ravel()] = np.repeat(TS, 3); trimv = names[so]; U[trimv, 1] -= np.floor(U[trimv, 1])
        # Fewer different numbers pack smaller: 1/256 of a tile is 3 cm on a plate, and only trim needs better.
        U[~trimv] = np.round(U[~trimv] * s.grain) / s.grain
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", U[lv].astype(np.float32).ravel()); me.normals_split_custom_set_from_vertices([tuple(x) for x in N_.astype(float)]); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o["_"] = 0; del o["_"]
        rough = np.sin(V_ @ [1.3, .7, 2.1]) * np.sin(V_ @ [-.4, 1.9, .8] + 1) * .5 + .5; TRACE and TRACE.__setitem__(name, (P, s.src)); KEEP[name] = (np.clip(W * (.35 + .65 * rough), 0, 1)[lv], np.array(s.tone)[P][lv]); return o


def F_open(f, j, bottom):
    """True where a box edge has no neighbor face to share a chamfer with: the open underside."""
    return not bottom and f[j] < 4 and f[(j + 1) % 4] < 4


KEEP = {}


def shade(objs, distance=6, samples=48, others=()):
    """Baked open-sky shade in R, then our own wear in G and tone in B."""
    bake_vertex(objs, distance, samples, wear=False, others=others)
    for o in objs:
        c = o.data.color_attributes["Col"]; a = np.empty(len(o.data.loops) * 4, dtype=np.float32); c.data.foreach_get("color", a); a = a.reshape(-1, 4); lv = np.empty(len(a), dtype=np.int32); o.data.loops.foreach_get("vertex_index", lv); a[:, 0] = (np.bincount(lv, a[:, 0]) / np.maximum(np.bincount(lv), 1))[lv]; a[:, 0] = np.round(a[:, 0] * 16) / 16;   # one shade per point, or grain in the bake would split every point in the file
        a[:, 1], a[:, 2] = KEEP[o.name]; a[:, 1] = np.round(a[:, 1] * 6) / 6; a[:, 2] = np.round(a[:, 2] * 32) / 32; c.data.foreach_set("color", a.ravel()); o.data.update()


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


# ---------- the parts
RX = np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], dtype=float)   # turns Z onto X
RY = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float)   # turns Z onto Y
def oct_(x, y, c): return [(-x + c, -y), (x - c, -y), (x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c)]


def k00(m):  # three pipes, 6 m
    for x, r, h in ((-.42, .20, .34), (0, .10, .22), (.30, .13, .30)): m.part().tube([(x, -3, -.05), (x, -2.72, h), (x, 2.72, h), (x, 3, -.05)], r, 7)
    for y in (-1.9, .1, 1.9): m.part().box((-.06, y, 0), (1.15, .16, .56), .03)
def k01(m):  # cable duct, 8 m
    m.part().box((0, 0, 0), (.72, 8, .42), .07, top=(.8, 1))
    for y, w in ((-3.2, .5), (-.6, .26), (1.5, .8), (3.4, .26)): m.part().box((0, y, 0), (.98, w, .52), .04)
def k02(m):  # vent housing
    m.part().box((0, 0, 0), (1.5, 2.2, .5), .06); m.part().box((0, 0, .5), (1.2, 1.9, .06), 0)
    for i in range(6): m.box((0, -.75 + i * .3, .54), (1.16, .06, .28), 0, shift=(0, .12))
    m.part().box((.62, 0, .5), (.14, 2.0, .3), .03); m.box((-.62, 0, .5), (.14, 2.0, .3), .03)
def k03(m):  # heat exchanger
    m.part().box((0, 0, 0), (2.4, 4, .34), .05); [m.box((0, y, .34), (2.3, .22, .62), .04) for y in (-1.85, 1.85)]
    m.part(); [m.box((0, -1.52 + i * .38, .34), (2.0, .09, .5)) for i in range(9)]
    [m.part().tube([(x, -1.8, .62), (x, 1.8, .62)], .12, 5) for x in (-1.08, 1.08)]
def k04(m):  # door, 2.2 m tall along X
    m.part().box((0, -.80, 0), (2.6, .26, .34), .04); m.box((0, .80, 0), (2.6, .26, .34), .04); m.box((1.34, 0, 0), (.30, 1.9, .46), .05, shift=(-.05, 0)); m.box((-1.30, 0, 0), (.16, 1.7, .62), .03)
    m.part().box((0, 0, 0), (2.36, 1.30, .10)); m.box((.45, 0, .1), (1.0, 1.0, .06), .03); m.box((-.55, 0, .1), (.8, 1.0, .06), .03); m.part().box((-.05, .42, .1), (.34, .10, .16))
def k05(m):  # ladder, 6 m along X
    m.part(); [m.tube([(-3, y, .22), (3, y, .22)], .045, 4, flat=True, up=(0, 0, 1), caps=True) for y in (-.25, .25)]; [m.box((x, y, 0), (.10, .07, .22)) for x in (-2.8, 0, 2.8) for y in (-.25, .25)]
    m.part(); [m.tube([(x, -.25, .22), (x, .25, .22)], .03, 3, flat=True) for x in np.arange(-2.85, 2.9, .30)]
def k06(m):  # handrail, 1.1 m tall, 4 m
    m.part(); [m.tube([(0, -2, z), (0, 2, z)], .032, 4, flat=True, up=(1, 0, 0)) for z in (1.08, .56)]; [m.box((0, y, 0), (.06, .06, 1.08)) for y in (-1.96, -.66, .66, 1.96)]; [m.box((0, y, 0), (.2, .2, .05)) for y in (-1.96, .66)]
def k07(m):  # whip antennas
    m.part().box((0, 0, 0), (.8, 1.3, .22), .04); m.cyl((.05, -.35, .2), .16, .5, 8, .03); m.cyl((-.1, .3, .2), .11, .32, 6)
    m.part().tube([(.05, -.35, .7), (.05, -.35, 2.4), (.05, -.30, 5.2)], [.045, .03, .012], 3); m.tube([(-.1, .3, .5), (-.1, .36, 3.4)], [.03, .012], 3); m.part().box((.05, -.35, 2.3), (.34, .05, .05))
def k08(m):  # sensor dome
    m.part().cyl((0, 0, 0), .72, .20, 10, .04); a = np.linspace(0, pi / 2, 4); m.part().lathe([(.55, .18), (.55, .34)], 10); m.lathe([(.55 * np.cos(x), .34 + .5 * np.sin(x)) for x in a[:-1]] + [(.02, .84)], 10, soft=True); m.part().box((0, .74, 0), (.34, .4, .3), .04)
def k09(m):  # stepped generator
    m.part().box((0, 0, 0), (2.4, 3.2, .7), .07); m.part().box((-.15, .25, .7), (1.8, 2.2, .55), .07, top=(.86, .94)); m.part().box((-.2, .5, 1.25), (1.1, 1.2, .3), .05)
    m.part(); [m.box((1.02, -1.0 + i * .42, .7), (.22, .2, .36)) for i in range(4)]; m.part().tube([(-.9, -1.3, .6), (-.9, -1.3, 1.15), (-.7, -.7, 1.15)], .11, 6); m.tube([(.3, -1.3, .6), (.3, -1.3, 1.0), (.2, -.7, 1.0)], .08, 6)
def k10(m):  # lying tank
    e = .62; m.part().lathe([(.01, -1.7), (.42, -1.62), (e, -1.35), (e, 1.35), (.42, 1.62), (.01, 1.7)], 10, RY, (0, 0, .78), soft=True)
    m.part(); [m.lathe([(e, y - .10), (e + .06, y - .03), (e + .06, y + .03), (e, y + .10)], 10, RY, (0, 0, .78), wear=.4, soft=True) for y in (-.95, .95)]; [m.box((0, y, 0), (1.05, .2, .5), .03, top=(.75, 1)) for y in (-.95, .95)]; m.part().tube([(0, 1.65, .78), (0, 1.95, .78), (0, 1.95, -.05)], .10, 6)
def k11(m):  # three standing bottles
    for i, (y, h) in enumerate(((-.72, 1.5), (0, 1.85), (.72, 1.3))): m.part().cyl((0, y, 0), .32, h, 8, .10)
    m.part().box((0, 0, .45), (.82, 2.2, .12), .02, bottom=True); m.box((0, 0, 1.05), (.82, 2.2, .10), .02, bottom=True); m.part().tube([(.1, -.72, 1.5), (.1, -.72, 2.0), (.1, .72, 2.0), (.1, .72, 1.3)], .05, 5)
def k12(m):  # round hatch
    m.part().lathe([(1.05, 0), (1.0, .22), (.84, .22), (.80, .10)], 12, wear=.3, soft=False); m.part().lathe([(.80, .10), (.70, .20), (.24, .26), (.01, .26)], 12, soft=True); m.part(); [m.box((0, 0, .26), (.9, .10, .08), 0, R=np.array(Matrix.Rotation(a, 3, "Z"))) for a in (0, pi / 2)]; m.box((-1.05, 0, 0), (.3, .5, .3))
def k13(m):  # junction box with cables
    m.part().box((0, 0, 0), (1.1, .9, .42), .05); m.part().box((.1, 0, .42), (.7, .6, .06), .02)
    for x, l, b in ((-.35, 1.5, .5), (0, 1.9, -.2), (.32, 1.3, .35)): m.part().tube([(x, .4, .22), (x, .75, .24), (x + b * .5, 1.1, .10), (x + b, l + .2, .08), (x + b, l + .5, -.06)], .055, 4)
    m.part().tube([(0, -.4, .22), (0, -.9, .22), (0, -1.05, -.05)], .10, 6)
def k14(m):  # intake scoop, open toward the stern
    m.part().box((0, 0, 0), (1.5, 2.4, .85), .08, top=(.82, .62), shift=(0, .44)); m.part().box((0, 1.22, .10), (1.16, .10, .60), .02); [m.box((x, 1.28, .12), (.05, .06, .54)) for x in (-.35, 0, .35)]; m.part().box((0, -.9, 0), (1.8, .5, .16), .04)
def k15(m):  # truss, 6 m
    c = [(-.42, .12), (.42, .12), (.42, .92), (-.42, .92)]; m.part(); [m.tube([(x, -3, z), (x, 3, z)], .062, 4, flat=True, up=(1, 0, 0)) for x, z in c]; ys = np.linspace(-3, 3, 6)
    m.part()
    for i in range(5):
        a, b = ys[i], ys[i + 1]; f = i % 2; [m.tube([(x, a if f else b, .12), (x, b if f else a, .92)], .045, 3, flat=True) for x in (-.42, .42)]; m.tube([(-.42, a, .92), (.42, b, .92)], .045, 3, flat=True); m.box((0, a, .06), (.96, .09, .92), 0, bottom=True)
def k16(m):  # buttress of three ribs
    m.seal = True   # a rib stands on edge, so both its sides show
    for y in (-1.0, 0, 1.0): m.part().prism([(-1.3, 0), (1.3, 0), (1.3, .25), (.55, .62), (-.35, 1.25), (-1.3, 1.25)], -.11, .11, .03, R=np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float), at=(0, y, 0))
    m.part().box((-.95, 0, .3), (.4, 2.4, .5), .05)
def k17(m):  # grille
    m.part(); [m.box((x, 0, 0), (.2, 3, .3), .04) for x in (-.95, .95)]; [m.box((0, y, 0), (1.72, .2, .3)) for y in (-1.4, 1.4)]; m.part().box((0, 0, 0), (1.7, 2.6, .03)); m.part(); [m.box((-.66 + i * .22, 0, .02), (.05, 2.6, .2), shift=(.09, 0)) for i in range(7)]; m.box((0, 0, .1), (1.7, .08, .16))
def k18(m):  # fan
    m.part().lathe([(1.42, 0), (1.36, .42), (1.16, .42), (1.10, .05)], 14, wear=.3); m.part().cyl((0, 0, .02), .34, .30, 8, .06); m.part()
    for i in range(8): a = i * pi / 4; c, q = np.cos(a), np.sin(a); d, u = np.array([c, q, 0]), np.array([-q, c, 0]); m.quad([d * .3 - u * .10 + (0, 0, .06), d * 1.12 - u * .32 + (0, 0, .06), d * 1.12 + u * .22 + (0, 0, .30), d * .3 + u * .08 + (0, 0, .22)])
    m.lathe([(1.10, .04), (.01, .04)], 10)
def k19(m):  # rail with a carriage, 6 m
    m.part(); [m.box((x, 0, 0), (.14, 6, .26), .03) for x in (-.45, .45)]; m.part(); [m.box((0, -2.6 + i * 1.04, 0), (1.3, .2, .10)) for i in range(6)]; m.part().box((0, .8, .26), (1.3, 1.1, .42), .06); m.part().box((0, .8, .68), (.6, .5, .3), .04); m.part().tube([(.3, .3, .5), (.62, -.6, .3), (.7, -2.4, .08)], .06, 5)
def k20(m):  # raised armor
    m.part().prism(oct_(1.25, 1.9, .35), 0, .20, .05); m.part().prism(oct_(.80, 1.2, .25), .20, .36, .04); m.part(); [m.box((x, y, .20), (.12, .12, .06)) for x in (-1.0, 1.0) for y in (-1.2, 1.2)]
def k21(m):  # small cover
    m.part().prism(oct_(.45, .7, .12), 0, .13, .03); m.part().box((0, .25, .13), (.5, .12, .07), .02)
def k22(m):  # folded crane arm
    m.part().cyl((0, -1.9, 0), .52, .34, 10, .05); m.part().box((0, -1.9, .34), (.56, .7, .6), .06); m.part().box((0, -.2, .62), (.34, 3.0, .34), .05, top=(.8, .96), bottom=True); m.part().box((.34, .6, .30), (.26, 2.2, .26), .04, bottom=True); m.part().cyl((-.25, 1.3, .60), .28, .62, 8, .04, R=RX); m.part().tube([(-.24, -1.5, .5), (-.24, .5, .56)], .07, 6); m.box((.34, 1.75, .1), (.5, .2, .5))
def k23(m):  # valves
    m.part().tube([(0, -1.8, -.05), (0, -1.6, .34), (0, 1.6, .34), (0, 1.8, -.05)], .16, 8)
    for y in (-.8, .8): m.part().cyl((0, y, .15), .25, .52, 7, .04); m.part().lathe([(.27, .79), (.24, .85), (.18, .82)], 7, at=(0, y, 0), wear=.6, soft=True); m.box((0, y, .66), (.46, .05, .16))
def k24(m):  # exhaust stubs
    m.part().box((0, 0, 0), (1.0, 2.8, .24), .05)
    for y in (-1.0, 0, 1.0): m.part().lathe([(.32, .2), (.28, .82), (.21, .80), (.19, .3), (.01, .3)], 7, at=(0, y, 0), wear=.35)
def k25(m):  # stepped conduit
    for x, h in ((0, .20), (.34, .20), (.68, .20)): m.part().tube([(x - .9, -2, -.05), (x - .9, -1.85, h), (x - .9, -.62 + x * .4, h), (x - .1, .18 + x * .4, h), (x - .1, 1.85, h), (x - .1, 2, -.05)], .12, 6)
    m.part(); [m.box((x, y, 0), (1.2, .14, .36)) for x, y in ((-.56, -1.2), (.24, 1.3))]
def k26(m):  # searchlight head on a yoke
    m.part().cyl((0, 0, 0), .46, .20, 10, .03); [m.part().box((x, 0, .2), (.12, .4, .95), .03) for x in (-.5, .5)]; T = np.array(Matrix.Rotation(math.radians(-65), 3, "X")); m.part().lathe([(.01, -.42), (.26, -.42), (.38, -.18), (.40, .40), (.35, .40), (.30, .22), (.01, .16)], 10, T, (0, 0, .86), wear=.2)
def k27(m):  # docking clamp
    m.part().box((0, 0, 0), (2.0, 1.5, .4), .06); m.seal = True   # both sides of a claw show; its outline starts at the inner corner, or the cap folds over itself there
    for q in (-1, 1): m.part().prism([(.14, .9), (0, 0), (.55, 0), (.70, .9), (.42, 1.5), (-.10, 1.5)] if q > 0 else [(-.14, .9), (.10, 1.5), (-.42, 1.5), (-.70, .9), (-.55, 0), (0, 0)], -.22, .22, .04, R=np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float), at=(q * .45, 0, .36)); m.part().tube([(q * .3, .42, .5), (q * .85, .42, 1.2)], .08, 5)
def k28(m):  # a street of boxes
    for y, w, l, h in ((-2.2, 1.3, 1.1, .5), (-1.05, 1.0, .9, .85), (0, 1.5, .9, .38), (.95, .9, .7, 1.05), (1.95, 1.3, 1.0, .6)): m.part().box(((w - 1.2) * .3, y, 0), (w, l, h), .05)
    m.part().tube([(.42, -2.4, .62), (.42, 2.2, .62)], .07, 5); m.part().box((0, .95, 1.05), (.5, .3, .18), .03)
def k29(m):  # canted block with fins
    m.part().box((0, 0, 0), (2.0, 2.6, 1.0), .08, top=(.6, .8), shift=(-.3, .1)); m.part(); [m.box((.72, -.9 + i * .36, .1), (.5, .08, .62), top=(.4, 1), shift=(-.2, 0)) for i in range(6)]; m.part().box((-.3, .1, 1.0), (.8, 1.4, .14), .03); m.part().cyl((-.3, .45, 1.14), .16, .3, 8, .03)


PARTS = [k00, k01, k02, k03, k04, k05, k06, k07, k08, k09, k10, k11, k12, k13, k14, k15, k16, k17, k18, k19, k20, k21, k22, k23, k24, k25, k26, k27, k28, k29]


def make(bake=True):
    objs = []
    for i, f in enumerate(PARTS): m = Shape(100 + i); m.steps, m.grain = 256, 64; f(m); objs.append(m.build(f"k{i:02d}_LOD0"))
    if bake:
        g = obj("ground", [(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [(0, 1, 2, 3)], "mech"); [shade([o], 1.5, 48, (g,)) for o in objs]; bpy.data.objects.remove(g, do_unlink=True)
    return objs


if __name__ == "__main__":
    fresh(); objs = make(); print("kit", sum(tris(o) for o in objs), "triangles"); export("kit", objs)
    if "preview" in sys.argv:
        for i, o in enumerate(objs): o.location = ((i % 6) * 7.5, (i // 6) * 9.5, 0)
        g = obj("ground", [(-9, -9, 0), (60, -9, 0), (60, 60, 0), (-9, 60, 0)], [(0, 1, 2, 3)], "hull"); g.data.uv_layers.new(name="UVMap").data.foreach_set("uv", [0, 0, 8.6, 0, 8.6, 8.6, 0, 8.6]); g.data.color_attributes.new("Col", "FLOAT_COLOR", "CORNER").data.foreach_set("color", [1, 0, .6, 1] * 4)
        preview("kit", [((18, -24, 30), (18, 17, 0), 52), ((4, -7, 4.5), (9, 4, 0), 42), ((26, 14, 5), (33, 24, 0), 45)], sun=(-.6, .5, .55), exposure=.6)
