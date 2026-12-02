"""יישור משוער של ענן הנקודות של כניסת עיריית אשדוד (ריצה iriya-test-2) לעולם התאום – בלי לסמוך על GPS לקנה מידה ולכיוון.
  python3 iriya_align.py RUN_DIR GPS_JSON
פלט: twin/recon/iriya_align.json (הטרנספורמציה + כל המספרים) ו-twin/integration/world/data/scans/iriya-2026-12-02.json (הענן לעולם).
שיטה (הכול משוער):
① "למעלה" = נורמל מישור הקרקע (RANSAC על הענן); בדיקה: ממוצע ה"למעלה" של המצלמות, וזווית מישור החזית מול האנך.
② מישור החזית = המישור האנכי הדומיננטי (RANSAC).
③ קנה מידה = דף A4 (210×297 מ"מ) שעליו עומד בקבוק הקולה: פינות הדף זוהו בתמונות (סף בהירות + 4 קווים, ראו PAPER_PX),
   הוטלו ממרכז המצלמה אל מישור הקרקע, ונמדדו צלעות הדף ביחידות השחזור. טריאנגולציה בין תמונות נכשלה (בסיס קצר, קרניים כמעט מקבילות).
④ כיוון = קו החזית בענן ↔ צלע 0 של טביעת "עיריית אשדוד" (w348041566), הצלע הדרומית־מערבית שפונה לרחבה.
⑤ הזזה = הקצה השמאלי של החזית (מגדל עגול, לפי התמונות) על הקודקוד המערבי של הצלע; הקרקע של הענן = 0 → הגובה מהעולם (W.H בעוגן).
GPS משמש רק לבדיקת שפיות (השארית נרשמת), לא לקביעת הטרנספורמציה."""
import sys, os, json, math, base64, gzip
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WORLD = os.path.join(HERE, '..', 'integration', 'world')
OUT_ALIGN = os.path.join(HERE, 'iriya_align.json')
OUT_SCAN = os.path.join(WORLD, 'data', 'scans', 'iriya-2026-12-02.json')
A4 = (0.297, 0.210)
SAMPLE_OFF = (1507.82, 757.76)            # ITM אמיתי = דגימה + היסט (js/itm.js)
BLD_ID, TILE = 'w348041566', '164_632'     # "עיריית אשדוד" באריח הדגימה
EDGE = 0                                   # צלע 0 של הטבעת: מהקודקוד המערבי אל ה"חרטום" הדרומי
# פינות דף ה-A4 בפיקסלים של התמונה המקורית (3000×4000), זוהו אוטומטית (סף + RANSAC של 4 קווים) ונבדקו בעין.
# p0003, p0007, p0008 נפסלו: p0003/p0007 נותנים קנה מידה הזוי (תנוחת המצלמה בהן חשודה – גובה מצלמה שלילי/0.1), ב-p0008 הצל חתך את הדף.
PAPER_PX = {
    'f0003.jpg': [[1493.1, 1842.6], [1725.5, 1872.4], [1610.0, 1997.1], [1342.7, 1962.9]],   # p0004
    'f0004.jpg': [[1538.9, 2735.4], [1776.2, 2777.0], [1658.3, 2909.9], [1384.5, 2860.5]],   # p0005
    'f0005.jpg': [[1718.8, 2472.2], [1816.4, 2494.4], [1763.3, 2542.0], [1658.1, 2518.8]],   # p0006
}
ORIG_W = 3000
rng = np.random.default_rng(0)


def ransac_plane(P, ok, th, it=4000):
    best = (0, None)
    for _ in range(it):
        s = P[rng.choice(len(P), 3, replace=False)]; n = np.cross(s[1] - s[0], s[2] - s[0]); L = np.linalg.norm(n)
        if L < 1e-9: continue
        n = n / L
        if not ok(n): continue
        d = -n @ s[0]; inl = np.abs(P @ n + d) < th
        if inl.sum() > best[0]: best = (int(inl.sum()), (n, d, inl))
    n, d, inl = best[1]; m = P[inl].mean(0); _, _, vt = np.linalg.svd(P[inl] - m); n2 = vt[2] * np.sign(vt[2] @ n)
    return n2, float(-n2 @ m), inl                                    # ליטוש: SVD על הפנימיים


def ray(c, u, v):
    f, cx, cy, k = c['params']; xd, yd = (u - cx) / f, (v - cy) / f; xu, yu = xd, yd
    for _ in range(20): r2 = xu * xu + yu * yu; xu, yu = xd / (1 + k * r2), yd / (1 + k * r2)
    d = np.array(c['R']).T @ np.array([xu, yu, 1.0]); return np.array(c['C']), d / np.linalg.norm(d)


