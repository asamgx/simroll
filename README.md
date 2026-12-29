<p align="center">
  <a href="https://simroll.andrewsam.xyz"><img src="docs/banner.png" alt="Simroll: the Fuji look, free on your phone"></a>
</p>

<p align="center">
  <strong><a href="https://simroll.andrewsam.xyz">Open the app</a></strong> &nbsp;|&nbsp;
  <a href="#how-close-is-it">How close is it?</a> &nbsp;|&nbsp;
  <a href="#use-the-filters">Use the filters</a> &nbsp;|&nbsp;
  <a href="CONTRIBUTING.md">Help with photos</a> &nbsp;|&nbsp;
  <a href="CREDITS.md">Credits</a>
</p>

Simroll recreates Fujifilm's film simulations, and the recipes people build on them, as filters you can use on any photo. Try them in
the browser, save the result, or take a filter to Lightroom or Snapseed. It is free, and your photos never leave your device.

![A desert photo in its original colours and in Velvia, Classic Chrome, Classic Neg., Nostalgic Neg. and Acros + G](docs/looks-day.jpg)
![An alley at night in its original colours and in the CineStill 800T, Fluorescent Night and Kodak Tri-X 400 recipes](docs/looks-night.jpg)

## What you can do

- **Try 20 film simulations and 56 recipes** with before/after, strength and grain
- **Paste any other recipe** as text and get a filter for it
- **Create or tweak a recipe** in the [playground](https://simroll.andrewsam.xyz/playground), with the same settings as the camera, and watch your photo change
- **Open JPEG and RAW photos**, and HEIC in Safari, then save a full-size JPEG
- **Get the filter** for Lightroom (`.xmp`) or Snapseed (`.cube`), with steps for each app
- **Share a look** with its own link, such as [simroll.andrewsam.xyz/kodak-gold-200](https://simroll.andrewsam.xyz/kodak-gold-200), and star your favourites
- **Back up your own recipes** to a file, or move them to another device

![Three phone screens: choosing a look, getting the filter for Lightroom, and creating a recipe](docs/phone.png)

## Use the filters

The easiest way is **Get filter** in [the app](https://simroll.andrewsam.xyz). It makes the right file and shows the steps.

The `.cube` files are also in [`filters`](filters), for any editor that opens them. They hold colour only, without grain or clarity, and expect a
finished JPEG with ordinary colours, not a RAW photo.

## How close is it?

Each filter is compared with a real Fujifilm camera JPEG of the same scene. **Match** is the share of the picture where the colour difference
is hard to see (CIEDE2000 below 2).

| | Match | Tested on |
|---|---|---|
| Film simulations | **98.6%** | 13 looks, one scene, one camera (X100VI) |
| The same looks, separate handheld shots | **95.3%** | the same scene (86.4% before correcting a change of light) |
| Recipes, with clarity | **96.5%** | 53 recipes, five scenes, one collection |
| Recipes, colour only (Snapseed) | **94.6%** | the same photos |
| Recipes you paste or create, with clarity | **90.7%** | the same recipes, each left out of the learning |
| Recipes you paste or create, colour only | **88.4%** | the same recipes, each left out of the learning |

Each score uses photos, parts of photos or recipes that were hidden while the filter was made. What they don't tell you:

- They start from a Fujifilm JPEG in Provia. A phone JPEG starts from different colours, so the result will differ more.
- Pasted recipes were scored on recipes the engine had not learned from, but on photos it had. On new photos, expect about 3 points less.
- Six Acros and Monochrome looks are estimates without a score. So are three recipes made from their settings alone.
- Only one test scene is at night, and three recipes come out too dark there.
- In Lightroom, grain strength is matched to the camera from a few test exports. Clarity is only partly matched, because Lightroom's works differently.

Every score is in [filters/SCORES.md](filters/SCORES.md).

## How it works

1. **Film simulations** start from [abpy's camera profiles](https://github.com/abpy/FujifilmCameraProfiles) and are corrected against camera photos. The black and white looks and Sepia are made
   from camera photos or estimated from X-T4 example photos.
2. **Recipes** are fitted to camera photos of the same five scenes before and after each recipe. Colour goes in a 3D table. Clarity and grain are
   measured separately, because a table can't hold them.
3. **Pasted and created recipes** go through a recipe engine that copies the camera’s own steps, learned from those 53 recipes and X-T4 measurements.
   If the settings are the same as a tested recipe, you get that recipe's own filter. A tweaked recipe starts from its camera-tested filter, and moves over to the engine as you change more settings.
4. **RAW photos** are developed to look like Provia first, so the same filters work on them.

## Help make it better

If you have a Fujifilm camera, sample photos help the most: Acros and Monochrome, and anything at night.
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to make a set.

## Run it yourself

```
cd app && python3 -m http.server
```

Then open `http://localhost:8000`. The app needs no build step. `python3 make_pages.py site` builds the full website, with a page for every look, and `python3 make_standalone.py` packs everything into one HTML file.

| Folder | |
|---|---|
| `app` | The web app: plain HTML, CSS and JavaScript |
| `filters` | The filters as `.cube` files, their scores, and the tables the app uses |
| `pipeline` | The Python code that makes and scores the filters |
| `samples` | Three public domain photos |

## Licence

Code is open source ([MIT](LICENSE)). Filters are free for non-commercial use ([CC BY-NC-SA 4.0](LICENSE-FILTERS.txt)). That covers everything in
`filters`, `app/data.js`, `app/previews.js` and the tuned numbers in `pipeline/engine.py`. Photos you edit are yours.

Simroll stands on other people's work, listed with thanks in [CREDITS.md](CREDITS.md). Each part keeps its own licence.

Not made or approved by Fujifilm, Adobe, Google or any film maker. Their names only describe the looks. If something of yours is
here and you want the credit changed or the work removed, [open an issue](https://github.com/asamgx/simroll/issues) and we will do it.
