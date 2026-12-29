"""Builds the website in a folder: the app, a page for every look, and the files search engines and AI tools read.

python make_pages.py [folder]"""
import json
import re
import shutil
import sys
from html import escape
from pathlib import Path

APP = Path(__file__).parent / 'app'
SITE = 'https://simroll.andrewsam.xyz/'
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'site')
shutil.copytree(APP, OUT, dirs_exist_ok=True)  # follows the links to filters and samples
REPO = 'https://github.com/asamgx/simroll'
looks = json.loads((APP / 'data.js').read_text()[len('window.DATA='):].rstrip(';\n'))['looks']
films, recipes = [l for l in looks if l.get('film')], [l for l in looks if not l.get('film')]
names = {l['id']: l['name'] for l in films}
average = lambda rows, key='match': f'{sum(l[key] for l in rows) / len(rows):.1f}%'
scored = [l for l in films if l.get('match')]
tested = [l for l in recipes if l.get('match')]
FILM, RECIPE, PASTED = average(scored), average(tested), average(tested, 'converter')


def score(l):
    return 'Starting point' if l['id'] == 'provia' else f"{l['match']}%" if l.get('match') else 'Not tested' if l.get('untested') else 'Estimated'


FAQ = [
    ('What is Simroll?', f'Simroll is a free web app that recreates {len(films)} Fujifilm film simulations and {len(recipes)} film simulation recipes as filters for any photo. It is open source and runs in the browser, so photos are never uploaded.'),
    ('How do I use a Fujifilm recipe in Lightroom?', 'Open the look in Simroll, tap Get filter and choose Lightroom. You get an .xmp colour profile, plus a preset for grain and clarity when the look has them. Import both in Lightroom on your phone or computer.'),
    ('How do I use a film simulation in Snapseed?', 'Open the look, tap Get filter and choose Snapseed. You get a .cube file that you import under Manage Looks in Snapseed 4.2 or later. It holds colour only, without grain or clarity.'),
    ('How close are the filters to a real camera?', f'Compared with real Fujifilm camera JPEGs, the film simulations match {FILM} of the picture and the recipes {RECIPE} on average. Match is the share of the picture where the colour difference is hard to see (CIEDE2000 below 2). These scores start from a Fujifilm photo in Provia. Phone photos start from different colours, so they differ more.'),
    ('Can I use a recipe that is not in the list?', f'Yes. Paste its settings as text and Simroll makes a filter from them. This is less exact, with an average match of {PASTED}, and about 3 points less on new photos. If the settings match a recipe in the list, you get that recipe’s own, more exact filter.'),
    ('Can I make my own Fujifilm recipe?', f'Yes. The playground at {SITE}playground has the same settings as the camera, from film simulation and white balance shift to highlight, shadow, Color Chrome and grain, and shows the result on your photo as you change them. You can start from zero or from any recipe, copy the settings to your camera, share a link, or get the filter for Lightroom and Snapseed.'),
    ('Does it work with RAW and HEIC photos?', 'Yes. It opens JPEG and most RAW files, including DNG and RAF. HEIC works in Safari. Photos are saved as full-size JPEGs.'),
    ('Is Simroll made by Fujifilm?', 'No. Simroll is not made or approved by Fujifilm, Adobe, Google or any film maker. Their names are used only to describe the looks.'),
]

link = lambda l: f'<a href="./{l["id"]}">{escape(l["name"])}</a>'
by = lambda l: 'Unknown' if not l['by'] else f'<a href="{escape(l["url"])}">{escape(l["by"])}</a>' if l.get('url') else escape(l['by'])
row = lambda *cells: '<tr>' + ''.join(f'<td>{c}</td>' for c in cells) + '</tr>'
head = lambda *cells: '<thead><tr>' + ''.join(f'<th scope="col">{c}</th>' for c in cells) + '</tr></thead>'
title = f'{len(films)} Fujifilm film simulations and {len(recipes)} recipes for any photo'
about = f'Every film simulation and recipe in Simroll, with its creator and how closely it matches a real Fujifilm camera. Free for Lightroom and Snapseed.'
structured = json.dumps({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FAQ]}, ensure_ascii=False).replace('</', '<\\/')

