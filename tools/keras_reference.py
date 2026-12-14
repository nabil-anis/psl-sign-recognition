"""Test A/C helper: run the website's model weights in Python TensorFlow/Keras with the
original Python preprocessing, independently of the browser.

    python tools/keras_reference.py [--images DIR] [--keras-tm PATH.h5] [--keras-mn PATH.keras]

* By default the Keras models are rebuilt from models/*/model.json + weights.bin (the
  exact weights the website serves; nothing is written back). This checks the TF.js
  runtime and the JS preprocessing against TensorFlow + PIL.
* If you pass the ORIGINAL checkpoints (Teachable_Machine_Model/Extracted/keras_model.h5,
  Results/Group_Based/MobileNetV2/best_mobilenetv2_group.keras) they are loaded read-only
  instead, which is the true "original Keras" Test A. The .keras MobileNetV2 contains its
  own /127.5-1 layers, so it is fed raw 0..255 RGB; the rebuilt one gets [-1, 1].

Preprocessing (from the original evaluation code, see js/preprocess.js header):
  TM   : PIL Image.convert('RGB').resize((224, 224))  [bicubic]  -> x/127.5 - 1
  TM-native (Teachable Machine's own runtime): centre square crop, then as above
  MNV2 : tf.io.decode_image -> tf.image.resize(bilinear, no antialias) -> (x/127.5 - 1 in-model)

Writes validation/python_keras.json.  Needs: tensorflow, tf_keras, pillow, numpy.
"""
import argparse, json, os, sys, time
import numpy as np
from PIL import Image, ImageOps

os.environ.setdefault('TF_CPP_MIN_LOG_LEVEL', '2')
os.environ.setdefault('TF_USE_LEGACY_KERAS', '1')
import tensorflow as tf
import tf_keras

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = ['Alif', 'Bay', 'Chay', 'Daal', 'Dal', 'Pay', 'Ray', 'Seen', 'Taay', 'Zay']


def from_tfjs(d):
    j = json.load(open(os.path.join(ROOT, 'models', d, 'model.json')))
    model = tf_keras.models.model_from_json(json.dumps(j['modelTopology']))
    buf = b''.join(open(os.path.join(ROOT, 'models', d, p), 'rb').read() for p in j['weightsManifest'][0]['paths'])
    vals, off = {}, 0
    for w in j['weightsManifest'][0]['weights']:
        n = int(np.prod(w['shape'])) if w['shape'] else 1
        vals[w['name']] = np.frombuffer(buf, '<f4', n, off).reshape(w['shape']); off += 4 * n
    assert off == len(buf), (d, off, len(buf))
    used = set()
    for v in model.weights:
        k = v.name.split(':')[0]
        k = k if k in vals else '/'.join(k.split('/')[-2:])
        v.assign(vals[k]); used.add(k)
    assert used == set(vals), ('unused weights', set(vals) - used)
    return model


def pil_rgb(path):
    return Image.open(path).convert('RGB')


def prep_tm(path, native=False):
    im = pil_rgb(path)
    if native:   # Teachable Machine's own runtime: centre square crop
        s = min(im.size); l, t = (im.width - s) // 2, (im.height - s) // 2
        im = im.crop((l, t, l + s, t + s))
    a = np.asarray(im.resize((224, 224)), np.float32)
    return a / 127.5 - 1


def prep_mn_raw(path):
    img = tf.io.decode_image(tf.io.read_file(path), channels=3, expand_animations=False)
    return tf.image.resize(tf.cast(img, tf.float32), (224, 224), method='bilinear', antialias=False).numpy()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--images', help='folder of extra images, label = a class name token in the file name')
    ap.add_argument('--keras-tm'); ap.add_argument('--keras-mn')
    a = ap.parse_args()

    tm = tf_keras.models.load_model(a.keras_tm, compile=False) if a.keras_tm else from_tfjs('tm')
    if a.keras_mn:
        mn = tf_keras.models.load_model(a.keras_mn, compile=False); mn_raw = True
    else:
        mn = from_tfjs('mobilenetv2'); mn_raw = False
    print('TM  in', tm.input_shape, 'out', tm.output_shape, '| MNV2 in', mn.input_shape, 'out', mn.output_shape)

    tests = json.load(open(os.path.join(ROOT, 'models', 'test_predictions.json')))
    items = [(t['file'], t['label'], os.path.join(ROOT, 'samples', t['file'].lower().rsplit('.', 1)[0] + '.jpg')) for t in tests]
    if a.images:
        for f in sorted(os.listdir(a.images)):
            if f.lower().endswith(('.jpg', '.jpeg', '.png')):
                toks = [t.lower() for t in os.path.splitext(f)[0].replace('_', '-').split('-')]
                lab = next((c for c in C if c.lower() in toks), None)
                items.append((f, lab, os.path.join(a.images, f)))

    rows, lat = [], {'tm': [], 'mn': []}
    for i, (f, lab, p) in enumerate(items):
        xt = prep_tm(p)[None]; xn = prep_tm(p, True)[None]
        xm = prep_mn_raw(p)[None]
        if not mn_raw: xm = xm / 127.5 - 1
        t0 = time.perf_counter(); pt = tm(xt, training=False).numpy()[0]; lat['tm'].append((time.perf_counter() - t0) * 1e3)
        t0 = time.perf_counter(); pm = mn(xm, training=False).numpy()[0]; lat['mn'].append((time.perf_counter() - t0) * 1e3)
        pn = tm(xn, training=False).numpy()[0]
        rows.append({'file': f, 'label': lab, 'extra': i >= len(tests), 'tm': pt.round(6).tolist(), 'mn': pm.round(6).tolist(), 'tm_native': pn.round(6).tolist(),
                     'tmStats': [float(xt.min()), float(xt.max())], 'mnStats': [float(xm.min()), float(xm.max())]})
    core = [r for r in rows if not r['extra']]
    for k in ('tm', 'tm_native', 'mn'):
        ok = sum(C[int(np.argmax(r[k]))] == r['label'] for r in core)
        print(f'{k:10s} correct {ok}/{len(core)} = {100 * ok / len(core):.2f}%')
    print('median CPU latency ms', {k: round(float(np.median(v[1:])), 1) for k, v in lat.items()})
    os.makedirs(os.path.join(ROOT, 'validation'), exist_ok=True)
    json.dump({'meta': {'tf': tf.__version__, 'source_tm': a.keras_tm or 'models/tm (tfjs weights)', 'source_mn': a.keras_mn or 'models/mobilenetv2 (tfjs weights)',
                        'latency_ms_median_cpu': {k: float(np.median(v[1:])) for k, v in lat.items()}},
               'rows': core, 'extra': [r for r in rows if r['extra']]},
              open(os.path.join(ROOT, 'validation', 'python_keras.json'), 'w'))


if __name__ == '__main__':
    main()
