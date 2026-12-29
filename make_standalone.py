"""Packs app/ into one HTML file that works without a server: python make_standalone.py [output]"""
import base64
import json
import re
import sys
import zlib
from pathlib import Path

APP = Path(__file__).parent / 'app'
ORDER = ['art', 'files', 'raw', 'convert', 'play', 'exif', 'info', 'backup', 'darkroom', 'zoom']


def b64(data):
    return base64.b64encode(data).decode()


def script(text, kind=''):
    return f'<script{kind}>' + text.replace('</script', '<\\/script') + '</script>\n'


def imports(text):
    return re.sub(r"^import \{(.+?)\} from '\./(\w+)\.js'$", r'const {\1} = M.\2', text, flags=re.M)


def module(name):
    """A module turned into a function that returns its exports."""
    text = imports((APP / f'js/{name}.js').read_text())
    names = re.findall(r'^export (?:async )?(?:function|const) (\w+)', text, re.M)
    for group in re.findall(r'^export \{(.+?)\}', text, re.M):
        names += [n.strip() for n in group.split(',')]
    text = re.sub(r'^export \{.+?\}\n', '', text, flags=re.M)
    text = re.sub(r'^export ', '', text, flags=re.M)
    return f'M.{name} = (() => {{\n{text}\nreturn {{ {", ".join(names)} }}\n}})()\n'


def worker():
    """The RAW reader as a classic script: browsers refuse module workers in a page opened from disk."""
    text = (APP / 'raw/worker.js').read_text()
    text, n = re.subn(r'new URL\("libraw\.wasm",import\.meta\.url\)\.href',
                      lambda _: '"data:application/wasm;base64,' + b64((APP / 'raw/libraw.wasm').read_bytes()) + '"', text)
    assert n == 1, 'worker.js changed: the address of libraw.wasm was not found'
    return b64(text.replace('import.meta.url', 'self.location.href').encode())


if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else 'simroll.html')
    data = json.loads((APP / 'data.js').read_text()[len('window.DATA='):])
    data['samples'] = ['data:image/jpeg;base64,' + b64((APP / s).read_bytes()) for s in data['samples']]
    data['thumbs'] = ['data:image/jpeg;base64,' + b64((APP / s).read_bytes()) for s in data['thumbs']]
    luts = (APP / 'previews.js').read_text()
    bins = {f.stem: b64(f.read_bytes() if f.stem == 'engine' else zlib.compress(f.read_bytes(), 9)) for f in sorted((APP / 'filters').glob('*.bin'))}
    converter = json.loads((APP / 'filters/engine.json').read_text())
    css = (APP / 'style.css').read_text().replace('fonts/anybody.woff2', 'data:font/woff2;base64,' + b64((APP / 'fonts/anybody.woff2').read_bytes()))
    html = re.sub(r'<!-- Load together.*?<!-- end -->\n', '', (APP / 'index.html').read_text(), flags=re.S)
    for old, new in [
        ('href="icon.svg"', 'href="data:image/svg+xml;base64,' + b64((APP / 'icon.svg').read_bytes()) + '"'),
        ('<link rel="stylesheet" href="style.css">', f'<style>{css}</style>'),
        ('<script src="data.js"></script>', script(luts + ';window.DATA=' + json.dumps(data) + ';window.BINS=' + json.dumps(bins) + ';window.CONVERTER=' + json.dumps(converter)
                                                   + f';window.RAWFILES={{worker:URL.createObjectURL(new Blob([Uint8Array.from(atob("{worker()}"),c=>c.charCodeAt(0))],{{type:"text/javascript"}}))}}')),
        ('<script src="js/paint.js"></script>', script((APP / 'js/paint.js').read_text())),
        ('<script type="module" src="js/app.js"></script>', script('const M = {}\n' + ''.join(map(module, ORDER)) + imports((APP / 'js/app.js').read_text()), ' type="module"')),
    ]:
        assert html.count(old) == 1, old
        html = html.replace(old, new)
    out.write_text(html)
    print(out, f'{out.stat().st_size / 1e6:.1f} MB')
