"""The recipe converter: camera settings in, colour filter for a Provia JPEG out.

Highlight, shadow and Color Chrome strengths start from Thomas Hammoudi's X-T4 measurements (CC BY-NC 4.0). They, and
everything else in the parameter list, are then tuned on camera-made recipe photos."""
import numpy as np
from scipy.optimize import least_squares

from colour import LUMA, Abpy, decode, encode, from_lab, lab, lookup
from paths import WORK
from recipe_photos import SCENES, small_photos

GREY = ('acros', 'mono')
_tables = np.load(WORK / 'official.npz')
TABLES = {k: _tables[k] for k in _tables.files if k != 'calibration'}
CALIBRATION = _tables['calibration']

# Black and white without a camera photo of their own: tone curve from the + G photo of the same family, and a mix of
# red, green and blue that is tuned on recipes. Starting mixes: plain luminance, then a mild yellow and red lens filter.
MIXES = {'plain': (LUMA[0], LUMA[2]), 'ye': (.28, .03), 'r': (.6, .04)}
ESTIMATED = {'acros': ('acros-g', 'plain'), 'acros-ye': ('acros-g', 'ye'), 'acros-r': ('acros-g', 'r'),
             'monochrome': ('monochrome-g', 'plain'), 'monochrome-ye': ('monochrome-g', 'ye'), 'monochrome-r': ('monochrome-g', 'r')}
NEUTRAL = np.linspace(0, 1, 33)

# Provia's tone curve, to get from picture values back to scene light
GRID = np.linspace(0, 1, 257)
TONE = encode(Abpy('provia')(np.repeat(decode(GRID)[:, None], 3, 1) * np.exp(CALIBRATION[0]))).mean(1)
TONE = np.maximum.accumulate(TONE + np.arange(257) * 1e-7)

# Change in lightness for settings -2..4 (columns) at a few lightness levels (rows)
STEPS = np.array([-2, -1, 0, 1, 2, 3, 4.])
HIGHLIGHT = (np.array([0, 45, 52.5, 67.5, 82.5, 95, 100]), np.array([
    [0] * 7, [0] * 7, [-.1, 0, 0, .1, .2, .4, .6], [-3, -1.4, 0, 2.3, 4.3, 7.5, 10.3],
    [-6, -2.8, 0, 3.1, 5.8, 8.3, 10.6], [-4, -2, 0, 1.4, 2.7, 3.5, 4.3], [0] * 7]))
SHADOW = (np.array([0, 7.5, 22.5, 37.5, 50, 100]), np.array([
    [0] * 7, [7.8, 4.1, 0, -2.8, -5, -6.2, -7.1], [8, 4.1, 0, -3.8, -7.7, -10.8, -13.7],
    [4, 2.1, 0, -2.9, -6, -10.2, -14.7], [0] * 7, [0] * 7]))

PRESETS = {'daylight': 5300, 'shade': 7500, 'fluorescent-1': 6300, 'fluorescent-2': 4800, 'fluorescent-3': 4200, 'incandescent': 3000}
START = {
    **{f'{k}_{c}': 0. for k in ('r', 'r2', 'b', 'b2') for c in 'rgb'}, 'r_r': .03, 'b_b': .03,   # white balance shift
    'k_r': .35, 'k_b': -.55, 'k_g': 0.,                                                          # colour temperature
    'hl+': 1., 'hl-': 1., 'sh+': 1., 'sh-': 1., 'col': .05, 'cce_w': 1., 'cce_s': 1., 'fxb_w': 1., 'fxb_s': 1.,
    # Color Chrome, highlight and shadow also change how strong colours are. Color Chrome does so by hue and lightness
    'cce_sat': 0., 'cce_sat_cos': 0., 'cce_sat_sin': 0., 'cce_sat_light': 0., 'hl_sat+': 0., 'hl_sat-': 0., 'sh_sat+': 0., 'sh_sat-': 0.,
    'cl_hi': 0., 'cl_lo': 0., 'warm': 1.5, 'green': 1.4,
    **{f'wb_{w}': 1e4 / k for w, k in PRESETS.items()}, **{f'tint_{w}': 0. for w in PRESETS},
    **{f'T_{s}': 1e4 / 5500 for s in SCENES}, **{f't_{s}': 0. for s in SCENES},                  # light in each scene
    **{f'mix_{m}_{c}': v for m, pair in MIXES.items() for c, v in zip('rb', pair)},
}
NAMES = list(START)
P0 = np.array(list(START.values()))


def stiffness(name):
    """How strongly tuning is held to the starting value."""
    if name.startswith('mix_'):
        return 10.
    if '_sat' in name:
        return 12. if name.startswith('cce') else 33.
    if name.startswith(('hl', 'sh', 'cce', 'fxb')):
        return 3.
    return 2. if name.startswith(('wb_', 'T_', 'warm', 'green')) else 8.


STIFF = np.array([stiffness(n) for n in NAMES])


def is_grey(s):
    return s['sim'].startswith(GREY)


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tone_shift(table, L, setting):
    return np.interp(L, table[0], [np.interp(setting, STEPS, row) for row in table[1]])


