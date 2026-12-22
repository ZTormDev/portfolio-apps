"""Models the six chess pieces and bakes their ambient occlusion.

Turned parts are surfaces of revolution traced from a profile, exactly like on a lathe. What a lathe
cannot do (the horse, the bishop's cut, the rook's battlements, the king's cross) is sculpted as an
implicit volume and meshed with surface nets. Only numpy is needed:

    python scripts/build-pieces.py   ->   public/pieces.bin

Units: one board square = 1. Every piece stands on y = 0 and the knight looks towards +x.
"""
import json
import struct
from pathlib import Path as File

import numpy as np

SEG = 60  # turns around the axis


# ---------------------------------------------------------------- lathe
class Profile:
    """A path of (radius, height) made of smooth strokes; a new stroke starts at every hard edge."""

    def __init__(self, r, y):
        self.at = np.array([r, y], float)
        self.strokes = []

    def _add(self, pts, joined):
        if joined and self.strokes:
            self.strokes[-1] = np.vstack([self.strokes[-1], pts[1:]])
        else:
            self.strokes.append(pts)
        self.at = pts[-1]
        return self

    def line(self, r, y, joined=False):
        return self._add(np.linspace(self.at, [r, y], 2), joined)

    def curve(self, cr, cy, r, y, joined=False, n=12):
        t = np.linspace(0, 1, n)[:, None]
        return self._add((1 - t) ** 2 * self.at + 2 * t * (1 - t) * np.array([cr, cy]) + t**2 * np.array([r, y]), joined)

    def bezier(self, c1, c2, end, joined=False, n=20):
        t = np.linspace(0, 1, n)[:, None]
        p = (1 - t) ** 3 * self.at + 3 * t * (1 - t) ** 2 * np.array(c1) + 3 * t**2 * (1 - t) * np.array(c2) + t**3 * np.array(end)
        return self._add(p, joined)

    def bead(self, r, y, bulge, joined=False, n=10):
        """Half-round moulding from here to (r, y) sticking out by `bulge`."""
        a, b = self.at, np.array([r, y], float)
        t = np.linspace(0, np.pi, n)[:, None]
        mid, half = (a + b) / 2, (a - b) / 2
        out = np.array([-(b - a)[1], (b - a)[0]])
        out = -out / np.linalg.norm(out)
        return self._add(mid + half * np.cos(t) + out * bulge * np.sin(t), joined)

    def polygon(self):
        pts = np.vstack(self.strokes)
        return np.vstack([[0, pts[0][1]], pts, [0, pts[-1][1]]])


def foot(R):
    p = Profile(0, 0)
    p.line(R - 0.012, 0).curve(R, 0, R, 0.013, n=5).line(R, 0.046, True).curve(R, 0.062, R - 0.018, 0.066, True, n=6)
    p.line(R - 0.03, 0.068).bead(R - 0.034, 0.112, 0.014).line(R - 0.058, 0.114)
    return p


def lathe(profile, warp=None):
    V, N, F = [], [], []
    base = 0
    th = np.linspace(0, 2 * np.pi, SEG + 1)
    for s in profile.strokes:
        r, y = s[:, :1] * np.ones_like(th), s[:, 1:] * np.ones_like(th)
        if warp:
            r, y = warp(r, y, th[None, :])
        P = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
        du = np.gradient(P, axis=0) if len(s) > 2 else np.repeat((P[1:] - P[:1]), 2, 0)
        dv = np.empty_like(P)
        dv[:, 1:-1] = P[:, 2:] - P[:, :-2]
        dv[:, 0] = dv[:, -1] = P[:, 1] - P[:, -2]
        # at the axis the turn has no length; its direction is still known
        flat = np.linalg.norm(dv, axis=-1, keepdims=True) < 1e-7
        dv = np.where(flat, np.stack([-np.sin(th), 0 * th, np.cos(th)], -1)[None], dv)
        n = np.cross(du, dv)
        n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
        m, k = P.shape[:2]
        i = (np.arange(m - 1)[:, None] * k + np.arange(k - 1)[None]).ravel() + base
        F.append(np.stack([i, i + k, i + 1, i + 1, i + k, i + k + 1], -1).reshape(-1, 3))
        V.append(P.reshape(-1, 3))
        N.append(n.reshape(-1, 3))
        base += m * k
    V, N, F = np.vstack(V), np.vstack(N), np.vstack(F)
    # orientation: the outside is where the normal says it is
    tri = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    area = np.linalg.norm(tri, axis=1)
    F, tri = F[area > 1e-10], tri[area > 1e-10]
    flip = (tri * N[F].sum(1)).sum(1) < 0
    F[flip] = F[flip][:, ::-1]
    return V, N, F


