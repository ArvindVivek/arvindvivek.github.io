"""Small sound toolkit: noise, filters, loops, loudness, files. 48 kHz float, mono arrays (n,) or stereo (n, 2).

How a loop stays seamless: everything is either periodic by construction (noise shaped on the FFT circle,
tones with whole cycles, slow curves made of whole cycles) or rendered long and folded back on itself (wrap).
"""
import os
import subprocess

import numpy as np
from scipy import signal

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "bake", "sound", "raw")
_cache = {}


def sec(t):
    return int(round(t * SR))


def db(x):
    return 10 ** (x / 20)


# ---- recordings

def raw(name, a=0.0, b=None, rate=1.0):
    """Part of a recording as mono; rate < 1 plays it slower and lower."""
    if name not in _cache:
        path = next(os.path.join(RAW, f) for f in sorted(os.listdir(RAW)) if f.rsplit(".", 1)[0] == name)
        out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        _cache[name] = np.frombuffer(out, np.float32).astype(float)
    x = _cache[name][sec(a):None if b is None else sec(b)]
    x = x - x.mean()
    if rate != 1.0:
        x = signal.resample(x, int(len(x) / rate))
    return x


def norm(x, level=-20.0):
    """RMS level in dB."""
    return x * db(level) / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def peak(x, level=0.0):
    return x * db(level) / (np.abs(x).max() + 1e-12)


# ---- filters

def _sos(kind, f, order):
    return signal.butter(order, f, kind, fs=SR, output="sos")


def lp(x, f, order=2):
    return signal.sosfilt(_sos("low", f, order), x, axis=0)


def hp(x, f, order=2):
    return signal.sosfilt(_sos("high", f, order), x, axis=0)


def bp(x, a, b, order=2):
    return signal.sosfilt(_sos("band", (a, b), order), x, axis=0)


def shelf(x, f, gain, high=False):
    """Low shelf (or high shelf), gain in dB."""
    low = lp(x, f, 1)
    return low + (x - low) * db(gain) if high else x + low * (db(gain) - 1)


def ring(x, f, t60):
    """One resonant mode: a two-pole that rings at f for t60 seconds."""
    r = 10 ** (-3 / (t60 * SR))
    w = 2 * np.pi * f / SR
    return signal.lfilter([(1 - r)], [1, -2 * r * np.cos(w), r * r], x)


def sweep(x, freqs, res=0.7, kind="low"):
    """State variable filter with a moving cutoff (freqs has one value per sample)."""
    g = np.tan(np.pi * np.clip(freqs, 20, 20000) / SR)
    k = 1 / res
    a1 = 1 / (1 + g * (g + k))
    a2 = g * a1
    a3 = g * a2
    low = np.empty(len(x))
    band = np.empty(len(x))
    s1 = s2 = 0.0
    for i, v0 in enumerate(x.tolist()):
        v3 = v0 - s2
        v1 = a1[i] * s1 + a2[i] * v3
        v2 = s2 + a2[i] * s1 + a3[i] * v3
        s1 = 2 * v1 - s1
        s2 = 2 * v2 - s2
        low[i] = v2
        band[i] = v1
    return low if kind == "low" else band * k


def calm(x, most=18):
    """Take the narrow, constant resonances out of a recording (a tub, a mains hum), keep its broad color."""
    f, p = signal.welch(x, SR, nperseg=16384)
    grid = np.geomspace(60, 12000, 480)
    d = 10 * np.log10(np.interp(grid, f, p) + 1e-20)
    fine = np.convolve(np.pad(d, 3, "edge"), np.ones(7) / 7, "valid")
    wide = np.convolve(np.pad(d, 45, "edge"), np.hanning(91) / np.hanning(91).sum(), "valid")
    cut = np.clip(fine - wide, 0, most)
    taps = signal.firwin2(8193, np.concatenate([[0], grid, [SR / 2]]), db(-np.concatenate([[0], cut, [0]])), fs=SR)
    return signal.fftconvolve(x, taps, "same")


def around(fn, x):
    """Run a filter on a loop as if it had been playing for ever."""
    n = len(x)
    return fn(np.concatenate([x, x, x]))[2 * n:]


# ---- sources

