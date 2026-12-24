# Models the astronaut and bakes his look into textures the browser can draw live.
# Blender -b -P art/models/build.py -- astronaut <texture size>
# Writes art/bake/<name>.glb (shape only) and art/bake/<name>-{color,orm,normal,glow}.png. scripts/pack.mjs shrinks them.
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Vector as V, noise

NAME, SIZE = sys.argv[-2], int(sys.argv[-1])
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bake", "")
pi = math.pi
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"; prefs.get_devices()
for d in prefs.devices: d.use = d.type == "METAL"
sc.cycles.device = "GPU"
random.seed(7)

# ---------- materials: each keeps the sockets it feeds, so they can be baked one by one
MATS = []
class Mat:
    def __init__(s, name, color, rough, metal=0, panels=None, wear=0.0, wear_color=(.32, .34, .38), dirt=.25, weave=0, glow=None, grid=None, bevel=.012, folds=0):
        m = s.m = bpy.data.materials.new(name); m.use_nodes = True; N = s.N = m.node_tree.nodes; s.L = m.node_tree.links
        b = N["Principled BSDF"]; s.out = N["Material Output"]; s.b = b
        tc = N.new("ShaderNodeTexCoord").outputs["Object"]
        col = s.rgb(color); r = s.val(rough); height = None
        big, fine = s.noise(tc, 1.7, 6), s.noise(tc, 26, 5)
        if panels: # (axis, squares around, length of a panel): lines running round a turned hull
            axis, around, length = panels
            x = N.new("ShaderNodeSeparateXYZ"); s.L.new(tc, x.inputs[0]); a = [x.outputs[i] for i in range(3)]; u = a.pop("xyz".index(axis))
            ang = s.math("MULTIPLY", s.math("DIVIDE", s.math("ARCTAN2", a[0], a[1]), s.val(2 * pi)), s.val(around))
            c = N.new("ShaderNodeCombineXYZ"); s.L.new(s.math("DIVIDE", u, s.val(length)), c.inputs[0]); s.L.new(ang, c.inputs[1])
            k = N.new("ShaderNodeTexBrick"); s.L.new(c.outputs[0], k.inputs["Vector"]); k.offset = .31
            for n, v in (("Scale", 1), ("Mortar Size", .0045), ("Mortar Smooth", .4), ("Brick Width", 1), ("Row Height", 1), ("Bias", 0)): k.inputs[n].default_value = v
            k.inputs["Color1"].default_value = (.25, .25, .25, 1); k.inputs["Color2"].default_value = (.9, .9, .9, 1); k.inputs["Mortar"].default_value = (.5, .5, .5, 1)
            line = k.outputs[1]; tone = s.bw(k.outputs[0])
            col = s.mix(s.math("MULTIPLY", tone, s.val(.10)), col, s.rgb(tuple(v * .62 for v in color))); col = s.mix(s.math("MULTIPLY", line, s.val(.62)), col, s.rgb((.012, .016, .03)))
            r = s.math("ADD", r, s.math("MULTIPLY", s.math("SUBTRACT", tone, s.val(.5)), s.val(.22))); height = s.math("MULTIPLY", line, s.val(-1))
        if grid: # small dark cells, for solar wings
            k = N.new("ShaderNodeTexBrick"); s.L.new(tc, k.inputs["Vector"]); k.offset = 0
            for n, v in (("Scale", grid), ("Mortar Size", .03), ("Mortar Smooth", .1), ("Brick Width", 1), ("Row Height", 1)): k.inputs[n].default_value = v
            col = s.mix(k.outputs[1], s.mix(s.math("MULTIPLY", s.noise(tc, 9, 1), s.val(.5)), col, s.rgb((.01, .05, .32))), s.rgb((.55, .58, .66))); height = s.math("MULTIPLY", k.outputs[1], s.val(.6))
        if dirt:
            g = s.ramp(big, .45, .72); col = s.mix(s.math("MULTIPLY", g, s.val(dirt)), col, s.rgb(tuple(v * .45 for v in color)))
            r = s.math("ADD", r, s.math("MULTIPLY", s.math("SUBTRACT", fine, s.val(.5)), s.val(.18 + dirt * .4)))
        if wear: # paint rubbed off along edges, broken up by noise
            bv = N.new("ShaderNodeBevel"); bv.samples = 8; bv.inputs[0].default_value = .035; ge = N.new("ShaderNodeNewGeometry"); d = N.new("ShaderNodeVectorMath"); d.operation = "DOT_PRODUCT"; s.L.new(bv.outputs[0], d.inputs[0]); s.L.new(ge.outputs["Normal"], d.inputs[1])
            e = s.math("MULTIPLY", s.ramp(d.outputs["Value"], .985, .90), s.ramp(s.noise(tc, 14, 8), .44, .58)); e = s.math("MULTIPLY", e, s.val(wear)); col = s.mix(e, col, s.rgb(wear_color)); metal_in = s.math("MAXIMUM", s.val(metal), s.math("MULTIPLY", e, s.val(.9)))
        else: metal_in = s.val(metal)
        # surface: panel lines, dents, folds and weave as one bump
        n = N.new("ShaderNodeBevel"); n.samples = 8; n.inputs[0].default_value = bevel; nrm = n.outputs[0]
        def bump(h, strength, dist, nrm):
            q = N.new("ShaderNodeBump"); q.inputs["Strength"].default_value = strength; q.inputs["Distance"].default_value = dist; s.L.new(h, q.inputs["Height"]); s.L.new(nrm, q.inputs["Normal"]); return q.outputs[0]
        if height: nrm = bump(height, .9, .012, nrm)
        if not folds and not weave: nrm = bump(s.noise(tc, 3.2, 3), .10, .05, nrm)
        if folds:
            nrm = bump(s.noise(tc, 4.5, 3, 1.6), folds, .09, nrm); nrm = bump(s.noise(tc, 15, 4, .8), folds * .45, .03, nrm)
        if weave:
            w = [N.new("ShaderNodeTexWave") for _ in range(2)]
            for i, q in enumerate(w): q.bands_direction = "XZ"[i]; q.inputs["Scale"].default_value = weave; s.L.new(tc, q.inputs["Vector"])
            nrm = bump(s.math("MULTIPLY", w[0].outputs[1], w[1].outputs[1]), .28, .004, nrm)
        s.color, s.rough, s.metal, s.normal = col, r, metal_in, nrm; s.glow = s.rgb(glow) if glow else s.rgb((0, 0, 0)); s.L.new(nrm, b.inputs["Normal"]); MATS.append(s)
    def rgb(s, c): n = s.N.new("ShaderNodeRGB"); n.outputs[0].default_value = (*c, 1); return n.outputs[0]
    def val(s, v): n = s.N.new("ShaderNodeValue"); n.outputs[0].default_value = v; return n.outputs[0]
    def math(s, op, a, b): n = s.N.new("ShaderNodeMath"); n.operation = op; s.L.new(a, n.inputs[0]); s.L.new(b, n.inputs[1]); return n.outputs[0]
    def noise(s, v, scale, detail, warp=0): n = s.N.new("ShaderNodeTexNoise"); s.L.new(v, n.inputs["Vector"]); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = detail; n.inputs["Distortion"].default_value = warp; return n.outputs[0]
    def ramp(s, v, lo, hi): n = s.N.new("ShaderNodeMapRange"); n.interpolation_type = "SMOOTHSTEP"; s.L.new(v, n.inputs[0]); n.inputs[1].default_value = lo; n.inputs[2].default_value = hi; return n.outputs[0]
    def bw(s, v): n = s.N.new("ShaderNodeRGBToBW"); s.L.new(v, n.inputs[0]); return n.outputs[0]
    def mix(s, f, a, b): n = s.N.new("ShaderNodeMixRGB"); s.L.new(f, n.inputs[0]); s.L.new(a, n.inputs[1]); s.L.new(b, n.inputs[2]); return n.outputs[0]

