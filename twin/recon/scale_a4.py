# -*- coding: utf-8 -*-
"""קנה מידה מטרי לשחזור SfM מדף A4 רגיל שמונח בסצנה.

שחזור SfM (pycolmap) יוצא ביחידות שרירותיות. דף A4 (210×297 מ"מ, ISO 216) שנראה בכמה פריימים
נותן את המטרים: מזהים את 4 הפינות בכל תמונה, משלשים אותן בעזרת מצלמות השחזור, בודקים שיצא
מלבן מישורי ביחס 210:297, ומחשבים מטר-ליחידת-שחזור עם אי-ודאות.

תלויות: numpy, pillow בלבד. (pycolmap לא נדרש; יש ממירים מהאובייקטים שלו.)

מוסכמות (pycolmap / COLMAP) – נבדקו מול pycolmap 4.2.1 ב-test_scale_a4.py:
  * תנוחת תמונה היא cam_from_world:  x_cam = R · X_world + t.  מרכז המצלמה בעולם: C = −Rᵀ·t.
  * המצלמה מביטה לכיוון +Z, ציר x ימינה, ציר y למטה.
  * פיקסל: (u, v) = (fx·x_d + cx, fy·y_d + cy), כש-(x_d, y_d) הן הקואורדינטות המנורמלות אחרי עיוות.
    מרכז הפיקסל השמאלי-עליון הוא (0.5, 0.5) – לא (0, 0). כל הפינות כאן באותה מוסכמה.
  * קווטרניון: pycolmap.Rotation3d.quat הוא [x, y, z, w]; בקובצי images.txt הסדר הוא QW QX QY QZ.

מה אי אפשר לדעת (מפורט ב-README):
  * A5/A3 הם בדיוק באותו יחס צלעות (√2) כמו A4. הגודל המוחלט הוא בדיוק מה שמניחים, ולכן שום בדיקה
    גיאומטרית – לא בתמונה אחת ולא בכמה – לא מבדילה ביניהם. רק מקור קנה-מידה חיצוני (GPS, מדידת סרט).
  * Letter (215.9×279.4, יחס 1.294) שונה מ-A4 (1.414) ב-8.5%: בתמונה אחת זה ניתן להבחנה רק כשהדף גדול
    מספיק בתמונה; אחרת הדגל letter_ambiguous דולק. בשילוש מכמה תמונות זה נדחה.
  * חלון/לוח בהיר וחלק שיחס הצלעות שלו במקרה ~1.41 ייראה כמו דף. הגרסה המודפסת (מסגרת שחורה) פותרת.

הרצה:  python3 scale_a4.py target   → מייצר a4_target.png / a4_target.pdf
        python3 scale_a4.py table    → טבלת רגישות (מונטה-קרלו על גיאומטריה סינתטית)
        python3 scale_a4.py detect תמונה.jpg
"""
import math
import sys

import numpy as np
from PIL import Image

A4_M = (0.210, 0.297)            # ISO 216
LETTER_M = (0.2159, 0.2794)      # 8.5×11 אינץ'
# הדף המודפס: מסגרת שחורה; המלבן הלבן הפנימי הוא ייחוס המידה. מ"מ מפינת הדף השמאלית-עליונה.
TARGET_PAGE_MM = (210.0, 297.0)
TARGET_INNER_MM = (30.0, 33.0, 180.0, 273.0)     # x0, y0, x1, y1 → 150×240 מ"מ (יחס 1.6)
TARGET_MARGIN_MM = 10.0                          # שוליים לבנים חיצוניים (מדפסת לא מדפיסה עד הקצה)
TARGET_INNER_M = (0.150, 0.240)
TARGET_BAND_MM = dict(side=20.0, top=23.0, bottom=14.0)   # הפס העליון עבה יותר = סימן כיוון

# סובלנות חיתוך של ISO 216 לממדים 150–600 מ"מ: ±2 מ"מ (מהזיכרון; לא אומת מול נוסח התקן).
PAPER_TOL_MM = 2.0
# רצפת שגיאת פינה (פיקסלים, 1σ לציר). נמדד על תמונות סינתטיות בלבד – ראה README. לא אומת על צילום אמיתי.
SIGMA_PX_DEFAULT = 0.30
# תקרה לאי-ודאות יחס הצלעות (ln, 1σ) שמעליה תמונה אחת לעולם לא "מאמתת" צורה. בפועל התנאי המחמיר הוא
# שלילת Letter: חלון הקבלה ‎±(2σ+0.02)‎ סביב ln√2 חייב לא לכלול את Letter (‎−8.5%) → σ ≲ 0.03.
MAX_ASPECT_SIGMA_LN = 0.06


# ───────────────────────────── מצלמה ותנוחה ─────────────────────────────

class Camera:
    """מודל מצלמה בשמות ובסדר הפרמטרים של COLMAP."""
    N_PARAMS = {"SIMPLE_PINHOLE": 3, "PINHOLE": 4, "SIMPLE_RADIAL": 4, "RADIAL": 5, "OPENCV": 8}

    def __init__(self, model, params, width=0, height=0):
        model = getattr(model, "name", model)
        if model not in self.N_PARAMS:
            raise ValueError("מודל מצלמה לא נתמך: %r (נתמכים: %s)" % (model, ", ".join(self.N_PARAMS)))
        p = np.asarray(params, float).ravel()
        if len(p) != self.N_PARAMS[model]:
            raise ValueError("ל-%s דרושים %d פרמטרים, התקבלו %d" % (model, self.N_PARAMS[model], len(p)))
        self.model, self.params, self.width, self.height = model, p, int(width), int(height)
        if model in ("SIMPLE_PINHOLE", "SIMPLE_RADIAL", "RADIAL"):
            self.fx = self.fy = p[0]; self.cx, self.cy = p[1], p[2]; self.dist = p[3:]
        else:
            self.fx, self.fy, self.cx, self.cy = p[:4]; self.dist = p[4:]

    @property
    def f(self):
        return 0.5 * (self.fx + self.fy)

    def _distort(self, x, y):
        d, r2 = self.dist, x * x + y * y
        if self.model in ("SIMPLE_PINHOLE", "PINHOLE"):
            return x, y
        if self.model == "SIMPLE_RADIAL":
            k = 1 + d[0] * r2
            return x * k, y * k
        if self.model == "RADIAL":
            k = 1 + d[0] * r2 + d[1] * r2 * r2
            return x * k, y * k
        k = 1 + d[0] * r2 + d[1] * r2 * r2          # OPENCV: k1 k2 p1 p2
        return (x * k + 2 * d[2] * x * y + d[3] * (r2 + 2 * x * x),
                y * k + d[2] * (r2 + 2 * y * y) + 2 * d[3] * x * y)

    def from_normalized(self, xn):
        """קואורדינטות מנורמלות (x/z, y/z) → פיקסלים."""
        xn = np.asarray(xn, float)
        xd, yd = self._distort(xn[..., 0], xn[..., 1])
        return np.stack([self.fx * xd + self.cx, self.fy * yd + self.cy], -1)

    def to_normalized(self, px):
        """פיקסלים → קואורדינטות מנורמלות בלי עיוות (איטרציית נקודת-שבת)."""
        px = np.asarray(px, float)
        xd, yd = (px[..., 0] - self.cx) / self.fx, (px[..., 1] - self.cy) / self.fy
        if self.model in ("SIMPLE_PINHOLE", "PINHOLE"):
            return np.stack([xd, yd], -1)
        x, y = xd.copy(), yd.copy()
        for _ in range(25):
            dx, dy = self._distort(x, y)
            x, y = x + (xd - dx), y + (yd - dy)
        return np.stack([x, y], -1)


def camera_from_pycolmap(cam):
    return Camera(cam.model, cam.params, cam.width, cam.height)


def rot_from_quat_xyzw(q):
    """קווטרניון בסדר של pycolmap.Rotation3d.quat → מטריצת סיבוב."""
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def rot_from_quat_wxyz(q):
    """קווטרניון בסדר של images.txt (QW QX QY QZ)."""
    q = np.asarray(q, float)
    return rot_from_quat_xyzw([q[1], q[2], q[3], q[0]])


