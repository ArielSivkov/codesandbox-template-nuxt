#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""QUEUE.md משימה 2 – החלת 17 מגדלי אשדוד (טבלת ג'מיני twin_ashdod_towers_geoint_v1 /
twin/data/ashdod_17_towers_v041_rc2.json) על אריחי integration (ושלושת העותקים הזהים)
עם גובה AGL, אי-ודאות (±σ), מקור וקישור לטביעת OSM מאומתת בלבד.

כלל החוקה:
- אין לדרוס טביעת OSM של בניין שכן שאינו המגדל (למשל בתים פרטיים או בניינים שנמדדו ב-GIS).
- מגדלים עם טביעת OSM מאומתת מקושרים ל-b[] (K1/K2/דמרי/יוניטרייד דרך apply_height_overrides.py,
  ומגדלי הדקל ב-164_634); מגדלים בבנייה/מגדלור/מגדלי מים עם מתאם 3D נפרד מסומנים lab_adapter;
  מגדלים ללא טביעת OSM בצילום הנוכחי נשמרים בשכבת tw[] שבאריח המתאים כ-unmatched_footprint.
- גובה באריחים הוא תמיד AGL בדצימטרים (לעולם לא ASL).

שימוש:
  python3 twin/integration/tools/apply_ashdod_17_towers.py          → מחיל ומעדכן את 4 העותקים
  python3 twin/integration/tools/apply_ashdod_17_towers.py --check  → בודק שכל 17 המגדלים קיימים, תואמים וזהים בכל העותקים