# ---------- shapes
def link(name, data): o = bpy.data.objects.new(name, data); sc.collection.objects.link(o); return o
def finish(o, m, smooth=True):
    o.data.materials.append(m.m)
    if o.type == "MESH":
        for f in o.data.polygons: f.use_smooth = smooth
    return o
def bevel(o, w, seg=4, angle=.6): q = o.modifiers.new("b", "BEVEL"); q.width = w; q.segments = seg; q.limit_method = "ANGLE"; q.angle_limit = angle; q.harden_normals = False; return o
def ball(p, r, m, s=(1, 1, 1), seg=40): bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=p); o = bpy.context.object; o.scale = s; return finish(o, m)
def box(p, size, m, b=.05, rot=(0, 0, 0), seg=4): bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=rot); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return finish(bevel(o, b, seg), m)
def disc(p, d, r, h, m, b=.02, r2=None, seg=64):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r if r2 is None else r2, depth=h, location=p); o = bpy.context.object; o.rotation_euler = V(d).to_track_quat("Z", "Y").to_euler(); return finish(bevel(o, b), m)
def ring(p, d, R, w, m, seg=96, seg2=16): bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=w, major_segments=seg, minor_segments=seg2, location=p); o = bpy.context.object; o.rotation_euler = V(d).to_track_quat("Z", "Y").to_euler(); return finish(o, m)
def tube(pts, w, m, closed=False, res=5):
    c = bpy.data.curves.new("t", "CURVE"); c.dimensions = "3D"; c.bevel_depth = w; c.bevel_resolution = res; c.use_fill_caps = True; s = c.splines.new("POLY"); s.points.add(len(pts) - 1)
    for q, p in zip(s.points, pts): q.co = (*p, 1)
    s.use_smooth = True; s.use_cyclic_u = closed; return finish(link("t", c), m)
