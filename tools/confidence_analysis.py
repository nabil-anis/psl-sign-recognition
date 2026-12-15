"""Per-class confidence analysis of both models on the 124 held-out test images.

Reads models/test_predictions.json (browser probabilities for the full-resolution test
images, which match the original Python predictions on 124/124). Writes
validation/confidence_analysis.json. Read-only: no model, prediction or score is changed.
Run: python3 tools/confidence_analysis.py
"""
import json, math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLASSES = ['Alif', 'Bay', 'Chay', 'Daal', 'Dal', 'Pay', 'Ray', 'Seen', 'Taay', 'Zay']
rows = json.load(open(os.path.join(ROOT, 'models', 'test_predictions.json')))


def argmax(p): return max(range(len(p)), key=lambda i: p[i])


def ece(items, bins=10):
    """Expected calibration error: |accuracy - confidence| averaged over confidence bins."""
    tot = 0.0
    for b in range(bins):
        lo, hi = b / bins, (b + 1) / bins
        sel = [(c, ok) for c, ok in items if (lo < c <= hi) or (b == 0 and c == 0)]
        if sel:
            acc = sum(ok for _, ok in sel) / len(sel)
            conf = sum(c for c, _ in sel) / len(sel)
            tot += len(sel) / len(items) * abs(acc - conf)
    return tot


def reliability(items, edges=(0, .5, .7, .9, 1.0001)):
    out = []
    for lo, hi in zip(edges, edges[1:]):
        sel = [(c, ok) for c, ok in items if lo <= c < hi]
        if sel:
            out.append({'bin': f'{lo:.0%}-{min(hi, 1):.0%}', 'n': len(sel),
                        'mean_conf': round(sum(c for c, _ in sel) / len(sel), 4),
                        'accuracy': round(sum(ok for _, ok in sel) / len(sel), 4)})
    return out


report = {'source': 'models/test_predictions.json', 'n_images': len(rows), 'models': {}}
for m in ('tm', 'mn'):
    items, nll, brier, per = [], 0.0, 0.0, {}
    for c in CLASSES:
        per[c] = {'n': 0, 'correct': 0, 'conf_true_sum': 0.0, 'conf_when_correct': [], 'conf_when_wrong': [], 'wrong_as': {}, 'predicted': 0, 'predicted_correct': 0}
    for r in rows:
        p, y = r[m], CLASSES.index(r['label'])
        k = argmax(p); ok = k == y; conf = p[k]
        items.append((conf, ok))
        nll += -math.log(max(p[y], 1e-7))
        brier += sum((p[i] - (1 if i == y else 0)) ** 2 for i in range(len(p)))
        s = per[r['label']]; s['n'] += 1; s['correct'] += ok; s['conf_true_sum'] += p[y]
        (s['conf_when_correct'] if ok else s['conf_when_wrong']).append(conf)
        if not ok: s['wrong_as'][CLASSES[k]] = s['wrong_as'].get(CLASSES[k], 0) + 1
        per[CLASSES[k]]['predicted'] += 1; per[CLASSES[k]]['predicted_correct'] += ok
    n = len(rows)
    correct = [c for c, ok in items if ok]; wrong = [c for c, ok in items if not ok]
    classes = {}
    for c, s in per.items():
        mean = lambda v: round(sum(v) / len(v), 4) if v else None
        classes[c] = {
            'n': s['n'], 'correct': s['correct'], 'recall': round(s['correct'] / s['n'], 4),
            'precision': round(s['predicted_correct'] / s['predicted'], 4) if s['predicted'] else None,
            'mean_prob_on_true_letter': round(s['conf_true_sum'] / s['n'], 4),
            'mean_conf_when_correct': mean(s['conf_when_correct']),
            'mean_conf_when_wrong': mean(s['conf_when_wrong']),
            'correct_but_below_50pct': sum(1 for v in s['conf_when_correct'] if v < 0.5),
            'wrong_with_conf_80pct_plus': sum(1 for v in s['conf_when_wrong'] if v >= 0.8),
            'wrong_as': s['wrong_as'],
        }
    report['models'][m] = {
        'accuracy': round(len(correct) / n, 4), 'correct': len(correct),
        'mean_confidence': round(sum(c for c, _ in items) / n, 4),
        'mean_conf_when_correct': round(sum(correct) / len(correct), 4),
        'mean_conf_when_wrong': round(sum(wrong) / len(wrong), 4) if wrong else None,
        'correct_but_below_50pct': sum(1 for v in correct if v < 0.5),
        'wrong_with_conf_80pct_plus': sum(1 for v in wrong if v >= 0.8),
        'ece_10bin': round(ece(items), 4), 'nll': round(nll / n, 4), 'brier': round(brier / n, 4),
        'reliability': reliability(items), 'classes': classes,
    }
out = os.path.join(ROOT, 'validation', 'confidence_analysis.json')
json.dump(report, open(out, 'w'), indent=1)
for m, name in (('tm', 'Teachable Machine'), ('mn', 'MobileNetV2')):
    r = report['models'][m]
    print(f"\n{name}: acc {r['accuracy']:.2%}  mean conf {r['mean_confidence']:.2%}  conf|correct {r['mean_conf_when_correct']:.2%}  conf|wrong {r['mean_conf_when_wrong']:.2%}  ECE {r['ece_10bin']:.3f}  NLL {r['nll']:.3f}  Brier {r['brier']:.3f}  correct<50% {r['correct_but_below_50pct']}  wrong>=80% {r['wrong_with_conf_80pct_plus']}")
    print('  reliability', r['reliability'])
    for c, s in r['classes'].items():
        print(f"  {c:5} {s['correct']:2}/{s['n']:2} prec {s['precision']}  p(true) {s['mean_prob_on_true_letter']:.2f}  conf|ok {s['mean_conf_when_correct']}  conf|wrong {s['mean_conf_when_wrong']}  ok<50% {s['correct_but_below_50pct']}  wrong>=80% {s['wrong_with_conf_80pct_plus']}  as {s['wrong_as']}")