def shaped(n, rng, gain):
    """Noise that is periodic in n; gain(f) is its spectrum. Unit RMS."""
    f = np.fft.rfftfreq(n, 1 / SR)
    s = np.exp(2j * np.pi * rng.random(len(f))) * rng.rayleigh(1, len(f)) * gain(np.maximum(f, 1e-3))
    s[0] = 0
    x = np.fft.irfft(s, n)
    return x / np.sqrt(np.mean(x ** 2))


def band(lo, hi, up=2.0, down=2.0):
    """Smooth band shape: rises with slope `up` below lo and falls with slope `down` above hi."""
    return lambda f: 1 / np.sqrt(1 + (lo / f) ** (2 * up)) / np.sqrt(1 + (f / hi) ** (2 * down))


def slow(n, rng, cycles, depth=1.0):
    """Slow wandering curve, periodic in n, about -1..1; cycles is the fastest movement in cycles per loop."""
    t = np.arange(n) / n
    y = sum(rng.normal() / np.sqrt(k) * np.sin(2 * np.pi * (k * t + rng.random())) for k in range(1, cycles + 1))
    return depth * y / np.abs(y).max()


def tone(n, f, phase=0.0, bend=None):
    """Sine with a whole number of cycles in n. bend: periodic curve in cycles that shifts its phase."""
    k = max(1, round(f * n / SR))
    p = k * np.arange(n) / n + phase
    return np.sin(2 * np.pi * (p if bend is None else p + bend))


def glide(freqs, phase=0.0):
    return np.sin(2 * np.pi * (np.cumsum(freqs) / SR + phase))


def times(d):
    return np.arange(sec(d)) / SR


def decay(n, t60, attack=0.001):
    t = np.arange(n) / SR
    return np.minimum(1, t / attack) * 10 ** (-3 * t / t60)


def curve(n, *points):
    """Straight lines through (time s, value) points."""
    p = np.array(points, float)
    return np.interp(np.arange(n) / SR, p[:, 0], p[:, 1])


def smooth(n, *points):
    """Eased curve through (time s, value) points."""
    p = np.array(points, float)
    t = np.arange(n) / SR
    i = np.clip(np.searchsorted(p[:, 0], t, "right") - 1, 0, len(p) - 2)
    u = np.clip((t - p[i, 0]) / (p[i + 1, 0] - p[i, 0]), 0, 1)
    return p[i, 1] + (p[i + 1, 1] - p[i, 1]) * u * u * (3 - 2 * u)


