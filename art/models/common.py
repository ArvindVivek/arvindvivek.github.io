"""Shared tools for every model of the open world (DESIGN.md section 7). A builder script imports them:
    import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *
and is run with: Blender -b --python-exit-code 1 -P art/models/<script>.py
Model in meters, Z up, front toward -Y. Everything is written to art/bake/ (not in git); scripts/pack.mjs then shrinks it into public/space/."""
import bpy, bmesh, json, math, os, random
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector as V, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(ROOT, "art", "bake"); TEX = os.path.join(OUT, "tex"); os.makedirs(TEX, exist_ok=True)
pi = math.pi
# Meters per UV unit. trim, leaf, water and film have UVs of their own.
SCALE = {"hull": 8, "hullblack": 8, "mech": 4, "trim": 4, "stone": 6, "rock": 10, "floor": 3, "bark": 1, "leaf": 1, "foil": 1, "solar": 1, "glass": 4, "water": 1, "film": 1, "lampgold": 1, "lampice": 1, "void": 4}
STRIPS = {"windows": (0, .375), "louvers": (.375, .5625), "pipes": (.5625, .6875), "cables": (.6875, .8125), "light": (.8125, .875), "step": (.875, .9375), "bolts": (.9375, .96875), "bevel": (.96875, 1)}
LOOK = {"hull": ((.40, .43, .48), .45, 0), "hullblack": ((.012, .014, .018), .22, 0), "mech": ((.045, .055, .075), .42, .8), "trim": ((.07, .08, .10), .45, .7), "stone": ((.010, .013, .020), .45, 0), "rock": ((.035, .040, .052), .85, 0), "floor": ((.012, .014, .018), .10, 0), "bark": ((.62, .57, .49), .7, 0), "leaf": ((.85, .45, .08), .5, 0), "foil": ((1, .62, .20), .28, 1), "solar": ((.012, .02, .06), .2, .3), "glass": ((.5, .6, .7), .05, 0), "water": ((.004, .008, .014), .02, 0), "film": ((.2, .4, .9), .3, 0), "lampgold": ((1, .5, .1), .5, 0), "lampice": ((.35, .55, 1), .5, 0), "void": ((0, 0, 0), 1, 0)}


def fresh(seed=7):
    """An empty scene with Cycles on the graphics chip."""
    bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(seed); np.random.seed(seed); sc = bpy.context.scene; sc.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices: d.use = d.type == "METAL"
    sc.cycles.device = "GPU"; return sc


def slot(name):
    """The material with this slot name (section 7.3). The site puts the real one in its place."""
    if name not in SCALE: raise ValueError(f"unknown slot {name}")
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; c, r, k = LOOK[name]; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = r; b.inputs["Metallic"].default_value = k
    if name.startswith("lamp"): b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = 6
    return m


def obj(name, verts, faces, slots="hull", face_slots=None, smooth=False):
    """A mesh from plain lists. `slots` is one name or a list; `face_slots` gives each face its index into it."""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for s in ([slots] if isinstance(slots, str) else slots): me.materials.append(slot(s))
    if face_slots is not None: me.polygons.foreach_set("material_index", np.asarray(face_slots, dtype=np.int32))
    if smooth: me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), dtype=bool))
    me.update(); return o


def join(objs, name):
    """One object out of many: modifiers and transforms applied, material slots merged by name."""
    dg = bpy.context.evaluated_depsgraph_get(); bpy.context.view_layer.update(); bm = bmesh.new(); names = []; lay = None
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: me.flip_normals()
        own = [m.name.split(".")[0] for m in me.materials] or ["hull"]
        for n in own:
            if n not in names: names.append(n)
        idx = np.zeros(len(me.polygons), dtype=np.int32); me.polygons.foreach_get("material_index", idx); lut = np.array([names.index(n) for n in own], dtype=np.int32); idx = lut[np.clip(idx, 0, len(own) - 1)]
        me.materials.clear(); [me.materials.append(slot(n)) for n in names]; me.polygons.foreach_set("material_index", idx); bm.from_mesh(me); bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); [me.materials.append(slot(n)) for n in names]
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o


