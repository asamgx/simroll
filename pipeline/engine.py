"""The recipe engine: camera settings in, colour filter for a Provia JPEG out.

It follows the camera's own order: light (white balance, Color Chrome), highlight and shadow, film look, Color, clarity, tint.
In black and white, highlight and shadow come after the film look.
A few strengths and small smooth corrections are learned from camera photos in learn.py. app/js/convert.js runs the same maths.

Highlight, shadow, Kelvin and tint come from Thomas Hammoudi's X-T4 measurements (CC BY-NC 4.0)."""
import numpy as np

from colour import TO_XYZ, Abpy, decode, encode, from_lab, lab, lattice, lookup
from paths import WORK
from recipe_photos import SCENES, small_photos

GREY = ('acros', 'mono')
_tables = np.load(WORK / 'official.npz')
TABLES = {k: _tables[k] for k in _tables.files if k != 'calibration'}

# Black and white without a camera photo of their own: tone curve from the + G photo of the same family, and a mix of red
# and blue (green is the rest) measured on an X-T4.
MIXES = {'plain': (.1438, .0502), 'ye': (.3389, -.0509), 'r': (.5374, -.1016)}
ESTIMATED = {f'{family}{end}': (f'{family}-g', mix) for family in ('acros', 'monochrome')
             for end, mix in (('', 'plain'), ('-ye', 'ye'), ('-r', 'r'))}
NEUTRAL = np.linspace(0, 1, 33)

# White balance and Color Chrome act on the light, before the film look. To copy that, Provia is undone, the light is changed
# and Provia is applied again. The matrix is Adobe's for the X-T4 sensor (DNG colour matrix).
SENSOR = np.array([[1.3426, -.6334, -.1177], [-.4244, 1.2136, .2371], [-.0580, .1303, .5980]]) @ TO_XYZ['srgb']
SENSOR /= SENSOR.sum(1, keepdims=True)
GRID = np.linspace(0, 1, 257)
_provia, _exposure = Abpy('provia'), np.exp(_tables['calibration'][0])
_tone = encode(_provia(np.repeat(decode(GRID)[:, None], 3, 1) * _exposure)).mean(1)
_tone = np.maximum.accumulate(_tone + np.arange(257) * 1e-7)


def provia(light):
    """Linear scene light -> encoded Provia colours."""
    return encode(_provia(np.maximum(light, 0) * _exposure))


def undo_provia(x):
    v = np.maximum(decode(np.interp(x, _tone, GRID)), 1e-5)
    for _ in range(14):
        now = provia(v)
        slope = np.maximum((provia(v * 1.03) - now) / .03, .06)
        v = np.clip(v * np.exp(-np.clip((now - x) / slope, -.3, .3)), 1e-6, 4)
    return v


SCENE = encode(undo_provia(lattice(33).reshape(-1, 3))).reshape(33, 33, 33, 3)      # Provia -> scene light, encoded
REACH = 1.6                                                                         # encoded light the next table covers
PROVIA = provia(decode(lattice(41).reshape(-1, 3) * REACH)).reshape(41, 41, 41, 3)  # scene light -> Provia

# Change in lightness for settings -2..4 (columns) at a few lightness levels (rows)
STEPS = np.array([-2, -1, 0, 1, 2, 3, 4.])
HIGHLIGHT = (np.array([0, 45, 52.5, 67.5, 82.5, 95, 100]), np.array([
    [0] * 7, [0] * 7, [-.1, 0, 0, .1, .2, .4, .6], [-3, -1.4, 0, 2.3, 4.3, 7.5, 10.3],
    [-6, -2.8, 0, 3.1, 5.8, 8.3, 10.6], [-4, -2, 0, 1.4, 2.7, 3.5, 4.3], [0] * 7]))
SHADOW = (np.array([0, 7.5, 22.5, 37.5, 50, 100]), np.array([
    [0] * 7, [7.8, 4.1, 0, -2.8, -5, -6.2, -7.1], [8, 4.1, 0, -3.8, -7.7, -10.8, -13.7],
    [4, 2.1, 0, -2.9, -6, -10.2, -14.7], [0] * 7, [0] * 7]))

# Sensor gains (log red, green, blue) of each white balance, measured on X-T4 photos of one scene. Used relative to
# daylight, because a filter can't know the light in your photo. The fluorescent ones are estimated by colour temperature.
KELVIN = {2500: (-.472, .185, .819), 4000: (-.394, .028, .353), 5500: (-.151, .006, .096), 7500: (.062, -.01, -.175),
          10000: (.204, -.022, -.438)}
PRESETS = {'daylight': (-.214, .008, .163), 'shade': (-.117, .001, .02), 'incandescent': (-.534, .083, .595)}
FLUORESCENT = {'fluorescent-1': 6300, 'fluorescent-2': 4800, 'fluorescent-3': 4200}
TINT = {'warm': (.37, 1.6), 'green': (-1.6, .7)}  # change in a, b per step in the mid tones
TINT_SHAPE = ([0, 10, 30, 50, 70, 90, 100], [0, .35, .88, 1, .88, .5, 0])