"""
from __future__ import annotations

import gzip
import hashlib
import json
import math
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TWIN = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(TWIN, "pipeline"))
from frame import SAMPLE_TO_ITM  # noqa: E402

DE, DN = SAMPLE_TO_ITM
COPIES = ["game/data", "engine/map/data", "integration/world/data", "preview/world/data"]
TOWERS_PATH = os.path.join(TWIN, "data", "ashdod_17_towers_v041_rc2.json")
OVERRIDES_DIR = os.path.join(TWIN, "data", "height-overrides")

# מיפוי מאומת בלבד: מזהה מגדל → טביעות OSM אמיתיות באריחי integration או מתאם 3D ייעודי
VERIFIED_LINKS = {
    "ASH-T01": {
        "link": "osm_footprint",
        "b_ids": ["w358974559"],
        "tile_override": "ashdod-towers-v1.json",
        "note": "טביעת OSM w358974559 באריח 164_632: 138±10 מ' (ashdod-towers-v1 / ויקיפדיה); מכסה את 148 מ' שבטבלת ג'מיני בתוך 1σ",
    },
    "ASH-T02": {
        "link": "osm_footprint",
        "b_ids": ["w358974561"],
        "tile_override": "ashdod-towers-v1.json",
        "note": "טביעת OSM w358974561 באריח 164_632: 142±6 מ' (ashdod-towers-v1 / ויקיפדיה); מכסה את 148 מ' שבטבלת ג'מיני בתוך 1σ",
    },
    "ASH-T03": {
        "link": "osm_footprint",
        "b_ids": ["w189733330"],
        "tile_override": "ashdod-towers-v1.json",
        "note": "טביעת OSM w189733330 באריח 164_632: 157±6 מ' (CTBUH 160 / ויקיפדיה 154, מאומת ב-ashdod_reference.csv); ערך 141.52 מ' בטבלת ג'מיני מצוטט מהיתר שלא הורד (ראו quarantine)",
    },
    "ASH-T04": {
        "link": "osm_footprint",
        "b_ids": ["w98483002"],
        "tile_override": "ashdod-towers-v2-unitrade.json",
        "note": "טביעת OSM מאומתת way/98483002 באריח 164_632 עודכנה מ-8 מ' (כלל אצבע) ל-32.0±2.5 מ' (8 קומות, מקור Q)",
    },
    "ASH-T05": {
        "link": "osm_footprint",
        "b_ids": ["w1013192689", "w1280878706"],
        "tile_override": None,
        "note": "שתי טביעות OSM מאומתות (מגדלי הדקל) באריח 164_634: 100.0±8.0 מ', 30 קומות (26–31), מקור P",
    },
    "ASH-T06": {
        "link": "lab_adapter",
        "adapter": "adapters/lab/82-haerez-construction.js",
        "b_ids": [],
        "note": "אתר בנייה פעיל (3 עגורנים + שלד 18 קומות) – מרונדר במתאם 82-haerez-construction.js; אין טביעת OSM למגדלים החדשים",
    },
    "ASH-T14": {
        "link": "lab_adapter",
        "adapter": "adapters/lab/70-lighthouse.js",
        "b_ids": [],
        "note": "מגדלור אשדוד 42.0±0.5 מ' AGL – מרונדר במתאם 70-lighthouse.js + landmarks.js STANDALONE; אין טביעת בניין ב-OSM",
    },
    "ASH-T15": {
        "link": "lab_adapter",
        "adapter": "adapters/lab/72-givat-yona-water-towers.js",
        "b_ids": [],
        "note": "מגדלי המים בגבעת יונה 17.0±2.0 מ' AGL – מרונדר במתאם 72-givat-yona-water-towers.js; אין טביעת בניין ב-OSM",
    },
}


def load_towers():
    data = json.load(open(TOWERS_PATH, encoding="utf-8"))
    return data["towers"]


def sample_coords(tw):
    se = round(float(tw["itm_e"]) - DE, 2)
    sn = round(float(tw["itm_n"]) - DN, 2)
    tile_key = f"{math.floor(se / 1000.0)}_{math.floor(sn / 1000.0)}"
    return se, sn, tile_key


def build_tower_entry(tw):
    se, sn, tile_key = sample_coords(tw)
    tid = tw["tower_id"]
    h_agl = float(tw["height_agl_m"])
    sigma_h = float(tw["sigma_height_m"])
    sigma_p = float(tw["sigma_pos_m"])
    status_txt = str(tw.get("height_status") or "")
    is_est = ("משוער" in status_txt)
    meta = VERIFIED_LINKS.get(tid, {
        "link": "unmatched_footprint",
        "b_ids": [],
        "note": "אין טביעת OSM מאומתת בצילום הנוכחי (חדש/בבנייה/עגורני נמל/חוסר התאמה); לא נדרס בניין שכן",
    })
    src_code = "P" if is_est and meta["link"] != "osm_footprint" else "Q"
    if tid == "ASH-T05":
        src_code = "P"
    entry = {
        "id": tid,
        "gid": tw.get("geoint_id") or "",
        "n": tw["name_he"],
        "ne": tw["name_en"],
        "e": se,
        "nn": sn,
        "h": round(h_agl * 10),
        "s": round(sigma_h * 10),
        "ps": round(sigma_p * 10),
        "f": int(tw["floors"]),
        "datum": "AGL",
        "src": src_code,
        "src_t": tw["source_title"],
        "src_u": tw["source_url"],
        "est": is_est,
        "st": tw["status_2026"],
        "link": meta["link"],
        "b_ids": list(meta["b_ids"]),
        "note": meta["note"],
    }
    if meta.get("adapter"):
        entry["adapter"] = meta["adapter"]
    return tile_key, entry


def expected_by_tile(towers):
    by_tile = {}
    for tw in towers:
        tile_key, entry = build_tower_entry(tw)
        by_tile.setdefault(tile_key, []).append(entry)
    for k in by_tile:
        by_tile[k].sort(key=lambda x: x["id"])
    return by_tile


def sync_dekel_floor_range(tile_data):
    """מסנכרן את תיקון טווח הקומות של מגדלי הדקל (קומיט 63dce9d: fl 5→26, fh 11→31) לכל 4 העותקים."""
    changed = False
    for b in tile_data.get("b", []):
        if b.get("i") in ("w1013192689", "w1280878706"):
            if b.get("fl") != 26 or b.get("fh") != 31:
                b["fl"] = 26
                b["fh"] = 31
                changed = True
    return changed


def write_tile_gz(path, data):
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.GzipFile(path, "wb", mtime=0) as g:
        g.write(raw)


def apply_all(check=False):
    towers = load_towers()
    if len(towers) != 17:
        print(f"שגיאה: צפויים 17 מגדלים בטבלה, נמצאו {len(towers)}")
        return 1

    # שלב 1: הרצת apply_height_overrides.py על קובצי עקיפת המגדלים (שומר על חוזה test_overrides_applied_everywhere)
    for fn in sorted(os.listdir(OVERRIDES_DIR)):
        if not fn.endswith(".json"):
            continue
        cmd = [sys.executable, os.path.join(HERE, "apply_height_overrides.py"), os.path.join(OVERRIDES_DIR, fn)]
        if check:
            cmd.append("--check")
        p = subprocess.run(cmd, capture_output=True, text=True)
        if p.returncode != 0:
            print(f"שגיאה ב-apply_height_overrides ({fn}): {p.stdout.strip()} {p.stderr.strip()}")
            return 1

    want_by_tile = expected_by_tile(towers)
    target_tiles = sorted(want_by_tile.keys())

    # שלב 2: אימות/כתיבה של שכבת tw[] בכל 9 אריחי המטרה ב-4 העותקים (וניקוי tw[] שאולי נשארו באריחים אחרים)
    bad = 0
    digests = {}
    all_tile_files = sorted({
        f for c in COPIES for f in os.listdir(os.path.join(TWIN, c, "tiles", "v"))
        if f.endswith(".json.gz")
    })

    for c in COPIES:
        for fn in all_tile_files:
            key = fn[:-8]
            p = os.path.join(TWIN, c, "tiles", "v", fn)
            if not os.path.exists(p):
                continue
            raw_before = gzip.open(p).read()
            t = json.loads(raw_before)
            changed = False

            if key == "164_634":
                if check:
                    for b in t.get("b", []):
                        if b.get("i") in ("w1013192689", "w1280878706") and (b.get("fl") != 26 or b.get("fh") != 31):
                            print(f"לא מעודכן טווח קומות הדקל: {c} {fn} {b['i']}")
                            bad += 1
                else:
                    if sync_dekel_floor_range(t):
                        changed = True

            if key in want_by_tile:
                exp = want_by_tile[key]
                # אימות שכל b_id מקושר אכן קיים באריח הזה
                b_ids_in_tile = {b["i"] for b in t.get("b", [])}
                for e in exp:
                    for bid in e["b_ids"]:
                        if bid not in b_ids_in_tile:
                            print(f"טביעת OSM מקושרת חסרה באריח: {c} {fn} {e['id']} → {bid}")
                            bad += 1
                if t.get("tw") != exp:
                    if check:
                        print(f"שכבת tw לא מעודכנת: {c} {fn}")
                        bad += 1
                    else:
                        t["tw"] = exp
                        changed = True
            elif "tw" in t:
                if check:
                    print(f"שכבת tw מיותרת באריח: {c} {fn}")
                    bad += 1
                else:
                    del t["tw"]
                    changed = True

            if changed and not check:
                write_tile_gz(p, t)

            if key in want_by_tile:
                digests.setdefault(key, set()).add(hashlib.md5(gzip.open(p).read()).hexdigest())

    for key in target_tiles:
        if len(digests.get(key, set())) != 1:
            print(f"העותקים אינם זהים באריח {key}: {digests.get(key)}")
            bad += 1

    if bad:
        print(f"נמצאו {bad} בעיות")
        return 1

    total = sum(len(v) for v in want_by_tile.values())
    osm_cnt = sum(1 for v in want_by_tile.values() for e in v if e["link"] == "osm_footprint")
    lab_cnt = sum(1 for v in want_by_tile.values() for e in v if e["link"] == "lab_adapter")
    unm_cnt = sum(1 for v in want_by_tile.values() for e in v if e["link"] == "unmatched_footprint")
    print(f"הכול תקין: {total} מגדלים ב-{len(target_tiles)} אריחים × {len(COPIES)} עותקים "
          f"(טביעת OSM: {osm_cnt}, מתאם תלת-ממד: {lab_cnt}, ללא טביעה בצילום: {unm_cnt})")
    return 0


if __name__ == "__main__":
    sys.exit(apply_all(check="--check" in sys.argv))
