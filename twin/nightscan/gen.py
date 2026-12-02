#!/usr/bin/env python3
"""עיבוד נסיעות לילה – שלב 4: מודל ג'נרטיבי (Gemini image).
  python3 twin/nightscan/gen.py <photo.jpg> <render.jpg> <out_prefix> [--model gemini-3.1-flash-image] [--modes day,target]
day    = אותו מבט ביום, מתוך צילום הלילה (מה הצילום כנראה מראה כשיש אור) – "נוצר במודל, לא צילום".
target = יעד אמנותי לעולם: ציור העולם מתוקן כך שיתאים לצילום (אותה גאומטריה ומצלמה, פרטים מהצילום) – רפרנס לאמן/לקוד, לא מדידה.
כל פלט נשמר עם קובץ json צמוד: מודל, פרומפט, קלטים.
"""
import base64, io, json, sys, time, urllib.request
from PIL import Image
API = 'https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent'
P = {
 'day': ("This is a real night photo of a street in Ashdod, Israel, taken from a car. Produce the same view in clear midday light: "
         "same camera position, framing, road, buildings, poles, trees and signs, keep every structure where it is. Remove the car hood at the bottom. "
         "No people, no readable licence plates. Photorealistic, natural colours of Israeli coastal city materials (light stone, white plaster, palms)."),
 'target': ("Image 1 is a real night photo. Image 2 is a 3D game-engine render of the same place from roughly the same viewpoint. "
            "Repaint image 2 so it looks like a high-quality 3D city model of what the photo shows: keep image 2's camera and road layout, "
            "but correct the street furniture, lamp poles, lamp colour, median planting, building facades and proportions to match the photo. "
            "Night lighting like the photo. Clean stylised-realistic 3D look, no people, no text, no licence plates."),
}
def b64(p, m=1024):
    im = Image.open(p).convert('RGB'); im.thumbnail((m, m)); b = io.BytesIO(); im.save(b, 'JPEG', quality=88); return base64.b64encode(b.getvalue()).decode()
def run(model, parts, tries=3):
    body = {"contents": [{"parts": parts}], "generationConfig": {"responseModalities": ["IMAGE", "TEXT"], "imageConfig": {"aspectRatio": "9:16"}}}
    for k in range(tries):
        try:
            rq = urllib.request.Request(API.format(m=model), data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': 'dummy'})
            r = json.load(urllib.request.urlopen(rq, timeout=300))
            for c in r['candidates'][0]['content']['parts']:
                if 'inlineData' in c or 'inline_data' in c: d = c.get('inlineData') or c.get('inline_data'); return base64.b64decode(d['data']), r.get('usageMetadata', {})
            raise RuntimeError('no image: ' + json.dumps(r)[:300])
        except Exception as e:
            if k == tries - 1: raise
            print('retry', e, file=sys.stderr); time.sleep(6 * (k + 1))
a = sys.argv[1:]; photo, render, pre = a[:3]
model = a[a.index('--model') + 1] if '--model' in a else 'gemini-3.1-flash-image'
modes = a[a.index('--modes') + 1].split(',') if '--modes' in a else ['day', 'target']
for m in modes:
    parts = [{"text": P[m]}, {"inline_data": {"mime_type": "image/jpeg", "data": b64(photo)}}]
    if m == 'target': parts.append({"inline_data": {"mime_type": "image/jpeg", "data": b64(render)}})
    img, u = run(model, parts); open(f'{pre}_{m}.png', 'wb').write(img)
    json.dump({"mode": m, "model": model, "prompt": P[m], "photo": photo, "render": render if m == 'target' else None, "usage": u, "label": "נוצר במודל ג'נרטיבי – לא צילום ולא מדידה"}, open(f'{pre}_{m}.json', 'w'), ensure_ascii=False, indent=1)
    print(m, len(img), u.get('candidatesTokenCount'))
