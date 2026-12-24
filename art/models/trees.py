"""The three trees of the Garden (DESIGN.md 3.4). garden.py imports `tree`; run alone, this file only makes previews.
A tree is grown as a skeleton first: every branch ends in a fork, children are 0.72 as long, turned 28 degrees off, each a golden angle round from
the last. Then the pipe rule gives the thickness (a branch carries as much wood as all the tips above it), and one tube runs unbroken through the
strongest child of every fork, so the main lines have no joint at all. Side branches start inside their parent and peel away along its direction."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *
from common import _textured
from rocks import cell3, noise3

GOLDEN = 2.39996; UP = np.array([0, 0, 1.0])
#          height, trunk radius, lean, first branch length share, spread, leaf cards near and far, card size, mound radius and height, seed
KINDS = {"a": dict(h=5.5, r=.16, fine=1.4, lean=(.22, .05), first=1.10, spread=1.10, cards=(1300, 480), card=.40, mound=(1.7, .32), seed=11, kids=(3, 3, 3, 2, 2), droop=.05),
         "b": dict(h=9.0, r=.31, fine=1.35, lean=(-.42, .12), first=1.25, spread=1.35, cards=(2100, 700), card=.48, mound=(2.6, .50), seed=23, kids=(3, 3, 3, 3, 2), droop=.07),
         "c": dict(h=13.0, r=.50, fine=1.4, lean=(.30, -.18), first=1.22, spread=1.45, cards=(2500, 800), card=.56, mound=(3.4, .75), seed=5, kids=(3, 3, 3, 3, 2), droop=.08)}


def unit(v): return v / max(np.linalg.norm(v), 1e-9)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def ground(kind, x, y):
    """Height of the rock mound under a tree, measured from the foot of the trunk. garden.py shapes the stone with the same function, so the roots lie on it."""
    R, H = KINDS[kind]["mound"]; q = np.hypot(x, y) / R; p = np.stack([np.atleast_1d(x), np.atleast_1d(y), np.zeros_like(np.atleast_1d(x))], 1).astype(np.float32)
    lump = (noise3(p, 1.5, 3, 40 + KINDS[kind]["seed"]) * .09 + cell3(p, 1.1, 50 + KINDS[kind]["seed"])[2] * .11).reshape(np.shape(x)) * smooth(.15, .5, q) * (1 - smooth(.85, 1.05, q)); return -H * smooth(.12, 1.0, q) + lump


class Seg:
    """One branch between two forks."""
    def __init__(s, level, pts, start, parent): s.level, s.pts, s.start, s.parent, s.kids, s.tips = level, pts, start, parent, [], 0


def skeleton(k):
    r = np.random.RandomState(k["seed"]); segs = []; steps = (10, 8, 6, 5, 4, 3); lean = np.array([*k["lean"], 1.0])
    def grow(level, p, d0, d1, length, start, parent, turn):
        n = steps[level]; pts = [p]; d = d0; bend = r.normal(0, 1, 3) * (.16, .24, .22, .20, .20, .18)[level]; bend2 = r.normal(0, 1, 3) * (.20, .24, .22, .20, .20, .20)[level]
        for i in range(n):  # leaves the parent along the parent's own direction, then turns into its own, with a slow S-curve
            t = (i + .5) / n; want = unit(d0 * (1 - smooth(0, .42, t)) + d1 * smooth(0, .42, t) + bend * math.sin(pi * t) + bend2 * math.sin(2 * pi * t))
            flat = np.array([p[0], p[1], 0]); lift = (0, .10, .07, .00, -k["droop"], -2.0 * k["droop"])[level]; want = unit(want + UP * lift * t * 2 + unit(flat) * (0, .06, .08, .06, .04, .02)[level] * (np.linalg.norm(flat) > .1)); d = want; p = p + d * length / n; pts.append(p)
        s = Seg(level, np.array(pts), start, parent); segs.append(s)
        if level == 5: s.tips = 1; return s
        count = k["kids"][level]; side = unit(np.cross(d, r.normal(size=3))); other = np.cross(d, side)
        for c in range(count):
            turn += GOLDEN; angle = math.radians(28 + r.uniform(-9, 9)) * (k["spread"] if level < 3 else 1) * (.42 if c == 0 else 1.12 if c == 1 else 1.0 + .25 * (level < 2)); axis = side * math.cos(turn) + other * math.sin(turn)
            if level < 3 and c: axis = unit(axis + .7 * unit(np.array([p[0], p[1], 0]) + 1e-6) * (level > 0) + UP * -.05)  # big limbs reach out of the crown, not through it
            nd = unit(d * math.cos(angle) + unit(axis - d * (axis @ d)) * math.sin(angle)); s.kids.append(grow(level + 1, p, d, nd, length * .72 * (1.06 if c == 0 else r.uniform(.84, 1.06)) * (k["first"] if level == 0 else 1), start + length, s, turn))
        s.kids.sort(key=lambda q: -q.tips) if level > 1 else None; s.tips = sum(q.tips for q in s.kids); return s
    top = grow(0, np.array([0, 0, -.95]), unit(lean * (1, 1, 1.0)), unit(lean * (-.6, -.6, 1)), 4.2, 0, None, r.uniform(0, 6))
    high = max(s.pts[:, 2].max() for s in segs); f = (k["h"] - k["card"] * .8) / high
    for s in segs: s.pts = s.pts * f; s.start *= f
    return segs, max(s.start for s in segs)


def tube(out, pts, rad, sides, sway, phase, flute=None, parent=None):
    """Adds one bark tube. `sides` may fall from ring to ring as the wood gets thinner; such rings are stitched with triangles, so nothing gapes.
    U runs around a whole number of times, V along at the same scale as U, so the ridges keep their shape."""
    n = len(pts); sides = np.broadcast_to(sides, n); tan = np.gradient(pts, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None] + 1e-9; x = unit(np.cross(tan[0], [.3, .9, .1])); first = []; go = np.r_[0, np.linalg.norm(np.diff(pts, axis=0), axis=1)]; top, around = 99, 1; v_at = phase
    for i in range(n):
        x = unit(x - tan[i] * (x @ tan[i])); y = np.cross(tan[i], x); m = int(sides[i]); a = np.arange(m) / m * 2 * pi; ring = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y; rr = np.full(m, rad[i])
        if flute is not None and m >= 8: rr = rr * flute((pts[i] + ring * rad[i])[None], ring[None])[0]
        v = pts[i] + ring * rr[:, None]; nr = ring
        if parent is not None:  # near the joint the light falls as on the parent, so no line shows where the two meet
            pp, pr = parent; axis = unit(pp[-1] - pp[0]); d = v[:, None] - pp[None]; q = (d * d).sum(2); j = q.argmin(1); w = d[np.arange(m), j]; w = w - (w @ axis)[:, None] * axis; w /= np.linalg.norm(w, axis=1)[:, None] + 1e-9; k = (1 - smooth(1.0 * pr, 2.0 * pr, np.sqrt(q.min(1))))[:, None]; nr = nr * (1 - k) + w * k
        first.append(out["n"]); out["v"].append(v); out["nr"].append(nr); out["sway"].append(np.full(m, sway[i])); out["n"] += m
        if i == 0: continue
        A, B, pa, pb = int(sides[i - 1]), m, first[-2], first[-1]; want = max(1, round(2 * pi * rad[i - 1] * 1.05))
        if want < top: top = around = want  # fewer turns of the picture on thinner wood
        v1 = v_at + go[i] * around / max(pi * (rad[i] + rad[i - 1]), .30)
        if A == B: out["f"] += [(pa + j, pa + (j + 1) % A, pb + (j + 1) % A, pb + j) for j in range(A)]; out["uv"] += [((j / A * around, v_at), ((j + 1) / A * around, v_at), ((j + 1) / A * around, v1), (j / A * around, v1)) for j in range(A)]
        else:
            j = l = 0
            while j < A or l < B:
                if l >= B or (j < A and (j + 1) / A <= (l + 1) / B): out["f"].append((pa + j % A, pa + (j + 1) % A, pb + l % B)); out["uv"].append(((j / A * around, v_at), ((j + 1) / A * around, v_at), (l / B * around, v1))); j += 1
                else: out["f"].append((pa + j % A, pb + (l + 1) % B, pb + l % B)); out["uv"].append(((j / A * around, v_at), ((l + 1) / B * around, v1), (l / B * around, v1))); l += 1
        v_at = v1


def resample(pts, rad, val, gap):
    """Points along a smooth curve through `pts` (Catmull-Rom), as far apart as `gap` says for the thickness there."""
    P = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; q = [0.0]
    while q[-1] < s[-1]: q.append(q[-1] + gap(np.interp(q[-1], s, rad)))
    q = np.array(q) * s[-1] / q[-1]; i = np.clip(np.searchsorted(s, q, side="right") - 1, 0, len(pts) - 2); t = ((q - s[i]) / np.maximum(s[i + 1] - s[i], 1e-9))[:, None]; a, b, c, d = P[i], P[i + 1], P[i + 2], P[i + 3]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), np.interp(q, s, rad), np.interp(q, s, val)


def bark(k, kind, segs, longest, near):
    """All tubes: trunk and limbs, roots."""
    out = dict(v=[], nr=[], f=[], uv=[], sway=[], n=0); r = np.random.RandomState(k["seed"] + 1); power = 1 / 1.85; full = segs[0].tips; R = lambda s: k["r"] * (s.tips / full) ** power
    level = lambda s: s.level; last = 5 if near else 4; angles = np.arange(9) / 9 * 2 * pi + r.uniform(-.24, .24, 9); foot = np.stack([np.cos(angles), np.sin(angles), 0 * angles], 1); tall = k["r"] * 2.0
    def trunk_shape(p, ring):
        """Muscles of wood that wind up the trunk from the roots and fade out toward the limbs."""
        z = p[..., 2]; turn = np.clip(z, 0, None) * .30 / k["r"] * .55; c, n = np.cos(turn), np.sin(turn); back = np.stack([ring[..., 0] * c + ring[..., 1] * n, ring[..., 1] * c - ring[..., 0] * n], -1); toward = (np.clip(back @ foot[:, :2].T, 0, 1) ** 9).max(-1)
        low = np.exp(-np.clip(z, 0, None) / (k["r"] * 1.3)); up = np.exp(-np.clip(z, 0, None) / (k["r"] * 7)); a = noise3((p * (1, 1, .3)).reshape(-1, 3).astype(np.float32), .85 / k["r"], 3, 60 + k["seed"]).reshape(z.shape)
        return 1 + .15 * a + .26 * up * (toward - .55) + low * (.10 + .75 * toward)
    limb_shape = lambda p, ring: 1 + .13 * noise3(p.reshape(-1, 3).astype(np.float32), 1.1 / k["r"], 2, 80 + k["seed"]).reshape(p.shape[:2])
    done = set()
    for s in sorted(segs, key=level):
        if id(s) in done or s.level > last: continue
        chain = [s]; done.add(id(s))
        while chain[-1].kids and chain[-1].kids[0].level <= last: chain.append(chain[-1].kids[0]); done.add(id(chain[-1]))
        pts, rad, dist = [], [], []
        for i, c in enumerate(chain):
            nxt = R(chain[i + 1]) if i + 1 < len(chain) else (R(c) * .30 if near else R(c) * .5); prev = R(chain[i - 1]) if i else R(c); t = np.linspace(0, 1, len(c.pts)); start = (R(c) + prev) / 2 if i else R(c); w = R(c) + (start - R(c)) * (1 - smooth(0, .4, t)) + ((R(c) + nxt) / 2 - R(c)) * smooth(.55, 1, t)
            if i + 1 == len(chain): w = R(c) + (start - R(c)) * (1 - smooth(0, .4, t)) + (nxt - R(c)) * t ** 1.3
            cut = slice(0 if i == 0 else 1, None); pts.append(c.pts[cut]); rad.append(w[cut]); dist.append((c.start + np.r_[0, np.cumsum(np.linalg.norm(np.diff(c.pts, axis=0), axis=1))])[cut])
        pts, rad, dist = np.vstack(pts), np.concatenate(rad), np.concatenate(dist); par = None
        if s.parent is not None: pr = (R(s.parent) + R(s.parent.kids[0])) / 2 * .80; q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; rad = np.minimum(rad * (1 + .75 * np.exp(-q / (1.6 * pr))), pr); par = (s.parent.pts[-3:], pr)
        g = k["fine"] if near else 2.6; pts, rad, dist = resample(pts, rad, dist, lambda q: g * np.interp(q, (.01, .04, .1, .3, .6), (.40, .36, .32, .28, .20)))
        num = np.interp(rad, (.012, .034, .075, .16, .30, .5), (3, 4, 6, 9, 16, 26) if near else (3, 3, 4, 5, 7, 9)); num = np.minimum.accumulate(np.round(num)).astype(int)
        tube(out, pts, rad, num, np.clip(dist / longest, 0, 1) ** 1.6, r.rand(), trunk_shape if s.level == 0 else limb_shape, par)
    for a in angles:  # roots: out of the trunk, down onto the stone, over it in waves, and into it
        main = None
        for fork in range(3 if near else 1):
            m = 15 if near else 5; t = np.linspace(0, 1, m); R0 = k["mound"][0] * r.uniform(.62, 1.0); wave = (r.uniform(-.42, .42) * np.sin(t * r.uniform(3, 6) + r.uniform(0, 6)) + r.uniform(-.13, .13) * np.sin(t * r.uniform(9, 14))) * smooth(0, .5, t)
            if fork == 0: head, dist, rad = a + wave, k["r"] * .30 + (R0 - k["r"] * .30) * t, k["r"] * r.uniform(.27, .38) * (1 - t) ** 1.15 + .016; x, y = np.cos(head) * dist, np.sin(head) * dist; main = x, y, rad, head
            else:  # a side root leaves the main one partway and runs out at an angle
                i = 3 + 3 * fork; way = main[3][i] + (1 if fork == 1 else -1) * r.uniform(.45, .85); go = R0 * r.uniform(.3, .5) * t; w = way + wave - wave[0]; x, y, rad = main[0][i] + np.cos(w) * go, main[1][i] + np.sin(w) * go, main[2][i] * .72 * (1 - t) ** 1.1 + .012; x, y, rad, m = x[::2], y[::2], rad[::2], len(x[::2])
            t = np.linspace(0, 1, m); far = np.hypot(x, y); lie = ground(kind, x, y); lie[1:-1] = np.maximum(lie[1:-1], (lie[:-2] + lie[2:]) / 2); z = lie + rad * (.30 + .5 * np.sin(np.linspace(0, 8, m) + r.uniform(0, 6)) * smooth(.1, .5, t)) + (k["r"] * 1.5 * np.exp(-(np.clip(far - k["r"] * .3, 0, None) / (k["r"] * .85)) ** 1.3) if fork == 0 else 0); z[-1] -= .12; z[-2] -= .03
            tube(out, np.stack([x, y, z], 1), rad, np.minimum.accumulate(np.interp(rad, (.02, .05, .12, .2), (3, 5, 7, 9) if near else (3, 3, 4, 4)).round().astype(int)), 0 * t, r.rand(), limb_shape if near else None, (np.array([[0, 0, -.5], [0, 0, k["r"] * 3]]) @ np.eye(3), k["r"] * .9) if fork == 0 and near else None)
    return out


def leaves(k, segs, near):
    """Cards along the last two levels of twigs, gathered in clouds with air between them. Each card is folded across, so from no side is it a flat square."""
    r = np.random.RandomState(k["seed"] + 2); tips = [s for s in segs if s.level == 5]; twigs = tips + [s for s in segs if s.level == 4]; total = k["cards"][0 if near else 1]; size0 = k["card"] * (1 if near else 1.80); want = np.array([1.0 if s.level == 5 else .55 for s in twigs]); want *= r.uniform(.45, 1.5, len(want)); num = np.floor(want / want.sum() * total + r.rand(len(want))).astype(int)
    crown = np.vstack([s.pts[-1] for s in tips]); mid = crown.mean(0) - UP * (crown[:, 2].max() - crown[:, 2].min()) * .30; V_, N_, U_, Q = [], [], [], []
    for s, n in zip(twigs, num):
        heart = s.pts[-1] - unit(s.pts[-1] - s.pts[0]) * .1
        for i in range(n):
            t = r.uniform(.25 if s.level == 5 else .45, 1) ** .8 * (len(s.pts) - 1); j = min(int(t), len(s.pts) - 2); p = s.pts[j] * (1 - (t - j)) + s.pts[j + 1] * (t - j); along = unit(s.pts[j + 1] - s.pts[j]); side = r.normal(size=3); side = unit(side - along * (side @ along)); out = unit(side * 1.0 + along * r.uniform(.1, 1.0) + UP * r.uniform(-.45, .35) + unit(p - mid) * .35); size = size0 * r.uniform(.72, 1.22)
            right = unit(np.cross(out, r.normal(size=3))); face = np.cross(right, out); bulge = unit(.62 * unit(p - mid) + .30 * unit(p + out * size * .5 - heart) + .12 * UP)
            if face @ bulge < 0: right, face = -right, -face  # the front looks out of the crown
            fold = size * r.uniform(.10, .24); c = p - out * size * .03; quad = np.array([c - right * size / 2, c + right * size / 2, c + right * size / 2 + out * size, c - right * size / 2 + out * size]) + np.outer([-1, 1, -1, 1], face) * fold * .5; V_.append(quad); cu, cv = r.randint(2), r.randint(2); a = .004; box = np.array([[a, a], [1 - a, a], [1 - a, 1 - a], [a, 1 - a]])
            if r.rand() < .5: box[:, 0] = 1 - box[:, 0]
            U_.append((box + (cu, cv)) / 2); Q.append(r.rand()); N_.append([unit(bulge + (.33 if near else 0) * unit(v - p - out * size * .4) + .18 * face) for v in quad])
    v, nr = np.array(V_), np.array(N_); c = v.mean(1).astype(np.float32); m = nr.mean(1).astype(np.float32); shade = np.empty(len(c), np.float32); area = (size0 ** 2) * .45
    for i in range(0, len(c), 256):  # how much sky a card sees past the others: thin leaves let some light through
        d = c[None] - c[i:i + 256, None]; q = np.sqrt((d * d).sum(2)) + .12; shade[i:i + 256] = np.exp(-.42 * (area / (pi * q * q) * np.clip((d * m[i:i + 256, None]).sum(2) / q + .15, 0, 1) * (q > .13)).clip(0, .3).sum(1))
    lo, hi = np.percentile(shade, (3, 97)); return v, nr, np.array(U_), np.array(Q), np.clip(.22 + .78 * (shade - lo) / (hi - lo), .2, 1)


def tree(kind, near=True, samples=48):
    """One tree as one mesh with the slots bark and leaf. Vertex color: R open sky, G worn ridges, B sway (bark) or phase (leaves)."""
    k = KINDS[kind]; name = f"tree{kind}_LOD{0 if near else 1}"; segs, longest = skeleton(k); w = bark(k, kind, segs, longest, near); v, nr, f, uv, sway = np.vstack(w["v"]), np.vstack(w["nr"]), w["f"], np.array([c for q in w["uv"] for c in q]), np.concatenate(w["sway"])
    wood = obj("wood", v, f, "bark", smooth=True); wood.data.uv_layers.new(name="UVMap"); bake_vertex([wood], 1.6, samples, wear=False); me = wood.data; lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", lv); col = np.empty(len(lv) * 4, np.float32); me.color_attributes["Col"].data.foreach_get("color", col); open_ = np.bincount(lv, col.reshape(-1, 4)[:, 0], len(v)) / np.maximum(np.bincount(lv, minlength=len(v)), 1)
    vn = np.empty(len(v) * 3, np.float32); me.vertices.foreach_get("normal", vn); vn = vn.reshape(-1, 3); vn = np.where(((nr * vn).sum(1) > .2)[:, None], vn * .5 + nr * .5, nr); bpy.data.objects.remove(wood, do_unlink=True)
    lq, ln, lu, lp, lo = leaves(k, segs, near); crown = lq.mean((0, 1)); inside = smooth(.45, .95, sway) * .35; open_ = open_ * (1 - inside); n = len(v); m = len(lq); allv = np.vstack([v, lq.reshape(-1, 3)]); faces = f + (n + np.arange(m * 4).reshape(-1, 4)).tolist(); o = obj(name, allv, faces, ["bark", "leaf"], np.r_[np.zeros(len(f)), np.ones(m)], smooth=True); me = o.data; lay = me.uv_layers.new(name="UVMap")
    lay.data.foreach_set("uv", np.vstack([uv, lu.reshape(-1, 2)]).astype(np.float32).ravel()); lv = np.array([c for q in faces for c in q]); c = np.ones((len(allv), 4), np.float32); c[:n, 0] = np.round(np.clip(open_, 0, 1) * 24) / 24; c[:n, 1] = 0; c[:n, 2] = np.round(sway * 64) / 64; c[n:, 0] = np.repeat(np.round(lo * 24) / 24, 4); c[n:, 1] = 0; c[n:, 2] = np.repeat(np.round(lp * 31) / 31, 4)
    a = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER"); a.data.foreach_set("color", c[lv].ravel()); me.color_attributes.active_color = a; me.color_attributes.render_color_index = 0; normal = np.vstack([vn, ln.reshape(-1, 3)]); normal /= np.linalg.norm(normal, axis=1)[:, None]; me.normals_split_custom_set_from_vertices(normal.tolist()); me.update()
    print(name, "bark", sum(len(q) - 2 for q in f), "leaf", 2 * m, "triangles, height %.1f, crown %.1f x %.1f m, trunk %.2f m thick" % (allv[:, 2].max(), np.ptp(lq[..., 0]), np.ptp(lq[..., 1]), 2 * k["r"])); return o


def show_leaves():
    """Previews cut the leaves at half alpha, as the site does."""
    m = slot("leaf"); _textured(m); m["shown"] = 1; t = m.node_tree; a = t.nodes["Principled BSDF"].inputs["Alpha"]
    if a.links: c = t.nodes.new("ShaderNodeMath"); c.operation = "GREATER_THAN"; c.inputs[1].default_value = .5; t.links.new(a.links[0].from_socket, c.inputs[0]); t.links.new(c.outputs[0], a)


def main():
    fresh(); bpy.context.scene.cycles.device = "CPU"; args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["c"]; sun = (-.613, -.486, .62); ob = {}
    for i, kind in enumerate(args[0]):
        o = tree(kind, True, 16); o.location = (i * 14, 0, 0); ob[kind] = o; g = np.linspace(-5, 5, 60); X, Y = np.meshgrid(g, g); Z = ground(kind, X.ravel(), Y.ravel()); q = np.arange(59 * 60).reshape(59, 60)[:, :-1].ravel(); m = obj("mound", np.stack([X.ravel(), Y.ravel(), Z], 1), np.stack([q, q + 1, q + 61, q + 60], 1), "rock", smooth=True); m.data.uv_layers.new(name="UVMap"); box_uv(m); m.location = o.location
        far = tree(kind, False, 8); far.location = (i * 14, 14, 0)
    show_leaves(); bpy.context.scene.cycles.device = "GPU"; k = KINDS[args[0][0]]; h = k["h"]; preview("tree-" + args[0][0], [((0, -h * 1.75, h * .42), (0, 0, h * .48), 38), ((k["r"] * 4, -k["r"] * 8 - 1.2, 1.7), (0, 0, k["r"] * 2.0 + .1), 45), ((h * .1, -h * .52, h * .55), (h * .06, 0, h * .72), 40), ((-5, -40, 6), (0, 6, h * .4), 28, (3.5, 0, .4))], sun=sun, exposure=.35, samples=32, size=(1200, 800))


if __name__ == "__main__": main()
