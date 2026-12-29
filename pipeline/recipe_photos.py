"""Step 3. Five scenes developed by a real camera in Provia and in 53 recipes, as published by pratik2358/fuji-recipes."""
import json
import re
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

from colour import LUMA, decode
from paths import RECIPES, WORK, WORKERS

SCENES = ['shophouse', 'market', 'hall', 'skyline', 'hotel']
FIELDS = 'sim grain cce fxb smooth wb kelvin r b dr hl sh col sharp nr clarity warm green ev'.split()
NUMBERS = ('kelvin', 'r', 'b', 'hl', 'sh', 'col', 'clarity', 'warm', 'green')


def read_settings():
    """id -> camera settings. r, b: white balance shift. hl, sh: tone. cce, fxb: Color Chrome effects."""
    out = {}
    for key, render in json.loads((RECIPES / 'manifest.json').read_text())['renders'].items():
        s = dict(zip(FIELDS, render['key'].split('|')))
        out[key] = {**s, **{n: float(s[n] or 0) for n in NUMBERS}}
    return out


def read_credits():
    """id -> name, author and web page of each recipe."""
    code, out = RECIPES.parents[1] / 'js', {}
    text = (code / 'popular.js').read_text()
    consts = dict(re.findall(r"const (\w+) = '([^']+)'", text))
    for body in re.split(r"\n  \{\n", text)[1:]:
        get = lambda k: (re.search(rf"\b{k}: (?:(['\"])(.*?)\1|(\w+))", body) or [None] * 4)
        key, name, by, url = (get(k) for k in ('id', 'name', 'by', 'url'))
        out[key[2]] = dict(name=name[2], by=by[2] or consts.get(by[3]), url=url[2])
    for key, _, name in re.findall(r"id: '([^']+)',\s*name: (['\"])(.*?)\2", (code / 'recipes.js').read_text()):
        out.setdefault(key, dict(name=name, by='pratik2358', url='https://github.com/pratik2358/fuji-recipes'))
    return out


# The camera can't be told a black and white tint over USB, so the makers of these photos painted it on afterwards (tone() in
# their render.js). It is taken off again here: warm / cool, magenta / green.
PAINTED = {k: (s['warm'], s['green']) for k, s in read_settings().items() if s['warm'] or s['green']}


def untint(a, setting):
    warm, green = setting
    grey = np.linspace(0, 1, 1025)
    k = .014 * np.sin(np.pi * grey)
    painted = np.clip(np.stack([grey + k * (warm + green), grey - 1.2 * k * green, grey + k * (green - warm)], 1), 0, 1)
    return np.repeat(np.interp(a @ LUMA, painted @ LUMA, grey)[..., None], 3, -1)


def load(scene, key, k):
    """Linear photo, shrunk k times."""
    a = np.asarray(Image.open(RECIPES / scene / f'{key}.jpg').convert('RGB'), float) / 255
    a = decode(untint(a, PAINTED[key]) if key in PAINTED else a)
    return a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, 3).mean((1, 3))


def small_photos():
    return np.load(WORK / 'recipes.npz')


if __name__ == '__main__':
    jobs = [(s, r) for s in SCENES for r in ['before', *read_settings()]]
    with ThreadPoolExecutor(WORKERS) as pool:
        photos = list(pool.map(lambda j: load(*j, 4).astype('f4'), jobs))
    np.savez(WORK / 'recipes.npz', **{f'{s}/{r}': v for (s, r), v in zip(jobs, photos)})
    print(len(jobs), 'photos')
