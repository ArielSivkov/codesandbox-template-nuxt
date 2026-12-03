# בדיקה חוזרת של 17 הממצאים מול bezalel/playtest-fix (8dc7865)

- **תאריך:** `2026-12-02 11:55:14 UTC` · **שורש נבדק:** `C:\27Devs\_work\twin-bezalel-retest\twin\integration` · **שגיאות קונסול/JS:** `0` · **תקלות תוספים:** `0`
- **ציון תיקוני בצלאל (8 ממצאים: 1, 2, 4, 5, 9, 13, 14, 15):** **`8/8` עברו**
- **הערה:** ממצאים `10, 11, 16, 17` תוקנו בענף `ag/night-playtest` (וטרם מוזגו ל-`bezalel/playtest-fix`), וממצאים `3, 6, 7, 8` רשומים אצל בצלאל לסבב 2.

| ממצא | אחראי | תיאור | סטטוס | פירוט ומדדים |
|---:|---:|---:|---:|---:|
| ממצא 1 | בצלאל | שער יפו לא משאיר עולם ריק בגובה ‎-1 מ׳ | PASS | nat=0: why=nat-off notice="🚪 שערי הערים זמינים רק במצב ארצי" / 404-sim: why=area-not-loaded distBack=0m ground=1m |
| ממצא 2 | בצלאל | שער יפו מתוך מצב חללית מגיב/מודיע (לא שותק) | PASS | mode=spaceship why=nat-off notice="🚪 שערי הערים זמינים רק במצב ארצי" |
| ממצא 3 | בצלאל (סבב 2) | נראות העולם בגובה 2–12 ק״מ בחללית | PASS | alt=5000m uniform=10.4% dark=0% colors=187 |
| ממצא 4 | בצלאל | מצלמה לא נכנסת לתוך בניינים (רכב ורחפן) | PASS | camClip=true carInB=false carDark=0% droneInB=false droneDark=5.3% |
| ממצא 5 | בצלאל | שחמט: שמירה של משחק גמור פותחת משחק חדש + הצעת המשך למשחק באמצע | PASS | freshAfterMate=true resumePrompt=true moves=["e2e4","b8c6"] status="התור שלך (לבן)" |
| ממצא 6 | בצלאל (סבב 2) | FPS נמוך ברכב | DEFERRED | walkFps=11.5 carFps=3 calls=186 tris=411197 (SwiftShader CPU — נמדד למעקב) |
| ממצא 7 | בצלאל (סבב 2) | צמיחת זיכרון וגאומטריות במעבר מצבים | DEFERRED | heap 97.9MB -> 210MB (2.15x) / geoms 160 -> 255 / faults=0 |
| ממצא 8 | בצלאל (סבב 2) | זמן טעינה התחלתי (< 20s) | DEFERRED | load=36.74s (viewport 638x608, nat=0, SwiftShader) |
| ממצא 9 | בצלאל | רכב עולה על הכביש הקרוב (לא במגרש חול) | PASS | onRoad=true movedToRoad=18.5m |
| ממצא 10 | Antigravity | עקביות יחידת גובה בין הליכה לרחפן | OPEN_ON_BEZALEL | droneHud="31 מ׳ מעל הים (משוער)" (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix) |
| ממצא 11 | Antigravity | בלימה KeyS בחללית מאטה מהירות | OPEN_ON_BEZALEL | 21.6 -> 74.9 km/h (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix) |
| ממצא 12 | Antigravity (PROPOSED) | קווים לבנים בים / גבול אריח חד ב"העין הגדולה" | DRAFT_PROPOSED | dark=0.6% uniform=7.7% colors=147 (טיוטת תיקון ב-PROPOSED/finding-12-sea-zfighting.md) |
| ממצא 13 | בצלאל | שורת קַו ב-HUD אינה נחתכת למטה | PASS | [{"ch":26,"sh":26},{"ch":26,"sh":26},{"ch":26,"sh":26}] |
| ממצא 14 | בצלאל | תיקון כפילות "למה מה" במנטור השחמט | PASS | hasTypo=false mentorLive="✔ מצוין · הפסד 2 סנטי-רגלירגלי במרכז: תופס מקום ופותח קווים לכלים.המנוע העדיף במעט את ⁦Nc3" |
| ממצא 15 | בצלאל | מצב השוואה: חלוקה עליון/תחתון ב-638×608, ללא חפיפת תגית-חזרה ומחוץ לבניין | PASS | split0.9=true overlap=false camInB=false closeTop=0 badgeTop=0 |
| ממצא 16 | Antigravity | גלובוס: תווית "ישראל" נשארת גלויה אחרי גרירה | PASS | israelVis=true (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix) |
| ממצא 17 | Antigravity | הקשה על גזע עץ לא פותחת כרטיס בניין מאחוריו | OPEN_ON_BEZALEL | hasTreeOcclusion=false (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix) |

## שגיאות JS
- אפס שגיאות קונסול ותוספים לאורך כל הסבב.
