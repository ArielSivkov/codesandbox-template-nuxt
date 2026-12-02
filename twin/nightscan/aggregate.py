#!/usr/bin/env python3
"""עיבוד נסיעות לילה – שלב 5: הצלבה ואיחוד. עובדות המודל (facts) + הכיוון שנבחר (reg) + מה שהעולם מציג באותו מבט (probe) → ממצאים.
  python3 twin/nightscan/aggregate.py <ns_dir> <out.json>
הכול משוער: המודל סופר קומות מתמונת לילה, והכיוון נבחר ברזולוציה של 15°. הפלט הוא רשימת *מועמדים לבדיקה*, לא תיקון.
"""
import json, sys, statistics as st, collections, math
d = sys.argv[1]; out = sys.argv[2]
meta = dict((n, m) for n, m in json.load(open(f'{d}/meta.json')))
facts = {json.loads(l)['name']: json.loads(l)['facts'] for l in open(f'{d}/facts_all.jsonl') if l.strip()}
reg = {}
for w in range(4):
    try:
        for l in open(f'{d}/reg_{w}.jsonl'):
            if l.strip(): x = json.loads(l); reg[x['name']] = x
    except FileNotFoundError: pass
if not any(m.get('gps') for m in meta.values()):   # סשן בלי GPS (hq_): רק עובדות, אין הצלבה מול העולם
    U = [f for f in facts.values() if f.get('usable')]; C = lambda xs: collections.Counter(xs).most_common()
    S = {'mode': 'no_geo', 'frames': len(meta), 'read': len(facts), 'usable': len(U), 'view': C(f.get('view') for f in facts.values()),
         'building_kinds': C(b['kind'] for f in U for b in f.get('buildings', [])), 'landmarks_unverified': C(x for f in U for x in f.get('signs_or_landmarks', [])),
         'lamp_pole': C(f['lamps']['pole_style'] for f in U if f.get('lamps')), 'note': 'עובדות מודל בלבד, משוער; שמות מקומות לא מאומתים'}
    json.dump({'summary': S, 'buildings': [], 'shapes': [], 'frames': [{'name': n, 'facts': facts.get(n)} for n in sorted(meta)]}, open(out, 'w'), ensure_ascii=False, indent=1); print(json.dumps(S, ensure_ascii=False)[:1500]); sys.exit(0)
probe = {p['name']: p for p in json.load(open(f'{d}/probe.json'))}
frames, obs, shp, tall = [], collections.defaultdict(list), collections.defaultdict(list), []
for n in sorted(meta):
    m, f, r = meta[n], facts.get(n, {}), reg.get(n)
    off = r['offset'] if r and r.get('offset') is not None else None
    pv = probe.get(f'{n}@{off if off is not None else 0}')
    fr = {'name': n, 'lat': m['gps']['lat'], 'lon': m['gps']['lon'], 'acc': m['gps']['acc'], 'speed': m['gps'].get('speedMps'), 'mode': m['mode'], 'time': m['time'],
          'cog': round(m['headingDeg']), 'pitch': m.get('pitchDeg'), 'roll': m.get('rollDeg'),
          'usable': f.get('usable', False), 'view': f.get('view'), 'lamps': f.get('lamps'), 'road': f.get('road'), 'veg': f.get('vegetation'),
          'signs': f.get('signs_or_landmarks', []), 'note': f.get('notes', ''),
          'reg': None if not r else {'best': r['best'], 'conf': r['confidence'], 'offset': r.get('offset'), 'heading': r.get('heading'), 'on': r['matched_on'], 'diffs': r['world_differences']},
          'street': pv['street'] if pv else None, 'world': (pv or {}).get('buildings', [])[:6], 'pairs': []}
    # התאמת בניין של המודל לבניין בעולם: אותו צד, הבניין הרחב ביותר בצד הזה (רק כשהכיוון נקבע ובביטחון בינוני+)
    if r and r.get('offset') is not None and r['confidence'] != 'low' and pv:
        for b in f.get('buildings', []):
            if b.get('floors_estimate', 0) <= 0 or b.get('floors_confidence') == 'low': continue
            cand = [w for w in pv['buildings'] if w['side'] == b['side']]
            if not cand: continue
            vis = [w for w in cand if not w.get('behind')]
            fit = [w for w in cand if (w['fl'] or 0) - 1 <= b['floors_estimate'] <= (w['fh'] or 0) + 1 and w['h'] >= 15]
            # אם בעולם יש באותו צד בניין שמתאים לספירה (גם מאחורי בניין נמוך) – זו ההתאמה, לא "העולם נמוך"
            w = max(fit, key=lambda w: w['widthFrac']) if fit else max(vis or cand, key=lambda w: w['widthFrac'])
            p = {'id': w['id'], 'est': b['floors_estimate'], 'conf': b['floors_confidence'], 'kind': b['kind'], 'facade': b.get('facade', ''), 'world_floors': w['floors'], 'fl': w['fl'], 'fh': w['fh'], 'h': w['h'], 'sigma': w['sigma'], 'src': w['src'], 'd': w['d'], 'name': w['name']}
            fr['pairs'].append(p); obs[w['id']].append(dict(p, frame=n))
    # צורה: אותו כלל שיוך לפי צד – הבניין הרחב ביותר הנראה בצד הזה. roundabout הוא לא בניין – נספר בנפרד לפי פריים
    fr['shapes'] = []
    if r and r.get('offset') is not None and r['confidence'] != 'low':
        for sm in r.get('shape_mismatches') or []:
            cand = [w for w in ((pv or {}).get('buildings') or []) if w['side'] == sm['side']]; vis = [w for w in cand if not w.get('behind')]
            w = max(vis or cand, key=lambda w: w['widthFrac']) if cand and sm['what'] != 'roundabout' else None
            s_ = {'frame': n, 'side': sm['side'], 'what': sm['what'], 'real': sm['real'], 'world': sm['world'], 'id': w['id'] if w else None, 'name': w['name'] if w else '', 'src': w['src'] if w else ''}
            fr['shapes'].append(s_); shp[w['id'] if w else 'ground:' + n].append(s_)
        for side in r.get('tall_background') or []:
            behind = [w for w in ((pv or {}).get('buildings') or []) if w['side'] == side and w.get('behind')]
            tall.append({'frame': n, 'side': side, 'world_behind_max_h': max([w['h'] for w in behind], default=None), 'street': fr['street']})
    frames.append(fr)
