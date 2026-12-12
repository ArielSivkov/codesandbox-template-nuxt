#!/usr/bin/env python3
"""Build one REGION (מצב אזורי) of עולם 27: low-LOD tiles + one compact overview pack.

Input (reproducible, no network): the all-Israel national tiles on branch `israel-data` (folder il/), which are
OpenStreetMap (Geofabrik israel-and-palestine extract, ODbL 1.0) + Copernicus GLO-30 terrain, built by the
israel-tiles GitHub Action and ALREADY in the world's sample frame (ITM true minus SAMPLE_OFFSET, see il/nat.json).
Optional enrichment: --overpass adds OSM landuse polygons and place labels (needs network to an Overpass server);
without it, land-use zones are ESTIMATED from building footprints and flagged "est" everywhere (data + UI).

Output (under --out, default twin/integration/world/data):
  regions/<slug>/manifest.json            same manifest schema as cities/<slug>/manifest.json (+ kind:"region",
                                          labels, corridors, zones, overview) – frame = sample (like Ashdod)
  regions/<slug>/tiles/t/<k>.bin.gz       YZT1 terrain + land mask, byte-identical to the national tile
  regions/<slug>/tiles/v/<k>.json.gz      vector tile, same JSON format as Ashdod's (b / rd / sea) but LOD:
                                          footprint = oriented bounding rectangle, roads class >= 1, + "lu" zones
  regions/<slug>/overview.bin.gz          YZR1: 100 m terrain grid + every building as one oriented box
  regions/<slug>/overview.json.gz         major roads, zones, coast outline (region-local metres)
  index.json                              adds/updates "regions".<slug> – the "cities" entries are not touched

Ashdod's own tiles (data/tiles/...) and cities/ashdod/manifest.json are never written.

Examples
  python build_region.py --region south-coast                      # from git: origin/israel-data
  python build_region.py --region south-coast --nat-dir /path/il   # from a checkout of the il/ folder
  python build_region.py --region south-coast --overpass           # + OSM landuse/places (network)

YZR1 layout (little-endian):
  header  "YZR1" u16 ver=1 | i32 ox i32 oy (sample-frame metres, south-west corner) | u16 gw gh step_m | u32 nb
  grid    gw*gh int16 decimetres, row 0 = NORTH, column 0 = WEST; -32768 sea, -32767 no data (flat land)
  blds    nb * (u16 cx u16 cy [0.5 m from ox,oy] | u16 w u16 l [dm] | u16 h [dm] | i16 z [dm base] | u8 ang | u8 cls)
          ang: 0..255 -> 0..180 degrees, the w side measured from +E counter-clockwise; cls see BCLS
"""
from __future__ import annotations

import argparse
import gzip
import json
import math
import os
import struct
import subprocess
import sys
import time

import numpy as np
from shapely.geometry import LineString, Point, Polygon, MultiPolygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
TWIN = os.path.dirname(HERE)
REPO = os.path.dirname(TWIN)
sys.path.insert(0, HERE)

TILE_M, COORD_Q = 1000, 10
SEA, OUTSIDE = -32768, -32767
BCLS = ["מגורים", "תעשייה ומסחר", "ציבורי", "חקלאות", "גבוה (40 מ' ומעלה)"]
ZONE_K = ["מגורים", "תעשייה", "מסחר", "חקלאות", "נמל", "ירוק"]
IND_T = {"industrial", "warehouse", "commercial", "retail", "manufacture", "factory", "hangar", "storage_tank", "office"}
PUB_T = {"school", "kindergarten", "synagogue", "college", "university", "civic", "public", "hospital", "government",
         "mosque", "church", "sports_hall", "train_station", "fire_station", "police"}
AGR_T = {"greenhouse", "farm_auxiliary", "cowshed", "shed", "stable", "barn", "farm", "sty", "silo", "chicken_coop"}
LICENCE_OSM = "© OpenStreetMap contributors, ODbL 1.0"
LICENCE_DEM = "Copernicus DEM GLO-30 © DLR e.V. / Airbus, provided under COPERNICUS by the EU and ESA"