def mesh(vs, fs, m, smooth=True, name="m"): me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); return finish(link(name, me), m, smooth)
def grid(fn, nu, nv, m, wrap):
    n = nv if wrap else nv + 1; vs = [fn(i / nu, j / nv) for i in range(nu + 1) for j in range(n)]; fs = []
    for i in range(nu):
        for j in range(nv): a = i * n + j; b = i * n + (j + 1) % n; fs.append((a, b, b + n, a + n))
    o = mesh(vs, fs, m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def turn(profile, m, axis="x", seg=96, smooth=8): # a shape turned on a lathe from (along, radius) points
    P = []
    for (a, r), (c, d) in zip(profile, profile[1:]): P += [(a + (c - a) * t / smooth, r + (d - r) * t / smooth) for t in range(smooth)]
    P.append(profile[-1])
    def f(u, v): a, r = P[round(u * (len(P) - 1))]; x, y = r * math.cos(2 * pi * v), r * math.sin(2 * pi * v); return (a, x, y) if axis == "x" else (x, y, a)
    return grid(f, len(P) - 1, seg, m, True)
def curve(pts, n=48, floor=0): # Catmull-Rom through points. Hull outlines are radii, so they never dip below 0; other shapes pass floor=None
    out = []; Q = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(Q) - 2):
        for k in range(n // (len(pts) - 1)):
            t = k / (n // (len(pts) - 1)); a, b, c, d = (np.array(Q[i + j - 1]) for j in range(4)); out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return [(a, r if floor is None else max(r, floor)) for a, r in out] + [pts[-1]]
def outward(o): # a closed part that is inside out would vanish in the browser, which skips back faces
    bm = bmesh.new(); bm.from_mesh(o.data)
    if all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True) * o.matrix_world.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(o.data)
    bm.free()
def join(objs, name, origin=(0, 0, 0)):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.convert(target="MESH")
    for o in objs: outward(o)
    bpy.ops.object.join(); o = bpy.context.object
    bpy.ops.object.transform_apply(); sc.cursor.location = origin; bpy.ops.object.origin_set(type="ORIGIN_CURSOR"); o.name = o.data.name = name; return o
def rot(objs, fn):
    bpy.context.view_layer.update() # or the newest object still reports its unturned position
    for o in objs: o.matrix_world = fn @ o.matrix_world

# ---------- helmet shape shared by the astronaut and the ship's cockpit
sp = lambda v: math.copysign(abs(v) ** .74, v)
AX, AZ, CZ = .77, .60, -.04
def surf(x, z, off): y = -math.sqrt(max(0, 1 - x * x - z * z)); k = 1 + off; return (x * k, y * k, z * k)
def visor(m, nu=28, nv=112): return grid(lambda u, v: surf(AX * u * sp(math.cos(2 * pi * v)), CZ + AZ * u * sp(math.sin(2 * pi * v)), .115 * (1 - u ** 2.4)), nu, nv, m, True)
def rim(k, off, w, m): return tube([surf(AX * k * sp(math.cos(2 * pi * j / 160)), CZ + AZ * k * sp(math.sin(2 * pi * j / 160)), off) for j in range(160)], w, m, True)

GOLD = Mat("gold", (1, .50, .035), .06, 1, dirt=0); SKIN = {}
def astronaut():
    shell = Mat("shell", (.80, .82, .86), .26, dirt=.10); suit = Mat("suit", (.76, .78, .83), .74, dirt=.16, weave=52, folds=.20, bevel=.03); blue = Mat("blue", (0, .075, .80), .46, dirt=.12, weave=60, folds=.16)
    metal = Mat("bluemetal", (0, .16, 1), .24, 1, dirt=.1, wear=.5); rubber = Mat("rubber", (.008, .010, .018), .46, dirt=.1); light = Mat("light", (1, .5, .04), .3, glow=(1, .50, .05)); trim = Mat("trim", (0, .075, .80), .32, dirt=.1)
    H = [ball((0, 0, 0), 1, shell, seg=112), rim(1.0, .012, .034, rubber), rim(1.065, .022, .030, metal), rim(1.155, .012, .066, shell)]
    for s in (-1, 1): H += [disc((s * .985, .08, -.04), (s, 0, 0), .30, .16, shell, .05), disc((s * 1.07, .08, -.04), (s, 0, 0), .225, .10, trim, .035)]
    v = [visor(GOLD)]
    head = join(H, "head"); vis = join(v, "visor")
    for o in (head, vis):
        o.scale = (1.06, 1, .98); o.location = (0, 0, .98); bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.transform_apply(); sc.cursor.location = (0, 0, .10); bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    vis.parent = head; vis.matrix_parent_inverse = head.matrix_world.inverted()
    arms = {-1: ((-.68, -.10, -.32), (-.90, -.32, -.42), (-1.06, -.44, -.44)), 1: ((.68, -.14, -.20), (.92, -.36, -.10), (1.05, -.48, .02))}
    legs = {-1: ((-.22, -.10, -.90), (-.27, .14, -1.08)), 1: ((.22, -.22, -.84), (.25, -.10, -1.08))}
    bones = {"chest": ((0, 0, -.42), (0, 0, -.12))}; P = []; rigid = []
    def cap(a, b, r1, r2):
        for i in range(9): t = i / 8; P.append(ball(V(a).lerp(V(b), t), r1 + (r2 - r1) * t, suit, seg=24))
    cap((0, 0, -.20), (0, 0, -.52), .30, .29); cap((-.20, 0, -.16), (.20, 0, -.16), .19, .19)
    for s, n in ((-1, "R"), (1, "L")):
        e, w, h = map(V, arms[s]); sh = V((s * .31, 0, -.17)); cap(sh, e, .165, .145); cap(e, w, .145, .125); f = (h - w).normalized(); bones["arm" + n] = (sh, e); bones["fore" + n] = (e, w + f * .28)
        d = (w - e).normalized(); c = w + f * .13; side = f.cross(V((0, -1, 0))).normalized(); a = c - side * s * .07; b = c - side * s * .165 + f * .075
        hand = [ring(w, d, .118, .034, metal, 48), ball(c, .125, blue, (1, .86, 1.05)), ball(c + f * .075, .118, blue, (1, .84, 1)), tube([a.lerp(b, i / 4) for i in range(5)], .042, blue), ball(b, .042, blue, seg=20)]; rigid += [(o, "fore" + n) for o in hand]
        k, a = map(V, legs[s]); hip = V((s * .15, 0, -.60)); cap(hip, k, .185, .165); cap(k, a, .165, .155); d = (a - k).normalized(); bones["leg" + n] = (hip, k); bones["shin" + n] = (k, a + d * .15)
        boot = box(a + d * .09 + V((0, -.055, 0)), (.31, .42, .22), blue, .10, (math.atan2(d.y, -d.z), 0, s * .12), 6); rigid += [(ring(a, d, .158, .034, metal, 48), "shin" + n), (boot, "shin" + n)]
    rigid += [(o, "chest") for o in (ring((0, 0, .02), (0, 0, 1), .36, .05, metal), ring((0, 0, -.05), (0, 0, 1), .35, .05, shell), box((0, .36, -.26), (.86, .34, .80), shell, .10, seg=6), ball((-.12, -.315, -.30), .034, light, (1, .5, 1), 20))]
    o = join(P, "suit"); q = o.modifiers.new("r", "REMESH"); q.mode = "VOXEL"; q.voxel_size = .016; q.use_smooth_shade = True; q = o.modifiers.new("s", "SMOOTH"); q.iterations = 16; q.factor = .6
    t = bpy.data.textures.new("folds", "CLOUDS"); t.noise_scale = .28; q = o.modifiers.new("d", "DISPLACE"); q.texture = t; q.strength = .035; q = o.modifiers.new("dec", "DECIMATE"); q.ratio = .28
    bpy.ops.object.convert(target="MESH")
    def seg_dist(p, a, b): a, b = V(a), V(b); t = max(0, min(1, (p - a).dot(b - a) / (b - a).length_squared)); return (p - a.lerp(b, t)).length
    for n in bones: o.vertex_groups.new(name=n)
    for vert in o.data.vertices:
        w = {n: 1 / (seg_dist(vert.co, *b) - (.10 if n == "chest" else 0.0) if seg_dist(vert.co, *b) > .16 else .06) ** 5 for n, b in bones.items()}; top = sorted(w.items(), key=lambda k: -k[1])[:4]; tot = sum(x for _, x in top)
        for n, x in top: o.vertex_groups[n].add([vert.index], x / tot, "REPLACE")
    for r, n in rigid:
        bpy.ops.object.select_all(action="DESELECT"); r.select_set(True); bpy.context.view_layer.objects.active = r; bpy.ops.object.convert(target="MESH"); g = r.vertex_groups.new(name=n); g.add(range(len(r.data.vertices)), 1, "REPLACE")
    body = join([o] + [r for r, _ in rigid], "body")
    arm = link("rig", bpy.data.armatures.new("rig")); bpy.ops.object.select_all(action="DESELECT"); arm.select_set(True); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode="EDIT")
    for n, (a, b) in bones.items(): e = arm.data.edit_bones.new(n); e.head, e.tail = a, b
    for n in "RL": arm.data.edit_bones["arm" + n].parent = arm.data.edit_bones["leg" + n].parent = arm.data.edit_bones["chest"]; arm.data.edit_bones["fore" + n].parent = arm.data.edit_bones["arm" + n]; arm.data.edit_bones["shin" + n].parent = arm.data.edit_bones["leg" + n]
    bpy.ops.object.mode_set(mode="OBJECT"); SKIN["body"] = arm
    return [head, body], [vis], [arm]

