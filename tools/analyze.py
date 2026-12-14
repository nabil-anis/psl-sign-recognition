"""Summarise validation/*.json into validation/summary.json and print tables.

    python tools/analyze.py

Uses only the standard library. Accuracy is always "correct / images scored" on the
stated image set; nothing is filtered or re-labelled.
"""
import json, os, statistics, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = os.path.join(ROOT, 'validation')
C = ['Alif', 'Bay', 'Chay', 'Daal', 'Dal', 'Pay', 'Ray', 'Seen', 'Taay', 'Zay']
ref = {p['file']: p for p in json.load(open(os.path.join(ROOT, 'models', 'test_predictions.json')))}


def am(p): return max(range(len(p)), key=lambda i: p[i])
def top3(p): return sorted(range(len(p)), key=lambda i: -p[i])[:3]


def load(name):
    f = os.path.join(V, name)
    return json.load(open(f)) if os.path.exists(f) else None


def score(rows, key, model, against_ref=True):
    """correct, n, agreement with the original Python/Keras prediction (tmRef/mnRef)."""
    ok = agree = n = 0
    for r in rows:
        v = r.get(key)
        if not v: continue
        p = v[model]; k = C[am(p)]; n += 1
        ok += k == r['label']
        if against_ref and r['file'] in ref: agree += k == ref[r['file']][model + 'Ref']
    return ok, n, agree


def confusion(rows, key, model):
    m = [[0] * 10 for _ in C]
    for r in rows:
        if r.get(key): m[C.index(r['label'])][am(r[key][model])] += 1
    return m


def pct(a, b): return f'{a}/{b} = {100 * a / b:.2f}%' if b else 'n/a'


S = {}
out = []
def say(s=''): out.append(s); print(s)

base = load('browser_baseline.json')
if base:
    rows = base['rows']
    say(f"## Browser (TF.js {base['meta'].get('backend')}) on the 124 bundled test images (360 px copies)")
    say('| variant | TM correct | TM = Python pred | MNV2 correct | MNV2 = Python pred |')
    say('|---|---|---|---|---|')
    S['baseline'] = {}
    for v in ['site', 'centercrop', 'bgr', '01', '255', 'double']:
        t = score(rows, v, 'tm'); m = score(rows, v, 'mn')
        S['baseline'][v] = {'tm': t, 'mn': m}
        say(f'| {v} | {pct(t[0], t[1])} | {t[2]}/{t[1]} | {pct(m[0], m[1])} | {m[2]}/{m[1]} |')
    # probability-level agreement with the stored full-resolution browser run
    d = {'tm': [], 'mn': []}; t3 = {'tm': 0, 'mn': 0}
    for r in rows:
        for k in ('tm', 'mn'):
            a, b = r['site'][k], ref[r['file']][k]
            d[k].append(max(abs(x - y) for x, y in zip(a, b)))
            t3[k] += top3(a) == top3(b)
    for k in ('tm', 'mn'):
        say(f'{k}: 360px-sample vs stored full-res probabilities: max|Δp| median {statistics.median(d[k]):.4f}, max {max(d[k]):.4f}; identical top-3 order {t3[k]}/124')
    st = rows[0]
    say(f"input stats (first image): TM {st['tmStats_site']}  MNV2 {st['mnStats_site']}")
    lat = {k: statistics.median(r['site'][k + 'Ms'] for r in rows) for k in ('tm', 'mn')}
    say(f"median forward-pass latency here (headless, {base['meta'].get('backend')}): TM {lat['tm']:.1f} ms, MNV2 {lat['mn']:.1f} ms")
    S['latency_headless_ms'] = lat
    S['confusion_site'] = {k: confusion(rows, 'site', k) for k in ('tm', 'mn')}

mir = load('browser_mirror.json')
if mir:
    t = score(mir['rows'], 'site', 'tm'); m = score(mir['rows'], 'site', 'mn')
    S['mirror'] = {'tm': t, 'mn': m}
    say(f'\nHorizontally mirrored test images: TM {pct(t[0], t[1])}, MNV2 {pct(m[0], m[1])}')

cpu = load('browser_cpu.json')
if cpu and base:
    for k in ('tm', 'mn'):
        dd = [max(abs(x - y) for x, y in zip(a['site'][k], b['site'][k])) for a, b in zip(cpu['rows'], base['rows'])]
        same = sum(am(a['site'][k]) == am(b['site'][k]) for a, b in zip(cpu['rows'], base['rows']))
        say(f'{k}: CPU vs WebGL backend: same top-1 {same}/124, max|Δp| {max(dd):.5f}')

