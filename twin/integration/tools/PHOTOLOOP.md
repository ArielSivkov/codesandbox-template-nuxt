<div dir="rtl">

# לולאת צילומים סגורה + מילוי פערים

## A. ‏photoloop – פקודה אחת

```bash
node twin/integration/tools/photoloop.mjs                  # מדידה + הצעות; מועמדים בטוחים נבדקים כניסוי בלבד
node twin/integration/tools/photoloop.mjs --apply-safe     # מחיל תיקון בטוח רק אם הציון עלה מעבר לרעש
node twin/integration/tools/photoloop.mjs --synthetic-video  # + בדיקת מסלול הסרטונים על קליפ סינתטי מהעולם
```

דרישות: python3 עם numpy, opencv-python-headless, scikit-image, pillow · Playwright המותקן מראש (`require('playwright')`, או `PW_MODULE`) · ffmpeg לסרטונים.
השרת המקומי (פורט 8944) מופעל אוטומטית אם אינו רץ.

שלבים: `calib.py` → `poses.py` → `video_frames.py` → `render.js` → `compare.py` → `score.py` → `frustum_jobs.mjs` → `fixes.py` → `safe_fixes.py`
→ לכל מועמד בטוח: קובץ עקיפות זמני (`?plfile=`), רינדור מחדש של הצילומים שלו, השוואה, נשמר רק אם השתפר → `out/REPORT.md`.

* **בטוח** = גובה/קומות של בניין אחד שהגובה שלו משוער (כלל אצבע), בקובץ הנתונים `world/data/overrides/photoloop-v1.json`.
  לעולם לא: קוד, src M/O/Q, `twin/data/height-overrides`, נקודה של שכבה 13, 17 המגדלים, גובה > 80 מ', σ > 45%.
* הקובץ נטען ב-`world/adapters/54-data-overlays.js` (YZ_BOVR + buildingHints לחומר חזית). כיבוי: `?photoloop=0`.
* כל השאר (שמיים, תאורה, צמחייה, ציוני דרך) → `REPORT.md` עם תמונות צד-מול-צד, לאישור הבעלים.
* סרטונים: `twin/data/videos/<שם>.mp4` + `<שם>.pose.json` (ראו `twin/data/videos/README.md`).

בדיקות: `python3 -I twin/integration/tools/photomatch/tests/test_photoloop_units.py` · `node twin/integration/tools/photomatch/smoke_world.js [--shots 1]`.

## B. מילוי פערים (Overture Maps, ODbL)

```bash
python3 twin/integration/tools/gapfill/fetch_overture.py                         # בניינים (קריאות טווח ל-S3 הציבורי, בלי duckdb)
python3 twin/integration/tools/gapfill/fetch_overture.py --theme base --type land_use
node twin/integration/tools/gapfill/build_fill.mjs                               # → world/data/gapfill/ashdod-fill-v1.json.gz + .stats.json
node twin/integration/tools/gapfill/tests/test_gapfill.mjs
```

* בניין Overture שאינו באריחים (לא אותו מזהה OSM ולא חפיפה ≥ 20%) נוסף כרשומת אריח עם src V/N, ביטחון 3 → "משוער" בכרטיס + שורת "פירוט מקור".
* מילוי פרוצדורלי רק בחור ברקמה בנויה (≥ 8 בניינים ב-80 מ') בתוך land_use מגורים, מחוץ לפארקים/בתי ספר/בנייה, רחוק מכביש.
* לא משנים אף רשומה קיימת; בניין מילוי שמכיל נקודה מדודה (שכבה 13 / מגדלים) נפסל. כיבוי: `?gapfill=0`.

</div>
