"""Small signed-distance toolkit: shapes are formulas, so they blend like clay. y up, z forward, metres."""
import numpy as np
import fast_simplification
from skimage.measure import marching_cubes

F = np.float32
def v(*a): return np.array(a, F)
def _len(p): return np.sqrt((p * p).sum(-1))
def ball(c, r): c = v(*c); return lambda p: _len(p - c) - r
def egg(c, r):
    c, r = v(*c), v(*r)
    def f(p):
        q = (p - c) / r; k0 = _len(q); k1 = _len(q / r)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f
def rod(a, b, r1, r2=None):
    a, b = v(*a), v(*b); r2 = r1 if r2 is None else r2; ab = b - a; L = float(ab @ ab) or 1e-9
    def f(p):
        t = np.clip(((p - a) @ ab) / L, 0, 1); return _len(p - a - t[..., None] * ab) - (r1 + (r2 - r1) * t)
    return f
def box(c, h, r=0.01):
    c, h = v(*c), v(*h) - r
    def f(p):
        q = np.abs(p - c) - h; return _len(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
    return f
def ring(c, R, r, axis=1, squash=1.0):
    c = v(*c); o = [i for i in range(3) if i != axis]
    def f(p):
        q = p - c; return np.sqrt((np.sqrt(q[..., o[0]] ** 2 + (q[..., o[1]] / squash) ** 2) - R) ** 2 + q[..., axis] ** 2) - r
    return f
def path(pts, rs, k=0.0):
    return blend(k, *[rod(pts[i], pts[i + 1], rs[i], rs[i + 1]) for i in range(len(pts) - 1)])
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * 0.25
def blend(k, *fs):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]: d = smin(d, g(p), k)
        return d
    return f
def cut(a, b, k=0.0): return lambda p: -smin(-a(p), b(p), k)
def both(a, b, k=0.0): return lambda p: -smin(-a(p), -b(p), k)
def grow(a, r): return lambda p: a(p) - r
def shell(a, t): return lambda p: np.abs(a(p)) - t
def above(y): return lambda p: y - p[..., 1]
def below(y): return lambda p: p[..., 1] - y
def side(ax, s, at): return lambda p: s * (p[..., ax] - at)
def twin(a): return lambda p: a(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))
def move(a, o): o = v(*o); return lambda p: a(p - o)
def turn(a, c, ax, deg):
    c = v(*c); t = np.deg2rad(deg); i, j = [(1, 2), (2, 0), (0, 1)][ax]; co, si = np.cos(t), np.sin(t)
    def f(p):
        q = p - c; r = q.copy(); r[..., i] = co * q[..., i] + si * q[..., j]; r[..., j] = -si * q[..., i] + co * q[..., j]; return a(r + c)
    return f
def bump(a, amp, fn): return lambda p: a(p) - amp * fn(p)

def mesh(f, lo, hi, step, tris):
    lo, hi = np.array(lo, F), np.array(hi, F); n = np.ceil((hi - lo) / step).astype(int) + 1
    ax = [lo[i] + step * np.arange(n[i], dtype=F) for i in range(3)]
    d = np.empty(n, F)
    for i in range(0, n[0], 24): d[i:i + 24] = f(np.stack(np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij'), -1))
    if d.min() > 0: raise ValueError('empty shape')
    p, t, _, _ = marching_cubes(d, 0.0, spacing=(step,) * 3); p = p + lo
    if len(t) > tris: p, t = fast_simplification.simplify(p.astype(F), t.astype(np.int32), target_count=tris, agg=3)
    p = p.astype(F); g = grad(f, p); d0 = f(p); p = p - g * np.clip(d0, -step, step)[:, None]
    return p, grad(f, p), t
def grad(f, p, e=0.0015):
    g = np.stack([f(p + v(*[e * (i == k) for i in range(3)])) - f(p - v(*[e * (i == k) for i in range(3)])) for k in range(3)], -1); return g / np.maximum(_len(g), 1e-6)[:, None]