def inside_lathe(profile):
    poly = profile.polygon()

    def f(x, y, z):
        r = np.hypot(x, z)
        hit = np.zeros(r.shape, bool)
        for a, b in zip(poly, np.roll(poly, -1, 0)):
            cross = (a[1] > y) != (b[1] > y)
            if a[1] != b[1]:
                hit ^= cross & (r < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
        return hit

    return f


# ---------------------------------------------------------------- volumes
def surface_nets(f, lo, hi, h):
    """Meshes f = 0 (negative inside). Vertices sit at the average edge crossing of each cell."""
    axes = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]
    X = np.meshgrid(*axes, indexing="ij")
    D = f(*X)
    nx, ny, nz = (s - 1 for s in D.shape)
    corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    vals = np.stack([D[i : i + nx, j : j + ny, k : k + nz] for i, j, k in corner], -1)
    neg = vals < 0
    active = neg.any(-1) & ~neg.all(-1)
    cells = np.argwhere(active)
    v = vals[active]
    acc, cnt = np.zeros((len(v), 3)), np.zeros((len(v), 1))
    for a in range(8):
        for b in range(a + 1, 8):
            ca, cb = np.array(corner[a]), np.array(corner[b])
            if np.abs(ca - cb).sum() != 1:
                continue
            cross = (v[:, a] < 0) != (v[:, b] < 0)
            t = np.where(cross, v[:, a] / np.where(cross, v[:, a] - v[:, b], 1), 0)[:, None]
            acc += np.where(cross[:, None], ca + (cb - ca) * t, 0)
            cnt += cross[:, None]
    V = np.array(lo) + (cells + acc / cnt) * h
    index = -np.ones(active.shape, int)
    index[active] = np.arange(len(cells))
    F = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        sl = [slice(1, n) for n in (nx, ny, nz)]
        sl[ax] = slice(0, (nx, ny, nz)[ax])
        up = list(sl)
        up[ax] = slice(1, (nx, ny, nz)[ax] + 1)
        a, b = D[tuple(sl)] < 0, D[tuple(up)] < 0
        for flip, mask in ((False, a & ~b), (True, ~a & b)):
            p = np.argwhere(mask) + [s.start for s in sl]
            q = []
            for du, dw in ((0, 0), (1, 0), (1, 1), (0, 1)):
                c = p.copy()
                c[:, u] -= du
                c[:, w] -= dw
                q.append(index[c[:, 0], c[:, 1], c[:, 2]])
            q = np.stack(q, -1)
            if flip:
                q = q[:, ::-1]
            F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    F = np.vstack(F)
    F = F[(F >= 0).all(1)]
    e = h * 0.7
    g = np.stack([f(*(V + e * np.eye(3)[k]).T) - f(*(V - e * np.eye(3)[k]).T) for k in range(3)], -1)
    N = g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)
    return V, N, F


smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
smax = lambda a, b, k: np.maximum(a, b) + np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)


