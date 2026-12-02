# אחסון תמונות סריקה: Google Cloud Storage (עיבוד ב-Cloudflare)

החלטת בעלים: תמונות הסריקה נשמרות ב-**Google Cloud Storage**, לא ב-Cloudflare. וורקרים של Cloudflare **רק מעבדים** (מקבלים, מרכיבים, מעלים, קוראים). D1 נשאר למטא-דאטה בלבד, ובמהלך המעבר גם כעותק גיבוי.

## ארכיטקטורה

```
טלפון (סורק) --HTTPS+X-Key--> Worker (scan-hq / scan v3)
                                 |  חתיכות זמניות ב-D1 (hq_chunks)  <- רק בזמן העלאה
                                 |  הרכבה -> sha256 -> PUT ל-GCS (חשבון שירות, JWT RS256)
                                 v
                      gs://esh27-scans/<session>/<name>   (פרטי, me-west1)
                                 ^
Worker esh27-scan-export --GCS קודם, D1 אם אין gcs_path/אובייקט--  מחברת השחזור (אסימון לסשן)
```

* `twin/servers/lib/gcs.js`: לקוח GCS ללא תלויות (WebCrypto). חותם JWT לחשבון שירות מהסוד `GCS_SA_JSON`, מחליף אותו באסימון ב-`oauth2.googleapis.com/token` (נשמר עד פקיעה), ומספק `putObject` / `getObject` / `listObjects` מעל ה-JSON API. אין חתימת URL ואין כתובות ציבוריות.
* מה נרשם ב-D1: ב-`meta_json` של השורה נוספים `gcs_path` (`gs://esh27-scans/<session>/<name>`) ו-`sha256`. אין שינוי סכמה. אם העלאה לענן נכשלה בזמן ש-D1 עדיין מחזיק עותק: `gcs_pending: true` (המעבר ימשוך אותם).
* **דגל `KEEP_D1`** (משתנה Worker, ברירת מחדל `true` כשלא מוגדר): `true` = D1 ממשיך להחזיק את התמונה המלאה לצד GCS. `false` = אחרי הצלחה ב-GCS החתיכות נמחקות מ-D1 (נשאר רק המטא); אם GCS נכשל, הוורקר מחזיר 502 והחתיכות נשמרות כדי שהטלפון ינסה שוב. בלי `GCS_SA_JSON` ההתנהגות זהה לגמרי למה שהיה (D1 בלבד).
* ייצוא (`esh27-scan-export` v1.3.0): אם ב-`meta_json` יש `gcs_path` לדלי הנכון, קורא מ-GCS; אם האובייקט חסר, או שאין לקוח, נופל ל-D1. `gcs_path` לדלי אחר נדחה.

### מה שונה בקוד (בענף הזה)
| קובץ | שינוי |
|---|---|
| `lib/gcs.js` | חדש |
| `esh27-scan-hq/worker.js` (v1.1.0) | כתיבה כפולה בחתיכה האחרונה |
| `esh27-scan-export/worker.js` (v1.3.0) | קריאה מ-GCS קודם |
| `tools/migrate_d1_to_gcs.mjs` | חדש, מדווח בלבד |

### סורק v3 (`twin/scan/worker_v3.js`): לא נערך כאן
הקובץ נמצא רק בענף `bezalel/scanner-beta` ולא בענף הזה, לכן לא נגענו בו (כדי לא ליצור הסתעפות). השינוי המוצע, ל-3.3.0 בענף הבטא, אחרי `saveFrameD1`:
1. `import { gcsFromEnv, keepD1, gcsName, sha256Hex } from '../servers/lib/gcs.js'` (או העתקת `gcs.js` לצד הוורקר; wrangler מאגד אותו).
2. ב-`/api/upload`, אחרי הקריאה ל-`saveFrameD1` ובתנאי `gcsFromEnv(env)`: `await gcs.putObject(gcsName(session, name), new Uint8Array(body), ct)`, והוספת `meta.gcs_path`, `meta.sha256` ל-`meta` **לפני** כתיבת שורת `scan_frames` (ב-`saveFrameD1` מקבל `gcsPath` ומשלב ב-`meta`).
3. אם `keepD1(env)` הוא false: לא לכתוב `image_blob` ולא חתיכות (`image_blob=NULL`, בלי `scan_frame_chunks`), ולהחזיר 502 אם ה-GCS נכשל.
4. `readFrameD1` / `/api/frame`: אם יש `meta.gcs_path` לקרוא מ-GCS קודם (אותה לוגיקה כמו `fromGcs` בוורקר הייצוא).
ללא שינוי זה, סשנים של v3 ממשיכים ל-D1 בלבד; וסקריפט ההעברה מעביר אותם בכל זאת.

## עלות (משוער)

> **משוער** ולא מחויב: המחירים להלן מבוססים על תעריפי Standard Storage בקירוב וצריכים אימות מול דף התמחור של Google לאזור me-west1 לפני החלטה. אין חיוב מלא-ודאי כאן.

הנחות: תמונה ממוצעת 1.5MB (עד 3200px, JPEG 90).

| מצב | נפח | אחסון חודשי (משוער) |
|---|---|---|
| 10,000 תמונות | ~15GB | כ-0.3 עד 0.5 דולר |
| 100,000 תמונות | ~150GB | כ-3 עד 5 דולר |

