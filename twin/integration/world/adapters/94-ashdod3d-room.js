/* 94-ashdod3d-room.js – חדר "אשדוד תלת־ממד": שער מהעולם הקלאסי אל מנוע העיר של דניאל גיילר (WORLD27-ASHDOD3D-001, 01.01.2027)
 *
 * מה זה: שורה בתפריט ☰ שפותחת את החדר ashdod3d/ באותה נקודה שבה הדמות עומדת (?ll=רוחב,אורך WGS84).
 *   מהחדר חוזרים לכאן בכפתור "⇄ חזרה לעולם 27", שמגיע עם ?ll= – והשער הקיים (69-gates.js) מציב את הדמות שם.
 *
 * אמת:
 *   · החדר הוא דף נפרד עם מנוע משלו (Three.js 0.187, מודול). הוא לא חלק מהסצנה של העולם הקלאסי (three.min.js גלובלי),
 *     ולכן הרכב, הדמויות וכפר אש לא נמצאים בתוכו. זה מעבר בין שני מנועים, לא מיזוג.
 *   · המודול לא משנה שום נתון ולא נוגע ב-game.js. בלי הקובץ הזה העולם הקלאסי זהה לגרסה 0.8.1.
 *
 * כיבוי: ?ashdod3d=0 בכתובת, או מחיקת שורת הסקריפט מ-index.html.    קוד: YZAshdod3D.enter() · YZAshdod3D.url()
 * לוגיקה טהורה (נבדקת ב-node: require של הקובץ מחזיר את core).
 */
(function (root) {
  'use strict';

  const core = {
    ROOM: 'ashdod3d/',
    /** האם המודול כבוי בכתובת */
    disabled(search) { return typeof search === 'string' && /[?&]ashdod3d=0(&|$)/.test(search); },
    /** קואורדינטות תקינות בתחום ישראל בקירוב (מונע קישור עם ערכים שבורים) */
    validLL(lat, lon) { return Number.isFinite(lat) && Number.isFinite(lon) && lat > 29 && lat < 34 && lon > 34 && lon < 36; },
    /** כתובת החדר; בלי מיקום תקין – בלי ?ll= והחדר נפתח בנקודת ברירת המחדל שלו */
    url(lat, lon) { return core.ROOM + (core.validLL(lat, lon) ? '?ll=' + lat.toFixed(6) + ',' + lon.toFixed(6) : ''); },
    /** האם הדפדפן יכול להריץ את החדר (WebGL2 + פענוח gzip מובנה) */
    capable(win) { try { const c = win.document.createElement('canvas'); return !!c.getContext('webgl2') && 'DecompressionStream' in win; } catch (_) { return false; } },
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }
  try { if (!root || !root.YZW || typeof root.YZW.register !== 'function' || !root.document) return; } catch (_) { return; }
  let bootSearch = '';
  try { bootSearch = (root.location && root.location.search) || ''; } catch (_) { return; }
  if (core.disabled(bootSearch)) return;

  // ------------------------------------------------------------------ דפדפן
  let W = null, active = false, obs = null, timer = null;
  const notice = (msg, opt) => { try { if (root.YZW && typeof root.YZW.notice === 'function') root.YZW.notice(msg, opt); } catch (_) { /* */ } };

  /** מיקום הדמות ב-WGS84, או null אם העולם עוד לא מוכן */
  function here() {
    try {
      const p = W && W.player && W.player.pos, C = W && W.coords;
      if (!p || !C || typeof C.toRealITM !== 'function' || !root.ITM || typeof root.ITM.itmToWgs84 !== 'function') return null;
      const i = C.toRealITM(p.x, p.z), g = root.ITM.itmToWgs84(i.E, i.N);
      return core.validLL(g.lat, g.lon) ? g : null;
    } catch (_) { return null; }
  }
  function url() { const g = here(); return g ? core.url(g.lat, g.lon) : core.url(NaN, NaN); }
  function enter() {
    if (!core.capable(root)) { notice('🏙 החדר דורש דפדפן עדכני (WebGL2). העולם הרגיל ממשיך לעבוד.', { kind: 'warn', ms: 4500 }); return false; }
    const u = url();
    try { root.location.href = u; } catch (_) { return false; }
    return true;
  }

  // שורה בתפריט ☰ (התפריט נבנה מחדש בכל פתיחה ב-game.js → מוסיפים בכל בנייה, כמו 69-gates.js)
  function menuRow() {
    if (!active) return;
    const m = root.document.getElementById('menu'); if (!m || m.querySelector('#yzAshdod3dRow')) return;
    const row = root.document.createElement('div'); row.id = 'yzAshdod3dRow';
    const h = root.document.createElement('h3'); h.style.marginTop = '10px'; h.textContent = '🏙 אשדוד תלת־ממד · כל העיר';
    const r = root.document.createElement('div'); r.className = 'row';
    const b = root.document.createElement('button'); b.className = 'btn pri'; b.id = 'yzAshdod3dGo'; b.textContent = 'כניסה לחדר';
    const t = root.document.createElement('div'); t.className = 'mut'; t.style.fontSize = '11px';
    t.textContent = 'המנוע של דניאל גיילר: טיסה, הליכה, נהיגה, חיפוש רחובות, מפה קטנה ושעון יום ולילה. נפתח כדף נפרד באותה נקודה, ומשם חוזרים לכאן.';
    r.appendChild(b); row.appendChild(h); row.appendChild(r); row.appendChild(t);
    b.addEventListener('click', () => { m.style.display = 'none'; enter(); });
    const anchor = m.querySelector('#yzGatesRow') || m.querySelector('#stats');   // מעל שערי ירושלים, כדי שהשורה תיראה בטלפון בלי גלילה ארוכה
    if (anchor) m.insertBefore(row, anchor); else m.appendChild(row);
  }
  function hookMenu() {
    const m = root.document.getElementById('menu'); if (!m) return false;
    menuRow();
    if (obs) { try { obs.disconnect(); } catch (_) { /* */ } obs = null; }
    if (typeof root.MutationObserver === 'function') { try { obs = new root.MutationObserver(menuRow); obs.observe(m, { childList: true }); } catch (_) { obs = null; } }
    return true;
  }

  const api = { core, enter, url, here };
  try { root.YZAshdod3D = api; } catch (_) { /* */ }
  try { root.YZW.register({
    id: 'ashdod3d-room', name: 'חדר אשדוד תלת־ממד (המנוע של דניאל גיילר)', dept: 'integration', order: 94,
    init(world) {
      W = world; active = true;
      if (timer) { clearInterval(timer); timer = null; }
      if (!hookMenu()) { let n = 0; timer = setInterval(() => { if (!active || hookMenu() || ++n > 40) { clearInterval(timer); timer = null; } }, 500); }
    },
    dispose() {
      active = false;
      if (timer) { clearInterval(timer); timer = null; }
      if (obs) { try { obs.disconnect(); } catch (_) { /* */ } obs = null; }
      try { const row = root.document.getElementById('yzAshdod3dRow'); if (row) row.remove(); } catch (_) { /* */ }
      W = null;
    },
  }); } catch (_) { /* */ }
})(typeof window !== 'undefined' ? window : globalThis);
