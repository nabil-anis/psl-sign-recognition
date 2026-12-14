# PSL website audit: live-camera accuracy

> Update: see section 10 for the follow-up after the first deploy (old cached code, dark/noisy webcam images), and section 12 for the final corrective pass (manual orientation, no image enhancement by default, per-image Keras vs browser table, automated site tests). Where §3 and §12 differ, §12 is current.

Date: 2026-12-14 · Branch `claude/beautiful-thompson-qvk491` · No model weights, test images, splits or published results were changed.

## 0. What could and could not be checked

This repository is only the `website/` folder of the research project. These are **not** in it, so they were not inspected directly:

* the MobileNetV2 training notebook,
* the original checkpoints (`keras_model.h5`, `best_mobilenetv2_group.keras`) and TM `labels.txt`,
* the full-resolution test images and `Results/` CSVs.

What is here: the two converted TF.js models, the converter (`tools/convert.html`, which documents how the originals were read), `models/test_predictions.json` (browser probabilities for the 124 full-resolution test images, plus each image's original Python prediction `tmRef`/`mnRef` taken from `final_test_predictions.csv`), and `samples/`, which are **360 px downscaled copies** of the 124 test images.

So every new measurement below uses the 360 px copies. They are the same photos and signers, but not the same pixels as the original test set. Scores on them are labelled as such and are **not** substitutes for the published test accuracy.

## 1. Issues found

| # | Issue | Verified by | Severity for live use |
|---|---|---|---|
| 1 | **Framing mismatch between the camera and the training data.** Every dataset photo is a tight crop of one hand against a wall. MediaPipe's landmark box covers a median 26% of the photo, and the photo is only 1.64× the hand's size in height. The live page classified the whole 3:4 camera view, where the hand is small and shares the frame with a face, body and room. | Synthetic scale test (§5.4) and fake-camera run (§6) | **Primary cause** |
| 2 | Teachable Machine's own runtime centre-crops to a square; the website (like the original Python evaluation) stretches the whole image to 224 × 224. | `@teachablemachine/image` 0.8.5 source: `cropTo` / `cropTensor` centre square, then `/127 − 1` | Minor (not statistically significant, §5.2) |
| 3 | The camera fed the raw (un-mirrored) frame. MediaPipe labels 123/124 test photos "Right" (it assumes selfie-mirrored input), which is consistent with mirrored photos of right hands. A right-handed user in front of a webcam produces the opposite orientation. | Framing stats (§5.3) | Small: mirroring changes top-1 on 10/124 (TM) and 12/124 (MNV2) test images |
| 4 | Both models' probabilities were averaged into one vote. One letter was shown after 0.9 s above 50% combined confidence. There was no per-model "Uncertain" state, no top-3, and no stability indicator. | Code review (`app.js`, old `live`) | UX / honesty |
| 5 | Camera lifecycle: calling `startCamera` twice (fast tab switching) could start two capture loops; the camera stayed on in hidden tabs; errors were all reported as "permission denied". | Code review | Robustness |
| 6 | (Introduced, then fixed during this work) The new diagnostics leaked two tensors per frame, and on slow devices the 1 s window never reached its minimum frame count, so the page stayed "Uncertain" forever. | Fake-camera smoke test: tensor count rose 541 → 685, then stayed flat at 525 after the fix | Found by testing |
| 7 | `serve.ps1` had no MIME types for `.mjs`, `.wasm` and `.task`, which the hand finder needs. | Code review | Local serving |

### Checked and found correct (no change needed)

* **Class mapping.** Index 0–9 = Alif, Bay, Chay, Daal, Dal, Pay, Ray, Seen, Taay, Zay. This is the alphabetical folder order used by `image_dataset_from_directory`. Test-file codes match Urdu alphabet positions: `02alif` ا, `03bay` ب, `04pay` پ, `06taay` ٹ, `09chay` چ, `12dal` د, `13daal` ڈ, `15ray` ر, `17zay` ز, `19seen` س. The glyphs in `js/data.js` match. The stored browser predictions agree with the Python CSV on 124/124 for both models, which a mapping error would rule out.
* **Input shape, dtype and range.** Both models take `[1,224,224,3]` float32 NHWC RGB. Values are scaled once to [−1, 1]; the first test image measured min −0.89, max 0.95. There is no double normalisation: the deliberate fault test (§5.1) collapses to 10–11% when one is added.
* **MobileNetV2 embedded preprocessing.** The converter removed the two `TFOpLambda` layers (`/127.5`, `−1`), and `preprocess.js` applies them instead. Raw 0–255 input to the converted graph scores 17%, and the shipped path reproduces the Python predictions (below). The original `.keras` file was not available to re-inspect.
* **RGB/BGR.** Canvas ImageData is RGBA and the alpha channel is dropped. A BGR swap would drop accuracy to about 70%, which is not observed.
* **Conversion and runtime.** On identical images, Python TensorFlow (weights rebuilt from the shipped files) agrees with the browser on top-1 for 124/124 (MNV2) and 122/124 (TM). The two TM differences are near-ties (top-2 margins 0.007 and 0.037). WebGL vs CPU backends: 124/124 identical, max |Δp| 1e−5.
* **Resize methods.** TM uses an exact Pillow bicubic reimplementation (Python vs browser median |Δp| = 0.00000). MNV2 uses TF bilinear with half-pixel centres and no antialias.

## 2. Files changed

| File | Change |
|---|---|
| `js/preprocess.js` | Added `forTeachableMachineNative` (centre square → Pillow bicubic → /127.5 − 1), `centreSquare`, and `inputToImageData` (shows the exact model input). Existing functions unchanged. |
| `js/handcrop.js` (new) | Lazy-loaded MediaPipe Hand Landmarker. `cropFor()` builds a region from the 21 landmarks using the medians measured on the test photos: height 1.637 × hand size, width 1.383 ×, centre 0.028 box-heights lower. The region is shifted inside the frame and only shrunk when it cannot fit. |
| `js/app.js` | Camera rewritten (§3). `render()` accepts an "Uncertain" override. Samples and upload modes are unchanged. |
| `index.html`, `css/style.css` | Camera settings and tips, a dashed overlay showing the classified region, per-card live readout, diagnostic panel. |
| `serve.ps1`, `sw.js` (v2), `precache.json`, `tools/build-precache.ps1`, `.vercelignore`, `vendor/LICENSES.md` | Serving and offline support for the new files. MediaPipe (22 MB) is cached at first camera use, not precached. |
| `vendor/mediapipe/` (new) | `@mediapipe/tasks-vision` 1.4.0 and `hand_landmarker.task` (float16 v1), Apache-2.0. |
| `tools/validate.html`, `tools/validate_browser.mjs`, `tools/keras_reference.py`, `tools/analyze.py`, `tools/smoke_camera.mjs` (new) | Reproducible validation (§5–6). |

## 3. What the live camera does now

1. **Grab one frame per tick** into a canvas. Both models classify those same pixels.
2. **Find the hand** (default; "Fixed" restores the old whole-view behaviour). If no hand is found, nothing is classified and the page says so.
3. **Orientation is a manual setting** (§12.1). Default: mirrored, exactly as the preview shows it. "Not mirrored" is for left-handed signers, and then the preview is un-mirrored too. The orientation never changes from frame to frame.
4. **Crop** to the dataset-framed region. The guide warns "Move your hand closer" if the hand is under 18% of the short side, and asks you to re-centre if more than 15% of the region falls outside the frame.
5. **Preprocess separately per model.**
   * MNV2: stretch with bilinear resize (as in training).
   * TM: centre square with bicubic resize ("Native", the default) or stretch ("As evaluated in the paper").
6. **Stabilise each model separately.**
   * Averages the probabilities over the last 1 s (always at least 3 frames, at most 3 s old).
   * Names a letter only when all of these hold: averaged confidence ≥ threshold (default 50%, adjustable), ≥ 60% of frames agree, the letter has led for ≥ 600 ms, and there are ≥ 3 frames.
   * Hysteresis of 0.1 prevents flicker.
   * Otherwise the card shows **Uncertain**, with the best guess in small text.
   * Each card shows the top 3, a stability bar, the forward-pass time and the model name.
   * The threshold only controls when a letter is displayed. The probabilities themselves are never altered.
7. **Diagnostic panel** shows:
   * the raw frame with the crop box, the region, and both 224×224 model inputs;
   * the shapes, dtypes and min/max of both inputs;
   * raw and smoothed probabilities for all 10 indices;
   * timings, and a log of top-1 changes.
   * "Save this frame" asks for consent once, then downloads the region PNG, the full frame PNG and an outputs JSON, named with the chosen label. Nothing is uploaded.
8. **Lifecycle.** A generation token stops stale loops. The camera is released when the tab is hidden or the page is left. Errors are reported by type (denied, not found, in use, insecure context). The models are loaded once and warmed up. Tensor count stays constant during camera use (§6).

## 4. Accuracy figures: three different things

| | TM | MNV2 | Source |
|---|---|---|---|
| **Original model test accuracy** (full-res, Python/Keras) | 106/124 = 85.48% | 106/124 = 85.48% | `tmRef`/`mnRef` in `models/test_predictions.json` (copied from `final_test_predictions.csv`), recounted here |
| **Browser inference, full-res** (earlier converter run) | 106/124, agrees with Python on 124/124 | 106/124, agrees on 124/124 | `models/test_predictions.json`, recounted |
| Browser inference on the **360 px copies** (this audit) | 104/124 = 83.87% | 105/124 = 84.68% | `validation/browser_baseline.json` |
| Python TF/Keras on the **360 px copies** (this audit) | 104/124 | 105/124 | `validation/python_keras.json` |
| **Live webcam performance** | **not measured** | **not measured** | No camera is available in this environment (§7) |

The brief gave TM as 103/124 (83.06%). Every source in this repository says 106/124 for TM, so 103 could not be reproduced. The original full-resolution evaluation was not re-run here because the images are absent. The 360 px copies change the top-1 of 11–12 images per model compared with full resolution, so the models are sensitive to resampling.

## 5. Automated validation (124 test images, 360 px copies)

### 5.1 Fault signatures (what each bug class would look like)

| Input given to the model | TM | MNV2 |
|---|---|---|
| shipped path | 104 | 105 |
| BGR instead of RGB | 86 | 88 |
| [0, 1] instead of [−1, 1] | 94 | 107 * |
| raw [0, 255] | 37 | 21 |
| normalised twice | 13 | 16 |

\* MNV2 happens to tolerate a [0,1] input in top-1 accuracy, but agreement with the Python predictions falls from 112 to 105. This is why agreement, not accuracy alone, was used to verify the pipeline.

### 5.2 Teachable Machine: stretch vs native centre crop

Stretch: 104/124. Centre crop (TM's own runtime): 111/124, reproduced in Python. Of the images where the two disagree, stretch alone is right on 4 and centre crop alone on 11 (exact McNemar p = 0.12). The difference is **not significant**. The camera uses centre crop because that is how Teachable Machine prepares its training samples, not because of this score. The published TM figure (stretch, 106/124) is unchanged, and samples/upload modes still use stretch so the demo matches the paper.

### 5.3 Framing of the test photos (geometry only, no labels used)

* MediaPipe found a hand in 124/124 photos.
* Median photo W/H: 0.819.
* Photo height / hand size: 1.637. Photo width / hand size: 1.383.
* Handedness: 123 "Right", 1 "Left".

**Caveat:** these crop constants were measured on the test photos (geometry only), because the training photos are not in this repository. Scores of the hand-crop pipeline on these same photos are therefore slightly optimistic.

### 5.4 Synthetic scale test (shows issue 1)

Each test photo was shrunk inside a 3:4 frame filled with its own wall colour, so only the scale changes and there are no distractors. Counts are correct out of 124. Hand crop uses the stretch preprocessing for TM.

| Hand height / frame | Whole frame TM | Whole frame MNV2 | Hand crop TM | Hand crop MNV2 |
|---|---|---|---|---|
| original photo | 104 | 105 | 113 | 113 |
| 0.6 | 86 | 93 | 111 | 111 |
| 0.4 | 62 | 57 | 111 | 110 |
| 0.25 | 41 | 31 | 107 | 109 |

A hand at a typical webcam distance (25–40% of the frame height) cuts the whole-frame accuracy roughly in half or worse. Real webcam scenes add a face, a body and a room, which this test does not include. Re-framing on the hand brings both models back to their test-set level. This is a synthetic test; it is not a webcam measurement.

## 6. End-to-end camera smoke test (fake camera, synthetic scene)

`tools/smoke_camera.mjs` played a 1280×960 video to Chromium's fake webcam: three test photos (Bay, Dal, Pay) at 45% of the frame height, next to a face/torso/picture shapes.

* **Hand framing:** both models settled on the correct letter for every segment, with a short "Uncertain" at each change. No page errors. Tensor count was flat at 525 for 60 s. The camera was released after switching tabs.
* **Whole-view framing (old behaviour):** TM read "Pay" for **all three** signs, and MNV2 swung between Zay, Daal and Chay. This is the reported symptom.

Screenshots: `smoke_camera_hand.png`, `smoke_camera_fixed.png`.

## 7. Webcam validation (Test D): not done

This environment has no camera, so no genuine webcam accuracy is claimed. To measure it:

1. Open the site, go to Camera, and tick **Show diagnostic panel**.
2. For each letter, choose it under "Letter you are signing" and save about 10 frames from each of several people.
3. Run:
   ```
   node tools/validate_browser.mjs --only none --images ~/Downloads
   python tools/keras_reference.py --images ~/Downloads [--keras-tm … --keras-mn …]
   python tools/analyze.py
   ```
   The scripts read the label from the file name. Score the `-region-` files for the live pipeline and the `-frame-` files for the whole-view baseline.

Report these webcam numbers separately from the test-set accuracy.

## 8. Latency

Forward pass only, median, batch 1:

| Where | TM | MNV2 | Note |
|---|---|---|---|
| Headless Chromium, software WebGL | 93 ms | 251 ms | SwiftShader, no GPU; pessimistic |
| Python TF CPU, this container | 100 ms | 112 ms | |
| Hand finder, headless | ≈120–140 ms | | Per frame |

On a real GPU these are expected to be much faster. The page shows the measured per-device median live, and the diagnostic panel breaks down every stage. The loop targets about 9 fps and slows down on its own when a device cannot keep up.

## 9. Remaining limitations

* The original checkpoints, the notebook and the full-resolution test set were not available. Test A in its strict form (original `.h5`/`.keras` on full-res images) still needs to be run with `tools/keras_reference.py --keras-tm … --keras-mn …` in the full project.
* The crop geometry comes from the test photos, not the training photos (§5.3).
* The orientation default assumes a right-handed signer when no hand is detected. "Auto" handles left hands only when the hand finder is running.
* The models were trained on 57 signers against plain walls. Busy backgrounds, low light, motion blur and very different skin tones or camera optics remain outside the training distribution, and no preprocessing change fixes that. If real webcam accuracy stays low after the framing fix, the next step would be collecting webcam-style training data and retraining, which needs your approval and was not done.
* Live-camera behaviour was verified with synthetic video only.

## 10. Follow-up: "it predicts Pay for almost every letter"

Reported after the first deploy. Three findings, all reproduced here.

**a) No letter is hard-coded.** No class name or index appears in the live code, and blank inputs don't give "Pay" (black → Seen/Chay, grey → Chay). "Pay" is where both models land on **dark and noisy** images: at 25% brightness, TM predicts Pay for 43 of 124 test photos. With heavy noise, MNV2 predicts Pay for 46 of 124.

**b) The deployed service worker was cache-first.** After a deploy, the first reload still ran the old `app.js`, which uses the old whole-camera-view pipeline. This was reproduced with the v2 service worker: the new `app.js` was not served on the first reload. With v3 it is.

