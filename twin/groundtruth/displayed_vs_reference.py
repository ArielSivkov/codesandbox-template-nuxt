"""העולם מול אמת השטח המתועדת: האם הגובה וטווח הקומות *שהעולם מציג* מכסים את מה שהמקורות אומרים?

לכל בניין ב-ashdod_reference.csv שזוהה לטביעת OSM (osm_way_id) – קוראים מה שהעולם מציג באמת
(אריח integration/world/data + גבהי שון 19-sean-heights.js, אותו כלל כמו haerez_scorecard.py) ובודקים:
  גובה:  |h_מוצג − h_מקור| ≤ 2σ_מוצג   (σ שהעולם מצהיר עליו חייב לכסות את המקור; 2σ ≈ 95%)
  קומות: קומות המקור (או floors_alt) בתוך [fl, fh] שבכרטיס הבניין
"use_in_eval=1" (אמינות high/medium, בניין לא השתנה) = השורות שחייבות לעבור. השאר מדווחות בלבד.
שום מספר לא מומצא: כל ערך נקרא מהאריח, מהמתאם או מהקובץ.

הרצה: python3 twin/groundtruth/displayed_vs_reference.py [--check]   → displayed_vs_reference.json
"""
from __future__ import annotations
import csv, gzip, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from haerez_scorecard import DATA, read_sean, m2f_res, sean_floor_range  # noqa: E402

OUT = os.path.join(HERE, "displayed_vs_reference.json")


def ref_rows():
    with open(os.path.join(HERE, "ashdod_reference.csv"), encoding="utf-8") as f:
        return [r for r in csv.DictReader(l for l in f if not l.startswith("#")) if r["osm_way_id"]]


def num(x):
    return float(x) if x not in (None, "") else None


def evaluate():
    rows = ref_rows(); want = {r["osm_way_id"]: r for r in rows}
    D, ssig = read_sean()
    tiles = {}
    for fn in sorted(os.listdir(os.path.join(DATA, "tiles", "v"))):
        for b in json.load(gzip.open(os.path.join(DATA, "tiles", "v", fn)))["b"]:
            if b["i"] in want:
                tiles[b["i"]] = (fn.split(".")[0], b)
    out = []
    for r in rows:
        w = r["osm_way_id"]
        if w not in tiles:
            out.append({"ref": r["ref_id"], "osm": w, "status": "לא באריחים"}); continue
        key, b = tiles[w]
        h, s, fl, fh, kind = b["h"] / 10, b["s"] / 10, b["fl"], b["fh"], "tile:" + b["src"]
        if w in D and abs(m2f_res(D[w][0]) - D[w][1]) < 2:          # שון גובר (אותו כלל כמו world.js/כרטיס הציון)
            h, f = D[w]; s = ssig
            fl, fh = sean_floor_range(h, s, f, b.get("t", "")); kind = "sean"
        rh, rf, rfa = num(r["height_m"]), num(r["floors"]), num(r["floors_alt"])
        e = {"ref": r["ref_id"], "osm": w, "tile": key, "eval": r["use_in_eval"] == "1", "reliability": r["reliability"],
             "shown": {"h": h, "s": s, "fl": fl, "fh": fh, "from": kind}, "ref_h": rh, "ref_floors": rf}
        ok = True
        if rh is not None:
            e["dh"] = round(h - rh, 2); e["h_ok"] = abs(h - rh) <= 2 * s + 1e-9; ok &= e["h_ok"]
        if rf is not None:
            e["f_ok"] = any(x is not None and fl <= x <= fh for x in (rf, rfa)); ok &= e["f_ok"]
        e["ok"] = ok
        out.append(e)
    ev = [e for e in out if e.get("eval")]
    return {"v": 1, "rule": "גובה: |Δ| ≤ 2σ המוצג; קומות: קומות המקור בתוך [fl,fh] המוצג",
            "rows": len(out), "eval_rows": len(ev), "eval_pass": sum(1 for e in ev if e["ok"]),
            "all_pass": sum(1 for e in out if e.get("ok")), "fails": [e["ref"] for e in out if e.get("ok") is False],
            "items": out}


if __name__ == "__main__":
    r = evaluate()
    if "--check" in sys.argv:
        old = json.load(open(OUT, encoding="utf-8"))
        sys.exit(0 if old == json.loads(json.dumps(r, ensure_ascii=False)) else 1)
    json.dump(r, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for e in r["items"]:
        print(e["ref"], e.get("eval"), e.get("shown"), "ref h", e.get("ref_h"), "fl", e.get("ref_floors"), "→", "✓" if e.get("ok") else "✗")
    print("eval", r["eval_pass"], "/", r["eval_rows"], "· הכול", r["all_pass"], "/", r["rows"], "· נכשלו", r["fails"])
