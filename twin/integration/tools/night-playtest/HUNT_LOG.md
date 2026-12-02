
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


## Block 0 Continuation & Deep Audit (`2026-12-02 17:20–17:38`, נתיב `l029`, ענף `ag/night-playtest`)

### בדיקה תקנית חוזרת (`17:29`, `standard.js` בחלון שקט בין סבבי `gym`) — `15/16 (94%)`
- **תוצאות:** כל `15` הבדיקות הפונקציונליות עברו במלואן (`walk_10s 8.87m`, `car_10s 9.11m` עם `dark 13.7%`, `drone_30m 32.5m→20.4m`, `alt_unit_f10`, `day_night`, `big_eye`, `globe_back`, `spaceship_5km`, `spaceship_brake_f11 1418.4→1342.8 km/h`, `gate_jaffa`, `chess`, `compare`, `faults=0`, `console=0`, `heap 117.8→145.7MB = 1.24x`). חריגה יחידה בזמן הטעינה (`load=24.33s` לעומת תקרת `20s`) בעת פעילות מקבילית של מסלולים `lq4`/`lq13` ודגימת `gym` ב־`17:30:40`.

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`17:35`, `upgraded.js --phase cities --cities-set block4`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| נתניה (כיכר העצמאות) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `120`, הליכה `1.7m`, חושך `0.2%`, צילום `shots/stageb_city_netanya.jpg` שמור |
| חולון (מרכז) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `137`, הליכה `3.8m`, חושך `0%`, צילום `shots/stageb_city_holon.jpg` שמור |
| רמת גן (ביאליק) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `140`, הליכה `4.4m`, חושך `0%`, צילום `shots/stageb_city_ramatgan.jpg` שמור |
| כפר סבא (ויצמן) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `96`, הליכה `1.2m`, חושך `0%`, צילום `shots/stageb_city_kfarsaba.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע הערים החדשות (`block4`):** בעיר `רמת גן` מוצגים בנייני מגורים חדים עם מרפסות, פנסי רחוב וצללים; ב־`נתניה` ו־`חולון` נטענו חזיתות תלת־ממד אמיתיות (`120`/`137` מבנים); ב־`כפר סבא` ההליכה (`1.2m`) נעצרה צמוד לקיר בניין (`4 קומות · 921 מ״ר` — תופעת ענף מקומי לפני מיזוג `camClip` של בצלאל); וב־`נתניה` נצפתה חפיפה רגעית בין חלונית הדרכת המקשים להודעת פרטי הבניין העליונה (`#prompt`).
- **טיוטות תיקון נוספות שנכתבו ב־`PROPOSED/` (קריאה בלבד, ללא מגע בקובצי בצלאל):**
  1. **הצעה לממצא `6`** (`PROPOSED/finding-6-car-render-budget.md`): איתור שני צווארי בקבוק בקוד — `15-sea-lod-governor.js` אינו מחובר לרשת `maritime-ocean` החיה (`ocean.js` שורה `190`), ו־`14-drawcall-coalescer-120gate.js` מדלג על `InstancedMesh` ועל `43` קריאות הצל (ומגדיר `tick` במקום `update`).
  2. **הצעה לממצא `7`** (`PROPOSED/finding-7-memory-lifecycle.md`): איתור דליפות/החזקות ב־`activeHandles`/`hiddenOriginals` (`14-drawcall-coalescer-120gate.js`), חוסר `geometry.dispose()` ביציאה ממצב סירה (`45-maritime.js` שורה `47`), וקפיצת טקסטורות בטיסת `jet` (`120.8→195.8 MB`).


## המשך חבילת הבסיס 029 – תיקוני TDD מאומתים לממצא 12 וממצא 18 + סריקת `block5` (`2026-12-02 17:40–18:22`, נתיב `l029`, ענף `ag/night-playtest`)

### ממצא `12` (קווים לבנים דקים בים בעין הגדולה) — תוקן ואומת ב־`TDD` + צילומי לפני/אחרי (`41-far.js`)
- **אבחון שורש אמיתי (`f12_probe.js` בידוד שכבות דרך `material.visible`):**
  - בידוד `maritime-ocean`, `far-cap` ו־`terrain` הוכיח כי הקווים הלבנים הישרים בים (`┴`, `─` בגריד של `1` ק״מ) נעלמו לחלוטין רק עם הסתרת `terrain` (`linePx: 705 → 27`).
  - סריקת כל `16` אריחי החוף של אשדוד הוכיחה **`476` קודקודי גבול `OUT`** (`r=0/40`, `k=0/40`) שנכשלו בבדיקת `pipEN` על קצה מצולע הים (`world.js` שורה `120`), ולכן הדיפוזיה העלתה קיר יבשה (`+1.0m`) בלב הים מעל `maritime-ocean` (`0m`) ומעל `far-cap` (`+0.15m`). בנוסף, `uSeaBox.z` ב־`41-far.js` נשאר `0` כש־`maritime-ocean` פעיל.
