#!/usr/bin/env python3
"""עיבוד נסיעות לילה – שלב 2: מודל ראייה (Gemini) קורא כל פריים לעובדות מובנות.
  python3 twin/nightscan/extract.py <frames_dir> <meta.json> <out.jsonl> [--model gemini-3.5-flash] [--only 1,5,9]
המודל *מתאר* מה רואים; הוא לא מודד. כל מספר שהוא נותן (קומות, מרחק) = משוער, ומוצלב אחר כך מול העולם.
קריאה לפריים אחת, ממשיך מאיפה שעצר (שורות קיימות מדולגות). המפתח מוזרק ע"י הפרוקסי.
"""
import base64, io, json, os, sys, time, urllib.request
from PIL import Image
API = 'https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent'
SCHEMA = {
  "type": "OBJECT",
  "properties": {
    "usable": {"type": "BOOLEAN", "description": "a sharp outdoor street view where buildings/road/lamps can be read"},
    "view": {"type": "STRING", "enum": ["forward_road", "side_facade", "upward", "garage_or_covered", "inside_car", "blurred", "other"]},
    "camera_vs_travel": {"type": "STRING", "enum": ["same", "left", "right", "unknown"], "description": "is the camera looking along the road ahead (hood visible, lane lines converge) or turned"},
    "lamps": {"type": "OBJECT", "properties": {
        "count_visible": {"type": "INTEGER"},
        "pole_style": {"type": "STRING", "enum": ["single_arm", "double_arm_y", "decorative", "high_mast", "mixed", "none_visible"]},
        "light_color": {"type": "STRING", "enum": ["cool_white_led", "neutral_white", "warm_white", "orange_sodium", "mixed", "unknown"]},
        "placement": {"type": "STRING", "enum": ["median", "both_sides", "one_side", "mixed", "unknown"]}}},
    "road": {"type": "OBJECT", "properties": {
        "lanes_each_way": {"type": "INTEGER"},
        "median": {"type": "STRING", "enum": ["none", "painted", "curb", "planted", "planted_with_palms"]},
        "curb_paint": {"type": "STRING", "enum": ["none", "red_white", "black_white", "yellow", "unknown"]},
        "crosswalk": {"type": "BOOLEAN"}, "roundabout": {"type": "BOOLEAN"}}},
    "vegetation": {"type": "ARRAY", "items": {"type": "STRING", "enum": ["palms", "broadleaf_trees", "shrubs", "flower_beds", "lawn", "none"]}},
    "buildings": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
        "side": {"type": "STRING", "enum": ["left", "center", "right"]},
        "kind": {"type": "STRING", "enum": ["residential_tower", "residential_midrise", "office", "commercial_mall", "public_civic", "hotel", "parking", "construction", "unknown"]},
        "floors_estimate": {"type": "INTEGER", "description": "0 if not countable"},
        "floors_confidence": {"type": "STRING", "enum": ["low", "medium", "high"]},
        "facade": {"type": "STRING", "description": "short: color/material/balconies, <= 12 words"},
        "approx_distance_m": {"type": "INTEGER"}}}},
    "signs_or_landmarks": {"type": "ARRAY", "items": {"type": "STRING"}, "description": "business names / landmarks readable, <= 6, no plates, no people"},
    "notes": {"type": "STRING", "description": "one sentence about what a 3D city model would need to look like this"}
  },
  "required": ["usable", "view", "camera_vs_travel", "lamps", "road", "vegetation", "buildings", "signs_or_landmarks", "notes"]}
# הקשר הצילום משתנה בין סשנים (לילה ברכב / תמונות מלאות ביום ברגל): --context "..." או ברירת המחדל של נסיעת לילה
CTX = sys.argv[sys.argv.index('--context') + 1] if '--context' in sys.argv else "a night-time street photo taken from a phone held in a moving car in Ashdod, Israel"
PROMPT = ("You are reading " + CTX + ". "
          "Describe only what is visible, for building a faithful 3D model of the city. Do not describe people or licence plates. "
          "Count floors only when the floor rows are clearly visible; otherwise 0. Answer in the JSON schema.")

def img_b64(p, maxh=960):
    im = Image.open(p).convert('RGB'); im.thumbnail((maxh, maxh)); b = io.BytesIO(); im.save(b, 'JPEG', quality=85); return base64.b64encode(b.getvalue()).decode()

def call(model, b64, tries=4):
    body = {"contents": [{"parts": [{"text": PROMPT}, {"inline_data": {"mime_type": "image/jpeg", "data": b64}}]}],
            "generationConfig": {"responseMimeType": "application/json", "responseSchema": SCHEMA, "temperature": 0.1}}
    for k in range(tries):
        try:
            rq = urllib.request.Request(API.format(m=model), data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': 'dummy'})
            r = json.load(urllib.request.urlopen(rq, timeout=120)); u = r.get('usageMetadata', {})
            return json.loads(r['candidates'][0]['content']['parts'][0]['text']), u
        except Exception as e:
            if k == tries - 1: raise
            time.sleep(4 * (k + 1))

def main():
    a = sys.argv[1:]; fd, metaf, out = a[0], a[1], a[2]
    model = a[a.index('--model') + 1] if '--model' in a else 'gemini-3.5-flash'
    only = set(int(x) for x in a[a.index('--only') + 1].split(',')) if '--only' in a else None
    meta = dict((n, m) for n, m in json.load(open(metaf)))
    done = set()
    if os.path.exists(out): done = set(json.loads(l)['name'] for l in open(out) if l.strip())
    tin = tout = 0
    with open(out, 'a') as fo:
        for name in sorted(meta):
            i = int(__import__('re').search(r'\d+', name).group())
            if name in done or (only and i not in only): continue
            r, u = call(model, img_b64(os.path.join(fd, name)))
            tin += u.get('promptTokenCount', 0); tout += u.get('candidatesTokenCount', 0) + u.get('thoughtsTokenCount', 0)
            fo.write(json.dumps({"name": name, "model": model, "facts": r}, ensure_ascii=False) + '\n'); fo.flush()
            print(name, r.get('view'), r.get('lamps', {}).get('pole_style'), len(r.get('buildings', [])), flush=True)
    print(f'tokens in {tin} out {tout}')
main()