On a dark, noisy fake-camera video (`smoke_camera_dark_*.json`) the old pipeline gave TM = **"Pay" on every frame for 60 s**, across six different signs. The new pipeline read Alif, Bay, Chay and Pay correctly; Dal and Ray were often wrong or "Uncertain".

**c) Webcam lighting.** The dataset photos are bright (mean luminance 165/255) and clean. Added for the live camera only, both on by default and both switchable:
* **Auto exposure:** one gain on the hand region so its mean luminance is 165, capped at 4×.
* **Antialiased shrink for MNV2:** averages sensor noise. The JS Pillow-style triangle filter differs from TF's antialiased bilinear by 0.22 grey levels on average.

Measured with the real browser code on the 124 test photos, drawn 480 px tall and then degraded (`browser_lighting.json`). Correct out of 124:

| Condition | TM old | TM + exposure | TM live | MNV2 old | MNV2 + exposure | MNV2 live |
|---|---|---|---|---|---|---|
| clean | 101 | 103 | 112 | 104 | 103 | 104 |
| 50% brightness | 102 | 103 | 112 | 112 | 103 | 103 |
| 30% brightness | 79 | 101 | 112 | 101 | 105 | 103 |
| noise sd 20 | 83 | 84 | 101 | 97 | 97 | 107 |
| 45% brightness + noise 12 + warm light | 70 | 78 | 94 | 82 | 90 | 100 |

