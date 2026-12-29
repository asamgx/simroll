"""Step 7. The list of looks for the web app, app/data.js, and a small table of each for instant previews, app/previews.js."""
import base64
import io
import json

import numpy as np
from PIL import Image, ImageFilter

from colour import lattice, lookup
from paths import FILTERS, LAB

APP = FILTERS / 'app'
NAMES = {'eterna-bleach': 'Bleach Bypass', 'reala-ace-cn': 'Reala Ace recipe'}
GREY = ('acros', 'mono', 'sepia')


def small(key, steps=9):
    grid = lattice(steps)
    if key != 'provia':
        t = np.fromfile(APP / f'{key}.bin', '<u2') / 65535
        n = round((len(t) / 3) ** (1 / 3))
        grid = lookup(t.reshape(n, n, n, 3), grid)
    return (np.clip(grid, 0, 1).transpose(2, 1, 0, 3) * 255 + .5).astype(np.uint8)


def blurred(path):
    """A tiny, blurred copy, shown while the real picture loads."""
    picture, out = Image.open(LAB / path).convert('RGB'), io.BytesIO()
    picture = picture.filter(ImageFilter.GaussianBlur(picture.width / 22))
    picture.resize((48, round(48 * picture.height / picture.width)), Image.LANCZOS).save(out, 'JPEG', quality=70)
    return 'data:image/jpeg;base64,' + base64.b64encode(out.getvalue()).decode()


if __name__ == '__main__':
    index, tags = json.loads((APP / 'index.json').read_text()), json.loads((LAB / 'pipeline/tags.json').read_text())
    looks = [dict(id=v['id'], name=NAMES.get(v['id'], v['name']), film=True, sim=v['id'], bw=v['id'].startswith(GREY), base=v['base'],
                  match=(v['score'] or {}).get('match'), handheld=(v['handheldEven'] or {}).get('match'),
                  estimated=v['evidence'] == 'estimated') for v in index['looks']]
    for r in index['recipes']:
        s = r['settings']
        looks.append(dict(id=r['id'], name=NAMES.get(r['id'], r['name']), by=r['by'], url=r['url'], sim=s['sim'], grain=s['grain'],
                          clarity=s['clarity'], s=s, bw=s['sim'].startswith(GREY), match=(r['score'] or {}).get('match'), colour=(r['colourOnly'] or {}).get('match'),
                          converter=(r['converter'] or {}).get('match'), converterColour=(r['converterColour'] or {}).get('match'), tags=tags.get(r['id'], []), cl=np.round(r['clarity'], 4).ravel().tolist() if r['clarity'] else None, untested=not r['score'], **({'aka': r['aka']} if r.get('aka') else {})))
    # For pasted recipes: the average clarity weights for one step of the camera's setting
    c, w = (np.array([v(r) for r in index['recipes'] if r['clarity']]) for v in (lambda r: r['settings']['clarity'], lambda r: np.ravel(r['clarity'])))
    boxes = json.loads((LAB / 'pipeline/boxes.json').read_text())  # colours of each film box, kept the same when a filter changes
    about = json.loads((LAB / 'pipeline/about.json').read_text())
    for v in looks:
        if v['id'] in about and v.get('film'):
            v['about'] = about[v['id']]
        v['box'] = boxes[v['id']]
        grey = small(v['id'], 3)[1, 1, 1].astype(int)
        v['warm'] = int(grey[0] - grey[2])
    previews = {v['id']: base64.b64encode(small(v['id']).tobytes()).decode() for v in looks}
    (LAB / 'app/previews.js').write_text('window.LUTS=' + json.dumps(previews, separators=(',', ':')))
    first = next(v for v in looks if v['id'] == 'classic-chrome')
    first['lut'] = previews[first['id']]  # shown when the app opens, before the other previews have arrived
    data = dict(looks=looks, clarity=np.round(c @ w / (c @ c), 5).tolist(), names=['Desert', 'Yellow houses', 'Osaka alley'],
                samples=['samples/desert.jpg', 'samples/yellow-houses.jpg', 'samples/osaka-alley.jpg'],
                thumbs=['samples/small/desert.jpg', 'samples/small/yellow-houses.jpg', 'samples/small/osaka-alley.jpg'])
    data['blurs'] = [blurred(v) for v in data['thumbs']]
    (LAB / 'app/data.js').write_text('window.DATA=' + json.dumps(data, separators=(',', ':')))
    print(len(looks), 'looks')
