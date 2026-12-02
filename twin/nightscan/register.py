#!/usr/bin/env python3
"""עיבוד נסיעות לילה – שלב 2ב: לאן הטלפון באמת הסתכל. ברכב הסורק שומר את כיוון הנסיעה, לא את כיוון המצלמה.
מודל ראייה מקבל את הצילום ואת העולם מאותה נקודה ב-7 כיוונים (כיוון הנסיעה ±45° כל 15°, render.js) ובוחר את המתאים.
  python3 twin/nightscan/register.py <frames_dir> <render_dir> <facts.jsonl> <out.jsonl> [--model gemini-3.5-flash]
אמת: זו התאמה חזותית גסה (רזולוציה של 15°), לא רישום מדויק. "none" = אף כיוון לא מתאים (למשל העולם שגוי כאן) – גם זה ממצא.
"""
import base64, io, json, os, sys, time, urllib.request
from PIL import Image
API = 'https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent'
SCHEMA = {"type": "OBJECT", "properties": {
  "best": {"type": "STRING", "enum": ["A", "B", "C", "D", "E", "F", "G", "none"]},
  "confidence": {"type": "STRING", "enum": ["low", "medium", "high"]},
  "matched_on": {"type": "ARRAY", "items": {"type": "STRING", "enum": ["towers", "building_shapes", "road_direction", "lamps", "skyline", "intersection", "other"]}},
  "world_differences": {"type": "ARRAY", "items": {"type": "STRING"}, "description": "up to 5 concrete differences between the photo and the chosen render that a 3D artist should fix, e.g. 'real lamps are double-arm white LED, render has single warm bulbs'"},
  "shape_mismatches": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
      "side": {"type": "STRING", "enum": ["left", "center", "right"]},
      "what": {"type": "STRING", "enum": ["roof", "facade", "base_arcade", "plan", "roundabout"]},
      "real": {"type": "STRING", "enum": ["curved", "stepped", "arched", "round"]},
      "world": {"type": "STRING", "enum": ["box", "flat"]}}, "required": ["side", "what", "real", "world"]},
      "description": "only where the photo clearly shows a non-box SHAPE (curved/stepped roofline, arcade arches at street level, round plan, roundabout) and the chosen render shows a plain box or flat ground there"},
  "tall_background": {"type": "ARRAY", "items": {"type": "STRING", "enum": ["left", "center", "right"]}, "description": "sides where the photo shows towers rising in the background that the chosen render does not show at all"}},
  "required": ["best", "confidence", "matched_on", "world_differences", "shape_mismatches", "tall_background"]}
PROMPT = ("Image 0 is a real night photo from a phone held in a car. Images A–G are renders of a 3D model of the same city from the same GPS point, "
          "looking in 7 directions 15° apart (A = 45° left of the driving direction, D = straight along it, G = 45° right). "
          "Which render looks in the same direction as the photo? Use big stable things: towers, building masses, road direction, intersections. "
          "Ignore cars, people, sky colour and the car hood. The 3D model is approximate, so expect differences. Answer 'none' if no render fits. "
          "Then list concrete differences between the photo and the chosen render. "
          "Separately, list shape mismatches only when clearly visible: curved or stepped roofs, arched ground-floor arcades, round buildings, roundabouts that the render draws as a plain box or flat ground. Do not guess; an empty list is a normal answer.")

def b64(p, m=768):
    im = Image.open(p).convert('RGB'); im.thumbnail((m, m)); b = io.BytesIO(); im.save(b, 'JPEG', quality=82); return base64.b64encode(b.getvalue()).decode()

def call(model, parts, tries=4):
    body = {"contents": [{"parts": parts}], "generationConfig": {"responseMimeType": "application/json", "responseSchema": SCHEMA, "temperature": 0.1}}
    for k in range(tries):
        try:
            rq = urllib.request.Request(API.format(m=model), data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': 'dummy'})
            r = json.load(urllib.request.urlopen(rq, timeout=180)); return json.loads(r['candidates'][0]['content']['parts'][0]['text']), r.get('usageMetadata', {})
        except Exception:
            if k == tries - 1: raise
            time.sleep(5 * (k + 1))

def main():
    a = sys.argv[1:]; fd, rd, factsf, out = a[:4]; model = a[a.index('--model') + 1] if '--model' in a else 'gemini-3.5-flash'
    rj = json.load(open(os.path.join(rd, 'render.json'))); fan = rj['FAN']; frames = {f['name']: f for f in rj['frames']}
    facts = {}
    for l in open(factsf):
        if l.strip(): x = json.loads(l); facts[x['name']] = x['facts']
    done = set(json.loads(l)['name'] for l in open(out)) if os.path.exists(out) else set()
    tin = 0
    with open(out, 'a') as fo:
        for name in sorted(frames):
            f = facts.get(name)
            if os.environ.get('PART') and int(name[6:10]) % 4 != int(os.environ['PART']): continue
            if name in done or not f or not f.get('usable') or f.get('view') in ('inside_car', 'blurred', 'garage_or_covered'): continue
            hs = frames[name]['headings']; base = name[:-4]
            parts = [{"text": PROMPT}, {"text": "Image 0 (photo):"}, {"inline_data": {"mime_type": "image/jpeg", "data": b64(os.path.join(fd, name))}}]
            for k, h in enumerate(hs):
                parts += [{"text": f"Render {'ABCDEFG'[k]}:"}, {"inline_data": {"mime_type": "image/jpeg", "data": b64(os.path.join(rd, f'{base}_h{h:03d}.jpg'), 480)}}]
            r, u = call(model, parts); tin += u.get('promptTokenCount', 0)
            k = 'ABCDEFG'.find(r['best']); r.update(name=name, offset=fan[k] if k >= 0 else None, heading=hs[k] if k >= 0 else None, cog=hs[len(hs) // 2], model=model)
            fo.write(json.dumps(r, ensure_ascii=False) + '\n'); fo.flush(); print(name, r['best'], r['confidence'], r['offset'], flush=True)
    print('tokens in', tin)
main()