def bevel(o, width=.02, segments=2, angle=35):
    """Rounded edges that catch the light, with clean shading on the flats."""
    m = o.modifiers.new("bevel", "BEVEL"); m.width = width; m.segments = segments; m.limit_method = "ANGLE"; m.angle_limit = math.radians(angle); m.harden_normals = True; o.data.polygons.foreach_set("use_smooth", np.ones(len(o.data.polygons), dtype=bool)); return o


def _arrays(me):
    n = len(me.loops); lv = np.empty(n, dtype=np.int32); me.loops.foreach_get("vertex_index", lv); co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get("co", co)
    tot = np.empty(len(me.polygons), dtype=np.int32); me.polygons.foreach_get("loop_total", tot); nr = np.empty(len(me.polygons) * 3, dtype=np.float32); me.polygons.foreach_get("normal", nr); mi = np.empty(len(me.polygons), dtype=np.int32); me.polygons.foreach_get("material_index", mi)
    return lv, co.reshape(-1, 3), np.repeat(np.arange(len(tot)), tot), nr.reshape(-1, 3), mi


def box_uv(o, skip=("trim", "leaf", "water", "film", "bark")):
    """UVs pressed on from the six sides at each slot's own scale. Faces of the slots in `skip` keep the UVs they have."""
    me = o.data; uv = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap"); lv, co, lp, nr, mi = _arrays(me); names = [m.name.split(".")[0] for m in me.materials]; old = np.empty(len(lv) * 2, dtype=np.float32); uv.data.foreach_get("uv", old); old = old.reshape(-1, 2)
    scale = np.array([SCALE[n] for n in names], dtype=np.float32)[mi][lp]; keep = np.array([n in skip for n in names])[mi][lp]; p, n = co[lv], nr[lp]; ax = np.abs(n).argmax(1); s = np.sign(np.take_along_axis(n, ax[:, None], 1))[:, 0]; s[s == 0] = 1
    u = np.where(ax == 0, p[:, 1] * s, np.where(ax == 1, -p[:, 0] * s, p[:, 0] * s)); v = np.where(ax == 2, p[:, 1], p[:, 2]); new = np.stack([u, v], 1) / scale[:, None]
    if (~keep).any(): new -= np.round(new[~keep].mean(0))
    new[keep] = old[keep]; uv.data.foreach_set("uv", new.astype(np.float32).ravel()); me.update(); return o


def trim_uv(o, faces, strip, along):
    """Lays faces on one strip of the trim sheet. `along` is the direction the strip runs, in the object's space; across it, the faces fill the strip."""
    me = o.data; uv = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap"); a, b = STRIPS[strip]; pad = 8 / 2048; a, b = a + pad, b - pad; along = V(along).normalized()
    for f in faces:
        p = me.polygons[f]; side = p.normal.cross(along); side = side.normalized() if side.length > 1e-6 else V((0, 0, 1)); q = [(me.vertices[me.loops[l].vertex_index].co.dot(along) / SCALE["trim"], me.vertices[me.loops[l].vertex_index].co.dot(side)) for l in p.loop_indices]
        lo, hi = min(y for _, y in q), max(y for _, y in q); off = math.floor(min(x for x, _ in q))
        for l, (x, y) in zip(p.loop_indices, q): uv.data[l].uv = (x - off, a + (b - a) * (y - lo) / max(hi - lo, 1e-6))
    return o


