"""העולם מול אמת השטח (groundtruth/displayed_vs_reference.py, 01.12.2026).

1. כל בניין ב-ashdod_reference.csv עם use_in_eval=1 וגובה מפורש במקור: הגובה שהעולם מציג בתוך 2σ שהעולם מצהיר עליו.
   (נכשל על הנתונים לפני 01.12: אסותא אשדוד הוצג 8±4 מ' מול 38 מ' במקור – 7.5σ.)
2. קבצי עקיפת הגובה המתועדים (data/height-overrides) מוחלים בכל עותקי האריחים.
3. כל שורות use_in_eval עוברות, כולל קומות: ASH-005 (מלון לאונרדו, 13 קומות) ו-ASH-006 (נועה, 5 קומות).
   (נכשל לפני 02.12.2026: טווח הקומות של שון חושב תמיד בגובה קומת מגורים – 14–14 ו-7–8. הקומות של שון
   הן round(h/3.25) ב-97% מהרשומות, לא ספירה; עכשיו הטווח לפי השימוש, ובלי טיפוס – 4.0 עד 3.0 מ'.)
4. קומות שון אכן נגזרות מהגובה (הטענה שעליה נשען התיקון נבדקת מול קובץ המקור).
"""
import os
import subprocess
import sys

TWIN = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(TWIN, "groundtruth"))

from displayed_vs_reference import evaluate  # noqa: E402

KNOWN_FLOOR_FAILS = set()


def test_stated_heights_inside_2sigma():
    r = evaluate()
    rows = [e for e in r["items"] if e.get("eval") and e.get("ref_h") is not None]
    assert len(rows) >= 4
    bad = [(e["ref"], e["shown"]["h"], e["shown"]["s"], e["ref_h"]) for e in rows if not e["h_ok"]]
    assert not bad, bad


def test_overrides_applied_everywhere():
    d = os.path.join(TWIN, "data", "height-overrides")
    for f in sorted(os.listdir(d)):
        p = subprocess.run([sys.executable, os.path.join(TWIN, "integration", "tools", "apply_height_overrides.py"),
                            os.path.join(d, f), "--check"], capture_output=True, text=True)
        assert p.returncode == 0, f + ": " + p.stdout


def test_no_new_failures():
    r = evaluate()
    fails = {e["ref"] for e in r["items"] if e.get("eval") and e.get("ok") is False}
    assert fails <= KNOWN_FLOOR_FAILS, fails - KNOWN_FLOOR_FAILS
    assert r["eval_pass"] == r["eval_rows"] >= 7
    for ref in ("ASH-005", "ASH-006"):
        e = next(x for x in r["items"] if x["ref"] == ref)
        assert e["shown"]["from"] == "sean" and e["f_ok"], e


def test_sean_floors_are_derived_from_height():
    import json
    d = json.load(open(os.path.join(TWIN, "data", "ashdod_gis_layer13_fused_v051_b33.json"), encoding="utf-8"))
    t2 = [b for b in d["buildings"] if b[6] == 2 and b[3]]
    same = sum(1 for b in t2 if b[3] == round(b[2] / 3.25))
    assert same / len(t2) > 0.95, (same, len(t2))