(OUT / 'looks.html').write_text(f'''<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | Simroll</title>
<meta name="description" content="{about}">
<link rel="canonical" href="{SITE}looks.html">
<meta property="og:type" content="website">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{about}">
<meta property="og:url" content="{SITE}looks.html">
<meta property="og:image" content="{SITE}examples.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<script type="application/ld+json">{structured}</script>
<style>
@font-face{{font-family:Anybody;src:url(fonts/anybody.woff2) format('woff2');font-weight:400 900;font-stretch:50% 150%;font-display:swap}}
*{{box-sizing:border-box}}body{{margin:0 auto;padding:20px 16px 60px;max-width:820px;background:#e9e9e9;color:#15142e;font:500 16px/1.5 Anybody,system-ui,sans-serif;font-stretch:88%}}
h1{{font-size:30px;line-height:1.15;font-weight:850;margin:28px 0 12px}}h2{{font-size:21px;margin:36px 0 8px}}h3{{font-size:16px;margin:20px 0 2px}}p{{margin:0 0 12px;max-width:68ch}}a{{color:inherit}}
img{{display:block;width:100%;height:auto;margin:20px 0}}.go{{display:inline-block;background:#15142e;color:#fff;padding:10px 16px;text-decoration:none;font-weight:700}}
table{{width:100%;border-collapse:collapse;font-size:15px}}th,td{{text-align:left;vertical-align:top;padding:8px 10px 8px 0;border-bottom:1px solid #15142e33}}td:last-child,th:last-child{{padding-right:0;text-align:right;white-space:nowrap}}
</style>
<body>
<p><a href="./">Simroll</a></p>
<main>
<h1>{title}</h1>
<p>Try any of these looks on your own photo in the browser, save the result, or download it as a filter for Lightroom or Snapseed. It is free, and your photos never leave your device.</p>
<p><a class="go" href="./">Open the app</a> <a class="go" href="./playground">Create a recipe</a></p>
<img src="examples.jpg" width="1200" height="798" alt="One desert photo in six strips: original, Classic Chrome, Velvia, Classic Neg., Nostalgic Neg. and Acros + G">
<h2>Film simulations</h2>
<table>{head('Look', 'Match')}<tbody>{''.join(row(link(l), score(l)) for l in films)}</tbody></table>
<h2>Recipes</h2>
<p>Recipes are camera settings that people build on top of a film simulation. Each name in the second column links to the creator’s own page where there is one.</p>
<table>{head('Recipe', 'By', 'Built on', 'Match')}<tbody>{''.join(row(link(l), by(l), escape(names[l['sim']]), score(l)) for l in recipes)}</tbody></table>
<h2>Questions</h2>
{''.join(f'<h3>{escape(q)}</h3><p>{escape(a)}</p>' for q, a in FAQ)}
<p>The code and every score are <a href="{REPO}">on GitHub</a>. The filters are free for non-commercial use (CC BY-NC-SA 4.0).</p>
</main>
</html>
''')

(OUT / 'llms.txt').write_text(f'''# Simroll

> {FAQ[0][1]}

- App: {SITE}
- All looks, creators and scores: {SITE}looks.html
- Recipe playground: {SITE}playground
- Source code and method: {REPO}
- Licence: code MIT, filters CC BY-NC-SA 4.0 (non-commercial)

## Questions

''' + '\n\n'.join(f'### {q}\n\n{a}' for q, a in FAQ[1:]) + '\n\n## Film simulations\n\n' + '\n'.join(f"- [{l['name']}]({SITE}{l['id']}): {score(l)}" for l in films)
    + '\n\n## Recipes\n\n' + '\n'.join(f"- [{l['name']}]({SITE}{l['id']}): by {l['by'] or 'an unknown creator'}, built on {names[l['sim']]}, {score(l) + ' match' if l['match'] else 'not camera-tested'}" for l in recipes) + '\n')
