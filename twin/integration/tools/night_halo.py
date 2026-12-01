#!/usr/bin/env python3
"""צבע זוהר פנס הרחוב בצילומי הלילה של אריאל (30.11.2026). python3 -I integration/tools/night_halo.py
מרכז הפנס = מרכז הכתם הרווי הגדול (כל ערוץ ≥250, בלי 10% התחתונים – סימן המים). טבעות ברדיוס בפיקסלים (רזולוציה מלאה),
בלי פיקסלים רוויים; ממוצע ליניארי (sRGB→ליניארי), מנורמל לערוץ המרבי. כולל איזון לבן אוטומטי של המצלמה – משוער.
מדפיס JSON. הטבעות הפנימיות (40–120) הן הקרובות לצבע הפנס עצמו; החיצוניות מתערבבות בסצנה ומתחממות."""
import os, json, numpy as np, cv2
TWIN = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
RINGS = [(40, 80), (80, 120), (120, 260), (260, 400)]
def lin(c): c = c / 255.0; return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def measure(path):
    im = cv2.imread(path)[:, :, ::-1].astype(np.float32); h, w, _ = im.shape
    sat = (im.min(axis=2) >= 250).astype(np.uint8); sat[int(h * 0.9):, :] = 0
    n, lab, st, cen = cv2.connectedComponentsWithStats(sat); i = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])); cx, cy = cen[i]
    yy, xx = np.mgrid[0:h, 0:w]; r = np.hypot(xx - cx, yy - cy); ok = im.max(axis=2) < 250; out = {}
    for r0, r1 in RINGS:
        m = (r >= r0) & (r < r1) & ok; v = lin(im[m]).mean(0); out[f'{r0}-{r1}'] = {'rgb': [round(float(x), 3) for x in v / v.max()], 'n': int(m.sum())}
    return {'center_px': [int(cx), int(cy)], 'rings': out}
if __name__ == '__main__':
    res = {f: measure(os.path.join(TWIN, 'data', 'photos', f)) for f in ('night-2026-11-30-1.jpg', 'night-2026-11-30-3.jpg')}
    print(json.dumps(res, ensure_ascii=False, indent=1))
