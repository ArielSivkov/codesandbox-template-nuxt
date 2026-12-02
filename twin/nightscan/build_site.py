#!/usr/bin/env python3
"""עיבוד נסיעות לילה – שלב 6: תיקיית דף הצפייה (תמונות מוקטנות + data.json). הדף עצמו: twin/nightscan/site/index.html.
  python3 twin/nightscan/build_site.py <ns_dir> <findings.json> <site_dir>
התמונות לא נכנסות לריפו – רק לדף הפרטי."""
import json, os, sys, shutil
from PIL import Image
d, fj, site = sys.argv[1:4]
F = json.load(open(fj))
for sub in ('p', 'w', 'g'): os.makedirs(f'{site}/img/{sub}', exist_ok=True)
def save(src, dst, w):
    im = Image.open(src).convert('RGB'); r = w / im.width; im = im.resize((w, round(im.height * r)), Image.LANCZOS); im.save(dst, 'JPEG', quality=80, optimize=True)
gens = []
for fr in F['frames']:
    n = fr['name'][6:10]; save(f"{d}/frames/{fr['name']}", f"{site}/img/p/{n}.jpg", 360)
    h = fr['reg']['heading'] if fr.get('reg') and fr['reg'].get('heading') is not None else fr['cog']
    src = f"{d}/render/frame_{n}_h{int(h) % 360:03d}.jpg"
    if not os.path.exists(src): src = f"{d}/render/frame_{n}_h{fr['cog'] % 360:03d}.jpg"
    if os.path.exists(src): save(src, f"{site}/img/w/{n}.jpg", 270); fr['wimg'] = True
    fr['gen'] = []
    for m in ('day', 'target'):
        g = f"{d}/gen/f{n}_{m}.png"
        if os.path.exists(g): save(g, f"{site}/img/g/{n}_{m}.jpg", 540); fr['gen'].append(m)
    if fr['gen']: gens.append(fr['name'])
F['gens'] = gens
json.dump(F, open(f'{site}/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('frames', len(F['frames']), 'gens', gens, 'bytes', sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(site) for f in fs))