* פעולות: כל העלאה = פעולת Class A אחת (בסדר גודל 0.005 דולר ל-1,000), קריאה = Class B (קטן יותר). 10,000 העלאות = כמה סנטים.
* יציאת רשת (egress) מ-GCS לוורקר/למחברת: בסדר גודל 0.1 דולר ל-GB. שחזור מלא של 15GB: כ-1.5 דולר חד-פעמי. זו העלות הבולטת אם קוראים הרבה; אפשר להקטין בקריאה פעם אחת לכל סשן.
* D1 מרוויח: נפח התמונות יוצא מ-D1 (מגבלת 10GB, שורה עד 2MB).
* אין דמי מינימום; בדלי Standard אין עלות מחיקה מוקדמת.

## ריצת מעבר (Runbook)

דרישות מוקדמות: הדלי והחשבון נוצרו (ראו "מה נדרש מהבעלים"); `GCS_SA_JSON` הוגדר כסוד על הוורקרים; הוורקרים נפרסו עם הקוד הזה ו-`KEEP_D1` לא מוגדר (= true).

1. **בדיקות מקומיות:** `node twin/servers/lib/test-gcs.mjs && node twin/servers/esh27-scan-hq/test-hq-gcs.mjs && node twin/servers/esh27-scan-export/test-export-gcs.mjs && node twin/servers/tools/test-migrate.mjs` (וגם הבדיקות הישנות `test-hq.mjs`, `test-export.mjs`).
2. **כתיבה כפולה:** הגדרת הסוד `GCS_SA_JSON` (`wrangler secret put GCS_SA_JSON < sa.json`) ופריסה. העלו תמונת ניסיון; בדקו ש-`gs://esh27-scans/<session>/<name>` קיים ושהמטא ב-D1 כולל `gcs_path`.
3. **העברת ההיסטוריה (ניסיון על סשן אחד):**
   ```
   SCAN_EXPORT_URL=https://<export-worker> SCAN_EXPORT_KEY_FILE=/path/to/export.key \
   GCS_SA_FILE=/path/to/sa.json ONLY_SESSION=<session> node twin/servers/tools/migrate_d1_to_gcs.mjs
   ```
   ואז בלי `ONLY_SESSION` לכולם. הסקריפט מוריד כל פריים, מעלה, **קורא בחזרה ומשווה sha256**, ושומר התקדמות ב-`migrate-progress.json` (אפשר לעצור ולהמשיך). כשל בפריים לא עוצר את השאר.
4. **דוח:** `migrate-report.json` מפרט `deletable` (הועלה ואומת) ו-`notDeletable`. הסקריפט **אינו מוחק** ואין לו הרשאת מחיקה ב-D1.
5. **המתנה** (מומלץ שבוע) עם `KEEP_D1=true` ושחזור בפועל של סשן אחד דרך ה-export (שקורא כבר מ-GCS) כדי לוודא שהצנרת עובדת.
6. **מחיקה מ-D1:** רק ידנית, אחרי אישור הבעלים ובפעולה נפרדת על סמך הדוח. אחר כך `KEEP_D1=false`.

## החזרה אחורה (Rollback)

* **לפני מחיקה מ-D1:** הסירו את הסוד `GCS_SA_JSON` (`wrangler secret delete GCS_SA_JSON`) והוורקרים חוזרים ל-D1 בלבד באופן מיידי; הייצוא נופל ל-D1. התמונות שכבר ב-GCS נשארות שם ללא נזק.
* **`KEEP_D1=false` שהופעל מוקדם מדי:** החזירו ל-`true`; פריימים חדשים יישמרו שוב ב-D1 ובענן. פריימים שנכתבו בזמן `false` קיימים רק ב-GCS: מקורם שם, אל תמחקו את הדלי.
* **אחרי מחיקה מ-D1:** אין חזרה ל-D1 בלי הורדה מ-GCS והעלאה מחדש; לכן ההמתנה בשלב 5 והמחיקה הידנית בלבד. מומלץ להפעיל Object Versioning (או Soft Delete, ברירת המחדל בדליים חדשים) על הדלי.

## פרטיות

* הדלי `esh27-scans` **פרטי**, עם **Public Access Prevention** פעיל ו-Uniform bucket-level access. אין `allUsers`/`allAuthenticatedUsers`, אין כתובות ציבוריות ואין signed URLs.
* גישה רק דרך חשבון השירות `esh27-storage-writer` (Storage Object Admin על הדלי הזה בלבד, לא על הפרויקט).
* קובץ המפתח של חשבון השירות: רק כסוד Worker (`GCS_SA_JSON`) ומקומית בקובץ בהרשאות 600 מחוץ לריפו. אין לשמור ב-git. מפתח הייצוא נקרא מקובץ (`SCAN_EXPORT_KEY_FILE`) ולא מודפס.
* תמונות מכילות מיקום/פנים אפשריים: ייצוא רק באסימון קצר-טווח לסשן אחד (כבר קיים). מומלץ Audit Logs (Data Access) על הדלי.
* מומלץ להחליף (rotate) את מפתח חשבון השירות אחת לתקופה, ולהסיר אותו מיד אחרי חשיפה.

## מה נדרש מהבעלים כדי לעלות

1. לוודא שהדלי `esh27-scans` (me-west1, פרטי, PAP פעיל) וחשבון `esh27-storage-writer` נוצרו, ולהנפיק מפתח JSON אחד.
2. להכניס את ה-JSON כסוד `GCS_SA_JSON` לוורקרים `esh27-scan-hq` ו-`esh27-scan-export` (ולוורקר הסורק v3 אחרי שהשינוי המתועד לעיל ימוזג), ולפרוס.
3. לספק לריצת המעבר: נתיב לקובץ המפתח, כתובת וורקר הייצוא ומפתח הייצוא הראשי בקובץ.
4. לאשר (אחרי הדוח) מחיקה מ-D1 ואז הפעלת `KEEP_D1=false`.