# What learn.py starts from
START = {'r+': .62, 'r-': .63, 'b+': .41, 'b-': .46, 'curve': .25,           # white balance shift of 9, and how evenly it grows
         'cce': .35, 'cce_pow': 2.4, 'fxb': .5, 'fxb_pow': 1.4,              # Color Chrome dims strong colours
         'col': .05, 'col2': 0., 'cl_tone': .05, 'cl_hi': .1, 'cl_lo': .1, 'cl_sat': 0.,
         'cce_sat': 0., 'cce_sat_cos': 0., 'cce_sat_sin': 0., 'cce_sat_light': 0.}
LEVEL = {'off': 0., 'weak': .5, 'strong': 1.}


def is_grey(s):
    return s['sim'].startswith(GREY)


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def simulate(sim, x):
    """Encoded Provia colours -> encoded colours in another film simulation."""
    if sim == 'provia':
        return x
    if sim in TABLES:
        return lookup(TABLES[sim], x)
    family, mix = ESTIMATED[sim]
    r, b = MIXES[mix]
    curve = np.maximum.accumulate(TABLES[family][range(33), range(33), range(33), 0])
    return np.repeat(np.interp(encode(decode(x) @ np.array([r, 1 - r - b, b])), NEUTRAL, curve)[:, None], 3, 1)


SIMS = sorted({*TABLES, *ESTIMATED, 'provia'})
FILMS = {s: simulate(s, lattice(33).reshape(-1, 3)).reshape(33, 33, 33, 3) for s in SIMS}


def light_gain(s):
    """Sensor gains for a Kelvin or preset white balance."""
    if s['wb'].startswith('auto') or is_grey(s):
        return np.zeros(3)
    at = lambda k: np.array([np.interp(np.log(k), np.log(list(KELVIN)), g) for g in np.array(list(KELVIN.values())).T])
    gain = at(s['kelvin']) if s['wb'] == 'kelvin' else np.array(PRESETS[s['wb']]) if s['wb'] in PRESETS else at(FLUORESCENT[s['wb']])
    return gain - np.array(PRESETS['daylight'])


def shift_gain(s, learned):
    """Sensor gains for the white balance shift: a smooth curve, plus what was learned about every single click."""
    p, react = learned['p'], learned['react'][SIMS.index(s['sim'])]

    def gain(name, channel, k, v):
        u, side = abs(v) / 9, name + ('+' if v > 0 else '-')
        click = [np.interp(abs(v), range(10), [0, *c]) for c in learned['click'][k + (v < 0)].T]
        return np.eye(3)[channel] * np.sign(v) * p[side] * u * (p['curve'] + (1 - p['curve']) * u) + click
    return react[5] * gain('r', 0, 0, s['r']) + react[6] * gain('b', 2, 2, s['b'])


def relight(x, gain, dim=None):
    """Provia colours after a change in the light: sensor gains (red, green, blue), then dim(colours, light) per colour."""
    to_provia = lambda v: lookup(PROVIA, encode(v) / REACH)
    light = decode(lookup(SCENE, x))
    moved = np.maximum(light @ SENSOR.T * np.exp(gain) @ np.linalg.inv(SENSOR).T, 1e-7)
    now = to_provia(moved)
    out = np.clip(x + now - to_provia(light), 0, 1)
    if dim is None:
        return out
    return np.clip(out + to_provia(moved * np.exp(-dim(out, moved))[:, None]) - now, 0, 1)


def chrome(s, p):
    """Color Chrome and FX Blue: the purer a colour, the darker it gets."""
    def dim(x, light):
        L, a, b = lab(decode(x)).T
        hue = np.degrees(np.arctan2(b, a + 1e-4)) % 360
        pure = np.clip(1 - light.min(1) / np.maximum(light.max(1), 1e-6), 1e-3, 1)
        blue = ramp(195, 235, hue) * (1 - ramp(300, 330, hue))
        return (s['cce'] * p['cce'] * pure ** p['cce_pow'] * (1 - blue) * (1 - ramp(55, 99, L))
                + s['fxb'] * p['fxb'] * pure ** p['fxb_pow'] * blue)
    return None if is_grey(s) else dim


def tone(x, s, p):
    """Highlight and shadow: more or less light, by brightness."""
    shift = lambda table, L, v: np.interp(L, table[0], [np.interp(v, STEPS, row) for row in table[1]])
    light, k = decode(x), max(1 + p['cl_tone'] * s['clarity'], .1)
    L = before = lab(light)[:, 0]
    L = L + shift(HIGHLIGHT, L, s['hl'] * k)
    L = L + shift(SHADOW, L, s['sh'] * k)

    def y(L):
        f = (np.clip(L, 0, 100) + 16) / 116
        return np.where(f > 6 / 29, f ** 3, 3 * (6 / 29) ** 2 * (f - 4 / 29))
    return encode(np.clip(light * (y(L) / np.maximum(y(before), 1e-6))[:, None], 0, 1))


