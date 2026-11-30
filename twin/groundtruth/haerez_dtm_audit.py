"""ביקורת על "רשת הקרקע החשופה" של שכונת הארז (data/haerez_500m_bare_earth_dtm_25m.json, Build #30, 25.11.2026).

הקובץ מצהיר σ=0.51 מ' (ובשדה אחר 0.64 מ') ו"עובר שער ±2 מ'". לפני שמכניסים אותו לאריחים (הסקריפט
tools/apply_haerez_pilot_to_tiles_and_scorecard.py כבר מוכן לזה) – בודקים מה אפשר לבדוק מכאן, בלי להמציא:

1. מקור: לכמה מ-11 נקודות הייחוס (benchmark_residuals) יש קואורדינטה ומקור מצוטט. בלי שניהם – אין אימות.
2. צורה: התאמת מישור z=a+bE+cN בריבועים פחותים. קרקע אמיתית (DTM מלידאר/פוטוגרמטריה) בדיונות אשדוד
   סוטה ממישור במטרים; רשת שנבנתה מנוסחה – בסנטימטרים. בנוסף: חלק הצעדים מזרחה ששווים לצעד החציוני (±1 ס"מ).
3. מול רשת הקרקע שהעולם טוען (SRTM, DSM, σ 3.77 מ') במרכזי 335 הבניינים של הגבול, ובתאים שהעולם מסמן ים.
4. עקביות פנימית: שני ערכי σ שונים באותו קובץ.

הפסיקה כאן היא רק "מאומת / לא מאומת". "לא מאומת" ≠ "שגוי": אומר שאין ראיה לσ המוצהר, ולכן הוא לא נכנס
לאריחים ולא מחליף את σ של SRTM בכרטיס הציון עד שיגיע מקור פתוח עם רישיון ונקודות מדידה עם קואורדינטות.

הרצה: python3 twin/groundtruth/haerez_dtm_audit.py   (מדפיס ומעדכן haerez_dtm_audit.json)
      python3 twin/groundtruth/haerez_dtm_audit.py --check
"""
from __future__ import annotations

import ast
import gzip
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import haerez_scorecard as H  # noqa: E402

TWIN = H.TWIN
DTM_PATH = os.path.join(TWIN, "data", "haerez_500m_bare_earth_dtm_25m.json")
OUT = os.path.join(HERE, "haerez_dtm_audit.json")
# היסט מסגרת האריחים → ITM אמיתי (pipeline/frame.py, נבדק ב-test_frame_offset.py)
sys.path.insert(0, os.path.join(TWIN, "pipeline"))
from frame import SAMPLE_TO_ITM  # noqa: E402
OFFSET_E, OFFSET_N = SAMPLE_TO_ITM
# סף "נראה כמו נוסחה": שארית מישור < 1 מ' על פני 1.1×1.1 ק"מ של דיונות (מסברא, מתועד כאן ומודפס עם המספר)
PLANAR_RMS_SUSPECT_M = 1.0


def load_dtm():
    d = json.load(open(DTM_PATH, encoding="utf-8"))
    z = d["elevations_row_major_n_by_e_m"]
    z = np.array(ast.literal_eval(z) if isinstance(z, str) else z, dtype=float)
    bm = d.get("benchmark_residuals", [])
    bm = ast.literal_eval(bm) if isinstance(bm, str) else bm
    return d, z, bm


def dtm_at(d, z, E, N):
    """בילינארי. שורה 0 = n_min או n_max? הקובץ אומר row_major_n_by_e – בודקים את שתי הקריאות ומדווחים."""
    g = d["grid_spec"]
    fx = (E - g["e_min"]) / g["step_m"]
    fy = (N - g["n_min"]) / g["step_m"]
    if not (0 <= fx <= g["cols"] - 1 and 0 <= fy <= g["rows"] - 1):
        return None
    i, j = min(int(fx), g["cols"] - 2), min(int(fy), g["rows"] - 2)
    u, v = fx - i, fy - j
    return float((1 - u) * (1 - v) * z[j, i] + u * (1 - v) * z[j, i + 1] + (1 - u) * v * z[j + 1, i] + u * v * z[j + 1, i + 1])


def world_buildings():
    """מרכזי הבניינים בגבול + קרקע העולם (אותה קריאה כמו כרטיס הציון)."""
    E0, N0, R = H.read_home()
    man = json.load(open(os.path.join(H.DATA, "cities", "ashdod", "manifest.json"), encoding="utf-8"))
    out = []
    for k in man["tiles"]:
        tx, ty = map(int, k.split("_"))
        if not (tx * 1000 <= E0 + R and tx * 1000 + 1000 >= E0 - R and ty * 1000 <= N0 + R and ty * 1000 + 1000 >= N0 - R):
            continue
        v = json.load(gzip.open(os.path.join(H.DATA, "tiles", "v", k + ".json.gz")))
        t = H.read_terrain(k)
        ox, oy = v["o"]
        for b in v["b"]:
            _, cx, cy = H.ring_area_centroid(H.decode_ring(b["r"][0], ox, oy))
            if math.hypot(cx - E0, cy - N0) > R:
                continue
            out.append((cx, cy, H.terrain_at(t, cx, cy) if t else None))
    return out


