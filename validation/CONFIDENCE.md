# Why the confidence scores look the way they do

This explains the confidence numbers on the site, letter by letter. All figures are on the
124 held-out test images (13 signers neither model saw). Source: `models/test_predictions.json`.
These are browser probabilities on the full-resolution images, and they match the original
Python predictions on 124/124. To reproduce: `python3 tools/confidence_analysis.py`, which
writes `validation/confidence_analysis.json`. No model, prediction or score was changed to
produce this.

## The short answer

**Accuracy and confidence measure different things.**
- *Accuracy* asks: is the top letter right?
- *Confidence* is the model's own probability for that letter. It asks: how sure is the model?

A model can pick the right letter at 45% (right, but unsure). It can also pick the wrong
letter at 95% (wrong, but sure). Both models get 106/124 = 85.48% right. They are wrong in
**opposite directions** about how sure they are:

| | Teachable Machine | Custom MobileNetV2 |
|---|---|---|
| Accuracy | 85.5% | 85.5% |
| Average confidence | **89.6%** (higher than its accuracy) | **78.3%** (lower than its accuracy) |
| Calibration | **Over-confident** | **Under-confident** |
| Confidence when right | 93.6% | 83.5% |
| Confidence when wrong | 66.0% | 47.3% |
| Wrong answers given with ≥ 80% confidence | **5** | **0** |
| Right answers given with < 50% confidence | 1 | **6** |
| Accuracy of answers given at 90–100% | 95.6% (86 of 90) | **100%** (46 of 46) |
| Accuracy of answers given at 70–90% | 80% | 97.5% |
| Log-loss (lower is better) | 0.571 | **0.413** |
| Brier score (lower is better) | 0.214 | **0.183** |
| Expected calibration error, 10 bins (lower is better) | **0.058** | 0.116 |

- **Teachable Machine** sounds sure almost all the time. Its high numbers look good, but some
  of them are wrong: 5 of its 18 mistakes came with 80% or more.
- **MobileNetV2** shows lower numbers, so it *looks* worse. When it does say 70% or more,
  it is nearly always right (85 of the 86 test images it scored above 70% were correct). It never made a
  confident mistake.

## Which is better?

They tie on accuracy (McNemar p = 1.0), so neither one picks the right letter more often.
Which one is better depends on what you need:

- **For a confidence number you can trust, MobileNetV2 is better.**
  - Its log-loss and Brier score are lower. These are the standard measures of how good the
    probabilities themselves are.
  - It made no confident mistakes.
  - Its high scores really do mean "correct".
  - Its weakness is modesty: it often says 40–60% when it is actually right. Its calibration
    error (ECE) is higher only because of this under-confidence.
- **For a confident-looking display, Teachable Machine wins, but that is a weakness.**
  - Its ECE is lower on average.
  - But 5 of its mistakes said 80% or more. A high score from it does not guarantee the
    letter is right.
- **For speed and size:** Teachable Machine is smaller (2.3 MB against 9.3 MB). MobileNetV2
  was faster on the T4 GPU (64 ms against 114 ms median).

Suggested one-line answer: *"Both models are equally accurate. Teachable Machine is
over-confident: it says 90%+ even on some wrong answers. MobileNetV2 is cautious: its
numbers look lower, but a high MobileNetV2 score is almost always right. So MobileNetV2's
confidence is the more trustworthy signal."*

## Why the scores are not "wrong"

The site never changes a model's probabilities.
- **Test set and upload:** the bars show the raw softmax output.
- **Live camera:** the bars show an *average* of the model's raw outputs over about 0.35 s.
  Averaging probabilities still gives a valid probability distribution.
- **The 50% threshold** only decides when the site names a letter instead of
  saying "Uncertain". It never changes a number.

## Why the camera gives lower or different confidence than the test set

The test numbers above come from photos like the training photos: similar framing, light,
distance and background. A webcam frame is different in every one of those. This is called
*domain shift*. Confidence on new kinds of input is not covered by the test-set accuracy.
In practice:
- Lighting, blur, distance and background change the probabilities. Dim light pushes both
  models towards **Pay** (REPORT.md §10).
- A hand that is half out of frame, or moving between two signs, gives a mixed distribution,
  for example "Dal 42%, Pay 32%". That is the model honestly reporting that it is unsure.
