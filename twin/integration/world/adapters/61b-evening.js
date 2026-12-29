/* אור אחר הצהריים והדמדומים (משוער לפי צילומים, לא מדידת אור). כיבוי: ?evening=0 או בחלון המודולים – התמונה חוזרת בדיוק למה שהייתה.
 *
 * הבעיה (נמדד בדף): אור היום דועך עם ‎(שמש+4)/14 (js/game.js) ואור הלילה עולה עם ‎(2−שמש)/8 (30-atmo-lite.js). סביב השקיעה שניהם קטנים,
 *   ולכן חשיפה × אור שמיים ירד מ-1.59 בצהריים ל-0.57 בשעה 16:29 – חלש יותר מהלילה (1.49). בחורף זה מה שרואים כבר מ-16:00.
 * התיקון: כמו עין או מצלמת טלפון שמסתגלות לאור. בין ‎+12° ל-‎−9° המכפלה לא יורדת מתחת ל-E.floor, ומשם עולה ברצף אל אור הלילה (E.night).
 *   אותו הגבר חל גם על השמש הנמוכה (הניגוד בין שמש לצל נשמר). רק max: כשהאור כבר חזק מספיק – בצהריים ובלילה – אין שום שינוי.
 * כיול (צילומים של אריאל): החוף 12.12.2026 ‏16:29–16:34 ‏(photos/scan-1212, ‏VID_162937 ו-VID_163440: חול L 34–42, שמיים L 49–75),
 *   דמדומים 23.11.2026 ‏17:09–17:10 ‏(photos/089–096.jpg, לכל הכיוונים: ראש השמיים L 28–50 לפי חשיפת הטלפון, האופק L 54–66).
 * צבע העננים בערב וכיול היום (take/4) נמצאים ב-61-beauty.js ונדלקים רק כשהמודול הזה דולק (window.YZEvening.on).
 * אין כאן גאומטריה, טקסטורה או קריאת ציור. רץ אחרי 61-beauty בכל 'env', בלי זיכרון בין קריאות (אותה שעה = אותה תמונה).
 */
