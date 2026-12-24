"""Makes public/space/sound/*.m4a and sounds.json.   python make.py [names]   (set-up: CREDITS.md)

Each sound is a function of its own fixed random stream, so the same script always gives the same sound.
LIST holds length, channels, bit rate and the level in the mix.
"""
import json
import os
import sys
import zlib

import numpy as np

from dsp import *  # noqa: F403

OUT = os.path.join(HERE, "..", "..", "public", "space", "sound")
EDGE = 0.25  # seconds of the loop repeated before and after it


# ---------------------------------------------------------------- loops

def air(n, r):
    """A deep open fifth that breathes, and a gong drawn out until nothing of it moves."""
    side = []
    gong_l, gong_r = (norm(around(lambda x: lp(x, 260, 2), stretch(raw("tamtam", 14, 26, 0.5), n, r, 32768)), -27) for _ in "lr")
    for g in (gong_l, gong_r):
        y = g + norm(shaped(n, r, band(45, 130, 1.5, 1.6)), -29) * (1 + slow(n, r, 3, 0.4))
        for f, a in ((55, .1), (82.4, .06), (110, .075), (164.8, .034), (220, .022), (246.9, .010)):
            y += a * tone(n, f, r.random(), slow(n, r, 2, 0.35)) * (0.55 + slow(n, r, 3, 0.45))
        side.append(y)
    mid = (side[0] + side[1]) / 2
    return stereo(mid * .6 + side[0] * .55, mid * .6 + side[1] * .55)


def breath(n, r):
    """Three calm breaths of different length. Their color is taken from a real breath, drawn out to a resting pace."""
    y = np.zeros(n)
    into = hp(raw("pantslow", 7.35, 7.75), 180, 4)
    out = hp(raw("pantslow", 6.95, 7.35), 180, 4)
    into2, out2 = hp(raw("breath1", .1, 1.1), 220, 4), hp(raw("breath1", 1.62, 2.7), 220, 4)
    at = 0.3
    for long, a, b, deep in ((5.2, 1.75, 2.2, 1.0), (5.75, 1.95, 2.5, .82), (5.05, 1.65, 2.05, .92)):
        for real, d, when, level, dark in ((into2, a, at, .5, 2600), (out2, b, at + a + .22, 1.0, 1500)):
            m = sec(d)
            x = stretch(real, m, r, 2048, False, lambda u: .15 + .7 * u)
            x = norm(x, -20) + .5 * norm(stretch(into if real is into2 else out, m, r, 2048, False), -20)
            x = shelf(lp(x, dark, 2), 500, 3)  # the helmet keeps the warm part
            shape = smooth(m, (0, 0), (d * .38, 1), (d * .6, .85), (d, 0)) if real is into2 else \
                smooth(m, (0, 0), (d * .16, 1), (d * .5, .55), (d, 0))
            put_round(y, x * shape * (1 + .12 * slow(m, r, 9)), when, level * deep)
        at += long
    return y + norm(shaped(n, r, band(90, 500, 1, 1)), -52)


def jet(n, r):
    """Cold gas: a steam jet for the grain, a round body under it, turbulence that never settles."""
    real = around(lambda x: shelf(lp(hp(x, 250, 2), 4600, 2), 2000, -5, True), loopify(raw("steam", .8, 7.7), n, .6))
    body = shaped(n, r, band(170, 480, 1.6, 1.5))
    low = shaped(n, r, band(60, 120, 2, 1.8))
    flutter = 1 + .16 * shaped(n, r, band(9, 24, 1.5, 1.5)) + slow(n, r, 5, .08)
    return (norm(real, -25) + norm(body, -19) + norm(low, -22)) * np.maximum(flutter, .3)


def engine(n, r):
    """Two turbines a hair apart: they beat twice in eight seconds. A real fan, an octave down, gives the metal."""
    y = np.zeros(n)
    for shaft, a in ((46.0, 1.0), (46.25, .28)):
        for k, g in ((1, .5), (2, .34), (3, .13), (4, .10), (6, .035), (8, .05), (12, .012), (16, .010)):
            y += a * g * tone(n, shaft * k, r.random(), slow(n, r, 4, .05 * k ** .5))
    fan = around(lambda x: lp(x, 600, 2), loopify(raw("fan2", 12, 24, .5), n, 1.2))
    wash_ = shaped(n, r, band(90, 260, 1.4, 1.3)) * (1 + slow(n, r, 6, .12))
    return lp_loop(norm(y, -20) + norm(fan, -25) + norm(wash_, -24), 1500)


def _roar(n, r, slowest=5):
    """Wide low fire: noise whose loudness is itself torn by slower noise."""
    tear = 1 + .30 * shaped(n, r, band(3, 11, 1.5, 1.2)) + slow(n, r, slowest, .12)
    x = shaped(n, r, band(52, 150, 1.8, .85)) * np.maximum(tear, .15)
    return np.tanh(x * .55) / .55


def burn(n, r):
    core_ = lp_loop(_roar(n, r), 220)
    dry = loopify(raw("dryer", 3, 13.4, .55), n, 1.5)
    sides = []
    for k in range(2):
        real = around(lambda x: shelf(lp(hp(x, 90, 2), 2600, 1), 900, -4, True), np.roll(dry, sec(3.1 * k)))
        w = around(lambda x: hp(x, 110, 2), _roar(n, r))
        sides.append(norm(core_, -19) + norm(w, -21) + norm(real, -25))
    sub = tone(n, 41, 0, slow(n, r, 5, .3)) * .07 + tone(n, 61.5, 0, slow(n, r, 5, .3)) * .05
    return stereo(*(lp_loop(s + sub, 2400, 1) for s in sides))


def lp_loop(x, f, order=2):
    return around(lambda y: lp(y, f, order), x)