def bake_vertex(objs, distance=6, samples=48, wear=True, others=()):
    """Fills the color attribute `Col`: R open sky, G worn edges, B one random value per loose part. `others` only cast shade."""
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.world = sc.world or bpy.data.worlds.new("w"); sc.world.light_settings.distance = distance; sc.render.bake.target = "VERTEX_COLORS"
    hidden = [o for o in sc.objects if o.type == "MESH" and o not in objs and o not in others]; [setattr(o, "hide_render", True) for o in hidden]
    for o in objs:
        me = o.data; c = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER"); me.color_attributes.active_color = c; me.color_attributes.render_color_index = list(me.color_attributes).index(c)
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type="AO")
        lv, co, lp, _, _ = _arrays(me); col = np.empty(len(lv) * 4, dtype=np.float32); c.data.foreach_get("color", col); col = col.reshape(-1, 4); col[:, 0] = np.clip(col[:, 0], 0, 1)
        bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); part = np.zeros(len(bm.verts), dtype=np.float32); edge = np.zeros(len(bm.verts), dtype=np.float32); seen = np.zeros(len(bm.verts), dtype=bool); rnd = random.Random(len(bm.verts))
        for v in bm.verts:
            if seen[v.index]: continue
            val, stack = rnd.random(), [v]; seen[v.index] = True
            while stack:
                q = stack.pop(); part[q.index] = val
                for e in q.link_edges:
                    w = e.other_vert(q)
                    if not seen[w.index]: seen[w.index] = True; stack.append(w)
        if wear:
            for v in bm.verts:
                k = max((e.calc_face_angle_signed(0) for e in v.link_edges if len(e.link_faces) == 2), default=0); edge[v.index] = max(0, min(1, (k - .25) / .7)) * (.35 + .65 * max(0, min(1, noise.noise(v.co * .35) * 1.6 + .5)))
        bm.free(); col[:, 1] = edge[lv]; col[:, 2] = part[lv]; col[:, 3] = 1; c.data.foreach_set("color", col.ravel()); me.update()
    [setattr(o, "hide_render", False) for o in hidden]


def empty(name, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), **extras):
    """A named point the site reads: pivots, lights, nozzles, colliders, triggers (section 7.2). `rot` in radians, or a Quaternion."""
    o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o); o.location = at; o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    if isinstance(rot, Quaternion): o.rotation_mode = "QUATERNION"; o.rotation_quaternion = rot
    else: o.rotation_euler = rot
    for k, v in extras.items(): o[k] = v
    bpy.context.view_layer.update(); return o


def hang(child, pivot):
    """Makes `child` move with `pivot` without shifting it."""
    bpy.context.view_layer.update(); child.parent = pivot; child.matrix_parent_inverse = pivot.matrix_world.inverted(); return child


class Placements:
    """Where kit parts go. Give Blender matrices; the file holds three.js ones."""
    TURN = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    def __init__(s, kit): s.kit, s.sets = kit, {}
    def place(s, node, group, matrix):
        t, q, k = (s.TURN @ matrix @ s.TURN.inverted()).decompose(); s.sets.setdefault((node, group), []).extend(round(x, 4) for x in (*t, q.x, q.y, q.z, q.w, *k))
    def save(s, name): json.dump({"kit": s.kit, "sets": [{"node": n, "group": g, "m": m} for (n, g), m in s.sets.items()]}, open(os.path.join(OUT, name + ".json"), "w"), separators=(",", ":")); print(name, "placements", sum(len(m) for m in s.sets.values()) // 10)


def export(file, objs):
    """Writes art/bake/<file>.glb with these objects and everything they hang on. Triangles per object are printed."""
    want = set(objs)
    for o in list(want):
        while o.parent: o = o.parent; want.add(o)
    bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in want]; print(file, {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sorted(want, key=lambda o: o.name) if o.type == "MESH"})
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, file + ".glb"), use_selection=True, export_format="GLB", export_yup=True, export_apply=False, export_extras=True, export_materials="EXPORT", export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_animations=False, export_image_format="NONE")


