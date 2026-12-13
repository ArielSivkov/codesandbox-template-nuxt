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


VIDEO_THRESHOLDS = {  # Q13 overlapping short-video-clip session gate (1–3 s clips; thresholds "משוער" except 0.90 Q13 exit gate)
    "min_clip_s": 0.8,
    "max_clip_s": 3.5,
    "min_frames": 8,
    "min_sharp_ratio": 0.75,
    "min_inter_clip_overlap": 0.45,
    "min_registration_ratio": 0.90,
}


def video_gate(clips, sfm_summary=None, min_registration_ratio=None):
    """Evaluate an overlapping 1–3 s video-clip scan session (Q13).

    `clips`: list of dicts `{duration_s, kept_frames, sharp_frames, overlap_prev}` (where
    `overlap_prev` for clip i>0 is a float in [0,1] or a dict with `score`).
    Optional `sfm_summary`: `{images_used, sfm_registered}` to verify the Q13 >=90% gate.
    """
    T = VIDEO_THRESHOLDS
    min_reg = T["min_registration_ratio"] if min_registration_ratio is None else float(min_registration_ratio)
    if not clips:
        return {"ok": False, "reason": "no clips"}
    durs = [float(c.get("duration_s", 0.0)) for c in clips]
    kept = sum(int(c.get("kept_frames", 0)) for c in clips)
    sharp = sum(int(c.get("sharp_frames", 0)) for c in clips)
    sharp_ratio = round(sharp / kept, 4) if kept > 0 else 0.0
    overlaps = []
    for c in clips[1:]:
        ov = c.get("overlap_prev")
        if isinstance(ov, dict):
            ov = ov.get("score")
        if ov is not None:
            overlaps.append(float(ov))
    min_ov = round(min(overlaps), 3) if overlaps else None
    all_bridged = len(clips) <= 1 or (len(overlaps) == len(clips) - 1 and min_ov >= T["min_inter_clip_overlap"])
    rules = {
        "clip_durations_ok": all(T["min_clip_s"] <= d <= T["max_clip_s"] for d in durs),
        "enough_frames": kept >= T["min_frames"],
        "sharp_enough": sharp_ratio >= T["min_sharp_ratio"],
        "clips_bridged": all_bridged,
    }
    measured = {
        "clips_count": len(clips),
        "total_frames": kept,
        "sharp_frames": sharp,
        "sharp_ratio": sharp_ratio,
        "min_inter_clip_overlap": min_ov,
        "durations_s": [round(d, 2) for d in durs],
    }
    if sfm_summary is not None:
        total = int(sfm_summary.get("images_used") or kept or 0)
        reg = int(sfm_summary.get("sfm_registered") or 0)
        reg_ratio = round(reg / total, 4) if total > 0 else 0.0
        measured["sfm_registered"] = reg
        measured["sfm_registered_ratio"] = reg_ratio
        rules["registration_ge_90pct"] = total >= 6 and reg_ratio >= min_reg
    return {"ok": all(rules.values()), "measured": measured, "rules": rules, "thresholds": "משוער + שער Q13 (90%)"}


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
    v_good = [
        {"duration_s": 2.0, "kept_frames": 8, "sharp_frames": 8, "overlap_prev": None},
        {"duration_s": 2.0, "kept_frames": 8, "sharp_frames": 7, "overlap_prev": {"score": 0.78}},
        {"duration_s": 2.0, "kept_frames": 8, "sharp_frames": 8, "overlap_prev": {"score": 0.71}},
    ]
    assert video_gate(v_good, {"images_used": 24, "sfm_registered": 23})["ok"]
    assert not video_gate(v_good, {"images_used": 24, "sfm_registered": 20})["rules"]["registration_ge_90pct"]
    v_gap = [v_good[0], dict(v_good[1], overlap_prev={"score": 0.18})]
    assert not video_gate(v_gap)["rules"]["clips_bridged"]
    print("session_gate: 9/9")
