#!/usr/bin/env python3
"""safe_fixes.py – מסנן את הצעות fixes.py לתיקונים "בטוחים" = נתונים בלבד, שמותר לנסות להחיל אוטומטית.
python3 -I safe_fixes.py --fixes <out>/fixes.json [--out <out>/candidates.json]

בטוח = עקיפת גובה/קומות של בניין אחד בקובץ הנתונים data/overrides/photoloop-v1.json (נטען ב-adapters/54-data-overlays.js). אף פעם לא קוד.
בניין נפסל אם:  · הגובה שלו מדוד/מתועד: src M/O/Q באריח, מופיע בקובץ כלשהו ב-twin/data/height-overrides, נקודה של שכבה 13 (GIS העירייה)
                  בתוך הטביעה, או עד 30 מ' מאחד מ-17 המגדלים
                · ההצעה מסומנת באזהרה (מעל 120 מ' / זהות לא ודאית במיוחד), גובה מוצע מחוץ ל-[3, 80] מ', או σ/גובה > 0.45
                · הבניין לא נמצא באריחים
כל השאר (שמיים, תאורה, צמחייה, ציוני דרך – שינויי קוד או מודלים) → "להצעה בלבד" בדו"ח.
"""
import json, os, sys, gzip, glob

HERE = os.path.dirname(os.path.abspath(__file__)); TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..')); WORLD = os.path.join(TWIN, 'integration', 'world')
OFF = (1507.82, 757.76); MAX_H = 80.0; MAX_REL_SIGMA = 0.45

def arg(k, d=None):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d

def pip(p, x, y):
    c = False; n = len(p)
    for i in range(n):
        xi, yi = p[i]; xj, yj = p[i - 1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
    return c

def tile_buildings():
    out = {}
    for f in glob.glob(os.path.join(WORLD, 'data', 'tiles', 'v', '*.json.gz')):
        t = json.load(gzip.open(f)); ox, oy = t['o']
        for b in t['b']:
            if not b.get('r'): continue
            x, y, ring = ox, oy, []
            r = b['r'][0]
            for k in range(0, len(r), 2): x += r[k] / 10; y += r[k + 1] / 10; ring.append((x, y))
            out[b['i']] = {'src': b.get('src'), 'h': b.get('h', 0) / 10, 'ring': ring, 'tile': t['k']}
    return out

def protections():
    hov = set()
    for f in glob.glob(os.path.join(TWIN, 'data', 'height-overrides', '*.json')):
        try: hov |= {b['id'] for b in json.load(open(f, encoding='utf-8')).get('buildings', [])}
        except Exception: pass
    l13 = [(r[0] - OFF[0], r[1] - OFF[1]) for r in json.load(open(os.path.join(TWIN, 'data', 'ashdod_gis_layer13_fused_v051_b33.json'), encoding='utf-8'))['buildings']]   # שכבה 13 ב-ITM אמיתי (נבדק ב-build_fill.mjs)
    tw = [(t['itm_e'] - OFF[0], t['itm_n'] - OFF[1]) for t in json.load(open(os.path.join(TWIN, 'data', 'ashdod_17_towers_v041_rc2.json'), encoding='utf-8'))['towers'] if t.get('itm_e')]
    return hov, l13, tw

def classify(e, tb, hov, l13, tw):
    why = []
    b = tb.get(e['id'])
    if not b: return ['לא נמצא באריחים']
    if b['src'] in ('M', 'O', 'Q'): why.append('גובה מדוד/מתועד באריח (src %s)' % b['src'])
    if e['id'] in hov: why.append('מופיע ב-height-overrides (גובה מתועד)')
    xs = [p[0] for p in b['ring']]; ys = [p[1] for p in b['ring']]; bb = (min(xs), min(ys), max(xs), max(ys))
    if any(bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3] and pip(b['ring'], x, y) for x, y in l13): why.append('נקודה מדודה של שכבה 13 בתוך הטביעה')
    cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
    if any(((cx - x) ** 2 + (cy - y) ** 2) ** 0.5 < 30 for x, y in tw): why.append('עד 30 מ\' מאחד מ-17 המגדלים המדודים')
    if e.get('warning'): why.append('אזהרה בהצעה: ' + e['warning'])
    if not (3 <= e['h'] <= MAX_H): why.append('גובה מוצע %.0f מ\' מחוץ לטווח הבטוח 3–%d' % (e['h'], MAX_H))
    if e.get('s') and e['s'] / max(e['h'], 1) > MAX_REL_SIGMA: why.append('אי-ודאות גבוהה (σ %.0f מ\' = %.0f%% מהגובה)' % (e['s'], 100 * e['s'] / e['h']))
    return why

def main():
    fx = json.load(open(arg('fixes'), encoding='utf-8')); out = arg('out', os.path.join(os.path.dirname(arg('fixes')), 'candidates.json'))
    tb = tile_buildings(); hov, l13, tw = protections()
    safe, unsafe, proposals = [], [], []
    for f in fx['fixes']:
        entries = [e for p in f.get('proposal', []) for e in (p.get('add_entries') or [])]
        if not entries:
            proposals.append({'key': f['key'], 'rank': f['rank'], 'score': f['score'], 'what': f['what'], 'how_much': f['how_much'], 'proposal': f['proposal'], 'verify': f.get('verify'),
                              'why_not_auto': 'דורש שינוי קוד/מודל/מחולל (לא נתון של בניין יחיד)', 'evidence': [x.get('side_by_side') for x in f.get('evidence', []) if isinstance(x, dict) and x.get('side_by_side')][:6]})
            continue
        for e in entries:
            why = classify(e, tb, hov, l13, tw)
            src_txt = (e.get('sources') or [''])[0]
            ph = src_txt.split('בתמונות ')[1].split(' ')[0].split(',') if 'בתמונות ' in src_txt else []
            c = {'fix_key': f['key'], 'id': e['id'], 'name': e.get('name'), 'h_before': (tb.get(e['id']) or {}).get('h'), 'src_before': (tb.get(e['id']) or {}).get('src'), 'h': e['h'], 's': e['s'], 'f': e['f'],
                 'photos': ph, 'dist_from_camera_m': e.get('dist_from_camera_m'), 'identity': e.get('identity'), 'reasons_unsafe': why}
            (unsafe if why else safe).append(c)
        if f['key'] == 'tower-heights-frustum':   # גם התיקון הכללי נשאר כהצעה (עגורני נמל וכו')
            proposals.append({'key': f['key'], 'rank': f['rank'], 'score': f['score'], 'what': f['what'], 'how_much': f['how_much'], 'proposal': [p for p in f['proposal'] if not p.get('add_entries')], 'verify': f.get('verify'),
                              'why_not_auto': 'החלק שאינו גובה של בניין מזוהה', 'evidence': [x.get('side_by_side') for x in f.get('evidence', []) if isinstance(x, dict)][:6]})
    res = {'v': 1, 'policy': {'max_h_m': MAX_H, 'max_rel_sigma': MAX_REL_SIGMA, 'never': 'src M/O/Q, height-overrides, שכבה 13, 17 מגדלים, קוד'}, 'safe': safe, 'unsafe': unsafe, 'proposals': proposals}
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    print('safe %d · unsafe %d · code/other proposals %d → %s' % (len(safe), len(unsafe), len(proposals), out))
    for c in safe: print('  SAFE  ', c['id'], c['h_before'], '→', c['h'], '±', c['s'], c['photos'])
    for c in unsafe: print('  UNSAFE', c['id'], c['h_before'], '→', c['h'], '|', '; '.join(c['reasons_unsafe'])[:120])

if __name__ == '__main__':
    main()
