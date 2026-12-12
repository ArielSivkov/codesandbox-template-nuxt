#!/usr/bin/env python3
"""mapillary_import.py – צילומי רחוב פתוחים מ-Mapillary (CC-BY-SA 4.0, פנים ולוחיות מטושטשים) כמשימות השוואה ב-jobs.json,
עם כמה שיטות תנוחה לכל צילום – כדי להשוות ביניהן בלולאה.
python3 -I mapillary_import.py --jobs <out>/jobs.json [--n 30] [--cell 400] [--variants A,B,C,D] [--bbox lon0,lat0,lon1,lat1] [--seed 1]
       [--zones coast,alef,industry,city --per-zone 12]   ← אזורי מיקוד (zones.json): מכסה לכל אזור, תאים צפופים יותר

graph.mapillary.com מחובר כשירות (הפרוקסי מוסיף את ההרשאה); התמונות מ-scontent-*.fbcdn.net (thumb_1024).
בחירה: רשת תאים של --cell מ' בתחום אריחי אשדוד, צילום אחד לתא, מצלמה רגילה (לא פנורמה), שעות יום (06–18 שעון ישראל), החדש ביותר.
שיטות תנוחה (מזהה משימה m<id>-<V>):
  A  GPS של המכשיר + מצפן המכשיר (compass_angle), הטיה 0       – רק כשיש מצפן (≠0)
  B  מיקום SfM (computed_geometry) + כיוון SfM (computed_compass_angle), הטיה 0
  C  מיקום SfM + סיבוב SfM מלא (computed_rotation → כיוון, הטיה, גלגול)
  D  כמו C בלי גלגול (בודק את סימן הגלגול)
שדה ראייה: camera_parameters[0] = מוקד מנורמל לצלע הארוכה → fov = 2·atan(0.5/f).
פלט: <out>/mapillary/<id>.jpg (מחוץ לגיט) + משימות kind='mapillary' עם pose_variant ו-group (מזהה התמונה).
"""
import json, os, sys, math, random, urllib.request, datetime
from zoneinfo import ZoneInfo
import numpy as np, cv2

HERE = os.path.dirname(os.path.abspath(__file__)); TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
API = 'https://graph.mapillary.com'; HDR = {'Authorization': 'OAuth MLY|proxy|proxy'}   # הפרוקסי מחליף בערך האמיתי
BBOX = (34.603, 31.759, 34.708, 31.859)   # אריחי אשדוד (ITM אמיתי) ב-WGS84
FIELDS_LIST = 'id,captured_at,compass_angle,computed_compass_angle,computed_geometry,geometry,camera_type,is_pano,creator'
FIELDS_ONE = 'id,captured_at,compass_angle,computed_compass_angle,computed_geometry,geometry,computed_rotation,camera_parameters,width,height,thumb_1024_url,creator,sequence'

def arg(k, d=None):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d

def get(url):
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=HDR), timeout=60))

def wgs_to_itm(lat, lon):
    """ITM (EPSG:2039) – אותה נוסחה כמו js/itm.js, דרך node (מקור אחד לאמת)."""
    import subprocess
    js = "const I=require(%r);console.log(JSON.stringify(I.wgs84ToItm(%.8f,%.8f)))" % (os.path.join(TWIN, 'integration', 'world', 'js', 'itm.js'), lat, lon)
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=30).stdout)

def rot_pose(rv):
    """computed_rotation (OpenSfM: x_cam = R·X_enu) → כיוון אמיתי, הטיה, גלגול במעלות."""
    R, _ = cv2.Rodrigues(np.array(rv, float)); f = R.T @ np.array([0, 0, 1.0]); r = R.T @ np.array([1.0, 0, 0])
    return math.degrees(math.atan2(f[0], f[1])) % 360, math.degrees(math.asin(max(-1, min(1, f[2])))), math.degrees(math.asin(max(-1, min(1, -r[2]))))

def index(bbox, step=0.025):
    out = []; lo = bbox[0]
    while lo < bbox[2]:
        la = bbox[1]
        while la < bbox[3]:
            try: out += get(f'{API}/images?fields={FIELDS_LIST}&bbox={lo:.4f},{la:.4f},{min(lo + step, bbox[2]):.4f},{min(la + step, bbox[3]):.4f}&limit=2000').get('data', [])
            except Exception as e: print('index error', e)
            la += step
        lo += step
    return out

