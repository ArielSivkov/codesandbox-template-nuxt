# מצב אזורי (🗺) — אזורים של עולם 27

קומה בין העיר לכדור הארץ. אזור ראשון: **חוף הדרום** — אשדוד, אשקלון, קריית מלאכי, קריית גת
(ITM אמיתי E 155,000–183,000, N 608,000–640,000; ‏896 קמ"ר).

## בנייה (בלי רשת, ניתנת לשחזור)

```bash
python3 twin/pipeline/build_region.py --region south-coast
```

- **קלט:** אריחי כל הארץ בענף `israel-data` (תיקיית `il/`, ‏OSM גאופבריק ODbL + Copernicus GLO-30, כבר במסגרת הדגימה של העולם),
  נקראים ישירות מ-git (`--nat-git`, ברירת מחדל `origin/israel-data`) או מתיקייה (`--nat-dir`).
  הסט הארצי משאיר בחוץ את 79 האריחים של אשדוד → הם נקראים (קריאה בלבד) מ-`data/tiles` של העיר.
  תוויות: `cities.json` + נקודות ה-geojson שב-`twin/data/regions/`. קו חוף: `assets/far/far_ov.png` (OSM, תא 100 מ').
- **פלט:** `twin/integration/world/data/regions/south-coast/` + רשומה ב-`data/index.json` תחת `regions` (הרשומה `cities` לא נוגעת).
  - `tiles/{t,v}/<E>_<N>.{bin,json}.gz` — אותו פורמט כמו של אשדוד (YZT1 + JSON וקטורי), LOD: כל בניין = מלבן חוסם מסובב, כבישים מסוג 1+, שכבת `lu` (אזורים).
  - `overview.bin.gz` (YZR1: רשת קרקע 100 מ' + כל בניין כקופסה אחת, 14 בתים) ו-`overview.json.gz` (כבישים, אזורים) — מה שהמצב האזורי טוען בפועל (≈ 0.7 MB).
- **אזורי מגורים/תעשייה/חקלאות:** בלי רשת — **משוערים** מאשכולות טביעות הבניינים (מסומן "משוער" במסך ובמניפסט).
  עם `--overpass` (צריך גישה ל-overpass-api.de) — פוליגוני landuse של OSM ושמות יישובים.
- הפלט זהה בייט־לבייט בין ריצות (חוץ מ-`built_at`).

## בעולם

`adapters/46-regional.js` — מצב `region` (overlay, כמו הכדור): בעין הגדולה כפתור **"🗺 אזורי"** (מודגש מעבר ל-7 ק"מ).
גרירה = הזזה, צביטה/גלגלת = זום, הקשה = נחיתה בעיר, מתחת ל-2.5 ק"מ → העין הגדולה, מעבר ל-160 ק"מ → כדור הארץ.
`?region=1` פותח ישר במצב האזורי, `?region=0` מכבה את המודול.

## בדיקות

```bash
node twin/integration/tools/test-regional.js
node twin/integration/tools/test-regional-browser.js http://localhost:8941/world/index.html
```

(השני צריך שרת: `python3 -m http.server 8941 --directory twin/integration`.) שניהם רשומים ב-`ci.sh` (unit / browser).

## אזור חדש

קובץ `regions/<slug>.json` (bbox ב-ITM אמיתי, ערים מ-`cities.json`, קבצי תוויות) ואז `build_region.py --region <slug>`.
