# Rebuilding the filters

The finished filters are in `../filters`. You only need this folder to rebuild or check them.

The photos and LUTs they are made from belong to other people and are not included. Put them in `../sources`, or point
`LAB_SOURCES` at them:

| Folder | What | From |
|---|---|---|
| `abpy-luts` | Film simulation LUTs, CC BY-NC-SA 4.0 | github.com/abpy/FujifilmCameraProfiles |
| `x100vi` | One scene in 14 film simulations, RAF and JPEG | shared by coromi3y in LightCraft issue 380 |
| `fuji-recipes-camera` | Five scenes in 53 recipes | github.com/pratik2358/fuji-recipes |

Then run these in order. Python 3.12 with numpy, scipy, pillow and rawpy.

```
python photos.py          # line up RAWs and JPEGs
python official.py        # official looks and their scores
python recipe_photos.py   # shrink the recipe photos
python recipes.py         # recipe filters, converter and their scores (several minutes)
python snapseed.py        # table for DNGs in Snapseed
python export.py          # files for the web app, SCORES.md
python app_data.py        # list of looks and small previews for the web app
python check_app.py       # what the converter answers for 71 sets of settings
node check_app.mjs        # checks that the app's own copy of the converter gives the same
```