def itm_batch(pts):
    """[(lat,lon)] → [(E,N)] ITM אמיתי, בתהליך node אחד."""
    import subprocess
    js = "const I=require(%r);let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify(JSON.parse(s).map(([a,o])=>{const r=I.wgs84ToItm(a,o);return [r.E,r.N]}))))" % os.path.join(TWIN, 'integration', 'world', 'js', 'itm.js')
    return json.loads(subprocess.run(['node', '-e', js], input=json.dumps(pts), capture_output=True, text=True, timeout=120).stdout)

def pick_zones(idx, zones, per_zone, cell_m, seed):
    sys.path.insert(0, HERE); import zones as ZN   # -I לא מוסיף את תיקיית הסקריפט
    c = [x for x in idx if x.get('camera_type') == 'perspective' and not x.get('is_pano') and x.get('computed_geometry')]
    it = itm_batch([[x['computed_geometry']['coordinates'][1], x['computed_geometry']['coordinates'][0]] for x in c]); out = []
    for z in zones:
        sub = [x for x, e in zip(c, it) if z in ZN.zone_of(x['computed_geometry']['coordinates'][1], x['computed_geometry']['coordinates'][0], (e[0] - 1507.82, e[1] - 757.76))]
        got = [x for x in pick(sub, per_zone, cell_m, seed) if x['id'] not in {y['id'] for y in out}]
        for x in got: x['_zone'] = z
        out += got; print('zone %-9s candidates %5d → %d' % (z, len(sub), len(got)))
    return out

