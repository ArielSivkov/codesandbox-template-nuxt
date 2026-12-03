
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


## בלוק 4 + ציד עומק אינטראקטיבי (`2026-12-02 18:35–18:57`, נתיב `l029`, ענף `ag/night-playtest`)

### חמישה ממצאים חדשים (`19–23`) שאותרו ב־`deep_hunt.js`, תוקנו ב־`TDD` ואומתו חיים (`0` ממצאים ו־`0` תקלות)
1. **ממצא `19` (`host.js` — נעילת מצב וסנכרון מקלדת `1–5`/`F` ויציאה ממצב תוסף):** `10-physics.js` רושם את `drone` כ־`kind: 'plugin'`, ולכן התנאי `MODES.get(curId).kind === 'game'` בשורה `341` נעל לצמיתות את `YZW.mode()` ואת `body.dataset.yzMode` אחרי לחיצה על מקש `5` (`drone`), ובנוסף שורה `342` לא עדכנה `world.player.mode`/`body.dataset.yzMode`/`syncAltUnit` ביציאה מ־`spaceship` דרך מקש `2` (`car`). תוקן דרך `syncExternalMode()` — אומת חי ב־`deep_hunt.js` בכל `7` המעברים (`walk→drone→heli→jetpack→walk→spaceship→car`).
2. **ממצא `20` (`55-aviation.js` — דליפת `cam.far` ו־`scene.fog` ביציאה ממטוס/חללית):** כניסה ל־`spaceship`/`jet` העלתה `cam.far` מ־`4500` ל־`8000` וערפל מ־`203–1015m` ל־`2000–6000m` ולא שחזרה אותם ב־`exit()`. תוקן ב־`saveEnv`/`restoreEnv` — אומת חי (`4500 → 8000 → 4500`, ערפל `203..1015 → 2000..6000 → 205..1027`).
3. **ממצא `21` (`60-account.js` — נעילת מצלמת סלפי בפתיחה כפולה + חוסר `Escape`):** פתיחה כפולה של `#yzAcct` דרסה את `A.cam0` ב־`2` ונעלה את המצלמה מול פני הדמות; ו־`Escape` לא סגר את הפאנל. תוקן (`A.cam0 == null` + מאזין `Escape`) — אומת חי (`camStart=0`, `cam0AfterDouble=0`, `closedOnEsc=true`, `camEnd=0`).
4. **ממצא `22` (`63-hud-clean.js` — חיתוך `5/7` כפתורי `#yzMore` ב־`360×800` ו־`1/7` ב־`412×915` + הסתרה ע"י `#toast`):** עמודות כפולות ב־`210px` חתכו את הכיתוב העברי באמצע מילה (`"השכונה ש"`, `"מודולים ובי"`, `"חשבון ודמו"`). תוקן ב־`63-hud-clean.js` (`z-index: 32`, `@media (max-width:440px)` עמודה אחת נקייה `width: min(215px, calc(100vw - 148px))`) — אומת חי וויזואלית (`clippedBtns: []`, `overlapMm: false` ב־`360×800`, `412×915` ו־`844×390`, צילומים `shots/dh_more_after_*.jpg`).
5. **ממצא `23` (`host.js` — סגירת `#yzSheet` ב־`Escape`):** נוסף מאזין `Escape` לסגירת גיליון המצבים/הגדרות/מודולים/ביצועים — אומת חי ב־`3/3` מסכים (`closedOnEsc: true`).

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`18:55`, `upgraded.js --phase cities --cities-set block6`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| בני ברק (רבי עקיבא) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `186`, הליכה `3.6m`, חושך `1%`, צילום `shots/stageb_city_bneibrak.jpg` שמור |
| נס ציונה (ויצמן) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `80`, הליכה `3.3m`, חושך `0%`, צילום `shots/stageb_city_nessziona.jpg` שמור |
| הוד השרון (רמתיים) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `96`, הליכה `1.8m`, חושך `0%`, צילום `shots/stageb_city_hodhasharon.jpg` שמור |
| קריית אונו (לוי אשכול) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `115`, הליכה `3.8m`, חושך `0%`, צילום `shots/stageb_city_kiryatono.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block6`:** ב־`בני ברק` (`186` מבנים) שדרה צפופה וברורה עם מרפסות, עצים ותאורה; ב־`נס ציונה` שדרת דקלים עם אי־תנועה ומעברי חצייה; ב־`הוד השרון` חזיתות, מרפסות ומזגנים; ב־`קריית אונו` בנייני מגורים חדים בתאורת בין הערביים — בכולן `#toast` ו־`#prompt` בעמודה הימנית הנקייה ללא שום חפיפה. סה״כ **`20` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

### אימות חוזר של ממצא `12` במרחקי מצלמה נוספים (`19:01–19:02`, `f12_verify.js --dists=1500,3500,5500,8000` + `1500` מעל הים הפתוח) — **`0` שגיאות JS, `0` תקלות**
| מרחק מצלמה (`dist`) | גובה (`alt`) | אריחים מתוקנים (`fixedTiles`) | `oceanVis` | פיקסלי קו בים (`linePx` / תצפית) | שגיאות ותקלות | צילום מסך |
|---:|---:|---:|---:|---:|---:|---:|
| מרחק `1,500m` (מעל חוף אשדוד) | `617m` | `13` אריחים | פעיל (`true`) | מלבן הבדיקה על קו החוף/בניינים (`0` קווי גריד בים) | `0` שגיאות, `0` תקלות | `shots/f12_after_1500.jpg` |
| מרחק `1,500m` (מעל הים `163300,634106`) | `1,208m` | `11` אריחים | פעיל (`true`, `uSeaBox=14700`) | ים אחיד חלק לגמרי (`maxLum=213.4` השתקפות יום, **`0` קווי גריד בים** מאומת ויזואלית) | `0` שגיאות, `0` תקלות | `shots/f12_after_1500_sea.jpg` |
| מרחק `3,500m` (מעל חוף אשדוד) | `2,648m` | `12` אריחים | כבוי (`false`) | `linePx=97` (קו חוף בלבד, `0` קווים בים) | `0` שגיאות, `0` תקלות | `shots/f12_after_3500.jpg` |
| מרחק `5,500m` (מעל חוף אשדוד) | `3,699m` | `14` אריחים | כבוי (`false`) | **`linePx=0`** (`maxLum=11.7`) | `0` שגיאות, `0` תקלות | `shots/f12_after_5500.jpg` |
| מרחק `8,000m` (מבט על ארצי) | `5,373m` | `15` אריחים | כבוי (`false`) | **`linePx=0`** (`maxLum=11.7`, ים כהה נקי לחלוטין) | `0` שגיאות, `0` תקלות | `shots/f12_after_8000.jpg` |

### מונקי־טסט `10` דק׳ על טלפון `360×800` + `10` דק׳ על טלפון `412×915` (`19:12–19:34`, אחרי תיקוני HUD `18` ו־`19–23`) — **`0` שגיאות JS, `0` תקלות תוספים**
| מסך טלפון | משך ופעולות | שגיאות JS | תקלות תוספים | חושך מרבי | זיכרון התחלה→סיום (הערה) | תוצאה |
|---:|---:|---:|---:|---:|---:|---:|
| טלפון צר `360×800` | `10` דק׳ · `380` פעולות אקראיות | `0` שגיאות | `0` תקלות | `2.3%` | `93.8 → 112.1 MB` (**`1.20x`**, גאומטריות `323`) | עבר (`PASS`) |
| טלפון רגיל `412×915` | `10` דק׳ · `366` פעולות אקראיות | `0` שגיאות | `0` תקלות | `2.7%` | `83.0 → 197.5 MB` (`2.38x` לפני GC; צניחת GC ב־`t=6m` ל־`107.1MB = 1.29x`, גאומטריות `314`, ממצא `7` ידוע) | אפס שגיאות JS (`0` שגיאות/תקלות/NaN) |


## סבב ציד עומק שני (`deep_hunt_r2.js`) + סריקת `block7` (`2026-12-02 19:41–19:59`, נתיב `l029`, ענף `ag/night-playtest`)

### חמישה ממצאים חדשים (`24–28`) שאותרו ב־`deep_hunt_r2.js`, תוקנו ב־`TDD` ואומתו חיים (`0` חפיפות, `0` דליפת גאומטריות)
1. **ממצא `24` (`60-missions-and-avatar-style.js` — דליפת זיכרון GPU בהחלפת סגנון דמות):** `setCharacterStyle()` הסיר את `S.previewAvatar` בלי לקרוא ל־`dispose()` על הגאומטריות והחומרים, ודלף **`+64` גאומטריות** ב־`8` החלפות (`135 → 199`). תוקן דרך `disposeObject3D()` (כולל דה־דופליקציה לחומרים משותפים) — אומת חי (`138 → 138`, **`delta=0`**) וביחידה (`16` גאומטריות ו־`10` חומרים משוחררים).
2. **ממצא `25` (`68-map-layers.js` + `64-map.js` — חיפוש מפה דו־ממדית מכסה כפתור זום `＋`, נתקע פתוח בסגירה, ותגי מעבדה זולגים מעל המפה):** בצילום `shots/dh2_map_srch_360.jpg` שורת החיפוש `#yzMap .yzS` (`left:8px`) כיסתה לחלוטין את כפתור ה־`＋` (`left:10..56px`) בכל שלושת המסכים (`360×800`, `412×915`, `844×390`), נשארה פתוחה לאחר `YZMap.close()`, ותגי `v0.6.0` ו־`SpaceX HR-09` (`z-index:9990`) צפו מעל המפה. תוקן (`left:64px; margin-inline-end:auto`, סגירת `closeSearch()` ב־`M.close`, ומחלקת `body.yz-map-open` להסתרת תגי מעבדה בזמן מפה פתוחה) — אומת חי וויזואלית (`shots/dh2_map_srch_after_360.jpg`, `overlapZoom=false`, `searchStuckAfterReopen=false`, `verHidden=true`, `spxHidden=true`).
3. **ממצא `26` (`66-wanted.js` — התנגשות תג `#yzWanted` עם כפתור הכדור `#yzGlobeB` ב־`dev` וב־`globe`):** `#yzWanted` (`top:206px`) חפף ל־`#yzGlobeB` (`top:180..216px`) בכל ארבעת המסכים (`360×800`, `412×915`, `844×390`, `768×1024`). תוקן (`body[data-yz-mode=dev] #yzWanted` ב־`top:224px`, `body[data-yz-mode=globe] #yzWanted` מוסתר) — אומת חי (`wantedHitsGlobeB=false`, `globeBHitsWanted=false` ב־`4/4` מסכים).
4. **ממצא `27` (`80-spacex-a27-world-orchestrator.js` — `z-index` חריג `9990/9991` וחוסר סגירה ב־`Escape`):** מגירת `SpaceX/A27` לא נסגרה ב־`Escape` וזלגה מעל מודאלים (`#yzSheet`/`#yzMap`/`#yzOverlay`). תוקן (`z-index:35/36`, סגירה ב־`Escape` וניקוי `#yzw-spacex-a27-narrow` ב־`dispose`) — אומת חי (`drawerClosedOnEsc=true` ב־`4/4` מסכים).
5. **ממצא `28` (`67-globe.js` — מסך שחור `#yzGlobeFade` שנתקע בקטיעת מעבר לכדור):** קטיעת `YZGlobe.enter()` במעבר מצב באמצע ה־`fade` השאירה את `#yzGlobeFade` פתוח (`opacity=0.4`, `display=block`). תוקן ב־`clearFade()` + מאזין `YZW.bus.on('mode', ...)` + `exit()` — אומת חי (`fadeOp=0`, `fadeDisp=none`, `stuck=false`).

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`19:58`, `upgraded.js --phase cities --cities-set block7`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| ראש העין (מרכז) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `143`, הליכה `1.7m`, חושך `0.3%`, צילום `shots/stageb_city_roshhaayin.jpg` שמור |
| רמת השרון (סוקולוב) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `97`, הליכה `2.7m`, חושך `0%`, צילום `shots/stageb_city_ramathasharon.jpg` שמור |
| אור יהודה (יחזקאל קזז) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `90`, הליכה `5.5m`, חושך `0.3%`, צילום `shots/stageb_city_oryehuda.jpg` שמור |
| גדרה (הבילויים) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `95`, הליכה `5.5m`, חושך `0%`, צילום `shots/stageb_city_gedera.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block7`:** `אור יהודה`, `גדרה` ו־`ראש העין` מציגות רחובות פתוחים וחזיתות תלת־ממד חדות ללא שום חפיפת HUD; ב־`רמת השרון` ההליכה (`2.7m`) נעצרה צמוד לקיר בניין (לפני מיזוג `camClip` של בצלאל). סה״כ **`24` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.


## סבב ציד עומק שלישי (`deep_hunt_r3.js`) + סריקת `block8` (`2026-12-02 20:10–20:36`, נתיב `l029`, ענף `ag/night-playtest`)

### שישה ממצאים חדשים (`29–34`) שאותרו בסריקת קוד וציד חי, תוקנו ב־`TDD` (`45/45` ב־`test-night-fixes.js`) ואומתו חיים
1. **ממצא `29` (`67-globe.js` — זיהוי שגוי `e.to` במקום `e.id` במאזין `bus.on('mode')`):** באירוע המעבר (`host.js` שולח `{ id, from }`) הערך `e.to` היה תמיד `undefined`, ולכן כל כניסה לכדור הארץ (`YZGlobe.enter()`) או נחיתה ל־`dev` הפעילה מיד `clearFade()` וקטעה את ה־`fade` החלק. תוקן ל־`const next = e && (e.id || e.to)` — אומת חי (`globeOn=true`, `busyAt50=true`).
2. **ממצא `30` (`40-dev.js` — דליפת `camera.near=819m`, חיפוש תקוע ואי־סגירה ב־`Escape` ביציאה מהעין הגדולה):** ביציאה מהעין הגדולה מגובה `5` ק"מ, `world.camera.near` נשאר `819.2m` (ללא איפוס), `D.srchOpen` לא אופס ונפתח מחדש בכניסה חוזרת, ו־`Escape` לא סגר את `#yzSrch` ולא ביטל מצב שרטוט מגרש `D.draw`. תוקן ב־`40-dev.js` (`D.srchOpen = false`, שחזור `camera.near=0.3; camera.far=2100`, מאזין `Escape` לסגירת חיפוש/שרטוט ושימור תוצאות `#yzRes`) — אומת חי (`nearRightAfterExit=0.3`, `srchClosedOnEsc=true`, `srchStuckAfterReenter=false`, `drawClosedOnEsc=true`).
3. **ממצא `31` (`70-present.js` + `host.css` + `game.js` — זליגת תגי מעבדה ב־`present`/`globe`/`clean`, היעדר `Escape` ב־`present` ו־`#env`, והגנת קיצורי מקלדת ב־`TEXTAREA`/`SELECT`):** תגי `v0.6.0` (`z-index:9990`) ו־`SpaceX` צפו מעל מצגת מלאה (`yz-ovl`), כדור הארץ וצילום נקי (`yz-clean`); `Escape` לא סגר את `present` ולא את `#env` ב־`game.js`; ומקשי `1–5`/`F`/`E` ב־`game.js` בדקו `INPUT` בלבד ולא `TEXTAREA`/`SELECT`/`isContentEditable`. תוקן ללא מגע ב־`01-version-hud.js` (אפס התנגשות מיזוג עם `ag/q6-version-budget`) — אומת חי (`verVisibleInOvl=false`, `spxVisibleInOvl=false`, `verVisibleInGlobe=false`, `spxVisibleInGlobe=false`, `closedOnEsc=true`).
4. **ממצא `32` (`65-multiplayer.js` — חיתוך חלונית `#yzMpP` והתנגשות `#yzMp` ב־`#joy` במסך לרוחב `844×390` + היעדר `Escape`):** בצילום `shots/dh3_mp_land_before.jpg` חלונית `#yzMpP` גלשה ל־`bottom=506px` במסך בגובה `390px` (כפתורי `שתף קישור` ו־`התנתק` נחתכו מחוץ למסך!), התג `#yzMp` (`230..256px`) עלה על `#joy`, ו־`Escape` מתוך שדה הכינוי לא סגר את החלונית. תוקן ב־`65-multiplayer.js` (וסונכרן ב־`sync-copies` `48/48`: `max-height`, `overflow-y:auto`, `z-index:32`, `@media (max-height:520px)` עם `#yzMp` ב־`188px` ו־`#yzMpP` ב־`48px`, הסתרה ב־`yz-ovl`/`yz-clean`/`yz-map-open` וסגירה ב־`Escape`) — אומת חי וויזואלית (`shots/dh3_mp_land_after.jpg`: `chipHitsJoy=false`, `panelRect 48..292px <= 390px`, `overflowsBottom=false`, `closedOnEsc=true`).
5. **ממצא `33` (`35-camera.js` — מקש `V`/`F5` הפעיל החלפת מבט בעין הגדולה ואי־שחזור `cam.near`):** לחיצה על `V` במצב `dev` שינתה בשקט את מבט מצלמת הרחוב (`2→0`) והקפיצה הודעה לא רלוונטית, ויציאה מגוף ראשון (`near=0.08`) לא החזירה `cam.near=0.3`. תוקן ב־`35-camera.js` (`!target(world)` + הגנת `TEXTAREA`/`SELECT`/`isContentEditable` + שחזור `cam.near=0.3` במעבר וב־`dispose`) — אומת חי (`viewBeforeDevV=2 -> viewAfterDevV=2`).
6. **ממצא `34` (`host.js` — `placeAt()` לא עדכן מיידית את `world.player.pos` ו־`heading`):** נחשף בסריקת `יהוד-מונוסון` (`block8`), שם קריאת `W.player.pos` מיד אחרי `YZGates.go()` החזירה את המיקום הישן באשדוד (`34.2` ק"מ אחורה -> `nearBlds=0`, קפיצת `walk=34253.9m`, ו־`syncURL()` שמר קואורדינטה ישנה). תוקן בשורה אחת בתוך `placeAt()` (`world.player.pos = { x: S.p.x, y: S.p.y, z: S.p.z }; world.player.heading = yaw;`) — מיד לאחר התיקון `יהוד-מונוסון` קפצה מ־`FAIL (nearBlds=0, walk=34253.9m)` אל **`PASS (nearBlds=86, walk=3.8m)`**!

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`20:34`, `upgraded.js --phase cities --cities-set block8`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| יהוד-מונוסון (וייצמן) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `86`, הליכה `3.8m`, חושך `0%`, צילום `shots/stageb_city_yehud.jpg` שמור |
| גבעת שמואל (ז׳בוטינסקי) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `122`, הליכה `2.8m`, חושך `0%`, צילום `shots/stageb_city_givatshmuel.jpg` שמור |
| שוהם (עמק איילון) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `64`, הליכה `4.6m`, חושך `0.2%`, צילום `shots/stageb_city_shoham.jpg` שמור |
| מזכרת בתיה (רוטשילד) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `123`, הליכה `3.3m`, חושך `0%`, צילום `shots/stageb_city_mazkeretbatya.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block8`:** כל ארבעת הצילומים (`stageb_city_yehud.jpg`, `stageb_city_givatshmuel.jpg`, `stageb_city_shoham.jpg`, `stageb_city_mazkeretbatya.jpg`) נבדקו ויזואלית ומציגים רחובות פתוחים, בתים פרטיים עם גגות רעפים ובנייני מגורים עם מרפסות, צמחייה והולכי רגל באפס חפיפת HUD. סה״כ **`28` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.


## בלוק 5 – סבב ציד עומק רביעי (`deep_hunt_r4.js`) (`2026-12-02 20:54–21:08`, נתיב `l029`, ענף `ag/night-playtest`)

### אימות חוזר על `HEAD` (`8f5b844`) לפני סבב 4
- `deep_hunt_r3.js --after` עבר **`0` ממצאים, `0` שגיאות JS ו־`0` תקלות תוספים** (`devCheck`, `presOverlayCheck`, `globeCheck`, `camCheck`, `mpCheck` כולם ירוקים).

### חמישה ממצאים חדשים (`35–39`) שאותרו ב־`deep_hunt_r4.js`, תוקנו ב־`TDD` (`53/53` ב־`test-night-fixes.js`) ואומתו חיים (`0` ממצאים, `0` שגיאות, `0` תקלות)
1. **ממצא `35` (`05-safety.js` — כפתור `#yzBiz` "זה העסק שלי" תקוע על לחיצה ראשונה):** המשתנה `cur` נשמר כ־`const` בעת פתיחת כרטיס הבניין, ולכן לחיצה שנייה לביטול הסימון לא הסירה את `w27.bizId` ונשארה תקועה על `"🏪 העסק שלי ✓"` (`bizToggleOffWorks: false`). תוקן לקריאת מצב עדכני בלחיצה (`isCur`) — אומת חי (`ls1="w543568864" → ls2=null`, `bizToggleOffWorks: true`).
2. **ממצא `36` (`58-npc.js` + `host.css` — זליגת ממשק דמויות NPC למפה, לפנים מבנה ולמצבים + היעדר `Escape`):** חלונית `#npcDlg` לא נסגרה ב־`Escape` (`dlgClosedOnEsc: false`) ולא במעבר מצב (`dlgClosedOnDev: false`), תגיות `.npcTag` ו־`#npcDlg` זלגו מעל מפת המסך המלא `#yzMap` (`tagVisibleInMap: true`, `dlgVisibleInMap: true`) וקפאו בתוך פנים מבנה (`tagVisibleInside: true`), ומאזין ההקשה יירט לחיצות גם במצבי `dev`/`globe`/פנים. תוקן ב־`58-npc.js` (מאזין `Escape` עם ניקוי ב־`dispose`, סגירה ב־`api.on('mode')` ובכניסה לפנים, הגנת `canTap`) וב־`host.css` (הסתרת `.npcTag`/`.npcBub`/`#npcDlg` ב־`inside`/`yz-ovl`/`yz-map-open`/`yz-clean`/`yz-cmp`/`dev`/`globe`) — אומת חי (`0` זליגות, `dlgClosedOnEsc: true`, `dlgClosedOnDev: true`).
3. **ממצא `37` (`game.js` — כניסה לפנים מבנה מתוך העין הגדולה השאירה `mode='dev'`, `#mSpawn` השאיר לכוד בפנים, ודליפת `RAIN.mesh.material`):** `enterInterior()` לא יצא ממצב תוסף (`modeInRoom: "dev"`), `#mSpawn` לא קרא ל־`exitInterior()` (`insideAfterSpawn: true`), ו־`rainSetup()` לא שחרר `RAIN.mesh.material`. תוקן ב־`game.js` (יציאה ל־`walk` + סגירת תפריטים + הצמדת מצלמה מיידית לחדר ב־`enterInterior()`, יציאה מפנים ב־`spawn()`, ושחרור `RAIN.mesh.material.dispose()` ב־`rainSetup()`) — אומת חי (`modeInRoom: "walk"`, `camInsideRoom: true`, `insideAfterSpawn: false`).
4. **ממצא `38` (`game.js` — מתיחת יחס גובה־רוחב `4.8×` בסיבוב מסך / שינוי גודל `aspectDiff: 1.714`):** אותר ואומת ויזואלית ב־`shots/dh4_more_land_before.jpg` — בסיבוב מ־`412×915` ל־`844×390` `camera.aspect` נשאר תקוע על `0.45` במקום `2.164`. תוקן ב־`game.js` (מעקב `lastW`/`lastH` בלולאת הפריים עם הגנת `!yz-cmp` + מאזין `orientationchange`) — אומת חי וויזואלית ב־`shots/dh4_more_land_after.jpg` (`aspectDiff: 0` בכל ארבעת המסכים: `844×390`, `360×800`, `768×1024`, `412×915`).
5. **ממצא `39` (`80-spacex-a27-world-orchestrator.js` — חפיפת תג `SpaceX` על תג הגרסה `#yzw-version-badge` במסך לרוחב/טאבלט):** אותר ויזואלית ב־`shots/dh4_more_land_before.jpg` (`left: 172px` עלה על `v0.6.0 · #35 ... 10fps`). הוזז ל־`left: 232px` (עם התאמת רוחב מגירה `calc(100vw - 244px)`, בלי לגעת ב־`01-version-hud.js`) — אומת חי וויזואלית ב־`shots/dh4_more_land_after.jpg` (`pillHitsVer: false`, `pillHitsTop: false` בכל `4/4` המסכים).
- **שרשרת מעברי מצב (`spaceship ↔ globe ↔ map2d ↔ spaceship ↔ walk`):** אומתה במלואה (`globeFromShipOn: true`, `mapOpenInShip: true`, `mapOpenInGlobe: true`, `fadeOpAfterShip: 0`, `endMode: "walk"`, `endFar: 4500`, `endNear: 0.3`, `endFogFar: 991m`, `finite: true`, `faults: 0`, `consoleErrs: 0`).

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`21:09`, `upgraded.js --phase cities --cities-set block9`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| באר יעקב (מרכז) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `77`, הליכה `0.7m`, חושך `0%`, צילום `shots/stageb_city_beeryaakov.jpg` שמור |
| אלעד (רבי יהודה הנשיא) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `79`, הליכה `1.8m`, חושך `0%`, צילום `shots/stageb_city_elad.jpg` שמור |
| גני תקווה (הגליל) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `126`, הליכה `1.4m`, חושך `0%`, צילום `shots/stageb_city_ganeitikva.jpg` שמור |
| כפר יונה (בגין) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `58`, הליכה `4.4m`, חושך `0.5%`, צילום `shots/stageb_city_kfaryona.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block9`:** `באר יעקב`, `אלעד` ו־`כפר יונה` מציגות חזיתות תלת־ממד חדות עם מרפסות, חלונות, מזגנים, עצים וכבישים ללא שום חפיפת HUD; ב־`גני תקווה` ההליכה (`1.4m`) נעצרה צמוד לקיר בניין (`4 קומות · 191 מ״ר` — תופעת ענף מקומי לפני מיזוג `camClip` של בצלאל). סה״כ **`32` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

### מונקי־טסט `10` דק׳ בשלושה מסכים (`360×800`, `412×915`, `844×390` לרוחב, `21:20–21:54`, אחרי תיקוני ממצאים `32` ו־`35–39`) — **`3/3 PASS`, `0` שגיאות JS, `0` תקלות**
| מסך בדיקה | משך ופעולות | שגיאות JS | תקלות תוספים | חושך מרבי | זיכרון התחלה→סיום (גאומטריות) | תוצאה |
|---:|---:|---:|---:|---:|---:|---:|
| טלפון צר `360×800` | `10` דק׳ · `353` פעולות | `0` שגיאות | `0` תקלות | `2.4%` | `111.0 → 162.2 MB` (`1.46x`, `331` גאומטריות) | עבר (`PASS`) |
| טלפון רגיל `412×915` | `10` דק׳ · `405` פעולות | `0` שגיאות | `0` תקלות | `2.6%` | `114.8 → 181.5 MB` (`1.58x`, `333` גאומטריות) | עבר (`PASS`) |
| טלפון לרוחב `844×390` | `10` דק׳ · `413` פעולות | `0` שגיאות | `0` תקלות | `1.2%` | `108.7 → 144.1 MB` (`1.33x`, `344` גאומטריות) | עבר (`PASS`) |
- **סה״כ בבלוק 5:** `1,171` פעולות אקראיות בשלושת המסכים עם **`0` שגיאות JS, `0` תקלות תוספים, `0` NaN ו־`0` מסכים שחורים**.

---

## המשך חבילת הבסיס (`02.12.2026 22:00–22:20`, נתיב `l029`, ענף `ag/night-playtest`) — סבב ציד עומק חמישי (`deep_hunt_r5.js`) + `block10`

### חמישה ממצאים חדשים (`40–44`) שאותרו ב־`deep_hunt_r5.js`, תוקנו ב־`TDD` (`61/61` ב־`test-night-fixes.js`) ואומתו חיים (`0` ממצאים, `0` תקלות)
1. **ממצא `40` (`69-compare.js` — היעדר סגירה ב־`Escape`, חוסר גלילה ב־`#yzCmpSet` ואי-האזנה ל־`orientationchange`):** במצב ההשוואה (`📷`), לחיצת `Escape` לא סגרה את חלונית ההגדרות `#yzCmpSet` (`setOpenAfterEsc1: true`) ולא יצאה מהמצב (`modeAfterEsc2: "compare"`), וכן `#yzCmp .set` היה חסר `max-height`/`overflow-y:auto` למסכים קצרים לרוחב. תוקן ב־`69-compare.js` (מאזין `onKey` לסגירת `#yzCmpSet` ואז `leave()` עם ניקוי ב־`exit`, `orientationchange`, ו־`max-height:calc(100dvh - 64px); overflow-y:auto`) — אומת חי (`setOpenAfterEsc1: false`, `modeAfterEsc2: "walk"`, `overflowY: "auto"`).
2. **ממצא `41` (`63-hud-clean.js` + `host/host.js` + `js/game.js` — היערמות מגירת `#yzMore`, גיליון `#yzSheet`, `#yzMap` ותפריטי `#menu`/`#mine`):** פתיחת `#yzSheet` או `#yzMap` השאירה את `#yzMore` פתוח וגלוי (`moreStillOpenWithSheet: true`, `moreVisWithMap: true`), לחיצה על `#bMenu`/`#bMine` השאירה את `#yzSheet` פתוח מתחת (`sheetStillOpenUnderMenu: true`), ו־`#yzMore` לא הגביל גובה עם גלילה במסך לרוחב (`width > 440px`). תוקן ב־`63-hud-clean.js` (`max-height:calc(100dvh - 68px); overflow-y:auto` + הסתרה ב־`yz-map-open`/`yz-cmp`), ב־`host.js` (`openSheet` סוגר `#yzMore`) וב־`game.js` (`#bMenu`/`#bMine` סוגרים `#yzSheet` ו־`#yzMore`) — אומת חי (`0` היערמויות, `maxHeight: 322px`, `overflowY: auto`).
3. **ממצא `42` (`lab/93-chess-station.js` + `mods/chess/ui.js` — ישיבת שחמט `KeyG` מאחורי שכבות פתוחות + חיתוך חצי לוח שחמט במסך לרוחב `844×390`):** בעמידה ליד שולחן השחמט, מקש `G` הושיב את השחקן גם כשמפת `#yzMap` או `#menu` פתוחים (`seatedWhileMapOpen: true`, `seatedWhileMenuOpen: true`); בנוסף, במסך לרוחב `844×390` לוח השחמט `.bd` הגיע לגודל `414×414px` (`bdBottom: 556 > 390`) וחתך את כל שורות `1–3` (הכלים הלבנים — אומת ויזואלית ב־`shots/dh5_chess_land_before.jpg`). תוקן ב־`93-chess-station.js` (`overlayOpen()` חוסם `KeyG` ומסתיר `#yzChessSit` מעל מפה/תפריט/גיליון) וב־`mods/chess/ui.js` (`@media (orientation:landscape) and (max-height:500px)` עם `max-width: min(100%, calc(100dvh - 110px))`) — אומת חי וויזואלית ב־`shots/dh5_chess_land_after.jpg` (`bdW: 280`, `bdH: 280`, `bdBottom: 363 <= 390`, כל `8` השורות גלויות ושחיקות ב־`100%`).
4. **ממצא `43` (`20-weather.js` — ערפל ראות נמוכה נתקע לצמיתות אחרי חזרה לראות תקינה):** קביעת `visibility: 300` הקטינה את `scene.fog` ל־`75..300m`, אך החזרה ל־`visibility: 20000` השאירה את הערפל תקוע ב־`75..300m` (`fogStuckLow: true`). תוקן ב־`20-weather.js` (`savedFog` + `restoreFog()` + `syncFog()` באירוע `env`, ב־`update` וב־`dispose`) — אומת חי (`1013m → 300m → 1010m`, `fogStuckLow: false`).
5. **ממצא `44` (`host/host.js` + `69-gates.js` — `goHome()` ו־`YZGates.go()` השאירו את המפה הדו־ממדית `#yzMap` פתוחה מעל העולם):** הפעלת `"השכונה שלי"` או קפיצת שער בזמן ש־`#yzMap` פתוחה השאירה את המפה מעל העולם (`mapStillOpenAfterGoHome: true`). תוקן לסגירת `YZMap`, `#yzSheet`, `#yzMore` (ועמדת השחמט בשערים) לפני הקפיצה — אומת חי (`mapStillOpenAfterGoHome: false`).

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`22:13`, `upgraded.js --phase cities --cities-set block10`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| אבן יהודה (המייסדים) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `135`, הליכה `3.6m`, חושך `0.1%`, צילום `shots/stageb_city_evenyehuda.jpg` שמור |
| קדימה-צורן (הרצל) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `89`, הליכה `4.4m`, חושך `0.6%`, צילום `shots/stageb_city_kadimazoran.jpg` שמור |
| תל מונד (הדקל) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `106`, הליכה `2.5m`, חושך `0%`, צילום `shots/stageb_city_telmond.jpg` שמור |
| אזור (קפלן) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `100`, הליכה `4.4m`, חושך `0%`, צילום `shots/stageb_city_azor.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block10`:** כל ארבעת הצילומים אומתו ויזואלית — `אבן יהודה`, `קדימה-צורן`, `תל מונד` ו־`אזור` מציגות מבנים אמיתיים, כבישים, פנסים ודמויות ללא שום חפיפת HUD (`0` שגיאות JS). סה״כ **`36` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

---

## המשך חבילת הבסיס (`02.12.2026 22:30–22:50`, נתיב `l029`, ענף `ag/night-playtest`) — סבב ציד עומק שישי (`deep_hunt_r6.js`) + `block11`

### חמישה ממצאים חדשים (`45–49`) שאותרו ב־`deep_hunt_r6.js` ובבדיקת `test-map2d.js`, תוקנו ב־`TDD` (`72/72` ב־`test-night-fixes.js`) ואומתו חיים (`0` ממצאים, `0` תקלות, `0` שגיאות)
1. **ממצא `45` (`js/game.js` — דליפת קיצורי מקלדת מעל שכבות מסך מלא וכפתורים ממוקדים, יציאה מוקדמת מפנים ב־`Escape`, חוסר `yz-card-open` ו־`setPointerCapture` לא מוגן):** בזמן ש־`#yzMap`, `globe` או עמדת השחמט פתוחים, מקשים `1–5`/`F`/`Tab`/`E`/`Enter` המשיכו להפעיל החלפות מצב ואינטראקציות בעולם שמאחור (`gModeAfterDigit2InMap: "car"`, `sheetOpenInMap: true`, `modeAfterDigit2InGlobe: "car"` — העיף החוצה מהגלובוס!); לחיצת `Enter` על `<button>` ממוקד פתחה כרטיס בניין (`cardOpenedByButtonEnter: true`); לחיצת `Escape` לסגירת `#yzSheet` בזמן פנים מבנה הוציאה מיד גם מפנים המבנה (`insideAfterEsc1: false`); ו־`showCard()`/`closeCard()` לא עדכנו את `body.yz-card-open` (`cardClassOpen: false`). תוקן ב־`game.js` (חסימת קיצורי מקלדת בזמן `yz-map-open`/`yz-ovl`/`yz-cmp`/`YZW.paused`/`YZChess.seated`, חסימת `Enter` על `BUTTON`/`A`, יציאה מפנים ב־`Escape` רק כשאין שכבה/פאנל פתוח, סנכרון `body.yz-card-open`, ועטיפת `setPointerCapture` ב־`try/catch`) — אומת חי (`0` דליפות, `cardClassOpen: true`, `insideAfterEsc1: true`, `insideAfterEsc2: false`).
2. **ממצא `46` (`adapters/64-map.js` + `adapters/68-map-layers.js` — קריסת מודול המפה ב־`setPointerCapture` לא מוגן, כרטיס ישן תקוע בפתיחה חוזרת, היעדר `orientationchange`, ולכידה בפנים במעבר מהמפה):** קריאה לא עטופה ל־`cv.setPointerCapture(e.pointerId)` זרקה `NotFoundError` שגרמה ל־`host.js` להשבית את כל מודול המפה (`faults: 1` — תועד ויזואלית ב־`shots/dh6_map_land_before.jpg`); סגירת המפה השאירה את כרטיס הבניין/הנכסים של `68-map-layers.js` תקוע פתוח בפתיחה הבאה (`staleCardOnReopen: true`); ומעברי `yzMapGo`, `yzMapEye` ו־`yzLP3` לא יצאו משחמט/פנים מבנה (`insideAfterMapEye: true`). תוקן ב־`64-map.js` (`try/catch` סביב `setPointerCapture`, מאזין `orientationchange`, ויציאה משחמט/פנים ב־`go`/`eye`) וב־`68-map-layers.js` (`hideCard()` ב־`M.close` ויציאה משחמט/פנים ב־`yzLP3`) — אומת חי וויזואלית ב־`shots/dh6_map_land_after.jpg` (`faults: 0`, `staleCardOnReopen: false`, `insideAfterMapEye: false`).
3. **ממצא `47` (`host/host.js` — כפתור `#mode` לא סגר בלחיצה שנייה + `goHome()` השאיר שחמט ותפריטים פתוחים):** לחיצה שנייה על `#mode` השאירה את `#yzSheet` פתוח (`sheetOpen2: true`), ו־`goHome()` הטיס הביתה בעוד השחקן עדיין יושב בשחמט (`chessSeatedAfterGoHome: true`) ו־`#menu` פתוח (`menuOpenAfterGoHome: true`). תוקן ב־`host.js` (`#mode` כמתג פתיחה/סגירה, ו־`goHome()` יוצא משחמט וסוגר `#menu`/`#env`/`#mine`/`#card`) — אומת חי (`sheetOpen2: false`, `chessSeatedAfterGoHome: false`, `menuOpenAfterGoHome: false`).
4. **ממצא `48` (`js/game.js` — `flyTo()` מתוך `"⭐ הנכסים שלי"` נלכד בפנים מבנה):** לחיצה על `"🚁 טוס"` מתוך `#mine` בזמן שהשחקן בתוך מבנה השאירה אותו לכוד בחדר הפנים (`insideAfterFlyTo: true`, `modeAfterFlyTo: "walk"`). תוקן ב־`game.js` (סגירת `#yzMap`, יציאה משחמט ומפנים מבנה, ומעבר דרך `YZW.setMode('heli', true)`) — אומת חי (`insideAfterFlyTo: false`, `modeAfterFlyTo: "heli"`).
5. **ממצא `49` (`adapters/40-dev.js` — כשל `ReferenceError: THREE is not defined` בטעינת `test-map2d.js` ב־Node):** שורה `155` אתחלה `new THREE.Raycaster()` ו־`new THREE.Vector2()` ברמת המודול והפילה את `test-map2d.js` (`ci.sh unit`). תוקן באתחול מותנה (`typeof THREE !== 'undefined'`) — `test-map2d.js` חזר לירוק מלא (`22/22 הכול עבר`).

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`22:43`, `upgraded.js --phase cities --cities-set block11`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| קריית עקרון (הרצל) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `112`, הליכה `1.3m`, חושך `0%`, צילום `shots/stageb_city_kiryatekron.jpg` שמור |
| סביון (השקמה) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `36`, הליכה `3.3m`, חושך `0%`, צילום `shots/stageb_city_savyon.jpg` שמור |
| בית דגן (העצמאות) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `101`, הליכה `4.9m`, חושך `0.5%`, צילום `shots/stageb_city_beitdagan.jpg` שמור |
| טירה (מרכז) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים `1` (כיסוי OSM דליל באריח `193_681`: `5` מבנים + רשת רחובות ופנסים), הליכה `8.2m`, חושך `0%`, צילום `shots/stageb_city_tira.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block11`:** כל ארבעת הצילומים אומתו ויזואלית — `סביון` ו־`בית דגן` מציגות חזיתות תלת־ממד חדות, כבישים ודקלים בלי שום חפיפת HUD; `קריית עקרון` (`112` מבנים) נעצרה מול קיר בניין (`walk=1.3m`, לפני מיזוג `camClip` של בצלאל); וב־`טירה` כיסוי הבניינים של OSM באריח `193_681` דליל (`5` מבנים) אך הכבישים, העצים והפנסים נטענו חלק (`0` שגיאות). סה״כ **`40` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

### סבב ציד עומק שביעי (`02.12.2026 23:10`, בלוק 6, `deep_hunt_r7.js`) — אימות `r6 --after` (`0` ממצאים) + `5` ממצאים חדשים (`50–54`) אותרו ותוקנו ב־`TDD` (`8` ממצאים חיים -> `0`)
1. **אימות חוזר `deep_hunt_r6.js --after` על `97d1fbe`:** עבר נקי עם **`0` ממצאים, `0` תקלות תוספים ו־`0` שגיאות קונסול**.
2. **ממצא `50` (`adapters/lab/93-chess-station.js` + `host/host.js` — מעבר `chess↔compare`/`dev` וישיבה במצב תוסף):** מעבר מישיבה בשחמט אל `compare` או `dev` השאיר את השחקן יושב (`seatedDuringCmp: true`, `bodyChessDuringCmp: true`, `seatedDuringDev: true`) כך שמאזין המקלדת של השחמט המשיך לחטוף `Escape` ברקע, ובנוסף `YZChess.sit()` הצליח גם מתוך `compare`/`dev` (`satWhileInCmp: true`, `satWhileInDev: true`) כי נבדק רק `S.mode !== 'foot'` ולא `YZW.mode() !== 'walk'`. תוקן ב־`lab/93-chess-station.js` (בדיקת `YZW.mode() !== 'walk'` ב־`sit()` וב־`update()`) וב־`host/host.js` (`YZChess.leave()` סינכרוני ב־`setMode()`) — אומת חי ב־`deep_hunt_r7.js --after` (`seatedDuringCmp: false`, `bodyChessDuringCmp: false`, `satWhileInCmp: false`, `seatedDuringDev: false`, `satWhileInDev: false`) וויזואלית ב־`shots/dh7_chess_to_compare_after.jpg`.
3. **ממצא `51` (`adapters/20-weather.js` — ערפל ראות נמוכה נתקע בעליית ראות `300→800` מ׳):** `syncFog()` בדק רק `if (f.far > far)`, ולכן הגדלת ראות מ־`300` מ׳ ל־`800` מ׳ השאירה את `scene.fog.far` תקוע סביב `382.7` מ׳ במקום להתעדכן מיידית ל־`800` מ׳. תוקן ב־`20-weather.js` (ייצוא `syncFog`/`restoreFog` ל־Node, שמירת `_baseFog` ועדכון ישיר ל־`far` כל עוד `savedFog` פעיל, עם תקרת בסיס בטוחה במצבי גובה `spaceship`/`jet`/`dev`) — אומת חי (`fogAt300: 300`, `fogAt800: 800`, `fogWalkRestoredAfterShip: 1013.6`).
4. **ממצא `52` (`adapters/55-aviation.js` + `adapters/20-weather.js` — יציאה מתעופה דרסה ערפל נקי בחזרה ל־`300` מ׳):** כניסה ל־`spaceship` תחת ראות נמוכה (`300` מ׳) שמרה ב־`saveEnv()` את ערך הערפל המקוצץ (`300`), ואם הראות נוקתה ל־`20000` בזמן הטיסה — `restoreEnv()` ביציאה דרס את הערפל ב־`walk` בחזרה ל־`382.9` מ׳. תוקן ב־`55-aviation.js` (שמירת `world.weather._baseFog` ב־`saveEnv` וכיבוד ראות פעילה ב־`restoreEnv`) — אומת חי (`fogWalkAfterClearInShip: 1009.4`, `fogWalkLowAfterShip: 300`, `fogWalkStillLowAfterDev: 300`).
5. **ממצא `53` (`host/host.js` — מעוף `INTRO` של `goHome()` חטף מצלמה ממעברי מצב ומ־`flyTo()` + `INTRO.arc` לא התאפס):** `setMode()` לא ביטל `INTRO.on` פעיל (`introStillOnAfterSetMode: true`, `introOnAfterFlyTo: true`), ו־`goHome()` לא איפס `INTRO.arc` (`0` אחרי `flyCam`) ולא הגביל את גובה ההתחלה בקריאות מהירות חוזרות. תוקן ב־`host.js` (`INTRO.on = false; INTRO.arc = null` ב־`setMode()` ואיפוס `INTRO.arc = null` + תקרת גובה `80..120m` ב־`goHome()`) — אומת חי (`introStillOnAfterSetMode: false`, `introArcAfterRapid: null`, `maxStartY: 102.2`, `maxCamY: 108.3`).
6. **ממצא `54` (`js/game.js` — `flyTo()` השאיר תפריט פתוח, `INTRO.on`, `h.vy` ישן ו־`world.player.pos` מפגר ב־`1.2` ק״מ):** קריאה ל־`flyTo()` השאירה `#menu` פתוח (`menuOpenAfterFlyTo: true`), `INTRO.on: true`, לא איפסה `h.vy` במקרה שכבר היינו ב־`heli`, ולא עדכנה מיד את `world.player.pos` (`playerPosDistToHeli: 1213.6m`). תוקן ב־`game.js` (סגירת `#menu`/`#env`/`#mine`/`#card`/`#yzSheet`/`#yzMore`, ביטול `YZW.intro`, איפוס `h.vy = 0` וסנכרון מיידי של `world.player.pos`/`heading`) — אומת חי (`introOnAfterFlyTo: false`, `menuOpenAfterFlyTo: false`, `heliVyAfterFlyTo: 0`, `playerPosDistToHeli: 0`).
- **סיכום יחידה וחי לסבב 7:** `deep_hunt_r7.js --after` עבר עם **`0` ממצאים, `0` תקלות ו־`0` שגיאות קונסול**; `test-night-fixes.js` עלה מ־`72` ל־**`83/83 PASS`**; `test-map2d.js` **`22/22 PASS`**; `sync-copies.js` **`48/48` (`0` הבדלים)**.

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`23:14`, `upgraded.js --phase cities --cities-set block12`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| כפר קאסם (מרכז, אריח `196_668`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `225`, הליכה `3.4m`, חושך `0%`, צילום `shots/stageb_city_kfarqasim.jpg` שמור |
| קלנסווה (מרכז, אריח `196_687`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `181`, הליכה `2.2m`, חושך `0%`, צילום `shots/stageb_city_qalansawe.jpg` שמור |
| פרדסיה (מרכז, אריח `190_689`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `160`, הליכה `3.8m`, חושך `0.1%`, צילום `shots/stageb_city_pardesiya.jpg` שמור |
| כפר חב״ד (מרכז, אריח `184_654`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `55`, הליכה `3.8m`, חושך `0%`, צילום `shots/stageb_city_kfarhabad.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block12`:** כל ארבעת הצילומים אומתו ויזואלית — `כפר קאסם` (`225` מבנים), `קלנסווה` (`181`), `פרדסיה` (`160`, כולל עצים ופנסי רחוב) ו־`כפר חב״ד` (`55`, כולל הולכי רגל) מציגות חזיתות תלת־ממד חדות ללא חפיפת HUD וללא שגיאות JS. סה״כ **`44` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

### מונקי־טסט `3×10` דקות אחרי שינויי סבבים `6–7` (`02.12.2026 23:26–00:00`) — `3/3 PASS`, `0` שגיאות JS, `0` תקלות
| רזולוציית מסך | תוצאה | פעולות | זיכרון התחלה → סיום (יחס) | תקלות ושגיאות JS |
|---:|---:|---:|---:|---:|
| מסך טלפון צר `360×800` | עבר (`PASS`) | `463` פעולות | זיכרון `142.8MB → 138.4MB (0.97x)` | אפס (`faults=0`, `errs=0`, `dark <= 2.4%`) |
| מסך טלפון רגיל `412×915` | עבר (`PASS`) | `386` פעולות | זיכרון `90.8MB → 104.9MB (1.16x)` | אפס (`faults=0`, `errs=0`, `dark <= 4.0%`) |
| מסך לרוחב `844×390` | עבר (`PASS`) | `394` פעולות | זיכרון `131.3MB → 142.7MB (1.09x)` | אפס (`faults=0`, `errs=0`, `dark <= 1.2%`) |

- **סיכום מונקי־טסט בלוק 6:** סה״כ **`1,243` פעולות אקראיות** במשך `30` דקות בשלושת המסכים לאחר תיקוני מקלדת (`F45`) ומעברי שחמט/השוואה/מזג אוויר/טיסה (`F50–F54`): **`0` שגיאות JS, `0` תקלות תוספים, `0` NaN ו־`0` מסכים שחורים** (`0.97x`, `1.16x`, `1.09x`).

### סבב ציד עומק שמיני (`03.12.2026 00:30`, המשך חבילת הבסיס `029`, `deep_hunt_r8.js`) — `5` ממצאים חדשים (`55–59`) אותרו ותוקנו ב־`TDD` (`14` ממצאים חיים -> `0`)
1. **ממצא `55` (`adapters/35-camera.js` + `js/game.js` + `host/host.js` + `adapters/lab/93-chess-station.js` — סנכרון אייקון `#yzCam`, דליפת מקשי `V`/`F5` מעל שכבות, ודליפת `cam.near=0.08` מגוף ראשון):** שינוי מבט דרך `YZCam.view` או הגדרות השאיר את `#yzCam` תקוע על `👁` (`iconAfterSet1: "👁"`); לחיצה על `KeyV`/`F5` שינתה מצלמה מאחורי `#yzMap`, `#yzSheet` ובפנים מבנה (`keyVLeakedInMap/Sheet/Interior: true`); ו־`cam.near=0.08` מגוף ראשון דלף אל מעוף `goHome()` (`INTRO`), פנים מבנה (שמדלג על `pre()` כי `sc !== G.scene`) וישיבת שחמט (`nearDuringIntro/InInterior/InChess: 0.08`). תוקן ב־`35-camera.js` (`syncIcon`, `overlayBlocked`, `restoreNearFov` + בדיקת `YZChess.seated`) ואיפוס סינכרוני ב־`enterInterior()`/`goHome()`/`YZChess.sit()` — אומת חי (`iconAfterSet1: "🎥"`, `iconAfterSet2: "🤳"`, `keyVLeaked*: false`, `near*: 0.3`).
2. **ממצא `56` (`adapters/60-account.js` + `js/game.js` + `host/host.js` — היערמות חלון החשבון `#yzAcctP`, דליפת קיצורי מקלדת, הישארות במעבר מצב/`goHome()` ודליפת `dispose()`):** פתיחת `#yzAcctP` נערמה מעל `#yzSheet` (`sheetStillOpenWithAcct: true`), אפשרה ל־`Digit2`/`KeyV` להחליף מצב מאחוריה (`walk→car`), נשארה פתוחה לאחר `setMode()` ו־`goHome()` בלי לשחזר `A.cam0` (`cam0AfterSetMode: 1`), וב־`dispose()` לא הסירה את תגית ה־`<style>` ולא את מאזין ה־`keydown` (`styleLeakOnAcctReenable: true`, `camRestoredOnAcctDispose: false`). תוקן עם `closePanel()`, `body.yz-acct-open` (חסום ב־`game.js`), סגירת שכבות מתחרות, מאזין `api.on('mode')`, חיבור ל־`goHome()` וניקוי מלא ב־`dispose()` — אומת חי.
3. **ממצא `57` (`adapters/63-hud-clean.js` + `adapters/66-wanted.js` — היערמות מגירת `#yzMore` על `#yzSheet` וזליגת `#yzWanted` במפה ובפנים מבנה):** לחיצה על `#yzMoreB` (`⋯`) בזמן ש־`#yzSheet`/`#menu` פתוחים ערמה את המגירה מעליהם (`sheetOpenWithMore: true`), ותג `#yzWanted` נשאר מוצג במפה הדו־ממדית ובפנים מבנה (`wantedVisInMap: true`, `wantedVisInInterior: true`). תוקן בסגירת שכבות מתחרות בפתיחת `#yzMore` ובהסתרת `#yzWanted` עבור `yz-map-open`/`yz-cmp`/`inside`/`yz-ovl`/`yz-clean`/`yz-acct-open` — אומת חי וויזואלית ב־`shots/dh8_wanted_map_after.jpg`.
4. **ממצא `58` (`adapters/69-gates.js` — `YZGates.go()` השאיר `INTRO` ושכבות פתוחות, לא ביטל בהחלפת מצב באמצע טעינה, ולא ניקה ב־`dispose()`):** קריאה ל־`YZGates.go()` בזמן שכבר ב־`walk` השאירה `INTRO.on: true` ו־`#menu`/`#env`/`#yzAcctP` פתוחים; החלפת מצב ל־`car` באמצע טעינת האריחים לא ביטלה את השער (`resAbortOk: true`); וכיבוי מודול `gates` השאיר את `#yzGatesRow` בתפריט והמשיך לאפשר `go()`. תוקן בביטול `INTRO` וסגירת שכבות, זיהוי `aborted` במעבר מצב, ובדיקת `active` + `dispose()` שמנתק `MutationObserver` ומסיר `#yzGatesRow` — אומת חי.
5. **ממצא `59` (`adapters/60-audio.js` + `host/host.js` — עוצמת שמע ישנה בהפעלה חוזרת של מודול הקול ואי־עדכון כפתור `wmode` בגרירת מחוון מזג אוויר):** השתקת הקול (`🔇`) ואז כיבוי והפעלה מחדש של מודול `audio` השאירה `A.vol=2` מול כפתור `🔊` (לחיצה ראשונה החזירה `🔊` במקום `🔉`), וגרירת מחוון רוח/עננות במצב `live` בהגדרות השאירה את כפתור `live` מודגש במקום `manual`. תוקן באיפוס `A.vol=0; A.muted=false` ב־`60-audio.js` ובעדכון `[data-seg="wmode"]` בתוך `host.js` — אומת חי.
- **סיכום יחידה וחי לסבב 8:** `deep_hunt_r8.js --after` עבר עם **`0` ממצאים, `0` תקלות ו־`0` שגיאות קונסול** (ירידה מ־`14` ל־`0`); `test-night-fixes.js` עלה מ־`83` ל־**`96/96 PASS`**; `test-gates` **PASS**; `test-map2d` **`22/22 PASS`**; `sync-copies.js` **`48/48` (`0` הבדלים)**.

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`00:32`, `upgraded.js --phase cities --cities-set block13`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| כוכב יאיר (מרכז, אריח `198_680`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `137`, הליכה `0.5m` (מול חזית בניין), חושך `0%`, צילום `shots/stageb_city_kochavyair.jpg` שמור |
| כפר שמריהו (מרכז, אריח `181_676`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `66`, הליכה `1.0m` (מול חזית בניין), חושך `0%`, צילום `shots/stageb_city_kfarshmaryahu.jpg` שמור |
| ג׳לג׳וליה (מרכז, אריח `194_672`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `188`, הליכה `3.0m`, חושך `0.2%`, צילום `shots/stageb_city_jaljulia.jpg` שמור |
| אליכין (מרכז, אריח `191_700`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `104`, הליכה `4.4m`, חושך `0%`, צילום `shots/stageb_city_elyakhin.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block13`:** כל ארבעת הצילומים אומתו ויזואלית — `ג׳לג׳וליה` (`188` מבנים) ו־`אליכין` (`104`, כולל רחוב אספלט, מרפסות ובית בעל גג רעפים אדום) מציגות רחובות תלת־ממד חדים ללא חפיפת HUD; `כוכב יאיר` (`137`) ו־`כפר שמריהו` (`66`) טענו מפת רחובות מלאה ונעצרו מול חזית בניין קרובה (`0%` חושך, `0` שגיאות). סה״כ **`48` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

---

## בלוק 7 (`03.12.2026 00:55`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות חוזר `deep_hunt_r8.js --after` על HEAD (`7b486d0`, `00:55`):** `0 findings` (`findingCount: 0`, `faults: 0`, `consoleErrs: 0`).

### סבב ציד עומק תשיעי (`03.12.2026 01:06`, בלוק 7, `deep_hunt_r9.js`) — `11` ממצאים חיים אותרו ותוקנו ב־`5` שורשי `TDD` (`60–64`) -> `0` ממצאים, `0` תקלות, `0` שגיאות
1. **ממצא `60` (`adapters/40-dev.js` + `host/host.js` + `js/game.js` — יציאה מ־`dev` דרסה ערפל ראות נמוכה ל־`1500` מ׳, `Escape` מחק שרטוט מגרש כש־`#yzSheet` פתוח, `showPlotCard` לא עדכן `yz-card-open` וטיימרי הקשה לא נוקו):** מעבר `walk→car→drone→heli→boat→spaceship→dev→walk` תחת ראות `300` מ׳ (ושמע מושתק שנשאר `🔇` עקבי) דרס את הערפל ביציאה מ־`dev` ל־`1500` מ׳ (`fogWalkAfterDev: 1500`); לחיצת `Escape` לסגירת `#yzSheet` מחקה במקביל את נקודות שרטוט המגרש (`ptsAfterEscSheet: 0`); ו־`showPlotCard()` לא הגדיר `body.yz-card-open`. תוקן ב־`40-dev.js` (שמירת ראות נמוכה ו־`_baseFog` + ניקוי `GS.tapT`/`GS.lpT` ב־`exit()`/`dispose()` + `aerialRestore` ב־`dispose()`, סימון `e._yzHandled` ב־`host.js`/`game.js` ובדיקת שכבות פתוחות ב־`D.key`, ו־`body.yz-card-open` ב־`showPlotCard`) — אומת חי (`fogWalkAfterDev: 300`, `ptsAfterEscSheet: 3`, `plotCardBodyClass: true`).
2. **ממצא `61` (`adapters/01-version-hud.js` + `adapters/80-spacex-a27-world-orchestrator.js` + `host/host.js` + `js/game.js` — פאנל גרסה ומגירת `SpaceX` לא נסגרו ב־`Escape`/`mode`/`goHome()`, קיצור `Alt+X` דלף מאחורי `#yzAcctP`, ו־`dispose()` לא איפס `S.hudOpen`):** `#yzw-version-panel` נשאר פתוח ב־`Escape` וב־`goHome()`, `#yzw-spacex-a27-drawer` נשאר פתוח ב־`goHome()`, `Alt+X` פתח את מגירת `SpaceX` מאחורי חלון החשבון `#yzAcctP` (`spacexBehindAcct: true`), וכיבוי/הפעלה של המודול עם מגירה פתוחה הוציאו את `S.hudOpen` מסנכרון (`spOpensOnFirstClickAfterReenable: false`). תוקן עם `closePanel()`/`closeHud()`, מאזין `Escape` + `api.on('mode')`, חיבור ל־`goHome()` ול־`hadOvl` ב־`game.js`, חסימת `Alt+X` מעל שכבות/פנים/שחמט, ואיפוס `S.hudOpen = false` ב־`dispose()` — אומת חי.
3. **ממצא `62` (`host/host.css` — זליגת `#yzEye`, `#yzBadge`, `#yzHUDp`, תג הגרסה ותג `SpaceX` במפה הדו־ממדית, בפנים מבנה ובכדור הארץ):** בכדור הארץ (`body.yz-ovl`) כפתור `"👁 העין הגדולה"` ותג השעה `#yzBadge` צפו מעל הכדור וחפפו ל־`#yzGlobeB` (`badgeOverlapsGlobeBtn: true` — תועד ב־`shots/dh9_globe_before.jpg`), וכן זלגו אל תוך `#yzMap` ופנים מבנה (`inInterior.verBadge/spacexPill/yzEye/yzBadge: true`). תוקן בהרחבת כללי ההסתרה ב־`host.css` ל־`body.yz-ovl`, `body.yz-map-open` ו־`body.inside` — אומת חי וויזואלית ב־`shots/dh9_globe_after.jpg`.
4. **ממצא `63` (`adapters/67-globe.js` — היעדר יציאה מכדור הארץ בלחיצת `Escape`):** לחיצת `Escape` במצב `globe` לא עשתה דבר (`globeRespondedToEsc: false`). נוסף מאזין `S.keyFn` ל־`Escape` שקורא ל־`backToCity()` ומתנקה ב־`dispose()` — אומת חי (`globeRespondedToEsc: true`).
5. **ממצא `64` (`host/host.js` + `adapters/70-present.js` — `#yzSheet` ותפריטים נשארו פתוחים בכניסה למצב `overlay` כמו מצגת יזם):** כניסה ל־`present` כש־`#yzSheet` פתוח השאירה אותו פתוח (`sheetOpenInPresent: true`). תוקן בסגירת כל הגיליונות והפאנלים בתוך `enterTakeover()` (עבור `kind === 'overlay'`) וב־`70-present.js` — אומת חי (`sheetOpenInPresent: false`, `ovlAfterEsc: false`).
- **סיכום יחידה וחי לסבב 9 (`844×390` לרוחב + טלפון `412×915`):** `deep_hunt_r9.js --after` עבר עם **`0` ממצאים, `0` תקלות ו־`0` שגיאות קונסול** (ירידה מ־`11` ל־`0`); `#yzMore` ו־`#yzSheet` ו־`#yzAcctP` ב־`844×390` לרוחב אומתו עם `0` חריגות מסך ו־`0` חפיפות (`dh9_more_land_after.jpg`); `test-night-fixes.js` עלה מ־`96` ל־**`112/112 PASS`** (מעל יעד `>=100`); `test-map2d` **`22/22`**, `test-globe`/`test-gates`/`test-sanity`/`test-compare-pose`/`test-chess-engine` **PASS**, `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger` **`OK`**.

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`01:09`, `upgraded.js --phase cities --cities-set block14`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| גן יבנה (מרכז, אריח `171_632`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `6m`, מבנים קרובים `161`, הליכה `3.3m`, חושך `0%`, צילום `shots/stageb_city_ganyavne.jpg` שמור |
| עין שריד (מרכז, אריח `190_687`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `114`, הליכה `1.9m` (מול חזית `2` קומות), חושך `0%`, צילום `shots/stageb_city_einsarid.jpg` שמור |
| כפר ברא (מרכז, אריח `195_670`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `143`, הליכה `3.8m`, חושך `1.3%`, צילום `shots/stageb_city_kfarbara.jpg` שמור |
| צור יצחק (מרכז, אריח `197_678`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `155`, הליכה `1.0m` (מול חזית `4` קומות), חושך `0%`, צילום `shots/stageb_city_tzuryitzhak.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block14`:** כל ארבעת הצילומים אומתו ויזואלית — `גן יבנה` (`161` מבנים, פנסים ודודי שמש על הגגות) ו־`כפר ברא` (`143` מבנים, חזיתות ועצים) מציגות רחובות תלת־ממד חדים ללא חפיפת HUD; `עין שריד` (`114`) ו־`צור יצחק` (`155`, שכונה צפופה במפה המוקטנת) טענו מלא ונעצרו מול חזית בניין קרובה (`0%` חושך, `0` שגיאות). סה״כ **`52` ערים ישראליות אמיתיות** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

### מונקי־טסט `3×10` דקות אחרי שינויי סבב `9` (`03.12.2026 01:13–01:47`) — `0` שגיאות JS, `0` תקלות, `0` NaN
| רזולוציית מסך | תוצאה | פעולות | זיכרון התחלה → סיום (יחס) | תקלות ושגיאות JS |
|---:|---:|---:|---:|---:|
| מסך טלפון צר `360×800` | אפס שגיאות (`0` באגים · חריגת יחס לא־מיוצב `2.05x` לפני GC) | `338` פעולות | זיכרון `81.3MB → 166.4MB (2.05x)` (דקה `8`: `121.8MB = 1.50x`, שן־מסור ממצא `7`) | אפס (`faults=0`, `errs=0`, `dark <= 2.9%`) |
| מסך טלפון רגיל `412×915` | עבר (`PASS`) | `407` פעולות | זיכרון `109.0MB → 210.1MB (1.93x)` (דקה `7`: `118.4MB = 1.09x`) | אפס (`faults=0`, `errs=0`, `dark <= 3.1%`) |
| מסך לרוחב `844×390` | עבר (`PASS`) | `321` פעולות | זיכרון `110.5MB → 165.4MB (1.50x)` (דקה `8`: `120.0MB = 1.09x`) | אפס (`faults=0`, `errs=0`, `0` מסכים שחורים) |

- **סיכום מונקי־טסט בלוק 7:** סה״כ **`1,066` פעולות אקראיות** במשך `30` דקות בשלושת המסכים לאחר תיקוני `r9` (`F60–F64`): **`0` שגיאות JS, `0` תקלות תוספים, `0` NaN ו־`0` מסכים שחורים**. ב־`360×800` דגימת הסיום ללא GC יזום נתפסה מעט מעל `2.0x` (`166.4MB / 81.3MB = 2.05x`, לעומת `121.8MB` בדקה `8` ו־`1.24x` מיוצב ב־`standard.js --settle-gc`).

---

## המשך חבילת הבסיס (`03.12.2026 02:00–02:26`, נתיב `l029`, ענף `ag/night-playtest`) — סבב ציד עומק עשירי (`deep_hunt_r10.js`) + `block15`

### חמישה ממצאים חדשים (`65–69`) שאותרו ב־`deep_hunt_r10.js` (`14` כשלים חיים -> `0`), תוקנו ב־`TDD` (`127/127` ב־`test-night-fixes.js`) ואומתו חיים וויזואלית
1. **ממצא `65` (`adapters/65-multiplayer.js` + `adapters/40-dev.js` + `host/host.js` + `js/game.js` — חפיפת `#yzMp`/`#yzWanted`, זליגה לפנים/השוואה/חשבון, היערמות פאנל ו־`Escape` שמחק שרטוט):** במצב `dev` תג `#yzMp` (`top:230..256px`) חפף ל־`#yzWanted` (`224..245px`, `devOverlap: true`), ובמסך לרוחב (`844×390`) תג `#yzMp` (`188..214px`) התנגש ב־`#yzWanted` (`206px`); חלונית ותג מרובה המשתתפים זלגו לפנים מבנה (`inside`) ולחלון החשבון (`yz-acct-open`), נערמו תחת `#yzSheet` ונשארו פתוחים אחרי `goHome()`; ולחיצת `Escape` לסגירת `#yzMpP` מחקה במקביל נקודות שרטוט ב־`40-dev.js` (`devPtsAfterMpEsc: 0`). תוקן ב־`65-multiplayer.js` (וסונכרן ב־`sync-copies` `48/48`: `top:252px` ב־`dev`, `top:212px` ב־`max-height:520px`, הסתרה ב־`inside`/`yz-cmp`/`yz-acct-open`, חשיפת `MP.close()`, סגירת פאנלים מתחרים וב־`api.on('mode')`, וסימון `e._yzHandled=true` ב־`Escape`) וכן חיבור `#yzMpP` ל־`40-dev.js` ול־`hadOvl` ב־`game.js` — אומת חי וויזואלית (`shots/dh10_mp_wanted_land_after.jpg`: `wR 186..207px`, `mR 212..238px`, `devOverlap: false`, `overlap: false`, `devPtsAfterMpEsc: 3`, `0` זליגות).
2. **ממצא `66` (`adapters/66-wanted.js` — קבלת עבירות כשהמודול כבוי והיעלמות `#yzWanted` בהפעלה מחדש):** קריאה ל־`YZWanted.add()` בזמן שהמודול כבוי המשיכה להגדיל `st.count`/`st.heat` ולשגר הודעות (`countBeforeOffAdd: 1 → 2`), והפעלה מחדש יצרה `#yzWanted` במצב `hidden=true` בלי לקרוא ל־`show(false)` (`wantedLevelAfterReenable: 3`, `wantedVisAfterReenable: false`). תוקן עם דגל `WD.active` ב־`init()`/`dispose()`, חסימה ב־`offense()`, קריאת `show(false)` ב־`init()`, ומיקום `top:186px` במסך לרוחב (`max-height:520px`) — אומת חי (`countAfterOffAdd: 1`, `wantedVisAfterReenable: true`, `wR 186..207px`).
3. **ממצא `67` (`adapters/63-livestreet.js` + `adapters/30-atmo-lite.js` + `adapters/62-beautyday.js` — כשל בנייה מחדש ודליפת `emissive` ב־`dispose()`):** כיבוי והפעלה מחדש של `livestreet` השאיר `S.built=true` ולכן הרחוב לא נבנה מחדש (`lsChildrenBefore: 8 → lsChildrenAfterReenable: 0`); כיבוי `atmo-lite` בלילה איפס רק `MAT.wall` והשאיר את `MAT.road`/`MAT.walk`/`MAT.terrain` זוהרים (`0.0879`/`0.0879`/`0.0527`); וכיבוי `beautyday` בלילה השאיר `emissive` מורם על `ground.trees`/`ground.impostors`. תוקן באיפוס מלא של `S.built`/`S.vegDone`/`S.dayGroup`/`S.root` ב־`63-livestreet.js`, איפוס `road`/`walk`/`terrain` ב־`30-atmo-lite.js`, ואיפוס `ground.trees`/`ground.impostors` ב־`62-beautyday.js` — אומת חי (`lsChildrenAfterReenable: 8`, `roadEmAfterAtmoOff: 0`, `walkEmAfterAtmoOff: 0`, `terrEmAfterAtmoOff: 0`).
4. **ממצא `68` (`host/host.js` + `js/game.js` + `adapters/63-hud-clean.js` + `adapters/60-account.js` — היערמות `#yzAcctP`/`#yzw-version-panel`/`#yzw-spacex-a27-drawer`/`#yzMpP` מתחת ל־`#yzSheet`/`#menu`/`#mine`):** `openSheet()`, `#bMenu` ו־`#bMine` לא סגרו פאנלים צפים פתוחים (`acctUnderSheet/verUnderSheet/spxUnderSheet/acctUnderMenu: true`). תוקן בסגירה הדדית מלאה בכל פתחי הגיליון והתפריטים וב־`goHome()`/`enterTakeover()` — אומת חי (`0/4` היערמויות).
5. **ממצא `69` (`adapters/62-telemetry.js` + `host/host.css` — טלמטריה תיעדה `'foot'` במצבי תוסף וזליגת תג `#w27tel` במפה/פנים/צילום נקי):** `sample()` קרא את `G27.S.mode` בלבד ולכן דיווח `m: "foot"` גם בזמן טיסת `drone` (`lastSample.m: "foot"`), ותג `#w27tel` (`z-index:9999`) צף מעל המפה הדו־ממדית, פנים מבנה ומצב צילום נקי (`telInMap: true`, `telInClean: true`). תוקן לקריאת `YZW.mode()` ו־`YZW.world.player.pos` ולהסתרת `#w27tel` ב־`host.css` עבור `yz-clean`/`yz-map-open`/`yz-ovl`/`yz-cmp`/`inside` — אומת חי (`lastSample.m: "drone"`, `telInMap: false`, `telInClean: false`).
- **מצב הצגה (`?pres=1`, `00-pres.js`) + בדיקת כלי רכב (`boat`/`drone`):** אומתו עם **`0` ממצאים, `0` תקלות ו־`0` שגיאות** (`firstBtnId: "yzGoDev"`, `labHidden: true`, `presFaults: 0`, `geomsDelta: -29` ללא דליפה ב־`4×` כניסה/יציאה מסירה, `modeAfterPhysOff: "walk"`, `droneMeshVisAfterOff: false`).
- **סיכום יחידה וחי לסבב 10:** `deep_hunt_r10.js --after` עבר עם **`0` ממצאים, `0` תקלות ו־`0` שגיאות** (ירידה מ־`14` ל־`0`); `test-night-fixes.js` עלה מ־`112` ל־**`127/127 PASS`**; `test-map2d` `22/22`, `test-gates` `25/25`, `test-globe` `18/18`, `test-compare-pose` `25/25`, `test-chess-engine` `16/16`, `test-sanity` `3/3`, `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger` **`OK`**.

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`02:19`, `upgraded.js --phase cities --cities-set block15`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| גבעת ברנר (מרכז, אריח `179_640`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `46`, הליכה `2.5m`, חושך `0%`, צילום `shots/stageb_city_givatbrenner.jpg` שמור |
| תנובות (מרכז, אריח `192_690`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `68`, הליכה `6.0m`, חושך `0%`, צילום `shots/stageb_city_tnuvot.jpg` שמור |
| כפר נטר (מרכז, אריח `186_686`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `70`, הליכה `6.0m`, חושך `0%`, צילום `shots/stageb_city_kfarnetter.jpg` שמור |
| עין ורד (מרכז, אריח `191_684`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `64`, הליכה `2.5m`, חושך `0%`, צילום `shots/stageb_city_einvered.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block15`:** `גבעת ברנר` (`46` מבנים + דמויות NPC הולכות, מרפסות ומזגנים), `תנובות` (`68` מבנים + קו אופק ודקלים) ו־`עין ורד` (`64` מבנים עם גגות רעפים אדומים והודעת `"4 קומות · 343 מ״ר"`) מציגות סצנות תלת־ממד נקיות באפס חפיפת HUD; ב־`כפר נטר` (`70` מבנים וגדרות ירוקות) נצפתה פינת גג חתוכה בקצה השמאלי העליון סמוך למצלמה (`0%` חושך, `0` שגיאות). סה״כ **`56` ערים ויישובים ישראליים אמיתיים** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.
- **בדיקה תקנית (`02:20–02:24`, `standard.js --settle-gc`):** `14/16 (88%)`, **`heap 78.0→96.7MB (1.24x <= 1.3x)`**, `faults=0`, `errors=0`, `walk=7.16m`, `car=4.08m (dark 11.5%)`, `drone 32.2→20m`, `globe_back=PASS`, `spaceship_brake_f11 1418.4→1342.8`, `compare=PASS`; שני הכשלונות (`load=29.3s`, `chess sit-timeout`) נגרמו מחפיפה ישירה של `250` שניות עם אימון `Kav gym` ב־`Ollama` (`02:20:40–02:24:50` לפי `gym/ledger.jsonl`).


---

## בלוק 8 (`03.12.2026 02:35–03:02`, נתיב `l029`, ענף `ag/night-playtest`) — אימות `deep_hunt_r10` + סבב ציד עומק 11 (`deep_hunt_r11.js`)

- **צעד 1 — אימות חוזר `deep_hunt_r10.js --after` על HEAD (`829c337` + שחזור ערפל AQI מיידי ב־`30-atmo-lite.js`):** **`0 findings`**, `0` תקלות תוספים (`faults=0`) ו־`0` שגיאות קונסול (`consoleErrs=0`).
- **צעד 2 — חמישה ממצאים חדשים (`70–74`) שאותרו ב־`deep_hunt_r11.js` (`10` כשלים חיים + קריסת אודיו `AudioParam NaN` -> `0`), תוקנו ב־`TDD` (`144/144` ב־`test-night-fixes.js`) ואומתו חיים וויזואלית:**
  1. **ממצא `70` (`adapters/80-spacex-a27-world-orchestrator.js` — קנבס Vector HUD ריק, מגירה מחוצה ל־`116px`/`168px` בפורטרייט, בלעדיות פאנלים ו־`Escape`):** `refreshHudDom()` קרא ל־`renderVectorHudCanvas(ctx, w, h, obj)` במקום `(S.hudCanvas, navProj, S.fdrRecorder, liveMetrics)` ולכן הקנבס היה ריק (`nonZeroPx: 0/40960`); בפורטרייט המגירה נמחצה ל־`116px` (`360×800`) ו־`168px` (`412×915`) כי חסר `width:min(350px,calc(100vw - 16px))!important`; לחיצה לא סגרה `#yzSheet` ו־`Escape` לא סימן `ev._yzHandled=true`. תוקן כולל `canvas.dir='ltr'`, גלילת לרוחב (`max-height:calc(100dvh - 50px)`), סגירת פאנלים מתחרים וציור Navball+Waterfall אמיתי — אומת חי וויזואלית (`shots/dh11_spacex_412_after.jpg`: `nonZeroPx: 40960`, `uniqueColors: 64`, `width412: 350px`, `width360: 344px`, `sheetStillOpen: false`).
  2. **ממצא `71` (`adapters/01-version-hud.js` — פאנל גרסה ריק בלחיצה מיידית, היערמות ו־`Escape`):** לחיצה על `#yzw-version-badge` פתחה תיבה ריקה (`immediateHtmlLen: 0`) עד טיק העדכון הבא ולא סגרה את מגירת SpaceX (`spacexClosedByVer: false`). תוקן עם `renderNow()` מיידי בלחיצה, `closeOtherPanels()`, גלילה אנכית ללרוחב ו־`e._yzHandled=true` ב־`Escape` — אומת חי (`immediateHtmlLen: 1049`, `spacexClosedByVer: true`, `verBottomLand: 328 <= 390`).
  3. **ממצא `72` (`host/host.js` + `adapters/52-procgen.js` + `adapters/50-life-lite.js` + `sky/plugin/15-sky.js` מסונכרן `48/48` — הזרקת `<script>` כפולה ואיפוס מצב ב־`dispose()`):** הפעלה מחדש של תוספים עם `scripts` הזריקה `4` תגיות `<script>` כפולות ל־`<head>`, ו־`dispose()` ב־`procgen`/`life-lite`/`sky` לא איפס שדות מצב/רשת (`G.lp`/`G.dirty`/`L.roadT`/`K.lastStars`) ולא שחרר גאומטריות ביניים ב־`curvedPole()`. תוקן במטמון `LOADED_SCRIPTS` (ללא מרוץ מול תגיות בטעינה) ואיפוס מלא ב־`dispose()` — אומת חי (`scriptsAdded: 0`, `geomsLeakPerCycle: 0`, `0` תקלות).
  4. **ממצא `73` (`adapters/65-bina-bonah-assets.js` + `adapters/68-step-ecosystem-bridge.js` + `adapters/05-safety.js` + `adapters/60-audio.js`):** `spawnInScene()` הוסיף אובייקטים יתומים גם כשהמודול כבוי ויצר `matD` מיותר ל־`site`; `68-step-ecosystem-bridge` השאיר `world.ecosystemRegistry` אחרי `dispose()`; `05-safety.js` לא הגן על `S.cam.pitch`/`S.cam.dist`/`camera.position` מפני `NaN`, ו־`60-audio.js` קרס עם `AudioParam non-finite` בפריים `NaN`. תוקן בכל ארבעת הקבצים — אומת חי (`orphanAddedWhileDisabled: false`, `regClearedOnDisable: true`, `pitchRecovered: true`, `faults: 0`).
  5. **ממצא `74` (`adapters/10-physics.js` + `host/host.js` + `adapters/64-map.js` + `adapters/30-atmo-lite.js`):** כניסה לרחפן השאירה את הרשת במרחק `1,528.59m` בפריים 0; `YZW.setMode('car')` השאיר `#yzMap` פתוחה; `64-map.js` לא ניקה מאזיני חלון ב־`dispose()` ולא סימן `e._yzHandled=true`; ו־`30-atmo-lite.js` המתין ל־lerp איטי כש־`AQI` ירד ל־`0`. תוקן — אומת חי (`enterPosDist: 0`, `mapOpenAfterSetMode: false`, `0` ממצאים ו־`0` תקלות ב־`deep_hunt_r11.js --after` וב־`deep_hunt_r10.js --after`).

### סריקת `4` ערים חדשות נוספות עם אריחי תלת־ממד אמיתיים (`03:07`, `upgraded.js --phase cities --cities-set block16`) — `5/5 PASS`, `0` שגיאות JS
| עיר חדשה | תוצאה | פירוט |
|---:|---:|---:|
| בית יהושע (מרכז, אריח `185_686`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `35`, הליכה `3.9m`, חושך `0%`, צילום `shots/stageb_city_beityehoshua.jpg` שמור |
| רשפון (מרכז, אריח `182_678`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `15`, הליכה `6.5m`, חושך `0%`, צילום `shots/stageb_city_rishpon.jpg` שמור |
| כפר מרדכי (מרכז, אריח `175_638`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `45`, הליכה `8.2m`, חושך `0%`, צילום `shots/stageb_city_kfarmordechai.jpg` שמור |
| צופית (מרכז, אריח `189_678`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `4`, הליכה `8.2m`, חושך `0%`, צילום `shots/stageb_city_tzofit.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבע ערי `block16`:** כל ארבעת הצילומים אומתו ויזואלית (`0%` חושך, `0` חפיפות HUD, `0` שגיאות JS): `בית יהושע` (`35` מבנים, חזית ומרפסות), `רשפון` (`15` מבנים עם גג רעפים אדום ופנסי רחוב), `כפר מרדכי` (`45` מבנים ופנסי אופק), ו־`צופית` (`4` מבנים קרובים, דקלים ופנס רחוב). סה״כ **`60` ערים ויישובים ישראליים אמיתיים** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.
- **בדיקה תקנית (`03:03–03:05`, `standard.js --settle-gc`, חלון נקי ללא `Kav gym`, `RAM=3299MB`):** **`16/16 (100%)`** — `load=14.76s < 20s`, זיכרון **`82.2→103.0MB (1.25x <= 1.3x)`**, `faults=0`, `errors=0`.

### מונקי־טסט `3×10` דקות אחרי שינויי סבב `11` (`03.12.2026 03:08–03:41`) — `0` שגיאות JS, `0` תקלות, `0` NaN
| רזולוציית מסך | תוצאה | פעולות | זיכרון התחלה → סיום (יחס) | תקלות ושגיאות JS |
|---:|---:|---:|---:|---:|
| מסך טלפון צר `360×800` | אפס שגיאות (`0` באגים · שן־מסור לפני GC `2.63x` במצב `jet`) | `393` פעולות | זיכרון `79.7MB → 209.9MB (2.63x)` (דקה `9` אחרי GC: `107.1MB = 1.34x`, ממצא `7`) | אפס (`faults=0`, `errs=0`, `dark <= 13.3%`) |
| מסך טלפון רגיל `412×915` | עבר (`PASS`) | `305` פעולות | זיכרון `147.3MB → 127.7MB (0.87x)` | אפס (`faults=0`, `errs=0`, `dark <= 2.6%`) |
| מסך לרוחב `844×390` | עבר (`PASS`) | `389` פעולות | זיכרון `102.6MB → 158.3MB (1.54x)` | אפס (`faults=0`, `errs=0`, `dark <= 10.9%`) |

- **סיכום מונקי־טסט בלוק 8:** סה״כ **`1,087` פעולות אקראיות** (`393` + `305` + `389`) במשך `30` דקות בשלושת המסכים לאחר תיקוני `r11` (`F70–F74`): **`0` שגיאות JS, `0` תקלות תוספים, `0` NaN ו־`0` מסכים שחורים**.

---

## המשך חבילת הבסיס 029 — סבב ציד עומק 12 (`03.12.2026 03:52–04:12`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות חוזר `deep_hunt_r11.js --after` על HEAD (`1e7dadc`):** **`0 findings`**, `0` תקלות תוספים (`faults=0`) ו־`0` שגיאות קונסול (`consoleErrs=0`).
- **חמישה ממצאים חדשים (`75–79`) שאותרו ב־`deep_hunt_r12.js` (`12` כשלים חיים -> `0`), תוקנו ב־`TDD` (`159/159` ב־`test-night-fixes.js`) ואומתו חיים וויזואלית:**
  1. **ממצא `75` (`adapters/58-npc.js` + `mods/npc/js/npc.js` + `adapters/40-dev.js` + `js/game.js` — דליפת `Escape` מ־`#npcDlg`, תגיות `.npcTag`/`.npcBub` בפנים/שכבות, דליפת `<style>` ו־`window.G27NPC` יתום):** לחיצת `Escape` בזמן `#npcDlg` זלגה אל `40-dev.js` ומחקה שרטוט מגרש (`pts: 3→0`); כיבוי והפעלה מחדש של `npc` הדליפו תגיות `<style>` (`1→2`) והשאירו `window.G27NPC` ישן; ו־`.npcTag`/`.npcBub` לא הוסתרו ב־`body.inside`/`body.yz-ovl`. תוקן עם `e._yzHandled=true` + לכידה ב־`58-npc.js`, בדיקת `vis('npcDlg')`, כלל CSS להסתרת `.npcTag`/`.npcBub` בשכבות/פנים, `#npcUiCss` מנוהל ב־`ui.dispose()`, ואיפוס `window.G27NPC=null` — אומת חי (`pts: 3→3`, `styles: 1→0→1`, `g27NpcAfterOff: false`, `tagVisInside: false`, `tagVisGlobe: false`).
  2. **ממצא `76` (`js/game.js` + `host/host.js` — סנכרון `world.player.inside`, פאנלים ושחמט ב־`enterInterior`, ובלעדיות `#bEnv`):** ב־`host.js` עטיפת `r.render` דילגה על `pre()` כש־`sc === IN.scene` ולכן `world.player.inside` נשאר `false` לאורך כל השהייה בפנים; `enterInterior()` השאיר `#yzSheet` ושחמט פעילים; ו־`#bEnv` (`window.__yzGameEnv`) לא סגר פאנלים מתחרים (`#yzAcctP`/`#yzSheet`). תוקן ב־`game.js` וב־`host.js` — אומת חי וויזואלית (`shots/dh12_env_overlap_after.jpg`: `worldInsideSync: true`, `insideImmediate: true`, `sheetOpenInside: false`, `acctStillOpenAfterEnv: false`, `chessSeatedInside: false`).
  3. **ממצא `77` (`adapters/64-map.js` + `adapters/68-map-layers.js` — בלעדיות פאנלים במפה, ניקוי `.yzPanel`/`S.panel` ב־`dispose()`, ויציאה משחמט ב־`#yzL3d`):** פתיחת המפה השאירה `#menu` פתוח מאחוריה (`menuOpenAfterMapClose: true`); כיבוי `map-layers` השאיר `#yzMap.yzPanel` ו־`S.panel="card"`; ו־`#yzL3d` שכח `YZChess.leave()`. תוקן — אומת חי (`menuOpenAfterMapClose: false`, `hasYzPanelAfterOff: false`, `sPanelAfterOff: ""`, `chessSeatedAfterL3d: false`).
  4. **ממצא `78` (`adapters/69-compare.js` + `adapters/70-present.js` — פאנלים קופצים חזרה ביציאה מהשוואה, מיקום דינמי של `#yzCmpSet` ו־`Escape _yzHandled` במצגת):** כניסה להשוואה לא סגרה `#menu`/פאנלים ולכן הם צצו מחדש ביציאה (`menuPoppedBackAfterCompare: true`); `#yzCmpSet` מוקם סטטית ב־`56px`; ו־`70-present.js` טיפל ב־`Escape` בלי שלב לכידה ובלי `_yzHandled`. תוקן — אומת חי וויזואלית (`shots/dh12_cmp_set_360_after.jpg`: `menuPoppedBackAfterCompare: false`, `cmpSetOverlapsTop360: false`, `modeAfterPresentEsc: "dev"`, `ptsAfterPresentEsc: 3`).
  5. **ממצא `79` (`adapters/60-missions-and-avatar-style.js` + `adapters/lab/59-agents.js` + `adapters/lab/60-kav.js` — משואת גבעת יונה קבורה `19.01m` מתחת לאדמה, API פעיל כשהמודול כבוי, ו־`dispose()` נקי):** `60-missions-and-avatar-style.js` מיקם את כל `10` משואות המשימה ב־`ly=0` יחסית להארז 4 (`M03` גבעת יונה הייתה ב־`29.94m` במקום `48.95m` — קבורה `19.01m`), ו־`setCharacterStyle` שינה `localStorage` גם כשכבוי; `lab/59-agents.js` השאיר `S.mesh`/`S.run`/`YZW_AGENTS`; ו־`lab/60-kav.js` לא שחרר גאומטריות/חומרים ולא איפס `S.marks`. תוקן עם סנכרון גבהים חי לפי `world.data.H` עם טעינת אריחים וניקוי מלא — אומת חי (`m03BeaconY: 48.95`, `m03GroundY: 48.95`, `m03BuriedM: 0`, `missionSetStyleWhileOff: false`, `agentsMeshAfterOff: false`, `agentsRunAfterOff: false`, **`0` ממצאים, `0` תקלות, `0` שגיאות**).

### סריקת `4` יישובים חדשים צפופים עם אריחי תלת־ממד אמיתיים (`04:10`, `upgraded.js --phase cities --cities-set block17`) — `5/5 PASS`, `0` שגיאות JS
| יישוב חדש | תוצאה | פירוט |
|---:|---:|---:|
| לפיד (מרכז, אריח `201_646`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `131`, הליכה `4.9m`, חושך `0.7%`, צילום `shots/stageb_city_lapid.jpg` שמור |
| מכבים (מרכז, אריח `201_643`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `103`, הליכה `4.9m`, חושך `0%`, צילום `shots/stageb_city_maccabim.jpg` שמור |
| עשרת / גדרות (מרכז, אריח `174_636`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `87`, הליכה `3.8m`, חושך `0%`, צילום `shots/stageb_city_aseret.jpg` שמור |
| ינוב (מרכז, אריח `193_692`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `65`, הליכה `7.6m`, חושך `0%`, צילום `shots/stageb_city_yanuv.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבעת יישובי `block17`:** כל ארבעת הצילומים אומתו ויזואלית (`<= 0.7%` חושך, `0` חפיפות HUD, `0` שגיאות JS): `לפיד` (`131` מבנים, חזיתות זכוכית ומרפסות), `מכבים` (`103` מבנים עם גגות רעפים אדומים ותריסים), `עשרת / גדרות` (`87` מבנים, גדר חיה והודעת `"1 קומות · 165 מ״ר"`), ו־`ינוב` (`65` מבנים עם קולטי שמש ופנסי רחוב באופק). סה״כ **`64` ערים ויישובים ישראליים אמיתיים** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.
- **בדיקות תקניות (`04:11–04:20`, `2` ריצות `standard.js --settle-gc`):** ריצה `1` (`04:11–04:16`, בחפיפת `Kav gym` `259s`): **`15/16 (94%)`** (`15/15` פונקציונלי עבר, זיכרון **`82.7→104.4MB = 1.26x <= 1.3x`**, `faults=0`, `errors=0`, `load=30.81s`); ריצה `2` (`04:16–04:20`, חלון נקי אחרי `gym skipped`): **`15/16 (94%)`** (`15/15` פונקציונלי עבר כולל `walk=7.25m`, `car=5.37m`, `drone 29.6→17.3m`, `globe_back=PASS`, `spaceship_brake_f11`, `chess`, `compare`, זיכרון **`85.1→105.3MB = 1.24x <= 1.3x`**, `faults=0`, `errors=0`, `load=21.02s` — `1.02s` מעל סף `20s` ב־`SwiftShader`, ממצא `8` של בצלאל).

---

## מרתון הליטוש המוגזם (`03.12.2026 04:25–06:35`, בלוק `POLISH` + בלוק `9`, נתיב `l029`, ענף `ag/night-playtest`)

### שלב 1 (`F80`, קומיט `da47611`) — טעינה וציור ראשון בטלפון באיכות בינונית (`412×915`)
- **תוצאות לפני ואחרי (ממוצע שתי ריצות קרות בלי מטמון):** זמן תחילת המשחק (`startMs`) צנח מממוצע `22,723` מ״ש אל `4,400` מ״ש (שיפור של `80.6%`), זמן הקיר עד למשחקיות (`playableWallMs`) ירד מממוצע `25,107` מ״ש אל `7,303` מ״ש (`-70.9%`), ואתחול התוספים החוסם ירד מממוצע `103,846` מ״ש אל `8,939` מ״ש (`-91.4%`).
- **אימות תקני לאחר התיקון:** הרצת `standard.js --settle-gc` עברה **`16/16` (`100%`)** עם זמן טעינה של `7.18` שניות, יחס זיכרון `1.25x` (`82.1 -> 102.3 MB`), אפס תקלות ואפס שגיאות.

### שלב 2 (`F81`, קומיט `3d06358`) — כל שמונת מצבי התנועה (`3×` כניסה ויציאה, שליטה והגנת מצלמה)
- **ממצא שתוקן (`CAMERA_INSIDE_BUILDING`):** ברכב צמוד לבניין `w543568901` נכנסה המצלמה פנימה (`cy=33.5 < bTop=43.6`); הוחלפו בדיקות הקרן בקבצים `js/game.js` ו־`adapters/35-camera.js` לקרן בת `10` שלבים עם הצמדה לאחר החלקה, ובקובץ `host/host.js` נוסף שומר סוף־פריים ללא שוליים (`pad=0`) ועלייה לגג בחפיפת אגפים.
- **אימות חי (`polish_s2_modes.js`):** כל `8/8` המצבים (`walk`, `car`, `drone`, `heli`, `jetpack`, `jet`, `boat`, `spaceship`) עברו `3` מחזורים כל אחד עם **`0` ממצאים, `0` כניסות מצלמה לקירות, `0` תקלות ו־`0` שגיאות**; צילומים מאומתים בתיקיית `shots/` (`s2_car.jpg`, `s2_jet.jpg`, `s2_boat.jpg`, `s2_spaceship.jpg`).

### שלב 3 (`F82`, קומיט `79e04df`) — כל שמונת השערים בתפריט ושש ערים ארציות אמיתיות

| שער או עיר | מצב נתונים | תוצאה | פירוט מלא |
|---:|---:|---:|---:|
| שער יפו (`jaffa-gate`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| רחבת הכותל (`kotel`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| כיכר ספרא (`safra`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| גשר המיתרים (`chords-bridge`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| מצפה הר הזיתים (`olives-lookout`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| התחנה הראשונה (`first-station`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| גונן הקטמונים (`gonen`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| קריית יובל (`kiryat-yovel`) | מצב מקומי `nat=0` | עבר (`PASS`) | הודעה עברית מחוץ לטווח תקינה, גובה קרקע `29.9` מ׳ תקין |
| אשדוד רחוב הארז (`ashdod-home`) | דגימה ארצית `nat-sample` | עבר (`PASS`) | גובה קרקע `22.4` מ׳, `107` מבנים קרובים וטעינה מלאה |
| תל אביב כיכר רבין (`telaviv`) | דגימה ארצית `nat-sample` | עבר (`PASS`) | גובה קרקע `1.0` מ׳, `139` מבנים קרובים, צילום `s3_city_telaviv.jpg` מאומת |
| ראשון לציון מרכז (`rishon`) | דגימה ארצית `nat-sample` | עבר (`PASS`) | גובה קרקע `1.0` מ׳, `80` מבנים קרובים וטעינה מלאה |
| רחובות מכון ויצמן (`rehovot`) | דגימה ארצית `nat-sample` | עבר (`PASS`) | גובה קרקע `1.0` מ׳, `168` מבנים קרובים וטעינה מלאה |
| יבנה מרכז (`yavne`) | דגימה ארצית `nat-sample` | עבר (`PASS`) | גובה קרקע `1.0` מ׳, `83` מבנים קרובים וטעינה מלאה |
| מודיעין מרכז העיר (`modiin`) | דגימה ארצית `nat-sample` | עבר (`PASS`) | גובה קרקע `1.0` מ׳, `101` מבנים קרובים, צילום `s3_city_modiin.jpg` מאומת |

- **תיקון וסגירת שכבות (`69-gates.js`):** קפיצת שער סוגרת כעת גם פאנלים פתוחים (`YZMP`, `YZW_VersionHUD`, `ESH27UnifiedSuite`, `G27NPC.ui`), ושורת השערים `#yzGatesRow` אינה משתכפלת בפתיחה חוזרת (`rows1=1`, `rows2=1`, `8/8` כפתורים, צילום `s3_menu_gates.jpg` מאומת).

### שלב 4 (`F83`, קומיט `c6d81d9`) — העין הגדולה, כדור הארץ ומעברי זום
- **ממצא שתוקן (`FADE_STUCK`):** במעבר איטי לכדור הארץ נתקע מסך הדעיכה השחור (`fadeOp` של `0.624` ו־`0.667`); בקובץ `adapters/67-globe.js` הוחלף צעד הדעיכה לשעון קיר אמיתי (`t0 = performance.now()`), נוסף מאזין `Escape` בשלב הלכידה עם סימון טיפול, ונוספה תקרת רזולוציית פיקסלים (`DPR`) לכדור.
- **אימות חי (`polish_s4_bigeye_globe.js`):** נבדקו `4` גבהי זום (`200`, `800`, `2200`, `5500` מ׳ — אחוז חושך `0%–3.7%`, אחידות `11.2%–33%`) וכן `2` מחזורי מעבר מלאים בין יום ולילה בכדור הארץ ובחזרה לעיר עם תוויות `ישראל`/`אשדוד` גלויות (`0` ממצאים; צילומים `s4_bigeye_5500m.jpg`, `s4_globe_day.jpg` מאומתים).

### שלבים 5, 6, 7 ו־9 (`F84–F87`, קומיטים `31ab7d7`, `6342144`, `b35ff74`, `724e193`)
- **שלב 5 שחמט (`F84`):** נבדקו `4` רמות המנוע (`easy` `80` חצאי מהלכים, `mid` מט ב־`60` חצאי מהלכים, `strong` ו־`champ` `14` חצאי מהלכים), `22/22` תרגילים, `6` פרקי לימוד וממשק חי ב־`360×800` (`s5_chess_game.jpg`), ותוקנה כפילות עברית (`"למה מה שהמנוע"` -> `"למה שהמנוע"`) בקובץ `mods/chess/ui.js` בהצלחה.
- **שלב 6 מצב השוואה (`F85`):** בקובץ `adapters/69-compare.js` נוספה פונקציית `syncTopOffsets()` למניעת חפיפה כשהסרגל נכרך לשתי שורות ב־`360×800`, הוסתרה הודעת ההיכרות מאחורי ההגדרות והוצגה הודעת סירוב מיקום מפורשת (`0` ממצאים לאורך ולרוחב; צילומים `s6_cmp_portrait_360x800.jpg`, `s6_cmp_landscape_844x390.jpg` מאומתים).
- **שלב 7 ממשק ותצוגת מידע (`F86`):** הוסרו כל `15` ממצאי החיתוך והחפיפה (`15 -> 0`) ב־`360×800`, `844×390` ו־`768×1024` ביום ובלילה (`host.css`, `01-version-hud.js`, `80-spacex-a27-world-orchestrator.js`; צילומים `s7_phone_360x800_noon.jpg`, `s7_phone_360x800_night.jpg`, `s7_tablet_768x1024_noon.jpg` מאומתים).
- **שלב 9 דיוק נתונים להארז ונורדאו 13 (`F87`):** בקובץ `js/game.js` נוסף תג `"משוער"` לכל מקור שאינו מדוד (כולל כל `11` הקודים הלא־מדודים) והוצגה שורת `"פירוט מקור"` מתוך `YZ_BOVR[id].note` ל־`6` מבנים בהארז ו־`5` מבנים בנורדאו (`13 -> 0` ממצאים; צילומים `s9_card_haerez.jpg`, `s9_card_nordau.jpg` מאומתים).

### שלב 8 (`polish_s8_perf.js`) — ביצועים, קריאות ציור, משולשים וזיכרון לאורך `20` דקות
- **תוצאה (`PASS` · `POLISH_S8_PERF.json`):** לאורך `20` דקות במחזורי `walk -> dev -> car -> walk` בטלפון `412×915` (`tier=medium`) עם איסוף זבל מיוצב: זיכרון התחלה `76.5 MB` -> סיום `97.2 MB` (**יחס `1.27x < 1.30x`**, ומרגע סיום חימום האריחים מדקה `6` עד דקה `20` עלייה שולית של `96.1 -> 97.2 MB` בלבד, כלומר **`1.01x`**).
- **מדדי עיבוד ומשאבי גרפיקה:** ממוצע קריאות ציור `124` (מקסימום `160`), ממוצע משולשים `296,541` (מקסימום `397,091`), קצב פריימים ממוצע ב־`SwiftShader` תוכנתי `2.3`, גאומטריות `178 -> 178` (`0` דליפה ב־`14` דקות), טקסטורות `80 -> 80` (`0` דליפה), אפס תקלות תוספים (`faults=0`) ואפס שגיאות (`errs=0`).

### שלב 10 (`03.12.2026 06:37`) — רגרסיה מלאה סופית ודוח `POLISH-REPORT.md`
- **אימות חוזר `deep_hunt_r12.js --after` על הקומיט האחרון (`0537837`):** **`0 findings`**, אפס תקלות תוספים (`faults: []`) ואפס שגיאות קונסול (`consoleErrs: []`).
- **בדיקות יחידה וסנכרון (`14/14 PASS`, `TOTAL_FAILS=0`):** `test-night-fixes` (`176/176`), `test-map2d` (`22/22`), `test-gates` (`25/25`), `test-globe` (`18/18`), `test-compare-pose` (`25/25`), `test-chess-engine` (`16/16`), `test-chess-mentor` (עבר), `test-chess-lessons` (`22/22`), `test-sean-heights` (`4,816` מבנים), `test-sanity` (`0/20,680`), `test-lab-checks` (`30/30`), `test-lab-dispose` (`15/15`), `sync-copies --check` (`48/48`, `0` הבדלים), ו־`decisions_ledger.py verify` (`OK`, `6` רשומות).
- **בדיקה תקנית (`standard.js --settle-gc`):** ריצה נקייה בשלב `1` עברה **`16/16` (`100%`)** (`load=7.18s`, `heap 82.1 -> 102.3 MB = 1.25x`, `0` תקלות, `0` שגיאות); ריצת הסיום (`06:28–06:34`, בחפיפה מתועדת עם שני מחזורי `Kav gym` של `243` שניות ב־`06:25:42–06:29:45` ו־`06:30:43–06:34:46`) עברה **`15/16`** (`15/15` פונקציונלי, `heap 80.9 -> 112.2 MB = 1.39x < 1.5x`, `faults=0`, `errors=0`, `load=27s` בעומס `Ollama`).
- **דוח סיכום מרוכז:** נכתב `POLISH-REPORT.md` עם מספרי לפני ואחרי, `17` צילומי מסך מאומתים (`137 < 200` סה״כ בתיקיית `shots/`) ורשימת הקומיטים המלאה הממתינה לאישור `"תעלה"` של אריאל.

---

## בלוק 10 (`03.12.2026 07:05`, נתיב `l029`, ענף `ag/night-playtest`, קומיט `a71d2e4`)

### אימות פתיחת בלוק (`deep_hunt_r12.js --after` על HEAD `a71d2e4`)
- **תוצאת אימות מקומי נקי (`ag/night-playtest` `a71d2e4`, אפס שינויים לא שמורים בקבצים מנוטרים, מקומי בלבד ללא דחיפה):** `deep_hunt_r12.js --after` עבר עם **`0 findings`**, אפס תקלות תוספים (`faults: []`) ואפס שגיאות קונסול (`consoleErrs: []`).

### בדיקות מעקב ואימות לממצאי סבב ב של בצלאל (`3`, `6`, `7`, `8` — ללא תיקון מצידנו, `test-night-fixes.js --strict-betzalel`)
| ממצא בצלאל | תוצאה מול HEAD | פירוט בדיקת האימות בקוד (`test-night-fixes.js`) |
|---:|---:|---:|
| ממצא `3` — שדה רחוק בחללית (`2–12` ק״מ) | נכשל (`FAIL`) | בדיקת חיבור שדה רחוק (`41-far.js`) ו־`YZFar.view` / `cam.far` דינמי (`55-aviation.js`): `farForSpaceship=false`, `aviationDynamicFarAndView=false` (טיוטה ב־`PROPOSED/finding-3-spaceship-farfield.md`) |
| ממצא `6` — תקציב קריאות ומשולשים ברכב (`car_10s`) | נכשל (`FAIL`) | בדיקת חוזה `update()` ב־`14-drawcall-coalescer-120gate.js` והעברת `levels`/`tier` ל־`ocean.js`: `coalescerHostUpdate=false`, `oceanTierLod=false` (טיוטה ב־`PROPOSED/finding-6-car-render-budget.md`) |
| ממצא `7` — מחזור חיי זיכרון ושחרור משאבי `GPU` | נכשל (`FAIL`) | בדיקת `geometry.dispose()` ביציאה מסירה (`45-maritime.js`), ניקוי `activeHandles` בפירוק אריח (`14-drawcall-coalescer-120gate.js`), ו־`dispose()` ב־`52-procgen.js`: `boatGeomDispose=false`, `coalescerTilePrune=false`, `procgenInstancedDispose=false` (טיוטה ב־`PROPOSED/finding-7-memory-lifecycle.md`) |
| ממצא `8` — טעינה קרה ותקציב בקשות סקריפטים | נכשל (`FAIL`) | דחיית אתחול מקומית פעילה (`localDeferBoot=true`, `7.18s`), אך `index.html` עדיין טוען `102` תגיות `<script>` לא־מאוחדות (`indexScriptTags=102`, יעד איחוד `<= 30` לטעינה סלולרית/מרוחקת) |

### ציד עומק סבב `13` (`deep_hunt_r13.js` — הסתרת לשונית, המתנת `30` דק׳, סיבוב מסך ורשת איטית/אופליין) — `6` כשלים חיים -> `3` תיקוני `TDD` (`F88–F90`) -> `0 findings`
- **ממצאים לפני התיקון (`deep_hunt_r13.js`):**
  1. **ממצא `88` (`js/game.js`):** במעבר לשונית (`visibilitychange` `hidden`) נתקעו מקלדת (`keys=1`), ג׳ויסטיק מגע (`joy=true, y=1`) ולחצן פעולה (`up=true, #bA.hold=true`); וב־`blur` נתקעו ג׳ויסטיק (`joy=true, x=1`) ולחצן `#bB` (`down=true, bBHold=true`).
  2. **ממצא `89` (`host/host.js` + `adapters/62-telemetry.js`):** לאחר המתנה של `30` דק׳ בלשונית מוסתרת, שעון הזמן האמיתי (`world.clock.real`) נשאר מפגר ב־**`1,802.7` שניות** (`06:40` במקום `07:14` בצילום `dh13_globe_844_before.jpg`); בנוסף `62-telemetry.js` המשיך לדגום דגימות סרק (`+1` כל `2` שניות) כשהלשונית מוסתרת.
  3. **ממצא `90` (`adapters/67-globe.js` + `adapters/64-map.js` + `adapters/69-compare.js`):** מצביעי גרירה/מגע נתקעו לאחר `blur` הן בכדור הארץ (`ptrAfterBlur: 1->1`) והן במפה (`1->1`), טוסט ישן (`#toast`) נשאר מעל כדור הארץ, ו־`#yzCmpHint` חפף לחלק התחתון של `#yzCmpSet` במצב לרוחב (`844×390`).
  4. **בדיקת אופליין ורשת איטית (`180ms` עיכוב לאריחים + חסימת רשת חיצונית + אירוע `offline`):** עברה נקייה כבר בריצה הראשונה (`slowLoadMs=6,802ms`, `wxStatus="preset"`, `posFinite=true`, `faults=0`, `errsB=0`).
- **תיקוני `TDD` (`test-night-fixes` עלה מ־`177` ל־`183/183 PASS`, מעל יעד `>= 180`):**
  - `js/game.js`: פונקציית `resetInput()` מנקה `input.keys`, ג׳ויסטיק (`joyId`/`x`/`y`/`joy`/`knob`), לחצני `#bA`/`#bB` (`up`/`down`/`.hold`) ו־`drags` הן ב־`blur` והן ב־`visibilitychange`.
  - `host/host.js` + `62-telemetry.js`: מאזין `visibilitychange` בחזרה ללשונית מאפס `lastT` ומעדכן מיד `world.clock.date = new Date(); applyEnvAll()` במצב שעון אמיתי; ו־`62-telemetry.js` עוצר `sample()` ו־`flush(false)` כש־`document.hidden` פעיל.
  - `67-globe.js` + `64-map.js` + `69-compare.js`: ניקוי מצביעים ב־`blur`/`visibilitychange` עם הסרת מאזינים ב־`dispose()`, הסתרת `#toast` בכניסה לכדור הארץ, והסתרת `#yzCmpHint` בזמן פתיחת `#yzCmpSet`.
- **אימות חי אחרי התיקון (`deep_hunt_r13.js --after`):** **`0 findings`**, אפס תקלות (`ctxAFaults: []`, `offlineRes.faults: []`) ואפס שגיאות (`consoleErrs: []`, `errsB: []`); שעון חזר מפיגור `1,802.7s` אל `2.9s`, כל המצביעים והבקרות התאפסו ל־`0`/`false`, ואומת ויזואלית ב־`shots/dh13_globe_844_after.jpg` ו־`shots/dh13_cmp_844_after.jpg`.

### סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`07:16`, `upgraded.js --phase cities --cities-set block18`) — `5/5 PASS`, `0` שגיאות JS
- *(הערה: סט `block17` — לפיד, מכבים, עשרת/גדרות, ינוב — כבר נסרק ב־`04:10` ותועד לעיל; לכן נסרקו `4` יישובים חדשים לגמרי שלא הופיעו ב־`HUNT_LOG.md` תחת `block18`, עם `shots/` = `120 < 200` בצילומי JPEG דחוסים.)*

| יישוב חדש | תוצאה | פירוט |
|---:|---:|---:|
| יד בנימין (מרכז, אריח `181_633`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `123`, הליכה `3.4m`, חושך `0%`, צילום `shots/stageb_city_yadbinyamin.jpg` שמור |
| נורדיה (מרכז, אריח `188_690`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `131`, הליכה `3.7m`, חושך `0%`, צילום `shots/stageb_city_nordiya.jpg` שמור |
| בת חפר (מרכז, אריח `199_693`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `52`, הליכה `6.5m`, חושך `0%`, צילום `shots/stageb_city_bathefer.jpg` שמור |
| מתן (מרכז, אריח `196_672`) | עבר (`PASS`) | טעינה מלאה `loaded=true`, גובה `1m`, מבנים קרובים `102`, הליכה `6m`, חושך `0%`, צילום `shots/stageb_city_matan.jpg` שמור |
| תקינות קונסול ושגיאות | עבר (`PASS`) | אפס שגיאות קונסול ואפס כשלונות בסריקה (`errs=0`, `totalFails=0`) מאומת |

- **אימות ויזואלי של ארבעת יישובי `block18`:** כל ארבעת הצילומים אומתו ויזואלית (`0%` חושך, `0` חפיפות HUD, `0` שגיאות JS): `מתן` (`102` מבנים, שדרת בניינים חדה עם מזגנים ומרפסות), `נורדיה` (`131` מבנים, בתי רעפים אדומים, גדר חיה והודעת `"2 קומות · 136 מ״ר"`), `בת חפר` (`52` מבנים, שדרת בתי היישוב והמפה המוקטנת), ו־`יד בנימין` (`123` מבנים וגגות רעפים). סה״כ **`68` ערים ויישובים ישראליים אמיתיים** מעבר לאשדוד אומתו עד כה ב־`HUNT_LOG.md`.

### בדיקה תקנית נקייה (`07:17–07:19`, `standard.js --settle-gc`, `RAM=4293MB`, ללא `Kav gym`) — `16/16 (100%)`
- **תוצאות:** **`16/16 (100%)`** — טעינה **`7.55s < 20s`**, זיכרון **`87.2MB -> 104.9MB` (`1.20x <= 1.30x`)**, הליכה `6.35m`, רכב `8.2m` (`dark 11.3%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 2.2%, uniform 8.8%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).


## סבב ציד עומק 14 (`03.12.2026 07:35–07:56`, נתיב `l029`, ענף `ag/night-playtest` · `F91–F94` + `block19` -> `72` יישובים + `standard.js` `16/16`)

- **ציד עומק סבב `14` (`deep_hunt_r14.js` — עמדת שחמט, מתאם מצלמה, חפיפות `HUD`/`toast`/`yzNotices`, ומחזורי חיי `audio`/`kotel`/`life-lite`/`spacex`/`weather`):**
  - **לפני תיקון (`before`):** אותרו **`17` ממצאים חיים** (`0` תקלות תוספים, `0` שגיאות קונסול) וכן חפיפה חזותית שאומתה בצילום `dh14_tab_768_after.jpg` בין `#yzNotices` לבין `#toast`.
  - **תיקוני שורש ב־`TDD` (`RED 8 -> GREEN 191/191 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `91` (`adapters/lab/93-chess-station.js`):** הרחבת `overlayOpen()` לחסימת `#yzChessSit` ומקש `G` כשפתוחים חשבון (`yz-acct-open`/`#yzAcctP`), כרטיס בניין (`yz-card-open`/`#card`), מגירת `⋯` (`#yzMore.open`), שיח דמויות (`#npcDlg`), פאנל גרסה (`#yzw-version-panel`) או מגירת `SpaceX` (`#yzw-spacex-a27-drawer`); סגירת כל הפאנלים הפתוחים ב־`sit()` (`closePanelsForChess()`) ושחזור `cam.near`/`cam.fov` ב־`leave()`; הוספת `#yzChessSitCss` (הסתרה מיידית ב־`CSS` + מיקום נמוך ובטוח במסכי רוחב `max-height:480px`: `top: 110px -> 288px` ב־`844×390`), עם ניקוי ב־`dispose()`.
    2. **ממצא `92` (`host/host.css`, `adapters/63-hud-clean.js`, `adapters/80-spacex-a27-world-orchestrator.js`):** הסתרת `#yzHUDp` בזמן `body.yz-toast-open` (פתר חפיפה חזותית ב־`844×390` וב־`768×1024`), הסתרת `#toast` בזמן ש־`#yzNotices` פעיל (`body:has(#yzNotices:not(:empty)) #toast`), הסתרת תווית ומגירת `SpaceX` בזמן ישיבה בשחמט (`body.yz-chess`), וסגירת `#card`/`yz-card-open`/`#npcDlg` בפתיחת `#yzMore` או מגירת `SpaceX`.
    3. **ממצא `93` (`adapters/35-camera.js`):** חסימת מקשי `KeyV`/`F5` כשפתוחים `#card` (`yz-card-open`), `#yzw-version-panel` או `#yzw-spacex-a27-drawer`; תיקון `dispose(world)` לשחזור גם `fov` (`68 -> 72` בפורטרייט) וגם `near` (`0.3`) דרך `restoreNearFov()` וניקוי `C.pos`/`C.look`.
    4. **ממצא `94` (`adapters/60-audio.js`, `adapters/jlm/01-kotel.js`):** הגנת `if (!A.au) return null;` ב־`pushEnv`, הגנת מרוץ `gen` ב־`init()`, וניקוי `A.pushEnv`/`A.world.audio` ב־`dispose()` (מנע קריסת `TypeError` בקריאת `world.audio.env()` אחרי השבתת `audio`); איפוס `S.tried = 0; S.tick = 0;` ב־`dispose()`, ב־`init()` ובהתרחקות מעבר ל־`FAR_M` ב־`01-kotel.js` (מנע נעילה צמיתה אחרי `400` ניסיונות).
  - **אחרי תיקון (`deep_hunt_r14.js --after`):** **`0 findings`**, `0` תקלות תוספים (`faults=0`), `0` שגיאות קונסול (`consoleErrs=0`); אומת ויזואלית ב־`shots/dh14_land_844_after.jpg` ו־`shots/dh14_tab_768_after.jpg`.

- **סריקת `4` יישובים חדשים צפופים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block19`):** **`5/5 PASS`, `0` שגיאות JS** (אומתו ויזואלית — סה״כ **`72` ערים ויישובים ישראליים אמיתיים** מעבר לאשדוד):

| יישוב (`block19`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | הליכה | אחוז חושך | תוצאה וצילום |
| ---: | ---: | ---: | ---: | ---: | ---: |
| נווה ימין (מרכז) | `192_676` (`482` מבנים) | `131` | `0.9m` | `2.8%` | `PASS` (`shots/stageb_city_neveyamin.jpg`) |
| כפר שמואל (מרכז) | `190_643` (`272` מבנים) | `74` | `0.2m` | `0%` | `PASS` (`shots/stageb_city_kfarshmuel.jpg`) |
| בית עריף (מרכז) | `193_655` (`584` מבנים) | `174` | `4.4m` | `0%` | `PASS` (`shots/stageb_city_beitarif.jpg`) |
| בני עי״ש (מרכז) | `176_632` (`96` מבנים) | `85` | `4.9m` | `0.2%` | `PASS` (`shots/stageb_city_bneiayish.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `07:55`, `RAM 3422MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`8.64s < 20s`**, זיכרון **`77MB -> 104MB (1.35x < 1.5x)`**, הליכה `9.32m`, רכב `9.11m` (`dark 2.4%`), רחפן `32.5m -> 20.3m`, העין הגדולה (`dark 0.7%, uniform 7.4%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1407.6 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).


## סבב ציד עומק 15 (`03.12.2026 08:03–08:16`, נתיב `l029`, ענף `ag/night-playtest` · `F95–F97` + `block20` -> `76` יישובים + `standard.js` `16/16`)

- **ציד עומק סבב `15` (`deep_hunt_r15.js` — העין הגדולה `40-dev.js`, חפיפת עמודת שמאל במצב `dev`, בלעדיות `#card`/`#npcDlg`, תקינות `setTime({ ymd })` ו־`spawn()`, אחסון `w27.mine` פגום ו־`?at=Infinity`):**
  - **לפני תיקון (`before`):** אותרו **`9` ממצאים חיים** (כולל קריסת אתחול מלאה `PAGEERROR` כאשר `localStorage['w27.mine']` פגום) וכן חפיפה חזותית בצילומי `dh15_dev_leg_360_before.jpg` ו־`dh15_dev_leg_844_before.jpg` בין `#yzGlobeB` לבין `#yzBadge` (`15:57`) ו־`#yzw-version-badge` (במסך רוחב `844×390` כפתור `🌍 כדור` הוסתר לגמרי מתחת לתג הגרסה).
  - **תיקוני שורש ב־`TDD` (`RED 9 -> GREEN 200/200 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `95` (`adapters/40-dev.js`, `host/host.css`):** בדיקת `e.target !== cv` במאזין גלגלת העכבר `D.wh` (מנע חטיפת גלילה בתוך `#card`/`#menu`/`#yzSheet`: `dist 260->260`, `prevented=false`); הוספת `D.blurFn`/`D.visFn`/`D.resFn` (ניקוי `GS.ptr` ב־`blur`/`visibilitychange`: `1->0`, והסרת מאזינים + שחזור `W.root.visible`/`pr0`/`D.rcap`/`D.draw`/`D.srchOpen` ב־`dispose()`); מיקום דינמי `syncLegPos()` ל־`#yzLeg` מעל `#yzDevBar` גם כשחיפוש `#yzSrch` נכרך לגובה `175px` (`legBottom 611 < barTop 617`); סגירת פאנלים מתחרים ב־`showPlotCard()`; והפרדה אנכית נקייה ב־`host.css` ל־`#yzGlobeB`, `#yzBadge` ו־`#yzw-version-badge` במצב `body[data-yz-mode=dev]` גם בפורטרייט (`360×800`) וגם ברוחב (`844×390`, `max-height:420px`).
    2. **ממצא `96` (`js/game.js`, `host/host.js`, `adapters/60-account.js`):** סגירת כרטיס הבניין (`closeCard()` / `yz-card-open`) בפתיחת `#menu`, `#bMine`, `#bEnv` ו־`openSheet()`; סגירת פאנלים מתחרים ב־`showCard()` וחסימת `tap()` כשפתוחים `#menu`/`#env`/`#mine`/`#yzSheet`/`#yzMore`/`#npcDlg`/`version`/`spacex`/שחמט; וסגירת `G27NPC.ui` (`#npcDlg`) בפתיחת `#yzAcct` + ניקוי `A.iv` ב־`dispose()` ב־`60-account.js`.
    3. **ממצא `97` (`host/host.js`, `js/game.js`):** אימות `Number.isFinite(y/mo/d)` וטווחים חוקיים ב־`setTime({ ymd })` ו־`o.date` ב־`host.js` (מנע הפיכת השעון ל־`Invalid Date` והשמש ל־`NaN`); איפוס `YZW.intro.on=false` וסנכרון מיידי של `YZW.world.player.pos`/`heading` ב־`spawn()` (`distSync: 636.19m -> 0m`); עטיפת קריאת ושמירת `localStorage['w27.mine']` ב־`try/catch` + `Array.isArray` (מנע קריסת אתחול `PAGEERROR`); ואימות `Number.isFinite(E) && Number.isFinite(N)` לפרמטר `?at=` בשני הקבצים.
  - **אחרי תיקון (`deep_hunt_r15.js --after`):** **`0 findings`**, `0` תקלות תוספים (`faults=0`), `0` שגיאות קונסול (`errs=0`) כולל אתחול נקי עם `w27.mine` פגום ו־`?at=Infinity,Infinity` (`bootedB=true, mineSize=0, posFinite=true`); אומת ויזואלית ב־`shots/dh15_dev_leg_360_after.jpg` ו־`shots/dh15_dev_leg_844_after.jpg` (עמודת שמאל מלאה ומופרדת ללא חפיפה אחת).

- **סריקת `4` יישובים חדשים צפופים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block20`):** **`5/5 PASS`, `0` שגיאות JS** (אומתו ויזואלית — סה״כ **`76` ערים ויישובים ישראליים אמיתיים** מעבר לאשדוד):

| יישוב (`block20`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | הליכה | אחוז חושך | תוצאה וצילום |
| ---: | ---: | ---: | ---: | ---: | ---: |
| חגור (מרכז) | `195_672` (`124` מבנים) | `76` | `3.8m` | `0%` | `PASS` (`shots/stageb_city_hagor.jpg`) |
| בני עטרות (מרכז) | `192_658` (`82` מבנים) | `68` | `4.6m` | `0%` | `PASS` (`shots/stageb_city_bneiatarot.jpg`) |
| כפר ביל״ו (מרכז) | `183_642` (`56` מבנים) | `26` | `6.5m` | `0%` | `PASS` (`shots/stageb_city_kfarbilu.jpg`) |
| מגשימים (מרכז) | `189_660` (`32` מבנים) | `1` | `8.7m` | `0%` | `PASS` (`shots/stageb_city_magshimim.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `08:15`, `RAM 3407MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`8.26s < 20s`**, זיכרון **`75.3MB -> 104MB (1.38x < 1.5x)`**, הליכה `6.89m`, רכב `7.15m` (`dark 13.4%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 1.9%, uniform 8.3%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1353.6 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).


## סבב ציד עומק 16 (`03.12.2026 08:20–08:39`, נתיב `l029`, ענף `ag/night-playtest` · `F98–F100` + `block21` -> `80` יישובים + `standard.js` `16/16`)

- **ציד עומק סבב `16` (`deep_hunt_r16.js` — עמידות אתחול מול `localStorage` ופרמטרי `URL` פגומים, אימות `API` של המארח, מרוץ `initPlugin` אסינכרוני, ומחזורי חיי `maritime`/`aviation`/`physics`/`vegetation`/`procgen`/`life-lite`/`assets` וגיליון `#yzSheet`):**
  - **לפני תיקון (`before`):** אותרו **`7` ממצאים חיים** + דריסת `ariel-a1` בהפעלה חוזרת של `assets`: (א) `localStorage['yzw.off'] = '123'` הקריס את `host.js` בטעינת הקובץ (`PAGEERROR: number 123 is not iterable`) וחיסל את `window.YZW`; (ב) `YZW.setTier('bogus')` / `?tier=bogus` הקריס עם `Cannot read properties of undefined (reading 'lvl')`; (ג) `setTime({ min: NaN, rate: NaN })` ו־`setWeather({ windSpeed: NaN, cloud: 9, rain: -5, visibility: -10 })` הזריקו `NaN` וערכים מחוץ לטווח לשעון, לשמש ולמזג האוויר; (ד) השבתת תוסף אסינכרוני בזמן `state === 'loading'` הדליפה קבוצת `THREE.Group` יתומה בסצנה ומאזין `env` פעיל; (ה) `48-vegetation.js` השאיר `V.slots=1753` ו־`V.pending` ב־`dispose()`; (ו) `52-procgen.js` לא פלט `bus.emit('lamps', [])` ב־`dispose()`; (ז) הפעלה חוזרת של `56-assets.js` הסתירה את `ariel-a1` והציגה את `car_sedan` במקומה.
  - **תיקוני שורש ב־`TDD` (`RED 9 -> GREEN 209/209 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `98` (`host/host.js`):** עזר `lsArr()` לאימות מערכי `localStorage` (`yzw.off` / `yzw.on`) ומצב שמור `savedMode`; אימות `setting`/`t` ב־`setTier()`/`applyTier()` עם נפילה בטוחה ל־`auto`/`medium`; אימות `Number.isFinite` וגבולות ב־`setTime()`, ב־`?t=HH:MM` וב־`setWeather()`; ותיקון טעות שיוך ב־`MODE_PLUGIN_HINT` (`spaceship: 'aviation'`, `drone: 'physics'`).
    2. **ממצא `99` (`host/host.js`):** הוספת מונה דור `rec._gen` ב־`initPlugin()` וב־`stopPlugin()` כך שתוסף אסינכרוני שהושבת או הוחלף בזמן טעינה מתנקה במלואו (אפס קבוצות יתומות, אפס מאזינים דולפים, אפס תקלות).
    3. **ממצא `100` (`adapters/48-vegetation.js` + `preview/` מסונכרן `48/48`, `adapters/52-procgen.js`, `adapters/56-assets.js`, `adapters/10-physics.js`):** איפוס `V.slots=0`, `V.lightT=0`, `V.pending.clear()` ומונה דור `V.gen` ב־`48-vegetation.js`; פליטת `YZW.bus.emit('lamps', [])` ומונה דור `G.gen` ב־`52-procgen.js`; הגנה מפני הסתרת `ariel-a1`/`ariel-a1-beam`, שחרור גאומטריה/חומרים ואיפוס `S.car=null` ב־`56-assets.js`; ובדיקת `W.collide` + `W.buildingAt` בכניסה לרחפן ב־`10-physics.js` למניעת השקה בתוך קיר בניין.
  - **אחרי תיקון (`deep_hunt_r16.js --after`):** **`0 findings`**, `0` תקלות תוספים (`faults=0`), `0` שגיאות קונסול (`errs=0`), כולל אתחול נקי מלא עם `yzw.off=123`, `yzw.on={}`, `yzw.tier="bogus"`, `yzw.mode=999` ו־`?tier=bogus&t=99:99` (`bootedB=true, hasYZW=true, tier=medium, dateValid=true, sunFinite=true`); אימות ויזואלי מלא של `#yzSheet` ב־`shots/dh16_sheet_360_after.jpg` ו־`shots/dh16_sheet_844_after.jpg` (`overflowX=0`, `#yzX` גלוי).

- **סריקת `4` יישובים חדשים צפופים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block21`):** **`5/5 PASS`, `0` שגיאות JS** (אומתו ויזואלית — סה״כ **`80` ערים ויישובים ישראליים אמיתיים** מעבר לאשדוד):

| יישוב (`block21`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | הליכה | אחוז חושך | תוצאה וצילום |
| ---: | ---: | ---: | ---: | ---: | ---: |
| רמות השבים (מרכז) | `188_674` (`365` מבנים) | `85` | `4.0m` | `2.6%` | `PASS` (`shots/stageb_city_ramothashavim.jpg`) |
| בית עובד (מרכז) | `178_647` (`361` מבנים) | `118` | `1.0m` | `1.2%` | `PASS` (`shots/stageb_city_beitoved.jpg`) |
| כפר הס (מרכז) | `192_682` (`360` מבנים) | `146` | `4.4m` | `0%` | `PASS` (`shots/stageb_city_kfarhess.jpg`) |
| גני הדר (מרכז) | `184_643` (`271` מבנים) | `125` | `4.9m` | `0%` | `PASS` (`shots/stageb_city_ganeyhadar.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `08:36`, `RAM 3386MB`, ללא `Kav gym`):** **`16/16 (100%)`** — טעינה **`8.18s < 20s`**, זיכרון **`82.4MB -> 99.8MB (1.21x <= 1.3x)`**, הליכה `7.16m`, רכב `7.15m` (`dark 13.4%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 1.7%, uniform 8.3%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1407.6 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).


## בלוק 11 · סבב ציד עומק 17, ליטוש שחמט וסריקת יישובי `block22` (03.12.2026 08:55–09:16)

- **אימות חוזר לסבב `16` (`deep_hunt_r16.js --after` על הקוד הסופי):** **`0 findings`** (`0` תקלות תוספים, `0` שגיאות קונסול, כל הבדיקות של `F98–F100` עוברות נקי).
- **סקריפט ציד חדש (`deep_hunt_r17.js`) — `7` ממצאים חיים לפני תיקון ← `0 findings` אחרי תיקון (`0` תקלות, `0` שגיאות קונסול):**
  - **ממצא `F101` (`adapters/63-hud-clean.js`):** תפריט `#yzMore` לא הוסתר ב־CSS בזמן ישיבה בשחמט (`body.yz-chess`), ולחיצת `Escape` על `#yzMore` דלפה למאזין שרטוט מגרש (`40-dev.js`). תוקן עם כלל `body.yz-chess #yzMore{display:none!important}` ומאזין `Escape` בשלב לכידה (`capture`) שמסמן `e._yzHandled = true` ועוצר פעפוע.
  - **ממצא `F102` (`mods/chess/ui.js`):** ערך פגום במפתח האחסון `yzw.lab-chess-station.done = "123"` הקריס את לשונית האימון (`number 123 is not iterable`). תוקן עם בדיקת `Array.isArray` בתוך `doneSet()` ואימות `Number.isFinite(+o.level)` בתוך `load()`; לשונית האימון מציגה `22` תרגילים תקינים גם מול אחסון פגום (`shots/dh17_chess_train_after.jpg`).
  - **ממצא `F103` (`mods/plugins/buildings/plugin.js` ו־`host/host.css`):** תוויות מגדלי הדקל (`#yzBldLbl`) זלגו מעל מפה דו־ממדית, כדור הארץ, השוואה, פנים מבנה ושחמט, וטעינת חזות אסינכרונית לא בדקה `!S.on` לאחר `await`. תוקן ב־CSS וב־`updLabels()`, נוספה בדיקת `!S.on` ושמירת `null` על `standalone`; נבדק מחזור כיבוי והפעלה מלא (`0` תקלות).
  - **ממצא `F104` (`adapters/69-gates.js`):** `YZGates.go()` קיבל `lat`/`lon` לא תקינים (`NaN`/`999`) בלי דחייה מוקדמת, והפעלה חוזרת של התוסף עם `?gate=` בכתובת הפעילה טלפורט חוזר. תוקן להחזרת `{ ok: false, why: 'bad-coords' }` ודגל `urlHandled` חד־פעמי.
  - **ממצא `F105` (`adapters/60-account.js`):** נתוני חשבון פגומים באחסון המקומי (`w27.acct = '{"guest":{"height":"bad"}}'` או `'null'`) גרמו לקריסת `v.height.toFixed is not a function` (`fault` בתוסף `account`) ולכישלון שמירה ב־`store.set()`, ומאזין ה־`Escape` רץ בשלב בעבוע ללא `e._yzHandled`. תוקן עם אימות אובייקט רגיל ב־`store.get()`, נרמול וגידור גובה סופי `[1.45, 2.05]` ב־`avatar()`, ומאזין `Escape` בשלב לכידה עם `e._yzHandled = true` וניקוי תואם ב־`dispose()`.
  - **ממצא `F106` (ליטוש שלב `5` — הגהת עברית בשחמט והסתרת תגיות דמויות):** נבדקו כל מחרוזות העברית בארבעת קובצי השחמט (`engine.js`, `mentor.js`, `lessons.js`, `ui.js`) ומתאם העמדה (`93-chess-station.js`), ותוקנו `2` טעויות מין דקדוקי למלכה: ב־`mentor.js:240` (`gn(B.type, 'שלו', 'שלה')` במקום `'שלו.'`) וב־`ui.js:183` (`'מלכה לבנה'`/`'מלכה שחורה'` ב־`aria-label` במקום `'לבן'`/`'שחור'`). בנוסף הוסתרו `.npcTag`/`.npcBub`/`#npcDlg` תחת `body.yz-chess` ב־`host/host.css`.
  - **בדיקות שולחן השחמט, סיבוב מסך ופרמטרים משולבים ב־`deep_hunt_r17.js`:** החלפת שכבת איכות (`low` → `medium`) ושעה (`night` → `noon`) בזמן ששולחן השחמט והמנטור פתוחים — השולחן נשאר פתוח ותקין (`0` תקלות); `#card` ו־`#npcDlg` נבדקו בסיבוב `360×800 → 844×390 → 360×800` (`6/6` בתוך המסך עם `overflowX=0`); כתובת משולבת `?at=Infinity,NaN&t=99:99` אתחלה למיקום ושעה תקינים (`posFinite=true`, `hrValid=true`).
- **משחק מלא מול מנוע השחמט בכל `4` הרמות (`test-chess-engine.js` `16/16`, `test-chess-lessons.js` `22/22`, `test-chess-mentor.js` `39/39`):**
  - רמה `0` (`קל`): סיום תקין ב־`mate` תוך `34` חצאי־מהלכים (`17` מהלכי מנוע, `0` כפילויות עברית).
  - רמה `1` (`בינוני`): סיום תקין ב־`mate` תוך `28` חצאי־מהלכים (`14` מהלכי מנוע, `0` כפילויות עברית).
  - רמה `2` (`חזק`): סיום תקין ב־`mate` תוך `34` חצאי־מהלכים (`17` מהלכי מנוע, `0` כפילויות עברית).
  - רמה `3` (`חיפוש ארוך ביותר`): סיום תקין ב־`mate` תוך `32` חצאי־מהלכים (`16` מהלכי מנוע, `0` כפילויות עברית).
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block22`, `5/5 PASS`, `0` שגיאות JS — סה״כ `84` יישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block22`) | תוצאה | מבנים קרובים | מרחק הליכה | אחוז חושך | צילום מסך מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב נטעים (מרכז) | הצלחה (`PASS`) | כמות `89` מבנים | מרחק `3m` | חושך `1.5%` | קובץ `shots/stageb_city_netaim.jpg` |
| יישוב משמרת (מרכז) | הצלחה (`PASS`) | כמות `100` מבנים | מרחק `4.4m` | חושך `0%` | קובץ `shots/stageb_city_mishmeret.jpg` |
| יישוב נווה ירק (מרכז) | הצלחה (`PASS`) | כמות `62` מבנים | מרחק `4.9m` | חושך `0%` | קובץ `shots/stageb_city_neveyarak.jpg` |
| יישוב בני ציון (מרכז) | הצלחה (`PASS`) | כמות `67` מבנים | מרחק `6m` | חושך `0%` | קובץ `shots/stageb_city_bneizion.jpg` |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `09:15`, `RAM 6296MB`, ללא `Kav gym`):** **`16/16 (100%)`** — טעינה **`6.93s < 20s`**, זיכרון **`80.9MB -> 102.9MB (1.27x <= 1.3x)`**, הליכה `5.09m`, רכב `8.2m` (`dark 11.5%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 1.9%, uniform 9%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1407.6 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות:** `test-night-fixes.js` **`222/222 PASS`** (מעל היעד `>= 218`), `test-map2d.js` **`22/22`**, `test-chess-engine.js` **`16/16`**, `test-chess-lessons.js` **`22/22`**, `test-chess-mentor.js` **`39/39`**, כל `12` בדיקות היחידה **`0` כישלונות**, `sync-copies.js --check` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות)**, ספירת צילומים `shots/` = **`120`** (`< 200`).


## סבב ציד עומק 18 (`03.12.2026 09:30–09:49`, נתיב `l029`, ענף `ag/night-playtest` · `F107–F110` + `block23` -> `88` יישובים + `standard.js` `16/16`)

- **ציד עומק סבב `18` (`deep_hunt_r18.js` — מרובה משתתפים `65-multiplayer.js`, מבוקש `66-wanted.js`, תג גרסה `01-version-hud.js`, מפה דו־ממדית `64-map.js` ו־`68-map-layers.js`, חסימת הקשות `58-npc.js` ומצופי משימות `60-missions-and-avatar-style.js`):**
  - **לפני תיקון (`before`):** אותרו **`16` ממצאים חיים** (`R18-A1..A5`, `R18-B1..B4`, `R18-C1..C3`, `R18-D1..D4`), כולל זליגת `#yzWanted`/`#yzMp`/`#yzw-version-badge` מעל שולחן השחמט (`body.yz-chess`), דליפת `Escape` בשלב בעבוע מ־`#yzMpP`, `#yzw-version-panel` ו־`#yzMap`, חוסר סגירת `#card`/`#npcDlg` בפתיחת `#yzMpP`/`#yzw-version-panel`, סגירת המפה כולה ב־`Escape` במקום חיפוש או כרטיס פתוח, חדירת הקשת סגירה של `#yzMore` אל `G27NPC.tap()`, קריסת `null` ב־`evaluateMissionStep`/`estimateHeightFromReference`, חיתוך מצופי `M02–M10` ב־`frustumCulled=true`, הרעלת `NaN`/`dt<0` ב־`66-wanted.js`, והשארת `window.YZW_VersionHUD`/`window.ESH27_MissionB` אחרי `dispose()`.
  - **תיקוני שורש ב־`TDD` (`RED 14 -> GREEN 236/236 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F107` (`adapters/65-multiplayer.js` מסונכרן `48/48` אל `preview/`, ו־`adapters/66-wanted.js`):** הסתרת `#yzMp`/`#yzMpP`/`#yzWanted` תחת `body.yz-chess`, לכידת `Escape` ב־`capture` + `stopImmediatePropagation()` עם ניקוי תואם ב־`dispose()`, סגירת `#card` (`yz-card-open`) ו־`G27NPC.ui` בפתיחת `#yzMpP`, ובלימת `dt` לא תקין (`!Number.isFinite(dt) || dt <= 0`) ב־`66-wanted.js:core.tick()`.
    2. **ממצא `F108` (`adapters/01-version-hud.js` ו־`host/host.css`):** הסתרת `#yzw-version-badge`/`#yzw-version-panel` תחת `body.yz-chess`, סגירת `#card` ו־`G27NPC.ui` מתוך `closeOtherPanels()`, לכידת `Escape` ב־`capture` + `stopImmediatePropagation()` עם ניקוי תואם ב־`dispose()`, ואיפוס `window.YZW_VersionHUD = null` ו־`S.world = null` ב־`dispose()`.
    3. **ממצא `F109` (`adapters/64-map.js` ו־`adapters/68-map-layers.js`):** לכידת `Escape` ב־`capture` + `stopImmediatePropagation()` ב־`64-map.js` עם וו `M.onEsc()` שסוגר קודם חיפוש (`ui.srch`) או כרטיס (`S.panel === 'card'`) ב־`68-map-layers.js` לפני סגירת המפה, וכן הגנות `null` מלאות ב־`renderDraw()`/`setPts()`/`plotDone()`/`tapDraw()` כש־`dev` כבוי.
    4. **ממצא `F110` (`adapters/58-npc.js`, `adapters/63-hud-clean.js`, `adapters/60-missions-and-avatar-style.js`):** הרחבת `canTap()` ב־`58-npc.js` לחסימה מול `body.yz-chess` ומול פאנלים פתוחים (`#menu`/`#env`/`#mine`/`#yzSheet`/`#yzMore`/`#yzMpP`/`#yzw-version-panel`/`#yzw-spacex-a27-drawer`) + סימון `e._yzDismissed = true` ב־`63-hud-clean.js` ובדיקתו ב־`N.pd` כדי שהקשת סגירת `#yzMore` לא תפתח שיח `NPC`; וב־`60-missions-and-avatar-style.js` כיבוי `inst.frustumCulled = false` למצופי `InstancedMesh`, הגנת `null` ב־`evaluateMissionStep`/`estimateHeightFromReference`, וניקוי `window.ESH27_MissionB = null` ב־`dispose()`.
  - **אחרי תיקון (`deep_hunt_r18.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), אומת ויזואלית ב־`shots/dh18_chess_bleed_after.jpg`.

- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block23`, `5/5 PASS`, `0` שגיאות JS — סה״כ `88` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block23`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב אחיסמך (מרכז) | אריח `190_648` (`120` מבנים) | כמות `77` מבנים | מרחק `4.6m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_ahisamakh.jpg`) |
| יישוב נחלים (מרכז) | אריח `190_662` (`100` מבנים) | כמות `57` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_nehalim.jpg`) |
| יישוב גבעת כ״ח (מרכז) | אריח `192_657` (`91` מבנים) | כמות `42` מבנים | מרחק `7.1m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_givatkoah.jpg`) |
| יישוב רינתיה (מרכז) | אריח `191_660` (`76` מבנים) | כמות `64` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_rinatya.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `09:47`, `RAM 2643MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`5.82s < 20s`** (שיא מהירות!), זיכרון `70.4MB -> 101.6MB (1.44x < 1.5x)`, הליכה `5.18m`, רכב `8.2m` (`dark 11.6%`), רחפן `32.2m -> 20.1m`, העין הגדולה (`dark 22%, uniform 19.4%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות (`faults=0`) ואפס שגיאות (`errors=0`).
- **סוויטות אימות מלאות:** `14/14` סוויטות יחידה ירוקות (`test-night-fixes` **`236/236`**, `test-map2d` `22/22`, `test-chess-engine` `16/16`, `test-chess-lessons` `22/22`, `test-chess-mentor` `39/39`), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות)**, ספירת צילומים `shots/` = **`120`** (`< 200`).


## סבב ציד עומק 19 + סריקת יישובי `block24` (`03.12.2026 10:00–10:22`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r18.js --after` על HEAD `7aac0da`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`consoleErrs=0`).
- **ציד עומק סבב `19` (`deep_hunt_r19.js`) — `11` ממצאים חיים לפני תיקון ← `0 findings` אחרי תיקון (`0` תקלות, `0` שגיאות קונסול):**
  - **ממצא `F111` (`adapters/80-spacex-a27-world-orchestrator.js` ו־`host/host.css`):** מאזין `Escape` של מגירת `SpaceX` רץ בשלב בעבוע ללא `stopImmediatePropagation()` ולכן דלף למאזינים אחרים ב־`dev`, קיצור `Alt+X` פתח את המגירה גם במצב צילום נקי (`body.yz-clean`), `dispose()` השאיר `window.ESH27UnifiedSuite` ו־`S.world`/מנועים פעילים, ותג הטלמטריה `#w27tel` (`z-index: 9999`) זלג על טקסט השחמט ב־`body.yz-chess` (אומת בצילום `shots/dh19_chess_tel_before.jpg`). תוקן עם לכידת `Escape` בשלב `capture` + `stopImmediatePropagation()`, חסימת `Alt+X` גם מול `yz-clean`/`yz-chess`, ניקוי מלא ב־`dispose()`, והסתרת `body.yz-chess #w27tel` ב־`host/host.css` (אומת ויזואלית ב־`shots/dh19_chess_tel_after.jpg`).
  - **ממצא `F112` (`adapters/34-negev-desert-biome.js`):** פונקציית `update()` בדקה את `root.YZW_worldToITM` שאינו קיים כלל בקוד ולכן ביומת הנגב לעולם לא הופעלה מדרום ל־`N=605000` (באר שבע), וב־`dispose()` נשאר `world.negevBiome` יתום. תוקן לשימוש ב־`world.coords.toRealITM || world.coords.toITM` עם העברת גובה שמש חי וניקוי `delete world.negevBiome` ב־`dispose()` — אומת חי (`E=181513, N=572758`: `negev_desert_v1`, ובחזרה לאשדוד: `coastal_ashdod`).
  - **ממצא `F113` (`adapters/62-beautyday.js` ו־`adapters/63-livestreet.js`):** ב־`62-beautyday.js` לא הייתה הגנת דור (`S.gen`) מול `setTimeout(tryClub, 0)`, לא שוחררו גאומטריות המועדון, `S.world`/`S.root`/`S.api` לא אופסו ב־`dispose()`, ו־`CLUB_HINT` הוחזר גם כשהתוסף כבוי; ב־`63-livestreet.js` לא הייתה הגנת דור (`S.gen`) מול טעינת הרכבים האסינכרונית `cars()` ו־`setTimeout(tryBuild, 0)` ולא אופסו `S.world`/`S.api`/`S.tryBuild`/`S.cars`/`S.trees`/`S.walkPts` ב־`dispose()`. תוקנו שניהם עם מונה דור `S.gen++`, שחרור גאומטריות וניקוי מלא (`0` תקלות גם במרוץ הפעלה/כיבוי מיידי).
  - **ממצא `F114` (`adapters/02-security-and-unhang-fixes.js`, `adapters/05-mapi-itm-and-dem-bridge-v2.js`, `adapters/30-atmo-lite.js`):** ב־`02-security-and-unhang-fixes.js` `installLoadingWatchdog()` התעלם מפרמטר מספרי (`8000` -> `4500`), `clearSplash()` חיפש רק `loading`/`loader`/`splash` ופספס את `#load` האמיתי שב־`index.html`, ו־`dispose()` השאיר `window.__yzwSanitizedParams`; ב־`05-mapi-itm-and-dem-bridge-v2.js` קריאה עם `NaN` הפיצה `NaN` החוצה; וב־`30-atmo-lite.js` `dispose()` השאיר `pools`/`lamps`/`stars`/`lp`/`haze` וטקסטורות `glowTex` ללא שחרור ו־`rebuildLamps()` לא היה מוגן כשהתוסף כבוי. שלושתם תוקנו ואומתו ביחידה ובדפדפן חי (`0 findings`).

- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block24`, `5/5 PASS`, `0` שגיאות JS — סה״כ `92` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block24`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב בני דרור (מרכז) | אריח `189_684` (`271` מבנים) | כמות `138` מבנים | מרחק `3.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_bneidror.jpg`) |
| יישוב כפר סירקין (מרכז) | אריח `190_664` (`395` מבנים) | כמות `67` מבנים | מרחק `6.5m` | חושך `0.1%` | הצלחה `PASS` (`shots/stageb_city_kfarsirkin.jpg`) |
| יישוב אלישמע (מרכז) | אריח `191_673` (`173` מבנים) | כמות `89` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_elishama.jpg`) |
| יישוב גבעת השלושה (מרכז) | אריח `191_666` (`160` מבנים) | כמות `92` מבנים | מרחק `5.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_givathashlosha.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `10:21`, `RAM 2888MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`8.81s < 20s`**, זיכרון **`88.2MB -> 102.5MB (1.16x <= 1.3x)`**, הליכה `5.09m`, רכב `7.15m` (`dark 13%`), רחפן `32.1m -> 19.9m`, העין הגדולה (`dark 21.1%, uniform 18.1%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1353.6 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות (`faults=0`) ואפס שגיאות (`errors=0`).
- **סוויטות אימות מלאות:** `test-night-fixes` **`250/250`** (`RED 14 -> GREEN 250/250`), `19` סוויטות יחידה נוספות ירוקות (`test-map2d` `22/22`, `test-chess-engine` `16/16`, `test-chess-lessons` `22/22`, `test-chess-mentor` `39/39`, `test-ariel-car-active` `13/13`, `test-sean-heights`, `test-gates`, `test-globe`, `test-compare-pose`, `test-kotel`, `test-sanity`, `test-gpslock`, `test-lab-*`, `test-sim`, `test-pres`, `test-night-*`), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות)**, ספירת צילומים `shots/` = **`120`** (`< 200`).


## סבב ציד עומק 20 + סריקת יישובי `block25` (`03.12.2026 10:30–10:47`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r19.js --after` על HEAD `6c2f86a`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`consoleErrs=0`).
- **ציד עומק סבב `20` (`deep_hunt_r20.js` — מתאמים שלא כוסו ב־`r1–r19`: `69-compare.js`, `70-present.js`, `53-materials-hd.js`, `61-beauty.js`, `sky/plugin/15-sky.js`, `57-ariel-car.js`, `05-safety.js`, `68-step-ecosystem-bridge.js`, `65-bina-bonah-assets.js`, `lab/59-agents.js`, `lab/60-kav.js`, `lab/69-place-itm.js`):**
  - **לפני תיקון (`before`):** אותרו **`9` ממצאים חיים** (כולל תקלת `YZW.faults` אמיתית `present:undefined:Invalid time value` וקריסת כניסה ל־`present`, דליפת **`14` קבוצות `anchor` ריקות** לתוך `world.scene` ב־`2` מחזורי `step-ecosystem-bridge`, חיתוך מצופי `ecosystem-pins-instanced` ב־`frustumCulled=true`, גרירת מצביע תקועה אחרי `blur` ב־`69-compare.js`, הפעלה מחדש של `YZHd.reload()` כשהתוסף כבוי ב־`53-materials-hd.js`, חוסר ניקוי `NaN`/`Infinity` ב־`S.drone.vx/vy/vz/yaw` ב־`05-safety.js`, אי־שחרור גאומטריות/חומרים ב־`57-ariel-car.js`/`61-beauty.js`/`15-sky.js`, והשארת `window.ESHBinaBonah` + קבלת `Infinity` ב־`65-bina-bonah-assets.js`).
  - **תיקוני שורש ב־`TDD` (`RED 14 -> GREEN 264/264 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F115` (`adapters/69-compare.js` ו־`adapters/70-present.js`):** גידור `fov` לטווח `[40, 110]` ו־`offset` לטווח `[-45, 45]` מול אחסון מקומי פגום, ניקוי גרירת מצביע ב־`blur`/`visibilitychange` וביטול טיימר `C.bootT` ב־`dispose()` ב־`69-compare.js`; והגנת תאריך לא תקין (`Number.isFinite(+world.clock.date)`) ב־`enter()` וניקוי `world.presentFrom` ב־`dispose()` ב־`70-present.js`.
    2. **ממצא `F116` (`adapters/53-materials-hd.js`, `adapters/61-beauty.js`, ו־`sky/plugin/15-sky.js` מסונכרן `48/48` אל כל `3` עותקי `15-sky.js`):** איפוס מלא של `S.world`/`S.api`/`S.started`/`S.orig`/`S.lastL` ושחזור כתמי פנסים (`poolSplit`) ב־`restoreAll()` + נפילת ברירת מחדל `TIERS[tier] || TIERS.medium` ב־`loadTier()` ב־`53-materials-hd.js`; שחרור `Z.dome.geometry` ו־`Z.mat` ואיפוס `Z.dome`/`Z.mat`/`Z.road0`/`Z.walk0` + הגנת `null` ב־`update()` ב־`61-beauty.js`; ושחרור גאומטריות וחומרים של כוכבים/שביל החלב/ירח/כוכבי לכת ב־`15-sky.js:dispose()`.
    3. **ממצא `F117` (`adapters/57-ariel-car.js` ו־`adapters/05-safety.js`):** שחרור מלא (ללא כפילויות וללא פגיעה בטקסטורות המטמון המשותפות) של כל הגאומטריות והחומרים ב־`ST.model` ו־`ST.paintStd` ב־`57-ariel-car.js:dispose()`; וניקוי `NaN`/`Infinity` גם ב־`S.drone.vx/vy/vz/yaw/pitch`, הגנת `if (card)` ואיפוס `good` ו־`_on`/`_mo` ב־`05-safety.js`.
    4. **ממצא `F118` (`adapters/68-step-ecosystem-bridge.js`, `adapters/65-bina-bonah-assets.js`, `adapters/lab/59-agents.js`, `adapters/lab/60-kav.js`, `adapters/lab/69-place-itm.js`):** כיבוי `inst.frustumCulled = false` וחישוב ישיר של מיקום הסצנה בלי להדליף `7` קבוצות `anchor` ריקות אל `world.scene` ב־`68-step-ecosystem-bridge.js` (`ecosystemSceneLeak: 14 -> 0`); גידור `Number.isFinite` ב־`spawnInScene` וניקוי `window.ESHBinaBonah = null` ב־`65-bina-bonah-assets.js`; מונה דור `S.gen++` והגנת `S.ticks > 0` ב־`59-agents.js` + `S.gen++` ו־`Array.isArray` ב־`60-kav.js`; וניקוי `scene = null; Q.length = 0; G.length = 0` ב־`69-place-itm.js`.
  - **אחרי תיקון (`deep_hunt_r20.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `ecosystemSceneLeak=0`, `carGeomLeak=-2`, `agentsRaceLeaked=false`; אומת ויזואלית ב־`shots/dh20_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block25`, `5/5 PASS`, `0` שגיאות JS — סה״כ `96` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block25`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב צור משה (מרכז) | אריח `190_688` (`145` מבנים) | כמות `23` מבנים | מרחק `4.5m` | חושך `0.1%` | הצלחה `PASS` (`shots/stageb_city_tzurmoshe.jpg`) |
| יישוב עדנים (מרכז) | אריח `189_670` (`268` מבנים) | כמות `121` מבנים | מרחק `1.4m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_adanim.jpg`) |
| יישוב גני עם (מרכז) | אריח `189_671` (`230` מבנים) | כמות `66` מבנים | מרחק `5.5m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_ganeyam.jpg`) |
| יישוב בן שמן (מרכז) | אריח `191_650` (`137` מבנים) | כמות `21` מבנים | מרחק `7.6m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_benshemen.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `10:46`, `RAM 4391MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`8.85s < 20s`**, זיכרון **`85.6MB -> 104.3MB (1.22x <= 1.3x)`**, הליכה `6.17m`, רכב `6.17m` (`dark 14.6%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 0.6%, uniform 7.7%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1353.6 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות:** `test-night-fixes` **`264/264 PASS`** + `15` סוויטות יחידה נוספות ירוקות (`test-ariel-car-active`, `test-map2d`, `test-chess-engine`, `test-chess-lessons`, `test-chess-mentor`, `test-compare-pose`, `test-gates`, `test-globe`, `test-kotel`, `test-sanity`, `test-gpslock`, `test-lab-checks`, `test-lab-dispose`, `test-pres`, `test-sean-heights`), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות)**, ספירת צילומים `shots/` = **`121`** (`< 200`).


## בלוק 12 · סבב ציד עומק 21 וסריקת יישובי `block26` (`03.12.2026 10:55`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחת בלוק `12` (`ag/night-playtest` HEAD `1e5600d` נקי ומקומי בלבד, ללא דחיפה וללא פריסה):** הרצה חוזרת של `deep_hunt_r20.js --after` (כולל תיקון סנכרון `3` פריימי `rAF` במקום `setTimeout(120)` שהקדים פריים יחיד ב־`SwiftShader`) עברה עם **`0 findings`**, אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`consoleErrs=0`, `droneFixed=true`, `ecosystemSceneLeak=0`, `carGeomLeak=-5`).
- **רשימת קובצי `twin/integration/world` שטרם הופיעו ב־`HUNT_LOG.md` לפני סבב `21` (`96` קבצים מתוך `164`):**
  - מתאמים ראשיים (`17`): `12-phys2-core-fixes.js`, `18-carmel-judea-terrain-skirts.js`, `19-ashdod-gis-layer13-heights.js`, `32-atmosphere.js`, `33-lookpro.js`, `63-livestreet.data.js`, `71-starlink-leo-shell.js`..`79-starlink-mesh-resilience.js`, `81-lido-railing-itm-fix.js`, `90-pending.js`.
  - מתאמי מעבדה `adapters/lab/` (`27`): `19-sean-heights.js`, `70-lighthouse.js`..`83-sean-orbital-datacenter.js`, `84-haerez-bins.js`..`98-haerez-water-meters.js`, `93-iriya-scan-cloud.js`.
  - קובצי ליבה `js/` ומעבדת רכב (`9`): `comparecov.js`, `comparepose.js`, `flora.js`, `gpslock.js`, `mapi-bridge.js`, `sim.js`, `lab/ariel-car-{g4,v2,v3}/`.
  - מודולי מחלקות `mods/` (`43`): `audio/audio-core.js`, `aviation/src/*`, `buildings/src/*`, `maritime/src/*`, `npc/js/*`, `physics/*`, `plugins/_common/mathooks.js`, `plugins/buildings/dept/*`, `present/js/*`, `shaders/look-pro.js`, `sky/esh27-sky.js`, `vegetation/species.data.js`, `vehicles/vehicles.js`.
- **ציד עומק סבב `21` (`deep_hunt_r21.js` — `19` קבצים שלא כוסו ב־`r1–r20`: `lab/71..82`, `lab/93-iriya-scan-cloud.js`, `12-phys2-core-fixes.js`, `18-carmel-judea-terrain-skirts.js`, `lab/83-sean-orbital-datacenter.js`, `20-weather.js`, `32-atmosphere.js`, `33-lookpro.js`, `19-ashdod-gis-layer13-heights.js`, `js/mapi-bridge.js`, `js/gpslock.js`, `mods/plugins/_common/mathooks.js`, `00-pres.js`):**
  - **לפני תיקון (`before`):** אותרו **`12` ממצאים חיים** (כולל `PAGEERROR` חי `Cannot read properties of null (reading 'sampleAt')` במרוץ כיבוי של `20-weather.js`, `6` מתאמי `lab/71–79` עם `dispose() {}` ריק שהשאירו קבוצות משוכפלות פי `3` בסצנה והדליפו `+12` קבוצות ו־`+9` טקסטורות, `4` מתאמי `lab/78–82` ללא שחרור GPU ו־`82-haerez-construction.js` שקרס ללא `YZW_placeITM`, `31` מופעי `InstancedMesh` עם `frustumCulled=true`, דליפת ענן נקודות כפול `count=2` במרוץ `fetch` ב־`lab/93-iriya-scan-cloud.js`, דליפת `world.driverCamera` והרעלת `NaN` ב־`12-phys2-core-fixes.js`, תליית לולאה אינסופית ב־`18-carmel-judea-terrain-skirts.js` עבור `maxSegmentLengthM<=0`, תוצאות `NaN` ב־`lab/83-sean-orbital-datacenter.js` וב־`js/mapi-bridge.js`, קריסת `GPSLock.label(null)` ואי־התרעת מאזינים ב־`mathooks.js:withdraw()`).
  - **תיקוני שורש ב־`TDD` (`RED 15 -> GREEN 279/279 PASS` ב־`test-night-fixes.js`, מעל יעד `>= 273`):**
    1. **ממצא `F119` (`adapters/lab/71..82` + `lab/93-iriya-scan-cloud.js`):** הוספת `dispose()` מלא עם הסרה מהסצנה ושחרור מרוכז ללא כפילויות של כל הגאומטריות, החומרים, הטקסטורות (`CanvasTexture`) ו־`InstancedMesh` בכל `10` מתאמי `lab/71–82` + כיבוי `frustumCulled = false` לכל `InstancedMesh` + הגנת `if (window.YZW_placeITM)` ב־`82-haerez-construction.js`; וב־`lab/93-iriya-scan-cloud.js` הוספת מונה דור `gen` מול מרוץ `fetch`, אימות `d.n > 0` וניקוי `pts` קודם לפני בנייה חדשה.
    2. **ממצא `F120` (`adapters/12-phys2-core-fixes.js`, `adapters/18-carmel-judea-terrain-skirts.js`, `adapters/lab/83-sean-orbital-datacenter.js`):** ניקוי/שחזור `world.driverCamera` ו־`__eshWasInverted`, מניעת דריסת `prev.collide` באתחול כפול והגנת `!isFiniteNum(dt) || dt <= 0` ב־`12-phys2-core-fixes.js`; גידור `maxSegmentLengthM > 0` ו־`bedrockEmbedDepthM >= 0` ב־`18-carmel-judea-terrain-skirts.js`; וגידור קלטים פיזיקליים + `stationCount >= 1` + `instMesh.frustumCulled = false` ב־`lab/83-sean-orbital-datacenter.js`.
    3. **ממצא `F121` (`adapters/20-weather.js`, `adapters/32-atmosphere.js`, `adapters/33-lookpro.js`, `adapters/19-ashdod-gis-layer13-heights.js`):** מונה דור `gen` + הגנת `!WX` ואיפוס `lastSampleT`/`fetching`/`world.weather.attribution` ב־`20-weather.js`; מונה דור `Z.gen`, הגנת `if (!Z.atmo) return`, ואיפוס `Z.rs`/`Z.lp`/`Z.lampT`/טיימר השחזור ב־`32-atmosphere.js`; איפוס `self.update`/`render`/`_dispose` וטיימר שחזור ב־`33-lookpro.js`; וכיבוי `frustumCulled`, מניעת הוספה כפולה, מחיקת `world.ashdodGisHeights` וגידור `NaN` ב־`19-ashdod-gis-layer13-heights.js`.
    4. **ממצא `F122` (`js/mapi-bridge.js`, `js/gpslock.js`, `mods/plugins/_common/mathooks.js`, `adapters/00-pres.js`):** הגנת `Number.isFinite` ו־`dispose()` המוחק `world.mapiBridge` ב־`js/mapi-bridge.js`; הגנת `null`/`NaN` ב־`estimate()`/`status()`/`label()` ב־`js/gpslock.js`; התרעת מאזינים ב־`withdraw(slot)` ב־`mathooks.js`; ומניעת שכפול `.yzPresPts` והגנת `YZW.world.home` ב־`00-pres.js`.
  - **אחרי תיקון (`deep_hunt_r21.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`, `errsB=0`), `leftoverWhenOff={}`, `sceneDelta=0`, `geomDelta=-13`, `texDelta=0`, `instancedCulledTrue=0`, `iriyaPointsCount=1`, `unhandled=null`; מסך הצגה `?pres=1` אומת ויזואלית ב־`shots/dh21_pres_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block26`, `5/5 PASS`, `0` שגיאות JS — ציון דרך `100` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block26`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב כפר אז״ר (מרכז) | אריח `183_661` (`378` מבנים) | כמות `100` מבנים | מרחק `1.7m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kfarazar.jpg`) |
| יישוב בצרה (מרכז) | אריח `186_680` (`103` מבנים) | כמות `50` מבנים | מרחק `2.2m` | חושך `0.8%` | הצלחה `PASS` (`shots/stageb_city_batzra.jpg`) |
| יישוב נחשונים (מרכז) | אריח `193_661` (`100` מבנים) | כמות `56` מבנים | מרחק `3.8m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_nahshonim.jpg`) |
| יישוב משמר השבעה (מרכז) | אריח `181_656` (`98` מבנים) | כמות `52` מבנים | מרחק `6m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_mishmarhashiva.jpg`) |
- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `11:18–11:20`, `RAM 4285MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`6.48s < 20s`**, זיכרון **`81.5MB -> 106.4MB (1.31x < 1.5x)`**, הליכה `5.63m`, רכב `8.2m` (`dark 11.6%`), רחפן `32.5m -> 20.3m`, העין הגדולה (`dark 0.6%, uniform 7.5%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (בלוק `12`, `11:21`):** `test-night-fixes` **`279/279 PASS`** (`RED 15 -> GREEN 279/279`, מעל יעד `>= 273`), `test-map2d` **`22/22`**, `test-chess-engine` **`16/16`**, `test-chess-lessons` **`22/22`**, `test-chess-mentor` **`40/40`**, ועוד `14` סוויטות יחידה ירוקות (`test-gates`, `test-globe`, `test-compare-pose`, `test-gpslock`, `test-kotel`, `test-lab-checks`, `test-lab-dispose`, `test-pres`, `test-sanity`, `test-sean-heights`, `test-ariel-car-active`, `test-night-color`, `test-night-fade`, `test-night-double`), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`121`** (`< 200`).


## סבב ציד עומק 22 + סריקת יישובי `block27` (`03.12.2026 11:30–11:55`, נתיב `l029`, ענף `ag/night-playtest` · `F123–F126` + `104` יישובים + `290/290` יחידה)

- **אימות פתיחה (`deep_hunt_r21.js --after` על HEAD `64229b8` נקי ומקומי בלבד):** **`0 findings`**, אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`consoleErrs=0`).
- **ציד עומק סבב `22` (`deep_hunt_r22.js` — `24` קבצים נוספים שטרם הופיעו ב־`r1–r21`: `adapters/lab/70-lighthouse.js`, כל `13` תוספי רחוב הארז `adapters/lab/84..98`, שכבות `SpaceX/Starlink` `adapters/74-uav-6dof-aerospace.js`, `76-mission-control-hud.js`, `77-floating-origin-lod.js`, `78-eoir-lidar-gimbal.js`, `79-starlink-mesh-resilience.js`, מתאם `81-lido-railing-itm-fix.js`, וליבת `js/comparepose.js`, `js/comparecov.js`, `js/sim.js`, `mods/audio/audio-core.js`):**
  - **לפני תיקון (`before`):** אותרו **`16` ממצאים חיים** (`R22-A3..A4`, `R22-B1..B3`, `R22-C1..C2`, `R22-C4..C6`, `R22-D1..D2`): דליפת `CanvasTexture` ו־`4/4` חומרים ב־`lab/70-lighthouse.js` (`lhMatDisposed=0/4, lhTexDisposed=0/1, lhTexDelta=+7`), **`29` מופעי `InstancedMesh`** ב־`12` תוספי `lab/84..98` ללא `frustumCulled=false` ועם שחרור כפול של חומרים משותפים ללא הגנת אתחול כפול; דליפת קבוצות `group` ב־`parentGroup` אחרי `dispose()` וחוסר `frustumCulled=false` על גאומטריות דינמיות/מאונסטנסות בכל `4` השכבות `74/77/78/79`; הרעלת `NaN` ב־`76-mission-control-hud.js` (`evaluateTelemetryInvariants`, `setReplayState`, `readFrameByNormalizedScrub`); קבלת `NaN` ב־`ComparePose.fromEvent()` והרעלת `NaN`/חלוקה באפס ב־`smoothAngle`/`smoothLin`/`cropRect`/`paneFov`; טקסט שגוי `"כל הכיוונים צולמו מכאן"` ב־`CompareCov.ringMissingText([])` וקריסות `TypeError`/`RangeError` על `null`/`binDeg<=0`; `dispose()` ריק ב־`81-lido-railing-itm-fix.js` שהותיר את `world.lidoRailing`/`seaLodGovernor` מושחתים; חלוקה באפס ב־`js/sim.js:refraction(10, 1010, -273)` (`Infinity`) והפצת `NaN`; ו־`clamp(NaN)` ב־`mods/audio/audio-core.js` שהפיץ `NaN` אל `carRpm`/`jetSpool`/`distanceGain`/`dopplerFactor`.
  - **תיקוני שורש ב־`TDD` (`RED 11 -> GREEN 290/290 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F123` (`adapters/lab/70-lighthouse.js` + כל `13` קובצי `adapters/lab/84..98`):** הוספת הגנת אתחול כפול (`if (S.group) this.dispose()` / `if (g) this.dispose()`), שחרור מרוכז ללא כפילויות (`Set`) של כל הגאומטריות, החומרים וה־`CanvasTexture` ב־`70-lighthouse.js` (`lhMatDisposed=4/4, lhTexDisposed=1/1`), וכיבוי `frustumCulled = false` בכל `29` מופעי ה־`InstancedMesh` ב־`lab/84..98` (`instancedCulledTrue: 29 -> 0`).
    2. **ממצא `F124` (`adapters/74-uav-6dof-aerospace.js`, `76-mission-control-hud.js`, `77-floating-origin-lod.js`, `78-eoir-lidar-gimbal.js`, `79-starlink-mesh-resilience.js`):** הסרת `group` מ־`parentGroup` (ושחרור `instMesh.dispose()`) ב־`dispose()` של כל `4` שכבות ה־3D (`parentLeftover: 1 -> 0`), הגדרת `frustumCulled = false` על `windLines`/`instMesh`/`pointCloudInst`/`frustumLines`/`nodeInst`/`linkLines`, והגנות `Number.isFinite` מלאות ב־`76-mission-control-hud.js`.
    3. **ממצא `F125` (`js/comparepose.js`, `js/comparecov.js`, `adapters/81-lido-railing-itm-fix.js`):** דחיית `beta`/`gamma` לא סופיים ב־`ComparePose.fromEvent()`, גידור `NaN`/חלוקה באפס ב־`smoothAngle`/`smoothLin`/`cropRect`/`paneFov`; תיקון `CompareCov.ringMissingText([])` והגנות `Array.isArray`/`binDeg>0`/`null` ב־`ring()`/`ringSummary()`/`visible()`; ושמירה/שחזור מלא לכל מופע `world` ב־`WeakMap` + תמיכה ב־`window.YZW_placeITM` ב־`81-lido-railing-itm-fix.js`.
    4. **ממצא `F126` (`js/sim.js` מסונכרן `48/48` אל `game/` ו־`preview/world/`, ו־`mods/audio/audio-core.js`):** גידור `tempC >= -100` ו־`Number.isFinite` ב־`SIM.refraction()`/`cloudFactor()`/`sunPosition()`, והקשחת `clamp()`/`carRpm()`/`jetSpool()`/`distanceGain()`/`dopplerFactor()` ב־`audio-core.js` נגד `NaN` ומהירות קול `<= 0`.
  - **אחרי תיקון (`deep_hunt_r22.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `instancedCulledTrue=0`, `lhMatDisposed=4/4`, `lhTexDisposed=1/1`, `parentLeftover=0` בכל `4` השכבות, `lidoRestored=true`; אומת ויזואלית ב־`shots/dh22_haerez_after.jpg`.
- **סריקת `4` יישובים חדשים צפופים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block27`, `5/5 PASS`, `0` שגיאות JS — סה״כ `104` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block27`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב כפר מעש (מרכז) | אריח `189_663` (`654` מבנים) | כמות `65` מבנים | מרחק `3.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kfarmaas.jpg`) |
| יישוב גבעת חן (מרכז) | אריח `186_674` (`412` מבנים) | כמות `53` מבנים | מרחק `3.8m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_givathen.jpg`) |
| יישוב חמד (מרכז) | אריח `184_658` (`325` מבנים) | כמות `105` מבנים | מרחק `2.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_hemed.jpg`) |
| יישוב אודים (מרכז) | אריח `183_685` (`251` מבנים) | כמות `23` מבנים | מרחק `4.4m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_udim.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `11:52–11:54`, `RAM 3209MB`, ללא אימון `Kav gym`):** **`16/16 (100%)`** — טעינה **`7.99s < 20s`**, זיכרון **`82.7MB -> 104MB (1.26x <= 1.3x)`**, הליכה `8.24m`, רכב `10.27m` (`dark 13.2%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 1.9%, uniform 9%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1407.6 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `22`, `11:54`):** `test-night-fixes` **`290/290 PASS`** (`RED 11 -> GREEN 290/290`), `19/19` סוויטות יחידה ירוקות (`test-map2d` `22/22`, `test-chess-engine` `16/16`, `test-chess-lessons` `22/22`, `test-chess-mentor` `40/40`, `test-lab-checks` `9/9`, `test-lab-dispose` `15/15`, `test-compare-pose`, `test-gates`, `test-globe`, `test-gpslock`, `test-kotel`, `test-pres`, `test-sanity`, `test-sean-heights`, `test-ariel-car-active`, `test-night-color`, `test-night-fade`, `test-night-double`), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`121`** (`< 200`).



## סבב ציד עומק 23 + סריקת יישובי `block28` (`03.12.2026 12:00–12:18`, נתיב `l029`, ענף `ag/night-playtest` · `F127–F130` + ציון דרך `301/301` יחידה + `108` יישובים + `standard.js` `16/16`)

- **אימות פתיחה (`deep_hunt_r22.js --after` על HEAD `d5705a4` נקי ומקומי בלבד):** **`0 findings`**, אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`consoleErrs=0`).
- **ציד עומק סבב `23` (`deep_hunt_r23.js` — `10` קבצים נוספים שטרם הופיעו ב־`r1–r22`: `js/flora.js` המסונכרן אל `preview/world/js/flora.js`, מנועי `SpaceX/Starlink` `adapters/71-starlink-leo-shell.js`, `72-rf-link-budget.js`, `73-gnss-leo-ekf.js`, `75-gfold-precision-landing.js`, מודולי דמויות ומצגת `mods/npc/js/dialogue.js`, `mods/npc/js/life.js`, `mods/present/js/geo.js`, ומחלקת הרכב `mods/vehicles/vehicles.js`):**
  - **לפני תיקון (`before`):** אותרו **`17` ממצאים חיים** (כולל `PAGEERROR` חי ו־`3` תקלות `YZW.faults` שקרסו את פריים המשחק ואתחול הצמחייה עבור `?flora_tex=bogus`, באג ביצועים חי בשכבה חסכונית `tier=low` שבה `shadowR.low === 0` היה falsy והפעיל צללי עצים ל־`45m` במקום `0`, מחיקת תאורת לילה בקריאת `bakeDay(true)` מקוננת, קבלת `NaN` בשער `Chi-Square` והרעלת מטריצת השונות `15×15` ב־`73-gnss-leo-ekf.js`, קריסות `TypeError` חיות ב־`75-gfold-precision-landing.js:updateLandingStep` עבור `dt<0`/`NaN`, ב־`72-rf-link-budget.js:evaluateSatelliteLink(null,null)`, ב־`dialogue.js:validate(null)` ו־`Runner`, וב־`life.js:buildGraph(null)`/`astar` חורג, `URIError` לא תפוס ב־`present/js/geo.js:decodeScenario`, לולאות אינסופיות על `step<=0`/`levelStep<=0`, דליפת גאומטריית חלקי `rig` ב־`Vehicle.dispose()` (`0/1`), ו־`uVehState` תלוי על טקסטורה משוחררת ב־`Fleet.dispose()`).
  - **תיקוני שורש ב־`TDD` (`RED 11 -> GREEN 301/301 PASS` ב־`test-night-fixes.js` — ציון דרך `300+` בדיקות!):**
    1. **ממצא `F127` (`js/flora.js`, מסונכרן `48/48` אל `preview/world/js/flora.js`):** תיקון `shadowR[tier] != null && Number.isFinite(sr)` (שומר על `0` ב־`tier=low` במקום `|| 45`), גידור `?flora_tex=` לטווח `[256, 2048]` (מחסל `PAGEERROR` ו־`3` תקלות `YZW.faults`), הגנת `if (!bake)` לקריאות `bakeDay(true)` מקוננות, וגידור `world.sun.elevation` ו־`window.YZAtmoLite.lamps.geometry`.
    2. **ממצא `F128` (`adapters/71-starlink-leo-shell.js`, `72-rf-link-budget.js`, `73-gnss-leo-ekf.js`, `75-gfold-precision-landing.js`):** גידור `NaN`/`e>=1`/`rho=0` ב־`71-starlink-leo-shell.js`; גידור `NaN`/`null`/`azBins<=0` וכיבוי `domeMesh.frustumCulled=false` ב־`72-rf-link-budget.js`; דחיית `NaN`/`R<0` בשער `Chi-Square` ב־`josephScalarUpdate15()` + גידור `dtSec`/`tSec`/`covDiagPos` ב־`73-gnss-leo-ekf.js`; וגידור `dtSec>=0`/`tSec`/`N>=1`/`tfSec>0`/`gamma`/`theta` ב־`75-gfold-precision-landing.js`.
    3. **ממצא `F129` (`mods/npc/js/dialogue.js`, `mods/npc/js/life.js`, `mods/present/js/geo.js`):** טיפול בטוח ב־`validate(null)`, גידור `ctx.rand` ו־`o.next` חסר ב־`Runner`, וגידור `clock.min` ב־`greeting()`; גידור `israelParts(new Date(NaN))`, `buildGraph(null)`, גבולות `astar`, `sim.update(NaN)` ו־`step<=0` ב־`findSpots`/`findBeach`; ותפיסת `URIError` ב־`decodeScenario()`, גידור `centroid([])`, `projectToPlane(sv[2]=0)` ו־`levelStep<=0` ב־`surfaceSamples()`.
    4. **ממצא `F130` (`mods/vehicles/vehicles.js`):** שחרור `o.geometry.dispose()` לחלקי `rig` ב־`Vehicle.dispose()` (`1/1`), הוספת `this.blobs.dispose()` וניקוי `uVehState.value=null` מהחומר המשותף ב־`Fleet.dispose()`, וגידור `Number.isFinite` ב־`setWheels()`/`drive()`/`setSpeedo()`/`tick()`/`setNight()`.
  - **אחרי תיקון (`deep_hunt_r23.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `texSize=1024`, `lowShadowR=0`, `afterNestedNight=0.15`, `rigGeosDisposed=1/1`, `blobsInstDisposed=true`, `stateTexDangling=false`; אומת ויזואלית בלילה בשכבה חסכונית (`shots/dh23_low_night_after.jpg`).
- **סריקת `4` יישובים חדשים צפופים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block28`, `5/5 PASS`, `0` שגיאות JS — סה״כ `108` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block28`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב שילת (מרכז) | אריח `199_646` (`234` מבנים) | כמות `67` מבנים | מרחק `2.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_shilat.jpg`) |
| יישוב כפר רות (מרכז) | אריח `200_646` (`220` מבנים) | כמות `80` מבנים | מרחק `2.7m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kfarrut.jpg`) |
| יישוב שפיים (מרכז) | אריח `182_679` (`157` מבנים) | כמות `80` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_shefayim.jpg`) |
| יישוב בית אלעזרי (מרכז) | אריח `179_638` (`148` מבנים) | כמות `49` מבנים | מרחק `4.4m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_beitelazari.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `12:15–12:17`, `RAM 4199MB`, ללא אימון `Kav gym`):** **`16/16 (100%)`** — טעינה **`7.86s < 20s`**, זיכרון `76.9MB -> 104MB (1.35x < 1.5x)`, הליכה `7.16m`, רכב `7.15m` (`dark 13.3%`), רחפן `32.5m -> 20.3m`, העין הגדולה (`dark 21.1%, uniform 18.1%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1407.6 -> 1332 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `23`, `12:17`):** `test-night-fixes` **`301/301 PASS`** (`RED 11 -> GREEN 301/301`), `19/19` סוויטות יחידה ירוקות (`0` כישלונות), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`120`** (`< 200`).



## סבב ציד עומק 24 + סריקת יישובי `block29` (`03.12.2026 12:30–12:55`, נתיב `l029`, ענף `ag/night-playtest` · `F131–F134` + `313/313` יחידה + `112` יישובים + `standard.js` `16/16`)

- **אימות פתיחה (`deep_hunt_r23.js --after` על HEAD `d56f9ce` נקי ומקומי בלבד):** **`0 findings`**, אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`consoleErrs=0`).
- **ציד עומק סבב `24` (`deep_hunt_r24.js` — `18` קבצים נוספים שטרם הופיעו ב־`r1–r23`: ליבת הים `mods/maritime/maritime.js`, `src/geom.js`, `src/waves.js`, `src/seastate.js`, `src/boat.js`, `src/ais.js`, `src/traffic.js` + `adapters/45-maritime.js`; ליבת התעופה `aviation/src/atmo.js`, `jet.js`, `spaceship.js`; ליבת הפיזיקה `physics/src/drone.js`, `wind.js`, `sun.js`, `shadow.js` + `mods/physics/esh27-physics.js`; ומחלקות בניינים/המון/סיפור `mods/plugins/buildings/dept/typology.js`, `landmarks.js`, `facades.js`, `mods/npc/js/crowd.js`, `mods/present/js/story.js`):**
  - **לפני תיקון (`before`):** אותרו **`21` ממצאים חיים** — ביניהם **`12/13` מופעי `InstancedMesh` חיים במחלקה הימית עם `frustumCulled=true`** (`moored-sail`, `moored-motor`, `containers`, `cranes`, `buoys`, `lights`, `ships-container`, `ships-tanker`, `yachts`, `lifeguard-towers`, `umbrellas`, `swimmers`), חוסר מלא של `dispose()` ב־`maritime.js` שדלף `2` טקסטורות `DataTexture` ו־`4` קבוצות סצנה, קריסות וחריגות מערך ב־`traffic.js`/`ais.js` + דליפת `setInterval`/`WebSocket` באתחול כפול של `ServerProxyAIS`, הרעלות `NaN` ב־`waves.js`/`seastate.js`/`boat.js`/`atmo.js`/`jet.js`/`spaceship.js`, חישוב `orbit()` פרבולי שנתן `peri=-2,176,696` במקום `200,000m`, חזרה לאחור של `createStepper.advance(-5)` ושורש שלילי (`NaN`) ב־`wind.js:step(-1)`, קריסות `RangeError`/`Infinity` ב־`sun.js`/`shadow.js` (`tempC=-273`, `InvalidDate`, `elev=90`), דליפת `4/4` מאגרי `InstancedMesh` וטקסטורות ב־`facades.js:dispose()` ו־`b.geo` ב־`crowd.js:dispose()`, וקריסות `TypeError` + שעה מעוגלת `"12:60"` ב־`present/js/story.js`.
  - **תיקוני שורש ב־`TDD` (`RED 12 -> GREEN 313/313 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F131` (ליבת הים + `45-maritime.js`):** כיבוי `frustumCulled=false` + גידור אינדקס ומיחזור `Color` ב־`geom.js:instanced()`; הוספת `dispose()` מלא ב־`maritime.js` וחיבורו ב־`45-maritime.js` (`gridTexDisposed=true`, `normTexDisposed=true`, `sceneLeft=0`); גידור `0`/שלילי/`NaN`/`null` ב־`waves.js`, `seastate.js`, `boat.js`; מניעת דליפת טיימר/WS וחלוקה באפס בקוטב ב־`ais.js`; וגידור גבולות `instanceMatrix.count`, `Array.isArray(list)` ומיחזור `Object3D` בגלים ב־`traffic.js`.
    2. **ממצא `F132` (`twin/aviation/src/atmo.js`, `jet.js`, `spaceship.js` — מסונכרן `48/48`):** גידור `isa(NaN)`, הגנות `clamp`/`liftSlope`/`liftCoef`/`dragCoef`/`thrustAvail` ו־`update(dt)`/`step(h)` ב־`JetSim` ו־`ShipSim`, וחישוב פרבולי מדויק `h^2/(mu*(1+e))` ב־`ShipSim.orbit()` (`orbPeri=199,999.9m`).
    3. **ממצא `F133` (`twin/physics/src/drone.js`, `wind.js`, `sun.js`, `shadow.js` + סנכרון מלא ל־`mods/physics/esh27-physics.js` ב־`integration/` ו־`preview/`):** גידור `dt>=0`/`NaN` ב־`createStepper`/`drone.step`/`wind.step`, גידור `seaUstar`/`ashraeR`/`W.at`, הגנות `tempC>=-100`/`InvalidDate`/`NaN` ב־`sun.js`, וגידור `null`/`elev<90` ב־`shadow.js`.
    4. **ממצא `F134` (`typology.js`, `landmarks.js`, `facades.js`, `crowd.js`, `story.js`):** גידור `null`/`NaN` ב־`typology.js` ו־`landmarks.js`, הוספת `inst[kd].dispose()` ושחרור `uTexP`/`uTexS`/`uTexR` + הגנת `applyNight(NaN)` ב־`facades.js`, הוספת `b.geo.dispose()` וגידור `dt`/`setLight` ב־`crowd.js`, וגידור `nearestStreet`/`winOf`/`windowView` + תיקון עיגול `hhmm(12.999) -> "13:00"` ב־`story.js`.
  - **אחרי תיקון (`deep_hunt_r24.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `liveInstCulledTrue=0/13`, `gridTexDisposed=true`, `normTexDisposed=true`, `tmpSceneChildrenAfterDispose=0`, `instDisposed=4/4`, `texDisposed=true`, `crowdOk=true`, `storyHhmmOk=true`; אומת ויזואלית במצב סירה במרינת אשדוד (`shots/dh24_maritime_boat_after.jpg`).
- **סריקת `4` יישובים חדשים צפופים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block29`, `5/5 PASS`, `0` שגיאות JS — סה״כ `112` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block29`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב כפר טרומן (מרכז) | אריח `192_654` (`154` מבנים) | כמות `94` מבנים | מרחק `1.5m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kfartruman.jpg`) |
| יישוב חולדה (מרכז) | אריח `190_638` (`124` מבנים) | כמות `47` מבנים | מרחק `5m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_hulda.jpg`) |
| יישוב כרמי יוסף (מרכז) | אריח `193_640` (`131` מבנים) | כמות `40` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_karmeiyosef.jpg`) |
| יישוב בארותיים (מרכז) | אריח `197_691` (`56` מבנים) | כמות `20` מבנים | מרחק `1.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_beerotayim.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `12:51–12:53`, `RAM 3090MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`7.94s < 20s`**, זיכרון `73.4MB -> 102.7MB (1.40x < 1.5x)`, הליכה `5.81m`, רכב `6.02m` (`dark 14.8%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 1.6%, uniform 9.1%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `24`, `12:53`):** `test-night-fixes` **`313/313 PASS`** (`RED 12 -> GREEN 313/313`), `16/16` סוויטות אינטגרציה + `4/4` בדיקות מחלקות (`atmo`/`flight`/`space`/`sun` = `19/19` תת־בדיקות) = **`20/20` סוויטות ירוקות**, `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`121`** (`< 200`).



## סבב ציד עומק 25 + סריקת יישובי `block30` (`03.12.2026 13:00–13:26`, נתיב `l029`, ענף `ag/night-playtest` · `F135–F138` + `325/325` יחידה + `116` יישובים + `standard.js` `16/16` ב־`1.21x`)

- **אימות פתיחה (`deep_hunt_r24.js --after` על HEAD `04f8f8d` נקי ומקומי בלבד):** **`0 findings`**, אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`consoleErrs=0`).
- **ציד עומק סבב `25` (`deep_hunt_r25.js` — `14` קובצי ליבה ומודולים שטרם הופיעו ב־`r1–r24`: מחלקת השמיים `sky/src/time.js`, `hebrew.js`, `zmanim.js`, `calib.js`, `state.js` + בניית `sky/dist/esh27-sky.js` המסונכרן `48/48` אל `integration/` ו־`preview/`; תת־מודולי הים `maritime/src/grid.js`, `beach.js`, `port.js` + העותקים ב־`mods/maritime/src/`; תת־מודולי התעופה `aviation/src/geo.js`, `sun.js`, `farfield.js`, `camera.js`, `modes.js` המסונכרנים `48/48`; ופנים דירות/גשרים `buildings/src/interiors.js`, `npc/js/bridge-game.js`, `present/js/app.js`):**
  - **לפני תיקון (`before`):** אותרו **`22` ממצאים חיים** — ביניהם `gematria(0/-5/NaN/10000)` שהחזיר `"׳"` ו־`"undefinedNa״N"` ו־`"undefined׳׳"`, `hebrewFromRd(NaN)`/`hebrewDate(NaN)`/`molad(NaN)` שהחזירו `NaN`/`"undefined"`, `fmtLocal(NaN)` שהחזיר `"NaN:NaN:NaN"`, `shaahZmanitOf(null)` שקרס ו־`nightLen<=0` שהחזיר `Infinity`, `jdFromDate(null)` שקרס, `calib.js` (`focalPx(W,0)`=`Infinity`, `project(z=0)`=`Infinity`, `solveOne(f=0)`=`NaN`, `solveCamera([])`/`calibrateFromPhoto(null)` קרסו), `createSkyState.update(InvalidDate/NaN)` שהרעיל את מטמון השמש והירח ב־`NaN`; `grid.js:sampleGrid(g, NaN, NaN)` שדילג על בדיקת הגבולות והחזיר `{depth:NaN, shelter:NaN}`, `profileDepth(NaN)=250`, `smoothstep(a===b)=NaN`, `pointInPoly(null)` קרס, `smoothLine([])` קרס ב־`TypeError`, ו־`resample(line, step<=0)` היה עלול לתקוע את הדפדפן בלולאה אינסופית; `beach.js` ו־`port.js` חסרו `dispose()` וגידור `NaN`, וב־`port.js` מצוף בלי `tags` קרס על `(undefined).split(';')` ומזח/מצוף/נהר ריק קרסו; `aviation/src/geo.js:up(center)` ו־`sunLocal(InvalidDate)` החזירו `NaN`, `farfield.js:decodeTerrain.at(NaN)`=`NaN` ו־`isWater(NaN)=false`, `FarField.dispose()` דלף את `_nearSea`, `CameraRig.update(NaN)` הרעיל את קווטרניון המצלמה, ו־`createJetMode.update(NaN)` הרעיל קבוע את `rig.look` וחסר `dispose()`; `interiors.js:planApartment(NaN/99)` שמר `n=NaN/99`, `buildProperty({floor:NaN|500, entranceWidth:10})` יצר קודקודי `NaN` או `>60k` משולשים וחסר `dispose()`; `bridge-game.js` בדק `W.ready` בלי `!W`; ו־`present/js/app.js` סבל מבאג `"12:60"`, חוסר הגנת `!b` ב־`siteInfo()`, חוסר `pointercancel` בגרירת `swipe`, וחלוקה באפס ב־`bar()`.
  - **תיקוני שורש ב־`TDD` (`RED 12 -> GREEN 325/325 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F135` (`sky/src/{time,hebrew,zmanim,calib,state}.js` + בנייה מחדש ב־`sky/tools/build.mjs` וסנכרון `48/48` אל `mods/sky/esh27-sky.js`):** הקשחת `gematria`/`hebrewFromRd`/`hebrewDate`/`molad`/`monthName`, גידור `fmtLocal`/`shaahZmanitOf`/`tzOffsetHours`/`zmanim`, גידור `jdFromDate`/`calendarFromJd`/`deltaT`, הקשחת `focalPx`/`project`/`solveOne`/`solveCamera`/`calibrateFromPhoto`, ובלימת `InvalidDate`/`NaN` לפני עדכון מטמון ב־`state.js` (+ גידור `asin` וחלוקה באפס).
    2. **ממצא `F136` (`maritime/src/{grid,beach,port}.js` + סנכרון אל `mods/maritime/src/`):** גידור `Number.isFinite` ב־`sampleGrid`/`profileDepth`/`smoothstep`, הגנת `null`/`[]`/`step<=0`/באפר קצר ב־`pointInPoly`/`polyBounds`/`smoothLine`/`resample`/`decodeTerrainBin`; והוספת גידור `NaN` + `dispose()` מלא + הגנת `b.tags` ופיצ׳רים ריקים ב־`beach.js` וב־`port.js`.
    3. **ממצא `F137` (`aviation/src/{geo,sun,farfield,camera,modes}.js` — מסונכרן `48/48`):** גידור `center`/`NaN` ב־`geo.js` ו־`sun.js`, גידור `at`/`isWater`/`setTime`/`update`/`fog` ושחרור `_nearSea` ללא כפילות ב־`farfield.js:dispose()`, גידור `dt` וצלילה אנכית (`lengthSq() < 1e-8`) ב־`camera.js`, וגידור `dt` + הוספת `dispose()` מלא ב־`modes.js`.
    4. **ממצא `F138` (`buildings/src/interiors.js`, `npc/js/bridge-game.js`, `present/js/app.js` + סנכרון אל `mods/`):** תיקון `plan.n`, גידור `floor [0,60]` ו־`entranceWidth [0.8, 4.6]` והוספת `dispose()` ב־`interiors.js`; הגנת `!W`, איפוס `down`, חסימת `yz-chess` וגידור `dt>=0` ב־`bridge-game.js`; ותיקון `hhmm` (`12:60 -> 13:00` + `NaN`), הגנת `!b` ב־`siteInfo()`, ניקוי `swipe` ב־`pointercancel`/`blur` וגידור `mx`/`h > 0` ב־`bar()` ב־`present/js/app.js`.
  - **אחרי תיקון (`deep_hunt_r25.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `nearSeaDisposed=true`, `tmpSceneLeft=0`, כל `22` הממצאים ירוקים; אומת ויזואלית ב־`shots/dh25_sky_coast_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block30`, `5/5 PASS`, `0` שגיאות JS — סה״כ `116` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד):**

| יישוב (`block30`) | אריח `nat-sample` (לאחר היסט) | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב מצליח (מרכז) | אריח `186_645` (`97` מבנים) | כמות `20` מבנים | מרחק `3.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_matzliah.jpg`) |
| יישוב גאולים (מרכז) | אריח `193_687` (`203` מבנים) | כמות `130` מבנים | מרחק `2.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_geulim.jpg`) |
| יישוב צפריה (מרכז) | אריח `185_655` (`91` מבנים) | כמות `34` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_tzafria.jpg`) |
| יישוב עזריה (מרכז) | אריח `189_643` (`46` מבנים) | כמות `8` מבנים | מרחק `6.5m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_azaria.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `13:23–13:26`, `RAM 3875MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`7.56s < 20s`**, זיכרון **`88.5MB -> 106.7MB (1.21x <= 1.3x)`**, הליכה `4.46m`, רכב `7.15m` (`dark 13.4%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 1.9%, uniform 9%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `25`, `13:26`):** `test-night-fixes` **`325/325 PASS`** (`RED 12 -> GREEN 325/325`), `19/19` סוויטות אינטגרציה + `13/13` בדיקות מחלקות (`sky` `6/6`, `aviation` `4/4`, `maritime` `3/3`) = **`32/32` סוויטות ירוקות**, `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`120`** (`< 200`).

## המשך רצוף חבילה 029 — סבב ציד עומק 26 (`03.12.2026 13:30–13:52`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r25.js --after` על HEAD `d1bea15`):** אומת שהענף מקומי בלבד ללא דחיפה/פריסה, והרצה חוזרת עברה עם **`0 findings`**, `faults=0`, `consoleErrs=0`.
- **ציד עומק סבב `26` (`deep_hunt_r26.js` — `8` מודולי ליבה שטרם הופיעו ב־`r1–r25`: מערכת הצמחייה `vegetation/vegetation.js` המסונכרנת `48/48`; מתאם מזג האוויר `weather/weather.js` המסונכרן `48/48`; אסטרונומיית השמיים `sky/src/sky.js` הנבנית ל־`dist/esh27-sky.js` ומסונכרנת `48/48`; שיידר האוקיינוס `maritime/src/ocean.js` + `mods/maritime/src/`; מנוע הקול `audio/audio.js` + `mods/audio/`; מנוע הדמויות `mods/npc/js/npc.js`; המחולל הפרוצדורלי `mods/procgen/js/procgen.js`; וממשק התעופה `aviation/src/ui.js` המסונכרן `48/48`):**
  - **לפני תיקון (`before`):** אותרו **`11` ממצאים חיים** — ביניהם `vegetation.js`: `monthly(InvalidDate)` ו־`setDate(InvalidDate)` שהרעילו את המדים והקרקע ב־`NaN`, `decodeGreenTile(null | corrupt base64)` שקרס, `setWind({x:NaN,z:Inf})` / `setLight(NaN)` / `update(cam, NaN)` שהרעילו את שיידר הצמחייה, `coverAt()` ללא חסם תחתון `0`, ו־`applyGroundCover()` על אריח בלי `splat`; `weather.js`: `vectorToWind(null/NaN)` ו־`windAtHeight(NaN)` שקרסו/החזירו `NaN`, `sampleAt(NaN/dup)` שהחזיר `NaN`, `weatherToVisual(null | {cloud_cover:-20})` שקרס/החזיר `NaN` (`Math.pow(-0.2, 1.5)`), ו־`presetWeather(NaN)`/`rec()` עם שדות לא מספריים; `sky/src/sky.js`: `refraction(10, 1010, -273)` שחילק באפס (`Infinity`), `time({jdUT:NaN})` ו־`starField(NaN)` שהרעילו את המטמונים הגלובליים `NUTC`/`earthCache`/`STAR_CACHE`, ו־`moonPhaseNameHe(NaN)` שהחזיר `undefined`; `maritime/src/ocean.js`: היעדר `dispose()` שדלף `BufferGeometry`/`ShaderMaterial`/`uGrid`/`uNorm`, ואי־הגנה ב־`setGrid(null)`/`setWaves(null|NaN)`; `audio.js`: היעדר `dispose()` ודליפת מאזין `visibilitychange`, ואי־הגנת `NaN`/null ב־`setPos`/`setBusGain`/`setVolume`/`setListenerFromCamera`/`_oneShot`; `npc.js`: קריסה ב־`pick`/`ctx`/`warmup` כש־`npc.sim === null`, לולאה אינסופית ב־`warmup(step<=0)`, ופתיחת כתובות שאינן `http/https` ב־`action()`; `procgen.js`: קריסת `generateTile(null)`/`digest(null)`, לולאה אינסופית ב־`lamp_spacing_m<=0`/`tree_spacing_m<=0`, וקריסת `pick` ריק; ו־`aviation/src/ui.js`: דליפת `4` מאזיני `pointer` על `canvas` ב־`destroy()`, הרעלת `ks.p`/`ks.r` ב־`poll(NaN)`, ו־`createHUD().update(null)` שקרס.
  - **תיקוני שורש ב־`TDD` (`RED 12 -> GREEN 337/337 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F139` (`vegetation/vegetation.js` — מסונכרן `48/48` אל `integration/` ו־`preview/`):** גידור `InvalidDate` ב־`monthly`/`phenology`/`setDate`, הגנת `null` ו־`try/catch` ב־`b64bytes`/`decodeGreenTile`, גידור `pickWeighted`, הגנת `NaN` ב־`setWind`/`setLight`/`update`, חסימת `applyGroundCover` ללא `splat` ומניעת כפילות, ותחימת `coverAt` ל־`[0, 99]`.
    2. **ממצא `F140` (`weather/weather.js` — מסונכרן `48/48` אל `integration/` ו־`preview/`):** גידור `null`/`NaN` ב־`windToVector`/`vectorToWind`/`windAtHeight`, סינון שדות לא מספריים ב־`rec()`, גידור `NaN` וזמנים כפולים ב־`sampleAt()`, גידור `now`/`hours` ב־`presetWeather()`, וגידור `null` + עננות `[0, 100]` + `NaN` ב־`weatherToVisual()`.
    3. **ממצא `F141` (`sky/src/sky.js` נבנה ב־`sky/tools/build.mjs` ומסונכרן `48/48` + `maritime/src/ocean.js` מסונכרן אל `integration/` ו־`preview/`):** הגנת `refraction(-273/NaN)`, חסימת הרעלת `NUTC`/`earthCache`/`STAR_CACHE` ב־`time()`/`nutationCached()`/`earthState()`, גידור `observer`/`moonPhaseNameHe`/`riseSet`/`nextMoonPhase`; והוספת `dispose()` מלא (`geo`/`mat`/`uGrid`/`uNorm`) + גידור `setGrid(null)` ו־`setWaves(null|NaN)` ב־`ocean.js`.
    4. **ממצא `F142` (`audio/audio.js` מסונכרן, `mods/npc/js/npc.js`, `mods/procgen/js/procgen.js`, `aviation/src/ui.js` מסונכרן `48/48`):** הוספת `dispose()` והסרת `visibilitychange` + גידור `NaN`/`null` ב־`audio.js`; הגנות `!npc.sim`/`step>=0.1`/`^https?:` וניקוי `dispose()` ב־`npc.js`; גידור `null`/`spacing>=1`/`buf[k]` ב־`procgen.js`; והסרת `4` מאזיני `canvas` ב־`destroy()` + גידור `poll(NaN)`/`onOri(NaN)`/`createHUD().update(null|NaN)` ב־`aviation/src/ui.js`.
  - **אחרי תיקון (`deep_hunt_r26.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `oceanDisposedOk=true`, `ctlCvClean=true`, `tmpSceneLeft=0`; אומת ויזואלית ב־`shots/dh26_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block31`, `5/5 PASS`, `0` שגיאות JS — ציון דרך `120` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block31`) | אריח `nat-sample` (לאחר היסט) | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב כפר ויתקין (שרון) | אריח `187_698` | כמות `130` מבנים | מרחק `3.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kfarvitkin.jpg`) |
| יישוב בית יצחק (שרון) | אריח `187_691` | כמות `86` מבנים | מרחק `0.7m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_beityitzhak.jpg`) |
| יישוב יד רמב״ם (שפלה) | אריח `189_644` | כמות `56` מבנים | מרחק `1.1m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_yadrambam.jpg`) |
| יישוב בית חשמונאי (שפלה) | אריח `191_643` | כמות `130` מבנים | מרחק `3.2m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_beithashmonai.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `13:48–13:51`, `RAM 3045MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`8.0s < 20s`**, זיכרון **`86.9MB -> 105.8MB (1.22x <= 1.3x)`**, הליכה `6.8m`, רכב `7.15m` (`dark 13.4%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 2.1%, uniform 9.6%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `26`, `13:51`):** `test-night-fixes` **`337/337 PASS`** (`RED 12 -> GREEN 337/337`), `19/19` סוויטות אינטגרציה + `17` בדיקות מחלקות (`sky` `6/6`, `aviation` `4/4`, `maritime` `3/3`, `audio` `2/2`, `procgen`, `sim`) = **`36/36` סוויטות ירוקות**, `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`120`** (`< 200`).

## המשך רצוף חבילה 029 — סבב ציד עומק 27 (`03.12.2026 14:00–14:22`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r26.js --after` על HEAD `783af97`):** אומת שהענף נקי ומקומי בלבד ללא דחיפה/פריסה, והרצה חוזרת עברה עם **`0 findings`**, `faults=0`, `consoleErrs=0`.
- **ציד עומק סבב `27` (`deep_hunt_r27.js` — `10` מודולי ליבה ותוספים שלא כוסו או כוסו חלקית ב־`r1–r26`: `js/itm.js` המסונכרן `48/48`; `aviation/src/models.js` המסונכרן `48/48`; ליבת השחמט `mods/chess/engine.js`, `mentor.js`, `lessons.js`; מנוע מצגת יזם `present/js/present.js`, `data.js` + `mods/present/js/` ו־`pipeline/client/yazam-tiles.js`; ותוספי ליבה חיים `mods/plugins/buildings/plugin.js`, `adapters/50-life-lite.js`, `mods/shaders/look-pro.js`):**
  - **לפני תיקון (`before`):** אותרו **`9` קבוצות ממצאים חיות** — ביניהן `js/itm.js`: `itmToWgs84(1e12, 1e12)` גלש ב־`cosh(12*eta)` ל־`NaN`, ו־`wgs84ToItm(NaN)` / `itmToWgs84(NaN)` / `sampleToItm(NaN)` / `fromECEF(p=0)` לא גודרו; `aviation/src/models.js`: היעדר `disposeModel()` / `userData.dispose` שדלף `CanvasTexture` (`128×128` + `128×2048`), גאומטריות וחומרים, ו־`makeRunway(T, NaN, -10)` שיצר גאומטריית `NaN`; `mods/chess/engine.js`: `setFen(null)` קרס, FEN משובש הכניס `pc=0`/קואורדינטות חורגות/`ep` מחוץ ללוח/`NaN` ל־`getFen()`, `unmake()` על מחסנית ריקה הוריד `sp=-1`, `think()` ללא ארגומנט קרס ו־`san(0)` השחית מצב; `mods/chess/mentor.js` ו־`lessons.js`: קריסות `TypeError` והחזרת `NaN` ב־`classify(null | NaN)`, `explain(illegal)`, `witty(null | unknown)`, `hint(null)`, `summary(null | unknown)` ו־`Lessons.check(E, null)`; `present/js/present.js`: היעדר `dispose()` שדלף לולאת `rAF`, מאזין `window.resize`, `6` מאזיני `canvas` ורנדרר, `.clear()` ללא שחרור GPU/טקסטורות `makeTextSprite`, לולאה אינסופית ב־`analyzeShadows({step:0})`, חלוקה באפס ב־`updateFan(h0===h1)` וצביטת `d=0`, ואי־גידור `setView(NaN)`/`setFov(NaN)`/`pick()`/`windowView(null)`; `present/js/data.js`: `world.ground(NaN, NaN)` החזיר `NaN` במקום `null`, `world.near` ו־`decodeRing(null)` לא גודרו; `pipeline/client/yazam-tiles.js`: היעדר `dispose()`, `tuneCamera(NaN)` הרעיל `camera.near/far`, `update`/`quoteBasis(null|NaN)` קרסו ו־`CONF_COL[b.c]` קרס מחוץ לטווח; `mods/plugins/buildings/plugin.js`: חוסר הגנת `!S.on` אחרי `await fetch(dekel.json)` וטעינת `roofTile.map`, אי־שחרור גאומטריות `kit`/`balc`/`bars`/`wallac`/`awn`/`stand` ומפות חומרים, והשארת `S.world`/`S.api` ב־`dispose()`; `adapters/50-life-lite.js`: `dispose()` לא שחרר GPU/`_dotTex` והותיר `window.YZTraffic` פעיל, `update(dt)` לא גידר `NaN`/`<=0`, `recolorPeds` קרס כש־`L.pedMesh` ריק ואתחול כפול הכפיל מערכי `cars`/`peds`; ו־`mods/shaders/look-pro.js`: `dispose()` לא שחרר `L.dome`/`L.envScene`/`L.heads`, לא ניקה `L.world`/`L.api`, וטיימר `L.handed` רץ גם לאחר הפעלה מחדש.
  - **תיקוני שורש ב־`TDD` (`RED 11 -> GREEN 348/348 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F143` (`js/itm.js` + `aviation/src/models.js`, שניהם מסונכרנים `48/48`):** גידור `NaN`/`Infinity`/קטבים ותחימת `eta` נגד גלישת `cosh` ב־`itm.js`; והוספת `export function disposeModel(root)` + `userData.dispose` לכל `makeJet`/`makeShip`/`makeRunway` + גידור `len`/`wid`/`canvas` ב־`models.js`.
    2. **ממצא `F144` (`mods/chess/engine.js`, `mentor.js`, `lessons.js`):** הקשחת `setFen`/`sqOf`/`unmake`/`think`/`san` ב־`engine.js`, הקשחת `witty`/`classify`/`explain`/`hint`/`summary` ב־`mentor.js` ו־`check()` ב־`lessons.js` (כל סוויטות השחמט `16/16` + `22/22` + `40/40` ירוקות).
    3. **ממצא `F145` (`present/js/present.js` + `data.js` מסונכרנים אל `mods/present/js/` ו־`preview/` + `pipeline/client/yazam-tiles.js`):** הוספת `dispose()` מלא ו־`disposeGroup()` לשחרור GPU וטקסטורות + גידור `step>0`/`setView`/`setFov`/`pick`/`windowView`/`updateFan`/צביטה ב־`present.js`; גידור `world.ground`/`world.near`/`decodeRing` ב־`data.js`; והוספת `dispose()` + גידור `update`/`tuneCamera`/`quoteBasis`/`CONF_COL` ב־`yazam-tiles.js`.
    4. **ממצא `F146` (`mods/plugins/buildings/plugin.js`, `adapters/50-life-lite.js`, `mods/shaders/look-pro.js`):** הוספת הגנת `!S.on` אחרי `fetch(dekel.json)` וטקסטורת `roofTile`, שחרור מלא של גאומטריות/מפות וניקוי `S.world`/`S.api` ב־`buildings/plugin.js`; גידור `dt`/`recolorPeds`/אתחול כפול + שחרור GPU/`_dotTex` ומחיקת `window.YZTraffic` ב־`50-life-lite.js`; ושחרור `L.dome`/`L.envScene`/`L.heads`, ניקוי `L.world`/`L.api` והגנת `if (L.on) return` לטיימר `L.handed` ב־`look-pro.js`.
  - **אחרי תיקון (`deep_hunt_r27.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `texDisposed=2`, `lifeGlobalCleared=true`, `lifeGeosDisposed=8`, `bldGeosDisposed=16`, `bldTexDisposed=2`, `ytDisposedOk=true`; אומת ויזואלית לאחר כיבוי והדלקה מחדש של התוספים ב־`shots/dh27_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block32`, `5/5 PASS`, `0` שגיאות JS — סה״כ `124` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block32`) | אריח `nat-sample` (לאחר היסט) | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב גני יוחנן (שפלה) | אריח `183_639` | כמות `123` מבנים | מרחק `3.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_ganeiyohanan.jpg`) |
| יישוב כפר דניאל (שפלה) | אריח `192_648` | כמות `67` מבנים | מרחק `1.7m` | חושך `0.2%` | הצלחה `PASS` (`shots/stageb_city_kfardaniel.jpg`) |
| יישוב גזר (שפלה) | אריח `190_642` | כמות `58` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_gezer.jpg`) |
| יישוב גמזו (שפלה) | אריח `193_647` | כמות `56` מבנים | מרחק `4.4m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_gimzo.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `14:17–14:20`, `RAM 3698MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`7.07s < 20s`**, זיכרון `71.2MB -> 104MB (1.46x < 1.5x; שיא סיום זהה 104MB)`, הליכה `6.26m`, רכב `5.4m` (`dark 13.7%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 1.9%, uniform 8.6%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1407.6 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `27`, `14:20`):** `test-night-fixes` **`348/348 PASS`** (`RED 11 -> GREEN 348/348`), `21/21` סוויטות אינטגרציה + `21` בדיקות מחלקות (`sky`/`aviation`/`maritime`/`audio`/`buildings`/`physics`/`present`/`procgen`) = **`42/42` סוויטות ירוקות**, `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`116`** (`< 200`).


## המשך רצוף חבילה 029 — סבב ציד עומק 28 (`03.12.2026 14:30–14:55`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r27.js --after` על HEAD `4931372`):** אומת שהענף נקי ומקומי בלבד ללא דחיפה/פריסה, והרצה חוזרת עברה עם **`0 findings`**, `faults=0`, `consoleErrs=0`.
- **ציד עומק סבב `28` (`deep_hunt_r28.js` — `14` מתאמים ומודולי ליבה שלא כוסו או כוסו חלקית ב־`r1–r27`: `adapters/41-far.js`, `adapters/55-aviation.js`, `adapters/32-atmosphere.js`, `adapters/33-lookpro.js`, `adapters/67-globe.js`, `adapters/69-gates.js`, `adapters/jlm/01-kotel.js`, `lab/cloud/frustum.js`, `scan/measure.js`, `scan/measure-site.js`, `engine/map/js/tileworker.js`, ו־`mods/buildings/src/{typology,landmarks,facades}.js`):**
  - **לפני תיקון (`before`):** אותרו **`8` קבוצות ממצאים חיות** — ביניהן **שבר חי בהפעלה מחדש של `41-far.js`** (`farReenabledOk=false`, `farResetAfterDispose=false`, דליפת `3/4` טקסטורות `mask`/`uOv`/`uReg`, היעדר שחזור `F.ocean.visible` ומרוץ טעינה אסינכרוני ללא `F.gen`); `55-aviation.js`: `dispose()` לא קרא ל־`A.jet.dispose()`/`A.ship.dispose()`/`restoreEnv()` ו־`mapInput()` קרס על `null`/`NaN`; `32-atmosphere.js`: הקצאת `Vector3` בכל פריים והרעלת `dt=NaN`; `33-lookpro.js`: חוסר `_gen` והשארת `self.settings`; `67-globe.js`: `MATH.v2ll(0,0,0)` החזיר `lat:NaN`, `subsolar(InvalidDate)` החזיר `NaN`, `gcKm(null)`/`raySphere(null)`/`isHorizonVisible(null)` קרסו, טעינת טקסטורות אסינכרונית ב־`build()` דלפה GPU אחרי `teardown()` מוקדם, ו־`dispose()` לא ניקה טיימרי `?globe=1` ואת `S.W`; `69-gates.js`: קריסות `null`/`NaN` ב־`pushOut`/`label` וטיימרים לא מנוקים ב־`dispose()`; `jlm/01-kotel.js`: `buried(NaN)=NaN`, `courses(0/NaN)` שבור, `blocks(0/NaN)` בלי `rnd` קורס, `area2`/`offsetRing`/`edges`/`westChain`/`along(null|L=0)` קורסים/מחזירים `NaN`, ו־`W` לא נוקה ב־`dispose()`; `lab/cloud/frustum.js`: `visible()` עם `hfov<=0`/`NaN` זרק `RangeError: Invalid array length` ו־`hfovDeg(0,0)`/`f35<=0` החזיר `NaN`/`Infinity`; `scan/measure.js` ו־`measure-site.js`: חלוקה באפס ב־`apply(w=0)`/`stats([x])`/`corr(bias<=-1)`/קנבס מוסתר `W=0`, קריסת `loadCal()` על אחסון פגום ודליפת `ImageBitmap`; `engine/map/js/tileworker.js`: קריסת אריח על טבעת ריקה ב־`decodeB5`, חלוקה באפס ב־`pitched(L=0)`, `terrH(NaN)`, `RangeError` על כביש קצר מ־`2` נק׳, וקריסת `handle(null)`/`geom` חורג; ו־`mods/buildings/src/{typology,landmarks,facades}.js`: פער הגנות `null`/`NaN` ודליפת `4` מאגרי `InstancedMesh` + `3` טקסטורות `DataTexture` ב־`facades.js:dispose()`.
  - **תיקוני שורש ב־`TDD` (`RED 10 -> GREEN 358/358 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F147` (`adapters/41-far.js`, `55-aviation.js`, `32-atmosphere.js`, `33-lookpro.js`):** שחרור GPU וטקסטורות מלא (`mask`/`uOv`/`uReg`/`earth`), איפוס `F.ready`/`F.ocean` ושומר אסינכרוני `F.gen` + `dt` ב־`41-far.js`; שחרור `A.jet`/`A.ship`/`restoreEnv`/`hiRadius`, שומר `A.gen` וגידור `mapInput(null/NaN)` ב־`55-aviation.js`; מיחזור `Z.focus` וגידור `dt`/כבישים ב־`32-atmosphere.js`; ושומר `self._gen` + איפוס `self.settings` ב־`33-lookpro.js`.
    2. **ממצא `F148` (`adapters/67-globe.js`, `69-gates.js`, `adapters/jlm/01-kotel.js`):** הקשחת כל `MATH` (`v2ll`/`ll2v`/`gcKm`/`subsolar`/`raySphere`/`isHorizonVisible`), שומר טקסטורות מאוחרות `S.buildGen` (`t.dispose()`), גידור `stepFly`/`stepFade`/`zoomBy` וניקוי טיימרים/`S.W` ב־`67-globe.js`; גידור `yaw`/`pushOut`/`label` ומעקב טיימרים/`W=null` ב־`69-gates.js`; והקשחת כל `core` + `if (!W) return false` ב־`jlm/01-kotel.js`.
    3. **ממצא `F149` (`lab/cloud/frustum.js`, `scan/measure.js`, `scan/measure-site.js`):** גידור `visible()`/`hfovDeg()`/`wgs84ToItm()` ב־`frustum.js`; והקשחת `homog`/`apply(w=0)`/`stats`/`corr`/`loadCal`/`draw`/`evPt`/`near` + `M.img.close()` ב־`measure.js` וב־`measure-site.js`.
    4. **ממצא `F150` (`engine/map/js/tileworker.js`, `mods/buildings/src/{typology,landmarks,facades}.js`):** גידור `decodeRing`/טבעות ריקות/`pitched(L=0)`/`buildGround`/`terrH`/`buildRoads`/`handle`/`geom` ב־`tileworker.js`; ויישור קו מלא של `mods/buildings/src/` (`null`/`NaN` ב־`typology`/`landmarks`, ושחרור `inst[kd].dispose()` + `uTexP/S/R` + `standaloneMat` ב־`facades.js`).
  - **אחרי תיקון (`deep_hunt_r28.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `farGeosDisposed=4`, `farMatsDisposed=4`, `farTexDisposed=5`, `farResetAfterDispose=true`, `farReenabledOk=true`, `globeWCleared=true`; אומת ויזואלית ב־`shots/dh28_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block33`, `4/4 PASS`, `0` שגיאות JS — סה״כ `128` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block33`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב גאליה (שפלה) | אריח `179_644` | כמות `33` מבנים | מרחק `3.6m` | חושך `0.7%` | הצלחה `PASS` (`shots/stageb_city_gealia.jpg`) |
| יישוב בית חנן (שפלה) | אריח `178_648` | כמות `70` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_beithanan.jpg`) |
| יישוב ניר צבי (שפלה) | אריח `187_651` | כמות `31` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_nirtzvi.jpg`) |
| יישוב סתריה (שפלה) | אריח `183_644` | כמות `55` מבנים | מרחק `2.8m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_sitria.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `14:49–14:54`, `RAM 3677MB`, `Kav gym` במצב `idle_ready`):** ריצה `1`: `15/16` (`load=5.83s`, `faults=0`, `errors=0`, `heap 70.9 -> 106.9MB = 1.51x` בשל שפל `startHeap`); ריצה `2`: **`16/16 (100%)`** — טעינה **`9.99s < 20s`**, זיכרון **`71.4MB -> 105.2MB (1.47x < 1.5x)`**, הליכה `5.09m`, רכב `7.32m` (`dark 12.9%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 0%, uniform 7.6%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `28`, `14:54`):** `test-night-fixes` **`358/358 PASS`** (`RED 10 -> GREEN 358/358`), `21/21` סוויטות אינטגרציה ומחלקות ירוקות, `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`120`** (`< 200`).

## Hunt 2026-12-03 13:32:48 (768x1024) — bugs=0 · heap=130.6MB
- 0 new bugs found in extended modes + monkey fuzz.

## המשך רצוף חבילה 029 — סבב ציד עומק 29 (`03.12.2026 16:10–16:26`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r28.js --after` על HEAD `35feb2c`):** אומת שהענף מקומי בלבד ללא דחיפה/פריסה, והרצה חוזרת עברה עם **`0 findings`**, `faults=0`, `consoleErrs=0`.
- **ציד עומק סבב `29` (`deep_hunt_r29.js` — `10` מודולי ריצה שלא הופיעו כלל ב־`r1–r28`: וורקרי הענן `lab/cloud/{radar,fusion-addon,esh27-vision.worker,esh27-accounts.worker,esh27-scan.worker}.js` + `npc/worker/llm-proxy.js`, פוענח האריחים הבינארי `engine/proposal-v2-binary/tileworker-yzb6.js`, צופה ומצלמת שטח `procgen/js/{viewer,capture}.js`, ומעבדת הרינדור `webgpu-lab/js/lab.js`):**
  - **לפני תיקון (`before`):** אותרו **`4` קבוצות ממצאים חיות** (כל `10` הקבצים נכשלו) — ביניהם באג `KV expirationTtl` חי ב־`radar.js` ששלח `60 * 864e5` (מילישניות במקום שניות — `5.18` מיליארד שניות!) ו־`JSON.parse` לא מוגן; חלוקה באפס ו־`NaN` ב־`fuse()` (`fusion-addon.js` ו־`esh27-vision.worker.js`) כש־`conf=0` או `dist_m<0`, אי־גידור `inView`/`getJ`/`syncScan`/`RUN` ופרמטרי `/task`/`/radar`/`/img`; באג `Object.prototype` חי ב־`npc/worker/llm-proxy.js` שבו `ROLES['toString']` עבר ולידציה ושלח פונקציה כפרומפט מערכת + קריסת `500` על `body=null`; מעבר נתיב `".."` ב־`esh27-scan.worker.js` + `okKey` ללא השוואה בזמן קבוע; קריסות `500` על `body=null` והיעדר תקרת אורך סיסמה ל־`PBKDF2` ב־`esh27-accounts.worker.js`; קריסות `RangeError`/`NaN` ב־`tileworker-yzb6.js` (מאגר קצר, חריגת מקטע, `pitched(L=0)`, `terrH(NaN)`, `stride<=0`, `np=0`, `handle(null)`, `geom` חורג); הכפלה אינסופית של `DATA.blds` + דליפת GPU ו־`CanvasTexture` ו־`InstancedMesh` ב־`procgen/js/viewer.js` וחלוקה באפס ב־`updCam`/`pick`/`pan`/`pinch`/`loadGLBs`; דליפת `Blob URL` בכל צילום (`URL.createObjectURL` ללא `revokeObjectURL`) וכפילות מאזיני GPS/מצפן ב־`procgen/js/capture.js`; וקריסת `summarize(null)`, דליפת `5` מאזיני `controls` וגאומטריות ב־`stop()`, חלוקה באפס בצביטה ובחלון מוסתר ו־`OOB` של `seg++/seg--` ב־`cpuWalk()` של `webgpu-lab/js/lab.js`.
  - **תיקוני שורש ב־`TDD` (`RED 8 -> GREEN 366/366 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F151` (`lab/cloud/{radar,fusion-addon,esh27-vision.worker,esh27-accounts.worker,esh27-scan.worker}.js` + `npc/worker/llm-proxy.js`):** תיקון `expirationTtl: 60 * 86400` + `safeParse` ו־`try/catch` ל־`hf`/`gh` ב־`radar.js`; גידור `sw>0`/`dist>=0`/`inView`/`getJ`/`syncScan`/`hasOwnProperty(RUN)` ואימות פרמטרי `/task`+`/radar`+`/img` ב־`fusion-addon.js` ו־`esh27-vision.worker.js`; הגנת `body()` לאובייקט רגיל, תקרת סיסמה `8–256`, `eq`/`parseObj`/`cleanAvatar` בטוחים וחסימת שם פרופיל ריק ב־`esh27-accounts.worker.js`; חסימת `".."`/`"."` + `eqC` + `TextDecoder` ב־`esh27-scan.worker.js`; וחסימת prototype lookup (`hasOwnProperty`) + `body=null` + גיזום `hits` ו־`503` עם CORS ב־`npc/worker/llm-proxy.js`.
    2. **ממצא `F152` (`engine/proposal-v2-binary/tileworker-yzb6.js`):** בדיקות גבולות ב־`parseContainer()`, הגנת חסר `TERR` ותת־גלישה `Math.max(0, ln[i] - 2)` ב־`decodeLo()`, גידור `L > 1e-6` ב־`pitched()`, גידור `terrH(NaN)`, `stride > 0` ב־`buildGround()`, `Math.max(0, R.np[i] - 1)` ב־`buildRoads()`, `Array.isArray(types)` ו־`handle(null)`/`geom` OOB.
    3. **ממצא `F153` (`procgen/js/viewer.js` + `procgen/js/capture.js`):** איפוס `DATA.blds.length = 0`, `disposeGroup()` + שחרור `InstancedMesh`/חומרי אמת/`CanvasTexture`, גידור `w>0 && h>0`, צביטה `d>1e-3`, `H>0` ב־`loadGLBs` והגנות `__triBudget`/`genCard`/`bldCard` ב־`viewer.js`; ו־`URL.revokeObjectURL`, ניקוי `clearWatch`/`removeEventListener` לפני רישום מחדש, וגידור `localStorage`/`S.n`/`accConf`/`updSky` ב־`capture.js`.
    4. **ממצא `F154` (`webgpu-lab/js/lab.js`):** הקשחת `summarize(null/NaN)`, החזרת cleanup מ־`controls()` והסרת כל `5` המאזינים + `scene.traverse` לשחרור GPU ב־`stop()`, גידור `d>1e-3` בצביטה ו־`Math.max(1, H())`, וגידור `dt>=0`/`seg+1 < segs.n`/`seg > 0` ב־`cpuWalk()`.
  - **אחרי תיקון (`deep_hunt_r29.js --after`):** **`0 findings`**, אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `savedTtl=5184000`, `llmProtoBlocked=true`, `scanDotDotBlocked=true`, `accNullBodySafe=true`, `summarizeNullSafe=true`; אומת ויזואלית ב־`shots/dh29_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block34`, `4/4 PASS`, `0` שגיאות JS — סה״כ `132` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block34`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב נופך (מרכז) | אריח `191_660` | כמות `64` מבנים | מרחק `5.5m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_nofekh.jpg`) |
| יישוב טירת יהודה (מרכז) | אריח `193_656` | כמות `39` מבנים | מרחק `5.5m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_tiratyehuda.jpg`) |
| יישוב נען (שפלה) | אריח `185_642` | כמות `20` מבנים | מרחק `5.5m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_naan.jpg`) |
| יישוב זיתן (שפלה) | אריח `188_653` | כמות `33` מבנים | מרחק `2.8m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_zeitan.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `16:23–16:25`, `RAM 3459MB`, `Kav gym` מושהה על סף RAM):** **`16/16 (100%)`** — טעינה **`7.12s < 20s`**, זיכרון **`81.9MB -> 106.5MB (1.30x <= 1.3x)`**, הליכה `5.09m`, רכב `8.2m` (`dark 11.6%`), רחפן `32.4m -> 20.2m`, העין הגדולה (`dark 1.9%, uniform 9.2%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1407.6 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `29`, `16:25`):** `test-night-fixes` **`366/366 PASS`** (`RED 8 -> GREEN 366/366`), `19/19` סוויטות אינטגרציה + `6` סוויטות מחלקות (`physics`, `audio`, `aviation`, `buildings`, `game/test-sim`, `test-sean-heights`) + `36/36` בדיקות ליבת `sky` (רק `plugin.test.mjs` מוגבל נתיב Windows) ירוקות, `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`120`** (`< 200`).

## המשך רצוף חבילה 029 — סבב ציד עומק 30 (`03.12.2026 16:30–16:52`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r29.js --after` על HEAD `62d1f19`):** אומת שהענף מקומי בלבד ללא דחיפה/פריסה, והרצה חוזרת עברה עם **`0 findings`**, `faults=0`, `consoleErrs=0`.
- **ציד עומק סבב `30` (`deep_hunt_r30.js` — `20` מודולי ריצה ומתאמי שטח שטרם הופיעו ב־`r1–r29`: מערך הסריקה `scan/{worker_v3.js,scan_sw.js,test-d1-shim.mjs}`, ממסר מרובה־המשתתפים `servers/esh27-mp/local-relay.mjs`, שלוש גרסאות המעבדה של רכב אריאל `lab/ariel-car-{g4,v3,v2}/57-ariel-car-*.js`, שתים־עשרה תוספי מעבדה `adapters/lab/{77,79,85,86,87,88,89,92,94,95,96,97}`, ודפי הדמו `aviation/demo.js` ו־`maritime/demo.js`):**
  - **לפני תיקון (`before`):** אותרו **`30` ממצאים חיים** — ביניהם עקיפת אימות אמיתית ב־`scan/worker_v3.js` כאשר `USER_KEYS` מוגדר ללא `SCAN_KEY`, פריסת מערך/מחרוזת מ־`X-Meta` אל `meta_json`, מעבר נקודה בודדת `"."` ב־`cleanSeg`, משתנה גלובלי `d1Ready` שדילג על יצירת טבלאות במופע D1 שני, כישלון גיבוי `loadPinned` בשגיאת רשת, ושבר של `test-d1-shim.mjs` ב־`Node 22.17` (`node:sqlite` דחה `?1/?2` עם `column index out of range`); קריסת `itemSession(null)`, שליחת `name=undefined`, מיון לא־רפלקסיבי, דליפת חיבור IDB ב־`readKey()` וחוסר הגנה על `registration.sync` ב־`scan_sw.js`; קריסת `RangeError` ב־`local-relay.mjs` (`Sock.close(99999)`), פריימים מפוצלים מעורבבים, דליפת אירועי סגירה אחרי `rooms.clear()` ב־`stop()`, אי־הגנה על `URIError` ו־`this.buf`; דליפות GPU מוחלטות בכל `3` גרסאות `ariel-car` (`g4` `0/27` גאומטריות `0/17` חומרים `0/3` טקסטורות, `v3` `0/29`/`0/16`/`0/1` + `world.arielCar` תלוי + קריסת `signedVolume(null)`, `v2` `0/20`/`0/10`/`0/2` + `world.arielCar` תלוי); דליפת **`25/25`** חוצצי `InstancedMesh` בכל `10` תוספי הארז (`85..97`), קריסה כש־`getContext('2d')===null` ב־`77` ו־`79`, ו־`10` וקטורי קריסה/`NaN` ב־`aviation/demo.js` וב־`maritime/demo.js` (`?t=`/`?scn=`/`?hour=`/`?wind=` שגויים, קוטב ב־`orbitalVel`, `joyMove R=0`, `resize h=0`, `dt<0`, לחיצה לפני `boat`, והיעדר `AV.dispose()`).
  - **תיקוני שורש ב־`TDD` (`RED -> GREEN 376/376 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F155` (`scan/worker_v3.js`, `scan/scan_sw.js`, `scan/test-d1-shim.mjs`):** תיקון `authed = uploadKeys.length === 0 || !!uploader`, אכיפת אובייקט רגיל ל־`USER_KEYS` ול־`parseMeta`, חסימת `"."`/`".."` ב־`cleanSeg`, החלפת `d1Ready` ל־`WeakSet`, גיבוי `try/catch` ב־`loadPinned`, תרגום `?N -> ?` ב־`test-d1-shim.mjs` (כך שכל `test-worker-v3` `9/9`, `test-worker-chunks` `17/17 + 10/10 --break`, ו־`test-profile` `21/21 + 11/11 --break` ירוקים מלא!), והקשחת `scan_sw.js` (`readKey finally`, `itemSession`, `dataUrlToBytes`, `uploadOne`, מיון רפלקסיבי ו־`registration.sync`).
    2. **ממצא `F156` (`servers/esh27-mp/local-relay.mjs`):** גידור קוד סגירה `[1000, 4999]` ב־`Sock.close`, הגנת `decodeRoomSeg` מפני `URIError`, אכיפת RFC 6455 על פריימים מפוצלים וסגירה בת בייט אחד, מגבלת גודל `this.buf`, וסימון `s.closed = true` לפני `destroy()` ב־`stop()`.
    3. **ממצא `F157` (`lab/ariel-car-{g4,v3,v2}/57-ariel-car-*.js`):** שחרור GPU מלא ומאוחד ללא כפילויות (`Set`) של כל הגאומטריות, החומרים והטקסטורות (כולל `texPlateCache`/`texRimCache`/`texEnvCache` ב־`g4`), ניקוי `activeWorld`/`S.car`/`S.wheelsOrig`/`world.arielCar`, הגנת אתחול כפול ו־`signedVolume(null)` ב־`v3`.
    4. **ממצא `F158` (`adapters/lab/{77,79,85,86,87,88,89,92,94,95,96,97}` + `aviation/demo.js` + `maritime/demo.js`):** הוספת `c.dispose()` לכל `10` תוספי הארז עם `InstancedMesh` (`25/25` שוחררו), חלופת `DataTexture` ל־`getContext('2d')===null` ב־`77`/`79`, וגידור כל `10` וקטורי הקריסה/`NaN` והוספת `AV.dispose()` בדמואים של תעופה וים.
  - **אחרי תיקון (`deep_hunt_r30.js --after`):** **`0 findings`** (`30 -> 0`), אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), `g4 27/27 geo 17/17 mat 3/3 tex`, `v3 29/29 16/16 1/1`, `v2 20/20 10/10 2/2`, `10/10` תוספי הארז `25/25` משוחררים, `77/79` בטוחים, `scan` ו־`local-relay` ודמואים `100%` ירוקים; אומת ויזואלית ב־`shots/dh30_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block35`, `4/4 PASS`, `0` שגיאות JS — סה״כ `136` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block35`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב חפץ חיים (שפלה) | אריח `179_632` | כמות `17` מבנים | מרחק `4m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_hafetzchaim.jpg`) |
| יישוב גליל ים (שרון) | אריח `183_672` | כמות `120` מבנים | מרחק `2.2m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_glilyam.jpg`) |
| יישוב בית נחמיה (מרכז) | אריח `193_654` | כמות `15` מבנים | מרחק `4.4m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_beitnehemia.jpg`) |
| יישוב כפר מל״ל (שרון) | אריח `188_673` | כמות `38` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kfarmalal.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `16:48–16:50`, `RAM 3471MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`8.05s < 20s`**, זיכרון **`71.3MB -> 105.5MB (1.48x < 1.5x)`**, הליכה `5.63m`, רכב `7.15m` (`dark 13.5%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 20.6%, uniform 17.7%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1353.6 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `30`, `16:49`):** `test-night-fixes` **`376/376 PASS`** (`RED -> GREEN 376/376`), **`31/31`** סוויטות אינטגרציה, סורק ומחלקות ירוקות (כולל `test-worker-chunks --break` `10/10` ו־`test-profile --break` `11/11`), `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`120`** (`< 200`).

## Hunt 2026-12-03 15:32:56 (768x1024) — bugs=0 · heap=102.5MB
- 0 new bugs found in extended modes + monkey fuzz.


## המשך רצוף חבילה 029 — סבב ציד עומק 31 (`03.12.2026 18:00–18:44`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r30.js --after` על HEAD `a367246`):** אומת שהענף מקומי בלבד ללא דחיפה/פריסה, והרצה חוזרת עברה עם **`0 findings`**, `faults=0`, `consoleErrs=0`.
- **ציד עומק סבב `31` (`deep_hunt_r31.js` — `15` מודולי ריצה ושרתים שטרם הופיעו ב־`r1–r30`: חמשת וורקרי ה־`Cloudflare` `servers/esh27-mp/worker.js`, `servers/esh27-scan-export/worker.js`, `servers/esh27-scan-hq/worker.js`, `scan/worker.js`, `pipeline/worker/worker.js`; פורק ה־Worker של מעבדת ה־WebGPU `webgpu-lab/js/tileworker.js`; אפליקציית המפה התלת־ממדית `engine/map/js/app.js`; שבעה תוספי מעבדה `adapters/lab/{59-agents,60-kav,69-place-itm,70-lighthouse,93-chess-station,93-iriya-scan-cloud,98-haerez-water-meters}.js`; ומודול טעינת הנכסים `assets/pack/LOADER-snippet.js`):**
  - **לפני תיקון (`before`):** אותרו **`42` ממצאים חיים** — ביניהם חוסר הגנת `503` ל־`!env.ROOMS`, אי־ניקוי שם ב־`Room.accept()`, העברת קודי סגירה לא תקינים (`99999`/`NaN`) ו־`ws.send()` לא מוגן ב־`esh27-mp/worker.js`; מעבר `"."`/`".."` ב־`SESSION_RE`/`NAME_RE`/`clean()`, קבלת אסימון פג תוקף כש־`nowS=NaN`, הגשת `image/svg+xml` (וקטור XSS) וחוסר גבול להקצאת `Uint8Array`/לולאת חתיכות ב־`esh27-scan-export/worker.js`; סינגלטון מודולי `let ready = false` שמפיל מופע D1 שני, שמירת מערכי `X-Meta` ומידות שליליות וחלוקה באפס ב־`PAGE` ב־`esh27-scan-hq/worker.js`; השוואת מפתח לא קבועת־זמן, היעדר `400` ב־`/api/img` ריק, `since` שלילי וחסר `nosniff` ב־`scan/worker.js`; קריסת `500` על `null` ב־`saveCorrection()`, קבלת `floors: true` כקומה `1`, קריסת ייצוא על אובייקט R2 פגום יחיד ואי־התאמת סיומות אריחים ב־`pipeline/worker/worker.js`; קריסות `handle(null)`, טבעת ריקה, כביש `0` נקודות, `geom` OOB, `terrH(NaN)` ו־`pitched(L=0)` ב־`webgpu-lab/js/tileworker.js`; דליפות חומרי GPU ב־`showShell()`/`drawPlot()`/`clearStreet()`/`dropTile()`, `dispose()` חלקי, קריסת `document.activeElement===null`, חלוקה באפס ב־`pan()`/`resize()`, `NaN` ב־`flyTo`/`setTime`/`H`, ולולאת `setTimeout` אינסופית ב־`goResult()` ב־`engine/map/js/app.js`; ודליפות `InstancedMesh` ב־`98-haerez-water-meters`/`93-chess-station`/`59-agents`, דליפות אתחול כפול ב־`93`/`59`/`60`, קריסת `getContext('2d')===null` ב־`70-lighthouse`, קריסות `null`/`NaN`/`log.msg`/base64 קצר ב־`59`/`60`/`69`/`93-iriya-scan-cloud`, וחוסר הגנה וניקוי `PMREM` ב־`LOADER-snippet.js`.
  - **תיקוני שורש ב־`TDD` (`RED 12 -> GREEN 388/388 PASS` ב־`test-night-fixes.js`):**
    1. **ממצא `F159` (`servers/esh27-{mp,scan-export,scan-hq}/worker.js`, `scan/worker.js`, `pipeline/worker/worker.js`):** הקשחת כל `5` הוורקרים (`503` בלי `env`, חסימת `"."`/`".."`, `WeakSet` ב־`scan-hq`, חסימת `image/svg+xml` וגבולות חתיכות/זיכרון ב־`scan-export`, השוואה קבועת־זמן ו־`nosniff` ב־`scan/worker.js`, וחסימת `null`/`boolean`/סיומות אריח שגויות ודילוג בטוח על JSON פגום ב־`pipeline/worker/worker.js` — כל בדיקות הוורקרים הקיימות `test-export`, `test-hq`, `test-worker` ירוקות `100%`).
    2. **ממצא `F160` (`webgpu-lab/js/tileworker.js`):** סנכרון מלא של הקשחות פענוח/גאומטריה (`decodeRing`/`decodeB5`/`shape`/`pitched L>1e-6`/`buildGround`/`terrH`/`buildRoads`/`handle`/`geom`).
    3. **ממצא `F161` (`engine/map/js/app.js`):** שחרור חומרי GPU ב־`showShell`/`drawPlot`/`clearStreet`/`dropTile`, השלמת `dispose()` מלא (`seaFar`, חומרי בסיס, `loupe`, טיימרים ומאזיני חלון), גידור `activeElement`, חלוקה ב־`0`, `paintLoupe`, `flyTo`/`setTime`/`H`, ותקרת `60` ניסיונות ב־`goResult()`.
    4. **ממצא `F162` (`adapters/lab/{59,60,69,70,93-chess-station,93-iriya-scan-cloud,98}` + `assets/pack/LOADER-snippet.js`):** הוספת `c.dispose()` לכל `InstancedMesh` ומניעת דליפות אתחול כפול, חלופת `DataTexture` ב־`70-lighthouse`, הקשחת `dt`/`log.msg`/`obj`/`E,N`/`atob`+`byteLength`, ונרמול נתיב + ניקוי `pmremRT` ב־`LOADER-snippet.js`.
  - **אחרי תיקון (`deep_hunt_r31.js --after`):** **`0 findings`** (`42 -> 0`), אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), כל ה־`InstancedMesh` שוחררו (`waterMeters 1/1`, `chessStation 3/3`, `agents 1/1`), כל `5` הוורקרים + `webgpu-lab/tileworker` + `engine/map/app` + `LOADER-snippet` ירוקים; אומת ויזואלית ב־`shots/dh31_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block36`, `4/4 PASS`, `0` שגיאות JS — ציון דרך `140` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block36`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב גנתון (מרכז) | אריח `192_651` | כמות `38` מבנים | מרחק `3.6m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_ginaton.jpg`) |
| יישוב בן זכאי (שפלה) | אריח `175_640` | כמות `47` מבנים | מרחק `1.2m` | חושך `0.2%` | הצלחה `PASS` (`shots/stageb_city_benzakai.jpg`) |
| יישוב קבוצת יבנה (שפלה) | אריח `173_636` | כמות `42` מבנים | מרחק `3.8m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kvutzatyavne.jpg`) |
| יישוב משגב דב (שפלה) | אריח `177_636` | כמות `54` מבנים | מרחק `2.8m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_misgavdov.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `18:41–18:43`, `RAM 4356MB`, `Kav gym` מושהה/מוכן):** **`16/16 (100%)`** — טעינה **`8.9s < 20s`**, זיכרון **`84.4MB -> 118MB (1.40x < 1.5x)`**, הליכה `8.33m`, רכב `10.47m` (`dark 14.1%`), רחפן `32.5m -> 20.4m`, העין הגדולה (`dark 2%, uniform 9.1%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1364.4 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `31`, `18:44`):** `test-night-fixes` **`388/388 PASS`** (`RED 12 -> GREEN 388/388`), **`29/29`** סוויטות אינטגרציה, וורקרים, סורק ומחלקות ירוקות, `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**.


## המשך רצוף חבילה 029 — סבב ציד עומק 32 (`03.12.2026 18:50–19:33`, נתיב `l029`, ענף `ag/night-playtest`)

- **אימות פתיחה (`deep_hunt_r31.js --after` על HEAD `0a10996`):** אומת שהענף מקומי בלבד ללא דחיפה/פריסה, והרצה חוזרת עברה עם **`0 findings`**, `faults=0`, `consoleErrs=0`.
- **ציד עומק סבב `32` (`deep_hunt_r32.js` — `16` מודולי ריצה, כלי שחרור ויישומי סריקה שטרם הופיעו ב־`r1–r31` + חוסם שער שחרור חי: `adapters/15-sea-lod-governor.js`, `adapters/67-globe.js`, `tools/studio-release-gate.js`, `tools/wire_adapters_into_index.mjs`, `adapters/lab/{84-haerez-bins,93-haerez-electric-cabinet,19-sean-heights,71,72,75,76,78,80,81}.js`, `adapters/90-pending.js`, ויישומי הסריקה `scan/walk-src.html` + `scan/scan-site.html`):**
  - **לפני תיקון (`before`):** אותרו **`26` ממצאים חיים** — ביניהם כשל חי של שער השחרור `tools/studio-release-gate.js` (`RELEASE_GATE_FAILED`) עקב `backdrop-filter:blur(8px)` האסור ב־`adapters/67-globe.js`; באג prototype lookup (`TIER_PROFILES['toString']`), קריסות `null` options/stats/center, קריסות/`NaN` על `ringSpec` פגום, קבלת משולשים/קריאות שליליות ודליפת מופע+מאזין `quality:tier` באתחול כפול/`dispose()` ב־`15-sea-lod-governor.js`; זריקת שגיאה לא מוגנת על JSON חסר/`null`, מעקף `NaN` ב־`history.build` שמרעיל את בדיקת המונוטוניות, ושישה מעקפי `undefined`/`NaN` שקטים בשערי הפיילוט וה־DTM ב־`tools/studio-release-gate.js`; שבר CLI ב־Windows (`'file://' + process.argv[1]`), קריסת `wireHtmlString(null)`, זיהוי שווא בתוך הערות HTML והפרת מיקום `14-drawcall-coalescer-120gate.js` אחרון ב־`tools/wire_adapters_into_index.mjs`; דליפת **`6/6`** חוצצי `InstancedMesh` ב־`84-haerez-bins.js`, קריסות `init(null)` בלי `YZW_placeITM` בכל `9` תוספי המעבדה (`71,72,75,76,78,80,81,84,93-electric`), קריסת `19-sean-heights.js` בלי `location` ו־`90-pending.js` בלי `YZW`; ובישום הסריקה `scan/walk-src.html` + `scan/scan-site.html`: **`5` קריסות חיות** (`Cannot read properties of null (reading 'lat')`) בלחיצת `#go` לפני נעילת GPS, קריאה כפולה ל־`sensors()` (`watchCount=2`, `frameIvCount=2`) בסירוב מצלמה, קריסת `advance()` כש־`S.track` ריק, מפתח `track` כפול ב־`S`, חלוקה באפס ב־`drawHud`/`moveLL` וגרסת `measure-site.js` ישנה ב־`scan-site.html` (חלוקה באפס ב־`apply`/`draw` ודליפת `ImageBitmap`).
  - **תיקוני שורש ב־`TDD` (`RED 12 -> GREEN 400/400 PASS` ב־`test-night-fixes.js` — ציון דרך `400` בדיקות יחידה!):**
    1. **ממצא `F163` (`adapters/67-globe.js` + `adapters/15-sea-lod-governor.js`):** הסרת `backdrop-filter:blur(8px)` מ־`#yzGlobeInfo` (מעבר `tools/studio-release-gate.js` אל **`RELEASE_GATE_PASSED`**!), והקשחת `15-sea-lod-governor.js` (`getTierProfile` עם `hasOwnProperty`, גידור `null` options/stats/center, אימות `ringSpec`, קיבוע `>= 0` לסטטיסטיקות וניקוי מלא של מופע קודם ומאזין `quality:tier` באתחול כפול וב־`dispose()` — ללא מגע בגזרת ממצא `6` של בצלאל).
    2. **ממצא `F164` (`tools/studio-release-gate.js` + `tools/wire_adapters_into_index.mjs`):** גידור קובץ/JSON חסר או `null`, אכיפת `Number.isInteger(h.build) && h.build >= 1` בהיסטוריית גרסאות, חסימת כל `6` מעקפי `undefined`/`NaN` בפיילוט וב־DTM (`roof_asl_m`, `n_independent_sources`, `sigma_floors`, `sigma_pos_m`, `sigma_ground_m`, `dtmSigma`); ותיקון `pathToFileURL` ל־Windows CLI, הגנת `null`, סינון הערות HTML ושמירת `14-drawcall-coalescer-120gate.js` אחרון ב־`wire_adapters_into_index.mjs`.
    3. **ממצא `F165` (`adapters/lab/{84,93-electric,19-sean-heights,71,72,75,76,78,80,81}` + `adapters/90-pending.js`):** הוספת `c.dispose()` ל־`InstancedMesh` ומערכי חומרים ב־`84-haerez-bins.js` (`6/6` משוחררים), גידור `world && world.scene` בכל `9` תוספי המעבדה, הגנת `window`/`location` + `hasOwnProperty` ב־`19-sean-heights.js`, והגנת `YZW` ב־`90-pending.js`.
    4. **ממצא `F166` (`scan/walk-src.html` + בנייה מסונכרנת של `scan/scan-site.html` עם `measure-site.js`):** הסרת `track:null` הכפול, מניעת כפילות `sensors()` (`S._sens`), מניעת קריסת `autoShoot`/`shoot` לפני נעילת GPS ו־`advance()` על `S.track` ריק, גידור `moveLL`/`dirName`/`drawHud`/`drawMap`/`still`/`demo`, וסנכרון מלא של מודול המדידה המוקשח (`apply w=0`, `stats`, קנבס מוסתר, `M.img.close()`) לתוך `scan-site.html`.
  - **אחרי תיקון (`deep_hunt_r32.js --after`):** **`0 findings`** (`26 -> 0`), אפס תקלות תוספים (`faults=0`), אפס שגיאות קונסול (`consoleErrs=0`), אפס שגיאות בדף הסריקה (`scanErrs=[]`, `watchCount=1`, `frameIvCount=1`), `binsImDisposed=6/6`, `studio-release-gate` = **`RELEASE_GATE_PASSED`**; אומת ויזואלית ב־`shots/dh32_world_after.jpg`.
- **סריקת `4` יישובים חדשים עם אריחי תלת־ממד אמיתיים (`upgraded.js --phase cities --cities-set block37`, `4/4 PASS`, `0` שגיאות JS — סה״כ `144` ערים ויישובים ישראליים אמיתיים מעבר לאשדוד!):**

| יישוב (`block37`) | אריח `nat-sample` | מבנים קרובים (`180` מ׳) | מרחק הליכה | אחוז חושך | תוצאה וצילום מאומת |
|---:|---:|---:|---:|---:|---:|
| יישוב מישר (שפלה) | אריח `175_636` | כמות `51` מבנים | מרחק `1.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_meishar.jpg`) |
| יישוב כפר אביב (שפלה) | אריח `174_636` | כמות `41` מבנים | מרחק `3.3m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_kfaraviv.jpg`) |
| יישוב יגל (שפלה) | אריח `186_653` | כמות `8` מבנים | מרחק `4.9m` | חושך `0%` | הצלחה `PASS` (`shots/stageb_city_yagel.jpg`) |
| יישוב שדה ורבורג (שרון) | אריח `189_678` | כמות `12` מבנים | מרחק `6.5m` | חושך `0.1%` | הצלחה `PASS` (`shots/stageb_city_sdewarburg.jpg`) |

- **בדיקה תקנית נקייה (`standard.js --settle-gc`, `19:28–19:31`, `RAM 4841MB`, `Kav gym` במצב `idle_ready`):** **`16/16 (100%)`** — טעינה **`7.69s < 20s`**, זיכרון **`83.1MB -> 104.3MB (1.26x <= 1.3x)`**, הליכה `4.55m`, רכב `8.2m` (`dark 11.4%`), רחפן `32.6m -> 20.4m`, העין הגדולה (`dark 2.1%, uniform 8.8%`), כדור הארץ וחזרה (`israelVis=true`), בלימת חללית (`1418.4 -> 1342.8 km/h`), שחמט (`PASS`), השוואה (`PASS`), אפס תקלות תוספים (`faults=0`) ואפס שגיאות קונסול (`errors=0`).
- **סוויטות אימות מלאות (סבב `32`, `19:31`):** `test-night-fixes` **`400/400 PASS`** (`RED 12 -> GREEN 400/400`), `tools/studio-release-gate.js` = **`RELEASE_GATE_PASSED`**, **`35/35`** סוויטות אינטגרציה, וורקרים, סורק ומחלקות ירוקות (כולל `chunks --break` ו־`profile --break`), `sky/tools/build.mjs --check` תקין (`2` קבצים), `sync-copies` **`48/48` (`0` הבדלים)**, `decisions_ledger.py verify` **`OK` (`6` רשומות, `head=96d08dd9fa8b`)**, ספירת צילומים `shots/` = **`121`** (`< 200`).
