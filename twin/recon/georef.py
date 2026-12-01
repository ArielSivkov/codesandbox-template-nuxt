"""ייחוס גיאוגרפי משוער של שחזור לפי ה-GPS שבתמונות (EXIF), ויצוא ענן נקודות לעולם.
  python3 georef.py RUN_DIR GPS_JSON OUT_JSON [--name "..."]
RUN_DIR: cameras.json + points.npz + frames_meta.json מריצת recon_scan.py.
GPS_JSON: {"<שם הפריים במסד>": [lat, lon], ...} – רק לתמונות שיש להן GPS.
שיטה: ① "למעלה" = ממוצע כיוון ה"למעלה" של המצלמות (משוער: הטלפון מוחזק זקוף בערך).
② התאמת דמיון דו־ממדית (קנה מידה, סיבוב סביב האנך, הזזה) בין מרכזי המצלמות במישור לבין ה-GPS ב-ITM (Umeyama, בלי שיקוף).
③ גובה: מרכזי המצלמות בממוצע 1.5 מ' מעל הקרקע (משוער: גובה יד).
הכול משוער: GPS של טלפון סוטה כמה מטרים, ולכן גם קנה המידה והכיוון. השארית של ההתאמה נרשמת בקובץ.
פלט בצירי הסצנה של העולם: x = מזרח, y = למעלה, z = דרום, במטרים יחסית לעוגן (E0, N0) ב-ITM אמיתי."""
import sys, os, json, math, base64, argparse
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'integration', 'world', 'js'))
EYE_H = 1.5


def itm_from_wgs84(lat, lon):
    # המרה דרך מודול ה-ITM של העולם (node) – אותה המרה שהעולם משתמש בה
    import subprocess
    js = os.path.join(HERE, '..', 'integration', 'world', 'js', 'itm.js')
    out = subprocess.run(['node', '-e', f"const I=require({json.dumps(js)});const r=I.wgs84ToItm({lat},{lon});console.log(JSON.stringify(r))"], capture_output=True, text=True, check=True).stdout
    r = json.loads(out); return r['E'], r['N']


def rot_to_up(up):
    up = up / np.linalg.norm(up); y = np.array([0.0, 1.0, 0.0]); v = np.cross(up, y); s = np.linalg.norm(v); c = float(up @ y)
    if s < 1e-9: return np.eye(3) if c > 0 else np.diag([1.0, -1.0, -1.0])
    k = v / s; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + s * K + (1 - c) * K @ K


def umeyama2d(src, dst):
    """dst ≈ s·R·src + t, R סיבוב בלבד (בלי שיקוף)."""
    ms, md = src.mean(0), dst.mean(0); a, b = src - ms, dst - md
    U, S, Vt = np.linalg.svd(b.T @ a / len(src)); d = np.sign(np.linalg.det(U @ Vt)); D = np.diag([1.0, d])
    R = U @ D @ Vt; s = float((S * np.diag(D)).sum() / (a ** 2).sum() * len(src)); t = md - s * R @ ms
    return s, R, t, d < 0


def georef(run, gps, name):
    cams = json.load(open(os.path.join(run, 'cameras.json'))); meta = json.load(open(os.path.join(run, 'frames_meta.json')))
    z = np.load(os.path.join(run, 'points.npz')); xyz, rgb = z['xyz'].astype(np.float64), z['rgb']
    order = [f['name'] for f in meta]                       # f%04d בשחזור = הסדר של רשימת הפריימים
    up = np.mean([np.array(c['R']).T @ np.array([0.0, -1.0, 0.0]) for c in cams], axis=0); Rup = rot_to_up(up)
    C = {c['name']: Rup @ np.array(c['C']) for c in cams}
    pairs = []
    for fn, c in C.items():
        i = int(fn[1:5]) if fn.startswith('f') else None
        if i is None or i >= len(order) or order[i] not in gps: continue
        lat, lon = gps[order[i]]; E, N = itm_from_wgs84(lat, lon); pairs.append((order[i], c, E, N))
    if len(pairs) < 3: raise SystemExit(f'צריך לפחות 3 מצלמות רשומות עם GPS, יש {len(pairs)}')
    E0 = float(np.mean([p[2] for p in pairs])); N0 = float(np.mean([p[3] for p in pairs]))
    src = np.array([[p[1][0], p[1][2]] for p in pairs]); dst = np.array([[p[2] - E0, -(p[3] - N0)] for p in pairs])   # סצנה: x=מזרח, z=דרום
    s, R2, t, reflect = umeyama2d(src, dst)
    res = np.linalg.norm((s * (R2 @ src.T)).T + t - dst, axis=1)
    spread = float(np.sqrt(((dst - dst.mean(0)) ** 2).sum(1).mean()))
    R3 = np.array([[R2[0, 0], 0, R2[0, 1]], [0, 1, 0], [R2[1, 0], 0, R2[1, 1]]])
    def tf(p):  # SfM → סצנה
        q = (Rup @ p.T).T * s; q = (R3 @ q.T).T; q[:, 0] += t[0]; q[:, 2] += t[1]; return q
    camH = np.array([tf(np.array([c]))[0, 1] for c in C.values()]); ground = float(np.median(camH)) - EYE_H
    P = tf(xyz); P[:, 1] -= ground
    keep = np.linalg.norm(P[:, [0, 2]], axis=1) < 150; P, rgb = P[keep], rgb[keep]
    q = np.clip(np.round(P * 100), -32767, 32767).astype('<i2')
    camsOut = np.clip(np.round(np.array([tf(np.array([c]))[0] - [0, ground, 0] for c in C.values()]) * 100), -32767, 32767).astype('<i2')
    out = {'name': name, 'E0': round(E0, 2), 'N0': round(N0, 2), 'n': int(len(P)), 'unit': 'cm', 'axes': 'x=מזרח, y=למעלה (מהקרקע), z=דרום',
           'xyz': base64.b64encode(q.tobytes()).decode(), 'rgb': base64.b64encode(rgb.astype(np.uint8).tobytes()).decode(),
           'cams': base64.b64encode(camsOut.tobytes()).decode(), 'ncams': int(len(camsOut)),
           'fit': {'gps_cameras': len(pairs), 'registered_cameras': len(C), 'scale_m_per_unit': round(s, 4), 'yaw_deg': round(math.degrees(math.atan2(R2[1, 0], R2[0, 0])), 1),
                   'residual_m_median': round(float(np.median(res)), 2), 'residual_m_max': round(float(res.max()), 2), 'gps_spread_m': round(spread, 2), 'reflection_preferred': bool(reflect),
                   'eye_height_m': EYE_H, 'dropped_far_points': int((~keep).sum())},
           'status': 'משוער: מיקום, כיוון וקנה מידה מ-GPS של טלפון (סטייה של כמה מטרים); לא אומת מול מדידה'}
    return out


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('run'); a.add_argument('gps'); a.add_argument('out'); a.add_argument('--name', default='סריקה'); a = a.parse_args()
    o = georef(a.run, json.load(open(a.gps)), a.name)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True); json.dump(o, open(a.out, 'w'), ensure_ascii=False)
    print(json.dumps({k: o[k] for k in ('E0', 'N0', 'n', 'ncams', 'fit')}, ensure_ascii=False))
