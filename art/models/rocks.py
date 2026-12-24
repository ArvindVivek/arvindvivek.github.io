"""The five asteroids of the belt (DESIGN.md 3.6), and the solid-stone tools garden.py uses for its rock.
A rock is a distance field, not a bumpy ball: a block cut by break planes, with wedges knocked out of it, beds that weather back at different
speeds, split along cell faces, then hit by small craters. The field becomes a dense mesh, which is thinned out, so triangles stay where the edges are."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *
import openvdb

CHUNK = 400_000  # points at a time, to keep memory low on a shared machine


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def chunks(f):
    """Runs a field function on many points piece by piece."""
    def g(p, *a, **k):
        parts = [f(p[i:i + CHUNK], *a, **k) for i in range(0, len(p), CHUNK)]
        return tuple(np.concatenate(x) for x in zip(*parts)) if isinstance(parts[0], tuple) else np.concatenate(parts)
    return g


def _hash(i, n, seed, count):
    """Random numbers for whole-number places in space."""
    t = np.random.RandomState(seed).rand(8192, count).astype(np.float32); k = (i[:, 0] * 73856093) ^ (i[:, 1] * 19349663) ^ (i[:, 2] * 83492791); return t[(k ^ (k >> 13)) & 8191]


@chunks
def noise3(p, freq, octaves=4, seed=0, gain=.5):
    """Smooth fractal noise, about -1 to 1."""
    out = np.zeros(len(p), np.float32); amp, total = 1.0, 0.0
    for o in range(octaves):
        q = p * freq + 17.3 * o; i = np.floor(q).astype(np.int64); f = (q - i).astype(np.float32); f = f * f * (3 - 2 * f)
        for c in range(8):
            d = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); w = np.prod(np.where(d, f, 1 - f), axis=1); out += amp * w * (_hash(i + d, 0, seed + o, 1)[:, 0] * 2 - 1)
        total += amp; amp *= gain; freq *= 2.03
    return out / total * 1.6


@chunks
def cell3(p, freq, seed, squash=(1, 1, 1)):
    """Cells in space: distance to the nearest and second point, a break-face height of the nearest cell (tilted, stepped), and a random number."""
    q = p * freq * np.array(squash, np.float32); i = np.floor(q).astype(np.int64); f1 = np.full(len(p), 9, np.float32); f2 = f1.copy(); face = np.zeros(len(p), np.float32); rnd = face.copy()
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                c = i + np.array([x, y, z]); h = _hash(c, 0, seed, 7); e = (q - c - .05 - .9 * h[:, :3]).astype(np.float32); d = np.sqrt((e * e).sum(1)); near = d < f1
                f2 = np.where(near, f1, np.minimum(f2, d)); f1 = np.where(near, d, f1); face = np.where(near, (e * (h[:, 3:6] - .5)).sum(1) * 1.7 + (h[:, 6] - .5) * .9, face); rnd = np.where(near, h[:, 6], rnd)
    return f1, f2, face, rnd


def beds(z, spacing, seed, spread=60):
    """Rock beds of uneven thickness: for a height, how far that bed has weathered back (0..1), with short steep steps between them."""
    r = np.random.RandomState(seed); edge = np.cumsum(spacing * (.35 + 1.5 * r.rand(spread) ** 1.6)); edge -= edge[-1] / 2; back = r.rand(spread + 1); k = np.clip(np.searchsorted(edge, z), 0, spread); lo = edge[np.clip(k - 1, 0, spread - 1)]; w = step(0, spacing * .16, z - lo)
    return (back[np.maximum(k - 1, 0)] * (1 - w) + back[k] * w).astype(np.float32)


def craters(p, d, spots):
    """Bowls with a raised rim, pressed into a field. `spots`: (center, radius, depth as a share of the radius)."""
    for c, R, k in spots:
        near = np.abs(p - np.array(c)).max(1) < R * 1.7
        if near.any():
            q = np.sqrt(((p[near] - np.array(c)) ** 2).sum(1)) / R; d[near] += R * k * (np.clip(1 - q * q, 0, 1) ** 1.15 - .30 * np.exp(-((q - 1.06) / .17) ** 2))
    return d


def solid(field, lo, hi, voxel, band, name, detail=None):
    """The surface where `field` is 0, as a dense mesh. `detail(p, d)` refines the field, and only near the surface, where it matters."""
    lo, hi = np.array(lo, float), np.array(hi, float); m = np.ceil((hi - lo) / voxel / 4).astype(int); n = m * 4; grid = lambda k, size: np.stack(np.meshgrid(*[np.arange(c) for c in k], indexing="ij"), -1).reshape(-1, 3).astype(np.float32) * size
    rough = field(grid(m, voxel * 4) + (lo + 1.5 * voxel).astype(np.float32)).reshape(m); d = np.repeat(np.repeat(np.repeat(np.sign(rough) * band, 4, 0), 4, 1), 4, 2).astype(np.float32); at = np.argwhere(np.abs(rough) < band + voxel * 5)  # only blocks of the grid close to the surface are worked out in full
    cell = grid((4, 4, 4), 1).astype(int)
    for i in range(0, len(at), CHUNK // 64):
        k = (at[i:i + CHUNK // 64, None] * 4 + cell[None]).reshape(-1, 3); p = (k * voxel + lo).astype(np.float32); v = field(p); near = np.abs(v) < band
        if detail and near.any(): v[near] = detail(p[near], v[near])
        d[k[:, 0], k[:, 1], k[:, 2]] = v
    d[[0, -1]] = band; d[:, [0, -1]] = band; d[:, :, [0, -1]] = band
    g = openvdb.FloatGrid(float(band)); g.copyFromArray(np.clip(d, -band, band)); pts, quads = g.convertToQuads(0); pts = pts * voxel + lo
    me = bpy.data.meshes.new(name); me.vertices.add(len(pts)); me.vertices.foreach_set("co", pts.astype(np.float32).ravel()); q = quads[:, ::-1].astype(np.int32); me.loops.add(q.size); me.loops.foreach_set("vertex_index", q.ravel()); me.polygons.add(len(q)); me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32)); me.update(calc_edges=True); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me)  # chips that broke free of the block would float beside it: only the largest piece stays
    seen, best = set(), []
    for v in bm.verts:
        if v in seen: continue
        part, stack = [], [v]; seen.add(v)
        while stack:
            a = stack.pop(); part.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen: seen.add(b); stack.append(b)
        if len(part) > len(best): best = part
    keep = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context="VERTS"); bm.to_mesh(me); bm.free()
    if sum(p.area * p.center.dot(p.normal) for p in me.polygons) < 0: me.flip_normals()
    return o


def thin(o, count, name, sharp=38, weights=None):
    """A copy with about `count` triangles. Edges sharper than `sharp` degrees keep a hard line."""
    c = o.copy(); c.data = o.data.copy(); c.name = name; c.data.name = name; bpy.context.collection.objects.link(c); m = c.modifiers.new("d", "DECIMATE"); m.use_collapse_triangulate = True; m.ratio = count / sum(len(p.vertices) - 2 for p in o.data.polygons)
    if weights is not None:
        g = c.vertex_groups.new(name="w"); m.vertex_group = "w"; m.vertex_group_factor = 1; m.invert_vertex_group = True  # high weight = more triangles stay
        for k in range(11):
            idx = np.nonzero(np.round(weights * 10) == k)[0]
            if len(idx): g.add(idx.tolist(), k / 10, "REPLACE")
    for _ in range(6):  # an open cleft can stop the thinning early: ask for less until the count is right
        bpy.context.view_layer.update(); got = len(c.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons)
        if got <= count * 1.05: break
        m.ratio *= .75 * count / got
    me = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get())); old = c.data; c.modifiers.clear(); c.vertex_groups.clear(); c.data = me; bpy.data.meshes.remove(old); me.name = name; me.materials.clear(); me.materials.append(slot("rock")); shade(me, sharp); return c


def shade(me, sharp):
    """Smooth shading that stops at sharp edges."""
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), dtype=bool)); bm = bmesh.new(); bm.from_mesh(me); lim = math.radians(sharp)
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < lim
    bm.to_mesh(me); bm.free(); me.update()


def tone(o, value):
    """Puts a tone per point into the blue channel (bake_vertex gives a whole rock only one)."""
    me = o.data; co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", lv); c = me.color_attributes["Col"]; col = np.empty(len(lv) * 4, np.float32); c.data.foreach_get("color", col); col = col.reshape(-1, 4); col[:, 2] = np.clip(value(co.reshape(-1, 3)), 0, 1)[lv]; c.data.foreach_set("color", col.ravel()); me.update()


def settle(o, levels=16):
    """Gives all corners that share a point and a normal the same color, in `levels` steps. The baker's noise makes each corner a little different,
    and then no two corners can be stored as one point: the file grows three times larger."""
    me = o.data; n = len(me.loops); lv = np.empty(n, np.int32); me.loops.foreach_get("vertex_index", lv); nr = np.empty(n * 3, np.float32); me.corner_normals.foreach_get("vector", nr); c = me.color_attributes["Col"]; col = np.empty(n * 4, np.float32); c.data.foreach_get("color", col); col = col.reshape(-1, 4)
    key = np.column_stack([lv, np.round(nr.reshape(-1, 3) * 40).astype(np.int32)]); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); cnt = np.bincount(inv)
    for k in range(3): col[:, k] = np.round((np.bincount(inv, col[:, k]) / cnt)[inv] * levels) / levels
    c.data.foreach_set("color", col.ravel()); me.update()


def stone_uv(o, scale, rounds=14):
    """Pressed-on UVs like box_uv, but neighbors agree on the side they are pressed from. On broken stone box_uv changes side at every
    small face, and each change splits points, which costs half the file. `scale`: meters per UV unit."""
    me = o.data; f = len(me.polygons); nr = np.empty(f * 3, np.float32); me.polygons.foreach_get("normal", nr); nr = nr.reshape(-1, 3); vote = np.stack([np.maximum(nr[:, a] * s, 0) for a in range(3) for s in (1, -1)], 1); own = vote.copy()
    ek = np.empty(len(me.loops), np.int32); me.loops.foreach_get("edge_index", ek); lt = np.empty(f, np.int32); me.polygons.foreach_get("loop_total", lt); lf = np.repeat(np.arange(f), lt); order = np.argsort(ek, kind="stable"); e, g = ek[order], lf[order]; same = np.nonzero(e[1:] == e[:-1])[0]; a, b = g[same], g[same + 1]
    m = nr.copy()  # the general direction of the stone around each face, small breaks smoothed away
    for _ in range(24): m = m + np.stack([np.bincount(a, m[b, k], f) + np.bincount(b, m[a, k], f) for k in range(3)], 1); m /= np.linalg.norm(m, axis=1)[:, None] + 1e-9
    vote = np.stack([np.maximum(m[:, k] * s, 0) for k in range(3) for s in (1, -1)], 1) + .25 * own; own, low = vote, own < .15
    for _ in range(rounds):
        side = np.eye(6, dtype=np.float32)[vote.argmax(1)]; n = np.zeros_like(vote)
        for k in range(6): n[:, k] = np.bincount(a, side[b, k], f) + np.bincount(b, side[a, k], f)
        vote = own + .55 * n; vote[low] = -1  # never pressed flat onto a side it nearly turns away from
    pick = vote.argmax(1)[lf]; co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", lv); p = co.reshape(-1, 3)[lv]; s = 1 - 2 * (pick % 2); ax = pick // 2
    uv = np.stack([np.where(ax == 0, p[:, 1] * s, np.where(ax == 1, -p[:, 0] * s, p[:, 0] * s)), np.where(ax == 2, p[:, 1], p[:, 2])], 1) / scale; lay = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap"); lay.data.foreach_set("uv", uv.astype(np.float32).ravel()); me.update(); return o


# ---------- the belt
def planes(r, count, lo, hi, stretch):
    """Break planes around a block: directions spread evenly, then disturbed, so faces differ in size."""
    k = np.arange(count) + .5; a = pi * (1 + 5 ** .5) * k; z = 1 - 2 * k / count; s = np.sqrt(1 - z * z); n = np.stack([s * np.cos(a), s * np.sin(a), z], 1) + r.normal(0, .28, (count, 3)); n /= np.linalg.norm(n, axis=1)[:, None]
    return n.astype(np.float32), (lo + (hi - lo) * r.rand(count)).astype(np.float32) * np.linalg.norm(n * np.array(stretch), axis=1)


#        stretch            planes low  high  notches beds(space, depth, tilt)  split  craters
SHAPES = [((1.0, .74, .66), 13, .74, 1.02, 4, (.15, .045, (.3, .1, 1)), .040, 9),
          ((1.0, .86, .44), 11, .78, 1.02, 4, (.085, .085, (.12, -.1, 1)), .030, 5),
          ((.88, .92, .84), 22, .80, .98, 2, (.22, .025, (.5, .6, 1)), .034, 34),
          ((1.0, .62, .70), 10, .74, 1.02, 5, (.12, .055, (1, .25, .35)), .050, 7),
          ((1.0, .40, .46), 9, .76, 1.05, 4, (.17, .040, (.9, .5, .3)), .040, 6)]


def rock(i, voxel=.0135):
    stretch, count, lo, hi, notches, (space, deep, axis), split, hits = SHAPES[i]; r = np.random.RandomState(100 + i); n, off = planes(r, count, lo, hi, stretch); axis = np.array(axis, np.float32); axis /= np.linalg.norm(axis); cuts = []
    for _ in range(notches):  # a wedge between two or three planes, at a corner of the block: what falls out when rock splits
        c = r.normal(size=3); c /= np.linalg.norm(c); at = c * np.array(stretch) * r.uniform(.60, .84); a = axis * np.sign(axis @ c or 1) + r.normal(0, .12, 3); b = np.cross(a, r.normal(size=3)); b *= np.sign(b @ c or 1); q = [a / np.linalg.norm(a), b / np.linalg.norm(b)]
        if r.rand() < .5: s = np.cross(q[0], q[1]); q.append(s * np.sign(s @ c or 1))
        cuts.append((at.astype(np.float32), np.array(q, np.float32)))
    @chunks
    def field(p):
        w = p + .045 * np.stack([noise3(p, 1.7, 2, 200 + i * 9 + k) for k in range(3)], 1); d = (w @ n.T - off).max(1)
        for at, q in cuts: d = np.maximum(d, ((w - at) @ q.T).min(1))
        if i == 3: d = np.maximum(d, .030 - np.abs(w @ np.array([.80, .10, -.59], np.float32) - .10 + .05 * noise3(p, 2.2, 2, 77)) - .16 * step(.05, -.45, p[:, 2]))  # one rock is split almost through
        return d.astype(np.float32)
    spots = []
    for _ in range(hits):
        c = r.normal(size=3); c /= np.linalg.norm(c); t = np.linspace(1.3, .1, 60); line = (c * t[:, None]).astype(np.float32); hit = line[np.argmax(field(line) < 0)]; spots.append((hit, .09 + .28 * r.rand() ** 2.2, r.uniform(.17, .30) + (.10 if i == 2 else 0)))
    def detail(p, d):
        w = p + .05 * np.stack([noise3(p, 3, 3, 300 + i * 9 + k) for k in range(3)], 1); hard = step(-.5, .5, noise3(p, 1.4, 2, 400 + i))
        torn = step(-.15, .35, noise3(p, 1.1, 2, 450 + i))  # some faces broke clean and stay quiet, others crumbled
        d = d + deep * beds(w @ axis, space, 500 + i) * (.25 + .75 * hard)
        for f, amp, k in ((2.6, split, 0), (6.5, split * .42, 1), (15, split * .16, 2)):
            f1, f2, face, _ = cell3(w, f, 600 + i * 9 + k, (1, 1, 1.5)); a = amp * ((.9, .25, .12)[k] + (.1, .75, .88)[k] * torn); d = d + a * face + a * .55 * (1 - step(0, .10, f2 - f1)) * step(-.1, .5, noise3(p, 2.2, 2, 700 + i * 9 + k))
        return craters(p, d, spots) + .006 * noise3(p, 9, 3, 800 + i)
    o = solid(field, (-1.35,) * 3, (1.35,) * 3, voxel, .20, f"rock{i}", detail); me = o.data; co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); co -= (co.max(0) + co.min(0)) / 2; co /= np.linalg.norm(co, axis=1).max(); me.vertices.foreach_set("co", co.ravel()); me.update(); return o


def main():
    fresh(); bpy.context.scene.cycles.device = "CPU"; out = []; quick = "quick" in sys.argv
    for i in range(5):
        full = rock(i, .024 if quick else .0135); print("rock", i, len(full.data.polygons), "faces")
        for k, count in enumerate((3650, 800, 180)):
            if k == 2: m = full.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .07; full = join([full], f'far{i}')  # closes clefts too fine for the far shape
            o = thin(full, count, f"r{i}_LOD{k}", (66, 60, 40)[k])
            # UVs as on a rock 10 m in radius: the scene multiplies them by (its radius / 10), and the pack step's rounding stays fine enough.
            stone_uv(o, 1); out.append(o)
        bpy.data.objects.remove(full, do_unlink=True)
    for i, o in enumerate(out): o.location = (i // 3 * 40, i % 3 * 40, 0)  # apart, or they would shade each other
    bpy.context.view_layer.update(); bake_vertex(out, .7)
    for i, o in enumerate(out): tone(o, lambda p, i=i // 3: .5 + .5 * noise3(p, 1.8, 3, 900 + i) + .25 * (beds(p @ (np.array(SHAPES[i][5][2], np.float32) / np.linalg.norm(SHAPES[i][5][2])), SHAPES[i][5][0], 500 + i) - .5)); o.location = (0, 0, 0); settle(o)
    bpy.context.view_layer.update(); export("rocks", out)
    for o in out: k = int(o.name[-1]); i = int(o.name[1]); o.location = (i * 2.15, 0, -2.2 * k); o.rotation_euler = (.2, .1, i * 1.3)
    bpy.context.scene.cycles.device = "GPU"; preview("rock", [((4.3, -14, -.6), (4.3, 0, -1.6), 28), ((1.2, -4.6, .8), (1.1, 0, 0), 28), ((7.5, -4.6, .8), (7.5, 0, 0), 28), ((4.3, -2.7, .5), (4.3, 0, 0), 38)], exposure=.8, samples=24)


if __name__ == "__main__": main()
