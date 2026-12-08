"""גובה מצל: מיקום השמש מול NREL SPA (pvlib) כולל שבירת אור באטמוספרה.

הצל נוצר מאור שנשבר באטמוספרה, ולכן אורך הצל תלוי בגובה השמש הנראה (e + R) ולא בגיאומטרי.
הייחוס: pvlib 0.16.1 spa_python, אשדוד (הארז), 270 שמשות ב-2026 בגובה > 5°, 1013.25 hPa, ‏20°C
(solar_reference_shadow_pvlib_spa.json – נוצר מראש, הבדיקה לא דורשת pvlib).
לפני התיקון: שגיאה מול הגובה הנראה עד 0.152° (גובה בניין 30 מ' בשמש 5.5° יצא 29.22 מ').
"""
import json
import math
import os
import sys
from datetime import datetime

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from yazam import shadow  # noqa: E402

REF = json.load(open(os.path.join(os.path.dirname(__file__), "solar_reference_shadow_pvlib_spa.json")))


def _rows():
    for r in REF["rows"]:
        yield r, datetime.fromisoformat(r["utc"].replace("Z", "+00:00"))


def test_reference_is_meaningful():
    assert len(REF["rows"]) >= 200
    assert min(r["elev_geom"] for r in REF["rows"]) < 8 and max(r["elev_geom"] for r in REF["rows"]) > 75


def test_geometric_elevation_and_azimuth_vs_spa():
    for r, dt in _rows():
        e, az = shadow.sun_position(dt, REF["lat"], REF["lon"])
        assert abs(e - r["elev_geom"]) < 0.02, r
        assert abs((az - r["az"] + 180) % 360 - 180) < 0.05, r


def test_apparent_elevation_vs_spa():
    worst = 0.0
    for r, dt in _rows():
        e, _, refr = shadow.apparent_sun_position(dt, REF["lat"], REF["lon"], REF["pressure_hpa"], REF["temp_c"])
        worst = max(worst, abs(e - r["elev_app"]))
        assert refr > 0
    assert worst < 0.02, worst            # היה 0.152° בלי שבירה


def test_refraction_formula_known_values():
    # SPA eq. 42 בתנאי ייחוס 1010 hPa / 10°C: באופק ‎~0.48°, ב-10° ‎~0.09°, ב-45° ‎~0.017°
    assert abs(shadow.refraction_deg(0.0, 1010, 10) - 0.4823) < 0.002
    assert abs(shadow.refraction_deg(10.0, 1010, 10) - 0.0900) < 0.002
    assert abs(shadow.refraction_deg(45.0, 1010, 10) - 0.0170) < 0.001
    assert shadow.refraction_deg(-2.0) == 0.0
    # לחץ גבוה / אוויר קר → שבירה גדולה יותר
    assert shadow.refraction_deg(10, 1030, 0) > shadow.refraction_deg(10, 990, 30)


def test_height_from_shadow_uses_apparent_elevation():
    # שמש נמוכה בבוקר חורפי – ההשפעה הגדולה ביותר
    for r, dt in _rows():
        if r["elev_app"] < 12:
            L = 30.0 / math.tan(math.radians(r["elev_app"]))   # צל אמיתי של בניין 30 מ'
            out = shadow.height_from_shadow(L, dt, REF["lat"], REF["lon"])
            # סבולת = השגיאה של 0.02° בגובה השמש מוכפלת ברגישות dH/de = L·sec²e (‎~0.1 מ' בשמש 5°)
            tol = L / math.cos(math.radians(r["elev_app"])) ** 2 * math.radians(0.02)
            assert abs(out["h"] - 30.0) < tol, (r, out["h"], tol)
            assert out["sun_elev"] > out["sun_elev_geom"] and out["refraction_deg"] > 0.05
            # הגיאומטרי לבדו היה מוטה כלפי מטה
            assert L * math.tan(math.radians(out["sun_elev_geom"])) < 30.0 - 0.15
            # σ כולל את אי־הוודאות בלחץ/טמפרטורה של יום הצילום
            base = math.hypot(math.tan(math.radians(out["sun_elev"])) * 0.5,
                              L / math.cos(math.radians(out["sun_elev"])) ** 2 * math.radians(0.1))
            assert out["sigma"] >= base