# ---------------------------------------------------------------- the horse
def spline(points, n=14):
    """Closed centripetal-ish Catmull-Rom; a point marked sharp breaks the tangent."""
    out = []
    m = len(points)
    for i in range(m):
        p0, p1, p2, p3 = (np.array(points[(i + k) % m][:2]) for k in (-1, 0, 1, 2))
        s1, s2 = len(points[i]) > 2, len(points[(i + 1) % m]) > 2
        t1 = (p2 - p1) if s1 else (p2 - p0) / 2
        t2 = (p2 - p1) if s2 else (p3 - p1) / 2
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append((2 * t**3 - 3 * t**2 + 1) * p1 + (t**3 - 2 * t**2 + t) * t1 + (-2 * t**3 + 3 * t**2) * p2 + (t**3 - t**2) * t2)
    return np.vstack(out)


S = True
HORSE = [
    (0.200, 0.120, S), (0.215, 0.190), (0.222, 0.270), (0.196, 0.350), (0.150, 0.420), (0.122, 0.480),
    (0.150, 0.505), (0.205, 0.492), (0.262, 0.478), (0.318, 0.484), (0.352, 0.512), (0.362, 0.548), (0.352, 0.592),
    (0.312, 0.650), (0.262, 0.718), (0.214, 0.782), (0.176, 0.826), (0.158, 0.872), (0.142, 0.945, S),
    (0.092, 0.888), (0.050, 0.860), (-0.030, 0.842), (-0.112, 0.786), (-0.176, 0.700), (-0.214, 0.590), (-0.226, 0.470),
    (-0.216, 0.340), (-0.200, 0.220), (-0.198, 0.120, S),
]
CREST = spline(HORSE)[19 * 14 : 28 * 14]  # the back of the neck, where the mane runs


def polyline_distance(px, py, pts, closed):
    best = np.full(px.shape, 1e9)
    where = np.zeros(px.shape)
    ends = np.roll(pts, -1, 0) if closed else pts[1:]
    run = 0.0
    for a, b in zip(pts, ends):
        d = b - a
        L = float(np.hypot(*d)) + 1e-12
        t = np.clip(((px - a[0]) * d[0] + (py - a[1]) * d[1]) / L**2, 0, 1)
        q = np.hypot(px - a[0] - t * d[0], py - a[1] - t * d[1])
        hit = q < best
        best = np.where(hit, q, best)
        where = np.where(hit, run + t * L, where)
        run += L
    return best, where


def horse_maps(xs, ys):
    """2D fields of the side view, evaluated once on a fine grid and then looked up."""
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    out = spline(HORSE)
    d, _ = polyline_distance(X, Y, out, True)
    hit = np.zeros(X.shape, bool)
    for a, b in zip(out, np.roll(out, -1, 0)):
        if a[1] != b[1]:
            hit ^= ((a[1] > Y) != (b[1] > Y)) & (X < (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]) + a[0])
    sd = np.where(hit, d, -d)
    back, along = polyline_distance(X, Y, CREST, False)

    # how thick the head is at every point
    w = 0.168 - 0.060 * smooth(0.25, 0.62, Y) - 0.030 * smooth(0.12, 0.33, X) * smooth(0.40, 0.5, Y)
    w = w - 0.022 * smooth(0.80, 0.93, Y)
    # cheek: a rounded plate with a crease around it
    c = np.hypot((X - 0.140) / 1.0, (Y - 0.605) / 1.12)
    w = w + 0.020 * smooth(0.112, 0.070, c) - 0.014 * np.exp(-(((c - 0.120) / 0.012) ** 2)) * smooth(0.02, 0.12, X + (Y - 0.5) * 0.3)
    # brow and the hollow of the face
    w = w + 0.012 * np.exp(-(((X - 0.205) / 0.035) ** 2 + ((Y - 0.745) / 0.022) ** 2))
    w = w - 0.013 * np.exp(-(((X - 0.262) / 0.035) ** 2 + ((Y - 0.620) / 0.045) ** 2))
    # eye: socket and ball
    e = np.hypot((X - 0.208), (Y - 0.712) * 1.35)
    w = w - 0.022 * smooth(0.036, 0.021, e) + 0.027 * np.sqrt(np.clip(1 - (e / 0.0215) ** 2, 0, 1))
    # nostril, lips and mouth
    w = w + 0.010 * np.exp(-(((X - 0.325) / 0.03) ** 2 + ((Y - 0.560) / 0.028) ** 2))
    w = w - 0.030 * np.exp(-(((X - 0.335) / 0.011) ** 2 + ((Y - 0.563) / 0.009) ** 2))
    mouth = 0.517 + 0.10 * np.maximum(0, 0.33 - X) ** 1.2
    w = w - 0.030 * np.exp(-(((Y - mouth) / 0.0055) ** 2)) * smooth(0.232, 0.262, X)
    # mane: a raised strip cut into locks that sweep down
    width = 0.105 - 0.03 * smooth(0.0, 0.12, along) * 0 - 0.035 * smooth(0.45, 0.75, along)
    strip = smooth(width + 0.006, width - 0.006, back)
    phase = (along * 1.0 + back * 0.85) / 0.066
    lock = np.abs((phase % 1.0) - 0.5) * 2.0
    w = w + strip * (0.016 - 0.030 * smooth(0.62, 1.0, lock)) - 0.012 * np.exp(-(((back - width - 0.006) / 0.007) ** 2))
    # notches on the outline where the locks meet
    sd = sd - 0.013 * smooth(0.7, 1.0, lock) * smooth(0.05, 0.0, back) * smooth(0.02, 0.08, along)
    return sd, np.maximum(w, 0.02)


