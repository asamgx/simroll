# Scores

Every score compares a filter with a real Fujifilm camera JPEG it has not seen. **Match** is the share of the photo whose
colour difference is hard to see (CIEDE2000 below 2). **Error** is the average difference, **worst 5%** the 95th percentile.

## Official looks

One X100VI scene, 40% of it hidden from the fit, so these scores do not show how the looks behave on other scenes or cameras.

*Handheld* compares two separate shots of that scene, camera Provia JPEG to camera JPEG. The light changed a little between
them. *Light evened* removes that change, measured from the two RAW files only. *As shot* leaves it in.

| Look | Match | Error | Worst 5% | Handheld, light evened | Handheld, as shot |
| --- | --- | --- | --- | --- | --- |
| Eterna Bleach Bypass | 99.6% | 0.51 | 1.17 | 90.8% | 89.6% |
| Classic Neg. | 99.2% | 0.56 | 1.33 | 93.2% | 90.6% |
| Eterna | 99.0% | 0.62 | 1.39 | 95.6% | 59.0% |
| Classic Chrome | 98.8% | 0.6 | 1.43 | 95.9% | 82.4% |
| Pro Neg. Std | 98.5% | 0.63 | 1.51 | 98.3% | 95.9% |
| Nostalgic Neg. | 98.2% | 0.62 | 1.5 | 94.2% | 91.2% |
| Pro Neg. Hi | 97.9% | 0.65 | 1.6 | 98.3% | 93.2% |
| Astia | 97.5% | 0.66 | 1.65 | 96.3% | 67.5% |
| Reala Ace | 97.5% | 0.67 | 1.66 | 98.5% | 90.1% |
| Velvia | 95.7% | 0.75 | 1.9 | 99.7% | 84.6% |
| Acros + G | 100.0% | 0.16 | 0.46 | 92.9% | 93.0% |
| Monochrome + G | 100.0% | 0.16 | 0.47 | 93.1% | 93.0% |
| Sepia | 100.0% | 0.26 | 0.58 | 92.3% | 92.7% |
| **Average** | **98.6%** | 0.53 | 1.28 | **95.3%** | 86.4% |

Acros, Monochrome and their Ye and R versions are estimated from X-T4 example photos and have no score of their own.

## Recipes

Five scenes from a real camera. *Filter* is scored on a scene left out of its fit. *Converter* uses the settings alone and is
scored on recipes left out of its learning, which is what to expect for a recipe you paste in. On photos it has not learned from
either, expect about 3 points less. *Colour only* leaves out clarity, as in Snapseed.

The camera photos were made without the Kelvin or preset white balance of a recipe, and without its black and white tint. So the
scores leave those out. The filters add them, from measurements on an X-T4.

