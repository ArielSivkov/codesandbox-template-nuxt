# -*- coding: utf-8 -*-
"""אימות עצמאי של היסט מסגרת הדגימה (1507.82 / 757.76) מול נקודות בקרה של מפ"י (משימה 4 בתור).

הרצה מקומית (ללא רשת, דטרמיניסטית):
    python twin/groundtruth/mapi_offset_audit.py

מקורות הבקרה המתועדים ב-mapi_control_points.json (נאספו ב-02.12.2026):
  1. גשר דאטום קדסטרי ישיר: מפ"י GovMap OpenData WFS (parcel_all) מול גושים וחלקות בעיריית אשדוד (EPSG:2039)
     על פני 4 חלקות מוסדרות (296 קודקודי מדידה) -> הפרש דאטום קבוע (+0.3157, +0.2902) מ' (0.4289 מ', MAD=0.0000 מ').
  2. 12 נקודות בקרה פוטוגרמטריות ברשת EPSG:2039 המקורית (mapt_reka Layer 31) הפרוסות בכל 8 רובעי הכיוון באשדוד
     (צפון, צפ'-מע', צפ'-מז', מערב, מרכז, מזרח, דר'-מע', דר'-מז', טווח ~5.5×3.5 ק"מ) + בדיקת שיוך לגוש/חלקה של מפ"י.
  3. בדיקת הטיה/סיבוב ליניארית (אפינית) להפרכת טענת סיבוב התכנסות המרידיאנים ב-mapi-bridge.js (-5.165 מ'/ק"מ).
"""
import json
import math
import os
import statistics
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TWIN = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(TWIN, "pipeline"))

import frame  # noqa: E402
import sample_io  # noqa: E402

CP_FILE = os.path.join(HERE, "mapi_control_points.json")
OUT_FILE = os.path.join(HERE, "mapi_offset_audit.json")
SAMPLE_ROOT = os.path.join(TWIN, "pipeline", "sample-out-ashdod")
INTEG_ROOT = os.path.join(TWIN, "integration", "world", "data")

# קבועי סיבוב התכנסות המרידיאנים השגוי שמופיע כברירת-מחדל כבויה ב-twin/integration/world/js/mapi-bridge.js
MAPI_BRIDGE_PIVOT = (164756.0, 634162.0)
MAPI_BRIDGE_GAMMA_RAD = -0.29595 * math.pi / 180.0
RESIDUAL_THRESHOLD_M = 2.0


def _apply_mapi_bridge_rotation(sx, sy, de, dn):
    px, py = MAPI_BRIDGE_PIVOT
    dx, dy = sx - px, sy - py
    cg, sg = math.cos(MAPI_BRIDGE_GAMMA_RAD), math.sin(MAPI_BRIDGE_GAMMA_RAD)
    return (
        px + de + (dx * cg - dy * sg),
        py + dn + (dx * sg + dy * cg),
    )


