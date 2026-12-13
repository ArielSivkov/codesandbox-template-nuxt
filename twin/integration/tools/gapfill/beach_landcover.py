#!/usr/bin/env python3
"""beach_landcover.py – רצועת חוף רחבה יותר בכיסוי הקרקע של הצמחייה (0.7.3, צילומי 12.12 ליד הנמל).
python3 -I beach_landcover.py [--band 110] [--check]

הבעיה: בשכבת כיסוי הקרקע (mods/vegetation/data/tiles/g/*.json.gz, lc = רשת 10 מ', base64) החוף (BEACH=6) רוחב 60–70 מ' בלבד,
ואחריו "אחו" (MEADOW=13) – והחומר של הצמחייה צובע אותו זית/דשא. בצילומים: רצועת חול 80–120 מ' בלי צמחייה.
התיקון: תא MEADOW או NONE עד --band מ' מתא ים (SEA=14) → BEACH, מסומן משוער (EST=0x80). דשא, פארק, גינה, חולית – לא נוגעים.
כותב את כל שלושת העותקים (twin/vegetation, integration/world, preview/world) זהים; --check רק בודק שהם כבר מעודכנים וזהים.
"""
import gzip, json, base64, os, sys, math

HERE = os.path.dirname(os.path.abspath(__file__)); TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
COPIES = ['vegetation/data/tiles/g', 'integration/world/mods/vegetation/data/tiles/g', 'preview/world/mods/vegetation/data/tiles/g']
NONE, BEACH, MEADOW, SEA, EST = 0, 6, 13, 14, 0x80

def arg(k, d=None):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d

def fix_tile(d, band):
    if not d.get('lc'): return d, 0
    lc = bytearray(base64.b64decode(d['lc'])); n = int(round(math.sqrt(len(lc)))); step = d.get('lc_step', 10); R = int(math.ceil(band / step))
    sea = [(i // n, i % n) for i, v in enumerate(lc) if v & 0x7f == SEA]
    if not sea: return d, 0
    near = set()
    for (r, c) in sea:
        for dr in range(-R, R + 1):
            for dc in range(-R, R + 1):
                if dr * dr + dc * dc <= R * R:
                    rr, cc = r + dr, c + dc
                    if 0 <= rr < n and 0 <= cc < n: near.add(rr * n + cc)
    ch = 0
    for i in near:
        if lc[i] & 0x7f in (NONE, MEADOW): lc[i] = BEACH | EST; ch += 1
    if ch:
        d = dict(d); d['lc'] = base64.b64encode(bytes(lc)).decode()
        st = dict(d.get('stats') or {}); st['beach_band_0_7_3'] = {'cells_to_beach': ch, 'band_m': band, 'why': 'צילומי 12.12 ליד הנמל: חול 80–120 מ\'; היה אחו (זית) אחרי 60–70 מ\''}; d['stats'] = st
    return d, ch

def main():
    band = float(arg('band', '110')); check = '--check' in sys.argv
    src = os.path.join(TWIN, COPIES[0]); total = 0; tiles = 0; bad = 0
    for f in sorted(os.listdir(src)):
        if not f.endswith('.json.gz'): continue
        d = json.load(gzip.open(os.path.join(src, f)))
        already = 'beach_band_0_7_3' in (d.get('stats') or {})
        nd, ch = (d, 0) if already else fix_tile(d, band)
        if check:
            if not already and ch: print('לא מעודכן', f); bad += 1
            raws = {open(os.path.join(TWIN, c, f), 'rb').read() for c in COPIES if os.path.exists(os.path.join(TWIN, c, f))}
            if len(raws) > 1: print('העותקים שונים', f); bad += 1
            continue
        if not ch: continue
        raw = gzip.compress(json.dumps(nd, ensure_ascii=False, separators=(',', ':')).encode(), mtime=0)
        for c in COPIES:
            p = os.path.join(TWIN, c, f)
            if os.path.exists(p): open(p, 'wb').write(raw)
        total += ch; tiles += 1; print(f, ch)
    if check: print('הכול תקין' if not bad else f'{bad} בעיות'); sys.exit(1 if bad else 0)
    print(f'{tiles} אריחים, {total} תאים (10×10 מ\') → חוף')

if __name__ == '__main__':
    main()
