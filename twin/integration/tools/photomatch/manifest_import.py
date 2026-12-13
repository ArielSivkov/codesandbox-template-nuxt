#!/usr/bin/env python3
"""manifest_import.py – צילומי שטח עם manifest.json (כמו twin/data/photos/scan-1212) כמשימות השוואה, עם חיפוש תנוחה.
python3 -I manifest_import.py --jobs <out>/jobs.json --manifest twin/data/photos/scan-1212/manifest.json [--step 30] [--tag scan-1212]

פורמט ה-manifest: items[] עם file, lat, lon, heading_deg (או null), time_local ("YYYY-MM-DD HH:MM" או "... night"), source.
תנוחה:
  · יש כיוון (סורק: GPS+מצפן) → שיטות K0 (כפי שנמדד), K+5 (סטייה מגנטית), ו-K±10/±20 סביב K+5 – המצפן של טלפון סוטה (Mapillary: 37.6 מול 63.8 ל-SfM)
  · אין כיוון (טלפון) → סריקה מלאה כל --step מעלות (H000…H330)
  לכל צילום נבחרת השיטה הטובה ביותר בנפרד (select='per-group' – photoloop.mjs), ורק היא ממשיכה לתיקונים.
שעה: time_local; "night" לסורק → משם הסשן (UTC, ‎+2 שעון ישראל בדצמבר) או --night-time.
שדה ראייה: כיול הטלפון (calib.json); תמונה לאורך (סרטון) – חיתוך 16:9 של אותו חיישן.
פרטיות: הקבצים בריפו כבר עברו בדיקה ידנית (manifest.privacy) → public_blurred, בלי פיקסול בדו"ח.
"""
import json, os, sys, re, math, subprocess
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
DECL = 5.3

def arg(k, d=None):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d

def itm(lat, lon):
    js = "const I=require(%r);console.log(JSON.stringify(I.wgs84ToItm(%.8f,%.8f)))" % (os.path.join(TWIN, 'integration', 'world', 'js', 'itm.js'), lat, lon)
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=30).stdout)

def when(it):
    t = it.get('time_local') or ''
    m = re.match(r'(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})', t)
    if m: return m.group(1), '%02d:%s' % (int(m.group(2)), m.group(3))
    m = re.search(r'(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-\d{2}', it['file'])   # שם סשן הסורק = UTC
    if m: h = (int(m.group(2)) + 2) % 24; return m.group(1), '%02d:%s' % (h, m.group(3))
    return (t[:10] or '2026-12-12'), arg('night-time', '22:00')

def variants(it, step):
    h = it.get('heading_deg')
    if h is not None:
        base = (h + DECL) % 360
        return [('K0', h % 360, 'מצפן כפי שנמדד')] + [('K%+d' % (DECL if d == 0 else d), (base + d) % 360, 'מצפן + סטייה %.1f°%s' % (DECL, '' if d == 0 else ' %+d°' % d)) for d in (0, -20, -10, 10, 20)]
    return [('H%03d' % a, float(a), 'סריקת כיוון %d°' % a) for a in range(0, 360, step)]

def main():
    jp = arg('jobs'); out = os.path.dirname(os.path.abspath(jp)); J = json.load(open(jp, encoding='utf-8'))
    mp = arg('manifest'); M = json.load(open(mp, encoding='utf-8')); d0 = os.path.dirname(os.path.abspath(mp)); tag = arg('tag', os.path.basename(d0))
    step = int(arg('step', '30')); fov = (J.get('calib') or {}).get('fov_deg') or {'h': 72.1, 'v': 57.26}
    jobs = []
    for it in M['items']:
        f = os.path.join(d0, it['file'])
        if not os.path.exists(f): print('missing', f); continue
        W, H = Image.open(f).size; e = itm(it['lat'], it['lon']); date, tm = when(it)
        if W >= H: fh, fv = fov['h'], 2 * math.degrees(math.atan(math.tan(math.radians(fov['h'] / 2)) * H / W))
        else: fv = fov['h']; fh = 2 * math.degrees(math.atan(math.tan(math.radians(fov['h'] / 2)) * W / H))
        has_h = it.get('heading_deg') is not None
        sig = {'position_m': 10, 'heading_deg': 8 if has_h else step / 2, 'pitch_deg': 4}; wf = round(1.0 / (1 + (sig['heading_deg'] / 4.0) ** 2 + (sig['pitch_deg'] / 3.0) ** 2), 3)
        stem = re.sub(r'_blur$', '', os.path.splitext(it['file'])[0]); short = re.sub(r'^(phone|scan)_(IMG_|VID_)?2026-?12-?12[T_]?', r'\1-', stem)[:28]
        for v, hd, why in variants(it, step):
            jobs.append({'id': '%s-%s' % (short, v), 'kind': 'field-' + tag, 'group': it['file'], 'pose_variant': v, 'pose_variant_he': why, 'select': 'per-group',
                         'photo': f, 'compare': True, 'render': True, 'public_blurred': True, 'date': date, 'time_il': tm, 'time_source': it.get('time_local'),
                         'weather': {'cloud': 0.25, 'aqi': 45, 'windSpeed': 3},
                         'pose': {'itm_real': {'E': round(e['E'], 2), 'N': round(e['N'], 2)}, 'heading_true_deg': round(hd, 2), 'pitch_deg': 0.0, 'roll_deg': 0.0, 'cam_height_m': 1.6,
                                  'sources': {'position': it.get('pose', 'GPS'), 'heading': why, 'pitch': 'ברירת מחדל 0'}, 'sigma': sig},
                         'camera': {'fov_h_deg': round(fh, 2), 'fov_v_deg': round(fv, 2), 'source': 'כיול הטלפון (calib.json)' + ('' if W >= H else ', חיתוך 16:9 לאורך')},
                         'confidence': {'overall': tag, 'weight_far': wf, 'weight_near': round(wf / (1 + (sig['position_m'] / 20.0) ** 2), 3)},
                         'field': {'tag': tag, 'file': os.path.relpath(f, TWIN), 'source': it.get('source'), 'lat': it['lat'], 'lon': it['lon'], 'heading_in_manifest': it.get('heading_deg')}})
    J['jobs'] = [j for j in J['jobs'] if j.get('kind') != 'field-' + tag] + jobs
    J.setdefault('field', {})[tag] = {'manifest': os.path.relpath(mp, TWIN), 'items': len(M['items']), 'jobs': len(jobs), 'step_deg': step}
    json.dump(J, open(jp, 'w'), ensure_ascii=False, indent=1)
    print('%s: %d items → %d jobs (pose search)' % (tag, len(M['items']), len(jobs)))

if __name__ == '__main__':
    main()