def _evaluate_offset(points, sample_bldgs, de, dn, datum_de, datum_dn, rotate=False):
    rows = []
    for cp in points:
        b = sample_bldgs[cp["osm_way_id"]]
        sx, sy = b["cx"], b["cy"]
        ge, gn = cp["mapi_2039_e"], cp["mapi_2039_n"]
        if rotate:
            pred_e, pred_n = _apply_mapi_bridge_rotation(sx, sy, de, dn)
        else:
            pred_e, pred_n = sx + de, sy + dn
        res_e_2039 = ge - pred_e
        res_n_2039 = gn - pred_n
        rad_2039 = math.hypot(res_e_2039, res_n_2039)

        # ברשת מפ"י WFS מיושרת itm.js (הסרת הפרש הדאטום הקבוע IG05/12 <-> EPSG:9676)
        res_e_wfs = res_e_2039 - datum_de
        res_n_wfs = res_n_2039 - datum_dn
        rad_wfs = math.hypot(res_e_wfs, res_n_wfs)

        rows.append({
            "cp_id": cp["cp_id"],
            "quadrant": cp["quadrant"],
            "name": cp["name"],
            "osm_way_id": cp["osm_way_id"],
            "sample_e": round(sx, 3),
            "sample_n": round(sy, 3),
            "mapi_2039_e": round(ge, 3),
            "mapi_2039_n": round(gn, 3),
            "obs_de_m": round(ge - sx, 3),
            "obs_dn_m": round(gn - sy, 3),
            "res_e_2039_m": round(res_e_2039, 3),
            "res_n_2039_m": round(res_n_2039, 3),
            "res_rad_2039_m": round(rad_2039, 3),
            "res_e_wfs_m": round(res_e_wfs, 3),
            "res_n_wfs_m": round(res_n_wfs, 3),
            "res_rad_wfs_m": round(rad_wfs, 3),
            "pass_2m_2039": rad_2039 <= RESIDUAL_THRESHOLD_M,
            "pass_2m_wfs": rad_wfs <= RESIDUAL_THRESHOLD_M,
            "footprint_iou": cp["footprint_iou"],
            "mapi_wfs_gush": cp["mapi_wfs_gush"],
            "mapi_wfs_helka": cp["mapi_wfs_helka"],
        })
    rads_2039 = [r["res_rad_2039_m"] for r in rows]
    rads_wfs = [r["res_rad_wfs_m"] for r in rows]
    des = [r["obs_de_m"] for r in rows]
    dns = [r["obs_dn_m"] for r in rows]
    summary = {
        "n": len(rows),
        "pass_2m_2039_count": sum(r["pass_2m_2039"] for r in rows),
        "pass_2m_wfs_count": sum(r["pass_2m_wfs"] for r in rows),
        "median_obs_de_m": round(statistics.median(des), 3),
        "median_obs_dn_m": round(statistics.median(dns), 3),
        "median_rad_2039_m": round(statistics.median(rads_2039), 3),
        "max_rad_2039_m": round(max(rads_2039), 3),
        "rmse_2039_m": round(math.sqrt(sum(r * r for r in rads_2039) / len(rads_2039)), 3),
        "median_rad_wfs_m": round(statistics.median(rads_wfs), 3),
        "max_rad_wfs_m": round(max(rads_wfs), 3),
        "rmse_wfs_m": round(math.sqrt(sum(r * r for r in rads_wfs) / len(rads_wfs)), 3),
    }
    return rows, summary


