# Rebuilding the filters

The finished filters are in `../filters`. You only need this folder to rebuild or check them.

The photos and LUTs they are made from belong to other people and are not included. Put them in `../sources`, or point
`LAB_SOURCES` at them:

| Folder | What | From |
|---|---|---|
| `abpy-luts` | Film simulation LUTs, CC BY-NC-SA 4.0 | github.com/abpy/FujifilmCameraProfiles |
| `x100vi` | One scene in 14 film simulations, RAF and JPEG | shared by coromi3y in LightCraft issue 380 |
| `fuji-recipes-camera` | Five scenes in 53 recipes | github.com/pratik2358/fuji-recipes |

`learn.py` also uses `x-t4.npz` in the work folder when it is there: colour pairs of one setting at a time, taken from Thomas Hammoudi's
X-T4 example photos. Those photos are not free to share, so the file is not included. Without it the engine still learns, a little less well.

Then run these in order. Python 3.12 with numpy, scipy, pillow, rawpy and jax.

```
python photos.py          # line up RAWs and JPEGs
python official.py        # official looks and their scores
python recipe_photos.py   # shrink the recipe photos
python recipes.py         # learns the recipe engine (learn.py), makes the recipe filters and scores both (a few minutes)
python snapseed.py        # table for DNGs in Snapseed
python export.py          # files for the web app, SCORES.md
python app_data.py        # list of looks and small previews for the web app
python check_app.py       # what the engine answers for 71 sets of settings
node check_app.mjs        # checks that the app's own copy of the engine gives the same
```

Recipes without camera photos are in `more_recipes.json`. `export.py` makes their filters from the settings alone, and they get no score.
