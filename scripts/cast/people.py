"""AURA's cast. Every person is original: formulas in, one small binary file each out.
Run: python3 scripts/cast/people.py [names]   Motion comes from KayKit's CC0 clips (see clips.py)."""
import os, struct, sys, json
from concurrent.futures import ProcessPoolExecutor
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from sdf import *

OUT = os.path.join(os.path.dirname(__file__), '../../public/cast')
BONES = ['root', 'hips', 'spine', 'chest', 'head', 'upperarm.l', 'lowerarm.l', 'wrist.l', 'hand.l', 'upperarm.r', 'lowerarm.r', 'wrist.r', 'hand.r', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l', 'upperleg.r', 'lowerleg.r', 'foot.r', 'toes.r', 'lid.l', 'lid.r', 'brow']
B = {n: i for i, n in enumerate(BONES)}
ARM, LEG = 1.37, 0.095
HEAD = v(0, 1.665, 0.02)
def h(x, y, z): return (HEAD[0] + x, HEAD[1] + y, HEAD[2] + z)
def hexc(s): s = s.lstrip('#'); return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], F) ** 2.2
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------- body volumes ----------
def head_shape(c):
    w, jaw = c.get('wide', 1), c.get('jaw', 1)
    f = blend(0.07, egg(h(0, 0.035, -0.012), (0.137 * w, 0.150, 0.150)), egg(h(0, -0.055, 0.034), (0.108 * w * jaw, 0.112, 0.108)))
    f = blend(0.05, f, twin(ball(h(0.062 * w, -0.046, 0.082), 0.047)), ball(h(0, -0.132 , 0.082), 0.030 * jaw))
    f = blend(0.022, f, blend(0.02, egg(h(0, -0.022, 0.150), (0.0215 * c.get('nose', 1), 0.018, 0.022)), twin(ball(h(0.015 * c.get('nose', 1), -0.027, 0.140), 0.011)), rod(h(0, 0.035, 0.122), h(0, -0.012, 0.146), 0.009, 0.013)))
    f = blend(0.025, f, twin(rod(h(0.026, 0.066, 0.123), h(0.078, 0.062, 0.100), 0.010)))
    f = cut(f, twin(ball(h(0.052, 0.010, 0.106), 0.0385)), 0.016)
    if c.get('ears', 1):
        ear = path([h(0.139 * w, 0.024, -0.016), h(0.143 * w, 0.006, -0.018), h(0.135 * w, -0.026, -0.006)], [0.0150, 0.0145, 0.0095], 0.01); f = blend(0.007, f, twin(cut(ear, ball(h(0.143 * w, 0.008, 0.002), 0.0105), 0.006)))
    f = cut(f, mouth(1.0), 0.006)
    lip = path([h(-0.026, -0.104, 0.128), h(0, -0.109, 0.136), h(0.026, -0.104, 0.128)], [0.004, 0.0075, 0.004])
    f = blend(0.012, f, lip)
    return blend(0.045, f, rod((0, 1.40, -0.012), (0, 1.55, 0.0), 0.047, 0.050))
def mouth(k):
    pts = [(-1, 0), (-.66, 0), (-.33, 0), (0, 0), (.33, 0), (.66, 0), (1, 0)]
    P = [h(0.049 * t, -0.094 + 0.024 * t * t, 0.142 - 0.034 * t * t) for t, _ in pts]
    return path(P, [k * (0.0030 + 0.0095 * (1 - t * t)) for t, _ in pts])
def hand():
    A = ARM; f = egg((0.708, A - 0.002, 0.002), (0.050, 0.019, 0.036))
    for i, z in enumerate((0.029, 0.010, -0.010, -0.027)):
        L = (0.062, 0.070, 0.066, 0.050)[i]; x = 0.742
        f = blend(0.012, f, path([(x, A, z), (x + L * .55, A - 0.006, z * 1.1), (x + L, A - 0.022, z * 1.08)], [0.0125, 0.0115, 0.0098]))
    return blend(0.018, f, path([(0.690, A - 0.002, 0.022), (0.722, A - 0.008, 0.052), (0.750, A - 0.014, 0.064)], [0.015, 0.0125, 0.0105]), rod((0.64, A, 0), (0.69, A, 0), 0.0265, 0.027))
def arm(g=0.0, a=0.15, b=0.66): return path([(a, ARM - 0.004, -0.004), (0.29, ARM, 0), (0.415, ARM, 0), (0.50, ARM, 0), (b, ARM, 0)], [0.050 + g, 0.046 + g, 0.038 + g, 0.040 + g, 0.027 + g], 0.02)
def torso(c, g=0.0):
    s, wa, bu = c.get('shoulder', 1), c.get('waist', 1), c.get('bust', 0)
    f = blend(0.12, egg((0, 1.275, -0.008), (0.148 * s + g, 0.158, 0.098 + g)), egg((0, 1.075, 0.0), (0.118 * wa + g, 0.150, 0.088 * wa + g)), egg((0, 0.925, -0.006), (0.134 * c.get('hip', 1) + g, 0.095 + g, 0.104 + g)))
    if bu: f = blend(0.05, f, twin(ball((0.058, 1.262, 0.062), 0.052 * bu + g)))
    if c.get('belly'): f = blend(0.09, f, ball((0, 1.06, 0.045), 0.098 * c['belly'] + g))
    return blend(0.06, f, twin(rod((0.03, 1.40, -0.012), (0.150 * s, 1.372, -0.006), 0.044 + g, 0.050 + g)))