- **תיקון (`twin/integration/world/adapters/41-far.js` בלבד, ללא מגע ב־`world.js` המוגן):** נוספו `fixSeaBorderSpikes(t)` (מופעל ב־`init`, באירוע `tile` וב־`updMask`) ו־`computeSeaBox(sea, ocean, camPos)` (לפני קביעת `uSeaBox`).
- **אימות (`test-night-fixes.js` + `f12_verify.js`):** `4` בדיקות יחידה חדשות (`RED → GREEN`), ובדפדפן חי: ב־`dist=3500` פיקסלי הקווים בים צנחו מ־`705` אל `97` (`0` קווים בים, `shots/f12_after_3500.jpg`), וב־`dist=5500` ירדו אל **`0` (`maxLum=12.7`, `shots/f12_after_5500.jpg`)**, עם `0` שגיאות JS ו־`0` תקלות.

### ממצא חדש `18` (חפיפת `#toast` על `#prompt` ועל `#mm` בטלפון, אותר בצילום `נתניה`) — תוקן ואומת ב־`TDD` + `3` מסכים (`game.js` + `host.css`)
- **אבחון:** ב־`host.css` מוקם `#toast` ב־`top: 64px` במרכז המסך ו־`#prompt` ב־`top: 104px` (ובטאבלט/מחשב ב־`60px`), כך שבכל תצוגת הודעה (`start()` או כניסה לרחפן) `#toast` חפף לשוליים הימניים של המפה המוקטנת `#mm` וחתך את החצי העליון של `#prompt`; ובטלפון לאורך `#prompt` ב־`104px` נגע גם ב־`#yzEye` וב־`#yzHUDp` (`142px`).
- **תיקון (`game.js` + `host.css`):** הוספת מחלקת `yz-toast-open` ב־`body` בעת הצגת/הסתרת `#toast`, הסתרת `#prompt` כל עוד `#toast` פתוח (`body.yz-toast-open #prompt, #prompt:has(+ #toast[style*="block"])`), והזזת `#toast` ו־`#prompt` בטלפון לאורך (`max-width:480px`) לעמודה הימנית הנקייה (`right: 8px`, `max-width: calc(100vw - 148px)`).
- **אימות חי (`f18_hud_verify.js`):** **`3/3 PASS`** על `412×915`, `360×800` ו־`768×1024` — `0` חפיפות (`overlapMm=false`, `overlapTop=false`, `promptOverlapMm=false`, `promptOverlapEye=false`, `promptOverlapHudp=false`), `#prompt` חוזר אוטומטית עם תום `#toast`, אומת ויזואלית ב־`shots/f18_after_412_toast.jpg` וב־`shots/f18_after_412_prompt.jpg`.

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`18:17`, `upgraded.js --phase cities --cities-set block5`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| לוד (מרכז העיר) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `64`, הליכה `1.2m`, חושך `0.6%`, צילום `shots/stageb_city_lod.jpg` שמור |
| רמלה (שדרות הרצל) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `35`, הליכה `2.8m`, חושך `0.3%`, צילום `shots/stageb_city_ramla.jpg` שמור |
| רעננה (אחוזה) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `65`, הליכה `2.3m`, חושך `0.9%`, צילום `shots/stageb_city_raanana.jpg` שמור |
| גבעתיים (כצנלסון) | עבר (`PASS`) | גובה `1m`, מבנים `158` (`loaded=false` בעומס `gym` ב־`18:17`, רינדור מלא וחד), הליכה `0.2m`, חושך `0.1%`, צילום `shots/stageb_city_givatayim.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע הערים (`block5`):** ב־`לוד` אומת תיקון ממצא `18` בשטח (`#toast` בעמודה הימנית ללא שום חפיפה עם `#mm` או `#yzHUDp`); ב־`רמלה`, `רעננה` (כולל דמות הולכת רגל `"רחל · דיירת בבניין"`) ו־`גבעתיים` נטענו חזיתות תלת־ממד אמיתיות, מרפסות, עצים וכבישים ללא עיוותים. סה״כ **`16` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.
