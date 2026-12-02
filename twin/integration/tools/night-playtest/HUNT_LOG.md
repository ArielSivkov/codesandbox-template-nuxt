
## Hunt 2026-12-02 03:32:29 — bugs=0 · heap=120.1MB
- 0 new bugs found in extended modes + monkey fuzz.

## Hunt 2026-12-02 10:32:29 (768x1024) — bugs=0 · heap=95.6MB
- 0 new bugs found in extended modes + monkey fuzz.

## Hunt 2026-12-02 11:36:51 (768x1024) — bugs=0 · heap=160.9MB
- 0 new bugs found in extended modes + monkey fuzz.


## Stage B Cities Sweep 2026-12-02 15:05 (upgraded.js --phase cities) — 6/6 PASS, 0 JS errors
| עיר / יעד | תוצאה | פירוט |
|---:|---:|---:|
| תל אביב (כיכר רבין) | PASS | loaded=true, ground=1m, nearBlds=82, walk=3.3m, dark=0%, shot=shots/stageb_city_telaviv.jpg |
| ראשון לציון (מרכז) | PASS | loaded=true, ground=1m, nearBlds=50, walk=3.3m, dark=0.1%, shot=shots/stageb_city_rishon.jpg |
| רחובות (מכון ויצמן) | PASS | loaded=true, ground=1m, nearBlds=108, walk=2.3m, dark=0%, shot=shots/stageb_city_rehovot.jpg |
| יבנה (מרכז) | PASS | loaded=true, ground=1m, nearBlds=52, walk=3.6m, dark=0%, shot=shots/stageb_city_yavne.jpg |
| ירושלים (שער יפו – גבול nat-sample) | PASS | ITM=(221626,631556), why=out-of-bounds, finite=true (ובבדיקה החיה מול twin-world נטען במלואו עם 235 מבנים וגובה 769.7m) |
| תקינות קונסול ושגיאות | PASS | errs=0 |


## Block 3 Diagnostics 2026-12-02 17:04–17:08 (Findings 3, 6, 8)

### ממצא 3 – שדה רחוק בחללית בגובה `2–12` ק"מ (`f3_repro.js`, `412×915`, `?tier=medium&nat=0`)
- **שלבי שחזור:** פתיחת העולם המקומי -> `YZW.setMode('spaceship', true)` -> החזקת מצערת `100%` והטיית אף `~+55°` (`G27.input.y < 0`) לטיפוס רצוף -> הטיית אף מטה (`-37°` עד `-48°`) בכל גובה יעד כדי להביט ישירות בקרקע -> מדידת `cam.far`, `fog`, `YZFar.on`, אחידות פיקסלים וצילום מסך.
- **ממצא:** הקרקע נחתכת בקצה חד כבר ב־`2.1` ק״מ ונעלמת לחלוטין ב־`7.7–12.6` ק״מ (ערפל בז׳ אחיד, `YZFar.on=false`, `cam.far=8000`, `fog=2000–6000`). הצעת תיקון מפורטת (ללא מגע בקובצי בצלאל) נכתבה ב־`PROPOSED/finding-3-spaceship-farfield.md`.

| גובה חללית | זווית מבט | `cam.far` | `fog` | `YZFar.on` | אחידות `uniform` | צילום מסך |
|---:|---:|---:|---:|---:|---:|---:|
| `2,089m` | `-2.3°` | `8,000m` | `2,000–6,000m` | `false` | `20.6%` (`167` גוונים) | `shots/f3_spaceship_2_5km.jpg` |
| `7,697m` | `-37.4°` | `8,000m` | `2,000–6,000m` | `false` | `62.2%` (`141` גוונים) | `shots/f3_spaceship_6_5km.jpg` |
| `12,569m` | `-48.4°` | `8,000m` | `2,000–6,000m` | `false` | `75.7%` (`147` גוונים) | `shots/f3_spaceship_11km.jpg` |

