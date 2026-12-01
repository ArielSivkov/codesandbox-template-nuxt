"""העולם מול אמת השטח (groundtruth/displayed_vs_reference.py, 01.12.2026).

1. כל בניין ב-ashdod_reference.csv עם use_in_eval=1 וגובה מפורש במקור: הגובה שהעולם מציג בתוך 2σ שהעולם מצהיר עליו.
   (נכשל על הנתונים לפני 01.12: אסותא אשדוד הוצג 8±4 מ' מול 38 מ' במקור – 7.5σ.)
2. קבצי עקיפת הגובה המתועדים (data/height-overrides) מוחלים בכל עותקי האריחים.
3. כשלי קומות ידועים לא גדלים: ASH-005 (מלון לאונרדו, 13 קומות) ו-ASH-006 (נועה, 5 קומות) – גובה שון נכון,
   אבל טווח הקומות מחושב בגובה קומת מגורים (3.0/3.45 מ') ויוצא צר מדי. 'לא הוכרע' – פתוח בתור.
"""
import os
import subprocess
import sys

TWIN = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(TWIN, "groundtruth"))

from displayed_vs_reference import evaluate  # noqa: E402

KNOWN_FLOOR_FAILS = {"ASH-005", "ASH-006"}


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
    assert r["eval_pass"] >= 5