def footprint():
    v = json.loads(gzip.decompress(open(os.path.join(WORLD, 'data', 'tiles', 'v', TILE + '.json.gz'), 'rb').read()))
    b = next(b for b in v['b'] if b['i'] == BLD_ID); x, y = v['o']; p = []
    for i in range(0, len(b['r'][0]), 2): x += b['r'][0][i] / 10; y += b['r'][0][i + 1] / 10; p.append((x + SAMPLE_OFF[0], y + SAMPLE_OFF[1]))
    return b, np.array(p)


def itm_from_wgs84(lat, lon):
    import subprocess
    js = os.path.join(WORLD, 'js', 'itm.js')
    r = json.loads(subprocess.run(['node', '-e', f"console.log(JSON.stringify(require({json.dumps(js)}).wgs84ToItm({lat},{lon})))"], capture_output=True, text=True, check=True).stdout)
    return r['E'], r['N']


def main(run, gps_path):
    cams = json.load(open(os.path.join(run, 'cameras.json'))); meta = json.load(open(os.path.join(run, 'frames_meta.json')))
    z = np.load(os.path.join(run, 'points.npz')); X, rgb = z['xyz'].astype(np.float64), z['rgb']
    cam = {c['name']: c for c in cams}; C = np.array([c['C'] for c in cams])
    med = float(np.median(np.linalg.norm(X - np.median(X, 0), axis=1))); th = 0.02 * med
    # ① אנך מהמצלמות (בדיקה בלבד)
    upc = np.mean([np.array(c['R']).T @ [0, -1.0, 0] for c in cams], 0); upc /= np.linalg.norm(upc)
    # ① קרקע: מישור שהנורמל שלו בטווח 20° מהאנך של המצלמות
    n, d, gin = ransac_plane(X, lambda q: abs(q @ upc) > 0.94, th)
    if n @ upc < 0: n, d = -n, -d
    # ② חזית: מישור אנכי (ביחס לקרקע) על שאר הנקודות
    rest = np.where(~gin)[0]; fm, fd, fin_r = ransac_plane(X[rest], lambda q: abs(q @ n) < 0.1, th)
    fac_tilt = math.degrees(math.asin(abs(float(fm @ n))))
    m = fm - (fm @ n) * n; m /= np.linalg.norm(m)
    if np.median(C @ m) > np.median(X[rest[fin_r]] @ m): m = -m      # m = מהמצלמות אל החזית
    r = np.cross(m, n)                                                  # ימין של צופה שמביט אל החזית
    B = np.stack([r, m, n])                                             # בסיס ימני: r×m = n
    def loc(Y): Q = Y @ B.T; Q[:, 2] += d; return Q                    # (ימין, עומק אל החזית, גובה מעל הקרקע) ביחידות השחזור
    P, Cl = loc(X), loc(C)
    fac_depth = float(np.median(P[rest[fin_r], 1]))
    # ③ קנה מידה מדף A4
    a4 = {}
    for fn, corners in PAPER_PX.items():
        c = cam[fn]; s = c['w'] / (ORIG_W if c['w'] < c['h'] else 4000)
        Q = []
        for u, v in corners:
            Cc, dd = ray(c, u * s, v * s); t = -(n @ Cc + d) / (n @ dd); Q.append(Cc + t * dd)
        L = [float(np.linalg.norm(Q[k] - Q[(k + 1) % 4])) for k in range(4)]
        a, b = (L[0] + L[2]) / 2, (L[1] + L[3]) / 2; lo, sh = max(a, b), min(a, b)
        a4[fn] = {'sides_units': [round(x, 4) for x in L], 'long_short_ratio': round(lo / sh, 3), 'm_per_unit': round((A4[0] / lo + A4[1] / sh) / 2, 4),
                  'camera_height_units': round(float(n @ np.array(c['C']) + d), 3)}
    sv = np.array([v['m_per_unit'] for v in a4.values()]); S = float(sv.mean())
    # אומדנים חלופיים לקנה מידה
    stand = [fn for fn in cam if int(fn[1:5]) >= 8]                     # p0009 ואילך: צילומים בעמידה (לפי התמונות)
    hstand = float(np.median([Cl[i, 2] for i, c in enumerate(cams) if c['name'] in stand]))
    fb, ring = footprint(); e0, e1 = ring[EDGE], ring[(EDGE + 1) % len(ring)]
    edge_len = float(np.linalg.norm(e1 - e0))
    fx = P[rest[fin_r]]; slab = fx[(fx[:, 2] > 0.3) & (fx[:, 2] < 12)]
    left_x = float(np.percentile(fx[fx[:, 2] > 5, 0], 2))                # עמוד/מגדל עגול = הקצה השמאלי (ימין שלילי); נבדק בהטלה על p0005
    right_x = float(np.percentile(slab[:, 0], 98))
    alt = {'a4_mean': round(S, 4), 'a4_std': round(float(sv.std()), 4),
           'camera_height_1.5m': round(1.5 / hstand, 3), 'camera_height_1.3m': round(1.3 / hstand, 3), 'standing_camera_height_units': round(hstand, 3),
           'facade_width_vs_edge (upper bound: the cloud covers at most the whole edge)': round(edge_len / (right_x - left_x), 3),
           'facade_width_units': round(right_x - left_x, 3), 'edge_len_m': round(edge_len, 2)}
    # ④ כיוון: m (אל החזית) ↔ −נורמל חיצוני של הצלע; r ↔ כיוון הצלע מהמערב אל החרטום
    u = (e1 - e0) / edge_len                                            # (E,N)
    o = np.array([u[1], -u[0]])                                         # נורמל ימני; הטבעת נגד כיוון השעון → החוצה
    ring_area = 0.5 * sum(ring[i, 0] * ring[(i + 1) % len(ring), 1] - ring[(i + 1) % len(ring), 0] * ring[i, 1] for i in range(len(ring)))
    if ring_area < 0: o = -o
    fwd = -o                                                            # צופה ברחבה מביט אל הבניין
    right = np.array([fwd[1], -fwd[0]])                                 # ימין בתוך (E,N): סיבוב של −90°
    heading = math.degrees(math.atan2(fwd[0], fwd[1])) % 360           # אזימוט המבט אל החזית (מצפון, עם כיוון השעון)
    # ⑤ הזזה: הקצה השמאלי של החזית ↔ קודקוד הצלע שמשמאל לצופה
    left_vertex = e0 if (e0 - e1) @ right < 0 else e1
    def to_en(Q):   # (ימין, עומק, גובה) ביחידות → (E, N, גובה) במטרים
        dx = (Q[:, 0] - left_x) * S; dy = (Q[:, 1] - fac_depth) * S
        EN = left_vertex + np.outer(dx, right) + np.outer(dy, fwd); return EN, Q[:, 2] * S
    # עוגן: 4 מ' לפני אמצע החזית בענן (על הרחבה)
    mid_x = (left_x + right_x) / 2
    A = to_en(np.array([[mid_x, fac_depth, 0.0]]))[0][0] - 4.0 * fwd
    E0, N0 = float(A[0]), float(A[1])
    EN, Hh = to_en(P); ENc, Hc = to_en(Cl)
    sc = np.c_[EN[:, 0] - E0, Hh, -(EN[:, 1] - N0)]                     # סצנה: x=מזרח, y=למעלה, z=דרום
    scc = np.c_[ENc[:, 0] - E0, Hc, -(ENc[:, 1] - N0)]
    # מתחת לקרקע: אשכול ב-−2.2 מ' = השתקפויות של אורות וחזית בריצוף המבריק (לילה) – לא גאומטריה אמיתית
    below = sc[:, 1] < -0.5
    keep = (np.linalg.norm(sc[:, [0, 2]], axis=1) < 80) & ~below & (sc[:, 1] < 40)
    # בדיקת שפיות מול GPS (לא משמש ליישור)
    order = [f['name'] for f in meta]; gps = json.load(open(gps_path)); res = []
    for i, c in enumerate(cams):
        nm = order[int(c['name'][1:5])]
        if nm in gps:
            gE, gN = itm_from_wgs84(*gps[nm]); res.append((nm, float(math.hypot(ENc[i, 0] - gE, ENc[i, 1] - gN)), ENc[i, 0] - gE, ENc[i, 1] - gN))
    gE = np.mean([itm_from_wgs84(*v)[0] for v in gps.values()]); gN = np.mean([itm_from_wgs84(*v)[1] for v in gps.values()])
    camE, camN = float(ENc[:, 0].mean()), float(ENc[:, 1].mean())
    q = np.clip(np.round(sc[keep] * 100), -32767, 32767).astype('<i2'); qc = np.clip(np.round(scc * 100), -32767, 32767).astype('<i2')
    status = 'משוער: קנה מידה מדף A4 (3 תמונות), כיוון מטביעת הבניין בעולם, מיקום לאורך החזית לפי פינת המגדל; לא אומת מול מדידה'
    scan = {'name': 'כניסת עיריית אשדוד – ענן נקודות (משוער)', 'date': '2026-12-02', 'E0': round(E0, 2), 'N0': round(N0, 2), 'frame': 'ITM אמיתי (EPSG:2039)',
            'n': int(keep.sum()), 'unit': 'cm', 'axes': 'x=מזרח, y=למעלה (מהקרקע), z=דרום',
            'xyz': base64.b64encode(q.tobytes()).decode(), 'rgb': base64.b64encode(rgb[keep].astype(np.uint8).tobytes()).decode(),
            'cams': base64.b64encode(qc.tobytes()).decode(), 'ncams': int(len(qc)), 'status': status, 'align': 'twin/recon/iriya_align.json'}
    align = {'run': 'iriya-test-2', 'status': status,
             'transform': {'scale_m_per_unit': round(S, 4), 'view_heading_deg_from_north': round(heading, 2),
                           'facade_outward_azimuth_deg': round((heading + 180) % 360, 2), 'anchor_E0': round(E0, 2), 'anchor_N0': round(N0, 2),
                           'up_sfm': np.round(n, 5).tolist(), 'ground_d_sfm': round(d, 5), 'basis_rows_sfm(right,depth,up)': np.round(B, 5).tolist(),
                           'facade_depth_units': round(fac_depth, 4), 'facade_left_x_units': round(left_x, 4), 'facade_right_x_units': round(right_x, 4),
                           'left_vertex_itm': np.round(left_vertex, 2).tolist(),
                           'recipe': 'Q=(B·X); Q.z+=ground_d; E,N = left_vertex + (Q.x−left_x)·S·right + (Q.y−facade_depth)·S·fwd; height = Q.z·S'},
             'checks': {'ground_inliers': int(gin.sum()), 'ground_vs_camera_up_deg': round(math.degrees(math.acos(min(1, float(n @ upc)))), 2),
                        'facade_inliers': int(fin_r.sum()), 'facade_tilt_from_vertical_deg': round(fac_tilt, 2),
                        'camera_heights_m': {c['name']: round(float(Cl[i, 2] * S), 2) for i, c in enumerate(cams)},
                        'gps_residual_m_median': round(float(np.median([x[1] for x in res])), 1), 'gps_residual_m_max': round(float(max(x[1] for x in res)), 1),
                        'gps_mean_minus_camera_mean_m': [round(float(gE - camE), 1), round(float(gN - camN), 1)]},
             'scale_estimates_m_per_unit': alt, 'a4_per_photo': a4,
             'footprint': {'id': BLD_ID, 'name': fb['n'], 'edge_index': EDGE, 'edge_itm': [np.round(e0, 2).tolist(), np.round(e1, 2).tolist()], 'edge_len_m': round(edge_len, 2), 'outward_normal_EN': np.round(o, 4).tolist()},
             'assumptions': ['הרחבה מישורית סביב הדף (שארית מישור הקרקע ≈0.01–0.03 יחידות עד 20 יחידות)',
                             'הדף שטוח על הקרקע ובגודל A4 מלא; פינה מוסתרת בבקבוק משוחזרת מחיתוך קווים',
                             'החזית בתמונות = צלע 0 (דרום־מערב) של הטביעה: מימין לצופה הבניין ממשיך ונסוג (p0008), משמאל המגדל העגול ושטח פתוח (p0007)',
                             'הקצה השמאלי של החזית בענן (המגדל) = הקודקוד המערבי של הצלע; אי־ודאות לאורך החזית ±3 מ\'',
                             'טביעת הבניין בעולם (OSM) נכונה בכיוון ובמיקום; היסט הדגימה 1507.82/757.76'],
             'points_kept': int(keep.sum()), 'points_total': int(len(X)), 'points_dropped_below_ground_reflections': int(below.sum())}
    os.makedirs(os.path.dirname(OUT_SCAN), exist_ok=True)
    json.dump(scan, open(OUT_SCAN, 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(align, open(OUT_ALIGN, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({k: align[k] for k in ('transform', 'checks', 'scale_estimates_m_per_unit')}, ensure_ascii=False, indent=1))
    print('a4', json.dumps(a4)); print('gps', [(x[0], round(x[1], 1)) for x in res]); print('bytes', os.path.getsize(OUT_SCAN))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
