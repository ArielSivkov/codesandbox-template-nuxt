"""בדיקת משימה 2 בתור (QUEUE.md): 17 מגדלי אשדוד (twin_ashdod_towers_geoint_v1)
באריחי integration עם גובה AGL, אי-ודאות (±σ), מקור, ובדיקת קנרית שמוכיחה שהבדיקה תופסת סטייה.

הרצה: python3 -m pytest twin/pipeline/tests/test_ashdod_17_towers.py -q
"""
from __future__ import annotations

import copy
import gzip
import json
import math
import os
import subprocess
import sys

TWIN = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(TWIN, "pipeline"))
from frame import SAMPLE_TO_ITM  # noqa: E402

DE, DN = SAMPLE_TO_ITM
TOWERS_PATH = os.path.join(TWIN, "data", "ashdod_17_towers_v041_rc2.json")
TILES_DIR = os.path.join(TWIN, "integration", "world", "data", "tiles", "v")
APPLY_SCRIPT = os.path.join(TWIN, "integration", "tools", "apply_ashdod_17_towers.py")


def _load_integration_tw():
    found = {}
    tiles = {}
    for fn in sorted(os.listdir(TILES_DIR)):
        if not fn.endswith(".json.gz"):
            continue
        t = json.load(gzip.open(os.path.join(TILES_DIR, fn)))
        key = fn[:-8]
        if t.get("tw"):
            tiles[key] = t
            for e in t["tw"]:
                assert e["id"] not in found, f"כפילות מגדל {e['id']}"
                found[e["id"]] = (key, e)
    return found, tiles


def _compare_table_to_tiles(towers, found):
    errors = []
    if len(found) != len(towers):
        errors.append(f"count {len(found)} != {len(towers)}")
    for tw in towers:
        tid = tw["tower_id"]
        if tid not in found:
            errors.append(f"missing {tid}")
            continue
        key, e = found[tid]
        se, sn = round(tw["itm_e"] - DE, 2), round(tw["itm_n"] - DN, 2)
        exp_tile = f"{math.floor(se / 1000)}_{math.floor(sn / 1000)}"
        if key != exp_tile:
            errors.append(f"{tid}: tile {key} != {exp_tile}")
        if e["datum"] != "AGL":
            errors.append(f"{tid}: datum {e['datum']} != AGL")
        if e["h"] != round(tw["height_agl_m"] * 10):
            errors.append(f"{tid}: h {e['h']} != {round(tw['height_agl_m'] * 10)}")
        if e["h"] == round(tw["roof_asl_m"] * 10):
            errors.append(f"{tid}: ASL leaked into h")
        if e["s"] != round(tw["sigma_height_m"] * 10) or e["s"] <= 0:
            errors.append(f"{tid}: sigma {e['s']}")
        if e["f"] != tw["floors"]:
            errors.append(f"{tid}: floors {e['f']} != {tw['floors']}")
        if e["src"] not in ("Q", "P") or e["src_u"] != tw["source_url"]:
            errors.append(f"{tid}: source mismatch")
    return errors


def test_apply_script_check_passes():
    p = subprocess.run([sys.executable, APPLY_SCRIPT, "--check"], capture_output=True, text=True)
    assert p.returncode == 0, p.stdout + "\n" + p.stderr


def test_all_17_towers_in_integration_tiles_match_table():
    towers = json.load(open(TOWERS_PATH, encoding="utf-8"))["towers"]
    assert len(towers) == 17
    found, tiles = _load_integration_tw()
    assert _compare_table_to_tiles(towers, found) == []

    # בדיקת טביעת OSM של יוניטרייד (ASH-T04, way/98483002)
    b_map = {b["i"]: b for b in tiles["164_632"]["b"]}
    u = b_map["w98483002"]
    assert (u["h"], u["s"], u["f"], u["fl"], u["fh"], u["src"]) == (320, 25, 8, 7, 9, "Q")


def test_canary_catches_asl_injection_or_missing_tower():
    towers = json.load(open(TOWERS_PATH, encoding="utf-8"))["towers"]
    found, _ = _load_integration_tw()

    # שבירה מכוונת 1: הזרקת ASL במקום AGL
    bad_asl = copy.deepcopy(found)
    k, e = bad_asl["ASH-T01"]
    e["h"] = round(towers[0]["roof_asl_m"] * 10)
    errs = _compare_table_to_tiles(towers, bad_asl)
    assert any("ASH-T01" in m for m in errs), errs

    # שבירה מכוונת 2: השמטת מגדל
    bad_missing = copy.deepcopy(found)
    del bad_missing["ASH-T17"]
    errs2 = _compare_table_to_tiles(towers, bad_missing)
    assert any("missing ASH-T17" in m for m in errs2), errs2
