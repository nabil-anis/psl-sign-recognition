"""Per-image comparison of Python/Keras and the browser on the 124 test images.

    python tools/keras_vs_browser.py      (needs tensorflow, tf_keras, pillow)

Keras models are rebuilt from the shipped tfjs weights (tools/keras_reference.py).
Inputs: validation/python_keras.json (Keras, TF JPEG decoder as in training),
validation/browser_baseline.json (browser, site preprocessing), models/test_predictions.json
(original Python predictions on the full-resolution photos). MNV2 is also re-run in Python
on pixels decoded with an accurate IDCT (what Pillow and the browser use) to separate the
decoder from the model. Output: validation/keras_vs_browser.csv
"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import keras_reference as K
import tensorflow as tf

ROOT = K.ROOT
C = K.C
V = lambda f: os.path.join(ROOT, 'validation', f)
k = {r['file']: r for r in json.load(open(V('python_keras.json')))['rows']}
b = {r['file']: r['site'] for r in json.load(open(V('browser_baseline.json')))['rows']}
orig = {r['file'].lower(): r for r in json.load(open(os.path.join(ROOT, 'models', 'test_predictions.json')))}
mn = K.from_tfjs('mobilenetv2')

head = ['file', 'truth',
        'keras_tm_pred', 'keras_tm_conf', 'browser_tm_pred', 'browser_tm_conf', 'tm_agree', 'tm_max_abs_dprob',
        'keras_mn_pred', 'keras_mn_conf', 'browser_mn_pred', 'browser_mn_conf', 'mn_agree', 'mn_max_abs_dprob',
        'keras_mn_accurate_idct_pred', 'mn_accurate_idct_max_abs_dprob',
        'original_python_tm_pred_fullres', 'original_python_mn_pred_fullres']
out = [','.join(head)]
for f, K_ in k.items():
    B = b[f]; p = os.path.join(ROOT, 'samples', f.lower().rsplit('.', 1)[0] + '.jpg')
    img = tf.io.decode_jpeg(tf.io.read_file(p), channels=3, dct_method='INTEGER_ACCURATE')
    x = tf.image.resize(tf.cast(img, tf.float32), (224, 224), method='bilinear', antialias=False) / 127.5 - 1
    pa = mn(x[None], training=False).numpy()[0]
    row = [f, K_['label']]
    for m in ('tm', 'mn'):
        kp, bp = np.array(K_[m]), np.array(B[m])
        row += [C[kp.argmax()], f'{kp.max():.4f}', C[bp.argmax()], f'{bp.max():.4f}', 'yes' if kp.argmax() == bp.argmax() else 'no', f'{np.abs(kp - bp).max():.5f}']
    row += [C[pa.argmax()], f'{np.abs(pa - np.array(B["mn"])).max():.6f}', orig[f.lower()]['tmRef'], orig[f.lower()]['mnRef']]
    out.append(','.join(row))
open(V('keras_vs_browser.csv'), 'w').write('\n'.join(out) + '\n')
rows = [r.split(',') for r in out[1:]]
col = lambda n: [r[head.index(n)] for r in rows]
for m in ('tm', 'mn'):
    print(m, 'agree', col(m + '_agree').count('yes'), '/', len(rows),
          '| keras correct', sum(a == t for a, t in zip(col(f'keras_{m}_pred'), col('truth'))),
          '| browser correct', sum(a == t for a, t in zip(col(f'browser_{m}_pred'), col('truth'))),
          '| median max|dp|', np.median([float(v) for v in col(m + '_max_abs_dprob')]))
print('mn accurate-IDCT vs browser: agree', sum(a == c for a, c in zip(col('keras_mn_accurate_idct_pred'), col('browser_mn_pred'))),
      'max|dp|', max(float(v) for v in col('mn_accurate_idct_max_abs_dprob')))
for r in rows:
    if r[6] == 'no' or r[12] == 'no': print('DISAGREE', r)