def rush(n, r):
    """A stream past the helmet: soft air with slow, breathy hollows moving through it."""
    side = []
    for k in range(2):
        base = shaped(n, r, band(200, 800, 1.5, 1.3))
        move = 620 * 2 ** (slow(n, r, 3, .55))
        x3 = np.concatenate([base, base])
        hollow = sweep(x3, np.concatenate([move, move]), 2.2, "band")[n:]
        real = around(lambda x: lp(hp(x, 300, 2), 3000, 2), np.roll(loopify(raw("fan2", 30, 42), n, 1.5), sec(4.3 * k)))
        top = shaped(n, r, band(2600, 4600, 2, 2))
        y = norm(base, -21) + norm(hollow, -23) + norm(real, -27) + norm(top, -39)
        side.append(y * (1 + slow(n, r, 4, .16)) * (1 + .06 * shaped(n, r, band(4, 12, 1.5, 1.5))))
    low = norm(shaped(n, r, band(60, 120, 2, 2)), -24)
    return stereo(side[0] + low, side[1] + low)


def ship(n, r):
    """A hull 300 m long: air moving in dead rooms, heard through plate; metal that settles very far away."""
    modes = [(41.3, 9), (58.9, 8), (77.2, 8), (103.6, 7), (131.9, 6), (171.3, 5), (223.7, 4.5), (287.1, 4), (371.9, 3), (486.3, 2.4)]
    side = []
    for _ in range(2):
        e = shaped(n, r, band(40, 300, 1, 1))
        room = sum(around(lambda x, f=f, t=t: ring(x, f * (1 + .004 * r.normal()), t), e) * (60 / f) ** .35 for f, t in modes)
        side.append(norm(room, -23) * (1 + slow(n, r, 3, .25)) + norm(shaped(n, r, band(120, 420, 1.2, 1.2)), -36))
    hum = sum(a * tone(n, f, r.random()) for f, a in ((60, .5), (120, 1), (180, .25), (240, .35), (360, .14), (480, .06)))
    hum += .25 * norm(lp_loop(loopify(raw("ballast", 2, 20, .7), n, 1), 700), 0)
    hum = norm(hum, -35) * (1 + slow(n, r, 5, .2))
    y = stereo(side[0], side[1]) + hum[:, None]
    for name, a, b, rate, at, p, g in (("screech", 7.8, 9.6, .085, 2.2, -.6, .20), ("squeal", 21.2, 22.0, .075, 11.4, .5, .16),
                                      ("screech", 17.0, 18.0, .068, 16.9, -.1, .20)):
        x = raw(name, a, b)
        x = lp(x, 2600, 4)
        x = signal.resample(x, int(len(x) / rate))[:sec(11)]
        x = lp(hp(x, 45, 2), 420, 3)
        x = fade(norm(x, -26), 1.2, 2.5)
        for side_, q in ((0, p), (1, -p)):
            put_round(y[:, side_], far(x, r, 4.5, 380), at, g * np.sqrt((1 + q) / 2))
    return y


def core(n, r):
    """An ember: three slow pulses, none like the other, and glass that lights up after each of them."""
    t = np.arange(n) / SR
    pulse = np.zeros(n)
    glass = np.zeros(n)
    for at, g, w in ((1.2, 1.0, 1.05), (5.3, .82, 1.15), (9.1, .93, .95)):
        d = (t - at + 6) % 12 - 6
        pulse += g * np.exp(-(d / w) ** 2)
        glass += g * np.exp(-((d - .9) / (w * 1.2)) ** 2)
    low = sum(a * tone(n, f, r.random(), slow(n, r, 3, .15)) for f, a in
              ((55, .5), (55.25, .3), (82.5, .22), (110, .34), (110.33, .2), (165, .12), (220, .07), (330, .02)))
    low = low * (.28 + .72 * pulse)
    g = sum(a * tone(n, f, r.random(), slow(n, r, 5, .5)) * (.6 + slow(n, r, 7, .4)) for f, a in
            ((659.25, .5), (988.9, .34), (1321, .2), (1487.5, .12), (1979, .05)))
    real = stretch(raw("medgong", 2, 9, 1.5), n, r, 16384)
    heat = shaped(n, r, band(120, 400, 1.2, 1.2))
    return norm(low, -20) + norm(g * (.12 + glass), -37) + norm(lp_loop(real, 900) * (.3 + pulse), -32) + norm(heat * (.4 + pulse), -34)


def garden(n, r):
    """Still air under glass. Leaves stir now and then, and the pool touches its edge."""
    side = [norm(shaped(n, r, band(70, 240, 1, 1.3)), -46) * (1 + slow(n, r, 3, .2)) +
            norm(around(lambda x: lp(x, 700, 2), loopify(raw("night", 60 + 40 * k, 92 + 40 * k), n, 2)), -47) for k in range(2)]
    y = stereo(*side)
    dry = lp(hp(raw("leaves"), 700, 3), 4200, 2)
    for at, a, d, p, g in ((1.4, 2.0, 2.6, -.5, .5), (6.9, 11.5, 1.7, .6, .34), (12.6, 5.0, 3.1, .15, .55), (19.3, 14.2, 2.2, -.75, .4)):
        x = norm(dry[sec(a):sec(a + d)], -33)
        m = len(x)
        x = x * smooth(m, (0, 0), (d * .35, 1), (d * .55, .5), (d * .7, .7), (d, 0))
        for side_ in (0, 1):
            put_round(y[:, side_], pan(x, p)[:, side_], at, g * 1.2)
    lap_ = lp(hp(raw("swirl"), 200, 2), 1500, 2)
    for at, a, d, p, g in ((.2, 31, 1.5, .35, .8), (3.9, 58, 1.2, .5, .5), (5.4, 77, 1.7, .3, .9), (9.8, 103, 1.3, .45, .65), (11.3, 121, 1.6, .6, .85),
                           (15.7, 140, 1.4, .3, .7), (18.0, 166, 1.8, .4, .9), (21.6, 191, 1.3, .55, .55)):
        x = norm(lap_[sec(a):sec(a + d)], -32)
        x = x * smooth(len(x), (0, 0), (d * .3, 1), (d, 0))
        for k in range(int(r.integers(2, 5))):
            put(x, bubble(r.uniform(380, 900), r.uniform(.1, .22)) * .04, r.uniform(.1, d - .3), r.uniform(.4, 1))
        for side_ in (0, 1):
            put_round(y[:, side_], pan(x, p)[:, side_], at, g)
    return y