def simulate(sim, x, p):
    """Encoded Provia colours -> encoded colours in another film simulation."""
    if sim == 'provia':
        return x
    if sim in TABLES:
        return lookup(TABLES[sim], x)
    family, mix = ESTIMATED[sim]
    r, b = p[f'mix_{mix}_r'], p[f'mix_{mix}_b']
    grey = encode(decode(x) @ np.array([r, 1 - r - b, b]))
    curve = np.maximum.accumulate(TABLES[family][range(33), range(33), range(33), 0])
    return np.repeat(np.interp(grey, NEUTRAL, curve)[:, None], 3, 1)


def white_balance(s, p, scene):
    """Gain per channel. scene is a scene name, or None to assume ordinary daylight."""
    r, b = s['r'], s['b']
    g = np.array([p[f'r_{c}'] * r + p[f'r2_{c}'] * r * abs(r) / 9 + p[f'b_{c}'] * b + p[f'b2_{c}'] * b * abs(b) / 9 for c in 'rgb'])
    if not s['wb'].startswith('auto') and not is_grey(s):  # barely shows in black and white, and guessing it hurt
        warm, tint = (1e4 / s['kelvin'], 0.) if s['wb'] == 'kelvin' else (p['wb_' + s['wb']], p['tint_' + s['wb']])
        scenes = [scene] if scene else SCENES
        d = warm - np.mean([p[f'T_{q}'] for q in scenes])
        g = g + np.array([-p['k_r'] * d, p['k_g'] * d + tint - np.mean([p[f't_{q}'] for q in scenes]), -p['k_b'] * d])
    return np.exp(g)


def render(x, s, params, scene=None):
    """x: encoded Provia colours (n, 3). Returns encoded colours for recipe settings s."""
    p = dict(zip(NAMES, params))
    light = np.maximum(decode(np.interp(x, TONE, GRID)), 1e-6) * white_balance(s, p, scene)
    L, a, b = lab(decode(simulate(s['sim'], np.clip(np.interp(encode(light), GRID, TONE), 0, 1), p))).T
    chroma, grey = np.hypot(a, b), is_grey(s)
    if not grey:
        angle, strength = np.arctan2(b, a), 1 + p['col'] * s['col']
        hue = np.degrees(angle) % 360
        if s['cce'] != 'off':
            strong = s['cce'] == 'strong'
            by_light = np.interp(L, [7, 22, 37, 52, 65], [3.5, 4.7, 4.7, .3, 0] if strong else [1.3, .8, .8, 0, 0])
            by_hue = np.interp(hue, [0, 30, 60, 95, 140, 190, 230, 300, 340, 360], [1.1, .9, .8, 2., .9, .5, 0, .1, .6, 1.1])
            L = L - p['cce_s' if strong else 'cce_w'] * by_light * ramp(10, 40, chroma) * by_hue
            by_hue = p['cce_sat'] + p['cce_sat_cos'] * np.cos(angle) + p['cce_sat_sin'] * np.sin(angle)
            strength = strength * (1 + (1 if strong else .5) * (by_hue + p['cce_sat_light'] * (L - 50) / 50) * ramp(3, 30, chroma))
        if s['fxb'] != 'off':
            strong = s['fxb'] == 'strong'
            by_chroma = np.interp(chroma, [5, 17, 32, 50, 68], np.array([0, 2.7, 8.1, 19.8, 25.7]) * (1 if strong else .5))
            blue = ramp(215, 245, hue) * (1 - ramp(300, 325, hue))
            L = L - p['fxb_s' if strong else 'fxb_w'] * by_chroma * blue * ramp(0, 25, L)
        strength = strength * (1 + p['hl_sat+' if s['hl'] > 0 else 'hl_sat-'] * s['hl'] * L / 60
                               + p['sh_sat+' if s['sh'] > 0 else 'sh_sat-'] * s['sh'] * (1 - L / 100) * 1.5)
        a, b = a * strength, b * strength
    L = (L + p['hl+' if s['hl'] > 0 else 'hl-'] * tone_shift(HIGHLIGHT, L, s['hl'])
         + p['sh+' if s['sh'] > 0 else 'sh-'] * tone_shift(SHADOW, L, s['sh']))
    L = L + s['clarity'] * (p['cl_hi'] * np.interp(L, [50, 75, 100], [0, 1, 0]) + p['cl_lo'] * np.interp(L, [0, 25, 50], [0, 1, 0]))
    if grey:
        toning = ramp(0, 20, L) * (1 - ramp(90, 100, L))
        a, b = a + p['green'] * s['green'] * toning, b + p['warm'] * s['warm'] * toning
    return from_lab(np.stack([L, a, b], -1))


def flat_points(recipes, n=60):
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


def tune(recipes, points, settings, rounds=14):
    def error(params):
        parts = []
        for r in recipes:
            for s in SCENES:
                goal = points[s][1][r]
                d = lab(decode(render(points[s][0], settings[r], params, s))) - goal
                parts.append((d / (1 + .03 * np.hypot(*goal[:, 1:].T))[:, None]).ravel())
        d = np.concatenate(parts)
        soft = np.sign(d) * 2 * np.sqrt(2 * (np.sqrt(1 + (d / 2) ** 2) - 1))  # a few odd colours can't steer the fit
        return np.concatenate([soft, (params - P0) * STIFF])
    return least_squares(error, P0, max_nfev=rounds).x
