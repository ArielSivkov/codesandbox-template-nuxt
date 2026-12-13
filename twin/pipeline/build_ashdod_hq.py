"""מטה אשדוד: בונה את data/intel/ashdod-hq.json מתוך שליפת iPlan (Xplan MapServer/1) ורשימת מוקדים קבועה.

קלט: תיקייה עם attrs.json (מאפייני 274 התוכניות בתחום השיפוט של אשדוד) ו-geoms.json (פוליגונים ב-EPSG:2039, ITM אמיתי).
השליפה (13.12.2026) נעשתה ב-fetch2.py שנמצא באותה תיקייה (_work/world-upgrade/ashdod-hq/iplan-raw).
פלט: קובץ אחד קטן, עם פוליגונים מפושטים (3 מ') ב-ITM אמיתי. העולם ממיר בזמן ריצה דרך coords.fromRealITM.

הכללים (בכוונה פשוטים ושקופים):
- מטרופול = תוכנית ההודעה 77/78 "הכניסה הדרומית לאשדוד" (603-1498948), כל תוכנית שהמרכז שלה נופל בתוכה,
  ותוכניות "הרובע המיוחד" (לפי מרכז הנדל"ן, הרובע בנוי מהכניסה הדרומית ומהרובע המיוחד).
- התחדשות = שם התוכנית כולל "פינוי"/"התחדשות" או שהמספר מתחיל ב"תמל/". בלי תוכנית החיזוק העירונית (מעל 2,000 דונם).
- תעשייה = שם התוכנית כולל "תעשי"/"תעשיי"/"עוגנים"/"מלאכה", ושטחה לפחות 40 דונם (רמת אזור, לא מגרש בודד).
- מוקדים: רשימה ידנית, כל אחד עם מקור. אין אתרים ביטחוניים (בדיקה ב-test-ashdod-hq.js).
הרצה: py -I -X utf8 twin/pipeline/build_ashdod_hq.py <raw_dir> twin/integration/world/data/intel/ashdod-hq.json
"""
import json, math, sys, os

RAW = sys.argv[1] if len(sys.argv) > 1 else 'C:/27Devs/_work/world-upgrade/ashdod-hq/iplan-raw'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'integration', 'world', 'data', 'intel', 'ashdod-hq.json')
SRC = 'https://ags.iplan.gov.il/arcgisiplan/rest/services/PlanningPublic/Xplan/MapServer/1'
METROPOL_CORE = 30098   # 603-1498948 הכניסה הדרומית לאשדוד (הודעה 77/78)

# קישור מתחמי ההתחדשות ב-intel/ashdod.json לתוכניות iPlan. "שם" = התאמה לפי שם המתחם בשתי הרשימות.
REN_LINK = {
    30043: ('ren-001', 'שם: ציר הרצל–המעפילים'),
    31156: ('ren-002', 'שם: הרב מימון, רובע ב׳'),
    35577: ('ren-003', 'שם: מתחם גאפונוב'),
    29802: ('ren-004', 'שם: אחד העם / הרצל'),
    27473: ('ren-005', 'שם: הרצל–נאות ספיר'),
    28999: ('ren-006', 'שם: הרותם–פלדות'),
    29621: ('ren-007', 'שם: הרצל / הרב שאולי, אביסרור'),
    34016: ('ren-011', 'שם: מתחם "הנשיא" (סביר, לא ודאי)'),
}

