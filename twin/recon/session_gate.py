"""Is a scan session good enough to try a 3D reconstruction of ONE building?

Input: frames as dicts {lat, lon, heading_deg, mode, byte_size} (columns of D1 esh27-scan.scan_frames).
Output: measured numbers + pass/fail per rule. The THRESHOLDS are estimates ("משוער") taken from common
photogrammetry practice (60-80% overlap); they are to be replaced by measured values after the first
real Haerez reconstruction.  Run the self-test:  python3 session_gate.py
"""
import math, statistics

THRESHOLDS = {  # all "משוער"
    "min_frames": 30,          # frames inside the densest 40 m circle
    "max_median_step_m": 3.0,  # median distance between consecutive frames
    "min_kb": 250,             # proxy for resolution until width/height are stored in meta
    "min_heading_span_deg": 90,  # the building must be seen from clearly different directions
}


def _is_num(v):
    return not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(v)


def _m(a, b):
    k = 111320.0
    return math.hypot((a["lat"] - b["lat"]) * k, (a["lon"] - b["lon"]) * k * math.cos(math.radians(a["lat"])))


def _span(headings):
    """Smallest arc (deg) that contains all headings."""
    h = sorted(x % 360 for x in headings if _is_num(x))
    if len(h) < 2:
        return 0.0
    gaps = [(h[(i + 1) % len(h)] - h[i]) % 360 for i in range(len(h))]
    return round(360 - max(gaps), 1)


def gate(frames, radius_m=40.0):
    if not _is_num(radius_m) or radius_m <= 0:
        return {"ok": False, "reason": "invalid radius_m"}
    if not isinstance(frames, (list, tuple)):
        return {"ok": False, "reason": "no frames with GPS"}
    fr = [
        f for f in frames
        if isinstance(f, dict) and _is_num(f.get("lat")) and _is_num(f.get("lon"))
        and -90.0 <= f["lat"] <= 90.0 and -180.0 <= f["lon"] <= 180.0
    ]
    if not fr:
        return {"ok": False, "reason": "no frames with GPS"}
    best = max(fr, key=lambda c: sum(_m(c, f) <= radius_m for f in fr))
    cl = [f for f in fr if _m(best, f) <= radius_m]
    if not cl:
        return {"ok": False, "reason": "empty cluster"}
    steps = [_m(a, b) for a, b in zip(cl, cl[1:])]
    heads = [f["heading_deg"] for f in cl if _is_num(f.get("heading_deg"))]
    sizes = [f["byte_size"] for f in cl if _is_num(f.get("byte_size")) and f["byte_size"] >= 0]
    m = {
        "frames_total": len(frames),
        "frames_in_cluster": len(cl),
        "cluster_center": [round(best["lat"], 5), round(best["lon"], 5)],
        "median_step_m": round(statistics.median(steps), 2) if steps else None,
        "median_kb": round(statistics.median(sizes) / 1000) if sizes else 0,
        "heading_span_deg": _span(heads),
        "car_share": round(sum(f.get("mode") == "car" for f in cl) / len(cl), 2),
    }
    T = THRESHOLDS
    rules = {
        "enough_frames": m["frames_in_cluster"] >= T["min_frames"],
        "dense_enough": m["median_step_m"] is not None and m["median_step_m"] <= T["max_median_step_m"],
        "sharp_enough": m["median_kb"] >= T["min_kb"],
        "seen_from_sides": m["heading_span_deg"] >= T["min_heading_span_deg"],
    }
    return {"ok": all(rules.values()), "measured": m, "rules": rules, "thresholds": "משוער"}


if __name__ == "__main__":
    # walk around a building: 40 frames on a 15 m circle, looking in
    good = [{"lat": 31.8 + 15 * math.cos(a) / 111320, "lon": 34.65 + 15 * math.sin(a) / 94600,
             "heading_deg": math.degrees(a) + 180, "mode": "walk", "byte_size": 600000}
            for a in [i * math.pi / 40 * 1.5 for i in range(40)]]
    drive = [{"lat": 31.8 + i * 20 / 111320, "lon": 34.65, "heading_deg": 0, "mode": "car", "byte_size": 600000}
             for i in range(50)]
    few = good[:12]
    blurry = [dict(f, byte_size=110000) for f in good]
    assert gate(good)["ok"], gate(good)
    assert not gate(drive)["ok"] and not gate(drive)["rules"]["dense_enough"]
    assert not gate(few)["rules"]["enough_frames"]
    assert not gate(blurry)["rules"]["sharp_enough"]
    assert not gate([])["ok"]
    assert _span([350, 10]) == 20.0
    print("session_gate: 6/6")
