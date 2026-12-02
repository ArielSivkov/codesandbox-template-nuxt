#!/usr/bin/env python3
"""עיבוד נסיעות לילה – שלב 0: הורדת פריימים של סשן בלי קלוד.
  SCAN_EXPORT_KEY_FILE=<path> python3 twin/nightscan/fetch_frames.py <SESSION> <ns_dir>
מנפיק אסימון קריאה בלבד (/mint, ttl 6 שעות) מהמפתח שבקובץ, ואז /frames ו-/frame עם X-Token.
פלט: <ns_dir>/frames/*.jpg ו-<ns_dir>/meta.json = [[name, meta], ...]. סשנים hq_ נתמכים (אין בהם GPS – ראו run_all.sh).
המפתח והאסימון נשארים בזיכרון בלבד: לא נכתבים לדיסק, לא מודפסים, לא מופיעים בשגיאות. התמונות כוללות אנשים ולוחיות – לא להעלות ולא לעשות להן commit.
ממשיך מאיפה שעצר (קבצים קיימים בגודל הנכון מדולגים)."""
import json, os, sys, time, urllib.parse, urllib.request
BASE = os.environ.get('SCAN_EXPORT_URL', 'https://esh27-scan-export.ariel-sivkov.workers.dev')

def get(path, hdr, raw=False, tries=4):
    for k in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(BASE + path, headers=dict(hdr, **{'User-Agent': 'nightscan-fetch/1'})), timeout=120).read()
            return r if raw else json.loads(r)
        except Exception as e:   # בכוונה בלי הדפסת הכותרות/הכתובת המלאה
            code = getattr(e, 'code', None)
            if k == tries - 1 or code in (401, 403, 404): raise SystemExit(f'fetch failed: {path.split("?")[0]} http={code} {type(e).__name__}')
            time.sleep(3 * (k + 1))

def main():
    sess, d = sys.argv[1], sys.argv[2]; kf = os.environ.get('SCAN_EXPORT_KEY_FILE')
    if not kf: raise SystemExit('SCAN_EXPORT_KEY_FILE not set')
    key = open(kf).read().strip(); q = urllib.parse.quote
    tok = get(f'/mint?session={q(sess)}&ttl=21600', {'X-Key': key})['token']; del key
    H = {'X-Token': tok}
    fl = get(f'/frames?session={q(sess)}', H)['frames']
    os.makedirs(f'{d}/frames', exist_ok=True); meta, got, skipped = [], 0, 0
    for f in fl:
        p = f'{d}/frames/{f["name"]}'
        if os.path.exists(p) and os.path.getsize(p) == f.get('byte_size'): skipped += 1
        else:
            b = get(f'/frame?session={q(sess)}&name={q(f["name"])}', H, raw=True)
            open(p, 'wb').write(b); got += 1
        try: m = json.loads(f['meta_json']) if isinstance(f.get('meta_json'), str) else (f.get('meta_json') or {})
        except ValueError: m = {}
        m.setdefault('time', f.get('created_at')); m.setdefault('mode', f.get('mode'))
        if f.get('lat') is not None and 'gps' not in m: m['gps'] = {'lat': f['lat'], 'lon': f['lon'], 'acc': None}
        if f.get('heading_deg') is not None and 'headingDeg' not in m: m['headingDeg'] = f['heading_deg']
        meta.append([f['name'], m])
    json.dump(meta, open(f'{d}/meta.json', 'w'), ensure_ascii=False)
    geo = sum(1 for _, m in meta if m.get('gps'))
    print(f'session {sess}: frames {len(fl)} downloaded {got} skipped {skipped} with_gps {geo}')
main()