baked, plain_, extra = astronaut()
# ---------- unwrap everything into one square, then bake each map
for o in baked: # spread apart so parts never shade each other in the baked shadows
    if o.name == "shard": o.location = (0, -9, 0)
bpy.ops.object.select_all(action="DESELECT")
for o in baked: o.select_set(True)
bpy.context.view_layer.objects.active = baked[0]; bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.05, island_margin=.0015, area_weight=.3); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0015, rotate=True); bpy.ops.object.mode_set(mode="OBJECT")
def bake(kind, samples, pick=None, color=False):
    img = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=not color); img.colorspace_settings.name = "sRGB" if color else "Non-Color"
    for m in MATS:
        n = m.N.new("ShaderNodeTexImage"); n.image = img; m.N.active = n
        if pick: e = m.N.new("ShaderNodeEmission"); m.L.new(getattr(m, pick), e.inputs[0]); m.L.new(e.outputs[0], m.out.inputs[0])
        else: m.L.new(m.b.outputs[0], m.out.inputs[0])
    sc.cycles.samples = samples; bpy.ops.object.bake(type="EMIT" if pick else kind, margin=6, use_clear=True); print("baked", kind, flush=True); return img
def px(img): a = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(-1, 4)
def save(img, name): img.filepath_raw = OUT + f"{NAME}-{name}.png"; img.file_format = "PNG"; img.save()
color = bake("color", 4, "color", True); glow = bake("glow", 1, "glow", True); normal = bake("NORMAL", 16)
sc.world = bpy.data.worlds.new("w"); sc.world.light_settings.distance = 1.2; ao, rough, metal = bake("AO", 48), bake("rough", 4, "rough"), bake("metal", 2, "metal")
orm = bpy.data.images.new("orm", SIZE, SIZE); orm.colorspace_settings.name = "Non-Color"; a = px(ao).copy(); a[:, 1] = px(rough)[:, 0]; a[:, 2] = px(metal)[:, 0]; a[:, 3] = 1; orm.pixels.foreach_set(np.clip(a, 0, 1).ravel())
for img, n in ((color, "color"), (glow, "glow"), (normal, "normal"), (orm, "orm")): save(img, n)
for i, o in enumerate(baked):
    if NAME == "rock" or o.name == "shard": o.location = (0, 0, 0)
for o in baked + plain_:
    o.data.materials.clear()
    if o.name in SKIN: q = o.modifiers.new("rig", "ARMATURE"); q.object = SKIN[o.name]; o.parent = SKIN[o.name]
    o.select_set(True)
for o in extra: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT + NAME + ".glb", export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_apply=False, export_materials="NONE")
print("tris", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in baked + plain_}, flush=True)