fr = load('framing_test.json')
if fr:
    rows = [r for r in fr['rows'] if r['det']]
    say(f"\n## Framing of the test photos (MediaPipe found a hand in {len(rows)}/{len(fr['rows'])})")
    side = [max(r['det']['box']['w'], r['det']['box']['h']) for r in rows]
    st = {
        'photo_aspect_WH': statistics.median(r['W'] / r['H'] for r in fr['rows']),
        'photo_H_over_handside': statistics.median(r['H'] / s for r, s in zip(rows, side)),
        'photo_W_over_handside': statistics.median(r['W'] / s for r, s in zip(rows, side)),
        'center_dy_in_boxH': statistics.median(((r['H'] / 2) - (r['det']['box']['y'] + r['det']['box']['h'] / 2)) / r['det']['box']['h'] for r in rows),
        'center_dx_in_boxW': statistics.median(((r['W'] / 2) - (r['det']['box']['x'] + r['det']['box']['w'] / 2)) / r['det']['box']['w'] for r in rows),
        'hand_area_fraction': statistics.median(r['det']['box']['w'] * r['det']['box']['h'] / (r['W'] * r['H']) for r in rows),
        'handedness': {h: sum(r['det']['handedness'] == h for r in rows) for h in ('Left', 'Right')},
    }
    S['framing'] = st
    for k, v in st.items(): say(f'  {k}: {v if isinstance(v, dict) else round(v, 3)}')

hc = load('browser_handcrop.json')
if hc:
    det = sum(1 for r in hc['rows'] if r.get('crop'))
    t = score(hc['rows'], 'site', 'tm'); m = score(hc['rows'], 'site', 'mn')
    S['handcrop'] = {'tm': t, 'mn': m, 'detected': det}
    say(f'\nHand-crop pipeline on the original test photos (hand found in {det}/124; when not found the full image is used): TM {pct(t[0], t[1])}, MNV2 {pct(m[0], m[1])}')

z = load('browser_zoom.json')
if z:
    say('\n## Synthetic scale test: test photo shrunk inside a 3:4 frame of its own wall colour')
    say('| hand height / frame | full frame TM | full frame MNV2 | hand crop TM | hand crop MNV2 | hand found |')
    say('|---|---|---|---|---|---|')
    S['zoom'] = {}
    for zz in ['0.6', '0.4', '0.25']:
        f, h = z['runs']['full_' + zz], z['runs']['hand_' + zz]
        a, b, c, d = score(f, 'site', 'tm'), score(f, 'site', 'mn'), score(h, 'site', 'tm'), score(h, 'site', 'mn')
        found = sum(1 for r in h if r.get('crop'))
        S['zoom'][zz] = {'full_tm': a, 'full_mn': b, 'hand_tm': c, 'hand_mn': d, 'found': found}
        say(f'| {zz} | {pct(a[0], a[1])} | {pct(b[0], b[1])} | {pct(c[0], c[1])} | {pct(d[0], d[1])} | {found}/124 |')

lt = load('browser_lighting.json')
if lt:
    say('\n## Webcam-like lighting on the 124 test photos (480 px tall, then degraded)')
    say('| condition | TM old path | TM + exposure | TM live path | MNV2 old path | MNV2 + exposure | MNV2 live path | "Pay" predictions old (TM / MNV2) |')
    say('|---|---|---|---|---|---|---|---|')
    S['lighting'] = {}
    for k, rows in lt['runs'].items():
        r = {f'{m}_{v}': score(rows, v, m, False)[0] for m in ('tm', 'mn') for v in ('site', 'expo', 'live')}
        pay = {m: sum(1 for x in rows if C[am(x['site'][m])] == 'Pay') for m in ('tm', 'mn')}
        S['lighting'][k] = {**r, 'pay_old': pay}
        say(f"| {k} | {r['tm_site']} | {r['tm_expo']} | {r['tm_live']} | {r['mn_site']} | {r['mn_expo']} | {r['mn_live']} | {pay['tm']} / {pay['mn']} |")

ex = load('browser_extra.json')
if ex:
    for key, rows in (('full frame', ex['rows']), ('hand crop', ex['hand'])):
        lab = [r for r in rows if r['label']]
        t = score(lab, 'site', 'tm', False); m = score(lab, 'site', 'mn', False)
        say(f'\nYour images ({ex["dir"]}), {key}: TM {pct(t[0], t[1])}, MNV2 {pct(m[0], m[1])}  ({len(rows) - len(lab)} unlabelled skipped)')

py = load('python_keras.json')
if py:
    say('\n## Python TensorFlow/Keras (independent runtime) on the same 124 images')
    rows = py['rows']
    for k in ('tm', 'mn'):
        ok = sum(C[am(r[k])] == r['label'] for r in rows)
        agree_ref = sum(C[am(r[k])] == ref[r['file']][k + 'Ref'] for r in rows)
        if base:
            b = {r['file']: r for r in base['rows']}
            agree_b = sum(am(r[k]) == am(b[r['file']]['site'][k]) for r in rows)
            t3 = sum(top3(r[k]) == top3(b[r['file']]['site'][k]) for r in rows)
            dd = [max(abs(x - y) for x, y in zip(r[k], b[r['file']]['site'][k])) for r in rows]
            say(f'{k}: correct {pct(ok, len(rows))}; = Python CSV pred {agree_ref}/124; = browser top-1 {agree_b}/124; same top-3 {t3}/124; max|Δp| median {statistics.median(dd):.5f} max {max(dd):.5f}')
        S['python_' + k] = ok

json.dump(S, open(os.path.join(V, 'summary.json'), 'w'), indent=1)
open(os.path.join(V, 'summary.md'), 'w').write('\n'.join(out) + '\n')
