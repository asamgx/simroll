# Simroll

Try Fujifilm film simulations and recipes on your own photos, then save the result or take the filter to Lightroom or Snapseed.

**[Open the app](https://asamgx.github.io/simroll/)**

![The app with a desert photo, half original and half edited](docs/app.png)

## What it does

- 20 film simulations and 53 recipes, with before/after, strength and grain
- Paste the settings of any other recipe and get a filter for it
- Opens JPEG, HEIC (in Safari) and RAW photos, and saves a full-size JPEG
- Filter files for Lightroom (`.xmp`) and Snapseed (`.cube`), one at a time, with steps for each app
- Runs in the browser. Photos are never uploaded

## How close is it?

Match is the share of the picture where the colour difference from a real camera JPEG is hard to see (CIEDE2000 below 2).

| | Match | Tested on |
|---|---|---|
| Film simulations | 98.6% | 13 looks, one scene, one camera (X100VI) |
| The same looks, separate handheld shots | 95.3% (86.4% before correcting a change of light) | the same scene |
| Recipes, with clarity | 94.6% | 53 recipes, five scenes, one collection |
| Recipes, colour only (Snapseed) | 92.9% | the same photos |
| Recipes pasted as text | 69.9% | the same recipes, each left out of the tuning |

Scores use photos, or parts of photos, that the filter had not seen. They start from a Fujifilm JPEG in Provia, so results on a
phone JPEG will differ more. Six Acros and Monochrome looks are estimates without a score. Every score is in
[filters/SCORES.md](filters/SCORES.md).

## What is here

| Folder | |
|---|---|
| `app` | The web app: plain HTML, CSS and JavaScript, no build step |
| `filters` | The filters as `.cube` files, their scores, and the tables the app uses |
| `pipeline` | The Python code that makes and scores the filters |
| `samples` | Three public domain photos |

To run it on your computer: `cd app && python3 -m http.server`, then open `http://localhost:8000`.
To pack everything into one HTML file: `python3 make_standalone.py`.

## Help make it better

If you have a Fujifilm camera, sample photos help the most. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Code is open source ([MIT](LICENSE)). Filters are free for non-commercial use ([CC BY-NC-SA 4.0](LICENSE-FILTERS.txt)). That covers everything in
`filters`, `app/data.js` and the tuned numbers in `pipeline/engine.py`. Photos you edit are yours. Other people's work keeps its own licence, listed in
[CREDITS.md](CREDITS.md).

Not made or approved by Fujifilm, Adobe, Google or any film maker. Their names only describe the looks. If something of yours is
here and you want the credit changed or the work removed, open an issue and we will do it.