# ------------------------------------------------------------------ national tile source (git or folder)
class NatSource:
    def __init__(self, ref=None, folder=None):
        self.ref, self.folder = ref, folder
        if folder:
            self.files = set()
            for sub in ("tiles/t", "tiles/v"):
                d = os.path.join(folder, sub)
                if os.path.isdir(d):
                    self.files |= {f"{sub}/{f}" for f in os.listdir(d)}
        else:
            out = subprocess.run(["git", "-C", REPO, "ls-tree", "-r", "--name-only", ref, "il/tiles"],
                                 capture_output=True, text=True, check=True).stdout.split()
            self.files = {p[3:] for p in out}
            self.commit = subprocess.run(["git", "-C", REPO, "rev-parse", ref], capture_output=True, text=True,
                                         check=True).stdout.strip()

    def read_many(self, paths):
        """-> {path: bytes} for paths that exist (git cat-file --batch: one process for all tiles)"""
        paths = [p for p in paths if p in self.files or p == "nat.json"]
        if self.folder:
            return {p: open(os.path.join(self.folder, p), "rb").read() for p in paths}
        proc = subprocess.Popen(["git", "-C", REPO, "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        out = {}
        for p in paths:
            proc.stdin.write(f"{self.ref}:il/{p}\n".encode()); proc.stdin.flush()
            hdr = proc.stdout.readline().split()
            if len(hdr) < 3 or hdr[1] == b"missing":
                continue
            n = int(hdr[2]); out[p] = proc.stdout.read(n); proc.stdout.read(1)
        proc.stdin.close(); proc.wait()
        return out


# ------------------------------------------------------------------ decode / encode (same ring codec as yazam/tiles.py)
def dec_ring(r, ox, oy):
    a = np.asarray(r, dtype=np.float64).reshape(-1, 2) / COORD_Q
    a = np.cumsum(a, axis=0); a[:, 0] += ox; a[:, 1] += oy
    return a


def enc_ring(coords, ox, oy):
    out, px, py = [], ox, oy
    cs = list(coords)
    if len(cs) > 1 and tuple(cs[0]) == tuple(cs[-1]):
        cs = cs[:-1]
    for x, y in cs:
        qx, qy = int(round((x - px) * COORD_Q)), int(round((y - py) * COORD_Q))
        out += [qx, qy]; px += qx / COORD_Q; py += qy / COORD_Q
    return out


def enc_m(coords, ox, oy):
    """region-local whole metres, first pair absolute (from ox,oy) then deltas"""
    out, px, py = [], 0, 0
    for x, y in coords:
        qx, qy = int(round(x - ox)), int(round(y - oy))
        out += [qx - px, qy - py]; px, py = qx, qy
    return out


def polys(g):
    if isinstance(g, Polygon): return [g]
    if isinstance(g, MultiPolygon): return list(g.geoms)
    return [x for x in getattr(g, "geoms", []) if isinstance(x, Polygon)]


def obb(poly):
    """oriented bounding rectangle -> (cx, cy, w, l, ang_rad, ring4)"""
    r = poly.minimum_rotated_rectangle
    if r.geom_type != "Polygon":
        c = poly.centroid; b = poly.bounds
        w, l = max(b[2] - b[0], 1.0), max(b[3] - b[1], 1.0)
        return c.x, c.y, w, l, 0.0, [(c.x - w / 2, c.y - l / 2), (c.x + w / 2, c.y - l / 2), (c.x + w / 2, c.y + l / 2), (c.x - w / 2, c.y + l / 2)]
    cs = list(r.exterior.coords)[:4]
    e0 = (cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]); e1 = (cs[2][0] - cs[1][0], cs[2][1] - cs[1][1])
    w, l = math.hypot(*e0), math.hypot(*e1)
    ang = math.atan2(e0[1], e0[0]) % math.pi
    c = r.centroid
    return c.x, c.y, max(w, 1.0), max(l, 1.0), ang, cs


def bcls(t, area, h_m):
    if h_m >= 40: return 4
    if t in IND_T: return 1
    if t in PUB_T: return 2
    if t in AGR_T: return 3
    if area >= 2500 and h_m <= 22: return 1          # large low footprint ≈ industry / logistics / retail (estimate)
    return 0


def gz(data: bytes) -> bytes:
    return gzip.compress(data, compresslevel=9, mtime=0)


def write(path, data: bytes):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


# ------------------------------------------------------------------ optional Overpass enrichment
def overpass_landuse(bbox_wgs, to_sample):
    import requests
    w, s, e, n = bbox_wgs
    b = f"{s},{w},{n},{e}"
    q = f"""[out:json][timeout:240];
(way["landuse"~"^(industrial|residential|commercial|retail|farmland|orchard|port|greenhouse_horticulture)$"]({b});
 relation["landuse"~"^(industrial|residential|commercial|retail|port)$"]({b});
 way["leisure"="park"]({b}); way["natural"~"^(wood|scrub)$"]({b}););
out geom;
node["place"~"^(city|town|village|suburb|neighbourhood)$"]({b}); out;"""
    url = os.environ.get("OVERPASS_URL", "https://overpass-api.de/api/interpreter")
    r = requests.post(url, data={"data": q}, timeout=300)
    r.raise_for_status()
    km = {"residential": 0, "industrial": 1, "commercial": 2, "retail": 2, "farmland": 3, "orchard": 3,
          "greenhouse_horticulture": 3, "port": 4, "park": 5, "wood": 5, "scrub": 5}
    zones, places = [], []
    for el in r.json()["elements"]:
        t = el.get("tags", {})
        if el["type"] == "node":
            x, y = to_sample(el["lon"], el["lat"])
            places.append({"name": t.get("name:he") or t.get("name", ""), "kind": "place_" + t.get("place", ""),
                           "x": x, "y": y, "src": "osm"})
            continue
        geom = el.get("geometry")
        if el["type"] == "relation":
            geom = [p for m in el.get("members", []) if m.get("role") == "outer" for p in (m.get("geometry") or [])]
        if not geom or len(geom) < 4:
            continue
        cls = km.get(t.get("landuse") or t.get("leisure") or t.get("natural"))
        if cls is None:
            continue
        try:
            p = Polygon([to_sample(g["lon"], g["lat"]) for g in geom]).buffer(0)
        except Exception:
            continue
        if p.area > 2000:
            zones.append({"k": cls, "geom": p, "est": 0, "name": t.get("name:he") or t.get("name", "")})
    return zones, places


# ------------------------------------------------------------------ main
def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--region", default="south-coast")
    ap.add_argument("--nat-git", default="origin/israel-data", help="git ref holding il/ (national tiles)")
    ap.add_argument("--nat-dir", help="local il/ folder instead of git")
    ap.add_argument("--overpass", action="store_true", help="add OSM landuse + place labels (network)")
    ap.add_argument("--city", action="append", default=None,
                    help="city tile sets (read-only) that the national set leaves out, default: ashdod (data/cities/ashdod)")
    ap.add_argument("--out", default=os.path.join(TWIN, "integration", "world", "data"))
    args = ap.parse_args(argv)
    t0 = time.time()
    log = lambda *a: print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)
    cfg = json.load(open(os.path.join(HERE, "regions", args.region + ".json"), encoding="utf-8"))
    lod = cfg.get("lod", {})
    src = NatSource(folder=args.nat_dir) if args.nat_dir else NatSource(ref=args.nat_git)
    nat = json.loads(src.read_many(["nat.json"])["nat.json"]) if args.nat_dir else json.loads(
        subprocess.run(["git", "-C", REPO, "show", f"{args.nat_git}:il/nat.json"], capture_output=True, check=True).stdout)
    dE, dN = nat["offset_itm_minus_sample"]
    from pyproj import Transformer
    fwd = Transformer.from_crs(4326, 2039, always_xy=True)
    inv = Transformer.from_crs(2039, 4326, always_xy=True)
    to_sample = lambda lon, lat: (lambda x, y: (x - dE, y - dN))(*fwd.transform(lon, lat))

    E0, N0, E1, N1 = cfg["bbox_itm_true"]
    sx0, sy0, sx1, sy1 = E0 - dE, N0 - dN, E1 - dE, N1 - dN          # sample frame
    tx0, ty0, tx1, ty1 = int(sx0 // TILE_M), int(sy0 // TILE_M), int((sx1 - 1) // TILE_M), int((sy1 - 1) // TILE_M)
    keys = [f"{tx}_{ty}" for tx in range(tx0, tx1 + 1) for ty in range(ty0, ty1 + 1)]
    data = src.read_many([f"tiles/v/{k}.json.gz" for k in keys] + [f"tiles/t/{k}.bin.gz" for k in keys])
    # the national set leaves out the tiles a city already owns (world.js: EXTRA = nat.tiles minus the city's) ->
    # take those from the city's own tile set, read-only (Ashdod's tiles are never written)
    city_used = {}
    for slug in (args.city if args.city is not None else ["ashdod"]):
        mp = os.path.join(args.out, "cities", slug, "manifest.json")
        if not os.path.exists(mp):
            continue
        for k in json.load(open(mp, encoding="utf-8"))["tiles"]:
            if k in keys and f"tiles/v/{k}.json.gz" not in data:
                for kind, ext in (("v", "json.gz"), ("t", "bin.gz")):
                    data[f"tiles/{kind}/{k}.{ext}"] = open(os.path.join(args.out, "tiles", kind, f"{k}.{ext}"), "rb").read()
                city_used[k] = slug
    have = [k for k in keys if f"tiles/v/{k}.json.gz" in data and f"tiles/t/{k}.bin.gz" in data]
    log(f"region {cfg['slug']}: {len(keys)} tiles in bbox, {len(have)} in the national set ({args.nat_dir or args.nat_git}), "
        f"{len(city_used)} from city tile sets {sorted(set(city_used.values()))}")
    ox, oy = tx0 * TILE_M, ty0 * TILE_M                                # overview origin (sample frame, SW corner)

    # ---------------------------------------------------------------- 1. decode national tiles
    blds, roads, seas, tiles_v = [], [], [], {}
    min_a = float(lod.get("min_building_m2", 12))
    for k in have:
        v = json.loads(gzip.decompress(data[f"tiles/v/{k}.json.gz"]))
        tiles_v[k] = v
        x0, y0 = v["o"]
        for b in v["b"]:
            try:
                rings = [dec_ring(r, x0, y0) for r in b["r"]]
                p = Polygon(rings[0], rings[1:]).buffer(0) if len(rings[0]) >= 3 else None
            except Exception:
                p = None
            if p is None or p.is_empty or p.area < min_a:
                continue
            p = max(polys(p), key=lambda q: q.area)
            cx, cy, w, l, ang, ring = obb(p)
            h = max(b.get("h", 30), 25) / 10.0
            blds.append({"rec": b, "k": k, "geom": p, "cx": cx, "cy": cy, "w": w, "l": l, "ang": ang, "ring": ring,
                         "h": h, "z": b.get("z", 0) / 10.0, "cls": bcls(b.get("t", ""), p.area, h), "area": p.area})
        cmap = cfg.get("road_class_map", {}).get(city_used.get(k, ""), {})
        for r in v["rd"]:
            a = dec_ring(r["r"], x0, y0)
            if len(a) >= 2:
                c = int(cmap.get(str(r["c"]), r["c"])) if cmap else r["c"]
                roads.append({"c": max(0, min(3, c)), "n": r.get("n", ""), "geom": LineString(a), "k": k})
        for sp in v.get("sea", []):
            try:
                rings = [dec_ring(r, x0, y0) for r in sp]
                seas.append(Polygon(rings[0], rings[1:]).buffer(0))
            except Exception:
                pass
    log(f"decoded {len(blds)} buildings, {len(roads)} road pieces, {len(seas)} sea polygons")

    # ---------------------------------------------------------------- 2. labels (cities, landmarks) + corridors
    cities_cfg = json.load(open(os.path.join(HERE, "cities.json"), encoding="utf-8"))["cities"]
    pts = np.array([[b["cx"], b["cy"]] for b in blds]) if blds else np.zeros((0, 2))
    labels = []
    for c in cities_cfg:
        if c["slug"] not in cfg.get("city_slugs", []):
            continue
        w, s, e, n = c["bbox"]
        x, y = to_sample((w + e) / 2, (s + n) / 2)
        # snap to the centre of the OSM built-up mass within 2.5 km of the (approximate) bbox centre
        if len(pts):
            d = np.hypot(pts[:, 0] - x, pts[:, 1] - y); sel = pts[d < 2500]
            if len(sel) > 50:
                x, y = float(np.median(sel[:, 0])), float(np.median(sel[:, 1]))
        labels.append({"id": "city-" + c["slug"], "name": c["name_he"], "kind": "city", "x": round(x), "y": round(y),
                       "src": "cities.json + מרכז הבינוי ב-OSM"})
    for g in cfg.get("label_geojson", []):
        fc = json.load(open(os.path.join(TWIN, g), encoding="utf-8"))
        for f in fc["features"]:
            if f["geometry"]["type"] != "Point":
                continue
            x, y = to_sample(*f["geometry"]["coordinates"][:2])
            if not (sx0 <= x <= sx1 and sy0 <= y <= sy1):
                continue
            pr = f["properties"]
            if pr.get("category") == "corridor_anchor_city":
                continue                                            # duplicate of the city label
            labels.append({"id": pr.get("id", ""), "name": pr.get("name_he", ""), "kind": pr.get("category", "landmark"),
                           "x": round(x), "y": round(y), "src": os.path.basename(g)})
    corridors = []
    for g in cfg.get("corridor_geojson", []):
        fc = json.load(open(os.path.join(TWIN, g), encoding="utf-8"))
        for f in fc["features"]:
            if f["geometry"]["type"] != "LineString":
                continue
            cs = [to_sample(*c[:2]) for c in f["geometry"]["coordinates"]]
            if not any(sx0 <= x <= sx1 and sy0 <= y <= sy1 for x, y in cs):
                continue
            corridors.append({"id": f["properties"].get("id", ""), "name": f["properties"].get("name_he", ""),
                              "kind": f["properties"].get("corridor_type", ""), "r": enc_m(cs, ox, oy)})
    log(f"labels {len(labels)}, corridors {len(corridors)}")

    # ---------------------------------------------------------------- 3. zones: OSM landuse (--overpass) or estimated
    zones, zone_src = [], "משוער מטביעות הבניינים (OSM): אשכולות בינוי, סיווג לפי סוג ושטח הבניין"
    if args.overpass:
        try:
            lo0, la0 = inv.transform(E0, N0); lo1, la1 = inv.transform(E1, N1)
            zones, places = overpass_landuse((lo0, la0, lo1, la1), to_sample)
            labels += [{"id": f"osm-place-{i}", **p, "x": round(p["x"]), "y": round(p["y"])} for i, p in enumerate(places) if p["name"]]
            zone_src = LICENCE_OSM + " (Overpass: landuse / leisure / natural)"
            log(f"overpass: {len(zones)} landuse polygons, {len(places)} places")
        except Exception as e:  # network blocked / server busy -> estimated zones, said so
            log("overpass failed, using estimated zones:", repr(e)[:160])
            zones = []
    if not zones:
        rects = [Polygon(b["ring"]).buffer(30, join_style=2) for b in blds]
        built = unary_union(rects).buffer(-22, join_style=2).simplify(12)
        tree = STRtree([Point(b["cx"], b["cy"]) for b in blds])
        for p in polys(built):
            if p.area < 40000:
                continue
            idx = tree.query(p, predicate="contains")
            if len(idx) < 8:
                continue
            area_by = np.zeros(5)
            for i in idx:
                area_by[blds[i]["cls"]] += blds[i]["area"]
            tot = area_by.sum() or 1
            k = 1 if area_by[1] / tot >= 0.5 else 3 if area_by[3] / tot >= 0.5 else 0
            zones.append({"k": k, "geom": p, "est": 1, "name": ""})
    # name industrial zones after the nearest city label
    cities_xy = [(l["name"], l["x"], l["y"]) for l in labels if l["kind"] == "city"]
    for z in zones:
        if z["name"] or z["k"] not in (1, 2, 4):
            continue
        c = z["geom"].representative_point()
        near = min(cities_xy, key=lambda t: math.hypot(t[1] - c.x, t[2] - c.y), default=None)
        if near and math.hypot(near[1] - c.x, near[2] - c.y) < 7000 and z["geom"].area > 150000:
            z["name"] = f"אזור תעשייה {near[0]}"
    log(f"zones {len(zones)} ({'OSM' if zones and not zones[0]['est'] else 'estimated'}):",
        {ZONE_K[k]: sum(1 for z in zones if z['k'] == k) for k in range(len(ZONE_K))})

    # ---------------------------------------------------------------- 4. LOD tiles (same YZT1 / vector JSON format)
    out_r = os.path.join(args.out, "regions", cfg["slug"])
    by_tile = {}
    for b in blds:
        by_tile.setdefault(b["k"], []).append(b)
    rmin = int(lod.get("road_min_class_tiles", 1)); rsimp = float(lod.get("road_simplify_m", 6))
    ztree = STRtree([z["geom"] for z in zones]) if zones else None
    vbytes = tbytes = 0
    for k in have:
        x0, y0 = tiles_v[k]["o"]
        fr = box(x0, y0, x0 + TILE_M, y0 + TILE_M)
        recs = []
        for b in by_tile.get(k, []):
            r = dict(b["rec"]); r["r"] = [enc_ring(b["ring"], x0, y0)]; r["a"] = round(b["area"], 1)
            recs.append(r)
        rd = [{"c": r["c"], "n": r["n"], "r": enc_ring(list(r["geom"].simplify(rsimp).coords), x0, y0)}
              for r in roads if r["k"] == k and r["c"] >= rmin]
        lu = []
        if ztree is not None:
            for i in ztree.query(fr, predicate="intersects"):
                g = zones[i]["geom"].intersection(fr)
                for p in polys(g):
                    if p.area > 200:
                        lu.append({"k": zones[i]["k"], "e": zones[i]["est"], "r": [enc_ring(list(p.exterior.coords), x0, y0)]})
        v = {"v": 1, "k": k, "o": [x0, y0], "b": recs, "rd": rd, "sea": tiles_v[k].get("sea", []), "lu": lu,
             "src": "region-lod(" + (("city:" + city_used[k]) if k in city_used else tiles_v[k].get("src", "national-v1")) + ")"}
        vb = gz(json.dumps(v, ensure_ascii=False, separators=(",", ":")).encode())
        write(os.path.join(out_r, "tiles/v", k + ".json.gz"), vb); vbytes += len(vb)
        tb = data[f"tiles/t/{k}.bin.gz"]                      # already gzip; byte-identical copy
        write(os.path.join(out_r, "tiles/t", k + ".bin.gz"), tb); tbytes += len(tb)
    log(f"LOD tiles: {len(have)} x (v {vbytes / 1e6:.2f} MB, t {tbytes / 1e6:.2f} MB)")

    # ---------------------------------------------------------------- 5. overview pack
    step = int(lod.get("overview_grid_m", 100)); per = TILE_M // step; ss = step // 25
    ntx, nty = tx1 - tx0 + 1, ty1 - ty0 + 1
    gw, gh = ntx * per, nty * per
    grid = np.full((gh, gw), OUTSIDE, dtype=np.int32)
    land_cols = {}
    for k in have:
        tx, ty = map(int, k.split("_"))
        raw = gzip.decompress(data[f"tiles/t/{k}.bin.gz"])
        magic, ver, ttx, tty, nt, nm, tstep = struct.unpack("<4sHiiHHH", raw[:20])
        q = np.frombuffer(raw[20:20 + nt * nt * 2], dtype="<i2").reshape(nt, nt)
        sub = q[0:nt - 1:ss, 0:nt - 1:ss][:per, :per]
        r0 = (ty1 - ty) * per; c0 = (tx - tx0) * per
        grid[r0:r0 + per, c0:c0 + per] = sub
        if (sub > OUTSIDE).any():
            land_cols.setdefault(ty, []).append(tx)
    # tiles missing from the national set: west of the westmost land tile of that row = open sea, else flat land
    for ty in range(ty0, ty1 + 1):
        west = min(land_cols.get(ty, [tx1 + 1]))
        for tx in range(tx0, tx1 + 1):
            if f"{tx}_{ty}" in have:
                continue
            r0 = (ty1 - ty) * per; c0 = (tx - tx0) * per
            grid[r0:r0 + per, c0:c0 + per] = SEA if tx < west else OUTSIDE
    # coastline: the city sample tiles mark open sea beyond their study area as "no data", and some national tiles carry
    # Copernicus water voids inland -> land/sea of the overview grid follows the OSM coastline mask (100 m) when present
    cm = cfg.get("coast_mask"); coast_fix = {"to_sea": 0, "to_land": 0}
    if cm and os.path.exists(os.path.join(TWIN, cm["png"])):
        from PIL import Image
        im = np.asarray(Image.open(os.path.join(TWIN, cm["png"])).convert("RGB"))[..., int(cm.get("channel", 1))].astype(np.float32)
        npx = im.shape[0]; mpp = cm["size_m"] / npx; nwE, nwN = cm["nw_itm_true"]
        cols = ox + np.arange(gw) * step + dE; rows = oy + (gh - np.arange(gh)) * step + dN   # sample points: tile x0 + s*25, y1 - r*25
        Ec, Nr = np.meshgrid(cols, rows)
        px = np.clip(((Ec - nwE) / mpp).astype(int), 0, npx - 1); py = np.clip(((nwN - Nr) / mpp).astype(int), 0, npx - 1)
        land_m = im[py, px] > 127
        to_sea = (~land_m) & (grid != SEA); to_land = land_m & (grid == SEA)
        coast_fix = {"to_sea": int(to_sea.sum()), "to_land": int(to_land.sum())}
        grid[to_sea] = SEA
        grid[to_land] = OUTSIDE          # land per OSM coastline, no terrain value -> flat land
        log(f"coast mask {cm['png']}: {coast_fix['to_sea']} cells -> sea, {coast_fix['to_land']} -> land")
    head = struct.pack("<4sHiiHHHI", b"YZR1", 1, ox, oy, gw, gh, step, len(blds))
    rec = np.zeros(len(blds), dtype=[("cx", "<u2"), ("cy", "<u2"), ("w", "<u2"), ("l", "<u2"), ("h", "<u2"),
                                     ("z", "<i2"), ("ang", "u1"), ("cls", "u1")])
    for i, b in enumerate(blds):
        rec[i] = (min(65535, max(0, round((b["cx"] - ox) * 2))), min(65535, max(0, round((b["cy"] - oy) * 2))),
                  min(65535, round(b["w"] * 10)), min(65535, round(b["l"] * 10)), min(65535, round(b["h"] * 10)),
                  max(-32000, min(32000, round(b["z"] * 10))), int(round(b["ang"] / math.pi * 255)) % 256, b["cls"])
    ov_bin = gz(head + grid.astype("<i2").tobytes() + rec.tobytes())
    write(os.path.join(out_r, "overview.bin.gz"), ov_bin)
    rmin_o = int(lod.get("road_min_class_overview", 1))
    ov_roads = []
    for r in roads:
        if r["c"] < rmin_o:
            continue
        cs = list(r["geom"].simplify(12 if r["c"] >= 2 else 8).coords)
        if len(cs) >= 2:
            ov_roads.append([r["c"]] + enc_m(cs, ox, oy))
    coast = unary_union([p for p in seas if not p.is_empty]).simplify(25) if seas else None
    ov = {"v": 1, "o": [ox, oy], "units": "m (first pair from o, then deltas)",
          "roads": ov_roads,
          "zones": [{"k": z["k"], "e": z["est"], "n": z["name"], "r": enc_m(list(z["geom"].simplify(15).exterior.coords), ox, oy)}
                    for z in zones],
          "sea": [enc_m(list(p.exterior.coords), ox, oy) for p in polys(coast) if p.area > 20000] if coast is not None else []}
    ov_json = gz(json.dumps(ov, ensure_ascii=False, separators=(",", ":")).encode())
    write(os.path.join(out_r, "overview.json.gz"), ov_json)
    log(f"overview: grid {gw}x{gh}@{step}m, {len(blds)} boxes -> {len(ov_bin) / 1e3:.0f} KB; "
        f"roads {len(ov_roads)}, zones {len(zones)} -> {len(ov_json) / 1e3:.0f} KB")

    # ---------------------------------------------------------------- 6. manifest + index
    hs = np.array([b["h"] for b in blds]) if blds else np.zeros(1)
    built_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(int(os.environ.get("SOURCE_DATE_EPOCH", time.time()))))
    stats = {"buildings": len(blds), "tiles": len(have), "tiles_in_bbox": len(keys),
             "area_km2": round((E1 - E0) * (N1 - N0) / 1e6, 1), "roads": len(roads),
             "roads_overview": len(ov_roads), "zones": len(zones), "labels": len(labels),
             "by_class": {BCLS[c]: int(sum(1 for b in blds if b["cls"] == c)) for c in range(len(BCLS))},
             "h_median_m": round(float(np.median(hs)), 1), "h_max_m": round(float(hs.max()), 1),
             "bytes": {"tiles_v": vbytes, "tiles_t": tbytes, "overview_bin": len(ov_bin), "overview_json": len(ov_json)},
             "seconds": round(time.time() - t0, 1)}
    m = {"v": 1, "slug": cfg["slug"], "name_he": cfg["name_he"], "kind": "region", "crs": "EPSG:2039",
         "frame": "sample", "sample_offset": {"dE": dE, "dN": dN},
         "tile_m": TILE_M, "terrain_step": 25, "mask_step": 10, "coord_q": COORD_Q, "lod": "region",
         "bbox_itm": [round(sx0), round(sy0), round(sx1), round(sy1)], "bbox_itm_true": [E0, N0, E1, N1],
         "tiles": sorted(have), "tiles_from_cities": {s: sorted(k for k, v in city_used.items() if v == s) for s in sorted(set(city_used.values()))},
         "boundary": [[enc_ring([(sx0, sy0), (sx1, sy0), (sx1, sy1), (sx0, sy1)], 0, 0)]],
         "boundary_kind": "region_bbox", "stats": stats,
         "overview": {"bin": "overview.bin.gz", "json": "overview.json.gz", "format": "YZR1", "origin": [ox, oy],
                      "far": ({"png": os.path.relpath(os.path.join(TWIN, cm["png"]), os.path.join(TWIN, "integration", "world")),
                               "nw_itm_true": cm["nw_itm_true"], "size_m": cm["size_m"]} if cm else None),
                      "grid": [gw, gh, step], "classes": BCLS, "zone_kinds": ZONE_K},
         "labels": labels, "corridors": corridors,
         "sources": {"osm": LICENCE_OSM + " – Geofabrik israel-and-palestine, דרך אריחי כל הארץ (ענף israel-data"
                            + (f" {src.commit[:7]}" if getattr(src, 'commit', None) else "") + ")",
                     "cities": "אריחי העיר עצמה לאריחים שהסט הארצי משאיר לה (" + ", ".join(sorted(set(city_used.values()))) + "; קריאה בלבד)",
                     "dem": LICENCE_DEM, "zones": zone_src,
                     "coast": (f"קו חוף OSM בתא 100 מ' ({cm['png']}); תוקנו {coast_fix['to_sea']} תאים לים ו-{coast_fix['to_land']} ליבשה"
                               if cm else "מהאריחים"),
                     "labels": "cities.json, " + ", ".join(os.path.basename(g) for g in cfg.get("label_geojson", [])),
                     "footprints": "מלבן חוסם מסובב לכל בניין (LOD אזורי); הגובה מהאריח הארצי"},
         "attribution": LICENCE_OSM + " | " + LICENCE_DEM,
         "built_at": built_at}
    write(os.path.join(out_r, "manifest.json"), json.dumps(m, ensure_ascii=False, indent=1).encode())
    ip = os.path.join(args.out, "index.json")
    idx = json.load(open(ip, encoding="utf-8")) if os.path.exists(ip) else {"v": 1, "crs": "EPSG:2039", "cities": {}}
    idx.setdefault("regions", {})[cfg["slug"]] = {"name_he": cfg["name_he"], "kind": "region", "frame": "sample",
                                                   "bbox_itm": m["bbox_itm"], "tiles": len(have), "buildings": len(blds),
                                                   "built_at": built_at, "manifest": f"regions/{cfg['slug']}/manifest.json"}
    with open(ip, "w", encoding="utf-8") as f:
        json.dump(idx, f, ensure_ascii=False, indent=1)
    log("done:", json.dumps(stats, ensure_ascii=False))
    return m


if __name__ == "__main__":
    main()