def pick(idx, n, cell_m, seed):
    tz = ZoneInfo('Asia/Jerusalem'); cells = {}
    for x in idx:
        if x.get('camera_type') != 'perspective' or x.get('is_pano') or not x.get('computed_geometry'): continue
        t = datetime.datetime.fromtimestamp(x['captured_at'] / 1000, tz)
        if not 6 <= t.hour <= 18: continue   # אור יום (רינדור בשעת הצילום)
        lon, lat = x['computed_geometry']['coordinates']
        k = (int(lon * 111000 * math.cos(math.radians(31.8)) // cell_m), int(lat * 111000 // cell_m))
        if k not in cells or x['captured_at'] > cells[k]['captured_at']: cells[k] = x
    c = list(cells.values()); random.Random(seed).shuffle(c); return c[:n]

def main():
    jp = arg('jobs'); out = os.path.dirname(os.path.abspath(jp)); J = json.load(open(jp, encoding='utf-8'))
    n = int(arg('n', '30')); cell = float(arg('cell', '400')); V = arg('variants', 'A,B,C,D').split(',')
    bbox = tuple(float(v) for v in arg('bbox', ','.join(map(str, BBOX))).split(','))
    zs = [z for z in (arg('zones') or '').split(',') if z]
    if zs:   # אינדקס צפוף לכל אזור (הגבלת 2000 לבקשה חותכת תאים גדולים)
        sys.path.insert(0, HERE); import zones as ZN; idx, seen = [], set()
        for z in zs:
            zz = ZN.Z[z]; bb = zz['bbox'] if zz['type'] == 'bbox' else (lambda P: [min(p[0] for r in P for p in r), min(p[1] for r in P for p in r), max(p[0] for r in P for p in r), max(p[1] for r in P for p in r)])(zz['polygons']) if zz['type'] == 'polygons' else [34.615, zz['lat'][0], 34.655, zz['lat'][1]]
            for x in index(tuple(bb), step=0.006):
                if x['id'] not in seen: seen.add(x['id']); idx.append(x)
    else: idx = index(bbox)
    sel = pick_zones(idx, zs, int(arg('per-zone', '12')), float(arg('cell', '120')), int(arg('seed', '1'))) if zs else pick(idx, n, cell, int(arg('seed', '1')))
    os.makedirs(os.path.join(out, 'mapillary'), exist_ok=True); tz = ZoneInfo('Asia/Jerusalem'); jobs = []; credits = {}
    for x in sel:
        try: d = get(f"{API}/{x['id']}?fields={FIELDS_ONE}")
        except Exception as e: print('skip', x['id'], e); continue
        img = os.path.join(out, 'mapillary', d['id'] + '.jpg')
        if not os.path.exists(img):
            try: open(img, 'wb').write(urllib.request.urlopen(d['thumb_1024_url'], timeout=60).read())
            except Exception as e: print('no image', d['id'], e); continue
        im = cv2.imread(img)
        if im is None: continue
        H, W = im.shape[:2]; f = (d.get('camera_parameters') or [0.72])[0] or 0.72
        fh_long = 2 * math.degrees(math.atan(0.5 / f)); tl = math.tan(math.radians(fh_long / 2))
        fov_h, fov_v = (fh_long, 2 * math.degrees(math.atan(tl * H / W))) if W >= H else (2 * math.degrees(math.atan(tl * W / H)), fh_long)
        t = datetime.datetime.fromtimestamp(d['captured_at'] / 1000, tz)
        gl = d.get('geometry', {}).get('coordinates'); cl = d['computed_geometry']['coordinates']
        ig = wgs_to_itm(gl[1], gl[0]) if gl else None; ic = wgs_to_itm(cl[1], cl[0])
        hr, pr, rr = rot_pose(d['computed_rotation']) if d.get('computed_rotation') else (d.get('computed_compass_angle'), 0.0, 0.0)
        cr = (d.get('creator') or {}).get('username', '?'); credits[cr] = credits.get(cr, 0) + 1
        var = {'A': (ig, d.get('compass_angle') or 0, 0.0, 0.0, {'position_m': 10, 'heading_deg': 10, 'pitch_deg': 4}, 'GPS + מצפן המכשיר'),
               'B': (ic, d.get('computed_compass_angle'), 0.0, 0.0, {'position_m': 4, 'heading_deg': 3, 'pitch_deg': 4}, 'מיקום וכיוון SfM'),
               'C': (ic, hr, pr, rr, {'position_m': 4, 'heading_deg': 2, 'pitch_deg': 1.5}, 'סיבוב SfM מלא (כיוון+הטיה+גלגול)'),
               'D': (ic, hr, pr, 0.0, {'position_m': 4, 'heading_deg': 2, 'pitch_deg': 1.5}, 'סיבוב SfM בלי גלגול')}
        for v in V:
            pos, hd, pt, rl, sig, why = var[v]
            if pos is None or hd is None or (v == 'A' and not d.get('compass_angle')): continue
            wf = round(1.0 / (1 + (sig['heading_deg'] / 4.0) ** 2 + (sig['pitch_deg'] / 3.0) ** 2), 3)
            jobs.append({'id': 'm%s-%s' % (d['id'][-8:], v), 'kind': 'mapillary', 'group': d['id'], 'pose_variant': v, 'pose_variant_he': why, 'photo': img, 'compare': True, 'render': True,
                         'public_blurred': True,   # תמונה ציבורית שכבר מטושטשת (פנים/לוחיות) – לא דורשת פיקסול בדו"ח
                         'date': t.strftime('%Y-%m-%d'), 'time_il': t.strftime('%H:%M'), 'time_source': 'captured_at של Mapillary', 'weather': {'cloud': 0.2, 'aqi': 40, 'windSpeed': 3},
                         'pose': {'itm_real': {'E': round(pos['E'], 2), 'N': round(pos['N'], 2)}, 'heading_true_deg': round(hd % 360, 2), 'pitch_deg': round(pt, 2), 'roll_deg': round(rl, 2), 'cam_height_m': 1.6,
                                  'sources': {'position': why, 'heading': why, 'pitch': why}, 'sigma': sig},
                         'camera': {'fov_h_deg': round(fov_h, 2), 'fov_v_deg': round(fov_v, 2), 'source': 'camera_parameters של Mapillary'},
                         'confidence': {'overall': 'mapillary-' + v, 'weight_far': wf, 'weight_near': round(wf / (1 + (sig['position_m'] / 20.0) ** 2), 3)},
                         'zone': x.get('_zone'), 'mapillary': {'id': d['id'], 'creator': cr, 'url': 'https://www.mapillary.com/app/?pKey=' + d['id'], 'license': 'CC-BY-SA 4.0'}})
    J['jobs'] = [j for j in J['jobs'] if j.get('kind') != 'mapillary'] + jobs
    J['mapillary'] = {'zones': zs, 'index_size': len(idx), 'selected': len(sel), 'jobs': len(jobs), 'variants': V, 'credits': credits, 'license': 'CC-BY-SA 4.0 – Mapillary contributors'}
    json.dump(J, open(jp, 'w'), ensure_ascii=False, indent=1)
    print('mapillary: index %d · selected %d images · %d jobs (%s)' % (len(idx), len(sel), len(jobs), ','.join(V)))

if __name__ == '__main__':
    main()