* "TM live" also includes the TM centre-square crop. Its clean-photo gain (§5.2) is not significant on its own.
* These are simulated conditions, not a real webcam.
* Noise is only partly recovered. Very dim, grainy video remains a limitation of models trained on clean phone photos.

The page also warns "Too dark: add light in front of you" when the region's luminance is below 60/255, shows the brightness and the applied gain in the diagnostic panel, and shows a "Camera pipeline v3" line so you can confirm you're not on a cached copy.

## 11. Follow-up: "the accuracy scores are static"

Before this change, the predictions, confidences and per-image timings in the demo were already computed live. The accuracy figures in the Results sections (headline, metric grid, per-letter chart, confusion matrices, McNemar) were fixed numbers copied from the research CSVs. Accuracy needs ground truth, so it is now computed live where the page has one:

* **Results → "Run all 124 test images now".** Both models score every bundled test image in the browser using the research-protocol preprocessing. Every Results chart then switches to "Live, this browser"; switch back to "Published" for the paper's figures.
  * The metric code (`computeStats` in `js/app.js`) was checked against the published files: from the stored per-image predictions it reproduces accuracy, macro precision/recall/F1, weighted F1, both confusion matrices and the McNemar counts exactly (per-class values within rounding, 0.0005).
  * A live run in headless Chromium gave MobileNetV2 105/124 and Teachable Machine 104/124 on the 360 px copies, matching §4.
