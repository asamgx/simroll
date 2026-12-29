"""The recipe maths exists twice: here, where it is tuned and scored, and in app/js/convert.js, where it runs.
This writes what the Python version answers for many settings. check_app.mjs then checks that the app gives the same.
Run it after every change to the converter: python check_app.py && node check_app.mjs"""
import json
from pathlib import Path

import numpy as np

import recipes as R
from engine import render
from paths import WORK

PLAIN = dict(sim='provia', grain='off', cce='off', fxb='off', wb='auto', kelvin=0, r=0, b=0, hl=0, sh=0, col=0, clarity=0, warm=0, green=0)
CASES = [dict(sim=s, **c) for s, c in [
    ('provia', {}), ('velvia', dict(hl=4, sh=-2)), ('velvia', dict(hl=-2, sh=4, col=-4)), ('astia', dict(hl=.5, sh=1.5, col=4)), ('classic-chrome', dict(cce='strong', fxb='strong')),
    ('reala-ace', dict(cce='weak', fxb='weak', clarity=5)), ('eterna', dict(r=9, b=-9)), ('classic-neg', dict(r=-9, b=9, clarity=-5)), ('provia', dict(wb='kelvin', kelvin=2500)),
    ('nostalgic-neg', dict(wb='kelvin', kelvin=10000)), ('pro-neg-hi', dict(wb='shade')), ('pro-neg-std', dict(wb='fluorescent-1')), ('provia', dict(wb='fluorescent-2')), ('astia', dict(wb='fluorescent-3')),
    ('eterna-bleach', dict(wb='incandescent')), ('acros-g', dict(warm=18, green=-18)), ('monochrome-g', dict(warm=-5, green=5, r=4, hl=2)), ('acros-r', dict(sh=2, clarity=3))]]

fitted = json.loads((WORK / 'recipes.json').read_text())
params, borrowed = np.array(list(fitted['params'].values())), np.array(fitted['borrowed'])
points = np.random.default_rng(1).integers(0, 17, (24, 3))
out = []
for s in [R.SETTINGS[r] for r in R.ALL] + CASES:
    s = {**PLAIN, **s}
    R.SETTINGS['case'] = s
    x = render(points / 16, s, params)
    y = np.clip(x + R.colour_terms(x) @ (R.similarity(['case'], R.ALL) @ borrowed).reshape(15, 3), 0, 1)
    out.append({'settings': {k: s[k] for k in PLAIN}, 'colours': y.round(4).tolist()})
Path(__file__).with_name('app_check.json').write_text(json.dumps({'points': points.tolist(), 'cases': out}, default=float))
print(len(out), 'sets of settings,', len(points), 'colours each')