(function () {
  'use strict';
  const WIN = typeof window !== 'undefined' ? window : globalThis;
  const E = Object.assign({
    floor: 1.1, night: 1.492,          // חשיפה × אור שמיים: רצפה בערב; ערך הלילה הקיים (1.32 × 1.13)
    sunGain: 2.2,                      // תקרת ההגבר לשמש הנמוכה
    warm: 0xf0dfd6, warmK: 0.35,       // גוון חם ליד האופק (שיא ב-‎+2°)
    top: 0x81a5ba, hor: 0xa8c5d2, fog: 0x6b7f8b,   // 16:29 בחוף: תכלת בין העננים / רצועה בהירה באופק / בניינים רחוקים כהים מהשמיים
    duskTop: 0x29426a, duskK: 0.9, duskHor: 0x8691a6, duskHorK: 0.8,    // 17:09–17:10: ראש השמיים כחול עמוק, האופק כחול-אפור (אמצע של שמונה צילומים לכל הכיוונים)
  }, WIN.YZEvening || {});
  E.on = false;                        // נדלק רק ב-init: כך ?evening=0, חלון המודולים ועולם בלי המודול מקבלים את התמונה הקודמת
  try { WIN.YZEvening = E; } catch (_) { /* frozen window */ }
  const clamp = (x, a, b) => (!Number.isFinite(x) ? a : x < a ? a : x > b ? b : x);
  const smooth = x => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
  /** הרצפה לפי גובה השמש (מעלות): שטוחה עד ‎−3°, משם עולה ברצף אל ערך הלילה ב-‎−9°. מחוץ לתחום: 0 = אין רצפה. */
  E.floorAt = el => (!Number.isFinite(el) || el > 14 || el < -9 ? 0 : (E.floor + (E.night - E.floor) * smooth((-3 - el) / 6)) * smooth((14 - el) / 2));
  E.smooth = smooth;
  const col = h => new THREE.Color(h);
  const runs = id => { try { return YZW.plugins().some(p => p.id === id && (p.state === 'on' || p.state === 'loading')); } catch (_) { return false; } };
  // js/game.js לא מאפס את צבעי אור השמיים; אטמו-לייט כן, בכל env. כשהוא כבוי מאפסים כאן, אחרת הגוון היה מצטבר ונשאר גם בצהריים
  function ownColours(world) { const h = world && world.hemi, A = WIN.YZAtmoLite; if (!h || (A && A.root)) return; if (h.color && h.color.set) h.color.set(0xdcecff); }
  function env(world) {
    if (!E.on || !world || !world.renderer || typeof THREE === 'undefined') return;
    if (world.providers && world.providers.atmosphere) return;   // מחלקת האווירה המלאה פעילה: היא קובעת את האור
    const el = world.sun && Number.isFinite(world.sun.elevation) ? world.sun.elevation : 30, r = world.renderer, h = world.hemi;
    const cloud = clamp(world.weather && world.weather.cloud, 0, 1), heavy = smooth((cloud - 0.3) / 0.45);
    ownColours(world);
    if (el > 14 || el < -13) return;
    // מדרגה בחשיפה ב-‎−9° ‏(61-beauty עובר בבת אחת לחשיפת לילה): מתיישרת בהדרגה בין ‎−7° ל-‎−9°. בלי 61-beauty אין מדרגה, וגם אין מי שמאפס את החשיפה בכל env (התוספת הייתה מצטברת)
    const xn = WIN.YZBeauty && WIN.YZBeauty.exposure && WIN.YZBeauty.exposure.night;
    if (el < -7 && el >= -9 && xn > r.toneMappingExposure && runs('beauty')) r.toneMappingExposure += (xn - r.toneMappingExposure) * smooth((-7 - el) / 2);
    if (h && h.color && h.color.lerp) {
      const need = E.floorAt(el) / Math.max(0.05, r.toneMappingExposure);
      if (need > h.intensity) { const g = need / Math.max(0.05, h.intensity); h.intensity = need; if (world.sunLight && el > 0) world.sunLight.intensity *= Math.min(E.sunGain, g); }
      h.color.lerp(col(E.warm), E.warmK * smooth(1 - Math.abs(el - 2) / 10));
    }
    // שמיים: אותו חור היה גם בכיפה (תכלת כהה מאוד בין עננים בהירים). מתחת לעננים כבדים – תכלת וקו אופק בהיר מהצילומים; בערב בהיר – רק הבהרה קלה למעלה
    const u = world.sky && world.sky.material && world.sky.material.uniforms, sc = world.scene;
    const k = smooth((12 - el) / 8) * smooth((el + 5) / 5);
    if (u && u.top && u.top.value && u.top.value.lerp && u.hor && u.hor.value && u.hor.value.lerp) {
      if (k > 0) { u.top.value.lerp(col(E.top), k * (0.35 + 0.6 * heavy)); u.hor.value.lerp(col(E.hor), k * 0.9 * heavy); }
      const d = smooth((-1 - el) / 5) * smooth((el + 13) / 5); if (d > 0) { u.top.value.lerp(col(E.duskTop), d * E.duskK); u.hor.value.lerp(col(E.duskHor), d * E.duskHorK); }
    }
    if (k > 0 && heavy > 0 && sc) { if (sc.fog && sc.fog.color && sc.fog.color.lerp) sc.fog.color.lerp(col(E.fog), k * 0.85 * heavy); if (sc.background && sc.background.lerp) sc.background.lerp(col(E.hor), k * 0.9 * heavy); }
  }
  E.env = env;   // לבדיקה (integration/tools/test-evening.js)
  // הדלקה וכיבוי באמצע: מחשבים את האור מההתחלה (js/game.js ואז כל מאזיני env), וכתמי הפנסים נבנים מחדש (30-atmo-lite מניח אותם על השיפוע רק כשהמודול דולק)
  const refresh = () => { const A = WIN.YZAtmoLite; if (A) try { A.lampDirty = true; A.lampT = 0; } catch (_) {} try { if (typeof YZW !== 'undefined' && YZW.setWeather) YZW.setWeather({}); } catch (_) {} };
  if (typeof YZW === 'undefined' || !YZW.register) return;
  try {
    YZW.register({
      id: 'evening', name: 'אור אחר הצהריים ודמדומים (משוער לפי צילומים)', dept: 'integration (→ look-pro)', order: 61.5,
      init(world, api) {
        if (!world || !api || typeof THREE === 'undefined' || typeof THREE.Color !== 'function') return;
        E.on = true; api.on('env', () => env(world)); refresh();
      },
      dispose(world) { if (!E.on) return; E.on = false; ownColours(world); if (world && world.hemi && world.hemi.groundColor && !(WIN.YZAtmoLite && WIN.YZAtmoLite.root)) try { world.hemi.groundColor.set(0xa08f70); } catch (_) {} refresh(); },
    });
  } catch (_) {}
})();