def water(n, r):
    """A real hand in real water, slowed to the weight of a body, with a gait in it."""
    a = norm(around(lambda x: hp(x, 90, 2), loopify(calm(raw("swirl", 40, 48.2, .72)), n, 1.2)), -20)
    b = norm(around(lambda x: hp(x, 120, 2), loopify(calm(raw("swirl", 150, 161.4)), n, 1.2)), -24)
    t = np.arange(n) / SR
    step = np.zeros(n)
    for at, g in ((.5, 1), (1.62, .72), (2.85, .95), (3.9, .7), (5.2, 1), (6.25, .8), (7.45, .92), (8.75, .74)):
        d = (t - at + 5) % 10 - 5
        step += g * np.exp(-(np.where(d < 0, d / .22, d / .5)) ** 2)
    low = norm(shaped(n, r, band(110, 260, 2, 1.8)), -22)  # the weight of the water he pushes
    y = a * (.24 + 1.0 * step) + b * (.4 + .4 * step) + low * (.12 + .8 * step)
    y = around(lambda x: shelf(lp(x, 7000, 1), 2200, -6, True), y)
    for _ in range(46):  # small air pockets behind the legs
        put_round(y, bubble(r.uniform(240, 950), r.uniform(.1, .28)), r.uniform(0, 10), .09 * r.uniform(.3, 1))
    return y


def wash(n, r):
    spray = around(lambda x: shelf(lp(hp(x, 700, 2), 5200, 2), 2500, -5, True), loopify(raw("hose_water", 3, 9.8), n, .7))
    chop = around(lambda x: lp(hp(x, 150, 2), 1400, 2), loopify(calm(raw("swirl", 200, 205, .7)), n, .7))
    low = shaped(n, r, band(65, 170, 1.8, 1.3))
    beat = 1 + .34 * shaped(n, r, band(5, 11, 2, 1.8))
    beat2 = 1 + .22 * shaped(n, r, band(7, 16, 2, 1.8))
    return norm(spray * np.maximum(beat2, .3), -24) + norm(chop * np.maximum(beat, .2), -21) + norm(low * np.maximum(beat, .2), -21)


def under(n, r):
    """Ears full of water: only the low end gets in, and air going up."""
    side = [norm(shaped(n, r, band(48, 130, 1.4, 2)), -23) * (1 + slow(n, r, 4, .3)) for _ in range(2)]
    y = stereo(*side) * .8 + ((side[0] + side[1]) * .3)[:, None]
    move = lp_loop(loopify(raw("swirl_lid", 60, 70, .6), n, 1.5), 520)
    y += norm(move, -25)[:, None]
    fizz = [lp_loop(loopify(raw("bub_med", .5, 9.6, .62), n, 1.4), 620), lp_loop(loopify(raw("bub_large", 4, 13, .62), n, 1.4), 620)]
    for k in range(2):
        y[:, k] += norm(fizz[k] * (.55 + slow(n, r, 5, .45)), -30)
    for at, count, p in ((.7, 13, -.5), (3.6, 7, .55), (5.9, 17, .1), (8.8, 9, -.65), (10.3, 11, .6)):
        for i in range(count):
            f = r.uniform(170, 330) * (1 + 1.6 * i / count)
            b = bubble(f, r.uniform(.22, .5), .45) * r.uniform(.25, 1) * .42
            s = pan(b, p + r.uniform(-.25, .25))
            for k in range(2):
                put_round(y[:, k], s[:, k], at + 1.3 * (i / count) ** .8 + r.uniform(0, .06))
    return y


def gate(n, r):
    """Stone that has been ringing for ages. Two tones that do not agree, and threads of breath that slide past."""
    big = norm(lp_loop(stretch(raw("tamtam", 13.6, 24, .42), n, r, 32768), 700), -22)
    stone = norm(lp_loop(stretch(raw("medgong", 1, 10, .56), n, r, 32768), 500), -25)
    y = big * (1 + slow(n, r, 2, .4)) + stone * (1 + slow(n, r, 3, .5))
    for f, a in ((73.4, .10), (73.8, .07), (110, .06), (146.8, .05), (155.6, .028), (220.3, .024), (233.1, .013), (311.1, .008)):
        y += a * tone(n, f, r.random(), slow(n, r, 3, .5)) * (.55 + slow(n, r, 4, .45))
    grind = lp_loop(stretch(raw("gravel", 6, 11, .24), n, r, 65536), 240)
    y += norm(grind * (.5 + slow(n, r, 3, .5)), -28)
    for f0, q, g in ((520, 9, -32), (830, 11, -34), (1240, 12, -37), (1710, 13, -41)):
        e = shaped(n, r, band(200, 3000, 1, 1))
        path = f0 * 2 ** slow(n, r, 3, .3)
        thread = sweep(np.concatenate([e, e]), np.concatenate([path, path]), q, "band")[n:]
        y += norm(thread * np.clip(.35 + slow(n, r, 5, .65), 0, 1) ** 1.5, g)
    return y