- Real-webcam accuracy has **not** been measured. The 85.48% figure is for the held-out test
  photos only.

## Letter by letter

The columns are:
- **Right**: correct out of the test images for that letter.
- **p(true)**: the average probability the model gave to the correct letter.
- **Confused with**: what it said instead when it was wrong.

### Teachable Machine (over-confident)

| Letter | Right | p(true) | Conf. when right | Conf. when wrong | Confused with | What it means |
|---|---|---|---|---|---|---|
| Alif ا | 9/13 | 0.67 | 93% | 72% | Taay 2, Seen 1, Pay 1 | Closed-fist shape. 2 of its errors were said with ≥ 80% |
| Bay ب | 9/13 | 0.66 | 90% | 72% | Alif 2, Seen 2 | Weak letter; 1 confident error |
| Chay چ | 12/12 | 0.95 | 95% | — | — | Reliable |
| Daal ڈ | 12/12 | 0.99 | 99% | — | — | Reliable |
| Dal د | 11/11 | 0.98 | 98% | — | — | Reliable |
| Pay پ | 12/12 | 0.98 | 98% | — | — | Reliable. Also the "default" guess in dim light |
| Ray ر | 10/13 | 0.66 | 85% | 54% | Zay, Daal, Seen | Its errors are low-confidence (54% on average), so the threshold catches most of them |
| Seen س | 11/13 | 0.77 | 87% | 69% | Alif, Taay | Gets confused with the other fist-like letters |
| Taay ط | 10/12 | 0.83 | 95% | 64% | Seen, Alif | Same fist-like group |
| Zay ز | 10/13 | 0.77 | 94% | 60% | Daal, Ray, Chay | 1 confident error |

### Custom MobileNetV2 (under-confident)

| Letter | Right | p(true) | Conf. when right | Conf. when wrong | Confused with | What it means |
|---|---|---|---|---|---|---|
| Alif ا | 7/13 | 0.49 | 71% | 48% | **Taay 5**, Pay 1 | Its weakest letter. It mixes the Alif fist with Taay, but never confidently |
| Bay ب | 13/13 | 0.91 | 91% | — | — | Perfect, where Teachable Machine slips |
| Chay چ | 11/12 | 0.80 | 84% | 52% | Zay | Reliable |
| Daal ڈ | 11/12 | 0.82 | 87% | 50% | Zay | Reliable |
| Dal د | 11/11 | 0.85 | 85% | — | — | Reliable |
| Pay پ | 12/12 | 0.93 | 93% | — | — | Reliable |
| Ray ر | 13/13 | 0.89 | 89% | — | — | Perfect, where Teachable Machine slips |
| Seen س | 9/13 | 0.54 | 64% | 48% | **Taay 4** | Right but unsure: 3 correct answers were under 50% |
| Taay ط | 9/12 | 0.64 | 75% | 37% | Seen 2, Ray 1 | It over-predicts Taay (precision 50%) |
| Zay ز | 10/13 | 0.68 | 83% | 54% | Chay 2, Seen 1 | Moderate |

**Pattern:** both models do well on the clearly different hand shapes (Chay, Daal, Dal,
Pay). They struggle with the closed-fist group: **Alif, Seen and Taay**. Those signs differ
only by small finger and thumb positions. In 360 px photos those details are a few pixels.

## Can the confidence be "fixed"?

Not without changing the models, and that is outside this phase (no retraining, no weight
changes). The standard fix is **temperature scaling**: one number fitted on the
*validation* split that softens Teachable Machine or sharpens MobileNetV2. It does not
change which letter wins, so accuracy stays the same, and it makes the percentages honest.
It must be fitted on validation data, never on the test set. If it is added later, report
it as a separate, labelled step and keep the raw scores visible.

The changes made on the website are about **display** only:
- The live readout uses a smooth average (time constant 0.35 s) instead of a 1-second box
  window that jumped each time a frame dropped out.
- Live bar labels show whole percents.
- A detector miss of one or two frames no longer resets the averages.
- Model outputs are read back asynchronously, so the video does not freeze.
- The frosted-glass blur is switched off while the camera runs.

None of these changes a probability that a model produced.