def pose_from_pycolmap(image):
    """(R, t) של cam_from_world מתוך pycolmap.Image (תכונה או מתודה, לפי הגרסה)."""
    cfw = image.cam_from_world
    cfw = cfw() if callable(cfw) else cfw
    return np.asarray(cfw.rotation.matrix(), float), np.asarray(cfw.translation, float)


def camera_center(R, t):
    return -np.asarray(R, float).T @ np.asarray(t, float)


def project(camera, R, t, X):
    """נקודות עולם (…,3) → פיקסלים (…,2).  x_cam = R·X + t."""
    Xc = np.asarray(X, float) @ np.asarray(R, float).T + np.asarray(t, float)
    return camera.from_normalized(Xc[..., :2] / Xc[..., 2:3])


# ───────────────────────────── עזרי תמונה ─────────────────────────────

def load_gray(img):
    """נתיב / PIL / מערך → בהירות float32 בטווח 0..1.  לא מסובבים לפי EXIF (ראה README: לא אומת)."""
    if isinstance(img, str):
        img = Image.open(img)
    if isinstance(img, Image.Image):
        img = np.asarray(img.convert("L"), np.float32) / 255.0
    a = np.asarray(img)
    if a.ndim == 3:
        a = a[..., :3].astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    a = a.astype(np.float32)
    return a / 255.0 if a.max() > 1.5 else a


def _bilinear(G, x, y):
    """דגימה בקואורדינטות פיקסל של COLMAP (מרכז הפיקסל הראשון ב-0.5)."""
    h, w = G.shape
    xf = np.clip(np.asarray(x, float) - 0.5, 0, w - 1.001)
    yf = np.clip(np.asarray(y, float) - 0.5, 0, h - 1.001)
    x0, y0 = xf.astype(int), yf.astype(int)
    ax, ay = xf - x0, yf - y0
    return (G[y0, x0] * (1 - ax) * (1 - ay) + G[y0, x0 + 1] * ax * (1 - ay)
            + G[y0 + 1, x0] * (1 - ax) * ay + G[y0 + 1, x0 + 1] * ax * ay)


def _box(G, r):
    """ממוצע חלון (2r+1)² דרך תמונה אינטגרלית."""
    h, w = G.shape
    P = np.pad(G, r, mode="edge").astype(np.float64)
    S = np.zeros((h + 2 * r + 1, w + 2 * r + 1))
    S[1:, 1:] = P.cumsum(0).cumsum(1)
    k = 2 * r + 1
    return ((S[k:, k:] - S[:-k, k:] - S[k:, :-k] + S[:-k, :-k]) / (k * k)).astype(np.float32)


def _components(mask, min_area, max_area, max_runs=60000):
    """רכיבי קשירות (4-שכנות) לפי רצפים אופקיים. מחזיר לכל רכיב: שטח, ונקודות קצה לכל שורה."""
    h, w = mask.shape
    m = np.zeros((h, w + 2), np.int8)
    m[:, 1:-1] = mask
    d = np.diff(m, axis=1)
    r0, c0 = np.nonzero(d == 1)
    _, c1 = np.nonzero(d == -1)
    n = len(r0)
    if n == 0 or n > max_runs:
        return []
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    rs = np.searchsorted(r0, np.arange(h + 1)).tolist()
    a0, a1 = c0.tolist(), c1.tolist()
    for y in range(1, h):
        a, ae, b, be = rs[y - 1], rs[y], rs[y], rs[y + 1]
        while a < ae and b < be:
            if a0[a] < a1[b] and a0[b] < a1[a]:
                ra, rb = find(a), find(b)
                if ra != rb:
                    parent[rb] = ra
            if a1[a] < a1[b]:
                a += 1
            else:
                b += 1
    roots = np.array([find(i) for i in range(n)])
    area = np.bincount(roots, weights=(c1 - c0), minlength=n)
    out = []
    for r in np.nonzero((area >= min_area) & (area <= max_area))[0]:
        s = roots == r
        rr, cc0, cc1 = r0[s], c0[s], c1[s]
        if rr.min() <= 0 or rr.max() >= h - 1 or cc0.min() <= 0 or cc1.max() >= w:
            continue                                  # נוגע בשולי התמונה – דף חתוך לא שמיש
        out.append((float(area[r]), rr, cc0, cc1))
    return out


def _hull(pts):
    """קמור (monotone chain). pts: N×2. מחזיר קודקודים בסדר מחזורי."""
    pts = np.unique(pts, axis=0)
    if len(pts) < 3:
        return pts.astype(float)
    P = pts.tolist()

    def half(seq):
        o = []
        for p in seq:
            while len(o) >= 2 and ((o[-1][0] - o[-2][0]) * (p[1] - o[-2][1])
                                   - (o[-1][1] - o[-2][1]) * (p[0] - o[-2][0])) <= 0:
                o.pop()
            o.append(p)
        return o

    lo, up = half(P), half(P[::-1])
    return np.array(lo[:-1] + up[:-1], float)