(OUT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n')
urls = ''.join(f'<url><loc>{SITE}{v}</loc></url>\n' for v in ['', 'looks.html', 'playground'] + [l['id'] for l in looks])
(OUT / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')
(OUT / '404.html').write_text(f'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found | Simroll</title>
<style>body{{margin:0 auto;padding:60px 20px;max-width:520px;background:#e9e9e9;color:#15142e;font:500 17px/1.5 system-ui,sans-serif}}a{{color:inherit}}</style>
<h1>There is no look at this address</h1><p><a href="{SITE}">Open the app</a> or <a href="{SITE}looks.html">see every look</a>.</p></html>
''')

# One page for each look. It is the app itself, opened on that look, with its own title, description, preview picture and facts
word = lambda v: (v[0].upper() + v[1:]).replace('-', ' ')
sign = lambda v: f'+{float(v):g}' if float(v) > 0 else f'−{-float(v):g}' if float(v) < 0 else '0'


def settings(l):
    s, (amount, *size) = l['s'], l['s']['grain'].split('-')
    rows = [('Film simulation', names[s['sim']]), ('Grain', word(amount) + (f', {size[0]}' if size else '')), ('Color Chrome Effect', word(s['cce'])), ('Color Chrome FX Blue', word(s['fxb'])),
            ('White balance', f"{s['kelvin']:g} K" if s['wb'] == 'kelvin' else word(s['wb'])), ('White balance shift', f"{sign(s['r'])} red, {sign(s['b'])} blue"),
            s.get('dr') and ('Dynamic range', 'Auto' if s['dr'] == 'auto' else f"DR{s['dr']}"), ('Highlight', sign(s['hl'])), ('Shadow', sign(s['sh'])), not l['bw'] and ('Color', sign(s['col'])),
            ('Sharpness', sign(s['sharp'])), s.get('nr') is not None and ('Noise reduction', sign(s['nr'])), ('Clarity', sign(s['clarity']))]
    return [r for r in rows if r]


home = (OUT / 'index.html').read_text()
data = json.loads((APP / 'data.js').read_text()[len('window.DATA='):])


def swap(text, pattern, new):
    text, n = re.subn(pattern, lambda _: new, text, count=1, flags=re.S)
    assert n == 1, 'index.html changed: ' + pattern
    return text


def unscored(l):
    """What the camera photos lack, so the score can't cover it."""
    s = l.get('s') or {}
    if s.get('warm') or s.get('green'):
        return ' Its tint is added from X-T4 measurements and is not part of the score.'
    if s and not l['bw'] and s['wb'] not in ('auto', 'daylight'):
        return ' Its white balance is added from X-T4 measurements for a daylight photo and is not part of the score.'
    return ''


def describe(page, i, title, name, summary, alt):
    """Its own title, description, address and preview picture."""
    page = swap(page, '<title>.*?</title>', f'<title>{escape(title)}</title>')
    for key in ('name="description"', 'property="og:description"'):
        page = swap(page, f'<meta {key} content=".*?">', f'<meta {key} content="{escape(summary)}">')
    page = swap(page, '<link rel="canonical" href=".*?">', f'<link rel="canonical" href="{SITE}{i}">')
    for key, value in (('title', escape(name)), ('url', SITE + i), ('image', f'{SITE}share/{i}.jpg'), ('image:width', 1200), ('image:height', 630), ('image:alt', escape(alt))):
        page = swap(page, f'<meta property="og:{key}" content=".*?">', f'<meta property="og:{key}" content="{value}">')
    return swap(page, '<script type="application/ld\\+json">.*?</script>', '<script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@type': 'WebPage', 'name': name, 'description': summary, 'url': SITE + i, 'primaryImageOfPage': f'{SITE}share/{i}.jpg', 'isPartOf': {'@type': 'WebSite', 'name': 'Simroll', 'url': SITE}}, ensure_ascii=False).replace('</', '<\\/') + '</script>')


PLAIN = '<noscript><style>body{display:block!important;overflow:auto!important;height:auto!important}body>:not(#text,noscript){display:none!important}#text{display:block!important;max-width:680px;margin:auto;padding:20px}#text img{width:100%;height:auto}</style></noscript>\n'
for l in looks:
    film, name, i = l.get('film'), l['name'], l['id']
    kind = 'film simulation' if film else 'recipe'
    full = name if name.endswith('recipe') else f'{name} {kind}'
    head_title = f"{name.removesuffix(' recipe')} Fujifilm {kind} | Simroll"
    if film:
        lead = f"{name} is a Fujifilm film simulation. {l['about']}"
    else:
        lead = f"{name} is a Fujifilm {kind}{' by ' + l['by'] if l['by'] else ''}, built on {names[l['sim']]}."
        if l['tags']:
            lead += f" It suits {' and '.join({'daylight': 'daylight', 'portrait': 'portraits', 'night': 'night', 'indoor': 'indoor light'}[t] for t in l['tags'])}."
    summary = f'{lead} Try it on your own photo, or get it as a filter for Lightroom and Snapseed.'
    closeness = '' if i == 'provia' else '<p>This one is an estimate. There are no camera photos to check it against yet.</p>' if l.get('estimated') else '<p>This one is made from the recipe’s settings alone. There are no camera photos to check it against yet.</p>' if l.get('untested') else f"<p>It matches a real Fujifilm camera JPEG by {l['match']}%. That is the share of the test photo where the colour difference is hard to see.{unscored(l)}</p>"
    others = [o for o in looks if o is not l and (o.get('film') if film else l['by'] and o.get('by') == l['by'] or o['sim'] == l['sim'] and not o.get('film'))][:8]
    credit = '' if film else (f'<p>{escape(l["by"])} created this recipe. <a href="{escape(l["url"])}">See the original</a>.</p>' if l['by'] else '<p>' + (f'We found this recipe under the name “{escape(l["aka"])}”. ' if l.get('aka') else '') + 'We don’t know who created it.</p>') + '<h2>Settings for a Fujifilm camera</h2><dl>' + ''.join(f'<dt>{a}</dt><dd>{b}</dd>' for a, b in settings(l)) + '</dl>'
    text = f'''<main id="text"><h1>{escape(full)}</h1><p>{escape(lead)}</p><img src="share/{i}.jpg" width="1200" height="630" loading="lazy" alt="A photo before and after {escape(name)}">{credit}{closeness}
<h2>Use it in Lightroom or Snapseed</h2><p>Tap Get filter. Lightroom gets an .xmp colour profile{', plus a preset for grain and clarity' if not film and (l['grain'] != 'off' or l['clarity']) else ''}. Snapseed gets a .cube look, which holds colour only.</p>
<h2>More looks</h2><ul>{''.join(f'<li>{link(o)}</li>' for o in others)}<li><a href="./looks.html">Every look</a></li></ul></main>'''
    picture = 2 if 'night' in l.get('tags', []) else 0
    size = {0: (1800, 1198), 2: (1350, 1800)}[picture]
    page = describe(swap(home, '<html lang="en">', f'<html lang="en" data-look="{i}" data-photo="{picture}">'), i, head_title, full, summary, f'A photo before and after {name}')
    page = swap(page, '<link rel="preload" href="samples/desert.jpg" as="image">', f'<link rel="preload" href="{data["samples"][picture]}" as="image">\n<link rel="preload" href="filters/{i}.bin" as="fetch" crossorigin>' if i != 'provia' else f'<link rel="preload" href="{data["samples"][picture]}" as="image">')
    if picture:
        page = swap(page, r'<img id="blur".*?>', f'<img id="blur" width="{size[0]}" height="{size[1]}" alt="" src="{data["blurs"][picture]}">')
    page = swap(page, '<noscript>.*?</noscript>', PLAIN + text)
    (OUT / f'{i}.html').write_text(page)
# Looks that were published under another name
for old, new in {'film-35': 'brick-dust'}.items():
    (OUT / f'{old}.html').write_text(f'<!doctype html><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="{SITE}{new}"><meta http-equiv="refresh" content="0;url={new}"><a href="{new}">This look has moved</a>\n')
make = 'Create or tweak a Fujifilm recipe and watch your own photo change. Same settings as the camera. Free, in your browser, with filters for Lightroom and Snapseed.'
page = describe(swap(home, '<html lang="en">', '<html lang="en" data-look="" data-play="">'), 'playground', 'Fujifilm recipe playground | Simroll', 'Fujifilm recipe playground', make, 'A desert photo with the settings of a Fujifilm recipe next to it')
page = swap(page, '<noscript>.*?</noscript>', PLAIN + f'''<main id="text"><h1>Fujifilm recipe playground</h1><p>{make}</p><img src="share/playground.jpg" width="1200" height="630" loading="lazy" alt="">
<h2>Settings you can change</h2><p>Film simulation, grain, Color Chrome Effect, Color Chrome FX Blue, white balance, white balance shift, highlight, shadow, color, black and white toning, and clarity. Dynamic range, sharpness and noise reduction are kept with the recipe for your camera, but don’t change the photo here.</p>
<h2>How close is it?</h2><p>A recipe made from settings alone matches a real Fujifilm camera by {PASTED} on average. A tweaked recipe starts from a filter that was tested against camera photos, so small changes stay closer.</p>
<ul><li><a href="./looks.html">Every film simulation and recipe</a></li></ul></main>''')
(OUT / 'playground.html').write_text(page)
(OUT / 'index.html').write_text(swap(home, '<html lang="en">', '<html lang="en" data-look="">'))
print(len(looks) + 1, 'pages in', OUT)
