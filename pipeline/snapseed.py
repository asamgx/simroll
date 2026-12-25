"""Step 5. Filters for DNG photos in Snapseed.

Snapseed develops a DNG with the default rendering of Adobe's open DNG SDK. Its result can be undone back to sensor
light, developed as Provia, and then given any filter. This step makes the table for the first two parts."""
import numpy as np

from colour import TO_XYZ, decode, encode, lattice, lookup, matrix, write_cube
from paths import FILTERS, LAB, WORK

CURVE = np.load(LAB / 'pipeline/adobe-default-tone-curve.npy')  # (c) Adobe, from the DNG SDK, under its licence
STEPS = np.linspace(0, 1, len(CURVE))
BLACK = .005

# Linear sRGB (D65) <-> linear ProPhoto RGB (D50)
PROPHOTO = np.array([[.7976749, .1351917, .0313534], [.2880402, .7118741, .0000857], [0, 0, .8252100]])
BRADFORD = np.array([[.8951, .2664, -.1614], [-.7502, 1.7135, .0367], [.0389, -.0685, 1.0296]])
D50, D65 = np.array([.9642957, 1, .8251046]), np.array([.9504559, 1, 1.0890578])
ADAPT = np.linalg.inv(BRADFORD) @ np.diag((BRADFORD @ D50) / (BRADFORD @ D65)) @ BRADFORD
TO_PRO = np.linalg.inv(PROPHOTO) @ ADAPT @ TO_XYZ['srgb']
TO_PRO /= TO_PRO.sum(1, keepdims=True)
FROM_PRO = np.linalg.inv(TO_PRO)


def tone(x, curve):
    """Curve on the largest and smallest channel. The middle one keeps its place between them, which holds the hue."""
    hi, lo = x.max(-1, keepdims=True), x.min(-1, keepdims=True)
    middle = np.where(hi > lo, (x - lo) / np.maximum(hi - lo, 1e-12), 0)
    return curve(lo) + (curve(hi) - curve(lo)) * middle


def develop(light):
    """What Snapseed shows for linear sensor light with every slider at 0."""
    x = np.maximum(light @ TO_PRO.T, 0)
    slope, soft = 1 / (1 - BLACK), .5 * BLACK
    y = x - (BLACK - soft)
    x = np.where(y <= 0, 0, np.where(x >= BLACK + soft, np.minimum((x - BLACK) * slope, 1), slope / (4 * soft) * y * y))
    return np.clip(tone(x, lambda v: np.interp(v, STEPS, CURVE)) @ FROM_PRO.T, 0, 1)


def undo(picture):
    """Snapseed's linear picture back to sensor light."""
    x = tone(np.maximum(picture @ TO_PRO.T, 0), lambda v: np.interp(v, CURVE, STEPS))
    slope, soft = 1 / (1 - BLACK), .5 * BLACK
    k = slope / (4 * soft)
    light = np.where(x >= k * BLACK ** 2, x / slope + BLACK, BLACK - soft + np.sqrt(np.maximum(x, 0) / k))
    return light @ FROM_PRO.T


def dng_base(n=33):
    """Snapseed's plain DNG -> Provia at the same exposure."""
    light = undo(decode(lattice(n))) * np.exp(np.load(WORK / 'official.npz')['calibration'][0])
    return lookup(np.load(WORK / 'provia.npy'), encode(np.clip(light @ matrix('srgb', 'p3').T, 0, 1)))


if __name__ == '__main__':
    light = np.random.default_rng(0).random((20000, 3)) ** 2 * .8 + .02
    seen = develop(light)
    inside = (seen > 1e-4).all(1) & (seen < .9999).all(1)
    print('undo(develop(x)) worst error', np.abs(undo(seen) - light)[inside].max())
    write_cube(FILTERS / 'snapseed-dng-base.cube', dng_base(), 'Snapseed DNG to Provia')
