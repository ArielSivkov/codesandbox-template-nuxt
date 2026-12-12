#!/usr/bin/env python3
"""scan_import.py – צילומי הסורק (scan.esh27.com) כמשימות השוואה, עם כמה שיטות תנוחה לכל צילום.
python3 -I scan_import.py --jobs <out>/jobs.json [--sessions all|S1,S2] [--max 40] [--spacing 15] [--max-acc 15] [--variants S1,S2,S3]

מקורות (שניהם דרך סודות רשת של הסביבה – אין מפתחות בקוד ובריפו):
  מטא-דאטה: D1 "esh27-scan" דרך https://api.cloudflare.com (טוקן קריאה ב-Network secrets; מזהה חשבון: CF_ACCOUNT_ID, או הראשון ב-/accounts)
  תמונות:   https://scan.esh27.com/api/frame?session=&name=  (כותרת X-Admin-Key מוזרקת ע"י הפרוקסי)
  בלי הרשאה → יוצא בהודעה ברורה, בלי משימות (הלולאה ממשיכה בלי הסורק).
בחירה: אשדוד, privacy_verified, דיוק GPS ≤ --max-acc, שעות יום, צילום כל ≥ --spacing מ' בכל סשן.
שיטות תנוחה (מזהה s<session>-<n>-<V>):
  S1  מצפן כפי שנמדד (headingDeg) – אם הדפדפן כבר נותן צפון אמיתי
  S2  מצפן + סטייה מגנטית 5.3° (אם המדידה מגנטית)
  S3  כמו S2 עם הטיה בסימן הפוך (בודק את מוסכמת pitchDeg)
גלגול: rollDeg. שדה ראייה: כיול הטלפון (calib.json), לאורך/לרוחב לפי landscape.
פלט: <out>/scans/<session>/<name> (מחוץ לגיט) + משימות kind='scan-photo' עם pose_variant ו-group.
"""
import json, os, sys, math, urllib.request, urllib.parse, datetime, subprocess
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__)); TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
CF = 'https://api.cloudflare.com/client/v4'; DB = os.environ.get('SCAN_D1_ID', '9fe38da6-65f4-4228-b776-83c0e72fd9b8'); SCAN = os.environ.get('SCAN_BASE', 'https://scan.esh27.com')
DECL = 5.3; ASHDOD = (31.75, 31.87, 34.59, 34.72)
PLACEHOLDER = {'Authorization': 'Bearer proxy-injected', 'X-Admin-Key': 'proxy-injected'}   # הפרוקסי מחליף בערכים האמיתיים

def arg(k, d=None):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d

def http(url, data=None, hdr=None):
    rq = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers=dict({'Content-Type': 'application/json'}, **(hdr or {})))
    return urllib.request.urlopen(rq, timeout=90).read()

def d1(sql, params=None, acct=None):
    r = json.loads(http(f'{CF}/accounts/{acct}/d1/database/{DB}/query', {'sql': sql, 'params': params or []}, {'Authorization': PLACEHOLDER['Authorization']}))
    if not r.get('success'): raise RuntimeError(r.get('errors'))
    return r['result'][0]['results']

def account():
    if os.environ.get('CF_ACCOUNT_ID'): return os.environ['CF_ACCOUNT_ID']
    r = json.loads(http(f'{CF}/accounts', hdr={'Authorization': PLACEHOLDER['Authorization']})); return r['result'][0]['id']

def wgs_to_itm(lat, lon):
    js = "const I=require(%r);console.log(JSON.stringify(I.wgs84ToItm(%.8f,%.8f)))" % (os.path.join(TWIN, 'integration', 'world', 'js', 'itm.js'), lat, lon)
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=30).stdout)