def finish(x, s, p):
    """Color, clarity's effect on tones, and Color Chrome's effect on how strong colours are."""
    L, a, b = lab(decode(x)).T
    if not is_grey(s):
        c, h, on = np.sqrt(a * a + b * b + 1e-4), np.arctan2(b, a + 1e-4), s['cce']
        k = ((1 + p['col'] * s['col'] + p['col2'] * s['col'] * abs(s['col'])) * (1 + p['cl_sat'] * s['clarity'])
             * (1 + on * (p['cce_sat'] + p['cce_sat_cos'] * np.cos(h) + p['cce_sat_sin'] * np.sin(h) + p['cce_sat_light'] * (L - 50) / 50) * ramp(3, 30, c)))
        a, b = a * k, b * k
    L = L + s['clarity'] * (p['cl_hi'] * np.interp(L, [50, 75, 100], [0, 1, 0]) + p['cl_lo'] * np.interp(L, [0, 25, 50], [0, 1, 0]))
    return np.clip(from_lab(np.stack([L, a, b], 1)), 0, 1)


def strengths(s):
    """The settings as 14 numbers from 0 up, for the learned corrections."""
    pair = lambda v, d: [max(v, 0) / d, max(-v, 0) / d]
    return np.array([*pair(s['hl'], 2), *pair(s['sh'], 2), *pair(s['col'], 3), *pair(s['clarity'], 3), *pair(s['r'], 4), *pair(s['b'], 4),
                     LEVEL[s['cce']], LEVEL[s['fxb']]])


def tint(x, s):
    """Warm / cool and magenta / green of a black and white picture."""
    if not is_grey(s) or not (s['warm'] or s['green']):
        return x
    L, a, b = lab(decode(x)).T
    w = np.interp(L, *TINT_SHAPE)
    a, b = (v + w * (TINT['warm'][i] * s['warm'] + TINT['green'][i] * s['green']) for i, v in enumerate((a, b)))
    return np.clip(from_lab(np.stack([L, a, b], 1)), 0, 1)


def react(s, learned):
    """The settings as this film takes them: each film reacts a little more or less to them."""
    k = learned['react'][SIMS.index(s['sim'])]
    return {**s, 'hl': s['hl'] * k[0], 'sh': s['sh'] * k[1], 'col': s['col'] * k[2], 'cce': LEVEL[s['cce']] * k[3], 'fxb': LEVEL[s['fxb']] * k[4]}


def render(x, s, learned, light=True):
    """Encoded Provia colours -> the recipe. learned: from learn.py. light=False leaves out the Kelvin or preset white
    balance, because the camera photos the engine is tested on were made without it."""
    p, grey, i = learned['p'], is_grey(s), SIMS.index(s['sim'])
    even = lambda v: v.mean(1, keepdims=True) if grey else v
    correction = np.tensordot(strengths(s), learned['set'][int(grey)], 1)
    x = relight(x, shift_gain(s, learned) + (light_gain(s) if light else 0), chrome(react(s, learned), p))
    s = react(s, learned)
    film = lambda x: np.clip(lookup(FILMS[s['sim']], x) + even(lookup(learned['film'][i], x)), 0, 1)
    x = tone(film(x), s, p) if grey else film(tone(x, s, p))
    x = finish(x, s, p)
    x = np.clip(x + even(lookup(correction, x)), 0, 1)
    return tint(x, s)


def flat_points(recipes, n=300):
    """Colours from smooth parts of each scene, where a one pixel shift doesn't matter: scene -> (Provia, {recipe: Lab})."""
    Z, rng, out = small_photos(), np.random.default_rng(0), {}

    def blocks(a):
        h, w = a.shape[0] // 4 * 4, a.shape[1] // 4 * 4
        return a[:h, :w].reshape(h // 4, 4, w // 4, 4, 3).transpose(0, 2, 1, 3, 4).reshape(-1, 16, 3).astype(float)
    for s in SCENES:
        X = blocks(Z[f'{s}/before'])
        noise = encode(X).std(1).max(1)
        ok = np.where(noise < np.quantile(noise, .6))[0]
        mean = X.mean(1)
        weight = np.hypot(*lab(mean[ok])[:, 1:].T) + 4  # prefer colourful areas
        i = rng.choice(ok, n, False, weight / weight.sum())
        out[s] = encode(mean[i]), {r: lab(blocks(Z[f'{s}/{r}'])[i].mean(1)) for r in recipes}
    return out
