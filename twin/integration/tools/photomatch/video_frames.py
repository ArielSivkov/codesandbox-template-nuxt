#!/usr/bin/env python3
"""video_frames.py – סרטונים קצרים → פריימים כצילומים, עם תנוחה מאונטרפלצת, כמשימות נוספות ב-jobs.json.
python3 -I video_frames.py --jobs <out>/jobs.json [--videos twin/data/videos] [--every 1.0] [--max 12]

איפה הבעלים שם סרטונים: twin/data/videos/<שם>.mp4 (או mov/m4v/webm) + קובץ צד <שם>.pose.json:
  { "date": "2026-11-23", "time_il": "17:09:30",            ← שעת הפריים הראשון (שעון ישראל)
    "fov_h_deg": 72.1, "fov_v_deg": 57.3,                   ← אופציונלי (ברירת מחדל: כיול הטלפון מ-calib.json; לסרטון לאורך – להחליף)
    "sigma": {"position_m": 20, "heading_deg": 5, "pitch_deg": 3},
    "keyframes": [ {"t": 0.0, "E": 166650, "N": 635830, "heading_true_deg": 99, "pitch_deg": 8},   ← ITM אמיתי, אזימוט אמיתי
                   {"t": 6.0, "E": 166650, "N": 635830, "heading_true_deg": 129, "pitch_deg": 5} ] }
  t בשניות מתחילת הסרטון. בין שני keyframes: מיקום/הטיה ליניאריים, כיוון בקשת הקצרה (עטיפה ב-360°). מחוץ לטווח – הקצה הקרוב.
  סרטון בלי קובץ צד → מדולג (מודפס למה). אין תנוחה = אין השוואה.
פריימים: ffmpeg, פריים בזמן (k+0.5)·every → <out>/video_frames/<שם>/<שם>_f0001.jpg. מזהה משימה: v-<שם>-f0001.
"""
import json, os, sys, glob, math, shutil, subprocess

HERE = os.path.dirname(os.path.abspath(__file__)); TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
VIDEO_EXT = ('.mp4', '.mov', '.m4v', '.webm', '.mkv')

def arg(k, d=None):
    a = sys.argv; return a[a.index('--' + k) + 1] if '--' + k in a else d

def lerp_angle(a, b, u):
    d = ((b - a + 540) % 360) - 180
    return (a + d * u) % 360

def pose_at(kf, t):
    """תנוחה בזמן t מתוך רשימת keyframes ממוינת לפי t."""
    kf = sorted(kf, key=lambda k: k['t'])
    if t <= kf[0]['t']: k = kf[0]; return {'E': k['E'], 'N': k['N'], 'heading_true_deg': k['heading_true_deg'] % 360, 'pitch_deg': k.get('pitch_deg', 0.0), 'roll_deg': k.get('roll_deg', 0.0)}
    if t >= kf[-1]['t']: k = kf[-1]; return {'E': k['E'], 'N': k['N'], 'heading_true_deg': k['heading_true_deg'] % 360, 'pitch_deg': k.get('pitch_deg', 0.0), 'roll_deg': k.get('roll_deg', 0.0)}
    for a, b in zip(kf, kf[1:]):
        if a['t'] <= t <= b['t']:
            u = (t - a['t']) / max(1e-9, b['t'] - a['t'])
            L = lambda k: a.get(k, 0.0) + (b.get(k, 0.0) - a.get(k, 0.0)) * u
            return {'E': L('E'), 'N': L('N'), 'heading_true_deg': lerp_angle(a['heading_true_deg'], b['heading_true_deg'], u), 'pitch_deg': L('pitch_deg'), 'roll_deg': L('roll_deg')}

def add_seconds(hms, s):
    p = [int(x) for x in hms.split(':')] + [0, 0]; tot = (p[0] * 3600 + p[1] * 60 + p[2] + int(round(s))) % 86400
    return '%02d:%02d' % (tot // 3600, (tot % 3600) // 60)

def duration(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path], capture_output=True, text=True)
    try: return float(r.stdout.strip())
    except Exception: return None

def extract(path, outdir, every, maxn):
    """פריים אחד בכל זמן t = (k+0.5)·every (אמצע כל חלון), חיפוש מדויק (-ss לפני -i מפענח עד הפריים) – הזמן שנרשם לתנוחה הוא זמן הפריים."""
    os.makedirs(outdir, exist_ok=True); stem = os.path.splitext(os.path.basename(path))[0]
    for f in glob.glob(os.path.join(outdir, stem + '_f*.jpg')): os.remove(f)
    dur = duration(path) or 0.0; res = []
    for k in range(maxn):
        t = (k + 0.5) * every
        if t >= dur: break
        f = os.path.join(outdir, '%s_f%04d.jpg' % (stem, k + 1))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '%.3f' % t, '-i', path, '-frames:v', '1', '-q:v', '2', f], check=True)
        if os.path.exists(f): res.append((f, t))
    return res