def audit(offset_override=None, apply_rotation=False):
    cp_doc = json.load(open(CP_FILE, encoding="utf-8"))
    points = cp_doc["primary_control_points"]
    bridge = cp_doc["datum_bridge_mapi_wfs_vs_native_2039"]
    datum_de, datum_dn = bridge["de_m"], bridge["dn_m"]

    sample_bldgs = sample_io.load(SAMPLE_ROOT)
    integ_bldgs = sample_io.load(INTEG_ROOT)

    de, dn = offset_override if offset_override is not None else frame.SAMPLE_TO_ITM
    old_de, old_dn = frame.LEGACY_WRONG

    # 1. בדיקת זהות קואורדינטות בין sample-out-ashdod ל-integration/world/data
    parity_errs = {}
    for cp in points:
        wid = cp["osm_way_id"]
        bs, bi = sample_bldgs[wid], integ_bldgs[wid]
        parity_errs[wid] = round(math.hypot(bs["cx"] - bi["cx"], bs["cy"] - bi["cy"]), 4)
    max_parity_err = max(parity_errs.values())

    # 2. הערכת ההיסט הנבחן (ברירת מחדל: frame.SAMPLE_TO_ITM)
    rows, summary = _evaluate_offset(points, sample_bldgs, de, dn, datum_de, datum_dn, rotate=apply_rotation)

    # 3. השוואה להיסט הישן השגוי ולסיבוב mapi-bridge.js
    _, legacy_summary = _evaluate_offset(points, sample_bldgs, old_de, old_dn, datum_de, datum_dn, rotate=False)
    _, rot_summary = _evaluate_offset(points, sample_bldgs, de, dn, datum_de, datum_dn, rotate=True)

    # 4. התאמה ליניארית (אפינית) על פני כל 12 הנקודות לבדיקת סיבוב / קנה מידה
    xs = [r["sample_e"] for r in rows]
    ys = [r["sample_n"] for r in rows]
    span_e_m = round(max(xs) - min(xs), 1)
    span_n_m = round(max(ys) - min(ys), 1)
    X = np.array([[1.0, r["sample_e"] - 166000.0, r["sample_n"] - 634000.0] for r in rows])
    ye = np.array([r["obs_de_m"] for r in rows])
    yn = np.array([r["obs_dn_m"] for r in rows])
    ce, *_ = np.linalg.lstsq(X, ye, rcond=None)
    cn, *_ = np.linalg.lstsq(X, yn, rcond=None)
    # רכיב סיבוב ממוצע: (dE/dy - dN/dx) / 2 במ"ר לק"מ (= mrad)
    rot_m_per_km = round(float((ce[2] - cn[1]) / 2.0) * 1000.0, 4)

    quadrants = sorted({r["quadrant"] for r in rows})
    passed = (
        summary["n"] >= 5
        and summary["pass_2m_2039_count"] == summary["n"]
        and summary["pass_2m_wfs_count"] == summary["n"]
        and max_parity_err < 0.01
    )

    return {
        "version": 1,
        "task": "QUEUE #4",
        "tested_offset_m": [round(de, 4), round(dn, 4)],
        "apply_rotation": apply_rotation,
        "threshold_m": RESIDUAL_THRESHOLD_M,
        "verdict": "מאומת" if passed else "נכשל",
        "spatial_coverage": {
            "quadrants_count": len(quadrants),
            "quadrants": quadrants,
            "span_east_m": span_e_m,
            "span_north_m": span_n_m,
            "max_sample_vs_integration_parity_m": max_parity_err,
        },
        "datum_bridge_mapi_wfs_vs_native_2039": {
            "de_m": datum_de,
            "dn_m": datum_dn,
            "radial_m": bridge["radial_m"],
            "mad_m": bridge["mad_m"],
            "parcels_count": len(bridge["parcels"]),
            "vertices_count": bridge["total_vertices"],
        },
        "summary": summary,
        "affine_rotation_check": {
            "dE_dx_m_per_km": round(float(ce[1]) * 1000.0, 4),
            "dE_dy_m_per_km": round(float(ce[2]) * 1000.0, 4),
            "dN_dx_m_per_km": round(float(cn[1]) * 1000.0, 4),
            "dN_dy_m_per_km": round(float(cn[2]) * 1000.0, 4),
            "estimated_rotation_m_per_km": rot_m_per_km,
            "mapi_bridge_claimed_rotation_m_per_km": -5.1653,
            "meridian_convergence_refuted": bool(abs(rot_m_per_km) < 0.5),
        },
        "comparisons": {
            "legacy_wrong_1524_6_753_6": legacy_summary,
            "mapi_bridge_rotated": rot_summary,
        },
        "citywide_unbiased_audit": cp_doc["citywide_unbiased_audit"],
        "points": rows,
    }


def main():
    res = audit()
    with open(OUT_FILE, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(res, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    s = res["summary"]
    a = res["affine_rotation_check"]
    print(
        f"QUEUE #4 MAPI offset audit: {res['verdict']} | "
        f"n={s['n']} ({res['spatial_coverage']['quadrants_count']} quadrants, "
        f"{res['spatial_coverage']['span_east_m']:.0f}x{res['spatial_coverage']['span_north_m']:.0f} m) | "
        f"native 2039: {s['pass_2m_2039_count']}/{s['n']} <=2m (med={s['median_rad_2039_m']}m, max={s['max_rad_2039_m']}m) | "
        f"MAPI WFS/itm.js: {s['pass_2m_wfs_count']}/{s['n']} <=2m (med={s['median_rad_wfs_m']}m, max={s['max_rad_wfs_m']}m) | "
        f"rot={a['estimated_rotation_m_per_km']:+.3f} m/km (vs claimed -5.165)"
    )
    return 0 if res["verdict"] == "מאומת" else 1


if __name__ == "__main__":
    sys.exit(main())
