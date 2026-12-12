# סורק השטח הציבורי (ענף `claude/scan-public`)

מצב: מוכן בענף מקומי בלבד. **שום דבר לא נפרס, שום Worker חי לא שונה, שום דחיפה.** פריסה רק באישור אריאל.

## מה השתנה

| רכיב | קובץ | מה |
|---|---|---|
| שרת | `twin/servers/esh27-scan/worker.js` | עותק של הוורקר החי `esh27-scan` (נקרא מה-API של Cloudflare, בקומיט נפרד בלי שינוי) + העלאה אנונימית להסגר |
| שרת | `twin/servers/esh27-scan/migrations/0001_public_uploads.sql` | טבלאות `public_frames` ו-`public_rate`, אידמפוטנטי |
| שרת | `twin/servers/esh27-scan/wrangler.example.toml` | רשימת קשירות וסודות (שמות בלבד) |
| לקוח | `twin/scan/scan_esh27_v3.html` | מסך הסכמה חד-פעמי, הקטנה ל-1600px, סימון `needsBlur`, קריאת רמז `?at=E,N&hd=deg` |
| עולם | `twin/integration/world/adapters/48-scan-here.js` + תגית אחת ב-`index.html` | כפתור "📷 סרוק כאן" במכשיר מגע |
| בדיקות | `twin/servers/esh27-scan/test-public.mjs`, `twin/scan/test-public-client.mjs`, `twin/scan/test-scan-here.mjs` | 42 + 15 + 9 בדיקות |

### שרת
- `PUBLIC_UPLOADS === '1'` מאפשר העלאה **בלי מפתח**. כבוי כברירת מחדל, וכבוי = התנהגות זהה להיום (401).
- מפתח שגוי נשאר 401, גם כשהציבורי פתוח (לא נופל לאנונימי).
- מפתח תקין (`SCAN_KEY` / `FIELD_KEY` / `USER_KEYS`) נכנס ישר ל-`scan_frames`, בלי שינוי.
- אנונימי נכנס לטבלה נפרדת `public_frames` (`status=pending`, `needs_blur=1`) ולא נוגע ב-`scan_frames`. תמונות מעל 1.8MB נשמרות ב-`scan_frame_chunks` תחת קידומת `pub:`, כך שהקריאה הרגילה לא רואה אותן עד אישור. `meta.uploader` נכפה ל-`public`.
- גבולות: 3MB לצילום (413), JPEG או WebP לפי בתים ראשונים (415), 60 צילומים לשעה ו-300 ליום לכל hash (429 עם `Retry-After`).
- פרטיות: נשמר רק `SHA-256(מלח | תאריך | IP)`, 16 בייט, והמלח מתחלף כל יום. IP גולמי לא נכתב לשום טבלה (יש בדיקה שסורקת את כל הטבלאות).
- ממשק מנהל (כותרת `X-Admin-Key` = `PROFILE_ADMIN_KEY`, אותו שער של `/api/profile` ו-`/api/frame`; מפתח העלאה לא מספיק):
  - `GET /api/public/list?status=pending|approved|rejected&limit=50`
  - `GET /api/public/frame?id=<id>` מציג את התמונה מההסגר
  - `POST /api/public/review` עם `{id, action:'approve'|'reject', confirmBlurred:true}`. אישור של פריט עם `needs_blur=1` בלי `confirmBlurred:true` מחזיר 409. אישור מעתיק ל-`scan_frames`, דחייה מוחקת את התמונה.

### לקוח
- בלי מפתח ובדומיין החי (`*.esh27.com`) מופיע מסך הסכמה בעברית RTL: מה נאסף (תמונה, GPS, כיוון, שעה), למה (התאום הציבורי של העיר), שהתמונות נבדקות ידנית, פנים ולוחיות מטושטשות, ויצירת קשר `050-252-5066`. ההסכמה נשמרת ב-`localStorage` ולא חוזרת. מי שנכנס עם מפתח לא רואה כלום ולא משתנה לו כלום.
- לפני יציאה מהמכשיר: הטשטוש הקיים של לוחיות צהובות, הקטנה ל-1600px, איכות עד 0.8.
- **טשטוש פנים בדפדפן: לא ממומש.** אין בדפדפנים גלאי פנים זמין (`FaceDetector` חסר ברוב המכשירים), וספרייה (מודל + wasm) מצריכה הורדה ובדיקת רישיון, ואסור להכניס קוד חיצוני בלי אישור. לכן המימוש הוא החלופה המחוספסת: כל צילום ציבורי מסומן `needsBlur=1` והשרת תמיד משאיר אותו בהסגר עד שאדם בודק ומאשר עם `confirmBlurred`.
- רמז מהעולם: `?at=E,N&hd=deg` נקרא, נמחק מכתובת הדף, ונשמר כ-`meta.hint` בלבד. הוא לא משפיע על שום חישוב מיקום.

### העולם (גרסת טלפון)
כפתור "📷 סרוק כאן" במכשיר מגע בלבד, פינה שמאלית תחתונה. פותח `https://scan.esh27.com/?at=E,N&hd=deg` בלשונית חדשה, עם ITM אמיתי (מסגרת דגימה + `sampleOffset`) וכיוון מצפון מחושב דרך `toITM`, בלי להסתמך על כיוון צירי הסצנה. `?scanhere=0` מכבה. לא נערכו `js/world.js`, `01-version-hud.js`, `52-procgen.js`.

