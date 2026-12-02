# הצעת תיקון לממצא 3 – היעלמות קרקע ושדה רחוק בגובה 2–12 ק"מ בחללית (טיוטה לבצלאל)

- **מאת:** נתיב הבדיקות `l029` (סוכן `Antigravity`, ענף `ag/night-playtest`), `02.12.2026`
- **סטטוס:** טיוטה מוצעת בלבד (`PROPOSED`) — לא הוחלה על קובצי בצלאל (`55-aviation.js` / `41-far.js`) בהתאם לחלוקת הגזרות בחבילה `029`.

## שחזור חי ומדידות (`f3_repro.js`, `412×915`, `?tier=medium&nat=0`)

| שלב / גובה | זווית אף | טווח מצלמה `cam.far` | טווח ערפל `fog` | מצב שדה רחוק `YZFar.on` | אחידות פיקסלים `uniform` | צילום מסך |
|---:|---:|---:|---:|---:|---:|---:|
| גובה `2,089m` (התחלת טיפוס) | `-2.3°` | `8,000m` | `2,000–6,000m` | כבוי (`false`) | `20.6%` (`167` גוונים) | [צילום 2.1 ק"מ](file:///C:/27Devs/twin-ag-night/twin/integration/tools/night-playtest/shots/f3_spaceship_2_5km.jpg) |
| גובה `7,697m` (מבט מטה) | `-37.4°` | `8,000m` | `2,000–6,000m` | כבוי (`false`) | `62.2%` (`141` גוונים) | [צילום 7.7 ק"מ](file:///C:/27Devs/twin-ag-night/twin/integration/tools/night-playtest/shots/f3_spaceship_6_5km.jpg) |
| גובה `12,569m` (מבט מטה) | `-48.4°` | `8,000m` | `2,000–6,000m` | כבוי (`false`) | `75.7%` (`147` גוונים) | [צילום 12.6 ק"מ](file:///C:/27Devs/twin-ag-night/twin/integration/tools/night-playtest/shots/f3_spaceship_11km.jpg) |

- **תצפית ויזואלית מאומתת:** כבר ב־`2.1` ק״מ נחתכת מסגרת אריחי אשדוד בקצה חד אל ריק אפור; ב־`7.7` ק״מ הקרקע נבלעת כמעט לחלוטין בערפל בז׳ אחיד; וב־`12.6` ק״מ אין שום קרקע, ים או קו חוף נראים מתחת לחללית.

## שורש הבעיה בקוד (שלושה צווארי בקבוק משולבים)

1. **מתאם השדה הרחוק `41-far.js` (שורה `114`):** הכיפה האזורית (`400` ק״מ `NASA` + מסכת חוף `OSM 100m`) וכדור הארץ (`far-globe`) מופעלים אך ורק במצב `"העין הגדולה"` (`world.player.mode === 'dev' && v.alt > 90`), ונשארים כבויים לחלוטין במצבי `spaceship` ו־`jet`.
2. **מתאם התעופה `55-aviation.js` (שורה `36`):** טווח הראייה והערפל קשיחים לתקרה נמוכה מדי (`cam.far` נעצר ב־`8000m`, והערפל `scene.fog` נעצר ב־`near=2000m, far=6000m`). כתוצאה מכך מעל `6` ק״מ הערפל אטום `100%`, ומעל `8` ק״מ הקרקע נחתכת לגמרי מחוץ לפירמידת הראייה (`far clip plane`).
3. **פיזיקת פני השטח `55-aviation.js` (שורה `45`):** מועבר `far: null` אל `makeWorld`, ולכן מחוץ לגבולות אריח אשדוד המערכת מתייחסת לכל שאר הארץ כאל מים בגובה `0` (ולא נטענים נכסי `mods/aviation/data/` שחסרים במארז הווב).

## הצעת התיקון המינימלית והנקייה (ללא נכסים חדשים, `0 KB` תוספת)

במקום לשכפל נכסי `FarField` כבדים, יש לחבר את מצבי `spaceship` ו־`jet` ישירות אל שכבת השדה הרחוק שכבר קיימת וטעונה ב־`41-far.js` (`assets/far/far_ov.png`, `region_day.jpg`, `earth_day_2k.jpg`):

1. **בקובץ `twin/integration/world/adapters/41-far.js` (שורה `114`):**
   - להרחיב את תנאי ההפעלה מ־`world.player.mode === 'dev'` אל:
     ```js
     const isHighMode = world.player.mode === 'dev' || world.player.mode === 'spaceship' || world.player.mode === 'jet';
     const v = F.view, on = !!(v && isHighMode && v.alt > 90);
     ```
2. **בקובץ `twin/integration/world/adapters/55-aviation.js` (`enter`, `update`, `exit`):**
   - ב־`enter`: לשמור את `cam.far`, `fog.near`, `fog.far` המקוריים כדי לשחזר אותם ביציאה.
   - ב־`update`:
     - לכתוב בכל פריים ל־`window.YZFar.view`:
       ```js
       if (window.YZFar) {
         const alt = Math.max(0, p.y - Math.max(0, world.data.H(p.x, p.z)));
         window.YZFar.view = { tx: p.x, tz: p.z, dist: alt, alt };
       }
       ```
     - להגדיל דינמית את `cam.far` לפי הגובה (עד מרחק ראיית האופק והכדור, למשל `Math.min(4e7, Math.max(12000, alt * 18 + 20000))`) בלי לשבור עומק קרוב (`cam.near` עולה בהדרגה מ־`0.3` ל־`2` מעל `2` ק״מ ו־`20` מעל `20` ק״מ למניעת `z-fighting`).
     - לדלל ערפל לפי גובה (`fog.far = Math.max(6000, alt * 12)` ו־`fog.near = fog.far * 0.35`, ומעל `35` ק״מ לדעוך/לבטל ערפל כפי ש־`41-far.js` עושה בחלל).
   - ב־`exit`: לשחזר `cam.near`/`cam.far`/`fog` ולאפס `window.YZFar.view = null`.
3. **בדיקת אימות מוצעת (אחרי יישום אצל בצלאל):**
   - להריץ `node twin/integration/tools/night-playtest/f3_repro.js` ולוודא שבגבהים `2.5` ק״מ, `7` ק״מ ו־`12` ק״מ: `YZFar.on === true`, `camFar >= 100000`, `uniformPct < 50%` (במקום `75.7%`), וקווי החוף והיבשה נראים בבירור בצילומי המסך.