# איחוד לפי בניין
blds = []
for bid, L in obs.items():
    e = [o['est'] for o in L]; w = L[0]; med = st.median(e)
    lo, hi = (w['fl'] or w['world_floors'] or 0), (w['fh'] or w['world_floors'] or 0)
    consistent = (max(e) - min(e)) <= max(2, 0.25 * med)
    verdict = 'agree' if lo - 1 <= med <= hi + 1 else ('world_low' if med > hi + 1 else 'world_high')
    if verdict != 'agree' and not consistent: verdict = 'mixed'   # תצפיות סותרות (למשל קומת מסחר נמוכה ומגדל מאחוריה) – לא מסיקים
    blds.append({'id': bid, 'name': w['name'], 'n': len(L), 'est_median': med, 'est_all': e, 'world_floors': w['world_floors'], 'fl': lo, 'fh': hi, 'h': w['h'], 'sigma': w['sigma'], 'src': w['src'],
                 'kinds': sorted(set(o['kind'] for o in L)), 'frames': [o['frame'] for o in L], 'verdict': verdict, 'consistent': consistent})
# צורה: מועמדים בלבד (משוער, לא נכתב לאריחי העולם). בניין עם תצפית אחת נשאר "single"
shapes = [{'id': k if not k.startswith('ground:') else None, 'name': L[0]['name'], 'n': len(L), 'frames': [o['frame'] for o in L], 'items': sorted(set((o['what'], o['real'], o['world']) for o in L)), 'src': L[0]['src'], 'status': 'משוער'} for k, L in shp.items()]
shapes.sort(key=lambda x: -x['n'])
blds.sort(key=lambda b: ({'world_low': 0, 'world_high': 1, 'mixed': 2, 'agree': 3}[b['verdict']], -b['n']))
U = [f for f in frames if f['usable']]
C = lambda xs: collections.Counter(xs).most_common()
offs = [f['reg']['offset'] for f in frames if f['reg'] and f['reg']['offset'] is not None]
summary = {
  'frames': len(frames), 'usable': len(U), 'registered': len(offs), 'none_match': sum(1 for f in frames if f['reg'] and f['reg']['best'] == 'none'),
  'offset_hist': C(offs), 'offset_abs_median': st.median([abs(o) for o in offs]) if offs else None,
  'lamp_pole': C(f['lamps']['pole_style'] for f in U if f['lamps']), 'lamp_color': C(f['lamps']['light_color'] for f in U if f['lamps']),
  'median': C(f['road']['median'] for f in U if f['road']), 'curb': C(f['road']['curb_paint'] for f in U if f['road']),
  'veg': C(v for f in U for v in (f['veg'] or [])), 'streets': C(f['street'] for f in frames if f['street']),
  'bld_checked': len(blds), 'bld_world_low': sum(b['verdict'] == 'world_low' for b in blds), 'bld_world_high': sum(b['verdict'] == 'world_high' for b in blds), 'bld_agree': sum(b['verdict'] == 'agree' for b in blds), 'bld_mixed': sum(b['verdict'] == 'mixed' for b in blds),
  'shape_candidates': len(shapes), 'shape_obs': sum(len(f['shapes']) for f in frames), 'shape_what': C(o['what'] for L in shp.values() for o in L), 'shape_real': C(o['real'] for L in shp.values() for o in L), 'tall_background_obs': len(tall),
  'gps_acc_median': st.median([f['acc'] for f in frames]), 'dist_m': None,
}
L = 0
for a, b in zip(frames, frames[1:]):
    L += math.hypot((a['lat'] - b['lat']) * 110900, (a['lon'] - b['lon']) * 111320 * math.cos(math.radians(a['lat'])))
summary['dist_m'] = round(L)
json.dump({'summary': summary, 'buildings': blds, 'shapes': shapes, 'tall_background': tall, 'frames': frames}, open(out, 'w'), ensure_ascii=False, indent=1)
print(json.dumps(summary, ensure_ascii=False)[:1500]); print('buildings:', [(b['id'], b['est_median'], b['fl'], b['fh'], b['verdict'], b['n']) for b in blds[:12]])