* **Session score (Camera and Upload).** You say which letter you are showing.
  * Upload: each image is scored once (relabelling corrects the count).
  * Camera: every classified frame is scored (per-frame top-1), plus one attempt each time a model commits to a letter, with a per-letter breakdown.

The published efficiency figures (NVIDIA T4) remain the research benchmark; the line under them shows this device's measured latency.

## 12. Final corrective pass

Each change since the first audit was reviewed again against the brief. "Simulated camera" below means Chromium's fake camera playing a synthetic video made from test photos. It is not a real webcam.

### 12.1 Review of the earlier changes

| Change | Decision | Reason |
|---|---|---|
| Single camera request + retry, "Try again" button | **Kept** | Fixes a real race: two `getUserMedia` calls were reproduced in the old code (§11). Test 5 shows exactly 1 per start. |
| Stale-card clearing on mode change | **Kept**, extended | Each card now also has a source badge: "Live camera", "Test-set image · labelled" or "Uploaded image". Test 7. |
| "Auto" orientation, locked after 8 frames | **Removed** | The brief forbids flipping based on an unstable handedness guess and forbids locking a possibly wrong orientation. Replaced by a manual setting (below). |
| Brighten-if-dark on by default | **Off by default**, option kept | It is not part of either model's training preprocessing. It only helps under strong darkness (12.4), so it is no longer applied unless the user enables it. The "Too dark" warning stays. |
| MNV2 bilinear (train) default, antialiased option | **Kept** | Bilinear without antialias is what `image_dataset_from_directory` did in training. The antialiased option is off by default. |
| Threshold 60% → 50% | **Kept** | Display only: it decides when a letter is named rather than "Uncertain". Probabilities are never changed. |
| Side-by-side cards | **Kept** | Test 12: side by side at 1360 px, stacked at 390 px. |
| Hand framing (MediaPipe crop) | **Kept** as default, "Fixed: whole view" available | The models were trained on tight hand photos, not full scenes. The crop reproduces the dataset framing measured on the test photos (§5.4); it is not an aggressive crop. The whole-view option shows what the models do without it. |

