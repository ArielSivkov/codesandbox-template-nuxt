/* כניסת הצגה (?pres=1) – לקישור שנשלח לגורם מקצועי (עירייה, יזם) ולא לשחקן.
 * רץ ראשון (לפני host.js והמתאמים), ולכן יכול לכבות דרך הכתובת מתאמי מעבדה שקוראים את location.search בזמן הטעינה.
 * מה משתנה: מסך פתיחה מקצועי (מבט על העיר קודם, רחוב שני, קרדיט לכל מקור נתונים), בלי תגי מעבדה (SpaceX/A27, גרסה וקומיט),
 * בלי סוכני המעבדה וקַו, ופתיחה בשעה האמיתית בישראל. העולם עצמו, הנתונים והבדיקות – זהים.
 * מ-1.1.2027 (לקראת פגישת 14.1): כתובת בלי ?pres מציגה את כניסת ההצגה. המצב המלא (משחק, סוכנים, חשבון): ?pres=0.
 * שני דגלים, שורה אחת כל אחד, מחזירים את ההתנהגות הקודמת: PRES_DEFAULT ו-PRES_HIDE_SALES (למטה).
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  if (typeof URLSearchParams !== 'function') return;
  try { if (window.__yzPresBooted) return; } catch (_e) {}
  var qs;
  try { qs = new URLSearchParams(typeof location.search === 'string' ? location.search : ''); } catch (_e) { return; }
  var PRES_DEFAULT = true;      // true: כתובת בלי ?pres = כניסת ההצגה. false: ההתנהגות הקודמת (בלי ?pres = המשחק המלא)
  var PRES_HIDE_SALES = true;   // true: בהצגה בלבד מוסתרים פרק "שיפוץ מעטפת · כמויות" בכרטיס הבניין והכפתור "מודיעין" (?intel=1 מחזיר את הכפתור). false: מוצגים כמו קודם
  if (qs.get('pres') === '0') return;            // המצב המלא, במפורש
  var changed = false;
  if (!qs.has('pres')) { if (!PRES_DEFAULT) return; qs.set('pres', '1'); changed = true; }   // נכתב לכתובת, כי מתאמים אחרים קוראים את pres מ-location.search
  try { if (Object.isExtensible(window)) window.__yzPresBooted = true; } catch (_e) {}
  // מתאמי מעבדה שלא שייכים להצגה: סוכני המעבדה (59), קַו (60, פונה לשרת חיצוני), מתזמר SpaceX/A27 (80)
  // account (60): יוצר חשבון מכשיר אנונימי בשרת חיצוני וכפתור 👤 – שייך למשחק, לא להצגה. ?account=1 מחזיר.
  var off = { agents: '0', kav: '0', account: '0', nointro: '' };
  // בסצנת "מטה אשדוד" הלוח של המטה הוא התוכן המוצג (כל פריט עם מקור). לוח המודיעין (47-intel: רשימות מחקר, חלקן לא אומתו) ושכבת
  // "100 מוקדי הכוח" (47-power-centers) מציגים אותם מקומות בניסוח אחר ומכסים את הלוח – כבויים. ?intel=1 / ?powercenters=1 מחזירים.
  if (/^ashdod-hq$/.test(qs.get('scene') || '')) { off.intel = '0'; off.powercenters = '0'; }
  if (PRES_HIDE_SALES) off.intel = '0';
  for (var k in off) if (Object.prototype.hasOwnProperty.call(off, k) && !qs.has(k)) { qs.set(k, off[k]); changed = true; }
  if (!qs.has('view')) { qs.set('view', 'eye'); changed = true; }
  if (changed && typeof history !== 'undefined' && history && typeof history.replaceState === 'function') {
    var pth = '', hsh = '';
    try { pth = typeof location.pathname === 'string' ? location.pathname : ''; } catch (_e) {}
    try { hsh = typeof location.hash === 'string' ? location.hash : ''; } catch (_e) {}
    try { history.replaceState(null, '', pth + '?' + qs.toString().replace(/=(?=&|$)/g, '') + hsh); } catch (_e) { /* iframe/file origin */ }
  }
  try { if (Object.isExtensible(window)) window.YZ_PRES = true; } catch (_e) {}

  var headEl = null; try { headEl = document.head; } catch (_e) { headEl = null; }
  if (headEl && typeof document.createElement === 'function' && !document.getElementById('yzPresCss')) {
    var css = document.createElement('style');
    css.id = 'yzPresCss';
    css.textContent = [
      '#yzw-spacex-a27-pill,#yzw-spacex-a27-drawer,#yzw-version-badge,#yzw-version-panel,#fps{display:none!important}',
      // פריטי משחק ומעבדה (נבדק בדפדפן 27.12.2026): מחליף כלי הרכב, "למשחק", העסק/הנכסים/השכונה שלי, GPS, שערי ירושלים, מודולים, FPS,
      // ובכרטיס הבניין: סימון נכס, הצעת מחיר באתר אחר, "זה העסק שלי", כניסה לנכס. הכלים המקצועיים (שכבות, מדידה, שמש, חיפוש) נשארים.
      '#mode,#yzPlay,#bMine,#yzMineP,#yzHome,#yzMods,#yzAcct,#mBiz,#mGps,#mFps,#stats,#yzGatesRow{display:none!important}',
      '#card #cMine,#card #cQuote,#card #yzBiz,#card #cBiz,#card #cIn,#card #yzPlPres,#card .acts a[href*="yazam.esh27.com"]{display:none!important}',
      // פסי המשחק ברמת הרחוב (מהירות, רוח "לדוגמה", דלק, תאריך עברי וירח): מוסתרים; הכפתור ℹ "פסי מידע" (בתפריט ⋯) מחזיר אותם
      'body:not(.yz-info) #hud,body:not(.yz-info) #yzHUDp{display:none!important}',
      PRES_HIDE_SALES ? '#card .yzEnvQ{display:none!important}' : '',
      '#load h1{font-size:30px;margin-bottom:4px}',
      '#load .yzPresSub{font-size:15px;color:var(--fg);max-width:520px;margin:0 auto 10px;line-height:1.55}',
      '#load ul.yzPresPts{list-style:none;padding:0;margin:0 auto 14px;max-width:460px;text-align:right;font-size:13.5px;color:var(--mut);line-height:1.6}',
      '#load ul.yzPresPts li{padding-right:18px;position:relative}',
      '#load ul.yzPresPts li:before{content:"";position:absolute;right:2px;top:.62em;width:7px;height:7px;border-radius:50%;background:var(--acc)}',
      '#load .yzPresCred{font-size:11px;color:var(--mut);max-width:520px;margin:10px auto 0;line-height:1.5}'
    ].join('\n');
    try { headEl.appendChild(css); } catch (_e) {}
  }

  function splash() {
    var L = document.getElementById('load'); if (!L) return;
    var h = L.querySelector('h1'), p = L.querySelector('p');
    if (h) h.innerHTML = 'אשדוד · <em>עולם 27</em>';
    if (p) {
      p.className = 'yzPresSub';
      p.textContent = 'תאום דיגיטלי תלת־ממדי של אשדוד. אב־טיפוס עובד, נבנה מנתונים פתוחים, ורץ בדפדפן ובטלפון בלי התקנה.';
      if (!L.querySelector('.yzPresPts')) {
        var ul = document.createElement('ul'); ul.className = 'yzPresPts';
        ul.innerHTML = '<li>כ־7,400 בניינים עם גובה, טווח שגיאה (±) ומקור בכרטיס של כל בניין</li>' +
          '<li>שמש וצל לפי תאריך ושעה, ושעות שמש בכל חזית</li>' +
          (PRES_HIDE_SALES ? '<li>שרטוט מגרש על המפה</li>' : '<li>אומדן כמויות למעטפת בניין, ושרטוט מגרש על המפה</li>') +
          '<li>מה שמשוער – מסומן "משוער" על המסך</li>';
        if (typeof p.after === 'function') p.after(ul);
        else if (p.parentNode && typeof p.parentNode.insertBefore === 'function') p.parentNode.insertBefore(ul, p.nextSibling || null);
      }
    }
    var foot = L.querySelector('p[style]');
    if (foot) { foot.className = 'yzPresCred'; foot.removeAttribute('style');
      var sh = null; try { sh = window.YZ_SEAN_HEIGHTS; } catch (_e) { sh = null; }   // קובץ הגבהים המדודים נטען? (סקריפט defer, כבר רץ כשמגיעים לכאן)
      var hTxt = (sh && sh.count > 0) ? 'גבהים מדודים: GIS עיריית אשדוד, שכבה 13 (מקור אחד, לא אומת בשטח)' : 'גבהי בניינים: משוערים (מסומן בכרטיס הבניין)';
      foot.textContent = 'מקורות: בניינים ורחובות © תורמי OpenStreetMap (ODbL) · ' + hTxt + ' · קרקע: SRTM · מנוע: three.js · דמות: Quaternius (CC0) · ESH27'; }
  }
  // כפתורי הכניסה נוצרים ב-host.js; כשהם מופיעים – מבט על העיר ראשון וראשי
  function buttons() {
    var dev = document.getElementById('yzGoDev'), game = document.getElementById('yzGoGame');
    if (!dev || !game) return false;
    dev.textContent = '🏙 מבט על העיר'; dev.className = 'btn pri'; dev.style.cssText = 'font-size:16px;padding:10px 18px';
    game.textContent = '🚶 ברמת הרחוב'; game.className = 'btn'; game.style.cssText = 'font-size:16px;padding:10px 18px;border-color:var(--acc)';
    if (game.parentNode && dev.parentNode === game.parentNode) game.parentNode.insertBefore(dev, game);
    return true;
  }
  // כניסה "ברמת הרחוב": נקודת ההתחלה הרגילה עומדת מול גזע עץ על המדרכה. בהצגה – 15% מתחילת מקטע הארז
  // רחוב הארז, מסגרת האריחים, אותו כיוון: מבט פתוח לאורך הרחוב (נבדק בצילום, 30.11.2026).
  function street() {
    if (!window.YZW || !YZW.bus || typeof YZW.bus.on !== 'function') return false;
    try {
      YZW.bus.on('started', function (e) {
        if (!e || e.mode !== 'walk' || qs.has('at') || !(YZW.world && YZW.world.home)) return;
        var A = [164760.9, 634186.6];
        try { YZW.placeAt(A[0], A[1], YZW.world.home.yaw, true); } catch (err) { /* נשארים בנקודה הרגילה */ }
      });
    } catch (_e) { return false; }
    return true;
  }
  var ivButtons = null, ivStreet = null, dclHooked = false;
  function boot() {
    try { splash(); } catch (_e) {}
    var n = 0; ivButtons = setInterval(function () { try { if (buttons() || ++n > 400) { clearInterval(ivButtons); ivButtons = null; } } catch (_e) { clearInterval(ivButtons); ivButtons = null; } }, 50);
    var m = 0; ivStreet = setInterval(function () { try { if (street() || ++m > 400) { clearInterval(ivStreet); ivStreet = null; } } catch (_e) { clearInterval(ivStreet); ivStreet = null; } }, 20);
  }
  function cleanupPres() {
    if (ivButtons) { try { clearInterval(ivButtons); } catch (_e) {} ivButtons = null; }
    if (ivStreet) { try { clearInterval(ivStreet); } catch (_e) {} ivStreet = null; }
    if (dclHooked && typeof document.removeEventListener === 'function') { try { document.removeEventListener('DOMContentLoaded', boot); } catch (_e) {} dclHooked = false; }
    try { if (Object.isExtensible(window)) window.__yzPresBooted = false; } catch (_e) {}
  }
  if (typeof window.addEventListener === 'function') { try { window.addEventListener('pagehide', cleanupPres, { once: true }); } catch (_e) {} }
  var rs = ''; try { rs = document.readyState; } catch (_e) {}
  if (rs === 'loading' && typeof document.addEventListener === 'function') { try { dclHooked = true; document.addEventListener('DOMContentLoaded', boot); } catch (_e) { dclHooked = false; boot(); } } else boot();
})();