| Recipe | Filter | Filter, colour only | Converter | Converter, colour only |
| --- | --- | --- | --- | --- |
| Kitchen Table | 99.4% | 99.4% | 99.6% | 99.6% |
| Reggie's Portra | 99.0% | 99.1% | 99.1% | 99.1% |
| Kodak Ultramax 400 | 98.6% | 96.0% | 98.1% | 95.8% |
| Clean Slate | 98.6% | 98.7% | 97.1% | 97.1% |
| Harbour Light | 98.5% | 97.9% | 99.2% | 98.8% |
| Bleached Summer | 98.5% | 97.5% | 94.3% | 92.9% |
| Kodachrome 25 | 98.3% | 95.2% | 97.2% | 90.0% |
| Neon Alley | 98.3% | 98.3% | 98.2% | 98.2% |
| Golden Hour Drive | 98.3% | 98.5% | 98.8% | 98.7% |
| Studio Skin | 98.2% | 98.3% | 98.4% | 98.4% |
| Reala Ace | 98.1% | 97.3% | 86.9% | 85.7% |
| Monsoon | 98.1% | 98.0% | 97.5% | 97.4% |
| Kodachrome 64 | 98.0% | 95.1% | 98.8% | 95.6% |
| Rooftop Garden | 98.0% | 98.0% | 98.0% | 97.9% |
| Kodak Gold 200 | 97.9% | 97.5% | 71.2% | 69.7% |
| Kodak Portra 800 v3 | 97.9% | 95.2% | 98.2% | 95.1% |
| Cyan Tide | 97.8% | 97.9% | 88.1% | 88.1% |
| Vintage Bronze | 97.6% | 96.8% | 96.2% | 95.0% |
| Thommy's Ektachrome | 97.5% | 96.5% | 94.5% | 93.3% |
| Superia Xtra 400 | 97.5% | 96.8% | 96.6% | 95.1% |
| Soft Sunday | 97.3% | 96.9% | 92.9% | 91.4% |
| Kodak Portra 400 v2 | 97.0% | 96.6% | 97.3% | 96.1% |
| Kodak Royal Gold 400 | 97.0% | 93.9% | 92.7% | 88.7% |
| Kodak Vision3 250D v2 | 96.8% | 95.3% | 79.9% | 77.3% |
| Fujicolor Natura 1600 | 96.7% | 90.7% | 95.6% | 89.4% |
| Classic Color | 96.5% | 96.1% | 97.1% | 96.3% |
| Fujicolor Superia 1600 | 96.3% | 89.6% | 94.2% | 86.5% |
| Eterna Summer | 96.0% | 92.7% | 83.4% | 79.8% |
| Pacific Blues | 95.9% | 93.3% | 95.2% | 92.0% |
| CineStill 800T | 95.9% | 85.4% | 77.9% | 69.7% |
| Kodak Negative | 95.4% | 91.9% | 84.5% | 81.3% |
| Old Cine | 94.9% | 92.3% | 86.7% | 79.9% |
| Kodak Vericolor Warm | 94.8% | 93.9% | 74.0% | 74.0% |
| Citrus | 94.8% | 94.7% | 73.7% | 73.3% |
| Timeless Negative | 94.3% | 93.0% | 93.0% | 92.0% |
| Nostalgia Negative | 94.2% | 90.8% | 93.8% | 90.0% |
| 1970's Summer | 93.6% | 90.6% | 90.6% | 84.9% |
| Nostalgic Americana | 93.3% | 90.4% | 91.4% | 87.5% |
| Vintage Cinema | 92.4% | 84.5% | 89.5% | 80.5% |
| Paper Route | 91.8% | 88.6% | 90.3% | 86.5% |
| Fluorescent Night | 90.4% | 87.7% | 81.7% | 79.3% |
| Pushed CineStill 800T | 87.1% | 83.9% | 57.5% | 56.2% |
| Expired ECN-2 100T | 83.5% | 78.1% | 64.0% | 60.4% |
| Agfa Scala | 99.8% | 99.4% | 95.9% | 91.6% |
| Ilford FP4 Plus 125 | 99.7% | 99.3% | 99.2% | 98.2% |
| Silver Morning | 99.7% | 99.7% | 99.4% | 99.5% |
| Blueprint | 99.6% | 99.1% | 99.8% | 99.6% |
| Charcoal | 99.5% | 99.2% | 93.2% | 92.4% |
| Kodak T-Max P3200 | 99.4% | 99.5% | 98.5% | 98.3% |
| Tea Stain | 99.0% | 98.6% | 97.7% | 96.8% |
| Kodak Tri-X 400 | 98.7% | 93.0% | 88.5% | 84.0% |
| Kodak Plus-X 125 | 97.9% | 97.3% | 79.0% | 78.7% |
| Classic B&W | 90.6% | 88.7% | 73.8% | 72.2% |
| **Average** | **96.5%** | **94.6%** | **90.7%** | **88.4%** |

Brick Dust, Leica X and CineStill 800T Chrome are made from their settings alone. There are no camera photos to score them with yet.
