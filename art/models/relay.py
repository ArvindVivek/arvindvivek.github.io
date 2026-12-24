"""The Relay: an old satellite that shows the way (DESIGN.md 3.3). Writes art/bake/relay.glb and relay-far.glb.
Run: Blender -b --python-exit-code 1 -P art/models/relay.py [-- look raw 0 1]
Blender axes: the mast stands along z, the dish looks along -y at rest and turns about PV_dish. Its lowest look is LOWEST; lower, its rim would touch the mast."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from needle import *

T = Matrix.Translation; R = lambda a, ax: Matrix.Rotation(math.radians(a), 4, ax)
A3 = lambda x, y, z: np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
LOW, HIGH, RAD = -8.0, 6.0, .9      # the mast: 14 m tall, 1.8 m across its corners
PIVOT = V((0, 0, 8.1))              # the dish turns here, on a neck clear of the mast
HUB, FOCAL, DISH = 2.0, 4.6, 4.5    # dish bowl: how far in front of the pivot, focal length, radius
LOWEST = -18.0                      # degrees, checked by `sweep`
full = lambda: LEVEL[0] == 0


# ---------- mast
def hexa(r0, z0, r1, z1):
    """A six-sided drum as a surface: u = height, v = 0..6 around, corners cut in two."""
    c = .06; k = np.array([i + e for i in range(7) for e in (-c, c)])
    def corner(v): i = np.floor(v); t = v - i; a, b = i * pi / 3, (i + 1) * pi / 3; return np.stack([np.cos(a) * (1 - t) + np.cos(b) * t, np.sin(a) * (1 - t) + np.sin(b) * t], -1)
    def fn(u, v):
        n = np.round(v); d = v - n; near = np.abs(d) < c; q = corner(v); m = corner(n - c) * (.5 - d / (2 * c))[..., None] + corner(n + c) * (.5 + d / (2 * c))[..., None]; p = np.where(near[..., None], m, q); r = r0 + (r1 - r0) * (u - z0) / (z1 - z0); return np.concatenate([p * r[..., None] if np.ndim(r) else p * r, (u + 0 * v)[..., None]], -1)
    return Surf(fn, lambda u: A3(u * 0, u * 0, u), k, .01, .01)


def bus(b, z0, z1, r, slot="hull", seams=()):
    """A closed equipment drum with separate plates, lids above and below."""
    S = hexa(r, z0, r, z1); under(b, S, z0 + .02, z1 - .02, 0, 6, 1, 1, .03); cuts = [z0, *seams, z1]
    for i in range(6):
        for a, z in zip(cuts, cuts[1:]): plate(b, S, a, z, i + .06, i + .94, slot if (i + len(cuts)) % 3 else "hullblack", 1, 2, .006, 0, .03, .006)
        plate(b, S, z0, z1, i - .06, i + .06, "mech", 1, 1, .003, .012, .05, .006)
    for z, s in ((z0, -1), (z1, 1)): slab(b, [(r * .97 * math.cos(i * pi / 3), r * .97 * math.sin(i * pi / 3)) for i in range(6)], .05, T((0, 0, z - s * .03)) @ (R(180, "X") if s < 0 else Matrix()), "mech", .015)
    return S


def corner(i, z, r=RAD): a = i * pi / 3; return V((r * math.cos(a), r * math.sin(a), z))


def truss(b, z0, z1, bays):
    """Six thin posts, rings and crossing braces; a machined node where they meet."""
    seg = 6 if full() else 3; h = (z1 - z0) / bays
    for i in range(6): rod(b, corner(i, z0), corner(i, z1), .042, seg, "mech", caps=False)
    for k in range(bays + 1):
        z = z0 + h * k
        for i in range(6):
            if full() or k % 2 == 0: rod(b, corner(i, z), corner(i + 1, z), .022, 4 if full() else 3, "mech", caps=False)
            if k < bays: up = (i + k) % 2; rod(b, corner(i, z + h * up), corner(i + 1, z + h * (1 - up)), .016, 4 if full() else 3, "hull" if full() and (i * 7 + k * 3) % 17 == 0 else "mech", caps=False)
            if full(): box(b, (.115, .115, .085), T(corner(i, z)) @ Matrix.Rotation(i * pi / 3, 4, "Z"), "mech", .018 if k in (0, bays) else 0, base=False)


def tank(b, a, z):
    """A pressure ball, 1.6 m, in a sling of two straps on four short struts."""
    c = V((1.86 * math.cos(a), 1.86 * math.sin(a), z)); f = T(c) @ Matrix.Rotation(a, 4, "Z"); n = 14 if full() else 7; seg = 24 if full() else 20
    lathe(b, [(.8 * math.sin(pi * i / n), -.8 * math.cos(pi * i / n)) for i in range(n + 1)], seg, f, "foil" if a < 1.2 else "hull", wall="plain")
    for ax in ("X", "Y"): lathe(b, [(.800, -.035), (.816, -.030), (.816, .030), (.800, .035)], seg, f @ R(90, ax), "mech")
    if full(): [lathe(b, [(.8 * math.cos(z) + .002, .8 * math.sin(z) - .012), (.8 * math.cos(z) + .009, .8 * math.sin(z)), (.8 * math.cos(z) + .002, .8 * math.sin(z) + .012)], seg, f, "mech") for z in (-.62, .62)]; lathe(b, [(.16, .775), (.16, .83), (.10, .85), (.05, .85), (.05, .93), (0, .93)], 14, f, "mech"); lathe(b, [(.12, .775), (.12, .82), (0, .83)], 12, f @ R(180, "X"), "mech")
    for dz in (-.62, .62):
        for s in (-1, 1): p = f @ V((-.50, s * .30, dz * .72)); q = V((RAD * math.cos(a + s * .52), RAD * math.sin(a + s * .52), z + dz)); rod(b, p, q, .022, 6 if full() else 3, "mech", caps=False)


def solar(b, a, z):
    """One blade: 11 x 2.6 m, bowed 0.35 m by old strain, cells standing 8 mm proud of a dark sheet, a spar and ribs behind."""
    f = T((0, 0, z)) @ Matrix.Rotation(a, 4, "Z") @ T((1.55, 0, 0)) @ R(38, "X"); L, W = 11.0, 2.6
    S = Surf(lambda u, v: A3(u * L, v * W - W / 2, -.35 * u * u + .03 * np.sin(5 * u) * (v - .5)), lambda u: A3(u * L, u * 0, -.35 * u * u - .3), None, .01, .01); p = Build()
    nu, nv = (24, 6) if full() else (6, 1); P, n = S.point(np.linspace(0, 1, 13 if full() else 5)[:, None], np.linspace(0, 1, 3)[None]); sheet(p, P, n, "solar" if not full() else "hullblack"); B, n = S.point(np.linspace(0, 1, 13 if full() else 5)[:, None], np.linspace(0, 1, 3)[None], np.float64(-.03)); sheet(p, B, -n, "mech")
    if full():
        r = random.Random(int(a * 10))  # cell walls lean out 11 mm over 8 mm: under the sharp angle, so a cell costs 8 points, not 20
        for i in range(nu):
            for j in range(nv):
                if r.random() < .02: continue  # a few cells are lost
                u0, u1, v0, v1 = (i + .035) / nu, (i + .965) / nu, (j + .035) / nv, (j + .965) / nv; q = np.array([[u0, u1, u1, u0], [v0, v0, v1, v1]]); t, _ = S.point(q[0], q[1], np.float64(.008)); g, _ = S.point(q[0] + np.array([-1, 1, 1, -1]) * .0010, q[1] + np.array([-1, -1, 1, 1]) * .0042, np.float64(0)); p.add(np.concatenate([g, t]), [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "solar")
    for v in (0, 1): plate(p, S, 0, 1, v - .012, v + .012, "hull", 8 if full() else 3, 1, 0, .022, .06, .006)
    for u in (0, 1): plate(p, S, u - .003, u + .003, 0, 1, "hull", 1, 2, 0, .022, .06, .006)
    k = np.linspace(0, .97, 9 if full() else 4); c = [S.point(x, .5, np.float64(-.13))[0] for x in k]; tube(p, c, .055, 6, "mech")
    if full():
        for x in np.linspace(.04, .96, 12):
            e = [S.point(x, v, np.float64(o))[0] for v, o in ((.02, -.035), (.5, -.085), (.98, -.035))]; tube(p, e, .016, 4, "mech")
        for x in (.045, .34, .66): t = S.frame(x, .5, -.03) @ R(180, "X"); box(p, (.34, .26, .09), t, "hull", .02)
        tube(p, [S.point(x, .5 + .035 * math.sin(x * 40), np.float64(-.20))[0] for x in np.linspace(.02, .94, 26)], .012, 4, "mech")
    b.merge(p, f)
    # root: a turning joint and a forked arm back to the mast
    g = T((0, 0, z)) @ Matrix.Rotation(a, 4, "Z"); lathe(b, [(0, .98), (.17, .98), (.19, 1.0), (.19, 1.22), (.13, 1.25), (.13, 1.48), (.19, 1.50), (.19, 1.60), (0, 1.62)], 16 if full() else 6, g @ R(90, "Y"), "mech")
    for s in (-1, 1): rod(b, g @ V((1.1, 0, 0)), g @ V((.72, s * .45, .55 * s)), .035, 6 if full() else 3, "mech", caps=False); rod(b, g @ V((1.1, 0, 0)), g @ V((.72, s * .45, -.55 * s)), .035, 6 if full() else 3, "mech", caps=False)


def mast(level):
    LEVEL[0] = level; b = Build(); truss(b, LOW, 3.4, 11); up = pi / 6
    # head: the service drum under the dish, with a collar and the neck
    S = bus(b, 3.4, 5.3, 1.12, "hull", (4.35,)); bus(b, 5.36, HIGH, .86, "hullblack")
    lathe(b, [(.62, 6.0), (.62, 6.10), (.52, 6.16), (.34, 6.22), (.24, 6.5), (.20, 7.3), (.24, 7.42), (.36, 7.5), (.36, 7.62), (.30, 7.66)], 20 if level == 0 else 8, Matrix(), "mech"); lathe(b, [(.30, 7.64), (.33, 7.80), (.30, 8.0), (.18, 8.2), (0, 8.28)], 18 if level == 0 else 8, Matrix(), "hull")
    # foot: a foil-wrapped drum with a ring that once held the next stage
    lathe(b, [(0, -8.95), (.55, -8.95), (.60, -8.90), (.60, -8.72), (.50, -8.68), (.50, -8.5), (.78, -8.42), (.92, -8.3), (.95, -8.0), (.90, -7.95), (0, -7.95)], 24 if level == 0 else 8, Matrix(), "mech")
    for i in range(3): tank(b, up + i * 2 * pi / 3, .7); solar(b, up + pi / 3 + i * 2 * pi / 3, -2.2)
    lathe(b, [(0, -5.9), (.44, -5.9), (.52, -5.8), (.52, -4.2), (.44, -4.1), (0, -4.1)], 12 if level == 0 else 6, Matrix(), "foil")
    if level:
        for a, tilt in ((.3, 28), (1.9, 40), (3.5, 24)): c = V((.8 * math.cos(a), .8 * math.sin(a), -8.2)); q = math.sin(math.radians(tilt)); rod(b, c, c + V((q * math.cos(a), q * math.sin(a), -math.cos(math.radians(tilt)))) * 4, .010, 3, "mech", caps=False)
        LEVEL[0] = 0; return b
    # a crumpled blanket: the foil drum gets straps and boxes around it
    for z in (-5.5, -5.0, -4.5): lathe(b, [(.52, z - .03), (.535, z - .025), (.535, z + .025), (.52, z + .03)], 12, Matrix(), "mech")
    r = random.Random(3)
    for z, i, s in ((-7.2, 0, "hull"), (-7.2, 2, "hullblack"), (-6.6, 4, "hull"), (-3.4, 1, "hullblack"), (-3.5, 3, "hull"), (-.4, 0, "hull"), (-.6, 2, "mech"), (.2, 5, "hullblack"), (2.4, 3, "mech"), (2.5, 1, "hull")):
        a = (i + .5) * pi / 3; f = T((.60 * math.cos(a), .60 * math.sin(a), z)) @ Matrix.Rotation(a, 4, "Z") @ R(90, "Y"); w, h = r.uniform(.42, .62), r.uniform(.40, .75); box(b, (h, w, .20), f, s, .02); box(b, (h * .7, w * .7, .03), f @ T((0, 0, .20)), "mech", .008); [lathe(b, [(.028, 0), (.028, .05), (.02, .06), (0, .06)], 8, f @ T((h * .28, w * k, .22)), "hull") for k in (-.2, 0, .2)]
    # cable runs: from drum to drum, tied to one post, sagging between the ties
    for i, (x, rr, sl) in enumerate(((0, .020, "mech"), (.05, .015, "hull"), (.095, .012, "mech"), (3.0, .022, "mech"), (3.06, .013, "mech"))):
        pts = []
        for k in range(18): z = 3.3 - k * .64; a = x + .12 + .035 * math.sin(k * 2.1 + i) * (k % 2); q = .80 - .05 * (k % 2) + .012 * i; pts.append((q * math.cos(a), q * math.sin(a), z))
        tube(b, pts, rr, 4, sl)
    for i in range(3):  # tank lines up into the head
        a = up + i * 2 * pi / 3; p = lambda rr, da, z: (rr * math.cos(a + da), rr * math.sin(a + da), z); tube(b, spline([p(1.86, 0, 1.60), p(1.84, 0, 1.86), p(1.58, .05, 2.10), p(1.16, .10, 2.25), p(.98, .10, 2.7), p(.94, .10, 3.5)], 4), .026, 6, "hull")
        tube(b, spline([p(1.86, 0, -.10), p(1.84, .02, -.38), p(1.5, .10, -.70), p(1.0, .2, -.85), p(.7, .3, -1.2)], 4), .018, 5, "mech")
    # on the head: louvers, trackers, a rail to hold on to, steering jets, whips
    for i in (1, 4): louvers(b, S, 3.62, 4.18, i + .2, i + .8, 9, .05); [plate(b, S, *q, i + .16, i + .84, "mech", 1, 2, 0, .016, .03, .005) for q in ((3.55, 3.62), (4.18, 4.25))]
    for i in (0, 3): f = S.frame(4.8, i + .5); lathe(b, [(.17, 0), (.17, .05), (.13, .08), (.13, .30), (.16, .34), (.15, .36), (.12, .34), (.11, .12)], 18, f @ R(18, "X"), "mech"); lathe(b, [(.115, .14), (.05, .17), (0, .175)], 16, f @ R(18, "X"), "glass"); lathe(b, [(.12, .10), (0, .10)], 14, f @ R(18, "X"), "void")
    for i in (2, 5):
        g = [tuple(S.point(np.float64(z), np.float64(i + .5 + d), np.float64(h))[0]) for z, d, h in ((3.6, 0, 0), (3.61, 0, .09), (3.70, 0, .11), (4.95, 0, .11), (5.04, 0, .09), (5.05, 0, 0))]; tube(b, spline(g, 2), .018, 6, "hull")
        f = S.frame(4.0, i + .82); box(b, (.20, .24, .10), f, "mech", .02); [bell_(b, f @ T((0, 0, .08)) @ R(90 * k, "Z") @ R(62, "Y") @ T((0, 0, .06)), .055, .13) for k in range(4)]
    for a, tilt, h in ((.3, 28, 4.0), (1.9, 40, 4.0), (3.5, 24, 4.0), (5.0, 52, 2.4)): f = T((.80 * math.cos(a), .80 * math.sin(a), -8.2)) @ Matrix.Rotation(a, 4, "Z") @ R(180 - tilt, "Y"); lathe(b, [(.05, 0), (.05, .10), (.03, .16), (.03, .3), (.014, .34), (.005, h), (0, h)], 6, f, "mech"); lathe(b, [(.012, h - .08), (.020, h - .04), (0, h)], 6, f, "hull")
    for k in range(6): f = T(corner(k + .5, -8.28, .86)) @ Matrix.Rotation((k + .5) * pi / 3, 4, "Z"); box(b, (.16, .28, .20), f, "hull", .02)
    for i in range(3): a = i * 2 * pi / 3; rod(b, (.28 * math.cos(a), .28 * math.sin(a), 6.3), (.29 * math.cos(a), .29 * math.sin(a), 7.52), .028, 6, "hull")
    for i in (0, 2, 4): t = S.frame(5.12, i + .5); box(b, (.50, .06, .012), t, "mech", .004); box(b, (.42, .022, .004), t @ T((0, 0, .012)), "lampgold", 0)
    return b


def bell_(b, at, r, h): lathe(b, [(r * .4, -.06), (r * .5, 0), (r, h), (r * .9, h), (r * .35, .02), (0, .02)], 10, at, "hull")


# ---------- dish, built looking along +z, then laid over to look along -y
def bowl(i, back=0):
    """Petal i. u = 0..1 outward, v = 0..1 across; its outer edge is a shallow arc of its own, so the rim reads as petals."""
    w = 2 * pi / 12
    def fn(u, v): e = 1 - .055 * (2 * v - 1) ** 2; r = .62 + (DISH * e - .62) * u; a = w * (i + .5 + (v - .5) * (1 - .055 / (r * w))); return A3(r * np.cos(a), r * np.sin(a), HUB + r * r / (4 * FOCAL) - back)
    return Surf(fn, lambda u: A3(np.cos(w * (i + .5)) * u * 4, np.sin(w * (i + .5)) * u * 4, u * 0 + 30.0), None, .01, .01)


def dish(level):
    """Gold foil inside, plated ribs behind, a lens barrel through the middle."""
    LEVEL[0] = level; b = Build(); w = 2 * pi / 12; depth = lambda r: HUB + r * r / (4 * FOCAL)
    for i in range(12):
        S = bowl(i); nu, nv = (11, 6) if level == 0 else (3, 2); U, W = np.linspace(0, 1, nu + 1)[:, None], np.linspace(0, 1, nv + 1)[None]; P, n = S.point(U, W); toward = np.array([[0, 0, 1.]])
        if level == 0:  # foil never lies flat: small dents break the reflection up
            q = np.arange(nu + 1)[:, None] * 37 + np.arange(nv + 1)[None] * 101 + i * 13; P = P + (0, 0, 1) * (np.sin(q * 12.9898) * .011 * ((U > 0) & (U < 1) & (W > 0) & (W < 1)))[..., None]
        sheet(b, P, toward, "foil"); B, _ = bowl(i, .055).point(U[::1 if level else 1], W); K = bowl(i, .055)
        if level: sheet(b, B, -toward, "hull"); continue
        # the back: three plates to a petal, side walls closing the 5.5 cm rim
        G = Surf(lambda u, v, K=K: K.fn(u, v), lambda u, i=i: A3(np.cos(w * (i + .5)) * u * 4, np.sin(w * (i + .5)) * u * 4, u * 0 - 30.0) * (1, 1, -1), None, .01, .01)
        for u0, u1 in ((0, .34), (.34, .70), (.70, 1)): backplate(b, K, u0, u1, i)
        for v in (0, 1): E = np.stack([S.fn(U[:, 0], U[:, 0] * 0 + v), K.fn(U[:, 0], U[:, 0] * 0 + v)]); a = w * (i + v); sheet(b, E, np.array([[-math.sin(a), math.cos(a), 0]]) * (1 if v else -1), "mech")
        E = np.stack([S.fn(W[0] * 0 + 1, W[0]), K.fn(W[0] * 0 + 1, W[0])]); a = w * (i + .5); sheet(b, E, np.array([[math.cos(a), math.sin(a), 0]]), "hull")
        # rib: a tapering web with a flange, and a strut from the hub
        a = w * (i + .5); c, s = math.cos(a), math.sin(a); rr = np.linspace(.62, 4.15, 8); hh = .34 - .26 * (rr - .62) / 3.53; top = np.stack([rr * c, rr * s, depth(rr) - .055], -1); low = top - np.stack([rr * 0, rr * 0, hh], -1); side = np.array([-s, c, 0]) * .012
        sheet(b, np.stack([top, low]) + side, side[None], "mech"); sheet(b, np.stack([top, low]) - side, -side[None], "mech"); sheet(b, np.stack([low - side * 3.2, low + side * 3.2]), np.array([[0, 0, -1.]]), "hull"); rod(b, low[0] * (.62, .62, 1) + (0, 0, -.42), tuple(low[4]), .022, 5, "mech", caps=False)
        for k in (2, 5): box(b, (.09, .14, .05), T(low[k]) @ Matrix.Rotation(a, 4, "Z") @ R(180, "X"), "mech", .008)
    for r, t in ((1.75, .024), (3.05, .020), (4.0, .016)): seg = 48 if level == 0 else 12; z = depth(r) - .09 - (.34 - .26 * (r - .62) / 3.53) * .55; tube(b, [(r * math.cos(k * 2 * pi / seg), r * math.sin(k * 2 * pi / seg), z) for k in range(seg + 1)], t, 5 if level == 0 else 3, "mech")
    n = 28 if level == 0 else 10
    # hub: drum, yoke and the ball it turns on
    lathe(b, [(0, .28), (.34, .28), (.42, .36), (.46, .62), (.46, .95), (.62, 1.08), (.66, 1.16), (.66, 1.70), (.60, 1.78), (.60, 2.0)], n, Matrix(), "mech"); lathe(b, [(.665, 1.22), (.70, 1.24), (.70, 1.44), (.665, 1.46)], n, Matrix(), "hull")
    for s in (-1, 1): slab(b, [(-.30, -.36), (.30, -.36), (.38, .10), (.22, .62), (-.22, .62), (-.38, .10)], .09, T((s * .335, 0, .30)) @ R(90 * s, "Y") @ R(90 * s, "Z"), "hull", .02); lathe(b, [(.18, .09), (.18, .14), (.11, .17), (0, .17)], 14 if level == 0 else 6, T((s * .335, 0, .06)) @ R(90 * s, "Y"), "mech")
    # lens barrel, 0.9 m wide: stepped rings, fins, a deep glass eye with a gold iris
    lathe(b, [(.62, 1.98), (.62, 2.06), (.50, 2.12), (.45, 2.14), (.45, 2.90), (.41, 2.93), (.41, 3.30), (.45, 3.33), (.45, 3.95), (.47, 3.98), (.47, 4.12), (.44, 4.15), (.39, 4.15), (.38, 4.02), (.33, 3.98), (.32, 3.70)], n, Matrix(), "mech"); lathe(b, [(.452, 3.42), (.470, 3.44), (.470, 3.84), (.452, 3.86)], n, Matrix(), "hull"); lathe(b, [(.33, 3.72), (.26, 3.80), (.13, 3.85), (0, 3.865)], n, Matrix(), "glass"); lathe(b, [(.32, 3.62), (.17, 3.60)], n, Matrix(), "lampgold"); lathe(b, [(.17, 3.60), (0, 3.60)], n, Matrix(), "void")
    if level == 0:
        for k in range(7): lathe(b, [(.41, 2.955 + k * .048), (.448, 2.958 + k * .048), (.448, 2.974 + k * .048), (.41, 2.977 + k * .048)], 20, Matrix(), "mech")
        for k in range(6): a = k * pi / 3; box(b, (.10, .05, .62), T((.462 * math.cos(a), .462 * math.sin(a), 2.2)) @ Matrix.Rotation(a + pi / 2, 4, "Z"), "hull", .012)
        for k in range(3):
            a = k * 2 * pi / 3 + w; p, q = V((2.35 * math.cos(a), 2.35 * math.sin(a), depth(2.35))), V((.46 * math.cos(a), .46 * math.sin(a), 3.88)); rod(b, p, q, .024, 7, "hull"); lathe(b, [(.07, -.01), (.07, .03), (.04, .06), (0, .06)], 10, aim(p, q - p), "mech"); tube(b, spline([tuple(p.lerp(q, t) + V((0, 0, -.045 - .02 * (i % 2)))) for i, t in enumerate(np.linspace(.03, .95, 7))], 2), .009, 4, "mech")
        for a in (.4, 1.3, 3.6): c = lambda r, d, z: (r * math.cos(a + d), r * math.sin(a + d), z); tube(b, spline([c(.40, 0, .55), c(.60, .05, .72), c(.70, .1, 1.0), c(.78, .16, 1.32), c(.80, .2, 1.62), c(.74, .25, 1.92)], 3), .017, 5, "mech")
        for a in (.0, 2.2, 4.2): f = Matrix.Rotation(a, 4, "Z") @ T((.70, 0, 1.52)) @ R(90, "Y"); box(b, (.22, .30, .16), f, "hullblack", .02); box(b, (.12, .20, .03), f @ T((0, 0, .16)), "mech", .006)
    out = Build().merge(b, T(PIVOT) @ R(90, "X")); LEVEL[0] = 0; return out


def backplate(b, K, u0, u1, i):
    """One plate on the back of petal i, raised 1.2 cm, bevel all around."""
    e = np.array([0, .012, .5, .988, 1.0]) * (u1 - u0) + u0; e[0] += .003; e[-1] -= .003; v = np.array([.035, .055, .5, .945, .965]); h = np.full((5, 5), .014); h[0] = h[-1] = 0; h[:, 0] = h[:, -1] = 0; P = K.fn(e[:, None], v[None]) - h[..., None] * (0, 0, 1); sheet(b, P, np.array([[0, 0, -1.]]), "hull"); g = K.fn(np.linspace(e[0], e[-1], 5)[:, None], np.array([0, .5, 1.])[None]) + (0, 0, .004); sheet(b, g, np.array([[0, 0, -1.]]), "mech")


def far_relay():
    b = Build(); LEVEL[0] = 1
    for i in range(3): a = pi / 6 + i * 2 * pi / 3; rod(b, corner(i * 2, LOW), corner(i * 2, 3.4), .07, 3, "mech", caps=False); lathe(b, [(0, .4), (.55, .65), (.8, 1.2), (.55, 1.75), (0, 2.0)], 6, T((1.86 * math.cos(a), 1.86 * math.sin(a), 0)), "foil")
    for i in range(3):
        a = pi / 2 + i * 2 * pi / 3; f = T((0, 0, -2.2)) @ Matrix.Rotation(a, 4, "Z") @ T((1.0, 0, 0)) @ R(38, "X"); x = np.array([0, 6, 11.55])[:, None]; P = A3(x, np.array([-1.3, 1.3])[None], -.35 * (x / 11.5) ** 2); q = Build(); sheet(q, P, np.array([[0, 0, 1.]]), "solar"); sheet(q, P - (0, 0, .06), np.array([[0, 0, -1.]]), "mech"); b.merge(q, f)
    lathe(b, [(0, -8.9), (.6, -8.9), (.92, -8.0), (0, -7.9)], 6, Matrix(), "mech"); lathe(b, [(0, -5.9), (.52, -5.8), (.52, -4.2), (0, -4.1)], 6, Matrix(), "foil"); lathe(b, [(0, 3.4), (1.1, 3.4), (1.1, 5.3), (.8, 5.4), (.8, 6), (.25, 6.2), (.25, 8.1)], 6, Matrix(), "hull")
    d = Build(); a = np.arange(25) * pi / 12; r = np.array([.6, 2.6, 4.45]); P = A3(r[:, None] * np.cos(a), r[:, None] * np.sin(a), HUB + r[:, None] ** 2 / (4 * FOCAL)); sheet(d, P, np.array([[0, 0, 1.]]), "foil"); sheet(d, P - (0, 0, .08), np.array([[0, 0, -1.]]), "hull"); lathe(d, [(0, 0), (.45, .3), (.66, 1.2), (.62, 2.1), (.45, 2.2), (.45, 4.15), (0, 3.9)], 8, Matrix(), "mech"); b.merge(d, T(PIVOT) @ R(90, "X")); LEVEL[0] = 0; return b


def sweep(dish_, mast_, looks=(LOWEST, LOWEST / 2, 0, 30, 60, 90)):
    """Turns the dish everywhere it may look and counts the places where it cuts into the mast. Its own joint is left out."""
    from mathutils.bvhtree import BVHTree
    me = dish_.data; far_ = [p for p in me.polygons if (p.center - PIVOT).length > 1.25]; vs = [v.co - PIVOT for v in me.vertices]; fs = [tuple(p.vertices) for p in far_]; m = BVHTree.FromPolygons([v.co for v in mast_.data.vertices], [tuple(p.vertices) for p in mast_.data.polygons]); hits = []
    for e in looks:
        for a in range(0, 360, 10): t = Matrix.Translation(PIVOT) @ R(a, "Z") @ R(-e, "X"); n = len(m.overlap(BVHTree.FromPolygons([t @ v for v in vs], fs))); hits += [(e, a, n)] if n else []
    print("sweep:", 36 * len(looks), "looks,", len(hits), "touch the mast", hits[:12])


if __name__ == "__main__":
    fresh(); q = 8 if "quick" in ARGS else 48; m0, d0 = mast(0).make("mast_LOD0", fine=2.5, small=.6), dish(0).make("dish_LOD0", fine=2.5, small=.6); m1, d1 = mast(1).make("mast_LOD1", fine=2.5, small=.6), dish(1).make("dish_LOD1", fine=2.5, small=.6); far = far_relay().make("relay_LOD2", small=.3)
    print({o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (m0, d0, m1, d1, far)})
    sweep(d0, m0); sweep(d0, m0, (-34.0,))  # the second must hit, or the test sees nothing
    if "raw" not in ARGS: [bake_vertex(k, 1.5, q) for k in ([m0, d0], [m1, d1], [far])]; settle([m0, d0, m1, d1, far], 10, 256)
    pv = empty("PV_dish", PIVOT, axis="z", move="aim", open=0.0, time=2.5, lowest=LOWEST); hang(d0, pv); hang(d1, pv); nz = empty("NZ_beam", PIVOT + V((0, -4.2, 0)), V((0, 1, 0)).to_track_quat("Z", "Y"), size=.7); hang(nz, pv); extra = [nz, empty("TR_wake", scale=60), empty("CC_mast", (0, 0, -1.2), scale=(1.3, 1.3, 7.6)), empty("CS_dish", PIVOT + V((0, -2.6, 0)), scale=4.6)]
    for i in range(3): a = pi / 2 + i * 2 * pi / 3; extra.append(empty(f"CB_solar{i}", (7.05 * math.cos(a), 7.05 * math.sin(a), -2.3), (Matrix.Rotation(a, 4, "Z") @ R(38, "X")).to_quaternion(), (5.7, 1.4, .3)))
    if "raw" not in ARGS: export("relay", [m0, d0, m1, d1] + extra); export("relay-far", [far])
    if "look" in ARGS:
        low = "low" in ARGS; m0.hide_render = d0.hide_render = low; m1.hide_render = d1.hide_render = not low; far.hide_render = True
        if "down" in ARGS: pv.rotation_euler = (math.radians(-LOWEST), 0, math.radians(35))  # its lowest look, turned aside
        views = [((-17, -24, 9), (0, 0, .5), 45), ((-3.6, -7.2, 9.6), (0, -2.6, 8.1), 45), ((3.4, 5.6, 9.4), (0, -.8, 7.6), 45), ((4.6, 2.6, 5.6), (0, 0, 4.6), 38), ((-3.4, -3.0, 1.6), (0, 0, .4), 45), ((3.4, -6.2, .2), (1.2, 0, -2.6), 50), ((2.2, 3.4, -8.2), (0, 0, -6.0), 45), ((20, 22, -8), (0, 0, 0), 45)]
        for i in [int(a) for a in ARGS if a.isdigit()] or range(len(views)): preview("relay" + ("-low" if low else "") + ("-down" if "down" in ARGS else "") + f"-v{i}", [manned(views[i])], samples=40, exposure=.6 if "bright" in ARGS else 0)
