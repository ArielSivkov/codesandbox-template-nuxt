#!/usr/bin/env python3
"""build_intel.py — שכבת מודיעין עירוני לאשדוד (עולם 27).

קלט: twin/research/ashdod-intel/raw-research.json (תוצאת החטיבה: גדודים + צוות אדום).
פלט: twin/integration/world/data/intel/ashdod.json (מסגרת הדגימה, כמו האריחים).

מיקום, לפי סדר אמינות (loc):
  src   – קואורדינטה שהמחקר מצא במקור (ויקיפדיה וכו'), WGS84 → ITM → מסגרת הדגימה
  osm   – התאמת שם לבניין בעל שם באריחי אשדוד (OSM, ODbL)
  st    – נקודה על רחוב שמופיע בשדה הכתובת בלבד (עם מספר בית / "רח'"/"שד'" לפניו) – משוער
  approx– קואורדינטה מהמקור שהצוות האדום פקפק בדיוקה (חומרה בינונית/נמוכה); בחומרה גבוהה → none
  none  – אין מיקום: מופיע ברשימה בלבד
שום קואורדינטה לא מומצאת. הצוות האדום: פריטים ב-drop_ids יוצאים, כפילויות מתאחדות לפריט הראשון.
"""
from __future__ import annotations
import argparse, glob, gzip, json, os, re, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from yazam.geo import to_itm, COORD_Q  # noqa: E402

OFF = (1507.82, 757.76)  # ITM אמיתי − מסגרת הדגימה (ITM.SAMPLE_OFFSET)
KINDS = {"spots": "ספוטים", "construction": "בבנייה", "planning": "בתכנון", "land": "קרקעות",
         "renewal": "התחדשות", "muni": "עירייה וכתבות", "gis": "מקורות GIS"}


PREFIX = re.compile(r"^(שדרות|שד|רחוב|רח|סמטת|סמ)\s+")


def street_key(n):
    return PREFIX.sub("", norm(n))


def norm(s):
    s = re.sub(r"[\"'׳״()\-–,.:]", " ", s or "")
    return re.sub(r"\s+", " ", s).strip()


def dec(r, ox, oy):
    a = np.asarray(r, dtype=np.float64).reshape(-1, 2) / COORD_Q
    a = np.cumsum(a, axis=0); a[:, 0] += ox; a[:, 1] += oy
    return a


def load_city(tdir):
    blds, streets, bb = [], {}, [1e18, 1e18, -1e18, -1e18]
    for f in sorted(glob.glob(os.path.join(tdir, "*.json.gz"))):
        v = json.load(gzip.open(f)); x0, y0 = v["o"]
        bb = [min(bb[0], x0), min(bb[1], y0), max(bb[2], x0 + 1000), max(bb[3], y0 + 1000)]
        for b in v["b"]:
            if b.get("n") and b.get("r"):
                a = dec(b["r"][0], x0, y0); blds.append((norm(b["n"]), b["n"], float(a[:, 0].mean()), float(a[:, 1].mean())))
        for r in v["rd"]:
            n = norm(r.get("n", ""))
            if len(n) >= 3:
                streets.setdefault(n, []).append(dec(r["r"], x0, y0))
    st = {}
    for n, segs in streets.items():
        pts = np.vstack(segs); c = pts.mean(axis=0)
        p = pts[np.argmin(((pts - c) ** 2).sum(1))]  # נקודת הרחוב הקרובה למרכזו – תמיד על הרחוב
        st[n] = (float(p[0]), float(p[1]))
    return blds, st, bb


def match_street(addr, name, cat, snames):
    """רחוב מתוך שדה הכתובת בלבד. מקבלים רק אם אחריו מספר בית, או שהכתובת מתחילה בו (אחרי "רח'/שד'" אופציונלי).
    "בין X ל-Y", "ליד X", "לאורך X" – לא מקבלים (טווחים, לא נקודה). מחזיר (שם בלי קידומת, האם שדרות).
    שם רחוב שמופיע גם בשם הפריט (נחל לכיש, גשר עד הלום) – רק עם מספר בית, אלא אם הפריט הוא רחוב בעצמו.
    בין כמה מועמדים: עם מספר בית קודם, אחר כך הראשון בכתובת, אחר כך הארוך."""
    hay = " " + norm(addr) + " "
    if len(hay.strip()) < 2:
        return None
    nm, best = norm(name), None
    for s in snames:
        for mo in re.finditer(r"(?<=\s)((?:רחוב|רח|שדרות|שד)\s+)?" + re.escape(s) + r"(?=\s)(\s+\d+)?", hay):
            has_num, at_start = bool(mo.group(2)), mo.start() <= 1
            if not (has_num or at_start):
                continue
            if s in nm and not has_num and cat != "רחוב":
                continue
            rank = (0 if has_num else 1, mo.start(), -len(s))
            if best is None or rank < best[0]:
                best = (rank, (s, bool(mo.group(1)) and mo.group(1).startswith("שד")))
    return best[1] if best else None


COORD_WORDS = re.compile(r"קואורדינ|lat|lon|נקוד|מיקום|דיוק|ביבשה|עגול")