HUBS = [
    {'id': 'hub-nordau13', 'n': 'נורדאו 13: OpenValley ו-HUBTECH', 'type': 'מרכז חדשנות ותעסוקה',
     'lat': 31.81055, 'lon': 34.6411, 'loc': 'osm', 'ver': False,
     'note': 'המתחם רשום ב-OSM בשמו הישן "קניון אשדוד". המודל של רחוב נורדאו (59 בניינים) נבנה בשיחת הסריקות, 13.12.',
     'src': ['https://www.openstreetmap.org/?mlat=31.81055&mlon=34.6411#map=18/31.81055/34.6411'],
     'srcNote': 'מיקום: OSM (סריקת 13.12, AREA-nordau.json). השמות OpenValley ו-HUBTECH לא אומתו מול מקור רשמי.'},
    {'id': 'hub-port', 'n': 'החממה הימית של נמל אשדוד', 'type': 'חממה טכנולוגית ימית',
     'loc': 'none', 'ver': False,
     'note': 'מוזכר בתיק ההכנה. בלי סיכה במפה: אתר בתוך שטח נמל פעיל.',
     'src': [], 'srcNote': 'לא אומת: אין מקור ראשוני בכלי.'},
    {'id': 'hub-kivunim', 'n': 'Hub Ashdod (מרכז כיוונים, הציונות 4)', 'type': 'מרכז תעסוקה וקהילת יזמים',
     'lat': 31.7877157, 'lon': 34.6419732, 'loc': 'osm', 'ver': False,
     'note': 'ב-OSM: "מרכז כיוונים, הציונות 4, רובע הקריה".',
     'src': ['https://www.openstreetmap.org/relation/21816833'],
     'srcNote': 'מיקום: OSM relation 21816833. התוכן (Hub Ashdod) לא אומת.'},
    {'id': 'hub-assuta', 'n': 'אסותא אשדוד', 'type': 'בית חולים ציבורי, עוגן במטרופול',
     'lat': 31.7841304, 'lon': 34.6527406, 'loc': 'osm', 'ver': True,
     'note': 'לפי מרכז הנדל"ן, אחד העוגנים שפועלים היום במטרופול. נמצא כ-600 מ׳ מערבית לפוליגון ההודעה 77/78.',
     'src': ['https://www.openstreetmap.org/node/2457891610', 'https://www.nadlancenter.co.il/article/12814'],
     'srcNote': 'מיקום: OSM node 2457891610. עוגן במטרופול לפי מרכז הנדל"ן.'},
    {'id': 'hub-sce', 'n': 'המכללה האקדמית להנדסה סמי שמעון (SCE)', 'type': 'אקדמיה והנדסה',
     'loc': 'none', 'ver': True,
     'note': 'הקמפוס היום ברחוב ז׳בוטינסקי. לפי SCE, הקמת הקמפוס הקבוע ליד תחנת הרכבת עד הלום החלה ב-26.10.2025. אין לנו מיקום מדויק, ולכן אין סיכה.',
     'src': ['https://en.sce.ac.il/news/the_new_ashdod_campus', 'https://en.sce.ac.il/sce/general-info/accessibility/building_accessibility_accommodations_on_the_ashdod_campus'],
     'srcNote': 'אתר SCE.', 'flyTo': 'hub-rail'},
    {'id': 'hub-rail', 'n': 'תחנת הרכבת אשדוד עד הלום – מטרופול', 'type': 'תחבורה, עוגן במטרופול',
     'lat': 31.7739421, 'lon': 34.666238, 'loc': 'osm', 'ver': True,
     'note': 'ב-OSM שם התחנה כולל "מטרופול".',
     'src': ['https://www.openstreetmap.org/node/2930618422'],
     'srcNote': 'מיקום ושם: OSM node 2930618422.'},
]

# אתרים ביטחוניים: מוזכרים לכל היותר בטקסט, אף פעם לא כמוקד עם מיקום.
SECURITY_WORDS = ['בסיס', 'צבא', 'צה"ל', 'צהל', 'אלבט', 'אלביט', 'תע"ש', 'רפאל', 'ביטחוני', 'בטחוני', 'חיל ']


def ring_area(r):
    a = 0.0
    for i in range(len(r)):
        x1, y1 = r[i]; x2, y2 = r[(i + 1) % len(r)]
        a += x1 * y2 - x2 * y1
    return a / 2


def centroid(rings):
    r = max(rings, key=lambda q: abs(ring_area(q)))
    a = ring_area(r) or 1e-9; cx = cy = 0.0
    for i in range(len(r)):
        x1, y1 = r[i]; x2, y2 = r[(i + 1) % len(r)]; f = x1 * y2 - x2 * y1
        cx += (x1 + x2) * f; cy += (y1 + y2) * f
    return (cx / (6 * a), cy / (6 * a))


def pip(x, y, rings):
    c = False
    for r in rings:
        j = len(r) - 1
        for i in range(len(r)):
            xi, yi = r[i]; xj, yj = r[j]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
            j = i
    return c