def video_jobs(videos_dir, out, every=1.0, maxn=12, calib=None):
    jobs, notes = [], []
    if not shutil.which('ffmpeg'): return [], ['ffmpeg לא מותקן – סרטונים מדולגים']
    for v in sorted(p for p in glob.glob(os.path.join(videos_dir, '*')) if p.lower().endswith(VIDEO_EXT)):
        stem = os.path.splitext(os.path.basename(v))[0]; side = os.path.join(videos_dir, stem + '.pose.json')
        if not os.path.exists(side): notes.append('%s: אין %s.pose.json – מדולג' % (os.path.basename(v), stem)); continue
        P = json.load(open(side, encoding='utf-8')); kf = P.get('keyframes') or []
        if not kf: notes.append('%s: אין keyframes' % stem); continue
        dur = duration(v); frames = extract(v, os.path.join(out, 'video_frames', stem), every, maxn)
        sig = P.get('sigma', {'position_m': 25, 'heading_deg': 5, 'pitch_deg': 3})
        fh = P.get('fov_h_deg') or (calib or {}).get('h', 72.1); fvv = P.get('fov_v_deg') or (calib or {}).get('v', 57.3)
        for f, t in frames:
            q = pose_at(kf, t); jid = 'v-%s-%s' % (stem, os.path.splitext(f)[0][-5:])
            wf = round(1.0 / (1 + (sig['heading_deg'] / 4.0) ** 2 + (sig['pitch_deg'] / 3.0) ** 2), 3)
            jobs.append({'id': jid, 'kind': 'video', 'photo': f, 'compare': True, 'render': True, 'date': P.get('date', '2026-11-23'), 'time_il': add_seconds(P.get('time_il', '12:00:00'), t),
                         'time_source': 'קובץ צד של הסרטון + %.1f ש\'' % t, 'weather': P.get('weather', {'cloud': 0.3, 'aqi': 50}), 'video': {'file': os.path.relpath(v, TWIN), 't_s': round(t, 2), 'duration_s': dur},
                         'pose': {'itm_real': {'E': round(q['E'], 2), 'N': round(q['N'], 2)}, 'heading_true_deg': round(q['heading_true_deg'], 2), 'pitch_deg': round(q['pitch_deg'], 2), 'roll_deg': round(q['roll_deg'], 2), 'cam_height_m': P.get('cam_height_m', 1.6),
                                  'sources': {'position': 'אינטרפולציה בין keyframes (%s)' % os.path.basename(side), 'heading': 'אינטרפולציה (קשת קצרה)', 'pitch': 'אינטרפולציה'}, 'sigma': sig},
                         'camera': {'fov_h_deg': fh, 'fov_v_deg': fvv, 'source': 'קובץ צד' if P.get('fov_h_deg') else 'כיול הטלפון (calib.json)'},
                         'confidence': {'overall': 'video', 'weight_far': wf, 'weight_near': round(wf / (1 + (sig['position_m'] / 20.0) ** 2), 3)},
                         'quality': P.get('quality'), 'synthetic': bool(P.get('synthetic'))})
        notes.append('%s: %d פריימים (כל %.1f ש\', משך %s ש\')' % (stem, len(frames), every, dur))
    return jobs, notes

def main():
    jp = arg('jobs'); out = os.path.dirname(os.path.abspath(jp)); J = json.load(open(jp, encoding='utf-8'))
    vd = arg('videos', os.path.join(TWIN, 'data', 'videos'))
    calib = (J.get('calib') or {}).get('fov_deg')
    jobs, notes = video_jobs(vd, out, float(arg('every', '1.0')), int(arg('max', '12')), calib)
    J['jobs'] = [j for j in J['jobs'] if j.get('kind') != 'video'] + jobs; J['videos'] = {'dir': os.path.relpath(vd, TWIN), 'notes': notes}
    json.dump(J, open(jp, 'w'), ensure_ascii=False, indent=1)
    print('\n'.join(notes) or 'אין סרטונים ב-%s' % vd); print('video jobs:', len(jobs))

if __name__ == '__main__':
    main()
