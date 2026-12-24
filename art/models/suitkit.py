"""Thruster parts for the astronaut's suit (DESIGN.md 4 and 7.6): pack, boots, palms. Writes art/bake/suitkit.glb.
Run: Blender -b --python-exit-code 1 -P art/models/suitkit.py [-- look raw bend 0 1]     `bend` shows elbows and knees at 45 degrees
Everything is in the astronaut's own raw units (he is 3.2 tall there) and in his rest pose; the numbers under `the body` are copied from build.py.
Pack parts ride on the bone `chest`, palms on `foreL/R`, boots on `shinL/R`. His back faces +Y, his left is +X."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from needle import *

T = Matrix.Translation; R = lambda a, ax: Matrix.Rotation(math.radians(a), 4, ax)
# ---------- the body, from build.py
ARMS = {-1: ((-.68, -.10, -.32), (-.90, -.32, -.42), (-1.06, -.44, -.44)), 1: ((.68, -.14, -.20), (.92, -.36, -.10), (1.05, -.48, .02))}
LEGS = {-1: ((-.22, -.10, -.90), (-.27, .14, -1.08)), 1: ((.22, -.22, -.84), (.25, -.10, -1.08))}
SIDE = {1: "l", -1: "r"}


import functools; box, slab = functools.partial(box, seated=True), functools.partial(slab, seated=True)  # everything here lies on something: no hidden undersides
# He is 1.9 m tall and usually 8 m away: 8,000 triangles for all of it, so small parts are plain and round parts have few sides.
def ring(b, at, r0, r1, z0, z1, slot="mech", seg=16, bev=.006): lathe(b, [(r0, z0), (r1, z0 + bev), (r1, z1 - bev), (r0, z1)], seg, at, slot)
def bolt(b, at): lathe(b, [(.010, 0), (.008, .006), (0, .006)], 6, at, "mech")


def bell(b, at, r, length, seg=14, burner="lampice"):
    """A rocket nozzle whose mouth faces local +z: cooled wall with one band, rolled lip, stepped throat, burner deep inside."""
    lathe(b, [(r * .42, 0), (r * .70, length * .40), (r * .78, length * .42), (r * .80, length * .50), (r * .74, length * .52), (r * .96, length * .93)], seg, at, "mech"); lathe(b, [(r * .96, length * .93), (r * 1.05, length * .95), (r, length), (r * .92, length * .98)], seg, at, "hull")
    lathe(b, [(r * .92, length * .98), (r * .68, length * .38), (r * .58, length * .37), (r * .34, length * .10)], seg, at, "mech"); lathe(b, [(r * .34, length * .10), (0, length * .13)], 8, at, burner)


def jet(b, at, r, length): lathe(b, [(r * .6, 0), (r * 1.05, length * .9), (r, length), (r * .84, length)], 10, at, "hull"); lathe(b, [(r * .84, length), (r * .45, length * .2), (0, length * .2)], 10, at, "mech")


def nozzle_empty(name, at, size): return empty(name, at.translation, (at.to_3x3() @ R(180, "X").to_3x3()).to_quaternion(), size=round(size, 3))


def pack():
    """Worn over his plain pack, a box from y .19 to .53, 0.86 wide and 0.80 high around z = -.26. His helmet swings just above, so nothing in front of y = .55 rises over z = .11."""
    b = Build(); half = Build(); face = T((0, .525, -.26)) @ R(-90, "X") @ R(180, "Z")  # local x = his right to left as seen from behind, y up, z away from his back
    slab(b, [(-.30, -.40), (.30, -.40), (.415, -.27), (.415, .24), (.33, .355), (-.33, .355), (-.415, .24), (-.415, -.27)], .045, face, "mech", .010)
    # spine: a recessed channel with the gold line, ribs and a data block
    slab(b, [(-.058, -.36), (.058, -.36), (.058, .33), (-.058, .33)], .035, face @ T((0, 0, .045)), "mech", .006)
    for i in range(9): box(b, (.088, .018, .016), face @ T((0, -.31 + .066 * i, .080)), "mech", 0)
    box(b, (.020, .50, .008), face @ T((0, .015, .094)), "mech", 0); box(b, (.010, .47, .004), face @ T((0, .015, .102)), "lampgold", 0); box(b, (.075, .085, .040), face @ T((0, .315, .075)), "hull", .010); box(b, (.040, .012, .004), face @ T((0, .325, .115)), "lampice", 0)
    for s in (1,):
        q = face @ T((-.062, 0, .050)) @ R(-13, "Y")  # the shells fall away from the spine, so sun and bounce split on them. face-x runs toward his right, so his left is minus
        slab(half, [(-.325, .02), (-.325, .23), (-.255, .325), (-.012, .325), (-.012, -.035), (-.27, -.035)], .050, q, "hull", .012)
        slab(half, [(-.255, -.052), (-.012, -.052), (-.012, -.33), (-.165, -.33), (-.255, -.235)], .036, q, "hull", .010)
        # on the shell: a raised hatch, a long vent and a grab bar
        slab(half, [(-.285, .05), (-.285, .19), (-.235, .245), (-.155, .245), (-.155, .05)], .012, q @ T((0, 0, .050)), "hull", .005)
        box(half, (.050, .200, .006), q @ T((-.078, .17, .050)), "mech", 0); [box(half, (.050, .014, .012), q @ T((-.078, .090 + .0265 * i, .046)) @ R(-32, "X"), "mech", 0) for i in range(7)]
        tube(half, spline([tuple(q @ V(p)) for p in ((-.25, .022, .055), (-.25, .020, .085), (-.225, .020, .095), (-.115, .020, .095), (-.09, .020, .085), (-.09, .022, .055))], 1), .0085, 5)
        box(half, (.130, .100, .008), q @ T((-.105, -.135, .036)), "mech", .004); [box(half, (.112, .008, .013), q @ T((-.105, -.170 + .0175 * i, .040)), "mech", 0) for i in range(5)]
        for x, y in ((-.30, .035), (-.03, .305), (-.235, -.07)): bolt(half, q @ T((x, y, .050 if y > -.05 else .036)))
        # flank: a cheek plate, a slim tank held by two bands, a hose
        c = T((.425, .385, -.26)) @ R(90, "Y") @ R(90, "Z"); slab(half, [(-.15, -.33), (.15, -.36), (.15, .32), (.08, .355), (-.15, .30)], .030, c, "mech", .008)
        tank = T((.505, .455, -.47)); lathe(half, [(0, 0), (.036, .012), (.056, .055), (.056, .335), (.036, .378), (.016, .390), (.016, .415), (0, .415)], 12, tank, "hull"); [ring(half, tank, .054, .064, z, z + .026, "mech", 12, .004) for z in (.075, .285)]; [box(half, (.07, .026, .034), T((.465, .455, -.47 + z)), "mech", 0) for z in (.071, .281)]
        tube(half, spline([(.505, .455, -.06), (.500, .470, -.005), (.440, .500, .015), (.385, .540, .000)], 2), .011, 5); tube(half, spline([(.505, .455, -.465), (.500, .475, -.52), (.430, .52, -.60), (.330, .555, -.615)], 2), .013, 5)
        # main engine: a yoke, a gimbal ring, the bell. It blows down and back, so a lean forward becomes speed
        m = aim((.205, .575, -.640), (.10, .46, -.88)); lathe(half, [(.040, -.074), (.082, -.045), (.088, -.010), (.050, .030)], 14, m, "mech"); ring(half, m, .082, .108, -.030, .004, "hull", 14, .006); [box(half, (.030, .055, .060), m @ T((x, 0, -.044)), "mech", 0) for x in (-.112, .112)]; bell(half, m @ T((0, 0, .022)), .112, .200, 14)
        [tube(half, spline([tuple(m @ V((.070 * math.cos(a), .070 * math.sin(a), -.03))), tuple(m @ V((.104 * math.cos(a), .104 * math.sin(a), .05))), tuple(m @ V((.098 * math.cos(a), .098 * math.sin(a), .13)))], 1), .006, 4, "hull") for a in (.7, 1.57, 2.45)]
        box(half, (.20, .10, .13), T((.205, .52, -.665)), "mech", .014)
        # corner jets: one block above, one below, each blowing out and up or out and down
        for z, tilt, y in ((.035, 45, .46), (-.575, -45, .42)): d = V((1, 0, math.tan(math.radians(tilt)))); box(half, (.095, .13, .105), T((.445, y, z - .052)), "hull", .016); j = aim((.482, y, z + .028 * (1 if tilt > 0 else -1)), d, (0, 1, 0)); ring(half, j, .030, .050, -.02, .018, "mech", 10, .005); jet(half, j @ T((0, 0, .004)), .040, .058)
    b.merge(half); b.merge(half, mirror=True)
    # heat exchanger across the top, tilted back out of the helmet's way
    h = T((0, .600, .058)) @ R(-24, "X"); box(b, (.52, .10, .060), h, "mech", .010); [box(b, (.007, .108, .046), h @ T((-.225 + .025 * i, .004, .024)), "hull" if i % 6 == 0 else "mech", 0) for i in range(19) if abs(i - 9) > 1 and i % 2 == 0 or i in (1, 17)]
    return b


def jets_of_pack():
    out = []
    for s, n in ((1, "l"), (-1, "r")):
        m = aim((s * .205, .575, -.640), (s * .10, .46, -.88)); out.append(nozzle_empty("NZ_pack" + n, m @ T((0, 0, .222)), .22))
        for k, z, y in (("u", .035, .46), ("d", -.575, .42)): e = 1 if k == "u" else -1; j = aim((s * .482, y, z + .028 * e), (s, 0, e), (0, 1, 0)); out.append(nozzle_empty(f"NZ_{k}{n}", j @ T((0, 0, .062)), .08))
    return out


def boot(s):
    """A sole with a wide heel jet, side braces, and a cuff on the ankle ring."""
    b = Build(); k, a = V(LEGS[s][0]), V(LEGS[s][1]); d = (a - k).normalized(); f = T(a + d * .09 + V((0, -.055, 0))) @ Euler((math.atan2(d.y, -d.z), 0, s * .12)).to_matrix().to_4x4(); down = f @ T((0, 0, -.100)) @ R(180, "X")  # local z out of the sole, y toward his toes
    slab(b, [(-.105, -.225), (.105, -.225), (.165, -.165), (.165, .10), (.120, .222), (-.120, .222), (-.165, .10), (-.165, -.165)], .040, down, "mech", .010)
    slab(b, [(-.085, .075), (.085, .075), (.095, .115), (.078, .195), (-.078, .195), (-.095, .115)], .018, down @ T((0, 0, .040)), "hull", .006); [box(b, (.13, .010, .010), down @ T((0, .10 + .024 * i, .056)), "mech", 0) for i in range(4)]
    n = down @ T((0, -.075, .030)); ring(b, n, .092, .122, 0, .028, "hull", 16, .007); bell(b, n, .092, .062, 14, "lampgold"); [box(b, (.026, .034, .024), n @ R(45 + 90 * i, "Z") @ T((.118, 0, .004)), "mech", 0) for i in range(4)]
    for e in (-1, 1):  # braces up the sides, with the gold line at the heel
        t = f @ T((e * .152, .03, -.09)) @ R(e * 90, "Y") @ R(e * 90, "Z"); slab(b, [(-.15, 0), (.13, 0), (.13, .055), (.035, .155), (-.055, .155), (-.15, .060)], .024, t, "hull", .007); slab(b, [(-.045, .03), (.05, .03), (.028, .125), (-.035, .125)], .012, t @ T((0, 0, .024)), "mech", .004)
        box(b, (.080, .010, .005), t @ T((-.02 * e, .014, .024)), "lampgold", 0)
    box(b, (.20, .030, .12), f @ T((0, .205, -.075)), "hull", .010); [box(b, (.15, .012, .014), f @ T((0, .222, -.055 + .030 * i)), "mech", 0) for i in range(3)]
    c = aim(a, d, (0, 1, 0)); ring(b, c, .186, .206, -.035, .030, "mech", 18, .005); ring(b, c, .200, .214, -.018, .014, "hull", 18, .004)
    back = (V((0, 1, 0)) - d * d.y).normalized(); box(b, (.07, .075, .032), aim(a + back * .205, back, d), "mech", .007)
    return b, nozzle_empty("NZ_boot" + SIDE[s], n @ T((0, 0, .062)), .18)


def palm(s):
    """A round emitter in the palm on a strap, a plate on the back of the hand, a cuff on the wrist ring."""
    b = Build(); e, w, h = map(V, ARMS[s]); f = (h - w).normalized(); d = (w - e).normalized(); c = w + f * .155; n = (V((0, -1, 0)) - f * -f.y).normalized()
    at = aim(c + n * .088, n, f); lathe(b, [(.092, -.03), (.092, .012), (.084, .026), (.070, .030)], 16, at, "hull"); lathe(b, [(.070, .030), (.064, .020), (.054, .030), (.048, .022)], 16, at, "mech"); lathe(b, [(.048, .022), (0, .028)], 16, at, "lampgold"); [box(b, (.010, .014, .010), at @ R(60 * i, "Z") @ T((.082, 0, .024)), "mech", 0) for i in range(6)]
    k = aim(c - n * .098, -n, f); slab(b, [(-.050, -.085), (.050, -.085), (.078, -.050), (.078, .035), (.046, .082), (-.046, .082), (-.078, .035), (-.078, -.050)], .034, k, "hull", .008); slab(b, [(-.026, -.060), (.026, -.060), (.026, .045), (-.026, .045)], .012, k @ T((0, 0, .034)), "mech", .004); box(b, (.008, .080, .004), k @ T((0, -.008, .046)), "lampgold", 0); [bolt(b, k @ T((x, y, .033))) for x in (-.054, .054) for y in (-.045, .030)]
    side = f.cross(n).normalized()
    for t in (-1, 1): tube(b, spline([tuple(c + n * .095 + side * t * .080), tuple(c + n * .02 + side * t * .135), tuple(c - n * .06 + side * t * .122), tuple(c - n * .105 + side * t * .070)], 2), .012, 4)
    q = aim(w, d, n); ring(b, q, .150, .168, -.045, .028, "mech", 18, .005); ring(b, q, .164, .177, -.028, .006, "hull", 18, .004); m = (-n - d * -n.dot(d)).normalized(); g = aim(w + m * .160 - d * .012, m, d); box(b, (.085, .080, .030), g, "mech", .007); box(b, (.050, .012, .005), g @ T((0, .012, .030)), "lampgold", 0)
    tube(b, spline([tuple(w + m * .175 + side * .03), tuple(w + m * .185 + side * .034 + f * .05), tuple(c - n * .118 + side * .03 - f * .06)], 2), .007, 4)
    return b, nozzle_empty("NZ_palm" + SIDE[s], at @ T((0, 0, .034)), .10)


if __name__ == "__main__":
    fresh(); s = 8 if "quick" in ARGS else 48; parts = [pack().make("pack", fine=6, small=.5)]; extra = jets_of_pack()
    for k in (1, -1):
        for fn, name in ((boot, "boot"), (palm, "palm")): b, z = fn(k); parts.append(b.make(name + SIDE[k], fine=6, small=.5)); extra.append(z)
    print({o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts})
    if "raw" not in ARGS: bake_vertex(parts, 1.5, s); settle(parts, 10); export("suitkit", parts + extra)
    if "look" in ARGS:  # with the astronaut in his rest pose, or bent
        had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, "astronaut.glb")); new = [o for o in bpy.data.objects if o not in had]; rig = next(o for o in new if o.type == "ARMATURE"); bpy.context.view_layer.update()
        if "bend" in ARGS:
            rest = {n: rig.matrix_world @ rig.pose.bones[n].matrix for n in ("foreL", "foreR", "shinL", "shinR")}
            for n in rest: b = rig.pose.bones[n]; b.rotation_mode = "QUATERNION"; b.rotation_quaternion = Quaternion((1, 0, 0), math.radians(45)) @ b.rotation_quaternion
            bpy.context.view_layer.update()
            for o in parts[1:]: n = ("shin" if "boot" in o.name else "fore") + o.name[-1].upper(); o.matrix_world = rig.matrix_world @ rig.pose.bones[n].matrix @ rest[n].inverted() @ o.matrix_world
        views = [((-1.6, 4.6, 1.3), (0, .3, -.1), 34), ((0.9, 2.3, .1), (.1, .5, -.3), 40), ((-2.6, 1.9, -2.6), (0, .2, -.6), 36), ((1.5, -4.2, .2), (0, 0, -.1), 40), ((1.9, -1.6, .3), (1.0, -.45, -.05), 32), ((.9, 1.5, -1.9), (.1, 0, -1.05), 32), ((2.6, 1.2, -.1), (.35, .45, -.3), 32)]
        for i in [int(a) for a in ARGS if a.isdigit()] or range(len(views)): preview(f"suit{'-bend' if 'bend' in ARGS else ''}-v{i}", [views[i]], samples=40, exposure=.6 if "bright" in ARGS else 0)