def leg(g=0.0): return blend(0.03, path([(LEG, 0.87, 0), (LEG, 0.70, 0.004), (LEG, 0.47, 0.006), (LEG, 0.34, -0.010), (LEG, 0.09, 0)], [0.086 + g, 0.074 + g, 0.057 + g, 0.053 + g, 0.036 + g], 0.05))
def pipe(g=0.0): return blend(0.03, path([(LEG, 0.87, 0), (LEG, 0.66, 0.002), (LEG, 0.46, 0.002), (LEG, 0.07, -0.002)], [0.086 + g, 0.073 + g, 0.060 + g, 0.053 + g], 0.06))
def folds(p): return np.sin(p[..., 1] * 95 + 9 * p[..., 0] + 3 * np.sin(p[..., 2] * 30)) * 0.5 + np.sin(p[..., 1] * 47 - 22 * p[..., 0]) * 0.5
def near(y, w): return lambda p: np.exp(-((p[..., 1] - y) / w) ** 2)

# ---------- skinning ----------
def weights(p, bone=None):
    n = len(p); W = np.zeros((n, len(BONES)), F)
    if bone: W[:, B[bone]] = 1; return W
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; L = p[:, 0] >= 0
    a = ss(0.125, 0.215, x) * ss(1.17, 1.30, y) * (y < 1.49); e, w2 = ss(0.375, 0.455, x), ss(0.630, 0.672, x)
    legy = 1 - ss(0.80, 0.94, y); knee = 1 - ss(0.41, 0.52, y); ank = 1 - ss(0.075, 0.125, y); toe = ss(0.085, 0.135, z) * ank
    mid = ss(0.0, 0.022, x)  # between the legs, share them
    head = ss(1.455, 1.515, y) * 1.0; t1, t2 = ss(0.95, 1.05, y), ss(1.12, 1.26, y)
    body = (1 - a) * (1 - legy) * (1 - head)
    W[:, B['hips']] = body * (1 - t1); W[:, B['spine']] = body * t1 * (1 - t2); W[:, B['chest']] = body * t1 * t2
    W[:, B['head']] = head * (1 - a)
    for s, m in (('l', L), ('r', ~L)):
        q = a * m
        W[:, B['upperarm.' + s]] += q * (1 - e); W[:, B['lowerarm.' + s]] += q * e * (1 - w2); W[:, B['hand.' + s]] += q * e * w2
        g = legy * (1 - a) * (m * (0.5 + 0.5 * mid) + (~m) * (0.5 - 0.5 * mid))
        W[:, B['upperleg.' + s]] += g * (1 - knee); W[:, B['lowerleg.' + s]] += g * knee * (1 - ank); W[:, B['foot.' + s]] += g * knee * ank * (1 - toe); W[:, B['toes.' + s]] += g * knee * ank * toe
    return W

class Person:
    def __init__(s): s.P, s.N, s.T, s.C, s.R, s.W, s.fs, s.n = [], [], [], [], [], [], [], 0; s.G = []
    def add(s, f, lo, hi, step, tris, colour, rough=0.8, bone=None, ao=True, pat=0):
        tris = max(200, int(tris * 0.62))
        p, n, t = mesh(f, lo, hi, step, tris); s.raw(p, n, t, colour(p, n) if callable(colour) else np.tile(hexc(colour), (len(p), 1)), rough, bone, pat)
        if ao: s.fs.append((f, np.array(lo) - .06, np.array(hi) + .06))
    def pair(s, f, lo, hi, step, tris, colour, rough=0.8, bone=None):
        for k in (1, -1):
            g = f if k == 1 else (lambda p: f(p * v(-1, 1, 1))); a = [lo[0], hi[0]] if k == 1 else [-hi[0], -lo[0]]
            s.add(g, (a[0], lo[1], lo[2]), (a[1], hi[1], hi[2]), step, tris, colour, rough, bone and bone + ('.l' if k == 1 else '.r'))
    def raw(s, p, n, t, c, rough, bone=None, pat=0):
        s.G.append(np.full(len(p), pat, F))
        s.P.append(p); s.N.append(n); s.T.append(t + s.n); s.C.append(c.astype(F)); s.R.append(np.full(len(p), rough, F) if np.isscalar(rough) else rough); s.W.append(weights(p, bone)); s.n += len(p)
    def save(s, name, extra):
        P, N, T, C, R, W, G = [np.concatenate(a) for a in (s.P, s.N, s.T, s.C, s.R, s.W, s.G)]
        # Soft contact shadow from the shapes themselves.
        occ = np.ones(len(P), F)
        for d in (0.012, 0.035, 0.080):
            q = P + N * d; m = np.full(len(P), d, F)
            for f, lo, hi in s.fs:
                k = ((q > lo) & (q < hi)).all(1)
                if k.any(): m[k] = np.minimum(m[k], f(q[k]))
            occ *= 1 - 0.42 * np.clip(1 - m / d, 0, 1)
        eye = R < 0.1; occ[eye] = 1; C = C * (occ[:, None] ** np.array([0.85, 1.0, 1.0], F))
        top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w /= w.sum(1, keepdims=True); w = np.round(w * 255).astype(int); w[:, 0] += 255 - w.sum(1)
        head = json.dumps({'v': len(P), 't': len(T), 'bones': BONES, **extra}).encode(); head += b' ' * (-len(head) % 4)
        assert len(P) < 65536
        raw = struct.pack('<I', len(head)) + head + np.round(P * 16000).astype('<i2').tobytes() + (b'\0\0' if len(P) % 2 else b'')
        raw += np.concatenate([np.round(N * 127), G[:, None]], 1).astype('i1').tobytes() + np.concatenate([np.round(np.clip(C, 0, 1) ** (1 / 2.2) * 255), np.round(R * 255)[:, None]], 1).astype('u1').tobytes()
        raw += top.astype('u1').tobytes() + w.astype('u1').tobytes() + T.astype('<u2').tobytes()
        open(os.path.join(OUT, name + '.bin'), 'wb').write(raw); print(f'{name}: {len(P)} points, {len(T)} triangles, {len(raw) // 1024} KB', flush=True)

