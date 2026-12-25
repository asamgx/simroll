"""Step 2. The official film simulations, as filters for a normal (Provia) JPEG.

Each colour look starts from abpy's LUT and is corrected on one X100VI scene. Black and white looks and Sepia have no
starting LUT, they come from the photo alone. 40% of the photo is hidden from the fit and used for the scores."""
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.optimize import minimize

from colour import Abpy, Look, decode, delta_e, encode, lab, lattice, lookup, matrix, score, write_cube
from paths import FILTERS, WORK, WORKERS
from photos import Photo

# id: (name, X100VI photo, abpy LUT or None)
LOOKS = {
    'provia': ('Provia', 'provia-standard', 'provia'),
    'velvia': ('Velvia', 'velvia-vivid', 'velvia'),
    'astia': ('Astia', 'astia-soft', 'astia'),
    'classic-chrome': ('Classic Chrome', 'classic-chrome', 'classic chrome'),
    'reala-ace': ('Reala Ace', 'reala-ace', 'reala ace'),
    'pro-neg-hi': ('Pro Neg. Hi', 'pro-neg-hi', 'pro neg hi'),
    'pro-neg-std': ('Pro Neg. Std', 'pro-neg-std', 'pro neg std'),
    'classic-neg': ('Classic Neg.', 'classic-neg', 'classic neg'),
    'nostalgic-neg': ('Nostalgic Neg.', 'nostalgic-neg', 'nostalgic neg'),
    'eterna': ('Eterna', 'eterna-cinema', 'eterna'),
    'eterna-bleach': ('Eterna Bleach Bypass', 'eterna-bleach-bypass', 'bleach bypass'),
    'acros-g': ('Acros + G', 'acros-g-filter', None),
    'monochrome-g': ('Monochrome + G', 'monochrome-g-filter', None),
    'sepia': ('Sepia', 'sepia', None),
}
GREY = ('acros-g', 'monochrome-g')


def calibrate():
    """One brightness offset and corner correction for all of abpy's LUTs together."""
    data = []
    for _, photo, lut in LOOKS.values():
        if not lut:
            continue
        p = Photo(photo)
        h, w = p.train.shape
        ok = p.train & (np.add.outer(np.arange(h), np.arange(w)) % 37 == 0)
        data.append((Abpy(lut), p.light[ok], lab(p.jpeg[ok]), p.radius2[ok]))

    def error(c):
        return np.mean([delta_e(lab(look(x * np.exp(c[0]) * (1 + c[1] * r + c[2] * r * r))), y).mean() for look, x, y, r in data])
    simplex = [[0, 0, 0], [.4, 0, 0], [0, .4, 0], [0, 0, .4]]
    return minimize(error, [0, 0, 0], method='Nelder-Mead',
                    options=dict(xatol=.004, fatol=.003, maxiter=110, initial_simplex=simplex)).x


def fit(photo, lut, c, pixels):
    x, y = photo.lit(c)[pixels], photo.jpeg[pixels]
    if lut:
        return Look(17).fit(x, y, start=Abpy(lut), smooth=.003, pull=.03)
    return Look(25).fit(x, y, smooth=.003)


def raw_look(args):
    """Sensor light -> look, its score on hidden squares, and a harder test where all blue is hidden from the fit."""
    key, c = args
    _, photo, lut = LOOKS[key]
    p = Photo(photo)
    look, target = fit(p, lut, c, p.train), lab(p.jpeg)
    raw = score(delta_e(lab(look(p.lit(c)[p.test])), target[p.test]))
    blue, hidden = (target[..., 2] < -12) & (target[..., 0] > 12), None
    if lut and blue.sum() > 2000:
        near = gaussian_filter(blue.astype(float), 6) > .02
        other = fit(p, lut, c, (p.train | p.test) & ~near & (target[..., 2] > -5))
        hidden = round(float(delta_e(lab(other(p.lit(c)[blue])), target[blue]).mean()), 2)
    return key, look, raw, hidden