## איך מפעילים (רק באישור אריאל)
1. מיגרציה (אופציונלי, הוורקר יוצר את הטבלאות בעצמו בהעלאה הציבורית הראשונה): `wrangler d1 execute <DB> --file twin/servers/esh27-scan/migrations/0001_public_uploads.sql --remote`
2. סודות: `PROFILE_ADMIN_KEY` (24+ תווים, שונה ממפתחות ההעלאה) אם עוד לא קיים; `PUBLIC_SALT` (אופציונלי); ואז `PUBLIC_UPLOADS=1`. כיבוי: מוחקים את `PUBLIC_UPLOADS`.
3. פריסת הוורקר **לפני** הדף. אחר כך לעדכן ב-`worker.js` את `SCAN_COMMIT`, `HTML_SHA256_16`, `SW_SHA256_16` (הוורקר מגיש את הדף מקומיט נעוץ ב-GitHub ומוודא SHA). את ה-SHA מחשבים מהקומיט עצמו: `git show <commit>:twin/scan/scan_esh27_v3.html | sha256sum | cut -c1-16`. הענף הזה נותן `bab20bb922820c0c` לדף ו-`59ba7ccabfdb568a` ל-`scan_sw.js`.
4. הוורקר החי מגיש קבצים מ-`ArielSivkov/codesandbox-template-nuxt`, ולכן הענף חייב להיות מדווח לשם (דחיפה: באישור נפרד).

## בדיקות
- `node --no-warnings twin/servers/esh27-scan/test-public.mjs` (42)
- `node twin/scan/test-public-client.mjs` (15), `node twin/scan/test-scan-here.mjs` (9)
- הקיימות שעוברות: `test-profile.mjs`, `test-worker-v3.mjs`, `test-worker-chunks.mjs`. לא רצות כאן: `test-sw.js` (חסר `fake-indexeddb`), `test-v301.js` ו-`test-quality.js` (חסר `playwright`); `test-dist.js` נכשל גם בלי השינויים שלי (ביטוי רגולרי מול סיומות שורה).

## מה נשאר
- **הדף בענף שונה מהדף החי.** הוורקר החי נעוץ לקומיט `984e87b…` (SHA של הדף `120a2a2cb0e5a655`), שלא קיים בעותק הזה. הדף בענף `claude/world-upgrade-1412` הוא בסיס אחר (`d4e988fb…` לפני השינוי). צריך למזג את שינויי הציבורי על הדף החי, או לוודא שהדף בענף עדכני יותר ושלא נחזיר אחורה תיקונים.
- `worker_v3.js` בענף (הדור הקודם) לא נגע. המקור החי כעת `twin/servers/esh27-scan/worker.js`.
- טשטוש פנים אמיתי בדפדפן (מודל קל, מקומי, עם רישיון), או טשטוש בצד המנהל לפני אישור.
- מסך ביקורת למנהל (כרגע רק API), ומחיקה אוטומטית של פריטים ממתינים אחרי X ימים.
- ציר זמן וניסוח משפטי של מסך ההסכמה (מדיניות פרטיות, זכות מחיקה) לאישור אריאל/עורך דין.
- `Origin`/CORS פתוח (`*`) כמו היום; להחליט אם להדק לדומיין הסורק בפריסה ציבורית.
- הכפתור בעולם לא נבדק מול פריסת ה-HUD בפועל (מיקום `bottom:118px` משוער); לבדוק בדפדפן עם טלפון.

## עדכון 13.12.2026 (סשן סריקות 12.12), אריאל אישר "מאשר" לקומיט
- **מוזג עם הדף החי:** השינויים של `984e87b` (`privacy_verified=false`, שיטת הטשטוש ב-`meta.privacy`, תקרת 2560px ואיכות 0.88 בנסיעה) הוחלו על הדף בענף. ה-SHA של הדף בקומיט הזה הוא `b6ad560e42883ae0`, ויש לחשב אותו מחדש מהקומיט שייפרס.
- **מסך ביקורת:** `GET /review` מוגש מהוורקר עצמו, מאותו מקור, ולכן לא צריך לפתוח CORS ל-`X-Admin-Key`. הוא מציג רשימה ותמונה, ואישור מותר רק אחרי סימון "בדקתי טשטוש". דחייה מבקשת אישור. המפתח נשמר רק ב-`sessionStorage`. ה-CSP הוא `default-src 'none'`, עם noindex. הבדיקות ב-`twin/servers/esh27-scan/test-review.mjs`: 12 מתוך 12.
- **נוסח הסכמה v2:** בדף, ומפתח ההסכמה הוא `esh27_scan_public_consent_v2`. הנימוקים ב-`twin/scan/CONSENT_DRAFT.md`. לפני פתיחה רחבה כדאי שעורך דין יעבור עליו.
- **מחיקה אחרי 30 יום:** `purgeExpiredPublic` רצה בכל העלאה ציבורית ובכל פעולת מנהל, ומסמנת `expired` (התמונה והחתיכות נמחקות). הבדיקות בקובץ `test-review.mjs`: 15 מתוך 15.
- **בדיקות:** ‏`test-public.mjs` עבר 42 מתוך 42, ‏`test-review.mjs` עבר 12 מתוך 12, ו-`test-public-client.mjs`, ‏`test-profile`, ‏`test-worker-v3` ו-`test-worker-chunks` עוברים.
