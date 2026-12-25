"""Step 1. Decode each X100VI RAF to linear light and line it up with its own camera JPEG."""
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import rawpy
from PIL import Image

from colour import TO_XYZ, apply_matrix, decode
from paths import WORK, WORKERS, X100VI

TILE = 46  # side of a held-out square, in pixels of the 1/8 size photo


def shrink(a, k):
    h, w = a.shape[0] // k * k, a.shape[1] // k * k
    return a[:h, :w].reshape(h // k, k, w // k, k, -1).mean((1, 3))


def edges(a):
    gy, gx = np.gradient(np.log(a.mean(2) + .004))
    return np.hypot(gx, gy)


def offset(raw, jpeg):
    """Whole-pixel position of the JPEG inside the RAW, by phase correlation of edges."""
    h, w = min(raw.shape[0], jpeg.shape[0]), min(raw.shape[1], jpeg.shape[1])
    window = np.outer(np.hanning(h), np.hanning(w))
    a, b = edges(raw[:h, :w]), edges(jpeg[:h, :w])
    X = np.fft.rfft2((a - a.mean()) * window) * np.conj(np.fft.rfft2((b - b.mean()) * window))
    c = np.fft.irfft2(X / (np.abs(X) + 1e-3 * np.abs(X).max()), (h, w))
    y, x = np.unravel_index(c.argmax(), c.shape)
    return (int(y) - h if y > h // 2 else int(y)), (int(x) - w if x > w // 2 else int(x))


def prepare(name):
    with rawpy.imread(str(X100VI / f'{name}.RAF')) as r:
        raw = r.postprocess(half_size=True, use_camera_wb=True, no_auto_bright=True, output_bps=16, gamma=(1, 1),
                            output_color=rawpy.ColorSpace.raw, user_flip=0).astype(np.float32) / 65535
        m = np.array(r.rgb_xyz_matrix[:3], float) @ TO_XYZ['srgb']
    to_srgb = np.linalg.inv(m / m.sum(1, keepdims=True))
    jpeg = np.asarray(Image.open(X100VI / f'{name}.JPG').convert('RGB'), np.float32) / 255
    jpeg = shrink(decode(jpeg).astype(np.float32), 2)
    dy, dx = offset(raw, jpeg)
    y0, x0, jy, jx = max(dy, 0), max(dx, 0), max(-dy, 0), max(-dx, 0)
    h = min(raw.shape[0] - y0, jpeg.shape[0] - jy) // 4 * 4
    w = min(raw.shape[1] - x0, jpeg.shape[1] - jx) // 4 * 4
    raw, jpeg = shrink(raw[y0:y0 + h, x0:x0 + w], 4), shrink(jpeg[jy:jy + h, jx:jx + w], 4)
    WORK.mkdir(parents=True, exist_ok=True)
    np.savez(WORK / f'x100vi-{name}.npz', light=apply_matrix(to_srgb, raw.astype(float)), jpeg=jpeg, clipped=raw.max(2) > .95)
    return f'{name}: offset {dy},{dx}, {jpeg.shape[1]}x{jpeg.shape[0]}'


class Photo:
    """One film simulation of the X100VI scene: sensor light, camera JPEG, and which pixels are kept for testing."""

    def __init__(self, name):
        z = np.load(WORK / f'x100vi-{name}.npz')
        self.light, self.jpeg = z['light'], z['jpeg'].astype(float)
        h, w = self.jpeg.shape[:2]
        y, x = np.mgrid[:h, :w]
        self.radius2 = (((y + .5 - h / 2) ** 2 + (x + .5 - w / 2) ** 2) / ((h / 2) ** 2 + (w / 2) ** 2))[..., None]
        held = np.random.default_rng(7).random((h // TILE + 1, w // TILE + 1)) < .4
        held = np.kron(held, np.ones((TILE, TILE), bool))[:h, :w]
        self.train, self.test = ~held & ~z['clipped'], held & ~z['clipped']

    def lit(self, c):
        """Sensor light after the brightness and corner correction in c."""
        r = self.radius2
        return self.light * np.exp(c[0]) * (1 + c[1] * r + c[2] * r * r)


if __name__ == '__main__':
    with ProcessPoolExecutor(WORKERS) as pool:
        for line in pool.map(prepare, sorted(p.stem for p in X100VI.glob('*.RAF'))):
            print(line, flush=True)