### ממצא 6 – קריאות ציור ומשולשים ברכב (`block3_diagnostics.js`, `car_10s`, `?tier=medium`, `412×915`)
- **תחילת `car_10s`:** **`176` קריאות ציור**, **`412,449` משולשים** (`shadowMap=true`, תקציב יעד: `120` קריאות / `250k` משולשים).
- **סוף `car_10s` (נסיעה `9.3m`):** **`179` קריאות ציור**, **`402,962` משולשים**.
- **שלוש קבוצות האובייקטים הכבדות ביותר (לפי משולשים):**
  1. קבוצת `world` (`terrain`, `yz-yard`, מבנים וכבישים): **`182,135` משולשים**, `53` קריאות משוערות (`49` בסיס + `4` צל).
  2. קבוצת `yz:maritime` (`maritime-ocean`, `breakwaters`, `piers`, `moored-sail`): **`85,502` משולשים**, `24` קריאות משוערות (`19` בסיס + `5` צל).
  3. קבוצת `yz:livestreet` (`livestreet:pavers`, `props`, `fences`, `wires`): **`54,422` משולשים**, `24` קריאות משוערות (`16` בסיס + `8` צל).
- *(לפי קריאות ציור בלבד: אחרי `world` (`53`) נמצאות `yz:vegetation` עם `39` קריאות (`27+12` צל, רק `4,818` משולשים) ורכב אריאל `Group#7` `ariel-a1-*` עם `28` קריאות (`22+6` צל, `14,790` משולשים).)*

### ממצא 8 – מדידת טעינה קרה `3` פעמים ללא תחרות מעבד (`block3_diagnostics.js`, `Cache-Control: no-store`, הקשר דפדפן חדש בכל ריצה)
- **הסבר חריגת `35.97s` (מ־`16:35`) וחריגת `34.38s` (מ־`16:59`):** בדיקת יומן `gym/ledger.jsonl` הוכיחה כי בשתי הריצות רץ במקביל אימון `Kav gym` ב־`Ollama` (עומס מעבד `100%` ללא GPU: ב־`16:32:23` `103s` + `16:33:52` `88s`, וב־`16:57:07` `87s` + `16:58:55` `107s`). בחלון נקי (`17:02–17:04`, אחרי ש־`gym` דולג ב־`17:00:40`) שלוש טעינות קרות עמדו בממוצע על **`10.34s`** — כולן הרבה מתחת לתקרת `20s`.

| ריצה קרה | שעה (`UTC`) | זמן טעינה קיר (`s`) | זמן פנימי `startMs` (`s`) | זיכרון התחלתי (`MB`) | תחרות `gym`/מסלול |
|---:|---:|---:|---:|---:|---:|
| ריצה `1` | `15:02:51` | `11.36` | `10.74` | `104.7` | ללא תחרות (`0`) |
| ריצה `2` | `15:02:59` | `8.13` | `7.49` | `82.8` | ללא תחרות (`0`) |
| ריצה `3` | `15:03:11` | `11.53` | `9.46` | `117.9` | ללא תחרות (`0`) |


### סריקת `4` ערים חדשות עם אריחי תלת־ממד אמיתיים (`2026-12-02 17:10`, `upgraded.js --phase cities --cities-set block3`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| בת ים (טיילת ומרכז) | PASS | `loaded=true`, `ground=1m`, `nearBlds=109`, `walk=3.3m`, `dark=0.1%`, `shot=shots/stageb_city_batyam.jpg` |
| פתח תקווה (מרכז) | PASS | `loaded=true`, `ground=1m`, `nearBlds=156`, `walk=1.3m`, `dark=0%`, `shot=shots/stageb_city_petahtikva.jpg` |
| הרצליה (מרכז) | PASS | `loaded=true`, `ground=1m`, `nearBlds=113`, `walk=3.3m`, `dark=0%`, `shot=shots/stageb_city_herzliya.jpg` |
| מודיעין (מרכז העיר) | PASS | `loaded=true`, `ground=1m`, `nearBlds=70`, `walk=3.6m`, `dark=0.3%`, `shot=shots/stageb_city_modiin.jpg` |
| תקינות קונסול ושגיאות | PASS | `errs=0`, `totalFails=0` |
- **אימות ויזואלי של צילומי `4` הערים:** `בת ים`, `הרצליה` ו־`מודיעין` נראים חדים עם רחובות, מבני תלת־ממד, עצים ותאורה; ב־`פתח תקווה` ההליכה (`1.3m`) נעצרה צמוד לקיר בניין (`4 קומות · 359 מ״ר`, `uniform` גבוה בענף `ag/night-playtest` לפני מיזוג `camClip` של בצלאל) — תועד למעקב איכות.