### 12.2 Orientation

* A setting with two choices: **Mirrored, as on screen** (default) and **Not mirrored**. The preview follows the setting, so what is on screen is exactly what both models receive. Test 8 checks that the orientation is constant and the preview matches.
* Why mirrored by default: MediaPipe's handedness convention assumes a mirrored selfie image. It labels 123/124 test photos "Right", and a right hand seen in a mirrored selfie view is labelled "Right" too.
* MediaPipe's handedness guess is now used only for a hint. If over 15+ recent frames the hand mostly looks opposite to the training photos, the Uncertain message suggests trying the other setting. Nothing is ever flipped automatically. The diagnostic panel shows the orientation and the share of "Right" frames.
* Hand detection runs on the raw camera frame, so when the page mirrors, the classified image has the opposite label. A first version of the hint had this reversed; it was caught in review before commit.
* Check with the simulated camera, whose raw frames are themselves dataset photos: "Mirrored" reports 0% "Right" and shows the hint (`smoke_camera_v5_normal.json`), and "Not mirrored" reports 100% "Right" (`smoke_camera_v5_normal_raw.json`). For a real right-handed signer the raw frame is the mirror case, so "Mirrored" should read close to 100%. **This needs a human with a real webcam to confirm.**

### 12.3 Webcam pipeline checks

