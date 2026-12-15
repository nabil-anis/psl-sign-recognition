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
| `js/preprocess.js` | Exact copies of the Python preprocessing: PIL bicubic resize for Teachable Machine, TF bilinear resize for MobileNetV2, both scaled to [-1, 1]; plus Teachable Machine's own centre-square-crop variant (used for the live camera) |
| `js/handcrop.js` | Optional MediaPipe hand finder for the live camera: frames the hand the way the dataset photos do |
| `vendor/mediapipe/` | MediaPipe Tasks Vision 1.4.0 + hand landmarker model, loaded only when the camera starts |
| `validation/` | Validation outputs and `REPORT.md` (the audit) |
| `models/tm/` | `Teachable_Machine_Model/Extracted/keras_model.h5` → TensorFlow.js |
| `models/mobilenetv2/` | `Results/Group_Based/MobileNetV2/best_mobilenetv2_group.keras` → TensorFlow.js (the in-graph `/127.5 − 1` lambdas move to `preprocess.js`) |
| `models/test_predictions.json` | Browser predictions for the 124 group-split test images |
| `samples/` | The 124 test images, downscaled to 360 px for the demo |
| `tools/convert.html` | The one-time converter and verifier |
| `tools/validate.html`, `tools/validate_browser.mjs` | Headless browser validation of the website pipeline (Test B) |
| `tools/keras_reference.py` | Same images through Python TensorFlow/Keras (Test A/C); accepts the original checkpoints |
| `tools/analyze.py` | Turns `validation/*.json` into `validation/summary.md` |
| `tools/smoke_camera.mjs` | Live-camera smoke test with Chromium's fake camera |
| `tools/test_site.mjs` | Automated site checks 1–14 (models, mapping, camera start/stop, stale results, orientation, layout, leaks) with a simulated camera |
| `tools/keras_vs_browser.py` | Per-image Keras vs browser table, `validation/keras_vs_browser.csv` |
| `tools/confidence_analysis.py` | Per-letter confidence and calibration on the test set, `validation/confidence_analysis.json`; explained in `validation/CONFIDENCE.md` |

## Re-converting

```powershell
powershell -ExecutionPolicy Bypass -File website\serve.ps1 -Convert
```

Open http://localhost:8765/tools/convert.html and click **Convert + verify**. It rebuilds both models, then re-scores the 124 full-resolution test images. With the current models, both agree with `Results/Final_Verified_Comparison/final_test_predictions.csv` on 124/124 images, 106 correct each.

## Live camera

The demo keeps the picture on top and both model cards right below it, sized so they fit one screen (useful on a projector; on a 1366×768 laptop, zoom the browser to 80%). Camera and upload settings open from the **Settings** button as a panel that slides in from the right. The camera tab grabs one frame at a time and gives the same pixels to both models. By default it finds the hand with MediaPipe and classifies a region framed like the dataset photos (hand filling most of a portrait frame). "Fixed: whole camera view" restores the old behaviour. Orientation is a manual setting (mirrored, as on screen, by default) and the preview always shows exactly what the models receive. No brightness or contrast change is applied unless you tick the option. Each model's readout is averaged over about one second and says **Uncertain** until the averaged confidence passes the threshold and the top letter has held steady. Tick "Show diagnostic panel" to see the exact model inputs, their value ranges, raw and smoothed probabilities, timings, and to save a labelled frame to your computer.

## Live scores

Predictions, confidences and timings are always computed live. In **Results**, "Run all 124 test images now" re-scores the test set in the browser and switches every chart (metrics, per-letter, confusion matrices, McNemar) from the published figures to the live run. In **Camera** and **Upload**, choose the letter you are showing to get a running per-model score for your own signs.

## Validation

```
node tools/validate_browser.mjs            # website pipeline on the 124 bundled samples
python tools/keras_reference.py            # same through Python TensorFlow (pip install tensorflow tf_keras pillow)
python tools/analyze.py                    # writes validation/summary.md
python tools/keras_vs_browser.py           # per-image Keras vs browser table
python tools/confidence_analysis.py        # per-letter confidence / calibration (see validation/CONFIDENCE.md)
node tools/test_site.mjs video.y4m         # site checks with a simulated camera
```

Pass the original checkpoints for a true original-Keras run: `python tools/keras_reference.py --keras-tm ../Teachable_Machine_Model/Extracted/keras_model.h5 --keras-mn ../Results/Group_Based/MobileNetV2/best_mobilenetv2_group.keras`. Score webcam frames saved from the diagnostic panel with `--images <folder>` on either script. The bundled `samples/` are 360 px copies, so their scores differ slightly from the full-resolution test set; see `validation/REPORT.md`.