H2 = 0.002
HX, HY = np.arange(-0.30, 0.44, H2), np.arange(0.08, 1.0, H2)
SD, WD = horse_maps(HX, HY)


def look(M, x, y):
    i = np.clip((x - HX[0]) / H2, 0, len(HX) - 1.001)
    j = np.clip((y - HY[0]) / H2, 0, len(HY) - 1.001)
    a, b = i.astype(int), j.astype(int)
    fx, fy = i - a, j - b
    return (M[a, b] * (1 - fx) + M[a + 1, b] * fx) * (1 - fy) + (M[a, b + 1] * (1 - fx) + M[a + 1, b + 1] * fx) * fy


def horse(x, y, z):
    d, w = look(SD, x, y), look(WD, x, y)
    R = 0.075 + 0.045 * smooth(0.55, 0.25, y)
    e = np.maximum(0, 1 - d / R)
    g = np.sqrt(e**2.0 + (z / w) ** 2 + 1e-9) - 1
    g = g * np.minimum(R, w)
    # two ears instead of one
    ears = 0.030 * smooth(0.862, 0.935, y) + 0.004
    g = np.where(y > 0.85, smax(g, (ears - np.abs(z)) * smooth(0.85, 0.875, y) - 0.02 * (1 - smooth(0.85, 0.875, y)), 0.012), g)
    # sits on a flat plinth
    return smax(g, 0.118 - y, 0.006)


# ---------------------------------------------------------------- pieces
def pawn():
    p = foot(0.250)
    p.bezier((0.150, 0.150), (0.086, 0.230), (0.080, 0.395)).line(0.128, 0.402).bead(0.122, 0.436, 0.012).line(0.084, 0.440)
    a = np.arcsin(0.080 / 0.128)
    t = np.linspace(np.pi - a, 0, 26)
    p._add(np.stack([0.128 * np.sin(t), 0.440 + 0.128 * np.cos(a) + 0.128 * np.cos(t)], -1), False)
    return p, None, None


def rook():
    p = foot(0.278)
    p.bezier((0.190, 0.160), (0.158, 0.260), (0.150, 0.500)).line(0.196, 0.508).bead(0.196, 0.540, 0.010).line(0.176, 0.544)
    p.curve(0.180, 0.575, 0.212, 0.596, n=8).line(0.0, 0.600)

    def head(x, y, z):
        r, a = np.hypot(x, z), np.arctan2(z, x)
        k = 6
        g = np.maximum(np.maximum(r - 0.212, 0.150 - r), np.maximum(0.60 - y, y - 0.775))
        core = np.maximum(r - 0.155, np.maximum(0.60 - y, y - 0.690))
        side = r * np.sin(np.abs(((a / (2 * np.pi) * k) % 1) - 0.5) * 2 * np.pi / k)
        slot = np.maximum(0.034 - side, 0) * 0 + (side - 0.034)
        slot = np.maximum(slot, 0.705 - y)
        return smin(smax(g, -slot, 0.008), core, 0.004)

    return p, head, ((-0.23, 0.592, -0.23), (0.23, 0.79, 0.23), 0.0080)