* No inference before the video has a decoded frame (`readyState ≥ 2`). A tick whose `currentTime` has not advanced is skipped, so a repeated frame is never classified twice.
* Camera selector: lists the devices after permission is granted and is shown only when there are 2 or more. Changing it restarts the camera with that device.
* Frame size: requested ideal 1280×960 and read back from `videoWidth`/`videoHeight` on every tick. The canvas matches the video exactly. Nothing is stretched before the per-model step: MNV2 stretches the crop (as in training), and TM takes its centre square (as Teachable Machine does).
* Start/stop: 6 start/stop cycles leave the tensor count unchanged (792 each time) and no live camera tracks. There are 7 `getUserMedia` calls for 7 starts (test 14, simulated camera).

### 12.4 Brightness: evidence

Smoke tests with the simulated camera (`validation/smoke_camera_v5_*.json`). Runs of the displayed card, in order:

* **Normal lighting, defaults** (`v5_normal`): both models name Dal, Pay and Bay in turn. There is one "Uncertain" frame at each change and no flicker, the same as before (`v4_normal`).
* **Video darkened to 45%, with noise and a warm cast, defaults (no brightening)** (`v5_dark`; video order Alif, Bay, Chay, Dal, Pay, Ray):
  * MNV2 is Uncertain on Alif, names Bay and Chay, says Pay for Dal and for Pay, and Zay for Ray.
  * TM names Alif, Bay and Chay, and misses Dal and Ray the same way.
* **Same dark video with the option on** (`v5_dark_expo`): MNV2 now names Alif too. Dal and Ray are still missed by both models.

So brightening is only worth enabling in a dark room. It cannot fix the remaining dark-video errors. The earlier image tests agree (§10): no gain on clean photos, a gain at 30% brightness. That is why it is off by default.

### 12.5 Keras vs browser, per image

`validation/keras_vs_browser.csv` (made by `tools/keras_vs_browser.py`) has one row for each of the 124 test images: truth, Keras prediction and confidence, browser prediction and confidence, agreement, largest probability difference, and the original research prediction on the full-resolution photo.