# ---------- textures: seamless pictures from numpy arrays, row 0 at the bottom (V = 0)
def tile_noise(size, cells, octaves=5, seed=0, gain=.5):
    """Seamless fractal noise in 0..1, `cells` across at the first octave."""
    r = np.random.RandomState(seed); out = np.zeros((size, size), dtype=np.float32); amp, total = 1.0, 0.0
    for _ in range(octaves):
        c = min(cells, size); g = r.rand(c, c).astype(np.float32); t = np.arange(size, dtype=np.float32) * c / size; i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f); j = (i + 1) % c; i %= c
        a = g[i] * (1 - f)[:, None] + g[j] * f[:, None]; out += amp * (a[:, i] * (1 - f) + a[:, j] * f); total += amp; amp *= gain; cells *= 2
    out /= total; return (out - out.min()) / max(out.max() - out.min(), 1e-6)


def blur(a, px):
    """Seamless soft blur."""
    f = np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.rfftfreq(a.shape[1])[None] ** 2; return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (pi * px) ** 2 * f), a.shape).astype(np.float32)


def _png(path, a):
    a = np.clip(np.nan_to_num(a), 0, 1); h, w = a.shape[:2]; rgba = np.ones((h, w, 4), dtype=np.float32); rgba[..., :a.shape[2]] = a; im = bpy.data.images.new("x", w, h, alpha=True, float_buffer=False); im.alpha_mode = "CHANNEL_PACKED"; im.colorspace_settings.name = "Non-Color"; im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = path; im.file_format = "PNG"; im.save(); bpy.data.images.remove(im)


def save_set(name, height, color, rough, metal, ao=None, glow=None, meters=None, depth=.05, alpha=None):
    """Writes art/bake/tex/<name>-{color,normal,orm,glow}.png. `height` 0..1 spans `depth` meters over a tile `meters` wide; `color` is what the eye sees (sRGB)."""
    s = height.shape[0]; meters = meters or SCALE[name]; k = depth * s / meters; dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .5 * k; dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * .5 * k; n = 1 / np.sqrt(dx * dx + dy * dy + 1)
    if ao is None: ao = np.clip(1 - 5 * (blur(height, s / 90) - height) * k / 6 - 3 * (blur(height, s / 300) - height) * k / 6, .15, 1)
    full = lambda x: np.broadcast_to(np.asarray(x, dtype=np.float32), height.shape); p = os.path.join(TEX, name)
    _png(p + "-normal.png", np.stack([.5 - .5 * dx * n, .5 - .5 * dy * n, height], 2)); _png(p + "-orm.png", np.stack([full(ao), full(rough), full(metal)], 2)); _png(p + "-color.png", color if alpha is None else np.dstack([color, alpha]))
    if glow is not None: _png(p + "-glow.png", np.stack([glow] * 3, 2))
    print("set", name, s)


def _textured(m):
    n = m.name.split(".")[0]; base = os.path.join(TEX, "hull" if n == "hullblack" else n); t = m.node_tree; N, L = t.nodes, t.links; b = N["Principled BSDF"]; vc = N.new("ShaderNodeVertexColor"); vc.layer_name = "Col"; sp = N.new("ShaderNodeSeparateColor"); L.new(vc.outputs[0], sp.inputs[0])
    if n == "glass": b.inputs["Alpha"].default_value = .12
    if n == "hullblack": b.inputs["Coat Weight"].default_value = 1
    if not os.path.exists(base + "-color.png"): return
    def img(k, data): i = N.new("ShaderNodeTexImage"); i.image = bpy.data.images.load(f"{base}-{k}.png", check_existing=True); i.image.colorspace_settings.name = "Non-Color" if data else "sRGB"; return i
    c, o, nm = img("color", False), img("orm", True), img("normal", True); so = N.new("ShaderNodeSeparateColor"); L.new(o.outputs[0], so.inputs[0]); L.new(so.outputs[1], b.inputs["Roughness"]); L.new(so.outputs[2], b.inputs["Metallic"])
    tone = N.new("ShaderNodeMath"); tone.operation = "MULTIPLY_ADD"; tone.inputs[1].default_value = .16; tone.inputs[2].default_value = .88; L.new(sp.outputs[2], tone.inputs[0]); mu = N.new("ShaderNodeVectorMath"); mu.operation = "SCALE"; L.new(c.outputs[0], mu.inputs[0]); L.new(tone.outputs[0], mu.inputs["Scale"])
    if n == "hullblack": mu.inputs[0].default_value = (.012, .014, .018); L.remove(mu.inputs[0].links[0])
    L.new(mu.outputs[0], b.inputs["Base Color"]); sn = N.new("ShaderNodeSeparateColor"); L.new(nm.outputs[0], sn.inputs[0]); cb = N.new("ShaderNodeCombineColor"); L.new(sn.outputs[0], cb.inputs[0]); L.new(sn.outputs[1], cb.inputs[1]); cb.inputs[2].default_value = 1; q = N.new("ShaderNodeNormalMap"); L.new(cb.outputs[0], q.inputs["Color"]); L.new(q.outputs[0], b.inputs["Normal"])
    if n == "leaf": L.new(c.outputs[1], b.inputs["Alpha"])
    if os.path.exists(base + "-glow.png"): g = img("glow", True); L.new(g.outputs[0], b.inputs["Emission Strength"]); b.inputs["Emission Color"].default_value = (1, .55, .16, 1)