def bishop():
    p = foot(0.280)
    p.bezier((0.170, 0.170), (0.088, 0.260), (0.078, 0.560)).line(0.140, 0.568).bead(0.136, 0.602, 0.012).line(0.102, 0.606)
    p.bead(0.098, 0.632, 0.010).line(0.066, 0.636)

    ys = np.linspace(0.60, 1.0, 200)
    t = np.clip((ys - 0.630) / 0.315, 0, 1)
    prof = 0.236 * np.sqrt(np.clip(t + 0.055, 0, 1)) * (1 - t) ** 0.78 * (1 + 0.55 * t)

    def head(x, y, z):
        r = np.hypot(x, z)
        body = (r - np.interp(y, ys, prof)) * 0.8
        body = np.maximum(body, np.maximum(0.632 - y, y - 0.94))
        ball = np.sqrt(r**2 + (y - 0.952) ** 2) - 0.033
        n = (np.cos(0.62), np.sin(0.62))
        cut = np.maximum(np.abs(-x * n[1] + (y - 0.842) * n[0]) - 0.0125, 0.012 - x * n[0] - (y - 0.842) * n[1])
        return smin(smax(body, -cut, 0.006), ball, 0.012)

    return p, head, ((-0.16, 0.626, -0.16), (0.16, 0.995, 0.16), 0.0074)


def queen():
    p = foot(0.312)
    p.bezier((0.190, 0.180), (0.100, 0.300), (0.088, 0.690)).line(0.158, 0.698).bead(0.154, 0.736, 0.013).line(0.112, 0.740)
    p.bead(0.108, 0.768, 0.011).line(0.080, 0.772)
    p.bezier((0.086, 0.850), (0.118, 0.930), (0.176, 1.010), n=26).curve(0.180, 1.020, 0.170, 1.020, True, n=6)
    p.bezier((0.150, 0.990), (0.140, 0.985), (0.128, 0.985), True, n=8)
    p.bezier((0.110, 1.040), (0.070, 1.062), (0.030, 1.066), n=14)
    t = np.linspace(np.pi - 0.75, 0, 16)
    p._add(np.stack([0.042 * np.sin(t), 1.092 + 0.042 * np.cos(t)], -1), False)

    def warp(r, y, th):
        k = smooth(0.955, 1.018, y) * smooth(0.120, 0.150, r)
        wave = np.abs(np.cos(th * 4.5)) ** 0.7
        return r + k * 0.006 * (wave - 0.5), y - k * 0.034 * (1 - wave)

    return p, None, None, warp


def king():
    p = foot(0.322)
    p.bezier((0.200, 0.190), (0.108, 0.320), (0.096, 0.760)).line(0.170, 0.768).bead(0.166, 0.808, 0.014).line(0.122, 0.812)
    p.bead(0.118, 0.842, 0.011).line(0.088, 0.846)
    p.bezier((0.094, 0.930), (0.128, 1.010), (0.168, 1.070), n=26).bead(0.160, 1.092, 0.008)
    p.bezier((0.120, 1.128), (0.070, 1.146), (0.040, 1.152), n=14).bead(0.030, 1.176, 0.008).line(0.0, 1.178)

    def head(x, y, z):
        cy = 1.262
        dx, dy = np.abs(x), y - cy
        flare = lambda along: 0.017 + 0.016 * smooth(0.012, 0.085, along)
        v = np.maximum(dx - flare(np.abs(dy)), np.abs(dy) - 0.092)
        h = np.maximum(np.abs(dy) - flare(dx), dx - 0.078)
        g = smin(v, h, 0.006)
        return smax(g, np.abs(z) - 0.024, 0.012)

    return p, head, ((-0.1, 1.160, -0.05), (0.1, 1.372, 0.05), 0.0046)


