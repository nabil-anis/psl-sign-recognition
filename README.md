# PSL website

A single-page site for the project: a live demo that runs both models in the browser, plus the verified results.

## Run it

```powershell
powershell -ExecutionPolicy Bypass -File website\serve.ps1
```

Then open http://localhost:8765/. You can also use any static file server pointed at this folder. It has no build step and needs no backend.

## Offline

The page makes no requests to other sites. TensorFlow.js and the fonts are in `vendor/` (licences in `vendor/LICENSES.md`), and both models run on the visitor's device. A service worker (`sw.js`) caches every file listed in `precache.json` on the first visit, so the hosted site keeps working without a connection afterwards. After adding or removing files, run `tools/build-precache.ps1` and bump `VERSION` in `sw.js`.

The page doesn't work when opened straight from disk (`file://`), because browsers block model loading there. Use `serve.ps1` instead; it needs no internet.

## Deploy to Vercel

Import the repository in Vercel and choose the **Other** framework preset. Leave the build command and output directory empty. `vercel.json` sets the cache headers, and `.vercelignore` leaves out the local-only tools.

## What's here

| Path | What it is |
|---|---|
| `index.html`, `css/`, `js/app.js` | The page and its motion and charts |
| `js/data.js` | Numbers copied from `Results/` (each block names its source file) |
| `js/preprocess.js` | Exact copies of the Python preprocessing: PIL bicubic resize for Teachable Machine, TF bilinear resize for MobileNetV2, both scaled to [-1, 1] |
| `models/tm/` | `Teachable_Machine_Model/Extracted/keras_model.h5` → TensorFlow.js |
| `models/mobilenetv2/` | `Results/Group_Based/MobileNetV2/best_mobilenetv2_group.keras` → TensorFlow.js (the in-graph `/127.5 − 1` lambdas move to `preprocess.js`) |
| `models/test_predictions.json` | Browser predictions for the 124 group-split test images |
| `samples/` | The 124 test images, downscaled to 360 px for the demo |
| `tools/convert.html` | The one-time converter and verifier |

## Re-converting

```powershell
powershell -ExecutionPolicy Bypass -File website\serve.ps1 -Convert
```

Open http://localhost:8765/tools/convert.html and click **Convert + verify**. It rebuilds both models, then re-scores the 124 full-resolution test images. With the current models, both agree with `Results/Final_Verified_Comparison/final_test_predictions.csv` on 124/124 images, 106 correct each.
