"""Colour maths shared by every step. Photos are linear sRGB, colour tables are encoded sRGB."""
import re

import numpy as np
from scipy import sparse
from scipy.ndimage import map_coordinates
from scipy.sparse.linalg import cg

from paths import ABPY

TO_XYZ = {
    'srgb': np.array([[.4123908, .3575843, .1804808], [.2126390, .7151687, .0721923], [.0193308, .1191948, .9505322]]),
    'p3': np.array([[.4865709, .2656677, .1982173], [.2289746, .6917385, .0792869], [0, .0451134, 1.0439444]]),
}
D65 = np.array([.95047, 1, 1.08883])
LUMA = TO_XYZ['srgb'][1]


def matrix(a, b):
    return np.linalg.inv(TO_XYZ[b]) @ TO_XYZ[a]


def apply_matrix(m, x):
    return x @ np.asarray(m).T


def encode(v):
    v = np.clip(v, 0, None)
    return np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)


def decode(v):
    v = np.clip(v, 0, None)
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def lab(linear):
    t = apply_matrix(TO_XYZ['srgb'], linear) / D65
    d = 6 / 29
    f = np.where(t > d ** 3, np.cbrt(t), t / (3 * d * d) + 4 / 29)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def from_lab(q):
    """CIELAB to encoded sRGB."""
    fy = (q[..., 0] + 16) / 116
    t = np.stack([fy + q[..., 1] / 500, fy, fy - q[..., 2] / 200], -1)
    xyz = np.where(t > 6 / 29, t ** 3, 3 * (6 / 29) ** 2 * (t - 4 / 29)) * D65
    return encode(np.clip(apply_matrix(np.linalg.inv(TO_XYZ['srgb']), xyz), 0, 1))


def delta_e(p, q):
    """CIEDE2000 between two CIELAB arrays."""
    L1, a1, b1 = np.moveaxis(p, -1, 0)
    L2, a2, b2 = np.moveaxis(q, -1, 0)
    Cm = (np.hypot(a1, b1) + np.hypot(a2, b2)) / 2
    G = .5 * (1 - np.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)))
    a1, a2 = a1 * (1 + G), a2 * (1 + G)
    C1, C2 = np.hypot(a1, b1), np.hypot(a2, b2)
    h1, h2 = np.degrees(np.arctan2(b1, a1)) % 360, np.degrees(np.arctan2(b2, a2)) % 360
    dh = np.where(C1 * C2 == 0, 0, (h2 - h1 + 180) % 360 - 180)
    s = h1 + h2
    hm = np.where(np.abs(h1 - h2) <= 180, s / 2, np.where(s < 360, s / 2 + 180, s / 2 - 180))
    hm = np.where(C1 * C2 == 0, s, hm)
    dH = 2 * np.sqrt(C1 * C2) * np.sin(np.radians(dh) / 2)
    L, C, rad = (L1 + L2) / 2, (C1 + C2) / 2, np.radians
    T = 1 - .17 * np.cos(rad(hm - 30)) + .24 * np.cos(rad(2 * hm)) + .32 * np.cos(rad(3 * hm + 6)) - .2 * np.cos(rad(4 * hm - 63))
    SL, SC, SH = 1 + .015 * (L - 50) ** 2 / np.sqrt(20 + (L - 50) ** 2), 1 + .045 * C, 1 + .015 * C * T
    RT = -np.sin(rad(60 * np.exp(-((hm - 275) / 25) ** 2))) * 2 * np.sqrt(C ** 7 / (C ** 7 + 25 ** 7))
    x, y, z = (L2 - L1) / SL, (C2 - C1) / SC, dH / SH
    return np.sqrt(np.maximum(x * x + y * y + z * z + RT * y * z, 0))


def score(d):
    """match = share of colours whose difference is hard to see (below 2)."""
    return dict(mean=round(float(d.mean()), 2), median=round(float(np.median(d)), 2),
                p95=round(float(np.percentile(d, 95)), 2), match=round(float((d < 2).mean() * 100), 1))


def lattice(n):
    """Every point of an n x n x n colour table, shape (n, n, n, 3)."""
    return np.stack(np.meshgrid(*[np.linspace(0, 1, n)] * 3, indexing='ij'), -1)