def knight():
    p = foot(0.286)
    p.bead(0.216, 0.132, 0.006).line(0.0, 0.134)
    return p, horse, ((-0.27, 0.118, -0.19), (0.39, 0.965, 0.19), 0.0082)


# ---------------------------------------------------------------- occlusion
def occlusion(V, N, inside, top, rays=64, reach=0.42):
    """Share of the sky each vertex sees, with the piece itself and the board as obstacles."""
    h = 0.0085
    ax = np.arange(-0.38, 0.38 + h, h)
    ay = np.arange(-h, top + 0.03, h)
    solid = inside(*np.meshgrid(ax, ay, ax, indexing="ij"))
    i = np.arange(rays) + 0.5
    phi, z = i * np.pi * (1 + 5**0.5), np.sqrt(1 - i / rays)
    local = np.stack([np.cos(phi) * np.sqrt(1 - z**2), np.sin(phi) * np.sqrt(1 - z**2), z], -1)
    up = np.where(np.abs(N[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    T = np.cross(up, N)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    B = np.cross(N, T)
    open_ = np.zeros(len(V))
    for d in local:
        D = d[0] * T + d[1] * B + d[2] * N
        blocked = np.zeros(len(V))
        for s in np.arange(0.018, reach, h * 1.1):
            P = V + N * 0.006 + D * s
            a = np.round((P[:, 0] - ax[0]) / h).astype(int)
            b = np.round((P[:, 1] - ay[0]) / h).astype(int)
            c = np.round((P[:, 2] - ax[0]) / h).astype(int)
            ok = (a >= 0) & (a < len(ax)) & (b < len(ay)) & (c >= 0) & (c < len(ax))
            hit = np.zeros(len(V), bool)
            hit[ok] = solid[a[ok], np.maximum(b[ok], 0), c[ok]]
            hit |= P[:, 1] < 0
            blocked = np.maximum(blocked, hit * (1 - s / reach) ** 0.6)
        open_ += 1 - blocked
    return open_ / rays


def main():
    header, blob = {}, b""
    for name, make in dict(p=pawn, r=rook, n=knight, b=bishop, q=queen, k=king).items():
        profile, head, box, *warp = make()
        V, N, F = lathe(profile, warp[0] if warp else None)
        solid = inside_lathe(profile)
        inside = solid
        if head:
            v, n, f = surface_nets(head, *box)
            f = f + len(V)
            V, N, F = np.vstack([V, v]), np.vstack([N, n]), np.vstack([F, f])
            inside = lambda x, y, z, solid=solid, head=head, lo=box[0][1]: solid(x, y, z) | ((y > lo) & (head(x, y, z) < 0))
        ao = occlusion(V, N, inside, V[:, 1].max())
        pos = np.round(V * 20000).astype("<i2")
        nor = np.round(np.hstack([N, ao[:, None] * 2 - 1]) * 127).astype("i1")
        idx = F.astype("<u2")
        assert len(V) < 65536
        start = len(blob)
        blob += pos.tobytes()
        blob += b"\0" * (-len(blob) % 4) + nor.tobytes() + idx.tobytes()
        blob += b"\0" * (-len(blob) % 4)
        header[name] = {"at": start, "vertices": len(V), "indices": F.size, "height": round(float(V[:, 1].max()), 4)}
        print(name, len(V), "vertices", len(F), "triangles", "ao", ao.min().round(2), ao.max().round(2))
    text = json.dumps(header).encode()
    text += b" " * (-len(text) % 4)
    out = File(__file__).parent.parent / "public" / "pieces.bin"
    out.write_bytes(struct.pack("<I", len(text)) + text + blob)
    print(out, out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