def jpeg_filter(args):
    """Provia -> look: what both looks make of the same scene colours."""
    key, look, provia = args
    rng = np.random.default_rng(5)
    x = decode(rng.random((90000, 3)))
    x = np.concatenate([x, x.mean(1, keepdims=True) + (x - x.mean(1, keepdims=True)) * .35])
    table = encode(Look(25).fit(provia(x), look(x), smooth=.0003)(decode(lattice(33))))
    return key, np.repeat(table.mean(-1, keepdims=True), 3, -1) if key in GREY else table


def filter_score(key, table, provia, c):
    """Hidden squares again. Our own Provia version of the same RAW stands in for the Provia JPEG of that frame."""
    p = Photo(LOOKS[key][1])
    return score(delta_e(lab(decode(lookup(table, encode(provia(p.lit(c)[p.test]))))), lab(p.jpeg[p.test])))


def handheld_score(key, table, provia, c):
    """The camera's Provia JPEG against its JPEG in this look. Two separate handheld shots, so they are lined up and blurred.

    The light changed a little between shots. The second score evens that out: one gain per channel, measured from the two
    RAW files only, so neither the filter nor the target JPEG has a say in it."""
    first, second = Photo('provia-standard'), Photo(LOOKS[key][1])
    a, b = first.jpeg, second.jpeg
    ea, eb = [np.hypot(*np.gradient(gaussian_filter(np.log(v.mean(2) + .01), 1.5))) for v in (a, b)]
    X = np.fft.rfft2(ea - ea.mean()) * np.conj(np.fft.rfft2(eb - eb.mean()))
    peak = np.fft.irfft2(X / (abs(X) + 1e-9), ea.shape)
    shift = [int((v + n // 2) % n - n // 2) for v, n in zip(np.unravel_index(peak.argmax(), peak.shape), ea.shape)]

    def soft(v):
        return np.stack([gaussian_filter(v[..., k], 4) for k in range(3)], -1)[40:-40, 40:-40][::3, ::3]

    def move(v):
        return np.roll(v, (-shift[0], -shift[1]), (0, 1))

    def result(source):
        return score(delta_e(lab(soft(move(decode(lookup(table, encode(source)))))), lab(soft(b))))
    light = first.lit(c)
    before, after = soft(move(np.maximum(light, 1e-6))), soft(np.maximum(second.lit(c), 1e-6))
    tone = soft(move(provia(light))).mean(-1)
    usable = (tone > .02) & (tone < .7)
    gain = np.median((after / np.maximum(before, 1e-6))[usable], axis=0)
    evened = decode(np.clip(encode(a) + encode(provia(light * gain)) - encode(provia(light)), 0, 1))
    return result(a), result(evened)


if __name__ == '__main__':
    c = calibrate()
    print('calibration', c.round(3), flush=True)
    with ProcessPoolExecutor(WORKERS) as pool:
        raw = {k: r for k, *r in pool.map(raw_look, [(k, c) for k in LOOKS])}
        provia = raw['provia'][0]
        tables = dict(pool.map(jpeg_filter, [(k, r[0], provia) for k, r in raw.items() if k != 'provia']))
        keys = list(tables)
        scores = dict(zip(keys, pool.map(filter_score, keys, tables.values(), [provia] * len(keys), [c] * len(keys))))
        handheld = dict(zip(keys, pool.map(handheld_score, keys, tables.values(), [provia] * len(keys), [c] * len(keys))))
    report = {}
    for key, (name, *_) in LOOKS.items():
        report[key] = dict(name=name, filter=scores.get(key), raw=raw[key][1], hidden_blue=raw[key][2],
                           handheld=handheld.get(key, (None, None))[0], handheld_even=handheld.get(key, (None, None))[1])
        if key in tables:
            write_cube(FILTERS / f'official/{key}.cube', tables[key], name)
        print(key, report[key], flush=True)
    np.savez(WORK / 'official.npz', calibration=c, **tables)
    # Sensor light (encoded Display P3) -> Provia, for DNG photos
    np.save(WORK / 'provia.npy', encode(provia(decode(lattice(65)) @ matrix('p3', 'srgb').T)).astype('f4'))
    (WORK / 'official.json').write_text(json.dumps(report, indent=1))
