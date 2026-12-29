"""Step 4. Learn the recipe engine's strengths and small corrections from camera photos.

The maths is engine.render written for JAX, so that every number can be improved at once. check() compares the two.
Besides the recipe photos it uses X-T4 example photos of one setting at a time, when WORK/x-t4.npz is there."""
from functools import partial

import jax
import jax.numpy as jn
import numpy as np

import engine as E
from colour import D65, TO_XYZ

f32 = lambda a: jn.asarray(np.asarray(a, 'f4'))
FIELDS = ('hl', 'sh', 'col', 'clarity', 'r', 'b')
NAMES, FIRST = list(E.START), f32(list(E.START.values()))
SPREAD = {'r+': .03, 'r-': .03, 'b+': .03, 'b-': .03, 'curve': .05, 'cce': .1, 'cce_pow': .4, 'fxb': .1, 'fxb_pow': .3, 'col': .01, 'col2': .005,
          'cl_tone': .03, 'cl_hi': .2, 'cl_lo': .2, 'cl_sat': .02}  # how far a strength may drift. Others: .05
SPREAD = f32([SPREAD.get(n, .05) for n in NAMES])
SIZE, STEPS = 9, 600                                                # points per side of a correction, training steps
RATE = {'click': .1, 'react': .05, 'p': .05, 'film': .08, 'set': .05}
CLICK_HOLD, CLICK_BEND, REACT_HOLD = .001, .001, .03                # the same for single clicks and for how a film reacts
FILM_HOLD, SET_HOLD, PAIRS = .0007, .0015, .15                      # how smooth and small the corrections stay, weight of the X-T4 pairs
TABLES, SCENE, PROVIA = f32(np.stack([E.FILMS[s] for s in E.SIMS])), f32(E.SCENE), f32(E.PROVIA)
SENSOR, M, W = f32(E.SENSOR), f32(TO_XYZ['srgb']), f32(D65)
UNSENSOR, UNM = jn.linalg.inv(SENSOR), jn.linalg.inv(M)
Q = 6 / 29


def encode(v):
    return jn.where(v <= .0031308, v * 12.92, 1.055 * jn.maximum(v, 1e-6) ** (1 / 2.4) - .055)


def decode(v):
    return jn.where(v <= .04045, v / 12.92, ((jn.maximum(v, 0) + .055) / 1.055) ** 2.4)


def lab(v):
    t = v @ M.T / W
    f = jn.where(t > Q ** 3, jn.cbrt(jn.maximum(t, 1e-6)), t / (3 * Q * Q) + 4 / 29)
    return jn.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def unlab(L, a, b):
    y = (L + 16) / 116
    f = jn.stack([y + a / 500, y, y - b / 200], -1)
    return jn.where(f > Q, f ** 3, 3 * Q * Q * (f - 4 / 29)) * W @ UNM.T


def lookup(table, x, first=()):
    n = table.shape[-2]
    c = jn.clip(x, 0, 1) * (n - 1)
    i = jn.clip(jax.lax.stop_gradient(c).astype(int), 0, n - 2)
    t, out = c - i, 0
    for k in range(8):
        corner, w = (k >> 2 & 1, k >> 1 & 1, k & 1), 1
        for j in range(3):
            w = w * (t[..., j] if corner[j] else 1 - t[..., j])
        out = out + w[..., None] * table[(*first, *(i[..., j] + corner[j] for j in range(3)))]
    return out


def ramp(a, b, x):
    t = jn.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def strengths(s):
    v = s[:6] / jn.array([2, 2, 3, 3, 4, 4.])
    return jn.concatenate([jn.stack([jn.maximum(v, 0), jn.maximum(-v, 0)], 1).ravel(), s[6:]])


def nudge(steps, v):
    """What each click of the white balance shift does on top of the smooth curve."""
    return jax.vmap(lambda c: jn.interp(v, jn.arange(10.), jn.concatenate([jn.zeros(1), c])))(steps.T) * .01


