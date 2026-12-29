"""Step 7. Gather everything the web app needs into filters/app, and write the scores as a readable page."""
import json
import re
import zlib

import numpy as np

import engine
from colour import D65, TO_XYZ, lattice, read_cube, write_cube
from engine import is_grey
from official import LOOKS
from paths import FILTERS, LAB, WORK
from recipe_photos import read_credits
from recipes import SETTINGS

APP = FILTERS / 'app'


def save_table(name, table):
    """16-bit little endian, blue changing fastest."""
    (np.clip(table, 0, 1) * 65535 + .5).astype('<u2').tofile(APP / f'{name}.bin')


def brief(s):
    return dict(match=s['fair']['match'], mean=s['fair']['mean'], p95=s['fair']['p95'], strict=s['strict']['match'])


def table_row(*cells):
    return '| ' + ' | '.join(str(c) for c in cells) + ' |'


def order(item):
    """Provia, then colour, then black and white. Best match first, estimates last."""
    return item['id'] != 'provia', item['id'].startswith(GREY) or item.get('grey', False), not item['score'], -(item['score'] or {}).get('match', 0)


def mean(values, digits=1):
    return round(float(np.mean(list(values))), digits)


GREY = ('acros', 'mono', 'sepia')


if __name__ == '__main__':
    APP.mkdir(parents=True, exist_ok=True)
    official = json.loads((WORK / 'official.json').read_text())
    fitted, credits = json.loads((WORK / 'recipes.json').read_text()), read_credits()
    tables, tuned = np.load(WORK / 'official.npz'), np.load(WORK / 'recipe-tables.npz')

    looks = [dict(id=k, name=v['name'], base='photo' if LOOKS[k][2] is None else 'abpy', evidence='start' if k == 'provia' else 'one scene',
                  score=v['filter'], raw=v['raw'], handheld=v['handheld'], handheldEven=v['handheld_even']) for k, v in official.items()]
    for k in tables.files:
        if k != 'calibration':
            save_table(k, tables[k])
    for path in sorted((FILTERS / 'estimated').glob('*.cube')):
        table = read_cube(path)
        save_table(path.stem, table)
        name = path.read_text().split('"')[1].replace(' (estimated)', '')
        looks.append(dict(id=path.stem, name=name, base='recipes', evidence='estimated', score=None, raw=None, handheld=None, handheldEven=None))
    save_table('raw-provia', np.load(WORK / 'provia.npy'))  # sensor light to Provia, for RAW photos
    save_table('snapseed-dng-base', read_cube(FILTERS / 'snapseed-dng-base.cube'))

    looks.sort(key=order)
    recipes = []
    for r, s in SETTINGS.items():
        save_table(r, tuned[r])
        recipes.append(dict(id=r, **credits[r], settings=s, evidence='camera-tested', score=brief(fitted['recipe'][r]),
                            colourOnly=brief(fitted['colour_only'][r]), converter=brief(fitted['converter'][r]), converterColour=brief(fitted['converter_colour'][r]), clarity=fitted['clarity'][r],
                            grey=is_grey(s)))
    # Recipes without camera photos: made from their settings alone, like one you paste in. They have no score
    learned = dict(p=fitted['params'], **np.load(WORK / 'engine.npz'))
    for r, v in json.loads((LAB / 'pipeline/more_recipes.json').read_text()).items():
        s = v['settings']
        table = engine.render(lattice(25).reshape(-1, 3), s, learned).reshape(25, 25, 25, 3)
        save_table(r, table)
        write_cube(FILTERS / f'recipes/{r}.cube', engine.render(lattice(33).reshape(-1, 3), s, learned).reshape(33, 33, 33, 3), v['name'])
        recipes.append(dict(id=r, name=v['name'], by=v['by'], url=v['url'], settings=s, evidence='settings', score=None, colourOnly=None, converter=None, converterColour=None, clarity=None, aka=v.get('aka'), grey=is_grey(s)))
    recipes.sort(key=order)
    (APP / 'index.json').write_text(json.dumps(dict(looks=looks, recipes=recipes)))
    # The recipe engine: tables first (packed, 16 bits, blue changing fastest), then its numbers
    parts = [engine.SCENE / 2, engine.PROVIA, learned['film'] + .5, learned['set'] + .5]
    assert all(v.min() >= 0 and v.max() <= 1 for v in parts)
    (APP / 'engine.bin').write_bytes(zlib.compress(b''.join((v * 65535 + .5).astype('<u2').tobytes() for v in parts), 9))
    (APP / 'engine.json').write_text(json.dumps(dict(
        params=fitted['params'], click=learned['click'].round(6).tolist(), react=learned['react'].round(5).tolist(), films=engine.SIMS, sizes=[engine.SCENE.shape[0], engine.PROVIA.shape[0], learned['film'].shape[1]], reach=engine.REACH,
        rgb2xyz=TO_XYZ['srgb'].tolist(), xyz2rgb=np.linalg.inv(TO_XYZ['srgb']).tolist(), white=D65.tolist(),
        sensor=engine.SENSOR.tolist(), unsensor=np.linalg.inv(engine.SENSOR).tolist(),
        highlight=[v.tolist() for v in engine.HIGHLIGHT], shadow=[v.tolist() for v in engine.SHADOW],
        kelvin=[list(engine.KELVIN), list(engine.KELVIN.values())], presets=engine.PRESETS, fluorescent=engine.FLUORESCENT,
        tint=engine.TINT, tintShape=engine.TINT_SHAPE)))

    page = ['# Scores', '',
            'Every score compares a filter with a real Fujifilm camera JPEG it has not seen. **Match** is the share of the photo whose',
            'colour difference is hard to see (CIEDE2000 below 2). **Error** is the average difference, **worst 5%** the 95th percentile.', '',
            '## Official looks', '',
            'One X100VI scene, 40% of it hidden from the fit, so these scores do not show how the looks behave on other scenes or cameras.', '',
            '*Handheld* compares two separate shots of that scene, camera Provia JPEG to camera JPEG. The light changed a little between',
            'them. *Light evened* removes that change, measured from the two RAW files only. *As shot* leaves it in.', '',
            table_row('Look', 'Match', 'Error', 'Worst 5%', 'Handheld, light evened', 'Handheld, as shot'), table_row(*['---'] * 6)]
    for v in (official[k['id']] for k in looks if k['id'] in official):
        if v['filter']:
            page.append(table_row(v['name'], f"{v['filter']['match']}%", v['filter']['mean'], v['filter']['p95'], f"{v['handheld_even']['match']}%",
                                  f"{v['handheld']['match']}%"))
    done = [v for v in official.values() if v['filter']]
    page += [table_row('**Average**', f"**{mean(v['filter']['match'] for v in done)}%**", mean((v['filter']['mean'] for v in done), 2),
                       mean((v['filter']['p95'] for v in done), 2), f"**{mean(v['handheld_even']['match'] for v in done)}%**",
                       f"{mean(v['handheld']['match'] for v in done)}%"), '',
             'Acros, Monochrome and their Ye and R versions are estimated from X-T4 example photos and have no score of their own.', '',
             '## Recipes', '',
             'Five scenes from a real camera. *Filter* is scored on a scene left out of its fit. *Converter* uses the settings alone and is',
             'scored on recipes left out of its learning, which is what to expect for a recipe you paste in. On photos it has not learned from',
             'either, expect about 3 points less. *Colour only* leaves out clarity, as in Snapseed.', '',
             'The camera photos were made without the Kelvin or preset white balance of a recipe, and without its black and white tint. So the',
             'scores leave those out. The filters add them, from measurements on an X-T4.', '',
             table_row('Recipe', 'Filter', 'Filter, colour only', 'Converter', 'Converter, colour only'), table_row(*['---'] * 5)]
    tested = [r for r in recipes if r['score']]
    for r in tested:
        page.append(table_row(r['name'], f"{r['score']['match']}%", f"{r['colourOnly']['match']}%", f"{r['converter']['match']}%", f"{r['converterColour']['match']}%"))
    page.append(table_row('**Average**', *[f"**{mean(r[k]['match'] for r in tested)}%**" for k in ('score', 'colourOnly', 'converter', 'converterColour')]))
    page += ['', re.sub(', (?=[^,]*$)', ' and ', ', '.join(r['name'] for r in recipes if not r['score'])) + ' are made from their settings alone. There are no camera photos to score them with yet.']
    (FILTERS / 'SCORES.md').write_text('\n'.join(page) + '\n')
    print(page[-3])
