#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ESH27 Twin World — Ashdod Municipal GIS Layer 13 Tile Height Patcher (v0.5.1 · Build #33)
Pure Python stdlib (`--repo-root <TWIN_REPO_DIR>`, `--tile-json`, `--self-test`) — zero external dependencies & zero `|| true`!

Applies the 7,071 verified Ashdod building heights (Sean Rotshtein Municipal GIS Layer 13 photogrammetric baseline
+ OSM floor rescues) onto map tile building footprints using an O(1) 32m spatial hash grid in EPSG:2039, while
strictly preserving Tier-1 2026 Ground-Truth overrides (`pilot_id`, `tower_id`, `height_source_rank == 1`).
"""
import argparse
import json
import math
from pathlib import Path
from typing import Dict, List, Optional, Tuple

MAPI_OFFSET_E = 1507.82
MAPI_OFFSET_N = 757.76
CELL_SIZE_M = 32.0

SKIP_DIRS = {".git", "node_modules", "__pycache__", "scan", "workers", "deploy", "regions"}
SKIP_FILES = {
    "ashdod_17_towers_v041_rc2.json",
    "haerez_pilot_buildings_v046_rc1.json",
    "haerez_500m_bare_earth_dtm_25m.json",
    "ashdod_gis_layer13_fused_v051_b33.json",
    "haerez_500m_fused_396_v051_b33.json",
    "ashdod_tower_research_quarantine_20261126.json",
    "ashdod_yazam_10_missions.json",
    "bina_bonah_hour83_master.json",
    "mobile_character_packs_cc0_ccby.json",
    "product_tree_bom_manifest.json",
    "spacex_hr09_state.json",
    "VERSION.json",
    "package.json",
    "package-lock.json",
}


def is_finite_num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(float(v))


def polygon_centroid_and_area(coords: list) -> Optional[Tuple[float, float, float]]:
    if not isinstance(coords, list) or len(coords) < 2:
        return None
    valid = []
    for pt in coords:
        if isinstance(pt, (list, tuple)) and len(pt) >= 2 and is_finite_num(pt[0]) and is_finite_num(pt[1]):
            valid.append((float(pt[0]), float(pt[1])))
    if len(valid) < 2:
        return None
    pts = valid[:-1] if len(valid) > 2 and valid[0] == valid[-1] else valid
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    area = 0.0
    if len(pts) >= 3:
        for i in range(len(pts)):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % len(pts)]
            area += x1 * y2 - x2 * y1
        area = abs(area) * 0.5
    return (cx, cy, area)


def extract_building_itm_and_area(b: dict) -> Optional[Tuple[float, float, Optional[float]]]:
    if not isinstance(b, dict):
        return None
    x = y = None
    poly_area = None
    explicit_itm = False
    if is_finite_num(b.get("itm_e")) and is_finite_num(b.get("itm_n")):
        x, y = float(b["itm_e"]), float(b["itm_n"])
        explicit_itm = True
    elif is_finite_num(b.get("e")) and is_finite_num(b.get("n")):
        x, y = float(b["e"]), float(b["n"])
    elif is_finite_num(b.get("cx")) and is_finite_num(b.get("cy")):
        x, y = float(b["cx"]), float(b["cy"])
    elif isinstance(b.get("footprint"), list):
        res = polygon_centroid_and_area(b["footprint"])
        if res:
            x, y, poly_area = res
    elif isinstance(b.get("p"), list):
        res = polygon_centroid_and_area(b["p"])
        if res:
            x, y, poly_area = res
    if x is None or y is None or not math.isfinite(x) or not math.isfinite(y):
        return None
    if (not explicit_itm) and 160000.0 <= x <= 165600.0 and 629000.0 <= y <= 634600.0:
        x += MAPI_OFFSET_E
        y += MAPI_OFFSET_N
    if poly_area is None and is_finite_num(b.get("area_m2")) and float(b["area_m2"]) > 0:
        poly_area = float(b["area_m2"])
    return (x, y, poly_area)


def build_spatial_index(records: List[list]) -> Dict[Tuple[int, int], List[list]]:
    grid: Dict[Tuple[int, int], List[list]] = {}
    for rec in records:
        e, n = float(rec[0]), float(rec[1])
        gx = int(math.floor(e / CELL_SIZE_M))
        gy = int(math.floor(n / CELL_SIZE_M))
        grid.setdefault((gx, gy), []).append(rec)
    return grid


def patch_tile_buildings(buildings: List[dict], spatial_grid: Dict[Tuple[int, int], List[list]]) -> Dict[str, int]:
    stats = {"inspected": 0, "patched_gis": 0, "skipped_tier1_locked": 0, "unmatched_or_invalid": 0}
    used_uids = set()

    for b in buildings:
        if not isinstance(b, dict):
            stats["unmatched_or_invalid"] += 1
            continue
        stats["inspected"] += 1

        if b.get("pilot_id") or b.get("tower_id") or b.get("height_source_rank") == 1:
            stats["skipped_tier1_locked"] += 1
            continue

        loc = extract_building_itm_and_area(b)
        if loc is None:
            stats["unmatched_or_invalid"] += 1
            continue
        be, bn, b_area = loc
        gx = int(math.floor(be / CELL_SIZE_M))
        gy = int(math.floor(bn / CELL_SIZE_M))

        best_rec = None
        best_score = 1e9
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for rec in spatial_grid.get((gx + dx, gy + dy), ()):
                    uid = int(rec[5])
                    if uid in used_uids:
                        continue
                    re_e, re_n, h_agl, fl, r_area, _, tier, sig_h = rec
                    dist = math.hypot(be - re_e, bn - re_n)
                    max_r = min(15.0, max(6.5, 0.90 * math.sqrt(max(25.0, float(r_area)))))
                    if dist > max_r:
                        continue
                    area_pen = 0.0
                    if b_area and b_area > 15.0 and r_area > 15.0:
                        ratio = max(b_area / r_area, r_area / b_area)
                        if ratio > 6.5:
                            continue
                        area_pen = 0.6 * math.log(ratio)
                    score = dist + area_pen
                    if score < best_score:
                        best_score = score
                        best_rec = rec

        if best_rec is None:
            stats["unmatched_or_invalid"] += 1
            continue

        re_e, re_n, h_agl, fl, r_area, uid, tier, sig_h = best_rec
        used_uids.add(int(uid))

        compact = ("h" in b and "height" not in b and "height_m" not in b)
        if compact:
            b["h"] = round(float(h_agl), 2)
            b["l"] = int(fl)
            b["src"] = "G13" if int(tier) == 2 else ("T1" if int(tier) == 1 else "L")
        else:
            if "height" in b and "height_m" not in b:
                b["height"] = round(float(h_agl), 2)
                b["levels"] = int(fl)
            else:
                b["height_m"] = round(float(h_agl), 2)
                b["floors"] = int(fl)
            b["extrusion_datum"] = "AGL"
            b["sigma_height_m"] = round(float(sig_h), 2)
            b["gis_uniq_id"] = int(uid)
            b["height_source_rank"] = int(tier)
            b["source_url"] = "https://www.ashdod.muni.il/"
        stats["patched_gis"] += 1

    return stats


def extract_building_list(tile_data):
    if isinstance(tile_data, dict):
        if isinstance(tile_data.get("buildings"), list):
            return tile_data["buildings"]
        if isinstance(tile_data.get("b"), list) and tile_data["b"] and isinstance(tile_data["b"][0], dict):
            return tile_data["b"]
    return None


def iter_candidate_tile_jsons(twin_dir: Path):
    for p in sorted(twin_dir.rglob("*.json")):
        if any(part in SKIP_DIRS for part in p.relative_to(twin_dir).parts):
            continue
        if p.name in SKIP_FILES:
            continue
        if p.stat().st_size > 15_000_000:
            continue
        yield p


def run_self_test(fused_payload: dict) -> None:
    records = fused_payload["buildings"]
    assert len(records) >= 7000, f"Expected >= 7000 fused records, got {len(records)}"
    grid = build_spatial_index(records)
    r0 = records[0]
    synth = [
        {"id": "test_gis_match", "itm_e": r0[0] + 1.2, "itm_n": r0[1] - 0.8, "height_m": 9.0, "floors": 3},
        {"id": "test_locked_t1", "itm_e": r0[0], "itm_n": r0[1], "height_m": 100.0, "floors": 29, "pilot_id": "ASH-PLT-12"},
        {"id": "test_corrupt_nan", "itm_e": float("nan"), "itm_n": 634900.0, "height_m": 8.0},
    ]
    st = patch_tile_buildings(synth, grid)
    assert st["patched_gis"] == 1, f"Expected 1 patched building, got {st}"
    assert st["skipped_tier1_locked"] == 1, f"Expected 1 skipped Tier-1 lock, got {st}"
    assert synth[0]["height_m"] == round(float(r0[2]), 2)
    assert synth[1]["height_m"] == 100.0
    print(f"GIS_LAYER13_PATCHER_SELF_TEST_OK: {len(records)} Ashdod records indexed, Tier-1 lock & NaN guard verified")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--gis-json",
        default=str(Path(__file__).resolve().parents[1] / "data/ashdod_gis_layer13_fused_v051_b33.json"),
    )
    ap.add_argument("--tile-json", help="Patch a single tile JSON file in-place")
    ap.add_argument("--repo-root", help="Scan and patch all candidate Ashdod tile JSONs under <repo-root>/twin")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()

    payload = json.loads(Path(args.gis_json).read_text(encoding="utf-8"))
    if args.self_test:
        run_self_test(payload)
        return

    grid = build_spatial_index(payload["buildings"])

    if args.tile_json:
        tp = Path(args.tile_json)
        data = json.loads(tp.read_text(encoding="utf-8"))
        blist = extract_building_list(data)
        if blist is not None:
            st = patch_tile_buildings(blist, grid)
            if st["patched_gis"] > 0:
                tp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            print(json.dumps({"tile": str(tp), **st}))
        return

    if args.repo_root:
        twin_dir = Path(args.repo_root) / "twin"
        files_patched = 0
        buildings_patched = 0
        for tp in iter_candidate_tile_jsons(twin_dir):
            try:
                data = json.loads(tp.read_text(encoding="utf-8"))
            except Exception:
                continue
            blist = extract_building_list(data)
            if not blist:
                continue
            st = patch_tile_buildings(blist, grid)
            if st["patched_gis"] > 0:
                tp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
                files_patched += 1
                buildings_patched += st["patched_gis"]
        print(json.dumps({
            "status": "GIS_LAYER13_REPO_PATCH_OK",
            "indexed_records": len(payload["buildings"]),
            "tile_files_patched": files_patched,
            "buildings_patched": buildings_patched,
        }))
        return

    run_self_test(payload)


if __name__ == "__main__":
    main()