def render(learned, x, s, film, grey):
    p = dict(zip(NAMES, FIRST + learned['p'] * SPREAD))
    hl, sh, col, clarity, r, b, cce, fxb = s
    m = jn.exp(.1 * learned['react'][film])
    hl, sh, col, cce, fxb = hl * m[0], sh * m[1], col * m[2], cce * m[3], fxb * m[4]

    def gain(name, v):
        u = jn.abs(v) / 9
        return jn.sign(v) * jn.where(v > 0, p[name + '+'], p[name + '-']) * u * (p['curve'] + (1 - p['curve']) * u)
    to_provia = lambda v: lookup(PROVIA, encode(v) / E.REACH)
    light = decode(lookup(SCENE, x))
    own = lambda k, v: jn.where(v > 0, nudge(learned['click'][k], v), nudge(learned['click'][k + 1], -v))
    red, blue = jn.array([gain('r', r), 0, 0]) + own(0, r), jn.array([0, 0, gain('b', b)]) + own(2, b)
    moved = jn.maximum(light @ SENSOR.T * jn.exp(m[5] * red + m[6] * blue) @ UNSENSOR.T, 1e-7)
    now = to_provia(moved)
    y = jn.clip(x + now - to_provia(light), 0, 1)
    L, a, bb = lab(decode(y)).T
    hue = jn.degrees(jn.arctan2(bb, a + 1e-4)) % 360
    pure = jn.clip(1 - moved.min(1) / jn.maximum(moved.max(1), 1e-6), 1e-3, 1)
    blue = ramp(195, 235, hue) * (1 - ramp(300, 330, hue))
    dim = jn.where(grey, 0., cce * p['cce'] * pure ** p['cce_pow'] * (1 - blue) * (1 - ramp(55, 99, L)) + fxb * p['fxb'] * pure ** p['fxb_pow'] * blue)
    y = jn.clip(y + to_provia(moved * jn.exp(-dim)[:, None]) - now, 0, 1)

    def shift(table, L, v):
        return jn.interp(L, f32(table[0]), jax.vmap(lambda row: jn.interp(v, f32(E.STEPS), row))(f32(table[1])))

    def level(L):
        f = (jn.clip(L, 0, 100) + 16) / 116
        return jn.where(f > Q, f ** 3, 3 * Q * Q * (f - 4 / 29))

    def toned(y):
        lit, k = decode(y), jn.maximum(1 + p['cl_tone'] * clarity, .1)
        before = lab(lit)[:, 0]
        L = before + shift(E.HIGHLIGHT, before, hl * k)
        L = L + shift(E.SHADOW, L, sh * k)
        return encode(jn.clip(lit * (level(L) / jn.maximum(level(before), 1e-6))[:, None], 0, 1))
    y = jn.where(grey, y, toned(y))  # black and white: highlight and shadow come after the film look

    even = lambda v: jn.where(grey, v.mean(-1, keepdims=True), v)
    y = jn.clip(lookup(TABLES, y, (film,)) + even(lookup(learned['film'], y, (film,)) * .01), 0, 1)
    y = jn.where(grey, toned(y), y)
    L, a, bb = lab(decode(y)).T
    c, h = jn.sqrt(a * a + bb * bb + 1e-4), jn.arctan2(bb, a + 1e-4)
    k = ((1 + p['col'] * col + p['col2'] * col * jn.abs(col)) * (1 + p['cl_sat'] * clarity)
         * (1 + cce * (p['cce_sat'] + p['cce_sat_cos'] * jn.cos(h) + p['cce_sat_sin'] * jn.sin(h) + p['cce_sat_light'] * (L - 50) / 50) * ramp(3, 30, c)))
    k = jn.where(grey, 1., k)
    L = L + clarity * (p['cl_hi'] * jn.interp(L, jn.array([50., 75, 100]), jn.array([0., 1, 0])) + p['cl_lo'] * jn.interp(L, jn.array([0., 25, 50]), jn.array([0., 1, 0])))
    y = jn.clip(encode(jn.maximum(unlab(L, a * k, bb * k), 0)), 0, 1)
    return jn.clip(y + even(lookup(jn.tensordot(strengths(s), learned['set'][grey.astype(int)], 1), y) * .01), 0, 1)


many = jax.vmap(render, (None, 0, 0, 0, 0))


def distance(picture, goal):
    """CIE94: close to CIEDE2000 and smooth."""
    q = lab(decode(picture))
    C1, C2 = (jn.sqrt(v[..., 1] ** 2 + v[..., 2] ** 2 + 1e-4) for v in (q, goal))
    hue = jn.maximum((q[..., 1] - goal[..., 1]) ** 2 + (q[..., 2] - goal[..., 2]) ** 2 - (C1 - C2) ** 2, 0)
    d = jn.sqrt((q[..., 0] - goal[..., 0]) ** 2 + ((C1 - C2) / (1 + .045 * C2)) ** 2 + hue / (1 + .015 * C2) ** 2 + .1)
    return jn.where(d < 4, d, 4 + 2 * jn.log1p((jn.maximum(d, 4) - 4) / 2))  # one odd colour shouldn't steer everything


def held(t, strength):
    return strength * ((t ** 2).sum() * .02 + sum((jn.diff(t, 2, axis=a) ** 2).sum() for a in (-4, -3, -2)))


def numbers(settings):
    return (f32([[*(s[k] for k in FIELDS), E.LEVEL[s['cce']], E.LEVEL[s['fxb']]] for s in settings]),
            jn.array([E.SIMS.index(s['sim']) for s in settings]), jn.array([E.is_grey(s) for s in settings]))


