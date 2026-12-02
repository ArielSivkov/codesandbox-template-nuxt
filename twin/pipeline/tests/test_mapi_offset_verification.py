# -*- coding: utf-8 -*-
"""אימות עצמאי של ההיסט 1507.82/757.76 מול נקודות בקרה של מפ"י (משימה 4 בתור).

הרצה: python -m pytest -q pipeline/tests/test_mapi_offset_verification.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "groundtruth"))
sys.path.insert(0, os.path.join(HERE, ".."))

import frame  # noqa: E402
import mapi_offset_audit as M  # noqa: E402

R = M.audit()


def test_saved_audit_is_current():
    assert json.load(open(M.OUT_FILE, encoding="utf-8")) == R


def test_control_points_meet_quantity_coverage_and_provenance():
    cp_doc = json.load(open(M.CP_FILE, encoding="utf-8"))
    pts = cp_doc["primary_control_points"]
    assert len(pts) >= 12
    assert R["spatial_coverage"]["quadrants_count"] == 8
    assert R["spatial_coverage"]["span_east_m"] >= 3000.0
    assert R["spatial_coverage"]["span_north_m"] >= 5000.0
    for cp in pts:
        assert cp["source_primary"].startswith("https://")
        assert cp["source_cadastre"].startswith("https://")
        assert cp["footprint_iou"] >= 0.80


def test_every_control_point_within_2m_in_both_frames():
    s = R["summary"]
    assert R["verdict"] == "מאומת"
    assert s["n"] >= 12
    assert s["pass_2m_2039_count"] == s["n"]
    assert s["pass_2m_wfs_count"] == s["n"]
    assert s["max_rad_2039_m"] <= 2.0
    assert s["max_rad_wfs_m"] <= 2.0
    assert s["median_rad_2039_m"] <= 1.2
    assert s["median_rad_wfs_m"] <= 1.2


def test_sample_and_integration_tile_parity():
    assert R["spatial_coverage"]["max_sample_vs_integration_parity_m"] < 0.001


def test_datum_bridge_mapi_wfs_vs_native_2039_zero_mad():
    b = R["datum_bridge_mapi_wfs_vs_native_2039"]
    assert b["parcels_count"] >= 4
    assert b["vertices_count"] >= 250
    assert b["mad_m"] <= 0.001
    assert 0.35 <= b["radial_m"] <= 0.55


def test_no_meridian_convergence_rotation():
    a = R["affine_rotation_check"]
    assert a["meridian_convergence_refuted"] is True
    assert abs(a["estimated_rotation_m_per_km"]) < 0.5
    # השוואה ישירה לטענת -5.165 מ'/ק"מ ב-mapi-bridge.js
    assert abs(a["estimated_rotation_m_per_km"]) < abs(a["mapi_bridge_claimed_rotation_m_per_km"]) / 10.0


def test_citywide_unbiased_audit_confirms_sub_meter_bias():
    cw = R["citywide_unbiased_audit"]["photogrammetry_8_zones_iou_ge_080"]
    assert cw["n_buildings"] >= 40
    assert cw["zones_covered"] == 8
    assert cw["bias_radial_2039_m"] <= 0.6
    assert cw["bias_radial_wfs_aligned_m"] <= 0.2


def test_canary_legacy_wrong_offset_fails():
    bad = M.audit(offset_override=frame.LEGACY_WRONG)
    assert bad["verdict"] == "נכשל"
    assert bad["summary"]["pass_2m_2039_count"] == 0
    assert bad["summary"]["median_rad_2039_m"] > 15.0


def test_canary_mapi_bridge_rotation_fails():
    bad_rot = M.audit(apply_rotation=True)
    assert bad_rot["verdict"] == "נכשל"
    assert bad_rot["summary"]["max_rad_2039_m"] > 20.0
    assert bad_rot["summary"]["pass_2m_2039_count"] <= 2