def main(argv=None):
    ap = argparse.ArgumentParser()
    root = os.path.normpath(os.path.join(HERE, ".."))
    ap.add_argument("--raw", default=os.path.join(root, "research/ashdod-intel/raw-research.json"))
    ap.add_argument("--tiles", default=os.path.join(root, "integration/world/data/tiles/v"))
    ap.add_argument("--out", default=os.path.join(root, "integration/world/data/intel/ashdod.json"))
    ap.add_argument("--built", default=os.environ.get("SOURCE_DATE_EPOCH", ""))
    a = ap.parse_args(argv)
    raw = json.load(open(a.raw, encoding="utf-8"))
    blds, streets, bb = load_city(a.tiles)
    variants = {}
    for full in streets:
        variants.setdefault(street_key(full), []).append(full)
    snames = sorted(variants, key=len, reverse=True)

    drop, red_by, dup_of = set(), {}, {}
    for r in raw.get("red", []):
        drop |= set(r.get("drop_ids", []))
        for f in r.get("findings", []):
            red_by.setdefault(f["item_id"], []).append({k: f.get(k) for k in ("severity", "problem", "fix")})
        for g in r.get("duplicates", []):
            g = [x for x in g if x not in drop]
            for x in g[1:]:
                dup_of.setdefault(x, g[0]) if g else None

    items, byid, stats = [], {}, {"loc": {}, "kind": {}, "dropped": 0, "merged": 0, "red_coord": 0}
    present = {it["id"] for bt in raw["battalions"] for it in bt["items"] if it["id"] not in drop}
    dup_of = {k: v for k, v in dup_of.items() if v in present and k != v}
    later = []
    for bt in raw["battalions"]:
        for it in bt["items"]:
            iid = it["id"]
            if iid in drop: stats["dropped"] += 1; continue
            if iid in dup_of:
                later.append((bt["key"], it)); continue
            o = {"id": iid, "k": bt["key"], "n": it["name_he"], "cat": it.get("category"), "nb": it.get("neighborhood"),
                 "addr": it.get("address"), "st": it.get("status"), "dev": it.get("developer"), "units": it.get("units"),
                 "date": it.get("date"), "note": it.get("note", ""), "src": [it["source_url"]] + it.get("extra_sources", []),
                 "lic": it.get("license_note", ""), "ver": bool(it.get("verified")), "red": red_by.get(iid, [])}
            loc, xy = "none", None
            if bt["key"] != "gis":
                if it.get("lat") is not None and it.get("lon") is not None:
                    E, N = to_itm(it["lon"], it["lat"]); x, y = E - OFF[0], N - OFF[1]
                    if bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3]:
                        loc, xy = "src", (x, y)
                        bad = [f for f in red_by.get(iid, []) if COORD_WORDS.search((f.get("problem") or "") + " " + (f.get("fix") or ""))]
                        if bad:
                            stats["red_coord"] += 1
                            if any(f.get("severity") in ("קריטי", "גבוה") for f in bad):
                                loc, xy = "none", None   # הצוות האדום פסל את הנקודה
                            else:
                                loc = "approx"
                        if xy is None:
                            pass
                if xy is None:
                    nn = norm(it["name_he"])
                    for bn, braw, x, y in blds:
                        if len(bn) >= 6 and (bn == nn or bn in nn):
                            loc, xy = "osm", (x, y); o["osm_name"] = braw; break
                if xy is None:
                    m = match_street(it.get("address") or "", it["name_he"], it.get("category"), snames)
                    if m:
                        key, boulevard = m
                        vs = variants[key]
                        pick = [v for v in vs if (v != key) == boulevard] or vs   # "שד' X" → "שדרות X"; "X" → "X"
                        if len(pick) == 1 or len({streets[v] for v in pick}) == 1:
                            loc, xy = "st", streets[pick[0]]; o["street"] = pick[0]
            o["loc"] = loc
            if xy: o["x"], o["y"] = round(xy[0], 1), round(xy[1], 1)
            items.append(o); byid[iid] = o
            stats["loc"][loc] = stats["loc"].get(loc, 0) + 1
            stats["kind"][bt["key"]] = stats["kind"].get(bt["key"], 0) + 1

    # כפילויות: מתאחדות לפריט הראשי בכל סדר (מעבר שני)
    for k, it in later:
        m = byid.get(dup_of[it["id"]])
        if not m:
            continue
        stats["merged"] += 1
        m["src"] = list(dict.fromkeys(m["src"] + [it["source_url"]] + it.get("extra_sources", [])))
        m.setdefault("dups", []).append({"id": it["id"], "k": k, "status": it.get("status"), "note": it.get("note")})
    # סיכות על אותה נקודה בדיוק: פיזור בטבעת קטנה כדי שכל אחת תהיה לחיצה (spread=מטרים)
    groups = {}
    for o in items:
        if "x" in o:
            groups.setdefault((o["x"], o["y"]), []).append(o)
    for (x, y), g in groups.items():
        for j, o in enumerate(g[1:], 1):
            ang = j * 2.39996; r = 24.0 * (1 + (j - 1) // 6)
            o["x"], o["y"] = round(x + r * np.cos(ang), 1), round(y + r * np.sin(ang), 1); o["spread"] = round(r)
    out = {"v": 1, "city": "ashdod", "frame": "sample", "sample_offset": {"dE": OFF[0], "dN": OFF[1]},
           "kinds": KINDS, "built": a.built, "stats": stats,
           "red": [{"verdict": r.get("verdict"), "coherence_he": r.get("coherence_he")} for r in raw.get("red", [])],
           "summaries": {bt["key"]: bt.get("summary_he", "") for bt in raw["battalions"]},
           "gaps": {bt["key"]: bt.get("gaps", []) for bt in raw["battalions"]},
           "items": items}
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