def gather(points, settings, recipes):
    """Everything training needs, as arrays."""
    data = dict(x=f32(np.stack([points[s][0] for s in E.SCENES])), y=f32(np.stack([[points[s][1][r] for s in E.SCENES] for r in recipes])),
                s=numbers([settings[r] for r in recipes]), pairs=None)
    path = E.WORK / 'x-t4.npz'
    if path.exists():
        z = np.load(path)
        data['pairs'] = f32(z['x']), f32(z['y']), (f32(z['s']), jn.array([E.SIMS.index(f) for f in z['film']]), jn.array(z['grey']))
    return data


def loss(learned, mask, data, pick, pick2):
    x = data['x'][:, pick].reshape(-1, 3)
    d = distance(many(learned, jn.broadcast_to(x, (len(mask), *x.shape)), *data['s']), data['y'][:, :, pick].reshape(len(mask), -1, 3))
    total = (d.mean(1) * mask).sum() + .05 * (learned['p'] ** 2).sum() + held(learned['film'], FILM_HOLD) + held(learned['set'], SET_HOLD)
    click, green = learned['click'], jn.array([1, 10, 1.])  # green hardly moves
    total += CLICK_HOLD * (click ** 2 * green).sum() + CLICK_BEND * (jn.diff(click, 1, axis=1) ** 2).sum() + REACT_HOLD * (learned['react'] ** 2).sum()
    if data['pairs']:
        x, y, s = data['pairs']
        total += PAIRS * distance(many(learned, x[:, pick2], *s), y[:, pick2]).mean(1).sum()
    return total


@jax.jit
def fit(masks, data):
    """One set of learned numbers per mask. A mask says which recipes may be learned from (1) and which are hidden (0)."""
    def one(mask):
        now = dict(click=jn.zeros((4, 9, 3)), react=jn.zeros((len(E.SIMS), 7)), p=jn.zeros(len(NAMES)), film=jn.zeros((len(E.SIMS), *[SIZE] * 3, 3)), set=jn.zeros((2, 14, *[SIZE] * 3, 3)))
        zero = jax.tree.map(jn.zeros_like, now)

        def step(state, i):
            now, m, v = state
            a, b = jax.random.split(jax.random.fold_in(jax.random.PRNGKey(0), i))
            pick = jax.random.choice(a, data['x'].shape[1], (60,), False)
            pick2 = jax.random.choice(b, data['pairs'][0].shape[1], (80,), False) if data['pairs'] else None
            g = jax.tree.map(jn.nan_to_num, jax.grad(loss)(now, mask, data, pick, pick2))
            m = jax.tree.map(lambda a, b: .9 * a + .1 * b, m, g)
            v = jax.tree.map(lambda a, b: .99 * a + .01 * b * b, v, g)
            rate = .5 * (1 + jn.cos(jn.pi * i / STEPS)) * jn.minimum(1, (i + 1) / 10)
            now = {k: now[k] - RATE[k] * rate * (m[k] / (1 - .9 ** (i + 1))) / (jn.sqrt(v[k] / (1 - .99 ** (i + 1))) + 1e-3) for k in now}
            return (now, m, v), None
        return jax.lax.scan(step, (now, zero, zero), jn.arange(STEPS))[0][0]
    return jax.lax.map(one, masks)


def learn(hidden, points, settings):
    """hidden: a list of recipe lists. Returns what was learned without each of them, ready for engine.render."""
    recipes = list(settings)
    found = jax.tree.map(np.asarray, fit(f32([[r not in h for r in recipes] for h in hidden]), gather(points, settings, recipes)))
    return [dict(p=dict(zip(NAMES, (np.asarray(FIRST) + found['p'][i] * np.asarray(SPREAD)).tolist())), click=found['click'][i] * .01, react=np.exp(.1 * found['react'][i]),
                 film=found['film'][i] * .01, set=found['set'][i] * .01)
            for i in range(len(hidden))]


def check(learned, points, settings):
    """Largest difference between this file and engine.render, in steps of 255."""
    raw = dict(p=(f32(list(learned['p'].values())) - FIRST) / SPREAD, click=f32(learned['click'] * 100), react=f32(np.log(learned['react']) * 10),
               film=f32(learned['film'] * 100), set=f32(learned['set'] * 100))
    x, worst = points[E.SCENES[0]][0], 0
    for s in settings.values():
        v, f, g = numbers([s])
        plain = {**s, 'warm': 0, 'green': 0}
        worst = max(worst, 255 * np.abs(np.asarray(render(raw, f32(x), v[0], f[0], g[0])) - E.render(x, plain, learned, light=False)).max())
    return worst