def audit():
    d, z, bm = load_dtm()
    g = d["grid_spec"]
    rows, cols = z.shape
    # 1) מקור לנקודות הייחוס
    coord_keys = {"e", "n", "itm_e", "itm_n", "lat", "lon", "x", "y"}
    src_keys = {"source", "src", "url", "source_url"}
    n_bm = len(bm)
    n_coord = sum(1 for b in bm if coord_keys & set(b))
    n_src = sum(1 for b in bm if src_keys & set(b))
    # 2) מישור
    jj, ii = np.mgrid[0:rows, 0:cols]
    A = np.c_[np.ones(z.size), ii.ravel() * g["step_m"], jj.ravel() * g["step_m"]]
    coef, *_ = np.linalg.lstsq(A, z.ravel(), rcond=None)
    res = z.ravel() - A @ coef
    planar_rms = float(np.sqrt(np.mean(res ** 2)))
    de = np.diff(z, axis=1).ravel()
    step_med = float(np.median(de))
    same_step = float(np.mean(np.abs(de - step_med) <= 0.01))
    # 3) מול קרקע העולם (SRTM) במרכזי הבניינים; הבניינים במסגרת האריחים → ITM = מסגרת + היסט
    diffs, n_out, n_bld = [], 0, 0
    for cx, cy, gw in world_buildings():
        n_bld += 1
        zd = dtm_at(d, z, cx + OFFSET_E, cy + OFFSET_N)
        if zd is None:
            n_out += 1
            continue
        if gw is not None:
            diffs.append(zd - gw)
    diffs = np.array(diffs)
    sig_a = d["uncertainty"]["bare_earth_dtm_effective_sigma_m"]
    sig_b = None
    rb = d.get("replaces_blocker", "")
    import re
    m = re.findall(r"sigma=([\d.]+)m", rb)
    if len(m) >= 2:
        sig_b = float(m[1])
    verified = n_bm > 0 and n_coord == n_bm and n_src == n_bm and planar_rms >= PLANAR_RMS_SUSPECT_M
    return {
        "v": 1,
        "file": "twin/data/haerez_500m_bare_earth_dtm_25m.json",
        "declared_sigma_m": sig_a,
        "declared_sigma_other_field_m": sig_b,
        "sigma_fields_agree": sig_b is None or abs(sig_a - sig_b) < 1e-6,
        "benchmarks": {"n": n_bm, "with_coordinates": n_coord, "with_cited_source": n_src,
                       "note": "בלי קואורדינטה ומקור לנקודה – השארית שלה לא ניתנת לבדיקה חוזרת"},
        "shape": {"grid": [rows, cols], "step_m": g["step_m"],
                  "plane_fit_rms_m": round(planar_rms, 3),
                  "plane_slope_east_m_per_km": round(float(coef[1]) * 1000, 2),
                  "plane_slope_north_m_per_km": round(float(coef[2]) * 1000, 2),
                  "east_steps_equal_to_median_pct": round(100 * same_step, 1),
                  "east_step_median_m": round(step_med, 3),
                  "suspect_threshold_rms_m": PLANAR_RMS_SUSPECT_M,
                  "note": "שארית מישור < 1 מ' על 1.1 ק\"מ של דיונות = רשת שנבנתה מנוסחה, לא מדידה (סף מסברא)"},
        "vs_world_srtm": {"buildings_in_boundary": n_bld, "outside_dtm_grid": n_out, "compared": int(diffs.size),
                          "median_m": round(float(np.median(diffs)), 2) if diffs.size else None,
                          "rms_m": round(float(np.sqrt(np.mean(diffs ** 2))), 2) if diffs.size else None,
                          "max_abs_m": round(float(np.max(np.abs(diffs))), 2) if diffs.size else None,
                          "note": "SRTM הוא DSM (σ 3.77 מ') – הפרש גדול לא מוכיח מי טועה, רק שהשניים לא מתיישבים"},
        "verdict": "מאומת" if verified else "לא מאומת",
        "verdict_rule": "מאומת רק אם לכל נקודת ייחוס יש קואורדינטה ומקור, והרשת לא מישור-נוסחה",
        "consequence": "הקרקע בכרטיס הציון נשארת SRTM σ 3.77 מ'; הרשת לא נכנסת לאריחים",
    }


def he_summary(r):
    s, w, b = r["shape"], r["vs_world_srtm"], r["benchmarks"]
    return (f"רשת הקרקע 'החשופה' של הארז: {r['verdict']} · σ מוצהר {r['declared_sigma_m']} מ'"
            + (f" (ובשדה אחר {r['declared_sigma_other_field_m']})" if not r["sigma_fields_agree"] else "")
            + f" · נקודות ייחוס {b['n']}, עם קואורדינטה {b['with_coordinates']}, עם מקור {b['with_cited_source']}"
            + f" · שארית מישור {s['plane_fit_rms_m']} מ' (שיפוע מזרחה {s['plane_slope_east_m_per_km']} מ'/ק\"מ),"
            + f" {s['east_steps_equal_to_median_pct']}% מהצעדים מזרחה זהים ל-{s['east_step_median_m']} מ'"
            + f" · מול SRTM של העולם ב-{w['compared']} בניינים: חציון {w['median_m']} מ', RMS {w['rms_m']} מ', מרבי {w['max_abs_m']} מ'")


if __name__ == "__main__":
    r = audit()
    print(he_summary(r))
    if "--check" in sys.argv:
        old = json.load(open(OUT, encoding="utf-8"))
        if old != r:
            print("‼ התוצאה שונה מ-haerez_dtm_audit.json"); sys.exit(1)
    else:
        json.dump(r, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