def dp(pts, eps):
    if len(pts) < 3: return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]; L = math.hypot(x2 - x1, y2 - y1) or 1e-9
    dm, im = 0, 0
    for i in range(1, len(pts) - 1):
        x, y = pts[i]; d = abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1) / L
        if d > dm: dm, im = d, i
    if dm > eps: return dp(pts[:im + 1], eps)[:-1] + dp(pts[im:], eps)
    return [pts[0], pts[-1]]


def simplify(rings, eps=3.0):
    out = []
    for r in rings:
        if r[0] == r[-1]: r = r[:-1]
        k = max(range(len(r)), key=lambda i: math.dist(r[0], r[i]))   # טבעת סגורה: מפצלים בנקודה הרחוקה ביותר
        s = dp(r[:k + 1], eps)[:-1] + dp(r[k:] + [r[0]], eps)
        if len(s) >= 4 and abs(ring_area(s)) > 50: out.append([[round(x, 1), round(y, 1)] for x, y in s])
    return out


def q(a, k):
    v = a.get(k); return round(v) if isinstance(v, (int, float)) and v else 0


def main():
    at = {a['objectid']: a for a in json.load(open(os.path.join(RAW, 'attrs.json'), encoding='utf8'))}
    G = {int(k): v for k, v in json.load(open(os.path.join(RAW, 'geoms.json'))).items()}
    core_rings = G[METROPOL_CORE]['rings']
    plans = []
    for oid, a in sorted(at.items()):
        g = G.get(oid)
        if not g or not g.get('rings'): continue
        name, num, area = a.get('pl_name') or '', a.get('pl_number') or '', a.get('pl_area_dunam') or 0
        cx, cy = centroid(g['rings'])
        cats = []
        if oid == METROPOL_CORE or pip(cx, cy, core_rings) or 'הרובע המיוחד' in name: cats.append('metropol')
        if (any(w in name for w in ('פינוי', 'התחדשות')) or num.startswith('תמל/')) and area < 2000: cats.append('renewal')
        if any(w in name for w in ('תעשי', 'עוגנים', 'מלאכה')) and 'גז' not in name and area >= 40: cats.append('industry')
        if not cats: continue
        rings = simplify(g['rings'])
        if not rings: continue
        p = {'oid': oid, 'num': num, 'n': name, 'cats': cats, 'dunam': round(area, 1),
             'st': a.get('station_desc') or '', 'url': a.get('pl_url') or '',
             'goal': (a.get('pl_objectives') or '').split('^')[-1].strip()[:600],
             'q': {'emp': q(a, 'quantity_delta_60'), 'com': q(a, 'quantity_delta_75'), 'pub': q(a, 'quantity_delta_80'), 'units': q(a, 'quantity_delta_120')},
             'c': [round(cx, 1), round(cy, 1)], 'rings': rings}
        if oid == METROPOL_CORE: p['core'] = True
        if oid in REN_LINK: p['ren'], p['renWhy'] = REN_LINK[oid]
        plans.append(p)
    for h in HUBS:
        txt = h['n'] + ' ' + h['type'] + ' ' + h['note']
        assert not any(w in txt for w in SECURITY_WORDS), h['id']
    out = {'v': 1, 'frame': 'itm-real', 'fetched': '2026-12-13', 'source': SRC,
           'source_he': 'מינהל התכנון, iPlan: שכבת Xplan (קווים כחולים). מוצג "כמות שהוא"; המקור המחייב הוא מסמכי התוכנית במבא"ת.',
           'metropol_core': METROPOL_CORE, 'plans': plans, 'hubs': HUBS,
           'backlog': ['קו ראייה לים: לא נבנה (צבר).', 'מסות "קיים מול מתוכנן": לתוכנית הליבה אין כמויות בנתוני iPlan (הודעה 77/78), ולכן לא הוצגו.']}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    from collections import Counter
    c = Counter(x for p in plans for x in p['cats'])
    print('plans', len(plans), dict(c), 'bytes', os.path.getsize(OUT))
    for p in plans:
        if 'metropol' in p['cats'] or 'industry' in p['cats']: print(p['cats'], p['num'], p['n'][:60], p['dunam'])


if __name__ == '__main__':
    main()