# ---------- faces ----------
def eyes(m, c):
    """Rings on a ball, so the iris edge is crisp at any distance."""
    r = 0.0365; iris = hexc(c.get('iris', '#5a3a22')); bands = [(0, hexc('#050507'), 0.04), (0.23, hexc('#050507'), 0.04), (0.23, iris * 0.75, 0.05), (0.36, iris * 1.9, 0.05), (0.46, iris * 1.1, 0.05), (0.50, iris * 0.25, 0.05), (0.53, hexc('#f6f3ee'), 0.06), (1.0, hexc('#f6f3ee'), 0.06), (1.7, hexc('#e6ded8'), 0.06)]
    for k in (1, -1):
        cx = np.array(h(0.052 * k, 0.010, 0.106), F); yaw = 0.10 * k; seg = 28; P, C, R = [], [], []
        for a, col, ro in bands:
            for j in range(seg):
                t = 2 * np.pi * j / seg; d = np.array([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a)], F); d = np.array([d[0] * np.cos(yaw) + d[2] * np.sin(yaw), d[1], -d[0] * np.sin(yaw) + d[2] * np.cos(yaw)], F); P.append(d); C.append(col); R.append(ro)
        T = [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(len(bands) - 1) for j in range(seg)] + [[i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(len(bands) - 1) for j in range(seg)]
        P = np.array(P, F); T = np.array(T); T = T[:, [0, 2, 1]]
        n = np.cross(P[T[60, 1]] - P[T[60, 0]], P[T[60, 2]] - P[T[60, 0]]); T = T if n @ P[T[60, 0]] > 0 else T[:, ::-1]
        m.raw(cx + P * r, P, T, np.array(C, F), np.array(R, F), 'head')
        g = np.array([[0, 0, 1.0]], F); o = cx + v(-0.0085, 0.011, 0) ; q = o + v(0, 0, np.sqrt(max(1e-6, r * r - 0.0085 ** 2 - 0.011 ** 2)) + 0.0012); ang = np.linspace(0, 2 * np.pi, 12, endpoint=False)
        disc = np.concatenate([[q], q + 0.0052 * np.stack([np.cos(ang), np.sin(ang), -0.25 * np.cos(ang) * -1 - 0.3 * np.sin(ang)], -1)]).astype(F)
        m.raw(disc, np.tile(g, (13, 1)), np.array([[0, i + 1, (i + 1) % 12 + 1] for i in range(12)]), np.ones((13, 3), F), 0.02, 'head')
        # The lid: a cap that rests above the iris and turns down to blink.
        R2 = r + 0.0022; cap = both(shell(ball(cx, R2), 0.0018), lambda p, cx=cx: -((p[..., 1] - cx[1]) * np.cos(-0.70) + (p[..., 2] - cx[2]) * np.sin(-0.70)))
        lid = both(cap, side(2, -1, cx[2] - 0.022))
        m.add(lid, cx - 0.05, cx + 0.05, 0.0021, 700, c['lid'], 0.5, 'lid.l' if k == 1 else 'lid.r', ao=False)
        if c.get('lash', 0):
            lash = path([tuple(cx + v(np.cos(t) * k * 1.02 * R2, np.sin(0.50) * 0 + 0.0245 - 0.016 * abs(np.cos(t)) ** 3, np.sin(t) * R2 * 0.92)) for t in np.linspace(0.12, 2.8, 9)], [0.0032, 0.0028, 0.0024, 0.002, 0.002, 0.002, 0.0018, 0.0015, 0.001])
            m.add(lash, cx - 0.06, cx + 0.06, 0.0016, 500, '#1a1210', 0.6, 'lid.l' if k == 1 else 'lid.r', ao=False)
def face(m, c):
    skin, blush = hexc(c['skin']), hexc(c['skin']) * v(1.12, 0.72, 0.68); lips = hexc(c.get('lips', c['skin'])) if 'lips' in c else hexc(c['skin']) * v(0.92, 0.6, 0.58)
    def col(p, n):
        q = p - HEAD; C = np.tile(skin, (len(p), 1))
        def add(C, w, t): return C * (1 - w[:, None]) + t * w[:, None]
        ck = np.exp(-(((np.abs(q[:, 0]) - 0.076) / 0.030) ** 2 + ((q[:, 1] + 0.040) / 0.026) ** 2)) * (q[:, 2] > 0.02); C = add(C, 0.55 * ck, blush)
        C = add(C, 0.45 * np.exp(-(((q[:, 0]) / 0.024) ** 2 + ((q[:, 1] + 0.022) / 0.02) ** 2)) * (q[:, 2] > 0.12), blush); C = add(C, 0.5 * ss(0.125, 0.15, np.abs(q[:, 0])) * (np.abs(q[:, 1]) < 0.05), blush)
        inside = mouth(1.0)(p) < 0.0016; lp = np.exp(-((mouth(1.25)(p)) / 0.0042) ** 2) * (q[:, 2] > 0.08); C = add(C, 0.75 * lp, lips); C[inside] = hexc('#4a1418')
        if c.get('stubble'):
            jaw = ss(-0.030, -0.075, q[:, 1]) * ss(0.0, 0.05, q[:, 2]) * (p[:, 1] > 1.52); C = add(C, c['stubble'] * jaw * (1 - lp), hexc(c['hair'])  * 0.8 + skin * 0.2)
        return C
    m.add(head_shape(c), (-0.18, 1.41, -0.17), (0.18, 1.88, 0.21), 0.0036, 9000, col, 0.52)
    teeth = both(grow(mouth(1.0), -0.0015), lambda p: (HEAD[1] - 0.0935 + 9.5 * (p[..., 0] ** 2)) - p[..., 1]); teeth = both(teeth, side(2, 1, HEAD[2] + 0.1395))
    m.add(teeth, h(-0.05, -0.12, 0.09), h(0.05, -0.05, 0.16), 0.0016, 500, '#fbf7f0', 0.25, 'head', ao=False)
    eyes(m, c)
    b = c.get('browsize', 1); br = twin(path([h(0.022, 0.069, 0.1390), h(0.050, 0.078, 0.1335), h(0.084, 0.064, 0.1090)], [0.0065 * b, 0.0068 * b, 0.0028 * b], 0.004))
    m.add(br, h(-0.1, 0.03, 0.07), h(0.1, 0.10, 0.17), 0.0022, 900, c.get('browcol', c['hair']), 0.8, 'brow', ao=False)

# ---------- hair ----------
def strands(k=1.0, twist=0.0): return lambda p: np.sin(np.arctan2(p[..., 0], p[..., 2] - HEAD[2] + 0.02) * 26 + twist * p[..., 1] * 60 + 3 * np.sin(p[..., 1] * 40)) * k
def cap(front=0.075, back=-0.10, g=0.014, sideburn=-0.02, puff=(1, 1, 1)):
    base = egg(h(0, 0.040, -0.016), ((0.139 + g) * puff[0], (0.152 + g) * puff[1], (0.152 + g) * puff[2]))
    def line(p):  # the hairline: high in front, low behind the ears
        q = p - HEAD; t = ss(0.02, 0.095, q[..., 2]); s = ss(-0.03, 0.03, q[..., 2]) * (1 - t); y = back * (1 - ss(-0.05, 0.0, q[..., 2])) + (sideburn * ss(-0.05, 0.0, q[..., 2])) * (1 - t) + front * t - 0.10 * 0 * s
        return y - q[..., 1]
    return both(base, line, 0.018)
def curls(seed, n, r, reach=(0.150, 0.150, 0.155), front=0.07, back=-0.08):
    rng = np.random.default_rng(seed); fs = [cap(front, back, 0.012)]
    i = 0
    while i < n:
        d = rng.normal(size=3); d /= np.linalg.norm(d); q = d * np.array(reach) + (0, 0.04, -0.016)
        if q[1] < (front if q[2] > 0.05 else back * (1 if q[2] < -0.03 else 0.1)) + 0.01: continue
        fs.append(ball(h(*q), r * rng.uniform(0.8, 1.2))); i += 1
    return blend(0.018, *fs)
def hair(m, c):
    s, col = c['style'], c['hair']; lo, hi = h(-0.24, -0.33, -0.28), h(0.24, 0.27, 0.20)
    if s == 'ponytail':
        f = blend(0.03, cap(0.088, -0.075, 0.010, -0.015), ball(h(0, 0.10, -0.165), 0.040)); tail = path([h(0, 0.105, -0.185), h(0, 0.075, -0.250), h(0.008, -0.03, -0.268), h(0.0, -0.14, -0.235)], [0.030, 0.046, 0.043, 0.010], 0.03); f = blend(0.02, f, tail)
    elif s == 'swept': f = blend(0.03, cap(0.078, -0.085, 0.014, -0.012), path([h(0.085, 0.105, 0.105), h(0.02, 0.150, 0.125), h(-0.075, 0.130, 0.095), h(-0.125, 0.07, 0.04)], [0.026, 0.042, 0.040, 0.020], 0.02), path([h(0.06, 0.165, 0.05), h(-0.05, 0.190, 0.03), h(-0.11, 0.13, -0.02)], [0.03, 0.036, 0.03], 0.02))
    elif s == 'messy': f = curls(3, 46, 0.034, (0.142, 0.158, 0.150), 0.062, -0.08)
    elif s == 'curly': f = curls(8, 90, 0.036, (0.165, 0.165, 0.165), 0.075, -0.12)
    elif s == 'bob': f = blend(0.03, cap(0.070, -0.12, 0.018, -0.10), twin(path([h(0.128, 0.03, 0.03), h(0.142, -0.06, 0.018), h(0.125, -0.135, 0.030)], [0.032, 0.036, 0.016], 0.02)), path([h(-0.02, 0.150, 0.112), h(0.06, 0.110, 0.126), h(0.118, 0.045, 0.085)], [0.022, 0.026, 0.014], 0.02), egg(h(0, -0.07, -0.085), (0.130, 0.085, 0.075)))
    elif s == 'bun': f = blend(0.028, cap(0.082, -0.080, 0.011, -0.012), egg(h(0, 0.02, -0.200), (0.062, 0.058, 0.050)))
    elif s == 'short': f = cap(0.080, -0.070, 0.008, -0.025)
    else: f = blend(0.03, cap(0.072, -0.085, 0.012, -0.015), path([h(-0.07, 0.115, 0.108), h(0.0, 0.155, 0.118), h(0.085, 0.120, 0.095)], [0.024, 0.036, 0.022], 0.02))
    base = hexc(col)
    def colour(p, n): t = 0.5 + 0.5 * strands(1, 0.3)(p); return base * (0.78 + 0.5 * t[:, None])
    m.add(bump(f, 0.0024 if s not in ('messy', 'curly') else 0.0012, strands(1, 0.3)), lo, hi, 0.0044, 6000, colour, 0.46, 'head')
def beard(m, c, full=True):
    f = head_shape({**c}); q = lambda p: p - HEAD
    zone = lambda p: np.maximum(np.maximum(q(p)[..., 1] + (0.062 if full else 0.05) - 1.15 * np.maximum(np.abs(q(p)[..., 0]) - 0.050, 0), -(q(p)[..., 2] - 0.018 - 0.4 * np.maximum(q(p)[..., 1] + 0.05, 0))), -(q(p)[..., 1] + 0.19))
    g = both(grow(f, 0.0105), zone, 0.026); g = cut(g, grow(mouth(1.0), 0.0065), 0.006); mo = twin(path([h(0.004, -0.066, 0.151), h(0.026, -0.068, 0.146), h(0.047, -0.084, 0.122)], [0.0085, 0.0085, 0.004], 0.004))
    m.add(bump(blend(0.01, g, mo) if full else mo, 0.0012, lambda p: np.sin(p[..., 0] * 420) * np.sin(p[..., 1] * 260)), h(-0.17, -0.20, -0.02), h(0.17, 0.02, 0.19), 0.0034, 3600, c['hair'], 0.8, 'head')

# ---------- clothes ----------
def shoe(m, col, sole='#f4f2ec', boot=0.0, accent=None):
    up = blend(0.045, egg((LEG, 0.046, 0.078), (0.047, 0.046, 0.082)), egg((LEG, 0.058, -0.006), (0.044, 0.056, 0.055)), rod((LEG, 0.06, -0.004), (LEG, 0.105 + boot, -0.004), 0.043, 0.045)); up = both(up, above(0.020), 0.006); s = both(blend(0.02, box((LEG, 0.019, 0.040), (0.050, 0.019, 0.125), 0.017), egg((LEG, 0.02, 0.10), (0.053, 0.026, 0.072))), both(above(0.001), below(0.036)), 0.006)
    ac = hexc(accent or col); base = hexc(col)
    def colr(p, n): q = p[:, 2]; t = (np.abs(np.sin(q * 62)) > 0.86) & (np.abs(np.abs(p[:, 0]) - LEG) < 0.028) & (q > 0.03) & (n[:, 1] > 0.3) if not boot else np.zeros(len(p), bool); C = np.tile(base, (len(p), 1)); C[t] = hexc('#ffffff'); w = (np.abs(p[:, 1] - 0.055 - 0.25 * (q - 0.02)) < 0.010) & (np.abs(n[:, 0]) > 0.6) & (q < 0.09) & (q > -0.05); C[w] = ac; return C
    m.pair(up, (0.03, 0, -0.08), (0.16, 0.17 + boot, 0.18), 0.0042, 1700, colr, 0.6); m.pair(s, (0.03, -0.01, -0.11), (0.16, 0.05, 0.19), 0.0046, 700, sole, 0.8)
def drape(c, g, hem):
    q = c.get('hip', 1); return blend(0.05, torso(c, g), egg((0, 0.94, -0.004), (0.146 * q + g, 0.13, 0.112 + g)), rod((0, 0.95, 0), (0, hem - 0.03, 0.002), 0.112 + g, 0.112 + g + 0.16 * max(0, 0.90 - hem)), *([twin(rod((0.050, 0.92, 0), (0.078, hem - 0.03, 0.002), 0.100 + g, 0.106 + g))] if hem < 0.84 else []))
def top(m, c, col, sleeve=0.30, hem=0.905, g=0.016, rough=0.9, neck=1.425, tris=5200, vee=0.0, pat=0):
    f = torso(c, g)
    f = drape(c, g, hem)
    if sleeve: f = blend(0.05, f, twin(both(arm(g + 0.008), side(0, 1, sleeve))))
    f = both(f, both(above(hem), below(neck)), 0.010)
    f = cut(f, blend(0.02, rod((0, neck - 0.012, 0.002), (0, 1.60, 0.01), 0.058, 0.07), *([rod((0, neck, 0.10), (0, neck - vee, 0.13), 0.035, 0.012)] if vee else [])), 0.008)
    f = bump(f, 0.0030, lambda p: folds(p) * (near(1.02, 0.09)(p) + 0.7 * np.exp(-((np.abs(p[..., 0]) - 0.20) / 0.05) ** 2) + (0.8 * np.exp(-((np.abs(p[..., 0]) - 0.415) / 0.05) ** 2) if sleeve > 0.42 else 0)))
    w = max(0.27, sleeve + 0.03); m.add(f, (-w, hem - 0.02, -0.19), (w, 1.47, 0.22), 0.0062, tris, col, rough, pat=pat); return f
def trousers(m, c, col, end=0.075, g=0.010, rough=0.92, tris=3400, waist=0.935):
    pel = egg((0, 0.915, -0.006), (0.136 * c.get('hip', 1) + g, 0.098 + g, 0.106 + g)); f = both(blend(0.045, pel, twin(pipe(g))), both(above(end), below(waist)), 0.008)
    f = bump(f, 0.0032, lambda p: folds(p) * (0.6 * near(0.46, 0.04)(p) + near(0.14, 0.05)(p) * (end < 0.2) + 0.4 * near(0.80, 0.05)(p)))
    m.add(f, (-0.23, end - 0.02, -0.17), (0.23, 1.0, 0.17), 0.0064, tris, col, rough)
def skin_arms(m, c, a=0.24): m.pair(arm(0, 0.16), (a, ARM - 0.08, -0.08), (0.675, ARM + 0.08, 0.08), 0.0056, 900, c['skin'], 0.55)
def hands(m, c, glove=None): m.pair(grow(hand(), 0.004 if glove else 0), (0.645, ARM - 0.07, -0.07), (0.84, ARM + 0.05, 0.10), 0.0032, 2000, glove or c['skin'], 0.85 if glove else 0.55)
def skin_legs(m, c): m.pair(leg(), (0.0, 0.07, -0.11), (0.21, 0.70, 0.11), 0.0064, 1200, c['skin'], 0.55)

# ---------- the cast ----------
def runner():
    c = dict(skin='#a8693f', lid='#96593a', hair='#1c1210', style='ponytail', iris='#4a2a14', lash=1, bust=0.86, waist=0.90, shoulder=0.93, jaw=0.93, hip=1.0, lips='#b4543f'); m = Person(); face(m, c); hair(m, c)
    top(m, c, '#ff5a3c', pat=1, sleeve=0, hem=0.90, g=0.011, rough=0.7)
    m.add(both(torso(c, 0.002), both(above(1.25), below(1.47))), (-0.24, 1.24, -0.16), (0.24, 1.48, 0.16), 0.0062, 2200, c['skin'], 0.55); skin_arms(m, c, 0.14); hands(m, c); trousers(m, c, '#1f2a44', end=0.60, g=0.018, rough=0.75); skin_legs(m, c)
    shoe(m, '#22c3b5', accent='#ffd84a'); m.pair(both(leg(0.006), both(above(0.10), below(0.165))), (0.03, 0.09, -0.07), (0.16, 0.18, 0.07), 0.005, 300, '#ffffff', 0.95)
    m.add(both(shell(egg(h(0, 0.040, -0.016), (0.153, 0.166, 0.166)), 0.004), lambda p: np.abs(p[..., 1] - HEAD[1] - 0.078 - 0.10 * (p[..., 2] - HEAD[2])) - 0.013), h(-0.18, 0.03, -0.2), h(0.18, 0.13, 0.18), 0.004, 1300, '#ffd84a', 0.9, 'head')
    m.add(both(shell(arm(0.004), 0.004), lambda p: np.abs(p[..., 0] - 0.615) - 0.012), (0.58, 1.31, -0.06), (0.65, 1.43, 0.06), 0.0034, 400, '#202226', 0.4); m.add(box((0.615, ARM + 0.034, 0), (0.017, 0.006, 0.019), 0.005), (0.58, 1.38, -0.04), (0.65, 1.43, 0.04), 0.003, 250, '#59e0ff', 0.1, 'lowerarm.l')
    m.save('runner', {'size': 1.0})
def asthma():
    c = dict(skin='#d79a6c', lid='#c98a5e', hair='#2c1c14', style='messy', iris='#5b3b1c', jaw=0.95, shoulder=0.97); m = Person(); face(m, c); hair(m, c)
    f = lambda p, n: np.tile(hexc('#2f9e93'), (len(p), 1)); top(m, c, f, sleeve=0.635, hem=0.86, g=0.026, neck=1.43, tris=6500)
    m.add(blend(0.02, ring((0, 1.425, -0.018), 0.078, 0.026, 1, 1.0), egg((0, 1.38, -0.105), (0.095, 0.070, 0.042))), (-0.16, 1.28, -0.17), (0.16, 1.48, 0.12), 0.0052, 2000, '#2a8d84', 0.95, 'chest')
    m.add(blend(0.01, egg((0, 1.01, 0.108), (0.085, 0.052, 0.020))), (-0.12, 0.94, 0.05), (0.12, 1.08, 0.16), 0.0056, 500, '#268279', 0.95, 'spine'); m.add(twin(path([(0.028, 1.405, 0.085), (0.032, 1.34, 0.118), (0.034, 1.27, 0.124)], [0.0045, 0.0045, 0.006])), (-0.06, 1.24, 0.06), (0.06, 1.43, 0.15), 0.0028, 500, '#f7f4ec', 0.9, 'chest')
    glasses(m, '#20262e'); trousers(m, c, '#3b5b8c'); hands(m, c); shoe(m, '#f3efe6', accent='#e8512e'); m.save('asthma', {'size': 1.0})
def glasses(m, col, R=0.047):
    f = blend(0.004, *[ring(h(0.054 * k, 0.010, 0.1475), R, 0.0040, 2, 0.94) for k in (1, -1)], rod(h(-0.009, 0.018, 0.150), h(0.009, 0.018, 0.150), 0.0036), twin(path([h(0.099, 0.018, 0.143), h(0.140, 0.018, 0.09), h(0.146, 0.010, -0.01)], [0.0036, 0.0034, 0.003]))); m.add(f, h(-0.16, -0.05, -0.02), h(0.16, 0.07, 0.165), 0.0024, 3000, col, 0.3, 'head', ao=False)
def parent():
    c = dict(skin='#c68a5a', lid='#b67a4e', hair='#1e1512', style='swept', iris='#4a2d17', wide=1.03, jaw=1.08, shoulder=1.06, belly=0.75, browsize=1.25); m = Person(); face(m, c); hair(m, c); beard(m, c)
    top(m, c, '#f3b13c', pat=2, sleeve=0.46, hem=0.87, g=0.020, tris=9000, vee=0.06); m.add(both(torso(c, 0.004), both(above(1.30), below(1.47))), (-0.12, 1.29, -0.14), (0.12, 1.48, 0.16), 0.006, 900, '#ffffff', 0.9); skin_arms(m, c, 0.42); hands(m, c); trousers(m, c, '#56604e'); shoe(m, '#8a5a34', '#efe3cd'); m.save('parent', {'size': 1.03})
def child():
    c = dict(skin='#c98d5e', lid='#ba7e52', hair='#241712', style='curly', iris='#4a2d17', lash=1, jaw=0.92, waist=1.08, shoulder=0.84, belly=0.8); m = Person(); face(m, c); hair(m, c)
    top(m, c, '#2f7fd6', pat=3, sleeve=0.30, g=0.018, tris=8000); skin_arms(m, c); hands(m, c)
    trousers(m, c, '#e8504a', end=0.52, g=0.020); m.add(both(shell(drape(c, 0.028, 0.905), 0.005), lambda p: np.minimum(np.maximum(np.abs(np.abs(p[..., 0]) - 0.075) - 0.017, p[..., 1] - 1.45), np.maximum(np.maximum(np.abs(p[..., 0]) - 0.085, p[..., 1] - 1.20), -p[..., 2])) ), (-0.2, 0.93, -0.17), (0.2, 1.46, 0.19), 0.0052, 3200, '#e8504a', 0.92); skin_legs(m, c); shoe(m, '#ffd23f'); m.save('child', {'size': 0.62, 'head': 1.5})
def commuter():
    c = dict(skin='#8d5636', lid='#7c4a2e', hair='#130d0c', style='bob', iris='#33190c', lash=1, bust=0.92, waist=0.88, shoulder=0.92, jaw=0.94, hip=1.04, lips='#a13a3a'); m = Person(); face(m, c); hair(m, c)
    m.add(both(torso(c, 0.006), both(above(1.1), below(1.46))), (-0.1, 1.09, -0.02), (0.1, 1.47, 0.17), 0.006, 900, '#fff6ea', 0.85)
    top(m, c, '#d8a24a', pat=4, sleeve=0.635, hem=0.79, g=0.024, vee=0.15, neck=1.43, tris=8000)
    m.add(both(shell(torso(c, 0.030), 0.005), lambda p: np.abs(p[..., 1] - 1.055) - 0.017), (-0.2, 1.02, -0.17), (0.2, 1.09, 0.18), 0.005, 1500, '#7d5524', 0.8); trousers(m, c, '#2b2f3d', g=0.008); hands(m, c); shoe(m, '#efe9df', accent='#2b2f3d'); bag(m, '#2f5d62', '#e8b04a'); m.save('commuter', {'size': 0.99})
def bag(m, col, trim):
    f = blend(0.03, box((0, 1.20, -0.185), (0.115, 0.155, 0.062), 0.045), box((0, 1.13, -0.250), (0.085, 0.070, 0.022), 0.020)); m.add(f, (-0.15, 1.02, -0.30), (0.15, 1.39, -0.09), 0.0068, 1500, lambda p, n: np.where((np.abs(p[:, 1] - 1.215) < 0.006)[:, None], hexc(trim), hexc(col)), 0.85, 'chest')
    m.add(twin(path([(0.085, 1.33, -0.13), (0.090, 1.445, -0.03), (0.092, 1.385, 0.100), (0.105, 1.22, 0.125), (0.125, 1.10, 0.02), (0.10, 1.07, -0.13)], [0.013] * 6, 0.01)), (-0.17, 1.03, -0.18), (0.17, 1.48, 0.17), 0.0056, 1600, trim, 0.85, 'chest')
def rider():
    c = dict(ears=0, skin='#e0ab80', lid='#d19a70', hair='#3a2418', style='short', iris='#3d5a3a', jaw=1.02, shoulder=1.04); m = Person(); face(m, c)
    top(m, c, '#d8372c', pat=5, sleeve=0.63, hem=0.89, g=0.026, rough=0.42, neck=1.45, tris=8000)
    m.add(ring((0, 1.452, -0.010), 0.062, 0.017, 1), (-0.1, 1.42, -0.1), (0.1, 1.49, 0.09), 0.005, 700, '#23262d', 0.5, 'chest'); trousers(m, c, '#2f3640', g=0.018, rough=0.6); hands(m, c, '#1c1e23'); shoe(m, '#1f2126', '#5a3d28', boot=0.09)
    hel = cut(egg(h(0, 0.030, -0.010), (0.176, 0.184, 0.190)), blend(0.03, box(h(0, 0.008, 0.18), (0.112, 0.070, 0.13), 0.05), egg(h(0, -0.18, 0.01), (0.115, 0.13, 0.15))), 0.016);
    m.add(hel, h(-0.20, -0.17, -0.22), h(0.20, 0.24, 0.20), 0.0050, 6000, '#d8372c', 0.16, 'head', pat=9); vis = both(shell(egg(h(0, 0.105, 0.010), (0.180, 0.150, 0.196)), 0.004), both(side(2, -1, HEAD[2] + 0.05), both(above(HEAD[1] + 0.088), below(HEAD[1] + 0.150)))); m.add(vis, h(-0.20, 0.07, 0.03), h(0.20, 0.17, 0.22), 0.0045, 1600, '#28303c', 0.06, 'head'); m.save('rider', {'size': 1.0})
def worker():
    c = dict(skin='#7c4a2c', lid='#6d3f25', hair='#17100d', style='short', iris='#2f180c', wide=1.04, jaw=1.10, shoulder=1.10, nose=1.2, browsize=1.35, stubble=0.35); m = Person(); face(m, c); hair(m, c); beard(m, c, False)
    top(m, c, '#2c4a78', sleeve=0.45, g=0.016, hem=0.935); skin_arms(m, c, 0.42); hands(m, c, '#c98c3c')
    vest = both(shell(drape(c, 0.030, 0.905), 0.006), both(both(above(0.925), below(1.44)), lambda p: np.maximum(np.maximum(0.018 + 0.35 * np.maximum(p[..., 1] - 1.16, 0) - np.abs(p[..., 0]), -p[..., 2]), np.abs(p[..., 0]) - 0.190 + 0.4 * np.maximum(p[..., 1] - 1.36, 0)))); m.add(vest, (-0.24, 0.90, -0.2), (0.24, 1.46, 0.22), 0.0056, 7500, '#ff7a1a', 0.72, pat=6)
    trousers(m, c, '#5b5347', g=0.018); shoe(m, '#a8743a', '#2d2a27', boot=0.07)
    hat = blend(0.012, both(egg(h(0, 0.075, -0.010), (0.166, 0.158, 0.176)), above(HEAD[1] + 0.078), 0.01), both(egg(h(0, 0.082, 0.020), (0.186, 0.016, 0.216)), above(HEAD[1] + 0.066)), *[path([h(x, 0.215 - abs(x) * 0.35, 0.09), h(x, 0.236 - abs(x) * 0.35, -0.01), h(x, 0.212 - abs(x) * 0.35, -0.11)], [0.010, 0.012, 0.010]) for x in (0,)]); m.add(hat, h(-0.22, 0.05, -0.24), h(0.22, 0.27, 0.26), 0.0050, 4200, '#ffc81f', 0.24, 'head'); m.save('worker', {'size': 1.03})
def gardener():
    c = dict(skin='#b77b50', lid='#a86d45', hair='#b9b4ae', style='bun', iris='#4e3018', lash=1, bust=1.0, waist=1.08, shoulder=0.94, belly=0.8, hip=1.10, jaw=1.0, browcol='#8d8781', lips='#b3564a'); m = Person(); face(m, c); hair(m, c)
    top(m, c, '#8a3f7d', pat=7, sleeve=0.42, hem=0.79, g=0.022, tris=11000); skin_arms(m, c, 0.39); hands(m, c, '#4c9a5b')
    ap = both(shell(drape(c, 0.033, 0.79), 0.005), both(both(above(0.825), below(1.31)), lambda p: np.maximum(-p[..., 2] - 0.01, np.abs(p[..., 0]) - np.where(p[..., 1] > 1.10, 0.082, 0.150)))); m.add(ap, (-0.2, 0.72, -0.05), (0.2, 1.33, 0.24), 0.0056, 4200, '#3f7a4d', 0.92, pat=8)
    trousers(m, c, '#e9dfca', g=0.012); shoe(m, '#e2b13a', '#e2b13a', boot=0.12)
    brim = blend(0.03, both(egg(h(0, 0.070, -0.012), (0.163, 0.150, 0.172)), above(HEAD[1] + 0.085)), lambda p: np.maximum(np.sqrt((p[..., 0]) ** 2 + (p[..., 2] - HEAD[2] + 0.01) ** 2) - 0.275, np.abs(p[..., 1] - HEAD[1] - 0.098 + 0.55 * (p[..., 0] ** 2 + (p[..., 2] - HEAD[2]) ** 2)) - 0.005))
    m.add(brim, h(-0.30, 0.03, -0.31), h(0.30, 0.25, 0.29), 0.0056, 7000, '#e9c676', 0.9, 'head', pat=10); m.save('gardener', {'size': 0.96})
def photographer():
    c = dict(skin='#eac09c', lid='#dcae8a', hair='#6b3a1e', style='wave', iris='#3f6a8a', jaw=1.0, shoulder=1.02, browsize=1.1); m = Person(); face(m, c); hair(m, c); beard(m, c)
    m.add(both(torso(c, 0.006), both(above(0.9), below(1.46))), (-0.13, 0.89, 0.0), (0.13, 1.47, 0.17), 0.006, 1200, '#f2efe8', 0.9); top(m, c, '#4a5a43', sleeve=0.62, hem=0.86, g=0.026, vee=0.18, neck=1.44, tris=7000); trousers(m, c, '#b99b6b', g=0.014); hands(m, c); shoe(m, '#6d3f22', '#e8dcc6', boot=0.05)
    cam = blend(0.004, box((0, 1.125, 0.160), (0.062, 0.040, 0.024), 0.010), box((0, 1.170, 0.158), (0.022, 0.014, 0.018), 0.007)); m.add(cam, (-0.08, 1.07, 0.12), (0.08, 1.20, 0.20), 0.0034, 1200, lambda p, n: np.where((p[:, 1] > 1.150)[:, None], hexc('#c9ccd0'), hexc('#1b1c20')), 0.35, 'spine')
    lens = blend(0, both(rod((0, 1.122, 0.17), (0, 1.122, 0.235), 0.030), side(2, 1, 0.232))); m.add(lens, (-0.04, 1.08, 0.17), (0.04, 1.165, 0.25), 0.0028, 900, lambda p, n: np.where(((n[:, 2] > 0.7) & (np.hypot(p[:, 0], p[:, 1] - 1.122) < 0.023))[:, None], hexc('#31508c'), hexc('#26272c')), 0.12, 'spine')
    m.add(twin(path([(0.062, 1.150, 0.155), (0.085, 1.28, 0.150), (0.080, 1.415, 0.070), (0.055, 1.455, -0.045), (0, 1.450, -0.085)], [0.0062] * 5)), (-0.12, 1.12, -0.12), (0.12, 1.48, 0.19), 0.0042, 1500, '#e8512e', 0.8, 'chest'); m.save('photographer', {'size': 1.02})
CAST = dict(runner=runner, asthma=asthma, parent=parent, child=child, commuter=commuter, rider=rider, worker=worker, gardener=gardener, photographer=photographer)
def one(n): CAST[n]()
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); names = sys.argv[1:] or list(CAST)
    with ProcessPoolExecutor(3) as ex: list(ex.map(one, names))