* **MNV2:** top-1 agrees 124/124. Probabilities differ by a median of 0.009, max 0.070. **Cause found:** the JPEG decoder. TensorFlow's default decoder uses a fast integer IDCT, while the browser and Pillow use the accurate one. When Python decodes with `dct_method='INTEGER_ACCURATE'`, the browser and Keras agree to a max |Δp| of **0.000003** on all 124 images. The converted model and the browser preprocessing are therefore exact. The decoder only matters for JPEG files, not for webcam frames.
* **TM:** top-1 agrees 122/124. **Cause found:** the reference environment's Pillow 13 changed its resize order. Since Pillow 11.2, `Image.resize` runs the vertical pass first when the height shrinks more than twice as much as the width (`Resample.c`). Older Pillow, and the site's reimplementation, always run the horizontal pass first. Pixels then differ by at most 1–2 grey levels on 34 of 124 portrait images (checked directly: JS vs Pillow 13 on 4 photos; horizontal-first output is identical to Pillow's when its order is the same).
  * The site's order is the one the original evaluation used: the browser reproduced the original `final_test_predictions.csv` on 124/124 full-resolution images (`models/test_predictions.json`).
  * Camera frames for TM are square (centre crop), and Pillow runs the horizontal pass first for square images in every version.
* **The 2 TM disagreements** are near-ties caused by that 1–2 level difference:

  | Image | Truth | Keras (Pillow 13) | Browser |
  |---|---|---|---|
  | s0307-02alif | Alif | Alif 0.268 | Seen 0.280 |
  | s0322-17zay | Zay | Daal 0.518 | Zay 0.519 |

* Correct out of 124 (360 px copies): Keras TM 104, browser TM 104; Keras MNV2 105, browser MNV2 105. Equal totals alone would not prove the conversion. The per-image table and the probability differences are the evidence.
* **Limitation:** the "Keras" model here is rebuilt from the shipped TF.js weights. The original `.h5`/`.keras` checkpoints are not in this repository. Running `tools/keras_reference.py --keras-tm … --keras-mn …` with them would close that gap.

### 12.6 Automated site tests

`node tools/test_site.mjs video.y4m` writes `validation/test_site.json`. Headless Chromium, SwiftShader WebGL, simulated camera:

| # | Test | Result |
|---|---|---|
| 1 | Both models load | pass |
| 2 | Input [null,224,224,3], output 10, softmax sums to 1 | pass |
| 3 | Class order Alif … Zay (alphabetical folder order) | pass |
| 4 | Keras vs browser per image | pass (MNV2 124/124, TM 122/124, explained in 12.5) |
| 5 | Camera starts once | pass, simulated |
| 6 | Camera stops (no stream, 0 live tracks) | pass, simulated |
| 7 | Mode change clears the test-set result | pass |
| 8 | Orientation constant; preview = model input | pass, simulated |
| 9 | Brightness not modified by default (gain 1.00 on every frame) | pass, simulated |
| 10 | Independent preprocessing (MNV2 bilinear stretch, TM bicubic centre square) | pass |
| 11 | No flicker: a letter never drops out and comes straight back, and never jumps directly to another letter | pass, simulated |
| 12 | Cards side by side on desktop, stacked on mobile | pass |
| 13 | No console errors | pass |
| 14 | No leaks over 6 start/stop cycles | pass, simulated |
| 15 | Real webcam, real signer | **needs human verification** |

Also re-run without errors: test-set gallery (`samples_check`), uploads (`upload_check`), live session scores and live test-set run (`live_check`).

### 12.7 What is still unknown

* **Real-webcam accuracy is not measured.** It needs a person signing in front of a real camera. Use the session score (choose the letter you are showing) with diagnostics on, and save the frames that fail. `tools/keras_reference.py --images <folder>` then checks those exact frames in Python. If Python gives the same wrong answer, the model is the limit, not the website.
* The full-resolution test set and the original checkpoints are not in this repository (§0).