def select(rows, spacing, max_acc, maxn):
    tz = ZoneInfo('Asia/Jerusalem'); out, last = [], {}
    for r in sorted(rows, key=lambda r: (r['session'], r['name'])):
        try: m = json.loads(r['meta_json'] or '{}')
        except Exception: continue
        g = m.get('gps') or {}; lat, lon = g.get('lat', r.get('lat')), g.get('lon', r.get('lon'))
        if lat is None or not (ASHDOD[0] <= lat <= ASHDOD[1] and ASHDOD[2] <= lon <= ASHDOD[3]): continue
        if not m.get('privacy_verified') or (g.get('acc') or 99) > max_acc or m.get('headingDeg') is None: continue
        t = datetime.datetime.fromisoformat(m.get('time', r['created_at']).replace('Z', '+00:00')).astimezone(tz)
        if not 7 <= t.hour <= 16: continue
        p = (lat * 111000, lon * 111000 * math.cos(math.radians(31.8)))
        q = last.get(r['session'])
        if q and math.hypot(p[0] - q[0], p[1] - q[1]) < spacing: continue
        last[r['session']] = p; out.append((r, m, t))
    step = max(1, len(out) // maxn) if maxn else 1
    return out[::step][:maxn] if maxn else out

def pose_variants(m, V):
    h = m['headingDeg'] % 360; p = m.get('pitchDeg') or 0.0; rl = m.get('rollDeg') or 0.0
    all_ = {'S1': (h, p, 'מצפן כפי שנמדד'), 'S2': ((h + DECL) % 360, p, 'מצפן + סטייה מגנטית %.1f°' % DECL), 'S3': ((h + DECL) % 360, -p, 'מצפן + סטייה, הטיה בסימן הפוך')}
    return {v: (all_[v][0], all_[v][1], rl, all_[v][2]) for v in V if v in all_}

def main():
    jp = arg('jobs'); out = os.path.dirname(os.path.abspath(jp)); J = json.load(open(jp, encoding='utf-8'))
    V = arg('variants', 'S1,S2,S3').split(','); fov = (J.get('calib') or {}).get('fov_deg') or {'h': 72.1, 'v': 57.26}
    try:
        acct = account()
        sess = arg('sessions', 'all'); where = '' if sess == 'all' else ' WHERE session IN (%s)' % ','.join('?' * len(sess.split(',')))
        rows = d1('SELECT session, name, created_at, lat, lon, heading_deg, meta_json FROM scan_frames' + where, [] if sess == 'all' else sess.split(','), acct)
    except Exception as e:
        msg = 'סורק: אין גישה למטא-דאטה ב-D1 (%s) – צריך טוקן Cloudflare לקריאה ב-Network secrets של הסביבה ל-api.cloudflare.com' % str(e)[:120]
        J['scanner'] = {'ok': False, 'note': msg}; json.dump(J, open(jp, 'w'), ensure_ascii=False, indent=1); print(msg); return
    sel = select(rows, float(arg('spacing', '15')), float(arg('max-acc', '15')), int(arg('max', '40')))
    jobs, miss = [], 0
    for r, m, t in sel:
        d = os.path.join(out, 'scans', r['session']); os.makedirs(d, exist_ok=True); img = os.path.join(d, r['name'])
        if not os.path.exists(img):
            try:
                b = http(f"{SCAN}/api/frame?session={urllib.parse.quote(r['session'])}&name={urllib.parse.quote(r['name'])}", hdr={'X-Admin-Key': PLACEHOLDER['X-Admin-Key']})
                open(img, 'wb').write(b)
            except Exception as e:
                miss += 1; continue
        g = m['gps']; it = wgs_to_itm(g['lat'], g['lon']); land = bool(m.get('landscape'))
        fh, fv = (fov['h'], fov['v']) if land else (fov['v'], fov['h'])
        for v, (hd, pt, rl, why) in pose_variants(m, V).items():
            sig = {'position_m': max(3.0, g.get('acc') or 10), 'heading_deg': 8, 'pitch_deg': 3}; wf = round(1.0 / (1 + (8 / 4.0) ** 2 + (3 / 3.0) ** 2), 3)
            jobs.append({'id': 's%s-%04d-%s' % (r['session'][5:16].replace('-', '').replace('T', ''), m.get('n', 0), v), 'kind': 'scan-photo', 'group': r['session'] + '/' + r['name'], 'pose_variant': v, 'pose_variant_he': why,
                         'photo': img, 'compare': True, 'render': True, 'public_blurred': True, 'date': t.strftime('%Y-%m-%d'), 'time_il': t.strftime('%H:%M'), 'time_source': 'meta.time של הסורק',
                         'weather': {'cloud': 0.25, 'aqi': 45, 'windSpeed': 3},
                         'pose': {'itm_real': {'E': round(it['E'], 2), 'N': round(it['N'], 2)}, 'heading_true_deg': round(hd, 2), 'pitch_deg': round(pt, 2), 'roll_deg': round(rl, 2), 'cam_height_m': 1.5,
                                  'sources': {'position': 'GPS הסורק ±%.0f מ\'' % (g.get('acc') or 0), 'heading': why, 'pitch': 'חיישני הסורק'}, 'sigma': sig},
                         'camera': {'fov_h_deg': fh, 'fov_v_deg': fv, 'source': 'כיול הטלפון (calib.json)'}, 'confidence': {'overall': 'scan-' + v, 'weight_far': wf, 'weight_near': round(wf / (1 + (sig['position_m'] / 20.0) ** 2), 3)},
                         'scan': {'session': r['session'], 'name': r['name'], 'mode': m.get('mode'), 'scanMode': m.get('scanMode'), 'acc_m': g.get('acc'), 'itm_in_meta': m.get('itm')}})
    J['jobs'] = [j for j in J['jobs'] if j.get('kind') != 'scan-photo'] + jobs
    J['scanner'] = {'ok': True, 'frames_in_d1': len(rows), 'selected': len(sel), 'images_missing': miss, 'jobs': len(jobs), 'variants': V,
                    'note': ('%d תמונות לא ירדו – חסר X-Admin-Key ל-scan.esh27.com ב-Network secrets' % miss) if miss else ''}
    json.dump(J, open(jp, 'w'), ensure_ascii=False, indent=1)
    print('scanner: %d frames in D1 · selected %d · images missing %d · %d jobs' % (len(rows), len(sel), miss, len(jobs)))

if __name__ == '__main__':
    main()