def hole(n, r):
    """Falls for ever: each voice sinks seven octaves in seven turns of the loop while the next ones follow it."""
    octaves = 7
    m = n * octaves
    u = np.arange(m) / m  # one voice's whole life
    f = 1400 * 2.0 ** (-octaves * u)
    pos = np.log2(f / 165)
    loud = np.exp(-(pos / 1.75) ** 2) * np.sin(np.pi * u) ** .5
    side = []
    for k in range(2):
        y = np.zeros(n)
        for semi, g in ((0, 1.0), (.17, .8), (7.05, .55), (1.1, .28), (13.0 / 3, .16)):
            shift = 2 ** ((semi + (.05 if k else -.05)) / 12)
            wob = lp(r.normal(size=m), 1.2, 2)
            wob = wob / wob.std()
            y += wrap(glide(f * shift * (1 + .0012 * wob), r.random()) * loud * np.maximum(0, 1 + .3 * np.roll(wob, 9000)), n) * g
        # the same fall as wind: bands of noise that sink with the voices
        e = r.normal(size=m)
        w = sweep(e, f * 1.5, 9, "band") * loud
        y = norm(y, -17) + norm(wrap(w, n), -25)
        side.append(y)
    sub = norm(shaped(n, r, band(32, 62, 2, 2)), -28) * (1 + slow(n, r, 3, .4))
    groan = norm(lp_loop(stretch(raw("tamtam", 7.5, 14, .3), n, r, 32768), 380), -25) * (1 + slow(n, r, 4, .6))
    mid = (side[0] + side[1]) / 2
    return stereo(mid * .5 + side[0] * .6 + sub + groan, mid * .5 + side[1] * .6 + sub + np.roll(groan, n // 3))


def relay(n, r):
    """One clean tone that has been sent since before he was born. Under it, small bursts of numbers."""
    y = tone(n, 740, 0, slow(n, r, 3, .2)) * (.8 + slow(n, r, 4, .2)) * .5 + tone(n, 1480, .2) * .025 + tone(n, 370, .1) * .10
    y = norm(y, -30)
    bits = np.zeros(n)
    for at, count in ((.8, 22), (3.1, 9), (4.35, 31), (7.0, 14), (8.6, 19)):
        for i in range(count):
            f = (1180, 1390, 1180, 1560)[int(r.integers(0, 4))]
            d = sec(.034)
            put_round(bits, np.sin(2 * np.pi * f * np.arange(d) / SR) * np.hanning(d), at + i * .042, r.uniform(.5, 1) * (r.random() > .2))
    bits = lp_loop(bits, 1700)
    carrier = shaped(n, r, band(500, 1400, 2, 2))
    return y + peak(bits, -23) + norm(carrier, -41) * (1 + slow(n, r, 5, .4))


# ---------------------------------------------------------------- one-shots

def _boom(n, f0, f1, t60, drop=.08):
    t = np.arange(n) / SR
    return glide(f1 + (f0 - f1) * np.exp(-t / drop)) * decay(n, t60, .003)


def _air_burst(n, r, points, lo=200, hi=1600, name="steam"):
    """Escaping air with a drawn envelope."""
    x = raw(name, 1, 1 + n / SR + .05)[:n]
    y = norm(lp(hp(x, lo, 2), hi, 1), -20) + norm(bp(r.normal(size=n), lo, hi, 1), -21)
    return y * curve(n, *points)


def ignite(n, r):
    t = np.arange(n) / SR
    spin = 46 * smooth(n, (0, .25), (1.5, 1.0), (3, 1.0))
    p = np.cumsum(spin) / SR
    whine = sum(g * np.sin(2 * np.pi * (k * d * p + r.random())) for d in (1, 1.0054) for k, g in ((1, .5), (2, .34), (3, .13), (4, .12), (8, .05), (12, .02)))
    y = norm(whine, -19) * smooth(n, (0, .0), (.25, .3), (1.1, 1), (2.0, .9), (3, 0))
    rise = smooth(n, (0, 90), (.55, 160), (.85, 900), (1.5, 420), (3, 220))
    fire = sweep(_roar(n, r) + .35 * r.normal(size=n), rise, .8)
    y += norm(fire, -17) * smooth(n, (0, 0), (.42, .08), (.72, 1), (1.3, .62), (2.2, .4), (3, 0))
    put(y, lp(raw("tub", 3.03, 4.4, .55), 420), 0.0, .35)
    put(y, _boom(sec(1.2), 95, 44, 1.0), .56, .42)
    put(y, lp(peak(raw("switch", 1.38, 1.7)), 2400), 0.0, .10)
    return y


def kick(n, r):
    side = []
    push = _boom(n, 92, 36, 1.3, .12) * .7 + _boom(n, 150, 73, .5, .05) * .25
    hit = np.zeros(n)
    put(hit, lp(peak(raw("bang", 0, .67, .5)), 320, 2), 0, .5)
    for k in range(2):
        cut = smooth(n, (0, 500), (.14, 1500), (.6, 520), (2, 130))
        x = sweep(_roar(n, r) + .3 * r.normal(size=n), cut, .75)
        x = norm(x, -16) * smooth(n, (0, .35), (.12, 1), (.5, .62), (1.2, .26), (2, 0))
        side.append(x + push + hit)
    return stereo(*side)


def ease(n, r):
    cut = smooth(n, (0, 1100), (.5, 380), (1.5, 90))
    x = norm(sweep(_roar(n, r) + .3 * r.normal(size=n), cut, .8), -17) * smooth(n, (0, .9), (.1, 1), (.7, .4), (1.5, 0))
    down = glide(smooth(n, (0, 92), (1.5, 40))) * smooth(n, (0, .2), (.15, .22), (1.5, 0))
    gas = _air_burst(n, r, ((0, 0), (.12, .12), (.5, .30), (1.4, 0), (1.5, 0)), 300, 1800)
    return x + down + gas


def _motor(d, r, name, a, rate, start=.12, stop=.12):
    """A real electric drive: runs up, runs, runs down."""
    m = sec(d)
    x = raw(name, a, a + (d + .1) * rate, rate)[:m]
    return norm(hp(x, 40, 2), -20) * smooth(m, (0, 0), (start, 1), (d - stop, .95), (d, 0))


def _clunk(size, r, dark=900, rate=.6):
    """Heavy latch: a car door's body, slowed, on a short low knock."""
    x = lp(peak(raw("truck", 1.86, 2.5, rate)), dark, 2)
    y = np.zeros(max(len(x), sec(.6)))
    put(y, fade(x, .001, .1), 0, .7)
    put(y, _boom(sec(.5), 110 / size, 58 / size, .4, .03), 0.0, .55)
    return y


def _click(k, dark=3200, rate=.8):
    at = (1.36, 3.02, 4.40, 5.85, 7.27)[k % 5]
    return fade(lp(peak(raw("switch", at, at + .25, rate)), dark, 2), .001, .08)


def _onset(x, before=.002):
    """Cut a take so that it starts right at its attack."""
    a = np.abs(x)
    i = int(np.argmax(a > .2 * a.max()))
    return x[max(0, i - sec(before)):]


def _take(name, a, b, rate=1.0):
    return peak(_onset(hp(raw(name, a, b, rate), 35, 2)))


def _die(x, t60):
    """Shorten a take's ring."""
    return x * decay(len(x), t60, .0005)


def board(n, r):
    y = np.zeros(n)
    put(y, _clunk(1.0, r, 1400, .8), 0, .5)
    put(y, lp(_motor(1.0, r, "sunroof_o", 2.2, .85, .1, .2), 1800, 2), .06, .55)
    put(y, _air_burst(sec(.8), r, ((0, 0), (.02, .8), (.15, .2), (.4, .04), (.8, 0)), 300, 1800), .03, .5)
    put(y, norm(lp(r.normal(size=n), 160, 2), -36) * smooth(n, (0, 0), (.3, 1), (2.4, 0)), 0)  # the cockpit is never quite silent
    cloth = lp(hp(raw("leaves", 3, 4.6, .75), 250, 2), 1500, 2)  # suit fabric against the seat
    m = sec(.9)
    put(y, norm(cloth[:m], -20) * smooth(m, (0, 0), (.25, .8), (.4, .3), (.6, 1), (.9, 0)), .82, .6)
    put(y, lp(_take("boxing", .8, 1.3, .7), 700), 1.36, .55)
    put(y, _boom(sec(.4), 90, 55, .25), 1.36, .3)
    put(y, _click(0, 3000, .75), 1.80, .42)
    put(y, _clunk(.6, r, 2200, 1.1), 1.98, .28)
    put(y, _click(2, 2600, .7), 2.07, .5)
    return y


def shut(n, r):
    y = np.zeros(n)
    put(y, _click(1, 2000, .7), 0, .3)
    put(y, _motor(.42, r, "sunroof_c", 1.0, .9, .03, .1), 0, .5)
    put(y, _clunk(1.1, r, 1100, .62), .36, 1.0)
    put(y, lp(_take("tub", 3.0, 4.0, .8), 600), .365, .25)
    m = sec(.7)
    seal = sweep(r.normal(size=m), smooth(m, (0, 2600), (.35, 700), (.7, 200)), .8) * smooth(m, (0, 0), (.03, 1), (.2, .5), (.7, 0))
    put(y, norm(seal, -21), .43, 1)
    put(y, _boom(sec(.6), 40, 62, .7, .2), .46, .25)  # pressure in the ears
    return y


def leave(n, r):
    y = np.zeros(n)
    put(y, _clunk(.9, r, 1500, .72), 0, .85)
    put(y, _air_burst(sec(1.2), r, ((0, 0), (.015, 1), (.12, .75), (.45, .28), (1.2, 0)), 220, 2400), .05, .95)
    put(y, _motor(1.1, r, "sunroof_o", 2.4, .95, .15, .35), .32, .4)
    put(y, _clunk(.8, r, 900, .8), 1.36, .28)
    return y


def _slab(n, r, travel):
    """The door in motion: garage drive slowed to the weight of a hull door, plate sliding in its track, floor shaking."""
    m = sec(travel)
    drive = norm(lp(raw("garage_o", 3, 3 + travel * .55 + .1, .55)[:m], 1300, 2), -20)
    slide = norm(lp(hp(raw("cabinet", 2.2, 2.2 + travel * .42, .4)[:m], 60, 2), 1500, 2), -23)
    slide = np.pad(slide, (0, m - len(slide)))
    floor = norm(bp(r.normal(size=m), 35, 85, 2), -21) * (1 + .3 * slow(m, r, 14))
    run = smooth(m, (0, 0), (.22, .8), (.6, 1), (travel - .12, .9), (travel, .25))
    return (drive * .8 + slide + floor) * run


def _slam(n, r, size):
    """Tons of plate against tons of plate."""
    y = np.zeros(n)
    put(y, lp(_take("tub", 3.0, 5.4, .42), 520, 2), 0, .7)
    put(y, lp(_take("bang", 0, .67, .38), 700, 2), 0, .8)
    put(y, lp(_take("clangdull", 0, 2.6, .3), 900, 2), 0, .22)
    put(y, _boom(min(n, sec(1.2)), 95, 38, .95, .06), 0, .8 * size)
    return y


def door(n, r):
    y = np.zeros(n)
    put(y, _clunk(1.4, r, 1100, .5), 0, .75)
    put(y, _air_burst(sec(.9), r, ((0, 0), (.02, .5), (.2, .14), (.45, .03), (.9, 0)), 250, 1500), .1, .5)
    put(y, _slab(n, r, 1.52), .1, .72)
    put(y, _slam(sec(1.0), r, .8), 1.6, .72)
    return fade(y, .001, .35)


def close(n, r):
    y = np.zeros(n)
    put(y, _clunk(1.2, r, 1000, .6), 0, .4)
    put(y, _slab(n, r, 1.55), .05, .8)
    put(y, _slam(sec(.8), r, 1.1), 1.6, 1.15)
    return fade(y, .001, .3)


def wake(n, r):
    """Relays, one after another; lamps that hum, stumble, and hold; the room comes up under them."""
    t = np.arange(n) / SR
    y = np.zeros((n, 2))
    for i, (at, p, g) in enumerate(((0, -.2, .9), (.31, .5, .6), (.44, -.6, .7), (.95, .1, .8), (1.06, .7, .45), (1.62, -.45, .6), (1.7, .3, .4), (2.2, .6, .35))):
        c = _click(i, 1900, .5)
        c = np.concatenate([c, np.zeros(sec(.5))])
        c = c + .5 * far(c, r, .5, 900, len(c))
        for k in range(2):
            put(y[:, k], pan(c, p)[:, k], at, g * .55)
    put(y[:, 0], _clunk(1.3, r, 700, .5), .0, .5)
    put(y[:, 1], _clunk(1.3, r, 700, .5), .0, .5)
    for k, (on, f) in enumerate(((.5, 120.0), (1.1, 119.6))):
        lamp = sum(a * np.sin(2 * np.pi * f * h * t) for h, a in ((1, 1), (2, .5), (3, .16), (4, .2), (6, .07)))
        gate_ = smooth(n, (0, 0), (on, 0), (on + .03, .8), (on + .10, .15), (on + .19, .1), (on + .22, .9), (on + .3, .35), (on + .55, .6), (on + 1.4, 1), (3, .8), (4, 0))
        y[:, k] += norm(lamp, -27) * gate_
        y[:, 1 - k] += norm(lamp, -34) * gate_
    for k in range(2):
        sw = smooth(n, (0, 0), (.6, .05), (2.5, 1), (3.0, .85), (4, 0))
        pad = sum(a * np.sin(2 * np.pi * (f * (1 + .0012 * (k * 2 - 1)) * t + r.random())) for f, a in
                  ((55, .7), (73.4, .5), (110, .6), (146.8, .4), (220, .22), (293.7, .12), (440, .05)))
        room = sweep(r.normal(size=n), smooth(n, (0, 80), (2.5, 520), (4, 160)), .8)
        y[:, k] += (norm(pad, -20) + norm(room, -25)) * sw
    return y


def cross(n, r):
    """In: everything is pulled toward the film. It tears. Then it opens, and far behind a stone rings."""
    y = np.zeros((n, 2))
    at = 1.05
    for k in range(2):
        m = sec(at)
        rise = smooth(m, (0, 180), (.7, 700), (at, 2100))
        x = norm(sweep(r.normal(size=m), rise, 1.6, "band"), -18) * (np.arange(m) / m) ** 2.2
        g = _take("tamtam", 7.6, 11, 1.0)[:m][::-1] * (np.arange(m) / m) ** 1.5  # the gong played backwards
        # a sound that has to start at once: the first pull
        lead = lp(r.normal(size=m), 240, 2) * smooth(m, (0, .08), (at, .02))
        put(y[:, k], x + g * .22 + norm(lead, -30), 0)
        # the tear: cloth ripped slowly, made large
        rip = lp(hp(raw("velcro", 4.2, 4.9, .42), 120, 2), 1500, 2)[:sec(.55)]
        rip = peak(np.roll(rip, 900 * k)) * smooth(len(rip), (0, 0), (.02, 1), (.2, .6), (.55, 0))
        put(y[:, k], rip, at - .06, .30)
        b = sec(4 - at)
        cut = smooth(b, (0, 1700), (.35, 700), (2.95, 130))
        bloom = norm(sweep(r.normal(size=b), cut, .7), -20) * smooth(b, (0, 0), (.05, 1), (.5, .5), (2.4, .05), (2.95, 0))
        t = np.arange(b) / SR
        chord = sum(a * np.sin(2 * np.pi * (f * (1 + .0015 * (2 * k - 1)) * t + r.random())) * decay(b, d, .12) for f, a, d in
                    ((73.4, .8, 4), (110, .6, 4), (146.8, .5, 3.6), (220, .3, 3.2), (277.2, .12, 2.8), (440, .08, 2.4)))
        put(y[:, k], bloom + norm(chord, -20) + _boom(b, 80, 36.7, 2.2, .15) * .5, at)
        bell = far(np.pad(lp(raw("tamtam", 13.5, 16.8, 1.0), 1600, 2), (0, 100)), r, 1.8, 1500)[:b]
        put(y[:, k], norm(bell, -29) * smooth(len(bell), (0, 0), (.5, 1), (1.4, .8), (2.95, 0)), at)
    return y


def swallow(n, r):
    """The tape runs down. Nothing. Then he breathes."""
    y = np.zeros((n, 2))
    m = sec(3.6)
    speed = 2.0 ** -(6.0 * (np.arange(m) / m) ** 1.35)
    t = np.cumsum(speed) / SR
    for k in range(2):
        src = np.arange(sec(t[-1] + .2)) / SR
        mix = sum(a * np.sin(2 * np.pi * (f * (1 + .003 * (2 * k - 1)) * src + r.random())) for f, a in
                  ((110, .5), (165, .4), (220, .42), (233, .28), (330, .24), (466, .16), (660, .10), (932, .05)))
        g = norm(stretch(raw("tamtam", 7.6, 12), len(src), r, 8192, False), -20)
        mix = norm(mix, -20) + g + .8 * _roar(len(src), r) * .08
        z = np.interp(t, src, mix)
        z = sweep(z + .02 * r.normal(size=m), smooth(m, (0, 2600), (1.2, 900), (3.6, 60)), .8)
        put(y[:, k], z * smooth(m, (0, .75), (.5, 1), (2.2, .8), (3.6, 0)), 0)
    sub = glide(smooth(m, (0, 120), (1.6, 52), (3.6, 24))) * smooth(m, (0, .08), (1.4, .16), (2.6, .13), (3.6, 0))
    real = hp(raw("breath1", .1, 1.2), 200, 4)
    out = hp(raw("breath1", 1.62, 2.8), 200, 4)
    b = np.zeros(n)
    d = sec(.62)
    put(b, shelf(lp(norm(stretch(real, d, r, 2048, False, lambda u: .2 + .6 * u), -20), 2700, 2), 500, 3) * smooth(d, (0, 0), (.4, 1), (.62, 0)), 3.82, .5)
    d = sec(.56)
    put(b, shelf(lp(norm(stretch(out, d, r, 2048, False, lambda u: .1 + .7 * u), -20), 1700, 2), 500, 3) * smooth(d, (0, 0), (.07, 1), (.56, 0)), 4.44, .55)
    y += b[:, None]
    y[:m] += sub[:, None]
    return y


def _splash(n, r, size):
    """The slap, the hollow that closes behind him, the drops that fall back. size 0..1."""
    y = np.zeros(n)
    take = ((4.28, .95), (10.25, .8), (2.18, .62))[round(size * 2)]
    real = raw("jump", take[0] - .05, take[0] + 1.75 * take[1], take[1])
    real = _onset(hp(real, 140, 2))
    real = shelf(lp(real, 4800 - 1600 * size, 2), 2200, -5, True)
    k = min(len(real), n)
    end = .75 + .6 * size
    put(y, peak(real[:k]) * smooth(k, (0, 1), (.1, .8), (.3 + .2 * size, .42), (end, .06), (1.45, 0), (1.6, 0)), 0, .55)
    churn = lp(calm(raw("swirl", 60 + 30 * size, 66 + 30 * size, .7)), 1300, 2)[sec(1):sec(1) + n]
    put(y, norm(churn, -20) * smooth(n, (0, 0), (.04, 1), (.25 + .15 * size, .4), (end, .08), (1.45, 0), (1.6, 0)), 0, .5 + 1.1 * size)
    put(y, _boom(sec(.6), 170 - 60 * size, 78 - 30 * size, .3 + .3 * size, .05), .002, .12 + .5 * size)
    put(y, bubble(230 - 90 * size, .3 + .2 * size, .5), .09 + .10 * size, .12 + .16 * size)
    for _ in range(int(10 + 26 * size)):
        put(y, bubble(r.uniform(320, 1300 - 400 * size), r.uniform(.08, .2)), min(1.1, .12 + r.exponential(.22 + .1 * size)), .08 * r.uniform(.2, 1))
    return y


def _drip(n, r, f, twice=False):
    y = np.zeros(n)
    m = sec(.012)
    put(y, lp(r.normal(size=m), 3000, 1) * np.exp(-np.arange(m) / sec(.002)), 0, .10)
    put(y, bubble(f, .26, .12), .006, .7)
    put(y, bubble(f * .52, .10, .1), .004, .25)
    if twice:
        put(y, bubble(f * 1.33, .2, .12), .105, .3)
        put(y, bubble(f * .84, .18, .1), .19, .14)
    y += .35 * far(y, r, .28, 1800, n) * .35  # the ring of water around it
    return y


def _metal(n, r, hard):
    """Heavy plate, felt through the suit: a big low body, few overtones, short. hard 0..1."""
    y = np.zeros(n)
    dark = 340 + 2000 * hard ** 1.2
    put(y, _die(lp(_take("tub", 3.0, 5.0, .72 - .14 * hard), dark, 2), .45 + .35 * hard), 0, .34 + .12 * hard)
    put(y, _die(lp(_take("bang", 0, .67, .62 - .1 * hard), dark * .8, 2), .3 + .3 * hard), 0, .12 + .5 * hard)
    put(y, _die(lp(_take("aircon", 0, .94, .7), dark * 1.3, 2), .5), 0, .35 * hard)
    put(y, _die(lp(_take("clangdull", 0, 2.6, .36), dark, 2), 1.1), 0, .10 + .22 * hard)
    e = lp(r.normal(size=n) * np.exp(-np.arange(n) / sec(.004)), 500 + 1500 * hard, 1)
    for f, t60, g in ((68, .9, 1), (97, .9, .9), (151, .8, .8), (214, .7, .6), (307, .6, .45), (441, .5, .3), (618, .5, .28 * hard), (893, .45, .2 * hard), (1210, .35, .12 * hard)):
        y += peak(ring(e, f * r.uniform(.98, 1.02), t60 * (1.1 + .9 * hard))) * g * (.13 + .03 * hard)
    put(y, _boom(sec(.5), 88, 50, .35, .03), 0, .15 + .4 * hard)
    return y


def _stone(n, r, size):
    """Rock does not ring. A dull crack, then grit."""
    y = np.zeros(n)
    a, b = ((2.7, 3.4), (4.98, 5.7), (7.2, 7.9))[size]
    put(y, _die(lp(_take("stones", a, b, .62 - .07 * size), 1500, 2), .55), 0, .55)
    put(y, lp(_take("boxing", 3.1, 3.6, .75), 1100, 2), 0, .55)
    for f, g in ((92, 1), (173, .7), (266, .45), (395, .25)):
        put(y, _boom(sec(.25), f * 1.15, f, .11, .01), 0, .22 * g)
    grit = lp(hp(raw("gravel", 14 + 9 * size, 15 + 9 * size, .8), 250, 2), 2200, 2)
    m = min(len(grit), sec(.8))
    put(y, peak(grit[:m]) * smooth(m, (0, 0), (.08, .8), (.3, .35), (.8, 0)), .03, .16 + .05 * size)
    return y


def thud(n, r):
    y = np.zeros(n)
    put(y, lp(_take("boxing", .8, 1.4, .7), 520, 2), 0, .6)
    put(y, _boom(n, 105, 56, .3, .03), 0, .6)
    put(y, lp(_take("bang", 0, .5, .8), 260, 2), 0, .25)
    return y


def _clank(n, r, k):
    """Small loose things in no gravity: one touch, a second one, no fall."""
    y = np.zeros(n)
    a = ("pail", 1.45, 2.3, .95), ("sledge", 6.35, 7.2, .8), ("pail", 7.75, 8.5, 1.1)
    b = ("clangdull", 0, 1.6, .85), ("pail", 10.75, 11.4, 1.2), ("rail2", 0, 1.2, 1.1)
    put(y, _die(lp(_take(*a[k]), 2300, 2), .8), 0, .55)
    put(y, _die(lp(_take(*b[k]), 1900, 2), .6), (.11, .16, .085)[k], .22)
    return hp(y, 110, 2)


def servo(n, r):
    y = np.zeros(n)
    x = raw("bed_up", 1.0, 3.0, .8)[:sec(1.9)]
    m = len(x)
    x = norm(shelf(lp(hp(calm(x, 14), 90, 2), 1600, 2), 450, -7, True), -21) * smooth(m, (0, 0), (.16, 1), (m / SR - .3, .9), (m / SR, 0))
    put(y, x, .02)
    low = norm(hp(lp(raw("desk_up", 4, 5.3, .7), 420, 2)[:m], 75, 3), -23)
    put(y, low * smooth(len(low), (0, 0), (.2, 1), (len(low) / SR - .3, .9), (len(low) / SR, 0)), .02)
    put(y, _clunk(.8, r, 900, .8), 0, .28)
    put(y, _clunk(.9, r, 800, .7), 1.66, .32)
    return fade(y, .001, .12)


def found(n, r):
    """One low bell that was always there. A fifth opens above it, late and quiet."""
    t = np.arange(n) / SR
    side = []
    for k in range(2):
        d = 1 + .0009 * (2 * k - 1)
        y = np.zeros(n)
        for f, a, t60, soft in ((146.83, 1.0, 3.6, .006), (147.4, .35, 3.2, .02), (220.0, .42, 3.0, .10), (293.9, .30, 2.6, .012), (440.6, .16, 2.2, .16),
                                (587.6, .07, 1.5, .01), (739.9, .035, 1.6, .25), (73.4, .5, 2.6, .02)):
            y += a * np.sin(2 * np.pi * (f * d * t + r.random())) * decay(n, t60, soft)
        real = lp(_take("medgong", 0, 3.2, 1.1394), 700, 2)[:n]
        y = peak(y) * .6 + np.pad(real, (0, n - len(real))) * .20
        put(y, lp(_take("boxing", .8, 1.2, .9), 420, 2), 0, .10)  # felt on bronze
        y = y + .28 * far(y, r, 2.0, 1300, n)
        side.append(y)
    return stereo(*side) * smooth(n, (0, 1), (1.6, .8), (2.5, 0))[:, None]


def tap(n, r):
    y = np.zeros(n)
    put(y, lp(_onset(raw("switch", 4.38, 4.55, 1.0) * 1.0), 2600, 2) / .1 * .25, 0)
    y = peak(y) * .55 + _boom(n, 240, 185, .06, .01) * .4
    return y * decay(n, .11, .0008)


# ---------------------------------------------------------------- the set
# name: (function, seconds, channels, kbit/s, gain in the mix[, extra arguments])
LOOPS = {
    "air": (air, 24, 2, 88, .20), "breath": (breath, 16, 1, 64, .10), "jet": (jet, 6, 1, 72, .34), "engine": (engine, 8, 1, 72, .50),
    "burn": (burn, 8, 2, 112, 1.0), "rush": (rush, 10, 2, 112, .40), "ship": (ship, 24, 2, 88, .32), "core": (core, 12, 1, 72, .38),
    "garden": (garden, 24, 2, 96, .13), "water": (water, 10, 1, 80, .36), "wash": (wash, 6, 1, 80, .42), "under": (under, 12, 2, 96, .45),
    "gate": (gate, 16, 1, 80, .55), "hole": (hole, 24, 2, 104, .85), "relay": (relay, 10, 1, 64, .10),
}
SHOTS = {
    "ignite": (ignite, 3, 1, 80, .55), "kick": (kick, 2, 2, 128, .75), "ease": (ease, 1.5, 1, 80, .35),
    "board": (board, 2.4, 1, 80, .32), "shut": (shut, 1.2, 1, 80, .42), "leave": (leave, 1.8, 1, 80, .36),
    "door": (door, 2.6, 1, 80, .55), "close": (close, 2.4, 1, 80, .70), "wake": (wake, 4, 2, 112, .45),
    "cross": (cross, 4, 2, 128, .75), "swallow": (swallow, 5, 2, 112, .75),
    "splash1": (_splash, 1.5, 1, 80, .22, 0.0), "splash2": (_splash, 1.5, 1, 80, .38, .5), "splash3": (_splash, 1.5, 1, 80, .60, 1.0),
    "drip1": (_drip, .6, 1, 72, .10, 720), "drip2": (_drip, .6, 1, 72, .10, 930, True),
    "drip3": (_drip, .6, 1, 72, .10, 560), "drip4": (_drip, .6, 1, 72, .10, 1180, True),
    "metal1": (_metal, 1.2, 1, 80, .20, 0.0), "metal2": (_metal, 1.2, 1, 80, .32, .33),
    "metal3": (_metal, 1.2, 1, 80, .46, .66), "metal4": (_metal, 1.2, 1, 80, .65, 1.0),
    "stone1": (_stone, 1, 1, 80, .26, 0), "stone2": (_stone, 1, 1, 80, .38, 1), "stone3": (_stone, 1, 1, 80, .52, 2),
    "thud": (thud, .6, 1, 72, .36), "clank1": (_clank, .8, 1, 80, .14, 0), "clank2": (_clank, .8, 1, 80, .16, 1), "clank3": (_clank, .8, 1, 80, .13, 2),
    "servo": (servo, 2, 1, 80, .16), "found": (found, 2.5, 2, 112, .38), "tap": (tap, .12, 1, 72, .12),
}
LOOP_LUFS, SHOT_LUFS, CEILING = -20.0, -16.0, -3.0  # ceiling 1 dB under the -2 dBTP rule: the encoder adds overshoot


def master(x, loop):
    """DC out, level to the target, peaks held. One-shots: the loudest 400 ms sets the level."""
    x = around(lambda y: hp(y, 18, 2), x) if loop else hp(x, 18, 2)
    for _ in range(4):
        now = integrated(np.concatenate([x, x])) if loop else blocks(x, hop=.01).max()
        want = (LOOP_LUFS if loop else SHOT_LUFS) - now
        if not loop:  # a short knock may stay quieter: at most 4 dB of its peak is taken off
            want = min(want, CEILING + 4 - true_peak(x)) if _ == 0 else min(want, 0)
        x = limit(x * db(want), CEILING, loop)
    return x


def main(names):
    os.makedirs(OUT, exist_ok=True)
    table = {}
    for loop, group in ((True, LOOPS), (False, SHOTS)):
        for name, (fn, length, ch, kbps, gain, *more) in group.items():
            table[name] = {**({"loop": length} if loop else {}), "channels": ch, "gain": gain}
            if names and name not in names:
                continue
            n = sec(length)
            x = np.asarray(fn(n, np.random.default_rng(zlib.crc32(name.encode())), *more), float)
            assert len(x) == n and (x.ndim == 1) == (ch == 1) and np.isfinite(x).all(), name
            if not loop:
                x = fade(x, .0008, min(.12, length * .25))
            x = master(x, loop)
            if loop:
                e = sec(EDGE)
                x = np.concatenate([x[-e:], x, x[:e]])
            path = os.path.join(OUT, name + ".m4a")
            write(path, x, kbps)
            print(f"{name:9s} {os.path.getsize(path) / 1024:6.0f} KB  tp {true_peak(x):5.1f}  "
                  f"lufs {integrated(x) if loop else blocks(x, hop=.01).max():6.1f}", flush=True)
    here = {k: v for k, v in table.items() if os.path.exists(os.path.join(OUT, k + ".m4a"))}
    with open(os.path.join(OUT, "sounds.json"), "w") as f:
        f.write("{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in here.items()) + "\n}\n")


if __name__ == "__main__":
    main(sys.argv[1:])
