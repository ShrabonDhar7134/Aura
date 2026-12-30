"""Moves KayKit's CC0 clips (Kay Lousberg, www.kaylousberg.com) onto AURA's own skeleton.
Run: python3 -I scripts/cast/clips.py FOLDER_WITH_RIG_MEDIUM_GLBS
Rotations are kept. Bone lengths are ours, so hip height is solved again to keep the feet on the ground."""
import glob, json, os, struct, sys
import numpy as np
WANT = {'idle': 'Idle_A', 'walk': 'Walking_A', 'run': 'Running_A', 'wave': 'Waving', 'cheer': 'Cheering', 'sit': 'Sit_Chair_Idle', 'floor': 'Sit_Floor_Idle', 'hammer': 'Hammering', 'dig': 'Digging', 'hold': 'Holding_A'}
NAMES = ['root', 'hips', 'spine', 'chest', 'head', 'upperarm.l', 'lowerarm.l', 'wrist.l', 'hand.l', 'upperarm.r', 'lowerarm.r', 'wrist.r', 'hand.r', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l', 'upperleg.r', 'lowerleg.r', 'foot.r', 'toes.r']
# Our bone offsets. Same directions as the source, our own lengths.
OURS = {'root': (0, 0, 0), 'hips': (0, .80, 0), 'spine': (0, .17, 0), 'chest': (0, .25, 0), 'head': (0, .26, 0), 'upperarm': (.165, .15, 0), 'lowerarm': (0, .25, 0), 'wrist': (0, .235, 0), 'hand': (0, .05, 0), 'upperleg': (.095, .06, 0), 'lowerleg': (0, .40, 0), 'foot': (0, .372, 0), 'toes': (0, .125, 0)}
FPS = 20
def read(f):
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); return j, d[28 + n:]
def acc(j, b, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(b, '<f4', a['count'] * k, o).reshape(a['count'], k).astype(float)
def qm(a, b): x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, Q = np.moveaxis(b, -1, 0); return np.stack([w * X + x * Q + y * Z - z * Y, w * Y - x * Z + y * Q + z * X, w * Z + x * Y - y * X + z * Q, w * Q - x * X - y * Y - z * Z], -1)
def rot(q, p): u, w = q[..., :3], q[..., 3:]; t = 2 * np.cross(u, p); return p + w * t + np.cross(u, t)
def slerp(a, b, t):
    d = (a * b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); q = a + (b - a) * t; return q / np.linalg.norm(q, axis=-1, keepdims=True)
def main(src):
    out, rest, parent = {}, None, None
    for f in sorted(glob.glob(os.path.join(src, 'Rig_Medium_*.glb'))):
        j, b = read(f); idx = {n.get('name'): i for i, n in enumerate(j['nodes'])}
        if rest is None:
            rest = {n: np.array(j['nodes'][idx[n]].get('rotation', [0, 0, 0, 1]), float) for n in NAMES}; up = {c: n['name'] for n in j['nodes'] for c in n.get('children', [])}; parent = {n: up.get(idx[n]) for n in NAMES}
            src_hip = j['nodes'][idx['hips']]['translation'][1]
        for a in j.get('animations', []):
            key = next((k for k, w in WANT.items() if w == a['name']), None)
            if not key or key in out: continue
            ch = {(c['target'].get('node'), c['target']['path']): a['samplers'][c['sampler']] for c in a['channels']}; T = max(acc(j, b, s['input'])[-1, 0] for s in a['samplers']); n = max(2, round(T * FPS) + 1); ts = np.linspace(0, T, n); R, hip = {}, None
            def sample(s):
                x, y = acc(j, b, s['input'])[:, 0], acc(j, b, s['output']); i = np.clip(np.searchsorted(x, ts, 'right') - 1, 0, max(0, len(x) - 2)); k = np.clip((ts - x[i]) / np.maximum(1e-6, x[np.minimum(i + 1, len(x) - 1)] - x[i]), 0, 1)[:, None]; return y[i], y[np.minimum(i + 1, len(x) - 1)], k
            for m in NAMES: s = ch.get((idx[m], 'rotation')); R[m] = slerp(*sample(s)) if s else np.tile(rest[m], (n, 1))
            s = ch.get((idx['hips'], 'translation')); p, q, k = sample(s) if s else (np.array([[0, src_hip, 0]]),) * 2 + (0,); hip = (p + (q - p) * k) * np.ones((n, 1))
            out[key] = dict(T=T, R=R, hip=hip, lift=hip[:, 1] - src_hip)
    # The source body is stocky, so its arms hang wide. Bring lowered arms in, and leave raised ones alone.
    for c in out.values():
        for side, sg in (('.l', -1), ('.r', 1)):
            q = c['R']['upperarm' + side]; drop = np.clip(-rot(q, np.tile([0, 1., 0], (len(q), 1)))[:, 1], 0, 1); a = sg * np.deg2rad(24) * drop ** 0.5 / 2; c['R']['upperarm' + side] = qm(np.stack([0 * a, 0 * a, np.sin(a), np.cos(a)], -1), q)
    # On longer legs the same angles would be a march, so calm the walk.
    if 'walk' in out:
        for m in NAMES:
            if 'leg' in m: q = out['walk']['R'][m]; out['walk']['R'][m] = slerp(np.tile(rest[m], (len(q), 1)), q, 0.70 if 'upper' in m else 0.66)
    G, P = {}, {}
    def pose(R, hip):
        for m in NAMES:
            side = m[-2:] if m[-2] == '.' else ''; o = np.array(OURS[m.removesuffix(side)], float) * ([-1, 1, 1] if side == '.r' else 1); o = hip if m == 'hips' else np.tile(o, (len(hip), 1)); pa = parent[m]
            if pa in NAMES: G[m] = qm(G[pa], R[m]); P[m] = P[pa] + rot(G[pa], o)
            else: G[m] = R[m]; P[m] = o
        return P
    pose({m: rest[m][None] for m in NAMES}, np.array([[0, .80, 0.]])); bind = {m: (P[m][0].round(5).tolist(), G[m][0].round(6).tolist()) for m in NAMES}
    print({m: [round(x, 2) for x in bind[m][0]] for m in ('head', 'hand.l', 'foot.l', 'toes.l')})
    clips = {}
    for k, c in out.items():
        hip = c['hip'].copy(); ratio = .80 / src_hip; hip[:, [0, 2]] *= min(1.3, ratio); hip[:, 1] = .80; p = pose(c['R'], hip)
        sole = np.min([np.minimum(p['foot' + s][:, 1] - .085, p['toes' + s][:, 1] - .022) for s in ('.l', '.r')], 0); fly = 0
        if k == 'run': f = c['lift'] - c['lift'].min(); fly = np.maximum(0, sole - np.percentile(sole, 60)) * .5 + f * .35
        if k in ('sit', 'floor'): hip[:, 1] = .80 if k == 'sit' else .80 - sole
        else: hip[:, 1] = .80 - sole + fly; kern = np.array([.25, .5, .25]); e = np.concatenate([hip[-2:-1, 1], hip[:, 1], hip[1:2, 1]]) if k in ('walk', 'run', 'idle') else np.pad(hip[:, 1], 1, 'edge'); hip[:, 1] = np.convolve(e, kern, 'valid')
        clips[k] = {'t': round(float(c['T']), 4), 'n': len(hip), 'hip': np.round(hip, 4).ravel().tolist(), 'q': {m: np.round(c['R'][m] * 1000).astype(int).ravel().tolist() for m in NAMES if np.abs(c['R'][m] - rest[m]).max() > 0.004 or m in ('hips',)}}
        print(k, round(c['T'], 2), len(hip), 'hip', hip[:, 1].min().round(2), hip[:, 1].max().round(2))
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/cast/clips.json'); json.dump({'bones': {m: {'p': parent[m] if parent[m] in NAMES else None, 'at': bind[m][0], 'rot': bind[m][1]} for m in NAMES}, 'clips': clips}, open(f, 'w'), separators=(',', ':')); print(os.path.getsize(f) // 1024, 'KB')
main(sys.argv[1])
