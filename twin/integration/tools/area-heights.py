#!/usr/bin/env python3
"""גבהים אזוריים משוערים (13.12.2026) – רק לבניינים עם גובה "כלל אצבע" (src R).

למה: ~6,500 מתוך 7,427 בניינים קיבלו 4 או 8 קומות לפי שטח בלבד, והעיר נראתה שטוחה מול הצילומים
(twin/data/photos/scan-1213/REPORT.md). זו הערכה חזותית בלבד עד שיהיה מקור גובה פתוח (OSM levels / Overture),
ועד מדידה לפי תוכניות של כל בניין.

כללים (צורת הטביעה מ-OSM + השכנים ברדיוס 90/220 מ'):
  villa: 70–420 מ"ר, צלע ארוכה < 27 מ', קצרה < 19 מ', ≥ 60% מהשכנים באותה צורה, אין בניין גדול (R8) ברדיוס 90 מ'
         → 2 קומות. גג רעפים ב-55% (לפי hash של המזהה): Mapillary ותמונות 13.12 – חצי רעפים, חצי גג שטוח מודרני.
  tower: R8 (≥ 1,000 מ"ר) קומפקטי (יחס צלעות < 1.9, צלע < 48 מ', מילוי > 0.75) → 14–22 קומות.
  slab : R8 מוארך → 9–12 קומות (הגושים המעוגלים בתמונות).
  mid  : R4 420–1,000 מ"ר קומפקטי, ≥ 3 בניינים גדולים ברדיוס 220 מ' → 7–10 קומות.
  אחר  : ללא שינוי (שיכוני 4 קומות ברובעים הוותיקים).
גובה = קומות × 3.1 + 1 מ' (תקרה 80 מ' לפי PHOTOLOOP.md). לא נוגע ב-M/O/Q/P או בכל src שאינו R.

הרצה: python3 twin/integration/tools/area-heights.py  → world/data/overrides/area-heights-v1.json.gz
"""
import collections, glob, gzip, json, math, os, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
WORLD = os.path.join(HERE, '..', 'world')
TILES = os.path.join(WORLD, 'data', 'tiles', 'v')
OUT = os.path.join(WORLD, 'data', 'overrides', 'area-heights-v1.json.gz')


def h32(s):
    return zlib.crc32(s.encode()) & 0xffffffff


def obb(P):
    best = None
    for k in range(len(P)):
        (x1, y1), (x2, y2) = P[k], P[(k + 1) % len(P)]
        L = math.hypot(x2 - x1, y2 - y1)
        if L < 0.5:
            continue
        c, s = (x2 - x1) / L, (y2 - y1) / L
        us = [x * c + y * s for x, y in P]; vs = [-x * s + y * c for x, y in P]
        w, h = max(us) - min(us), max(vs) - min(vs)
        if best is None or w * h < best[0]:
            best = (w * h, max(w, h), min(w, h))
    return best or (1, 1, 1)


def load():
    out = []
    for f in sorted(glob.glob(os.path.join(TILES, '*.json.gz'))):
        t = json.load(gzip.open(f)); x0, y0 = t['o']
        for b in t.get('b', []):
            r = b['r'][0] if isinstance(b['r'][0], list) else b['r']
            P = []; x = y = 0
            for i in range(0, len(r), 2):
                x += r[i]; y += r[i + 1]; P.append((x / 10, y / 10))
            ar, Lo, Wo = obb(P)
            out.append(dict(i=b['i'], a=b.get('a', 0), f=b.get('f'), src=b.get('src'),
                            x=x0 + sum(p[0] for p in P) / len(P), y=y0 + sum(p[1] for p in P) / len(P),
                            Lo=Lo, Wo=Wo, fill=b.get('a', 0) / max(1, ar)))
    return out


def main():
    B = load()
    G = collections.defaultdict(list)
    for o in B:
        G[(int(o['x'] // 100), int(o['y'] // 100))].append(o)

    def nb(o, rad):
        gx, gy = int(o['x'] // 100), int(o['y'] // 100); k = int(math.ceil(rad / 100))
        return [p for dx in range(-k, k + 1) for dy in range(-k, k + 1) for p in G[(gx + dx, gy + dy)]
                if p is not o and (p['x'] - o['x']) ** 2 + (p['y'] - o['y']) ** 2 < rad * rad]

    villa_shape = lambda o: o['src'] == 'R' and o['f'] in (1, 2, 3, 4) and 70 <= o['a'] <= 420 and o['Lo'] < 27 and o['Wo'] < 19
    big = lambda o: o['src'] == 'R' and o['f'] == 8 and o['a'] >= 900
    rows, cnt = [], collections.Counter()
    for o in B:
        if o['src'] != 'R':
            continue
        N = nb(o, 90); asp = o['Lo'] / max(1, o['Wo']); hs = h32(o['i'])
        c = None
        if villa_shape(o) and len(N) >= 5 and sum(map(villa_shape, N)) / len(N) >= 0.6 and not any(map(big, N)):
            c, f, ty = 'villa', 2, ('villa' if hs % 100 < 55 else 'block')
        elif o['f'] == 8:
            if asp < 1.9 and o['Lo'] < 48 and o['fill'] > 0.75:
                c, f, ty = 'tower', 14 + hs % 9, 'tower'
            else:
                c, f, ty = 'slab', 9 + hs % 4, 'block'
        elif o['f'] == 4 and 420 < o['a'] < 1000 and asp < 1.8 and sum(map(big, nb(o, 220))) >= 3:
            c, f, ty = 'mid', 7 + hs % 4, 'block'
        if not c:
            continue
        h = round(min(80.0, f * 3.1 + 1.0), 1)
        rows.append({'id': o['i'], 'f': f, 'h': h, 'ty': ty, 'k': c}); cnt[c + ('' if c != 'villa' else ':' + ty)] += 1
    doc = {'v': 1, 'kind': 'area-heights', 'date': '2026-12-13',
           'method': 'הערכה אזורית לפי צורת הטביעה והשכנים (tools/area-heights.py) – לא מדידה. רק src R.',
           'counts': dict(cnt), 'buildings': rows}
    raw = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
    with open(OUT, 'wb') as fh, gzip.GzipFile(fileobj=fh, mode='wb', mtime=0, filename='') as gz:   # דטרמיניסטי
        gz.write(raw)
    print(len(rows), dict(cnt), os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
