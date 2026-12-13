#!/usr/bin/env python3
"""fetch_overture.py – הורדת בנייני Overture Maps (רישיון ODbL) בתוך מסגרת אריחי אשדוד, בלי duckdb/aws:
קריאות טווח (HTTP Range) ישירות לקבצי ה-GeoParquet הציבוריים ב-S3, סינון לפי סטטיסטיקות bbox של כל row group.
python3 fetch_overture.py [--theme buildings --type building | --theme base --type land_use] [--release 2026-11-18.0] [--bbox lon0,lat0,lon1,lat1] [--out overture_ashdod.json] [--workers 24]
פלט: JSON עם רשימת בניינים: id, ring (WGS84), height, num_floors, class, subtype, name, src (dataset), rec, facade_color, roof_color.
"""
import sys, json, re, os, concurrent.futures as cf, urllib.request
import pyarrow.parquet as pq, fsspec

BASE = 'https://overturemaps-us-west-2.s3.amazonaws.com'
def arg(k, d):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d
REL = arg('release', '2026-11-18.0')
THEME, TYPE = arg('theme', 'buildings'), arg('type', 'building')
BB = [float(x) for x in arg('bbox', '34.600,31.756,34.712,31.862').split(',')]
OUT = arg('out', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache', 'overture_ashdod.json' if TYPE == 'building' else f'overture_ashdod_{TYPE}.json'))
WORKERS = int(arg('workers', '24'))
COLS = ['id', 'geometry', 'bbox', 'height', 'num_floors', 'class', 'subtype', 'names', 'sources', 'facade_color', 'roof_color', 'roof_shape']   # עמודות שלא קיימות בסוג – מדולגות

def list_keys():
    keys, tok = [], None
    while True:
        u = f'{BASE}/?list-type=2&prefix=release/{REL}/theme={THEME}/type={TYPE}/' + (f'&continuation-token={urllib.parse.quote(tok)}' if tok else '')
        x = urllib.request.urlopen(u, timeout=60).read().decode()
        keys += re.findall(r'<Key>([^<]+\.parquet)</Key>', x)
        m = re.search(r'<NextContinuationToken>([^<]+)</NextContinuationToken>', x)
        if not m: return keys
        tok = m.group(1)

def stat_of(rg, name):
    for i in range(rg.num_columns):
        c = rg.column(i)
        if c.path_in_schema == name and c.statistics is not None and c.statistics.has_min_max: return c.statistics.min, c.statistics.max
    return None

def scan(key):
    fs = fsspec.filesystem('https')
    with fs.open(f'{BASE}/{key}', 'rb', block_size=1 << 20, cache_type='readahead') as f:
        pf = pq.ParquetFile(f); md = pf.metadata; hits = []
        for g in range(md.num_row_groups):
            rg = md.row_group(g); xs, ys = stat_of(rg, 'bbox.xmin'), stat_of(rg, 'bbox.ymin'); xe, ye = stat_of(rg, 'bbox.xmax'), stat_of(rg, 'bbox.ymax')
            if not (xs and ys and xe and ye): continue
            if xs[0] > BB[2] or xe[1] < BB[0] or ys[0] > BB[3] or ye[1] < BB[1]: continue
            hits.append(g)
        rows = []
        for g in hits:
            t = pf.read_row_group(g, columns=[c for c in COLS if c in pf.schema_arrow.names]).to_pylist()
            for r in t:
                b = r['bbox']
                if b['xmin'] < BB[0] or b['xmax'] > BB[2] or b['ymin'] < BB[1] or b['ymax'] > BB[3]: continue
                rows.append(r)
        return key, len(hits), rows

def wkb_rings(w):
    from shapely import wkb
    g = wkb.loads(bytes(w))
    if g.geom_type == 'Point': return [[round(g.x, 7), round(g.y, 7)]]
    if g.geom_type == 'MultiPolygon': g = max(g.geoms, key=lambda p: p.area)
    if g.geom_type != 'Polygon': return None
    if g.area > 4e-4: g = g.simplify(2e-5)   # שימוש קרקע גדול: פישוט ~2 מ'
    return [[round(x, 7), round(y, 7)] for x, y in g.exterior.coords]

def main():
    keys = list_keys(); print('files', len(keys), flush=True)
    out, n = [], 0
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        for key, nh, rows in ex.map(scan, keys):
            n += 1
            for r in rows:
                ring = wkb_rings(r['geometry'])
                if not ring: continue
                s = (r.get('sources') or [{}])[0] or {}
                out.append({'id': r['id'], 'ring': ring, 'height': r.get('height'), 'num_floors': r.get('num_floors'), 'class': r.get('class'), 'subtype': r.get('subtype'),
                            'name': ((r.get('names') or {}) or {}).get('primary'), 'src': s.get('dataset'), 'rec': s.get('record_id'), 'license': s.get('license'),
                            'facade_color': r.get('facade_color'), 'roof_color': r.get('roof_color'), 'roof_shape': r.get('roof_shape')})
            if nh or n % 50 == 0: print(f'{n}/{len(keys)} {key[-40:]} rg={nh} total={len(out)}', flush=True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({'release': REL, 'bbox_wgs84': BB, 'license': 'ODbL 1.0 (Overture Maps Foundation buildings theme; contains OpenStreetMap, Microsoft, Google, Esri data – see overturemaps.org/attribution)', 'buildings': out}, open(OUT, 'w'))
    print('wrote', OUT, len(out))

if __name__ == '__main__':
    import urllib.parse
    main()
