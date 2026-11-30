"""ביקורת רשת הקרקע 'החשופה' של הארז (Build #30) – run: python -m pytest -q pipeline/tests/test_haerez_dtm_audit.py

שומר על כלל החוקה "אין להמציא נתונים": σ מוצהר בלי נקודות ייחוס שאפשר לבדוק חוזר לא נכנס לאריחים.
"""
import copy
import gzip
import glob
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, "..", "..", "groundtruth"))
import haerez_dtm_audit as A  # noqa: E402

R = A.audit()


def test_saved_audit_is_current():
    # הקובץ השמור = מה שהקוד מחשב עכשיו (משתנה רק אם הרשת או האריחים משתנים – אז מעדכנים במודע)
    assert json.load(open(A.OUT, encoding="utf-8")) == R


def test_benchmarks_have_no_coordinates_or_sources():
    b = R["benchmarks"]
    assert b["n"] == 11
    assert b["with_coordinates"] == 0 and b["with_cited_source"] == 0


def test_declared_sigma_is_self_inconsistent():
    assert R["declared_sigma_m"] == 0.51 and R["declared_sigma_other_field_m"] == 0.64
    assert R["sigma_fields_agree"] is False


def test_disagrees_with_world_ground_by_more_than_both_sigmas():
    # הפרש שיטתי בין הרשת לקרקע העולם, מול σ משולב √(3.77²+0.51²)≈3.8 מ' – לא מתיישבים
    w = R["vs_world_srtm"]
    assert w["compared"] == w["buildings_in_boundary"] > 300
    assert abs(w["median_m"]) > 3 * (3.77 ** 2 + 0.51 ** 2) ** 0.5


def test_verdict_unverified():
    assert R["verdict"] == "לא מאומת"


def test_rule_accepts_a_properly_sourced_rough_grid(monkeypatch):
    # הכלל לא "תמיד נכשל": רשת מחוספסת עם קואורדינטה ומקור לכל נקודה → "מאומת"
    d, z, bm = A.load_dtm()
    rng = np.random.default_rng(0)
    z2 = z + rng.normal(0, 3.0, z.shape)
    bm2 = [dict(b, itm_e=166000.0, itm_n=634900.0, source="מדידה לדוגמה") for b in bm]
    d2 = copy.deepcopy(d); d2["elevations_row_major_n_by_e_m"] = z2.tolist(); d2["benchmark_residuals"] = bm2
    monkeypatch.setattr(A, "load_dtm", lambda: (d2, z2, bm2))
    assert A.audit()["verdict"] == "מאומת"


def test_unverified_grid_is_not_in_world_tiles():
    # tools/apply_haerez_pilot_to_tiles_and_scorecard.py כותב ground_source="bare_earth_dtm_25m_v046_b31".
    # כל עוד הפסיקה "לא מאומת" – אסור שהסימן יופיע באריחים של אף עותק.
    if R["verdict"] == "מאומת":
        return
    twin = A.TWIN
    hits = []
    for p in glob.glob(os.path.join(twin, "*", "world", "data", "tiles", "v", "*.json.gz")) + \
            glob.glob(os.path.join(twin, "game", "data", "tiles", "v", "*.json.gz")):
        if b"bare_earth_dtm_25m_v046_b31" in gzip.open(p).read():
            hits.append(os.path.relpath(p, twin))
    assert hits == [], f"רשת לא מאומתת נכנסה לאריחים: {hits[:5]}"
