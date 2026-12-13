#!/usr/bin/env python3
"""score.py – ציון התאמה אחד (0–100, גבוה = דומה יותר) לכל צילום ולכל הסבב, מתוך compare/metrics.json.
python3 -I score.py --out DIR [--size 360x800] [--only 088,090]

לכל צילום:  קנס = 2.5·|הפרש קו רקיע חציוני (°)|  +  0.4·ממוצע ΔE2000 (שמיים, מבנים, קרקע)  +  40·(1 − IoU שמיים)
            ציון = max(0, 100 − קנס).  משקל הצילום = weight_far מ-poses.py (ביטחון בכיוון/הטיה).
ציון הסבב = ממוצע משוקלל.  רכיב קו הרקיע מדווח בנפרד – רק הוא מושפע מתיקוני גובה; צבע/תאורה דורשים שינוי קוד (לא אוטומטי).
פלט: <out>/score.json
"""
import json, os, sys, math

def arg(k, d=None):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d

def _num(x):
    return x if isinstance(x, (int, float)) and math.isfinite(x) else None   # NaN/inf (חלון בלי שמיים וכו') = חסר

def job_score(m):
    mt = m['metrics']; b = mt['bands']
    sk = mt.get('skyline') or {}; sl = _num(sk.get('median_diff_deg'))
    des = [_num(b[k].get('dE_mean')) for k in ('sky', 'mid', 'ground') if b.get(k) and _num(b[k].get('dE_mean')) is not None]
    iou = _num((mt.get('align') or {}).get('iou0'))
    p_sky = 2.5 * abs(sl) if sl is not None else 10.0
    p_col = 0.4 * (sum(des) / len(des)) if des else 10.0
    p_iou = 40 * (1 - iou) if iou is not None else 10.0
    return {'score': round(max(0.0, 100 - p_sky - p_col - p_iou), 2), 'skyline_deg': sl, 'pen_skyline': round(p_sky, 2), 'pen_color': round(p_col, 2), 'pen_sky_iou': round(p_iou, 2),
            'dE': {k: _num(b[k].get('dE_mean')) for k in ('sky', 'mid', 'ground') if b.get(k)}, 'sky_iou': iou, 'weight': m['confidence'].get('weight_far', 0.5), 'side_by_side': m.get('side_by_side')}

def score_dir(out, size='360x800', only=None):
    M = json.load(open(os.path.join(out, 'compare', 'metrics.json'), encoding='utf-8'))
    per = {}
    for i, v in sorted(M.items()):
        if size not in v or (only and i not in only): continue
        per[i] = job_score(v[size])
    W = sum(p['weight'] for p in per.values()) or 1
    tot = sum(p['score'] * p['weight'] for p in per.values()) / W
    sky = sum(p['pen_skyline'] * p['weight'] for p in per.values()) / W
    return {'size': size, 'n': len(per), 'score': round(tot, 3), 'pen_skyline': round(sky, 3), 'jobs': per,
            'formula': 'score = 100 − 2.5·|skyline°| − 0.4·mean ΔE2000(sky,mid,ground) − 40·(1 − sky IoU); total = Σ w_far·score / Σ w_far'}

if __name__ == '__main__':
    out = arg('out', os.environ.get('PM_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'))
    only = set(arg('only').split(',')) if arg('only') else None
    r = score_dir(out, arg('size', '360x800'), only)
    json.dump(r, open(os.path.join(out, 'score.json'), 'w'), ensure_ascii=False, indent=1, allow_nan=False)
    print('score %.2f (skyline penalty %.2f) over %d photos' % (r['score'], r['pen_skyline'], r['n']))
    for i, p in r['jobs'].items(): print('  %-12s %6.2f  skyline %s°  dE %s  iou %s' % (i, p['score'], p['skyline_deg'], p['dE'], p['sky_iou']))
