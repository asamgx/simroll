"""Where things live. Source photos and LUTs are not part of the repository, see README.md in this folder."""
import os
import pathlib

LAB = pathlib.Path(__file__).resolve().parent.parent
SOURCES = pathlib.Path(os.environ.get('LAB_SOURCES', LAB / 'sources'))
WORK = pathlib.Path(os.environ.get('LAB_WORK', LAB / 'work'))
FILTERS = LAB / 'filters'

ABPY = SOURCES / 'abpy-luts/cube lut'                      # github.com/abpy/FujifilmCameraProfiles
X100VI = SOURCES / 'x100vi'                                # one scene, 14 film simulations, RAF + JPEG
RECIPES = SOURCES / 'fuji-recipes-camera/web/samples/cam'  # github.com/pratik2358/fuji-recipes

WORKERS = 6
