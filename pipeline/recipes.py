"""Step 5. A filter for every recipe, and the engine for settings the camera photos don't cover.

Scores are always for something the filter has not seen: recipe filters are scored on a scene left out of the fit, the
engine on recipes left out of its learning. 'fair' uses 16 px patches, 'strict' 4 px patches of a 1200 px photo.

The camera photos were made without the recipe's Kelvin or preset white balance: the tool that made them set the camera to
keep the photo's own. So scores leave it out too, and the finished filters add it from X-T4 measurements."""
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.ndimage import gaussian_filter

from colour import LUMA, Look, decode, delta_e, encode, from_lab, lab, lattice, lookup, score, write_cube
from engine import ESTIMATED, FILMS, flat_points, light_gain, relight, render, tint
from paths import FILTERS, WORK, WORKERS
from recipe_photos import SCENES, load, read_credits, read_settings

SETTINGS = read_settings()
ALL = list(SETTINGS)
BLURS = (1, 3, 8, 20, 50)  # pixels of a 600 px wide photo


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


def photos(r):
    return {s: load(s, 'before', 2) for s in SCENES}, {s: load(s, r, 2) for s in SCENES}


def compare(picture, goal):
    return {n: score(delta_e(shrink(picture, k), shrink(goal, k))) for n, k in (('fair', 8), ('strict', 2))}


def average(scores):
    return {k: {q: round(float(np.mean([v[k][q] for v in scores])), 1 if q == 'match' else 2)
                for q in ('mean', 'median', 'p95', 'match')} for k in ('fair', 'strict')}


def fit_recipe(r, scenes, learned, before, after):
    """Provia -> recipe from camera photos, starting from the engine: a colour table plus clarity weights.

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
                              start=lambda x: decode(render(encode(x), SETTINGS[r], learned, light=False)))
        E = np.concatenate([lab(after[s].reshape(-1, 3)[::41]) - lab(colour(before[s].reshape(-1, 3)[::41])) for s in scenes])
        w = 1 / (1 + np.abs(E).max(1) / 4)[:, None]
        clarity = np.linalg.solve(A.T @ (A * w) + 50 * np.eye(20), A.T @ (E * w))
    return colour, clarity


def finished(colour, r):
    """The filter people get: the recipe's own white balance and tint, which the camera photos lack, added to what was learned."""
    x, s = lattice(25).reshape(-1, 3), SETTINGS[r]
    if light_gain(s).any():
        x = relight(x, light_gain(s))
    return tint(encode(colour(decode(x))), s).reshape(25, 25, 25, 3)


def recipe_filter(args):
    r, learned = args
    before, after = photos(r)
    full, colour_only = [], []
    for s in SCENES:
        colour, clarity = fit_recipe(r, [t for t in SCENES if t != s], learned, before, after)
        picture, goal = lab(colour(before[s].reshape(-1, 3))).reshape(before[s].shape), lab(after[s])
        colour_only.append(compare(picture, goal))
        full.append(compare(picture + clarity_features(lab(before[s])[..., 0]) @ clarity, goal))
    colour, clarity = fit_recipe(r, SCENES, learned, before, after)
    return r, average(full), average(colour_only), finished(colour, r), clarity


def hidden_recipe(args):
    """Engine score for a recipe that took no part in the learning."""
    r, learned = args
    before, after = photos(r)
    s, scores = {**SETTINGS[r], 'warm': 0, 'green': 0}, []
    for scene in SCENES:
        picture = decode(render(encode(before[scene].reshape(-1, 3)), s, learned, light=False))
        scores.append(compare(lab(picture).reshape(before[scene].shape), lab(after[scene])))
    return r, average(scores)


if __name__ == '__main__':
    from learn import check, learn  # needs JAX, see README.md
    points = flat_points(ALL)
    folds = [list(f) for f in np.array_split(np.random.default_rng(0).permutation(ALL), 14)]
    *hidden, learned = learn([*folds, []], points, SETTINGS)
    print('learning and engine differ by at most', round(float(check(learned, points, SETTINGS)), 2), 'of 255')
    with ProcessPoolExecutor(WORKERS) as pool:
        converter = dict(pool.map(hidden_recipe, [(r, l) for f, l in zip(folds, hidden) for r in f]))
        print('engine', {k: [round(float(np.mean([v[k][q] for v in converter.values()])), 2) for q in ('mean', 'match')] for k in ('fair', 'strict')}, flush=True)
        results = list(pool.map(recipe_filter, [(r, learned) for r in ALL]))
    credits = read_credits()
    for r, _, _, table, _ in results:
        write_cube(FILTERS / f'recipes/{r}.cube', lookup(table, lattice(33)), credits[r]['name'])
    for sim in ESTIMATED:
        name = sim.capitalize().replace('-ye', ' + Ye').replace('-r', ' + R')
        write_cube(FILTERS / f'estimated/{sim}.cube', FILMS[sim], f'{name} (estimated)')
    np.savez(WORK / 'recipe-tables.npz', **{r: t for r, _, _, t, _ in results})
    np.savez(WORK / 'engine.npz', **{k: v for k, v in learned.items() if k != 'p'})
    (WORK / 'recipes.json').write_text(json.dumps(dict(
        params=learned['p'], converter=converter,
        recipe={r: v for r, v, *_ in results}, colour_only={r: v for r, _, v, *_ in results},
        clarity={r: v.tolist() for r, *_, v in results})))
    for name, d in (('recipe filter', {r: v for r, v, *_ in results}), ('colour only', {r: v for r, _, v, *_ in results})):
        print(name, {k: [round(float(np.mean([v[k][q] for v in d.values()])), 2) for q in ('mean', 'match')] for k in ('fair', 'strict')})