def lookup(table, x):
    """Trilinear lookup in table[r, g, b, 3] for x in 0..1."""
    c = (np.clip(x, 0, 1).reshape(-1, 3) * (table.shape[0] - 1)).T
    return np.stack([map_coordinates(table[..., k], c, order=1, mode='nearest') for k in range(3)], -1).reshape(x.shape)


def read_cube(path):
    text = path.read_text()
    n = int(re.search(r'LUT_3D_SIZE\s+(\d+)', text)[1])
    rows = [line.split() for line in text.splitlines() if re.match(r'\s*-?[\d.]+(e-?\d+)?\s+-?[\d.]', line)]
    return np.array(rows, float).reshape(n, n, n, 3).transpose(2, 1, 0, 3)


def write_cube(path, table, title):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w') as f:
        f.write(f'TITLE "{title}"\nLUT_3D_SIZE {table.shape[0]}\n')
        np.savetxt(f, np.clip(table.transpose(2, 1, 0, 3).reshape(-1, 3), 0, 1), fmt='%.6f')


class Abpy:
    """One of abpy's film simulation LUTs: linear sRGB scene light in, linear sRGB picture out."""

    def __init__(self, name):
        self.table = read_cube(ABPY / f'{name}_DisplayP3.cube')

    def __call__(self, linear):
        p3 = encode(apply_matrix(matrix('srgb', 'p3'), linear))
        return np.clip(apply_matrix(matrix('p3', 'srgb'), decode(lookup(self.table, p3))), 0, 1)


class Look:
    """A smooth 3D table fitted to colour pairs, optionally as a correction on top of a starting look."""

    def __init__(self, n):
        self.n, self.start = n, None

    @staticmethod
    def _input(linear):
        return encode(apply_matrix(matrix('srgb', 'p3'), linear))

    def _weights(self, x):
        n = self.n
        f = np.clip(x, 0, 1) * (n - 1)
        i = np.minimum(f.astype(int), n - 2)
        t = f - i
        rows, cols, vals = [], [], []
        for k in range(8):
            corner = np.array([k >> 2 & 1, k >> 1 & 1, k & 1])
            rows.append(np.arange(len(x)))
            cols.append(((i + corner) * [n * n, n, 1]).sum(1))
            vals.append(np.prod(np.where(corner, t, 1 - t), 1))
        return sparse.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (len(x), n ** 3))

    def fit(self, linear, target, start=None, smooth=.02, pull=0.):
        n, self.start = self.n, start
        x, y = self._input(linear), encode(target)
        if start:
            guess = np.zeros((n ** 3, 3))
            y = y - encode(start(linear))
        else:  # a quadratic keeps colours the photo doesn't contain sensible
            def q(v):
                r, g, b = v.T
                return np.stack([np.ones(len(v)), r, g, b, r * r, g * g, b * b, r * g, g * b, r * b], 1)
            A = q(x)
            guess = q(lattice(n).reshape(-1, 3)) @ np.linalg.solve(A.T @ A + 1e-5 * len(x) * np.eye(10), A.T @ y)
        W, one = self._weights(x), sparse.identity(n)
        bend = sparse.diags([1., -2., 1.], [0, 1, 2], (n - 2, n))
        kron3 = [sparse.kron(sparse.kron(a, b), c) for a, b, c in [(bend, one, one), (one, bend, one), (one, one, bend)]]
        S = sum(m.T @ m for m in kron3)
        k = len(x) / n ** 3
        N = (W.T @ W + smooth * k * n * S + (pull * k + 1e-6 * k) * sparse.identity(n ** 3)).tocsr()
        J = sparse.diags(1 / N.diagonal())
        channels = [guess[:, c] + cg(N, W.T @ (y[:, c] - W @ guess[:, c]) - smooth * k * n * (S @ guess[:, c]),
                                     rtol=1e-5, maxiter=600, M=J)[0] for c in range(3)]
        self.table = np.stack(channels, -1).reshape(n, n, n, 3)
        return self

    def __call__(self, linear):
        out = lookup(self.table, self._input(linear))
        return decode(np.clip(out + (encode(self.start(linear)) if self.start else 0), 0, 1))
