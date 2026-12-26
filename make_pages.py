"""Writes the pages search engines and AI tools read, from app/data.js: python make_pages.py"""
import json
from html import escape
from pathlib import Path

APP = Path(__file__).parent / 'app'
SITE = 'https://simroll.andrewsam.xyz/'
REPO = 'https://github.com/asamgx/simroll'
looks = json.loads((APP / 'data.js').read_text()[len('window.DATA='):].rstrip(';\n'))['looks']
films, recipes = [l for l in looks if l.get('film')], [l for l in looks if not l.get('film')]
names = {l['id']: l['name'] for l in films}
average = lambda rows, key='match': f'{sum(l[key] for l in rows) / len(rows):.1f}%'
scored = [l for l in films if l.get('match')]
FILM, RECIPE, PASTED = average(scored), average(recipes), average(recipes, 'converter')


def score(l):
    return 'Starting point' if l['id'] == 'provia' else f"{l['match']}%" if l.get('match') else 'Estimated'


FAQ = [
    ('What is Simroll?', f'Simroll is a free web app that recreates {len(films)} Fujifilm film simulations and {len(recipes)} film simulation recipes as filters for any photo. It is open source and runs in the browser, so photos are never uploaded.'),
    ('How do I use a Fujifilm recipe in Lightroom?', 'Open the look in Simroll, tap Get filter and choose Lightroom. You get an .xmp colour profile, plus a preset for grain and clarity when the look has them. Import both in Lightroom on your phone or computer.'),
    ('How do I use a film simulation in Snapseed?', 'Open the look, tap Get filter and choose Snapseed. You get a .cube file that you import under Manage Looks in Snapseed 4.2 or later. It holds colour only, without grain or clarity.'),
    ('How close are the filters to a real camera?', f'Compared with real Fujifilm camera JPEGs, the film simulations match {FILM} of the picture and the recipes {RECIPE} on average. Match is the share of the picture where the colour difference is hard to see (CIEDE2000 below 2). These scores start from a Fujifilm photo in Provia. Phone photos start from different colours, so they differ more.'),
    ('Can I use a recipe that is not in the list?', f'Yes. Paste its settings as text and Simroll makes a filter from them. This is less exact, with an average match of {PASTED}.'),
    ('Does it work with RAW and HEIC photos?', 'Yes. It opens JPEG and most RAW files, including DNG and RAF. HEIC works in Safari. Photos are saved as full-size JPEGs.'),
    ('Is Simroll made by Fujifilm?', 'No. Simroll is not made or approved by Fujifilm, Adobe, Google or any film maker. Their names are used only to describe the looks.'),
]

link = lambda l: f'<a href="./#{l["id"]}">{escape(l["name"])}</a>'
by = lambda l: f'<a href="{escape(l["url"])}">{escape(l["by"])}</a>' if l.get('url') else escape(l['by'])
row = lambda *cells: '<tr>' + ''.join(f'<td>{c}</td>' for c in cells) + '</tr>'
head = lambda *cells: '<thead><tr>' + ''.join(f'<th scope="col">{c}</th>' for c in cells) + '</tr></thead>'
title = f'{len(films)} Fujifilm film simulations and {len(recipes)} recipes for any photo'
about = f'Every film simulation and recipe in Simroll, with its creator and how closely it matches a real Fujifilm camera. Free for Lightroom and Snapseed.'
structured = json.dumps({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FAQ]}, ensure_ascii=False).replace('</', '<\\/')

(APP / 'looks.html').write_text(f'''<!doctype html>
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
<p><a class="go" href="./">Open the app</a></p>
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

(APP / 'llms.txt').write_text(f'''# Simroll

> {FAQ[0][1]}

- App: {SITE}
- All looks, creators and scores: {SITE}looks.html
- Source code and method: {REPO}
- Licence: code MIT, filters CC BY-NC-SA 4.0 (non-commercial)

## Questions

''' + '\n\n'.join(f'### {q}\n\n{a}' for q, a in FAQ[1:]) + '\n\n## Film simulations\n\n' + '\n'.join(f"- [{l['name']}]({SITE}#{l['id']}): {score(l)}" for l in films)
    + '\n\n## Recipes\n\n' + '\n'.join(f"- [{l['name']}]({SITE}#{l['id']}): by {l['by']}, built on {names[l['sim']]}, {score(l)} match" for l in recipes) + '\n')
(APP / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n')
(APP / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>{SITE}</loc></url>\n<url><loc>{SITE}looks.html</loc></url>\n</urlset>\n')