def stretch(x, n, rng, win=8192, wrap_round=True, pos=None):
    """Draw a recording out to n samples: its moving spectrum, with fresh phases. Periodic when wrap_round."""
    hop = win // 4
    frames = int(np.ceil(n / hop)) if wrap_round else n // hop + 5
    step = n / frames if wrap_round else hop
    w = np.hanning(win + 1)[:-1]
    out = np.zeros(n if wrap_round else n + 2 * win)
    src = np.pad(x, (win // 2, win))
    for i in range(frames):
        u = i / frames if pos is None else pos(i / frames)
        if wrap_round and pos is None:
            u = 1 - abs(2 * u - 1)  # there and back, so that the end meets the start
        p = int(u * max(1, len(x) - win // 2))
        s = np.abs(np.fft.rfft(src[p:p + win] * w)) * np.exp(2j * np.pi * rng.random(win // 2 + 1))
        g = np.fft.irfft(s) * w
        at = int(round(i * step))
        if wrap_round:
            out[(at + np.arange(win)) % n] += g
        else:
            out[at:at + win] += g
    return out if wrap_round else out[win // 2:win // 2 + n]


# ---- time

def wrap(x, n):
    """Fold a long render onto a loop of n samples."""
    pad = -len(x) % n
    return np.pad(x, [(0, pad)] + [(0, 0)] * (x.ndim - 1)).reshape((-1, n) + x.shape[1:]).sum(0)


def loopify(x, n, fade=1.0):
    """Steady recording -> loop of n samples, by an equal power fade of its overrun into its start."""
    k = min(sec(fade), len(x) - n)
    assert k > 0, "recording too short for this loop"
    y = x[:n].copy()
    u = np.linspace(0, np.pi / 2, k)
    y[:k] = y[:k] * np.sin(u) + x[n:n + k] * np.cos(u)
    return y


def put(out, x, at, gain=1.0):
    """Add x into out at a time in seconds."""
    i = sec(at)
    m = min(len(x), len(out) - i)
    if m > 0:
        out[i:i + m] += x[:m] * gain
    return out


def put_round(out, x, at, gain=1.0):
    """The same on a loop: what runs over the end comes in at the start."""
    np.add.at(out, (sec(at) + np.arange(len(x))) % len(out), x * gain)
    return out


def fade(x, a=0.002, b=0.05):
    y = x.copy()
    na, nb = sec(a), sec(b)
    up, down = np.linspace(0, 1, na), 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, nb))
    if y.ndim == 2:
        up, down = up[:, None], down[:, None]
    y[:na] *= up
    y[-nb:] *= down
    return y


def stereo(left, right):
    return np.stack([left, right], -1)


def pan(x, p):
    """p from -1 to 1, equal power."""
    a = (np.asarray(p) + 1) * np.pi / 4
    return stereo(x * np.cos(a), x * np.sin(a))


def far(x, rng, t60, dark, n=None):
    """Baked distance for things that are far away inside a sound: a dark, dense tail."""
    m = sec(t60 * 1.2)
    ir = rng.normal(size=m) * 10 ** (-3 * np.arange(m) / SR / t60)
    ir = lp(ir, dark, 1) * np.minimum(1, np.arange(m) / sec(0.02))
    ir /= np.sqrt(np.sum(ir ** 2))
    y = signal.fftconvolve(x, ir)
    return y if n is None else y[:n]


def bubble(f, t60, rise=0.15):
    """The sound of one air bubble in water: a ringing sine that climbs a little as it nears the surface."""
    n = sec(t60 * 1.2)
    t = np.arange(n) / SR
    return glide(f * (1 + rise * t / t60)) * decay(n, t60, 0.0015)


# ---- level

_K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585])
_K2 = ([1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621])


def blocks(x, size=0.4, hop=0.1):
    """BS.1770 loudness of every 400 ms block, in LUFS."""
    y = x if x.ndim == 2 else x[:, None]
    y = np.pad(y, ((0, max(0, sec(size) - len(y))), (0, 0)))
    y = signal.lfilter(*_K2, signal.lfilter(*_K1, y, axis=0), axis=0)
    c = np.concatenate([[0], np.cumsum((y ** 2).sum(1))])
    i = np.arange(0, len(y) - sec(size) + 1, sec(hop))
    return -0.691 + 10 * np.log10((c[i + sec(size)] - c[i]) / sec(size) + 1e-12)


def integrated(x):
    b = blocks(x)
    b = b[b > -70]
    gate = 10 * np.log10(np.mean(10 ** (b / 10))) - 10
    return 10 * np.log10(np.mean(10 ** (b[b > gate] / 10)))


def true_peak(x):
    return 20 * np.log10(np.abs(signal.resample_poly(x, 4, 1, axis=0)).max() + 1e-12)


def limit(x, ceiling, around_loop=False):
    """Clean peak limiter: the gain moves over 4 ms, never clips."""
    y = np.concatenate([x, x, x]) if around_loop else np.pad(x, [(0, sec(0.02))] + [(0, 0)] * (x.ndim - 1))
    a = np.abs(y) if y.ndim == 1 else np.abs(y).max(1)
    need = np.minimum(1, db(ceiling) / np.maximum(a, 1e-9))
    k = sec(0.004)
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(need, 2 * k + 1)
    w = np.hanning(2 * k + 1)
    g = signal.fftconvolve(np.pad(g, k, mode="edge"), w / w.sum(), "valid")
    y = y * (g if y.ndim == 1 else g[:, None])
    return y[len(x):2 * len(x)] if around_loop else y[:len(x)]


def write(path, x, kbps):
    ch = 1 if x.ndim == 1 else 2
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-",
                    "-c:a", "aac", "-b:a", f"{kbps}k", "-map_metadata", "-1", "-fflags", "+bitexact",
                    "-movflags", "+faststart", path],
                   input=x.astype(np.float32).tobytes(), check=True)
