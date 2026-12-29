"""Step 4. A filter for every recipe, and the tuned converter for settings the camera photos don't cover.

Scores are always for something the filter has not seen: recipe filters are scored on a scene left out of the fit, the
converter on recipes left out of the tuning. 'fair' uses 16 px patches, 'strict' 4 px patches of a 1200 px photo."""
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.ndimage import gaussian_filter

from colour import LUMA, Look, decode, delta_e, encode, from_lab, lab, lattice, lookup, score, write_cube
from engine import ESTIMATED, NAMES, flat_points, is_grey, render, simulate, tune
from paths import FILTERS, WORK, WORKERS
from recipe_photos import SCENES, load, read_credits, read_settings

SETTINGS = read_settings()
ALL = list(SETTINGS)
BLURS = (1, 3, 8, 20, 50)  # pixels of a 600 px wide photo
LIGHT = {'daylight': 1.89, 'shade': 1.33, 'fluorescent-1': 1.6, 'fluorescent-2': 2.1, 'fluorescent-3': 2.4, 'incandescent': 3.3}


def shrink(a, k):
    h, w = a.shape[0] // k * k, a.shape[1] // k * k
    return a[:h, :w].reshape(h // k, k, w // k, k, -1).mean((1, 3))


def clarity_features(L):
    """Local contrast at several sizes. This part of a recipe can't live in a colour table."""
    t, out = L / 100 - .5, []
    for size in BLURS:
        d = 20 * np.tanh((L - gaussian_filter(L, size, mode='nearest')) / 20)
        out += [d, d * t, d * t * t, d * np.abs(d) / 20]
    return np.stack(out, -1)


# What the converter still gets wrong, described by 15 smooth colour terms and shared between similar recipes

def colour_terms(x):
    m = x.mean(1, keepdims=True)
    r, _, b = (x - m).T
    m = m[:, 0]
    q = m * (1 - m)
    return np.stack([q, q * (m - .5), q * (m - .5) ** 2 * 4, r, b, r * m, b * m, r * m * m, b * m * m,
                     r * r, b * b, r * b, r * r * m, b * b * m, r * b * m], 1)


def describe(s):
    level = {'off': 0, 'weak': .5, 'strong': 1}
    warm = 1e4 / s['kelvin'] if s['wb'] == 'kelvin' else LIGHT.get(s['wb'], 1.8)
    return [s['hl'] / 2, s['sh'] / 2, s['col'] / 3, s['clarity'] / 4, s['r'] / 5, s['b'] / 5, (warm - 1.8) / .4,
            0. if s['wb'].startswith('auto') else .7, level[s['cce']] * .8, level[s['fxb']] * .8]


def family(s):
    return s['sim'].split('-')[0] if is_grey(s) else s['sim']


def similarity(rows, cols):
    A, B = (np.array([describe(SETTINGS[r]) for r in v]) for v in (rows, cols))
    near = np.exp(-((A[:, None] - B[None]) ** 2).sum(-1) / 4.5)
    same = np.array([[family(SETTINGS[a]) == family(SETTINGS[b]) for b in cols] for a in rows])
    kind = np.array([[is_grey(SETTINGS[a]) == is_grey(SETTINGS[b]) for b in cols] for a in rows])
    return kind * (.4 * same + .2 * near + .4 * same * near + .15 * A @ B.T)


def leftovers(recipes, points, params):
    rows = []
    for r in recipes:
        guess = [render(points[s][0], SETTINGS[r], params, s) for s in SCENES]
        A = np.concatenate([colour_terms(g) for g in guess])
        Y = np.concatenate([from_lab(points[s][1][r]) - g for s, g in zip(SCENES, guess)])
        w = 1 / (1 + np.abs(Y).max(1) / .04)[:, None]
        found = np.linalg.solve(A.T @ (A * w) + .03 * np.eye(15), A.T @ (Y * w))
        if is_grey(SETTINGS[r]):
            found[:] = found.mean(1, keepdims=True)  # a tint only ever comes from the toning setting
        rows.append(found.ravel())
    return np.linalg.solve(similarity(recipes, recipes) + .35 * np.eye(len(recipes)), np.array(rows))


def photos(r):
    return {s: load(s, 'before', 2) for s in SCENES}, {s: load(s, r, 2) for s in SCENES}


def compare(picture, goal):
    return {n: score(delta_e(shrink(picture, k), shrink(goal, k))) for n, k in (('fair', 8), ('strict', 2))}


def average(scores):
    return {k: {q: round(float(np.mean([v[k][q] for v in scores])), 1 if q == 'match' else 2)
                for q in ('mean', 'median', 'p95', 'match')} for k in ('fair', 'strict')}


def learn(r, scenes, params, before, after):
    """Provia -> recipe from camera photos, starting from the converter: a colour table plus clarity weights.

    The first round is a plain fit. Later rounds take out what a colour table should not learn: the clarity found so far,
    and a brightness difference between scenes, which the camera adds at extreme white balance settings."""
    X, Y, flat, scene = [], [], [], []
    for i, s in enumerate(scenes):
        x, y = shrink(before[s], 4), shrink(after[s], 4)
        f = (shrink(encode(before[s]) ** 2, 4) - shrink(encode(before[s]), 4) ** 2).max(-1) < 9e-4
        X.append(x[f])
        Y.append(y[f])
        flat.append(f)
        scene.append(np.full(f.sum(), i))
    X, Y, scene = (np.concatenate(v) for v in (X, Y, scene))
    features = [clarity_features(lab(before[s])[..., 0]) for s in scenes]
    A = np.concatenate([f.reshape(-1, 20)[::41] for f in features])
    F = np.concatenate([shrink(f, 4)[k] for f, k in zip(features, flat)])
    goal, clarity = Y, None
    for _ in range(3):
        if clarity is not None:
            ratio = np.log((Y @ LUMA + 1e-3) / (colour(X) @ LUMA + 1e-3))
            gain = np.array([np.median(ratio[scene == i]) for i in range(len(scenes))])
            level = np.clip(Y / np.exp(gain - np.median(gain))[scene][:, None], 0, 1)
            goal = np.clip(decode(from_lab(lab(level) - F @ clarity)), 0, 1)
        colour = Look(25).fit(X, goal, smooth=.005, pull=.002,
                              start=lambda x: decode(render(encode(x), SETTINGS[r], params, 'market')))
        E = np.concatenate([lab(after[s].reshape(-1, 3)[::41]) - lab(colour(before[s].reshape(-1, 3)[::41])) for s in scenes])
        w = 1 / (1 + np.abs(E).max(1) / 4)[:, None]
        clarity = np.linalg.solve(A.T @ (A * w) + 50 * np.eye(20), A.T @ (E * w))
    return colour, clarity


def recipe_filter(args):
    r, params = args
    before, after = photos(r)
    full, colour_only = [], []
    for s in SCENES:
        colour, clarity = learn(r, [t for t in SCENES if t != s], params, before, after)
        picture, goal = lab(colour(before[s].reshape(-1, 3))).reshape(before[s].shape), lab(after[s])
        colour_only.append(compare(picture, goal))
        full.append(compare(picture + clarity_features(lab(before[s])[..., 0]) @ clarity, goal))
    colour, clarity = learn(r, SCENES, params, before, after)
    return r, average(full), average(colour_only), encode(colour(decode(lattice(25).reshape(-1, 3)))).reshape(25, 25, 25, 3), clarity


def hidden_recipes(args):
    """Converter scores for recipes that took no part in the tuning."""
    held, points = args
    seen, out = [r for r in ALL if r not in held], {}
    params = tune(seen, points, SETTINGS)
    borrowed = leftovers(seen, points, params)
    for r in held:
        before, after = photos(r)
        fix, scores = (similarity([r], seen) @ borrowed).reshape(15, 3), []
        for s in SCENES:
            x = render(encode(before[s].reshape(-1, 3)), SETTINGS[r], params, s)
            picture = lab(decode(np.clip(x + colour_terms(x) @ fix, 0, 1))).reshape(before[s].shape)
            scores.append(compare(picture, lab(after[s])))
        out[r] = average(scores)
    return out


if __name__ == '__main__':
    points = flat_points(ALL)
    folds = np.array_split(np.random.default_rng(0).permutation(ALL), 14)
    with ProcessPoolExecutor(WORKERS) as pool:
        full = pool.submit(tune, ALL, points, SETTINGS)
        parts = [pool.submit(hidden_recipes, (list(h), points)) for h in folds]
        params = full.result()
        results = list(pool.map(recipe_filter, [(r, params) for r in ALL]))
        converter = {r: v for part in parts for r, v in part.result().items()}
    credits, borrowed = read_credits(), leftovers(ALL, points, params)
    for r, _, _, table, _ in results:
        write_cube(FILTERS / f'recipes/{r}.cube', lookup(table, lattice(33)), credits[r]['name'])
    p = dict(zip(NAMES, params))
    for sim in ESTIMATED:
        table = simulate(sim, lattice(33).reshape(-1, 3), p).reshape(33, 33, 33, 3)
        name = sim.capitalize().replace('-ye', ' + Ye').replace('-r', ' + R')
        write_cube(FILTERS / f'estimated/{sim}.cube', table, f'{name} (estimated)')
    np.savez(WORK / 'recipe-tables.npz', **{r: t for r, _, _, t, _ in results})
    (WORK / 'recipes.json').write_text(json.dumps(dict(
        params=dict(zip(NAMES, params.tolist())), borrowed=borrowed.tolist(), converter=converter,
        recipe={r: v for r, v, *_ in results}, colour_only={r: v for r, _, v, *_ in results},
        clarity={r: v.tolist() for r, *_, v in results})))
    for name, d in (('recipe filter', {r: v for r, v, *_ in results}), ('colour only', {r: v for r, _, v, *_ in results}), ('converter', converter)):
        print(name, {k: [round(float(np.mean([v[k][q] for v in d.values()])), 2) for q in ('mean', 'match')] for k in ('fair', 'strict')})
