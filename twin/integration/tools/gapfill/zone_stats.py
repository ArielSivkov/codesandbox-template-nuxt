#!/usr/bin/env python3
"""zone_stats.py – מילוי הפערים לפי אזורי המיקוד (tools/photomatch/zones.json): כמה בניינים באריחים (OSM), כמה נוספו ומאיזה מקור, שטח בנוי לפני/אחרי.
python3 -I zone_stats.py → world/data/gapfill/ashdod-fill-v1.zones.json"""
import json, gzip, glob, os, sys, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.dirname(HERE); WORLD = os.path.join(TOOLS, '..', 'world')
sys.path.insert(0, os.path.join(TOOLS, 'photomatch')); import zones as ZN
OFF = (1507.82, 757.76)
def ring(r, ox, oy):
    x, y, p = ox, oy, []
    for k in range(0, len(r), 2): x += r[k] / 10; y += r[k + 1] / 10; p.append((x, y))
    return p
def area(p): return abs(sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))) / 2
def cen(p): return (sum(a for a, _ in p) / len(p), sum(b for _, b in p) / len(p))
recs = []
for f in glob.glob(os.path.join(WORLD, 'data', 'tiles', 'v', '*.json.gz')):
    t = json.load(gzip.open(f))
    for b in t['b']:
        if b.get('r'): p = ring(b['r'][0], *t['o']); recs.append(('osm', b.get('src'), cen(p), area(p)))
F = json.load(gzip.open(os.path.join(WORLD, 'data', 'gapfill', 'ashdod-fill-v1.json.gz')))
for k, rs in F['tiles'].items():
    tx, ty = map(int, k.split('_'))
    for r in rs:
        p = ring(r['r'][0], tx * 1000, ty * 1000); recs.append(('proc' if r['i'].startswith('proc:') else ('ml' if 'Microsoft' in r['note'] else 'ovt-osm'), r['src'], cen(p), area(p)))
js = "const I=require(%r);let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify(JSON.parse(s).map(([e,n])=>{const r=I.itmToWgs84(e,n);return [r.lat,r.lon]}))))" % os.path.join(WORLD, 'js', 'itm.js')
ll = json.loads(subprocess.run(['node', '-e', js], input=json.dumps([[c[0] + OFF[0], c[1] + OFF[1]] for _, _, c, _ in recs]), capture_output=True, text=True).stdout)
out = {}
for (kind, src, c, a), (lat, lon) in zip(recs, ll):
    for z in ZN.zone_of(lat, lon, c):
        o = out.setdefault(z, {'he': ZN.Z[z]['he'], 'osm': 0, 'added_ml': 0, 'added_osm_newer': 0, 'added_proc': 0, 'area_before_m2': 0, 'area_added_m2': 0})
        if kind == 'osm': o['osm'] += 1; o['area_before_m2'] += a
        else: o['added_' + {'ml': 'ml', 'ovt-osm': 'osm_newer', 'proc': 'proc'}[kind]] += 1; o['area_added_m2'] += a
for o in out.values(): o['area_before_m2'] = round(o['area_before_m2']); o['area_added_m2'] = round(o['area_added_m2']); o['added_pct'] = round(100 * (o['added_ml'] + o['added_osm_newer'] + o['added_proc']) / max(1, o['osm']), 1)
json.dump(out, open(os.path.join(WORLD, 'data', 'gapfill', 'ashdod-fill-v1.zones.json'), 'w'), ensure_ascii=False, indent=1)
for z, o in out.items(): print(z, o)
