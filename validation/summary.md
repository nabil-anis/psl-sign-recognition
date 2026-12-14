## Browser (TF.js webgl) on the 124 bundled test images (360 px copies)
| variant | TM correct | TM = Python pred | MNV2 correct | MNV2 = Python pred |
|---|---|---|---|---|
| site | 104/124 = 83.87% | 113/124 | 105/124 = 84.68% | 112/124 |
| centercrop | 111/124 = 89.52% | 109/124 | 106/124 = 85.48% | 106/124 |
| bgr | 86/124 = 69.35% | 88/124 | 88/124 = 70.97% | 86/124 |
| 01 | 94/124 = 75.81% | 94/124 | 107/124 = 86.29% | 105/124 |
| 255 | 37/124 = 29.84% | 36/124 | 21/124 = 16.94% | 20/124 |
| double | 13/124 = 10.48% | 16/124 | 14/124 = 11.29% | 14/124 |
tm: 360px-sample vs stored full-res probabilities: max|Δp| median 0.0105, max 0.8361; identical top-3 order 50/124
mn: 360px-sample vs stored full-res probabilities: max|Δp| median 0.0679, max 0.4054; identical top-3 order 41/124
input stats (first image): TM {'min': -0.8901960849761963, 'max': 0.9450980424880981, 'mean': 0.3734895586967468, 'shape': [1, 224, 224, 3], 'dtype': 'float32'}  MNV2 {'min': -0.8949128985404968, 'max': 0.9434874057769775, 'mean': 0.37336328625679016, 'shape': [1, 224, 224, 3], 'dtype': 'float32'}
median forward-pass latency here (headless, webgl): TM 92.7 ms, MNV2 251.2 ms

Horizontally mirrored test images: TM 103/124 = 83.06%, MNV2 110/124 = 88.71%
tm: CPU vs WebGL backend: same top-1 124/124, max|Δp| 0.00001
mn: CPU vs WebGL backend: same top-1 124/124, max|Δp| 0.00001

## Framing of the test photos (MediaPipe found a hand in 124/124)
  photo_aspect_WH: 0.819
  photo_H_over_handside: 1.637
  photo_W_over_handside: 1.383
  center_dy_in_boxH: 0.028
  center_dx_in_boxW: -0.069
  hand_area_fraction: 0.262
  handedness: {'Left': 1, 'Right': 123}

Hand-crop pipeline on the original test photos (hand found in 124/124; when not found the full image is used): TM 113/124 = 91.13%, MNV2 113/124 = 91.13%

## Synthetic scale test: test photo shrunk inside a 3:4 frame of its own wall colour
| hand height / frame | full frame TM | full frame MNV2 | hand crop TM | hand crop MNV2 | hand found |
|---|---|---|---|---|---|
| 0.6 | 86/124 = 69.35% | 93/124 = 75.00% | 111/124 = 89.52% | 111/124 = 89.52% | 124/124 |
| 0.4 | 62/124 = 50.00% | 57/124 = 45.97% | 111/124 = 89.52% | 110/124 = 88.71% | 124/124 |
| 0.25 | 41/124 = 33.06% | 31/124 = 25.00% | 107/124 = 86.29% | 109/124 = 87.90% | 120/124 |

## Webcam-like lighting on the 124 test photos (480 px tall, then degraded)
| condition | TM old path | TM + exposure | TM live path | MNV2 old path | MNV2 + exposure | MNV2 live path | "Pay" predictions old (TM / MNV2) |
|---|---|---|---|---|---|---|---|
| clean | 101 | 103 | 112 | 104 | 103 | 104 | 12 / 14 |
| dim50 | 102 | 103 | 112 | 112 | 103 | 103 | 13 / 12 |
| dim30 | 79 | 101 | 112 | 101 | 105 | 103 | 26 / 13 |
| noise20 | 83 | 84 | 101 | 97 | 97 | 107 | 17 / 14 |
| dim45_noise12_warm | 70 | 78 | 94 | 82 | 90 | 100 | 28 / 20 |

## Python TensorFlow/Keras (independent runtime) on the same 124 images
tm: correct 104/124 = 83.87%; = Python CSV pred 112/124; = browser top-1 122/124; same top-3 114/124; max|Δp| median 0.00000 max 0.05261
mn: correct 105/124 = 84.68%; = Python CSV pred 112/124; = browser top-1 124/124; same top-3 115/124; max|Δp| median 0.00945 max 0.06966