def preview(name, views, size=(1400, 800), samples=48, sun=(-.70, -.35, .62), placements=None, kit=(), exposure=0, tint=(.010, .016, .035)):
    """Pictures of the current scene in the site's light, to art/bake/preview/<name>-<i>.png. `views`: (eye, target, vertical field of view in degrees).
    A 1.9 m figure stands at each target given as a 4th item. `sun` points toward the sun, in Blender axes. `placements` with the `kit` objects shows the kit."""
    sc = bpy.context.scene; d = os.path.join(OUT, "preview"); os.makedirs(d, exist_ok=True); extra = []; [_textured(m) for m in bpy.data.materials if m.use_nodes and m.name.split(".")[0] in SCALE and "shown" not in m]; [m.__setitem__("shown", 1) for m in bpy.data.materials]
    w = sc.world or bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (*tint, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 1
    l = bpy.data.lights.new("sun", "SUN"); l.energy = 5; l.angle = .02; l.color = (1, .90, .76); o = bpy.data.objects.new("sun", l); sc.collection.objects.link(o); o.rotation_euler = V(sun).to_track_quat("Z", "Y").to_euler(); extra.append(o)
    l = bpy.data.lights.new("bounce", "SUN"); l.energy = .35; l.color = (.17, .36, .8); o = bpy.data.objects.new("bounce", l); sc.collection.objects.link(o); o.rotation_euler = (pi, 0, 0); extra.append(o)
    if placements:
        parts = {o.name: o for o in kit}
        for (n, _), m in placements.sets.items():
            for i in range(0, len(m), 10): o = bpy.data.objects.new("p", parts[n].data); sc.collection.objects.link(o); t = Matrix.LocRotScale(V(m[i:i + 3]), Quaternion((m[i + 6], *m[i + 3:i + 6])), V(m[i + 7:i + 10])); o.matrix_world = Placements.TURN.inverted() @ t @ Placements.TURN; extra.append(o)
    sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = "AgX"; sc.view_settings.exposure = exposure; sc.render.image_settings.file_format = "PNG"
    for i, (eye, at, fov, *man) in enumerate(views):
        c = bpy.data.cameras.new("c"); c.sensor_fit = "VERTICAL"; c.angle = math.radians(fov); c.clip_end = 6000; c.clip_start = .05; o = bpy.data.objects.new("c", c); sc.collection.objects.link(o); o.location = eye; o.rotation_euler = (V(at) - V(eye)).to_track_quat("-Z", "Y").to_euler(); sc.camera = o; extra.append(o); f = None
        if man: bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=man[0]); f = bpy.context.object; f.scale = (.45, .45, .95)
        sc.render.filepath = os.path.join(d, f"{name}-{i}.png"); bpy.ops.render.render(write_still=True)
        if f: bpy.data.objects.remove(f, do_unlink=True)
    for o in extra: bpy.data.objects.remove(o, do_unlink=True)