def _poly_area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def _quad_from_hull(H):
    """מצמצם את הקמור ל-4 קודקודים: בכל צעד מסירים את הקודקוד שהסרתו מאבדת הכי פחות שטח (Visvalingam).
    (הכלל "הנקודה הרחוקה ביותר" נכשל בפרספקטיבה חזקה, כשצלע ארוכה מהאלכסון.)"""
    P = np.asarray(H, float)
    while len(P) > 4:
        a, c = np.roll(P, 1, 0), np.roll(P, -1, 0)
        tri = np.abs((P[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (P[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]))
        P = np.delete(P, int(np.argmin(tri)), 0)
    return P if _poly_area(P) > 0 else P[::-1].copy()   # שטח חיובי בציר y-למטה = עם כיוון השעון בתמונה


def _is_convex_cw(q):
    e = np.roll(q, -1, 0) - q
    cr = e[:, 0] * np.roll(e, -1, 0)[:, 1] - e[:, 1] * np.roll(e, -1, 0)[:, 0]
    return bool(np.all(cr > 0))


def _edge_fit(G, A, B, r):
    """התאמת קו תת-פיקסלית לשפה A→B (פנים בהיר משמאל לנורמל החיצוני). מחזיר None אם אין שפה ברורה."""
    L = float(np.hypot(*(B - A)))
    if L < 6:
        return None
    d = (B - A) / L
    nrm = np.array([d[1], -d[0]])                       # נורמל חיצוני למרובע בסדר עם-כיוון-השעון
    n = int(np.clip(L * 0.76, 6, 90))
    tt = np.linspace(0.12, 0.88, n)
    base = A[None] + tt[:, None] * (B - A)[None]
    off = np.arange(-r, r + 0.26, 0.5)
    X = base[:, None, 0] + off[None] * nrm[0]
    Y = base[:, None, 1] + off[None] * nrm[1]
    P = _bilinear(G, X, Y)
    Pp = np.pad(P, ((2, 2), (0, 0)), mode="edge")       # החלקה לאורך השפה (5 פרופילים) – מוריד רעש, לא מזיז את השפה
    P = (Pp[:-4] + Pp[1:-3] + Pp[2:-2] + Pp[3:-1] + Pp[4:]) / 5.0
    g = -(P[:, 2:] - P[:, :-2])                         # ירידת בהירות כלפי חוץ, לפיקסל
    o = off[1:-1]
    j = np.argmax(g, 1)
    peak = g[np.arange(n), j]
    idx = np.arange(len(o))[None]
    win = (np.abs(idx - j[:, None]) <= 4) * np.clip(g, 0, None)
    sw = win.sum(1)
    ok = (peak > 0.02) & (sw > 0)
    if ok.sum() < max(4, 0.5 * n):
        return None
    ostar = (win * o[None]).sum(1)[ok] / sw[ok]
    pts = base[ok] + ostar[:, None] * nrm[None]
    wgt = peak[ok]
    keep = np.ones(len(pts), bool)
    for _ in range(2):
        c = np.average(pts[keep], axis=0, weights=wgt[keep])
        q = (pts[keep] - c) * np.sqrt(wgt[keep])[:, None]
        _, _, vt = np.linalg.svd(q, full_matrices=False)
        dirv = vt[0]
        res = (pts - c) @ np.array([dirv[1], -dirv[0]])
        mad = 1.4826 * np.median(np.abs(res[keep] - np.median(res[keep])))
        keep = np.abs(res) <= max(2.5 * mad, 0.3)
        if keep.sum() < max(4, 0.5 * n):
            return None
    if abs(dirv @ d) < 0.94:                            # הקו ברח ביותר מ~20° מהשפה המשוערת
        return None
    inner = P[:, off <= -1.5].mean(1) if (off <= -1.5).any() else P[:, 0]
    outer = P[:, off >= 1.5].mean(1) if (off >= 1.5).any() else P[:, -1]
    return dict(c=c, d=dirv, rms=float(np.sqrt(np.mean(res[keep] ** 2))), n=int(keep.sum()),
                frac=float(keep.sum()) / n, step=float(np.median(inner - outer)),
                inside=float(np.median(inner)))


def _intersect(l1, l2):
    A = np.array([l1["d"], -l2["d"]]).T
    if abs(np.linalg.det(A)) < 1e-9:
        return np.array([np.nan, np.nan])
    s = np.linalg.solve(A, l2["c"] - l1["c"])
    return l1["c"] + s[0] * l1["d"]


def _refine(G, quad):
    """עידון תת-פיקסלי: 4 קווים → 4 חיתוכים, פעמיים (חלון רחב ואז צר)."""
    q = np.asarray(quad, float).copy()
    lines = None
    for frac, rmin, rmax in ((0.25, 3.0, 10.0), (0.12, 2.5, 4.0), (0.12, 2.5, 4.0)):
        e = np.hypot(*(np.roll(q, -1, 0) - q).T)
        r = float(np.clip(frac * e.min(), rmin, rmax))
        lines = [_edge_fit(G, q[i], q[(i + 1) % 4], r) for i in range(4)]
        if any(l is None for l in lines):
            return None
        q = np.array([_intersect(lines[i - 1], lines[i]) for i in range(4)])
        if not np.all(np.isfinite(q)) or not _is_convex_cw(q):
            return None
    return q, lines


def _homography4(src, dst):
    """הומוגרפיה מ-4 התאמות (תומך באצווה: …×4×2). h33=1."""
    src, dst = np.broadcast_arrays(np.asarray(src, float), np.asarray(dst, float))
    x, y, u, v = src[..., 0], src[..., 1], dst[..., 0], dst[..., 1]
    z, o = np.zeros_like(x), np.ones_like(x)
    A = np.concatenate([np.stack([x, y, o, z, z, z, -u * x, -u * y], -1),
                        np.stack([z, z, z, x, y, o, -v * x, -v * y], -1)], -2)
    b = np.concatenate([u, v], -1)
    h = np.linalg.solve(A, b[..., None])[..., 0]
    return np.concatenate([h, np.ones(h.shape[:-1] + (1,))], -1).reshape(h.shape[:-1] + (3, 3))


def _apply_h(H, p):
    p = np.asarray(p, float)
    x = H[..., 0, 0, None] * p[..., 0] + H[..., 0, 1, None] * p[..., 1] + H[..., 0, 2, None]
    y = H[..., 1, 0, None] * p[..., 0] + H[..., 1, 1, None] * p[..., 1] + H[..., 1, 2, None]
    w = H[..., 2, 0, None] * p[..., 0] + H[..., 2, 1, None] * p[..., 1] + H[..., 2, 2, None]
    return np.stack([x / w, y / w], -1), w


_UNIT = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float)


def _rect_stats(xn):
    """מרובע בקואורדינטות מנורמלות → (ln יחס צלעות |03|/|01|, cos הזווית ביניהן) של המלבן המישורי
    שהיטלו הוא המרובע.  H = [w·r1, h·r2, T] עד כדי סקלר, ולכן |עמודה2|/|עמודה1| = h/w."""
    H = _homography4(_UNIT, xn)
    a, b = H[..., :, 0], H[..., :, 1]
    na, nb = np.linalg.norm(a, axis=-1), np.linalg.norm(b, axis=-1)
    return np.log(nb / na), (a * b).sum(-1) / (na * nb)


def _rect_stats_sigma(camera, q, sigma_px):
    """ערכים ו-1σ (יעקוביאן נומרי על 8 קואורדינטות הפינות)."""
    base = _rect_stats(camera.to_normalized(q))
    P = np.repeat(q[None], 16, 0).reshape(16, 8)
    dlt = 0.25
    for k in range(8):
        P[2 * k, k] += dlt
        P[2 * k + 1, k] -= dlt
    ln, cs = _rect_stats(camera.to_normalized(P.reshape(16, 4, 2)))
    jl, jc = (ln[0::2] - ln[1::2]) / (2 * dlt), (cs[0::2] - cs[1::2]) / (2 * dlt)
    return float(base[0]), float(base[1]), float(sigma_px * np.linalg.norm(jl)), float(sigma_px * np.linalg.norm(jc))


# ───────────────────────────── (א) זיהוי בתמונה אחת ─────────────────────────────

def detect_a4(image, camera=None, mode="auto", sigma_px_floor=SIGMA_PX_DEFAULT, min_side_px=12.0,
              all_candidates=False, allow_unverified=False):
    """מחפש דף A4 בתמונה אחת.

    image   – נתיב / PIL / מערך.  camera – Camera של התמונה (מהשחזור). בלי מצלמה מניחים אורך מוקד
              "משוער" (0.8·הצלע הארוכה) ומרחיבים את אי-הוודאות; הדגל intrinsics_assumed נדלק.
    mode    – "plain" (דף חלק), "target" (הדף המודפס עם המסגרת), "auto" (מזהה לבד לפי המסגרת).
    allow_unverified – ברירת מחדל False: כשהדף קטן/אלכסוני מכדי לאמת את יחס הצלעות מתמונה אחת מחזירים
              "לא נמצא" ולא ניחוש (כלומר: לא ניתן לשלול Letter או מלבן בהיר דומה). True מחזיר גם מועמד כזה עם
              shape_verified=False ועם letter_ambiguous לפי העניין – רק בשביל scale_from_views,
              ששם השילוש מכמה תמונות הוא שמאמת את הצורה (ודוחה מה שאינו 210:297).
    מחזיר dict:  found=False + reason, או found=True עם
       corners (4×2 פיקסלים, מוסכמת COLMAP; עם כיוון השעון בתמונה; 0→1 היא צלע קצרה),
       shape_verified (האם יחס הצלעות אומת מהתמונה הזו לבדה),
       sigma_px, confidence (היוריסטי, לא הסתברות), mode, sheet_m (רוחב, גובה במטרים של המלבן שזוהה),
       aspect / aspect_sigma_ln, letter_ambiguous, closer_to_letter, orientation_known, intrinsics_assumed.
    סדר הפינות בין תמונות שונות אינו מובטח זהה (לדף חלק יש סימטריה של 180°) – scale_from_views פותר.
    """
    G = load_gray(image)
    h, w = G.shape
    assumed = camera is None
    if assumed:
        f0 = 0.8 * max(h, w)                                        # משוער
        camera = Camera("SIMPLE_PINHOLE", [f0, w / 2.0, h / 2.0], w, h)
    s = max(1, int(math.ceil(max(h, w) / 1400.0)))
    hh, ww = (h // s) * s, (w // s) * s
    W = G[:hh, :ww].reshape(hh // s, s, ww // s, s).mean((1, 3)) if s > 1 else G
    W = _box(W, 1)
    amin = max(30.0, (min_side_px / s) ** 2 * 1.2)
    amax = 0.4 * W.size
    masks = []
    # ספים במרווחים שווים בבהירות (לא באחוזונים): כך תמיד יש סף שנופל בין הקיר לדף, גם כשעצם בהיר גדול בתמונה
    lo_, hi_ = np.quantile(W[::2, ::2], [0.02, 0.998])
    for t in np.linspace(lo_, hi_, 12)[1:-1]:
        masks.append(W > t)
    loc = _box(W, max(8, max(W.shape) // 12))
    masks.append(W > loc + 0.06)
    masks.append(W > loc * 1.25 + 0.02)

    seeds, seen = [], set()
    rejected = {}

    def rej(why):
        rejected[why] = rejected.get(why, 0) + 1

    for m in masks:
        for area, rr, c0, c1 in _components(m, amin, amax):
            first = np.r_[True, rr[1:] != rr[:-1]]
            idx = np.nonzero(first)[0]
            rows = rr[idx]
            lo = np.minimum.reduceat(c0, idx)
            hi = np.maximum.reduceat(c1, idx)
            pts = np.concatenate([np.stack([lo, rows], 1), np.stack([lo, rows + 1], 1),
                                  np.stack([hi, rows], 1), np.stack([hi, rows + 1], 1)])
            H = _hull(pts)
            if len(H) < 4:
                continue
            ha = abs(_poly_area(H))
            filled = float((hi - lo).sum())              # שטח בין הקצוות בכל שורה: חורים מרעש לא פוסלים
            if filled / ha < 0.85 or area / filled < 0.6:
                rej("לא קמור / חלול")
                continue
            q = _quad_from_hull(H)
            qa = _poly_area(q)
            if qa / ha < 0.88 or not _is_convex_cw(q):
                rej("לא מרובע")
                continue
            key = tuple(np.round(np.r_[q.mean(0), math.sqrt(qa)] / 3.0).astype(int))
            if key in seen:
                continue
            seen.add(key)
            seeds.append(q * s)
    cands = []
    for q0 in seeds[:80]:
        c = _evaluate(G, camera, q0, mode, sigma_px_floor, min_side_px, assumed, rej, allow_unverified)
        if c is not None:
            cands.append(c)
    # אותו דף שנמצא בכמה ספים → נשאר הטוב ביותר
    cands.sort(key=lambda c: (not c["shape_verified"], -c["confidence"]))
    uniq = []
    for c in cands:
        ctr, size = c["corners"].mean(0), math.sqrt(abs(_poly_area(c["corners"])))
        if all(np.hypot(*(ctr - u["corners"].mean(0))) > 0.3 * size for u in uniq):
            uniq.append(c)
    for c in uniq:
        c["n_candidates"] = len(uniq)
    if all_candidates:
        return uniq
    if not uniq:
        why = "אין מרובע בהיר וחלק שמתאים לדף" + ("" if not rejected else " (נדחו: %s)" % ", ".join(
            "%s×%d" % kv for kv in sorted(rejected.items(), key=lambda kv: -kv[1])))
        return dict(found=False, reason=why, rejected=rejected)
    return uniq[0]


def _evaluate(G, camera, q0, mode, sigma_floor, min_side_px, assumed, rej, allow_unverified=False):
    ref = _refine(G, q0)
    if ref is None:
        rej("אין 4 שפות ישרות וברורות")
        return None
    q, lines = ref
    h, w = G.shape
    if q.min() < 1 or q[:, 0].max() > w - 1 or q[:, 1].max() > h - 1:
        rej("חתוך בשולי התמונה")
        return None
    e = np.hypot(*(np.roll(q, -1, 0) - q).T)
    if e.min() < min_side_px:
        rej("קטן מדי בתמונה")
        return None
    step = min(l["step"] for l in lines)
    rms = max(l["rms"] for l in lines)
    if step < 0.06:
        rej("ניגוד חלש מול הרקע (למשל קיר לבן)")
        return None
    if rms > max(0.8, 0.012 * e.max()) or min(l["frac"] for l in lines) < 0.6:
        rej("שפות לא ישרות")
        return None
    # מרקם פנימי אחרי הסרת מדרון תאורה ליניארי
    n = int(np.clip(e.min() * 0.6, 6, 40))
    u, v = np.meshgrid(np.linspace(0.15, 0.85, n), np.linspace(0.15, 0.85, n))
    pts = ((1 - u)[..., None] * (1 - v)[..., None] * q[0] + u[..., None] * (1 - v)[..., None] * q[1]
           + u[..., None] * v[..., None] * q[2] + (1 - u)[..., None] * v[..., None] * q[3])
    val = _bilinear(G, pts[..., 0], pts[..., 1]).ravel()
    A = np.stack([np.ones(n * n), u.ravel(), v.ravel()], 1)
    tex = float(np.std(val - A @ np.linalg.lstsq(A, val, rcond=None)[0]))
    inside = float(np.mean(val))
    if tex > 0.3 * step + 0.02:
        rej("לא חלק (יש מרקם/כתב)")
        return None

    # σ פינה משאריות התאמת הקווים: 6.2 = הגברת האקסטרפולציה מקטע הדגימה (12%–88%) עד הפינה;
    # n/6 = מספר הדגימות האפקטיבי (דגימות שכנות מתואמות: טשטוש, החלקה לאורך השפה, בלוקי JPEG) – משוער.
    sig = max(sigma_floor, max(math.sqrt(6.2 * 6 * (lines[i - 1]["rms"] ** 2 / lines[i - 1]["n"]
                                                    + lines[i]["rms"] ** 2 / lines[i]["n"])) for i in range(4)))
    ln, cs, s_ln, s_cs = _rect_stats_sigma(camera, q, sig)
    if assumed:                                         # אורך מוקד לא ידוע: מוסיפים את הפיזור על פני ×0.7..×1.4
        alt = []
        for k in (0.7, 1.4):
            cam2 = Camera("SIMPLE_PINHOLE", [camera.f * k, camera.cx, camera.cy])
            alt.append(_rect_stats(cam2.to_normalized(q)))
        s_ln = math.hypot(s_ln, max(abs(a[0] - ln) for a in alt))
        s_cs = math.hypot(s_cs, max(abs(a[1] - cs) for a in alt))
    if ln < 0:                                          # 0→1 יוצאת הצלע הארוכה → מזיזים תווית אחת
        q, lines = np.roll(q, -1, 0), lines[1:] + lines[:1]
        ln, cs = -ln, -cs
    if (q[2][1], q[2][0]) < (q[0][1], q[0][0]):         # מבין שתי האפשרויות (180°): פינה 0 היא העליונה
        q, lines = np.roll(q, -2, 0), lines[2:] + lines[:2]

    ring, orient = _target_ring(G, q, inside)
    if mode == "target" and ring != "yes":
        rej("אין מסגרת שחורה ברורה מסביב (נדרש הדף המודפס)")
        return None
    if mode == "auto" and ring == "maybe":
        rej("לא ברור אם זה הדף המודפס או דף חלק (מטושטש/רחוק) – לא מנחשים מידות")
        return None
    is_target = ring == "yes" and mode in ("auto", "target")
    sheet = TARGET_INNER_M if is_target else A4_M
    dev = ln - math.log(sheet[1] / sheet[0])
    tol = min(2 * s_ln + 0.02, 0.25)
    if abs(dev) > tol:
        rej("יחס צלעות לא מתאים (%.2f)" % math.exp(ln))
        return None
    dev_letter = ln - math.log(LETTER_M[1] / LETTER_M[0])
    letter_amb = (not is_target) and abs(dev_letter) <= tol
    # "מאומת" = מהתמונה הזו לבדה אפשר לשלול Letter (ולכן כל מלבן שרחוק ≥8.5% מ-√2).
    # מסגרת שחורה עם שוליים לבנים במקומות הצפויים היא ראיה חזקה בפני עצמה → הדף המודפס מאומת גם כשהוא אלכסוני.
    verified = is_target or (s_ln <= MAX_ASPECT_SIGMA_LN and not letter_amb)
    if not verified and not allow_unverified:
        rej("קטן/אלכסוני מדי כדי לאמת את הצורה מתמונה אחת (לא ניתן לשלול Letter / מלבן דומה)")
        return None
    if abs(cs) > min(3 * s_cs + 0.03, 0.3):
        rej("לא מלבן (זוויות)")
        return None
    if is_target and orient == 2:
        q, lines = np.roll(q, -2, 0), lines[2:] + lines[:2]

    c_contrast = min(1.0, step / 0.25)
    c_straight = float(np.clip(1 - rms / 1.2, 0, 1))
    c_tex = float(np.clip(1 - tex / (0.3 * step + 0.02), 0, 1))
    c_aspect = math.exp(-0.125 * (dev / (s_ln + 0.01)) ** 2)
    c_size = float(np.clip(e.min() / 40.0, 0.3, 1))
    conf = math.sqrt(c_contrast * c_straight * c_tex * c_aspect * c_size)
    if letter_amb:
        conf *= 0.8
    if is_target:
        conf = min(1.0, conf + 0.15)
    if not verified:
        conf *= 0.5
    return dict(found=True, shape_verified=bool(verified), corners=q, sigma_px=float(sig), confidence=float(conf),
                mode="target" if is_target else "plain", sheet_m=sheet,
                aspect=float(math.exp(ln)), aspect_sigma_ln=float(s_ln), cos_angle=float(cs),
                letter_ambiguous=bool(letter_amb), closer_to_letter=bool(letter_amb and abs(dev_letter) < abs(dev)),
                orientation_known=bool(is_target and orient in (0, 2)), intrinsics_assumed=bool(assumed),
                contrast=float(step), texture=tex, edge_rms_px=float(rms),
                long_side_px=float(max(e)), short_side_px=float(min(e)))


def _target_ring(G, q, inside):
    """האם סביב המלבן יש את המסגרת השחורה של הדף המודפס, ולאן פונה הפס העבה (כיוון).
    מחזיר ("yes"/"maybe"/"no", כיוון): כיוון 0 = כמו שהוא, 2 = הפוך ב-180°, None = לא ידוע."""
    wm, hm = TARGET_INNER_M[0] * 1000, TARGET_INNER_M[1] * 1000
    H = _homography4(np.array([[0, 0], [wm, 0], [wm, hm], [0, hm]], float), q)
    ty, tx = np.linspace(25, hm - 25, 15), np.linspace(25, wm - 25, 11)

    def med(pts):
        p, _ = _apply_h(H, np.asarray(pts, float))
        hh, ww = G.shape
        if p.min() < 1 or p[:, 0].max() > ww - 1 or p[:, 1].max() > hh - 1:
            return None
        return float(np.median(_bilinear(G, p[:, 0], p[:, 1])))

    col = lambda x: [(x, y) for y in ty]
    row = lambda y: [(x, y) for x in tx]
    bands = [med(col(-10)), med(col(wm + 10)), med(row(-7)), med(row(hm + 7))]
    far_a, far_b = med(row(-18.5)), med(row(hm + 18.5))        # בתוך הפס העבה / בשוליים הלבנים
    margins = [med(col(-25)), med(col(wm + 25))]
    if any(x is None for x in bands + margins + [far_a, far_b]):
        return "no", None
    dark = max(bands)
    rebound = lambda k: sum(x > dark + k * (inside - dark) for x in margins) + (max(far_a, far_b) > dark + k * (inside - dark))
    if dark > 0.75 * inside or rebound(0.25) < 2:
        return "no", None                                        # אין שחור-ואז-לבן מסביב → דף חלק (גם על רקע כהה)
    if dark > 0.6 * inside or rebound(0.35) < 2:
        return "maybe", None                                     # נראה כמו מסגרת, אבל מטושטש מכדי להכריע
    thr = dark + 0.35 * (inside - dark)
    orient = None
    if far_a < thr <= far_b and far_b - far_a > 0.3 * (inside - dark):
        orient = 0
    elif far_b < thr <= far_a and far_a - far_b > 0.3 * (inside - dark):
        orient = 2
    return "yes", orient


# ───────────────────────────── (ב)+(ג) כמה תמונות → קנה מידה ─────────────────────────────

def triangulate(C, D, wgt=None):
    """נקודה הקרובה ביותר (ריבועים פחותים) לקרניים. C: (…,V,3) מרכזים, D: (…,V,3) כיוונים. → (…,3)."""
    D = D / np.linalg.norm(D, axis=-1, keepdims=True)
    M = np.eye(3) - D[..., :, None] * D[..., None, :]
    if wgt is not None:
        M = M * wgt[..., None, None]
    A = M.sum(-3)
    b = (M @ C[..., None])[..., 0].sum(-2)
    return np.linalg.solve(A, b[..., None])[..., 0]


def _sheet_lengths(P):
    """4 צלעות (01,12,23,30) ו-2 אלכסונים (02,13) של 4 נקודות (…,4,3)."""
    side = np.linalg.norm(np.roll(P, -1, -2) - P, axis=-1)
    diag = np.stack([np.linalg.norm(P[..., 2, :] - P[..., 0, :], axis=-1),
                     np.linalg.norm(P[..., 3, :] - P[..., 1, :], axis=-1)], -1)
    return np.concatenate([side, diag], -1)


def _true_lengths(sheet_m):
    w, h = sheet_m
    d = math.hypot(w, h)
    return np.array([w, h, w, h, d, d])


def _scale_ls(m, L):
    """s שממזער Σ(s·m_i − L_i)² על 4 צלעות ו-2 אלכסונים."""
    return (m * L).sum(-1) / (m * m).sum(-1)


DEFAULT_TOL = dict(coplanar=0.0125,    # מרחק מקסימלי מהמישור / הצלע הקצרה (↔ פינה מורמת ~1 ס"מ)
                   angle_deg=4.0,      # סטייה מ-90°
                   opposite=0.05,      # הפרש יחסי בין צלעות נגדיות
                   aspect=0.04,        # סטיית יחס הצלעות מהצפוי (Letter רחוק 8.5%)
                   min_parallax_deg=6.0,
                   max_sigma_rel=0.05)  # מעל זה התוצאה לא שמישה ונדחית


def scale_from_views(views, sheet_m=A4_M, sigma_px=SIGMA_PX_DEFAULT, pose_sigma_rot_deg=None,
                     pose_sigma_pos=None, paper_tol_mm=PAPER_TOL_MM, n_mc=400, seed=0, tol=None):
    """קנה מידה (מטר ליחידת שחזור) מפינות הדף ב-2 תמונות ומעלה.

    views: רשימת dict עם  camera (Camera), R (3×3) ו-t (3) של cam_from_world, corners (4×2 פיקסלים
           בסדר מחזורי עקבי עם כיוון השעון – כמו ש-detect_a4 מחזיר), ואופציונלית orientation_known.
    sigma_px           – 1σ של מיקום פינה לכל ציר. כשיש ≥3 תמונות משתמשים בגדול מבין זה לבין השארית הנמדדת.
    pose_sigma_rot_deg – 1σ סיבוב לכל ציר של כל מצלמה. ברירת מחדל: שקול ל-0.3 פיקסל (0.3/f רדיאן) – הנחה.
    pose_sigma_pos     – 1σ מיקום מרכז מצלמה ביחידות שחזור. ברירת מחדל: אותה זווית × המרחק לדף – הנחה.
    paper_tol_mm       – סובלנות מידות הדף (אחידה ±). 0 אם מדדת את הדף בסרגל והעברת sheet_m אמיתי.
    מחזיר dict: ok, ואם ok: scale_m_per_unit, sigma_rel (גיאומטרי / נייר / סה"כ), sigma_cm_on_10m,
    transform (4×4, קנה מידה בלבד – בלי ייחוס גיאוגרפי), ועוד אבחון.  אם לא ok: reason.
    הנחות המודל: רעש פינות גאוסי בלתי-תלוי; שגיאות תנוחה בלתי-תלויות בין מצלמות; השחזור קשיח (בלי סחיפת
    קנה מידה בין אזור הדף לשאר הבניין – לא אומת); הדף שטוח.
    """
    T = dict(DEFAULT_TOL, **(tol or {}))
    V = len(views)
    if V < 2:
        return dict(ok=False, reason="צריך את הדף לפחות ב-2 תמונות")
    cams = [v["camera"] for v in views]
    Rs = np.array([np.asarray(v["R"], float) for v in views])
    ts = np.array([np.asarray(v["t"], float) for v in views])
    Cs = -np.einsum("vji,vj->vi", Rs, ts)                          # C = −Rᵀt
    fm = np.array([c.f for c in cams])
    xn = np.array([c.to_normalized(np.asarray(v["corners"], float)) for c, v in zip(cams, views)])  # V,4,2

    def rays(xn_, Rs_=Rs):
        rc = np.concatenate([xn_, np.ones(xn_.shape[:-1] + (1,))], -1)           # V,4,3 במצלמה
        return np.einsum("vji,vkj->vki", Rs_, rc)                                # Rᵀ·ray → עולם

    def tri(xn_, idx):
        D = rays(xn_[idx], Rs[idx])                                              # v,4,3
        Cc = np.broadcast_to(Cs[idx][:, None, :], D.shape)
        X = triangulate(np.swapaxes(Cc, 0, 1), np.swapaxes(D, 0, 1))             # 4,3
        for _ in range(2):                                                       # משקל 1/מרחק² ≈ שגיאה זוויתית
            wg = 1.0 / np.maximum(((X[None] - Cs[idx][:, None]) ** 2).sum(-1), 1e-18)   # v,4
            X = triangulate(np.swapaxes(Cc, 0, 1), np.swapaxes(D, 0, 1), np.swapaxes(wg, 0, 1))
        return X, wg

    def reproj(X, xn_, idx):
        Xc = np.einsum("vij,kj->vki", Rs[idx], X) + ts[idx][:, None]
        if np.any(Xc[..., 2] <= 0):
            return np.inf, None
        r = (Xc[..., :2] / Xc[..., 2:3] - xn_[idx]) * fm[idx][:, None, None]
        return float(np.sqrt(np.mean(r ** 2))), r

    # ── התאמת תוויות הפינות בין התמונות (סימטריה של הדף): מחפשים את ההזזה המחזורית הטובה ביותר ──
    order = [0]
    rest = sorted(range(1, V), key=lambda i: -np.linalg.norm(Cs[i] - Cs[0]))
    for i in rest:
        idx = np.array(order + [i])
        if views[i].get("orientation_known") and views[0].get("orientation_known"):
            order.append(i)
            continue
        errs = []
        for sh in range(4):
            x2 = xn.copy()
            x2[i] = np.roll(xn[i], -sh, 0)
            X, _ = tri(x2, idx)
            errs.append(reproj(X, x2, idx)[0])
        best = int(np.argmin(errs))
        srt = sorted(errs)
        if not np.isfinite(srt[0]) or srt[1] < 2.0 * srt[0] + 0.5:
            return dict(ok=False, reason="התאמת הפינות בין התמונות דו-משמעית (בסיס קטן או תצורה סימטרית)",
                        shift_errors_px=errs)
        xn[i] = np.roll(xn[i], -best, 0)
        order.append(i)
    allv = np.arange(V)
    X, wg = tri(xn, allv)
    rms, res = reproj(X, xn, allv)
    if res is None:
        return dict(ok=False, reason="נקודה משולשת מאחורי מצלמה (תנוחות או התאמה שגויות)")
    # תווית: 0→1 צריכה להיות צלע קצרה
    m = _sheet_lengths(X)
    if m[0] + m[2] > m[1] + m[3]:
        X, xn, wg, res = np.roll(X, -1, 0), np.roll(xn, -1, 1), np.roll(wg, -1, 1), np.roll(res, -1, 1)
        m = _sheet_lengths(X)

    ctr = X.mean(0)
    dirs = ctr[None] - Cs
    dist = np.linalg.norm(dirs, axis=1)
    dn = dirs / dist[:, None]
    parallax = float(np.degrees(np.arccos(np.clip((dn @ dn.T).min(), -1, 1))))
    long_px = float(np.mean([np.hypot(*(np.roll(np.asarray(v["corners"], float), -1, 0)
                                        - np.asarray(v["corners"], float)).T).max() for v in views]))
    dof = 8 * V - 12
    sig_res = float(np.sqrt(np.sum(res ** 2) / dof))
    rot_sig = np.radians(pose_sigma_rot_deg) if pose_sigma_rot_deg is not None else 0.3 / float(fm.mean())
    pos_sig = pose_sigma_pos if pose_sigma_pos is not None else rot_sig * float(np.median(dist))
    pose_px = math.hypot(rot_sig * fm.mean(), pos_sig / float(np.median(dist)) * fm.mean())   # רעש תנוחה בפיקסלים שקולים
    sig_eff = math.hypot(sigma_px, pose_px)
    # אם השארית הנמדדת גדולה ממה שהמודל צופה – מנפחים את רעש הפינות עד שהסכום מתאים (לא סופרים את התנוחה פעמיים)
    sig_used = math.sqrt(max(sigma_px ** 2, sig_res ** 2 - pose_px ** 2)) if V >= 3 else sigma_px

    L = _true_lengths(sheet_m)
    s = float(_scale_ls(m, L))
    _, _, vt = np.linalg.svd(X - ctr)
    plan = float(np.abs((X - ctr) @ vt[2]).max() / min(m[:4]))
    e = np.roll(X, -1, 0) - X
    ang = [math.degrees(math.acos(float(np.clip(-(e[i - 1] @ e[i]) / (np.linalg.norm(e[i - 1]) * np.linalg.norm(e[i])), -1, 1))))
           for i in range(4)]
    ang_dev = float(max(abs(a - 90) for a in ang))
    opp = float(max(abs(m[0] - m[2]) / (m[0] + m[2]) * 2, abs(m[1] - m[3]) / (m[1] + m[3]) * 2))
    aspect = float((m[1] + m[3]) / (m[0] + m[2]))
    asp_dev = aspect / (sheet_m[1] / sheet_m[0]) - 1
    checks = dict(reproj_rms_px=rms, parallax_deg=parallax, coplanarity=plan, angle_dev_deg=ang_dev,
                  opposite_sides=opp, aspect=aspect, aspect_dev=float(asp_dev),
                  per_length_scale=(L / m).tolist())
    out = dict(ok=False, n_views=V, checks=checks, sigma_px_used=sig_used, sigma_px_residual=sig_res,
               sheet_long_side_px=long_px, sheet_m=tuple(sheet_m))
    if rms > max(4 * sig_eff, 1.5):
        return dict(out, reason="שגיאת היטל חוזר %.1f פיקסל – הפינות לא אותה נקודה בעולם (התאמה שגויה / לא אותו עצם)" % rms)
    if parallax < T["min_parallax_deg"]:
        return dict(out, reason="בסיס קטן מדי: %.1f° בין נקודות המבט (נדרש ≥ %.0f°)" % (parallax, T["min_parallax_deg"]))
    if plan > T["coplanar"]:
        return dict(out, reason="4 הפינות לא במישור אחד (%.1f%% מהצלע) – דף מקופל או התאמה שגויה" % (100 * plan))
    if ang_dev > T["angle_deg"] or opp > T["opposite"]:
        return dict(out, reason="לא מלבן (סטיית זווית %.1f°, צלעות נגדיות %.1f%%)" % (ang_dev, 100 * opp))
    if abs(asp_dev) > T["aspect"]:
        lt = aspect / (LETTER_M[1] / LETTER_M[0]) - 1
        hint = " – מתאים לנייר Letter" if abs(lt) < T["aspect"] else ""
        return dict(out, reason="יחס צלעות %.3f ולא %.3f%s" % (aspect, sheet_m[1] / sheet_m[0], hint))

    # ── (ג) אי-ודאות: מונטה-קרלו על הגיאומטריה האמיתית, עם אותו משערך ──
    rng = np.random.default_rng(seed)
    S = int(n_mc)
    xs = xn[None] + rng.normal(0, 1, (S, V, 4, 2)) * (sig_used / fm)[None, :, None, None]
    rc = np.concatenate([xs, np.ones((S, V, 4, 1))], -1)
    om = rng.normal(0, rot_sig, (S, V, 1, 3))
    rc = rc - np.cross(np.broadcast_to(om, rc.shape), rc)                    # (I − [ω]×)·ray
    D = np.einsum("vji,svkj->svki", Rs, rc)
    Cm = Cs[None, :, None, :] + rng.normal(0, pos_sig, (S, V, 1, 3))
    Cm = np.broadcast_to(Cm, D.shape)
    Xs = triangulate(np.swapaxes(Cm, 1, 2), np.swapaxes(D, 1, 2), np.swapaxes(wg, 0, 1)[None])   # S,4,3
    ss = _scale_ls(_sheet_lengths(Xs), L)
    sg = float(np.std(ss) / s)
    bias = float(np.mean(ss) / s - 1)
    w_, h_ = sheet_m
    sp = (paper_tol_mm / 1000.0 / math.sqrt(3)) / math.hypot(w_, h_)        # סובלנות אחידה ובלתי-תלויה לרוחב ולגובה
    stot = math.hypot(sg, sp)
    out.update(scale_m_per_unit=s, sigma_rel_geom=sg, sigma_rel_paper=sp, sigma_rel=stot,
               sigma_scale=s * stot, sigma_cm_on_10m=1000.0 * stot, mc_bias_rel=bias,
               pose_sigma_rot_deg=float(np.degrees(rot_sig)), pose_sigma_pos=float(pos_sig),
               corners_3d=X, corners_3d_m=X * s, transform=scale_transform(s),
               assumptions="רעש פינות גאוסי בלתי-תלוי; שגיאות תנוחה בלתי-תלויות (משוער); שחזור קשיח; דף שטוח; "
                           "סובלנות נייר ±%.1f מ\"מ אחידה" % paper_tol_mm)
    if stot > T["max_sigma_rel"]:
        return dict(out, reason="אי-ודאות %.1f%% – הדף קטן מדי בתמונות או הבסיס קטן; לא שמיש" % (100 * stot))
    out["ok"] = True
    return out


def scale_from_detections(items, **kw):
    """נוחות: items = רשימת (detection של detect_a4, camera, R, t). מדלג על תמונות בלי דף.
    מסרב אם התמונות לא מסכימות על סוג הדף (חלק / מודפס)."""
    dets = [it for it in items if it[0].get("found")]
    modes = {d[0]["mode"] for d in dets}
    if len(modes) > 1:
        return dict(ok=False, reason="חלק מהתמונות זיהו דף חלק וחלק דף מודפס – לא מערבבים")
    if len(dets) < 2:
        return dict(ok=False, reason="הדף זוהה בפחות מ-2 תמונות")
    views = [dict(camera=c, R=R, t=t, corners=d["corners"], orientation_known=d.get("orientation_known", False))
             for d, c, R, t in dets]
    kw.setdefault("sheet_m", dets[0][0]["sheet_m"])
    kw.setdefault("sigma_px", max(d[0]["sigma_px"] for d in dets))
    res = scale_from_views(views, **kw)
    res["letter_ambiguous_single_view"] = [bool(d[0]["letter_ambiguous"]) for d in dets]
    return res


# ───────────────────────────── (ד) החלה ─────────────────────────────

def scale_transform(s):
    """טרנספורמציית דמיון 4×4 שמעבירה את עולם השחזור למטרים: X_m = s·X.  קנה מידה בלבד.
    לא ייחוס גיאוגרפי: מיקום וכיוון על המפה הם שלב נפרד (GPS/מצפן של הפריימים – ראה README, "משוער")."""
    T = np.eye(4)
    T[:3, :3] *= s
    return T


def scale_pose(R, t, s):
    """תנוחת cam_from_world בעולם המטרי: הסיבוב לא משתנה, t′ = s·t  (כי x_cam·s = R·(s·X) + s·t)."""
    return np.asarray(R, float), s * np.asarray(t, float)


def gps_scale_check(centers_recon, gps_xy_m, gps_sigma_m=5.0):
    """בדיקת סבירות גסה לקנה המידה מול GPS – הדרך היחידה כאן להבחין ב-A3/A5 במקום A4.
    centers_recon: N×3 מרכזי מצלמות ביחידות שחזור; gps_xy_m: N×2 מיקומים במטרים (מישור מקומי, אותו סדר).
    מחזיר scale_gps (מטר ליחידה) ו-sigma_rel גסה. gps_sigma_m הוא "משוער" (דיוק טלפון בעיר)."""
    c = np.asarray(centers_recon, float)
    g = np.asarray(gps_xy_m, float)
    n = len(c)
    c0 = c - c.mean(0)
    sv = np.linalg.svd(c0, compute_uv=False)
    spread_r = math.sqrt((sv[0] ** 2 + sv[1] ** 2) / (n - 1))            # פיזור במישור ההליכה
    var_g = ((g - g.mean(0)) ** 2).sum() / (n - 1) - 2 * gps_sigma_m ** 2   # מורידים את תרומת הרעש
    if var_g <= 0 or spread_r <= 0:
        return dict(ok=False, reason="מסלול ההליכה קצר ביחס לרעש ה-GPS")
    sg = math.sqrt(var_g)
    rel = 2 * gps_sigma_m ** 2 / var_g / math.sqrt(max(n - 1, 1)) + gps_sigma_m / (sg * math.sqrt(2 * max(n - 1, 1)))
    return dict(ok=True, scale_gps=sg / spread_r, sigma_rel=float(rel), note="משוער")


def classify_sheet_size(scale_a4, gps):
    """משווה קנה מידה שחושב בהנחת A4 לקנה מידה מ-GPS. אם הדף היה A3 הקנה-מידה האמיתי גדול פי √2, A5 – קטן פי √2."""
    if not gps.get("ok"):
        return "לא ידוע"
    r = gps["scale_gps"] / scale_a4
    if 3 * gps["sigma_rel"] > 0.17:                     # חצי המרחק הלוגריתמי בין A4 לשכניו (ln√2/2)
        return "לא ניתן להכריע (GPS רועש מדי)"
    best = min((abs(math.log(r / k)), name) for k, name in ((1.0, "A4"), (math.sqrt(2), "A3"), (1 / math.sqrt(2), "A5")))
    return best[1]


# ───────────────────────────── (ה) תמונה אחת: מדידה על מישור הדף ─────────────────────────────

class PlaneAssertionError(ValueError):
    """המתקשר לא הצהיר שהנקודות על מישור הדף."""


class PlaneMeasure:
    """מדידת מרחק בין שתי נקודות בתמונה אחת, על המישור שהדף מונח עליו (קיר / קרקע).

    מתמונה אחת אי אפשר לדעת אם נקודה נמצאת על מישור הדף. לכן measure() מסרב אלא אם המתקשר מצהיר
    on_sheet_plane=True. נקודה שבולטת/שקועה מהמישור (אדן חלון, מרפסת, דלת פתוחה) תימדד לא נכון בלי שום אזהרה.
    """

    def __init__(self, corners_px, sheet_m=A4_M, camera=None, sigma_px=SIGMA_PX_DEFAULT,
                 paper_tol_mm=PAPER_TOL_MM):
        self.camera, self.sheet_m, self.sigma_px, self.paper_tol_mm = camera, tuple(sheet_m), sigma_px, paper_tol_mm
        self.corners = np.asarray(corners_px, float)
        w, h = sheet_m
        self.model = np.array([[0, 0], [w, 0], [w, h], [0, h]], float)
        self.distortion_ignored = camera is None
        self.H = _homography4(self._n(self.corners), self.model)
        _, w0 = _apply_h(self.H, self._n(self.corners))
        self._wsign = np.sign(w0[0])

    def _n(self, px):
        # עם מצלמה: מסירים עיוות עדשה ועוברים לקואורדינטות מנורמלות ×f (נשאר בסדר גודל של פיקסלים)
        return self.camera.to_normalized(px) * self.camera.f if self.camera is not None else np.asarray(px, float)

    def measure(self, p1, p2, on_sheet_plane=False, sigma_click_px=1.0, n_mc=400, seed=0):
        if on_sheet_plane is not True:
            raise PlaneAssertionError(
                "מתמונה אחת אי אפשר לדעת אם שתי הנקודות על מישור הדף. אם הן עליו (אותו קיר / אותה קרקע) "
                "קרא שוב עם on_sheet_plane=True; אחרת המדידה חסרת משמעות.")
        P = self._n(np.array([p1, p2], float))
        m, w = _apply_h(self.H, P)
        if np.any(np.sign(w) != self._wsign):
            raise ValueError("נקודה מעבר לקו האופק של המישור – אין לה מיקום על המישור")
        d = float(np.hypot(*(m[1] - m[0])))
        rng = np.random.default_rng(seed)
        k = (self.camera.f / np.array([self.camera.fx, self.camera.fy])) if self.camera is not None else 1.0
        cs = self._n(self.corners)[None] + rng.normal(0, self.sigma_px, (n_mc, 4, 2)) * k
        Hs = _homography4(cs, np.broadcast_to(self.model, cs.shape))
        Ps = P[None] + rng.normal(0, sigma_click_px, (n_mc, 2, 2)) * k
        ms, ws = _apply_h(Hs, Ps)
        ds = np.hypot(*(ms[:, 1] - ms[:, 0]).T)
        bad = np.any(np.sign(ws) != self._wsign, axis=1)
        ds = np.where(bad, np.nan, ds)
        sg = float(np.nanstd(ds)) if not bad.all() else float("inf")
        if bad.mean() > 0.01:
            sg = float("inf")                            # חלק מהדגימות חצו את האופק → אין אי-ודאות סופית
        sp = (self.paper_tol_mm / 1000.0 / math.sqrt(3)) / math.hypot(*self.sheet_m) * d
        tot = math.hypot(sg, sp)
        ctr = self.model.mean(0)
        ext = float(max(np.hypot(*(m - ctr).T)) / math.hypot(*self.sheet_m))
        return dict(distance_m=d, sigma_m=tot, sigma_geom_m=sg, sigma_paper_m=sp,
                    sigma_rel=tot / d if d > 0 else float("inf"),
                    extrapolation=ext,                    # מרחק הנקודה הרחוקה ממרכז הדף, ביחידות אלכסון-דף
                    reliable=bool(d > 0 and tot / d <= 0.05),
                    distortion_ignored=self.distortion_ignored,
                    assumptions="שתי הנקודות על מישור הדף (הצהרת המתקשר – לא נבדק); הדף שטוח וצמוד למישור; "
                                "רעש פינות %.2f פיקסל, רעש סימון %.1f פיקסל" % (self.sigma_px, sigma_click_px)
                                + ("; עיוות עדשה לא תוקן (אין מצלמה)" if self.distortion_ignored else ""))


# ───────────────────────────── ניתוח רגישות ─────────────────────────────

def sensitivity(sheet_px, parallax_deg, n_views=4, sigma_px=SIGMA_PX_DEFAULT, f=3000.0, sheet_m=A4_M,
                paper_tol_mm=PAPER_TOL_MM, n_mc=2000, seed=1, tilt_deg=0.0, **kw):
    """1σ יחסי של קנה המידה בגיאומטריה סינתטית: דף על קיר, n מצלמות על קשת אופקית שמרכזה בדף ופותחת
    parallax_deg, כולן במרחק שבו הצלע הארוכה היא sheet_px פיקסלים במבט ישר. מונטה-קרלו, לא צילום."""
    D = f * sheet_m[1] / sheet_px
    w, h = sheet_m
    corners = np.array([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]])
    cam = Camera("SIMPLE_PINHOLE", [f, 2000.0, 1500.0])
    views = []
    for a in np.radians(np.linspace(-parallax_deg / 2, parallax_deg / 2, n_views) + tilt_deg):
        C = np.array([D * math.sin(a), 0.0, -D * math.cos(a)])
        R = look_at(C, np.zeros(3))
        t = -R @ C
        views.append(dict(camera=cam, R=R, t=t, corners=project(cam, R, t, corners), orientation_known=True))
    return scale_from_views(views, sheet_m=sheet_m, sigma_px=sigma_px, paper_tol_mm=paper_tol_mm, n_mc=n_mc,
                            seed=seed, tol=dict(min_parallax_deg=0.0, max_sigma_rel=1e9), **kw)


def look_at(C, target, down=(0.0, 1.0, 0.0)):
    """R של cam_from_world למצלמה ב-C שמביטה אל target (z קדימה, y למטה)."""
    z = np.asarray(target, float) - np.asarray(C, float)
    z = z / np.linalg.norm(z)
    x = np.cross(np.asarray(down, float), z)
    x = x / np.linalg.norm(x)
    return np.stack([x, np.cross(z, x), z])


def sensitivity_table(sizes=(40, 60, 100, 150, 250, 400), parallaxes=(5, 10, 20, 40, 80), n_views=4, **kw):
    rows = []
    for p in sizes:
        rows.append([sensitivity(p, a, n_views, **kw) for a in parallaxes])
    return rows


# ───────────────────────────── הדף המודפס ─────────────────────────────

def make_target(png_path=None, pdf_path=None, dpi=300):
    """מייצר את הדף המודפס: מסגרת שחורה, מלבן לבן פנימי 150×240 מ"מ, פס עליון עבה (כיוון).
    להדפיס ב-100% ("גודל אמיתי", לא "התאם לעמוד") ולוודא בסרגל שהרוחב הלבן הפנימי 150 מ"מ."""
    k = dpi / 25.4
    W, H = int(round(TARGET_PAGE_MM[0] * k)), int(round(TARGET_PAGE_MM[1] * k))
    a = np.full((H, W), 255, np.uint8)
    mg = TARGET_MARGIN_MM
    r = lambda v: int(round(v * k))
    a[r(mg):r(TARGET_PAGE_MM[1] - mg), r(mg):r(TARGET_PAGE_MM[0] - mg)] = 0
    x0, y0, x1, y1 = TARGET_INNER_MM
    a[r(y0):r(y1), r(x0):r(x1)] = 255
    img = Image.fromarray(a, "L")
    if png_path:
        img.convert("1").save(png_path, dpi=(dpi, dpi), optimize=True)
    if pdf_path:
        img.convert("1").save(pdf_path, "PDF", resolution=dpi)
    return a


def _main(argv):
    import os
    here = os.path.dirname(os.path.abspath(__file__))
    cmd = argv[1] if len(argv) > 1 else ""
    if cmd == "target":
        make_target(os.path.join(here, "a4_target.png"), os.path.join(here, "a4_target.pdf"))
        print("נכתב: a4_target.png, a4_target.pdf (להדפיס ב-100%)")
    elif cmd == "table":
        par = (5, 10, 20, 40, 80)
        for nv in (2, 4, 8):
            print("\n1σ על חזית 10 מ' [ס\"מ], גיאומטרי בלבד (בלי סובלנות נייר); %d תמונות; σ פינה %.2f פיקסל; "
                  "מונטה-קרלו סינתטי" % (nv, SIGMA_PX_DEFAULT))
            print("צלע ארוכה [px] | " + " | ".join("בסיס %2d°" % a for a in par))
            for p, row in zip((40, 60, 100, 150, 250, 400), sensitivity_table(n_views=nv)):
                print("%14d | " % p + " | ".join("%8.1f" % (1000 * r["sigma_rel_geom"]) for r in row))
        print("\nדף שנראה באלכסון (מרכז הקשת 55° מהניצב, למשל דף על הקרקע), 4 תמונות:")
        print("צלע ארוכה [px] | " + " | ".join("בסיס %2d°" % a for a in par))
        for p in (60, 100, 150, 250):
            print("%14d | " % p + " | ".join("%8.1f" % (1000 * sensitivity(p, a, 4, tilt_deg=55.0)["sigma_rel_geom"]) for a in par))
        print("\nרק רעש פינות (בלי רעש תנוחה), 4 תמונות:")
        for p in (40, 60, 100, 150, 250, 400):
            print("%14d | " % p + " | ".join("%8.1f" % (1000 * sensitivity(p, a, 4, pose_sigma_rot_deg=0.0, pose_sigma_pos=0.0)["sigma_rel_geom"]) for a in par))
        sp = sensitivity(150, 40)["sigma_rel_paper"]
        print("\nסובלנות נייר ±%.0f מ\"מ (ISO 216, לא אומת מול התקן): %.2f%% = %.1f ס\"מ על 10 מ'"
              % (PAPER_TOL_MM, 100 * sp, 1000 * sp))
    elif cmd == "detect" and len(argv) > 2:
        d = detect_a4(argv[2])
        print({k: (np.round(v, 2).tolist() if isinstance(v, np.ndarray) else v) for k, v in d.items()})
    else:
        print(__doc__)


if __name__ == "__main__":
    _main(sys.argv)
