/* gpslock.js – נעילת GPS לפני הכניסה לעולם (בקשת אריאל 01.12.2026).
 * במקום קריאה אחת (שיכולה להיות ישנה או גסה) אוספים קריאות טריות כמה שניות, זורקים את הגסות, ונכנסים כשהמיקום התייצב.
 * לוגיקה טהורה בלבד (נבדקת ב-node: tools/test-gpslock.js); הדפדפן מחובר ב-game.js. המיקום לא נשלח לשום מקום.
 * אמת: הדיוק המדווח הוא מה שהטלפון מדווח (accuracy של הדפדפן). GPS של טלפון ברחוב נותן בדרך כלל כמה מטרים, לא מטר;
 * לכן הדיוק שמוצג הוא של הקריאה הטובה ביותר בחלון, ולא "ממוצע משופר" – השגיאות בין קריאות סמוכות תלויות זו בזו.
 */
(function (root) {
  'use strict';
  const core = {
    MAX_ACC: 50,     // מ' – קריאה גסה מזה לא נכנסת
    GOOD_ACC: 5,     // מ' – מתחת לזה נחשב "ננעל" (משוער: הטוב שטלפון נותן ברחוב פתוח)
    MIN_FIXES: 3,    // קריאות טובות לפחות
    WINDOW_S: 6,     // רק קריאות מהשניות האחרונות
    MIN_S: 2,        // לא ננעלים לפני שעברו 2 ש' מהקריאה הראשונה (הקריאה הראשונה לרוב גסה)
    TIMEOUT_S: 12,   // אחרי 12 ש' מהקריאה הראשונה נכנסים עם הטוב ביותר שיש
    NOFIX_S: 25,     // בלי אף קריאה 25 ש' (כולל זמן חלון ההרשאה) → מוותרים
    dist(a, b) {
      if (!a || !b || !Number.isFinite(a.lat) || !Number.isFinite(a.lon) || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) return 0;
      if (Math.abs(a.lat) > 90 || Math.abs(b.lat) > 90 || Math.abs(a.lon) > 180 || Math.abs(b.lon) > 180) return 0;
      const k = 110900, c = Math.cos((a.lat + b.lat) / 2 * Math.PI / 180);
      return Math.hypot((a.lat - b.lat) * k, (a.lon - b.lon) * 111320 * c);
    },
    create(now) { return { t0: (typeof now === 'number' && Number.isFinite(now)) ? now : 0, tFirst: null, fixes: [] }; },
    push(st, f) {
      const ok = v => typeof v === 'number' && Number.isFinite(v);
      if (!st || typeof st !== 'object' || Object.isFrozen(st) || !Array.isArray(st.fixes) || Object.isFrozen(st.fixes) || !f || typeof f !== 'object' || !ok(f.lat) || !ok(f.lon) || !ok(f.acc) || !ok(f.t) || f.acc <= 0 || Math.abs(f.lat) > 90 || Math.abs(f.lon) > 180) return false;
      try {
        if (st.tFirst === null || !ok(st.tFirst)) st.tFirst = f.t;
        st.fixes.push({ lat: f.lat, lon: f.lon, acc: f.acc, t: f.t }); if (st.fixes.length > 40) st.fixes.splice(0, st.fixes.length - 40);
      } catch (_) { return false; }
      return true;
    },
    /** הערכת מיקום מהקריאות הטריות: ממוצע משוקלל (1/acc²) של הקריאות שקרובות בדיוקן לטובה ביותר. */
    estimate(st, now) {
      if (!st || typeof st !== 'object' || !Array.isArray(st.fixes) || typeof now !== 'number' || !Number.isFinite(now)) return null;
      const ok = v => typeof v === 'number' && Number.isFinite(v);
      const w = [];
      let best = Infinity;
      for (let i = 0; i < st.fixes.length; i++) {
        const f = st.fixes[i];
        if (!f || typeof f !== 'object' || !ok(f.lat) || !ok(f.lon) || !ok(f.acc) || !ok(f.t) || f.acc <= 0 || Math.abs(f.lat) > 90 || Math.abs(f.lon) > 180 || now - f.t < -1 || now - f.t > core.WINDOW_S || f.acc > core.MAX_ACC) continue;
        w.push(f);
        if (f.acc < best) best = f.acc;
      }
      if (!w.length) return null;
      const cut = Math.max(best * 2, best + 3), used = w.filter(f => f.acc <= cut);
      let sw = 0, lat = 0, lon = 0; for (const f of used) { const a = Math.max(f.acc, 0.1), k = 1 / (a * a); sw += k; lat += f.lat * k; lon += f.lon * k; }
      if (!(sw > 0) || !Number.isFinite(sw)) return null;
      const e = { lat: lat / sw, lon: lon / sw, acc: best, n: used.length, spread: 0 };
      for (const f of used) e.spread = Math.max(e.spread, core.dist(e, f));
      return e;
    },
    /** {done, reason: 'locked'|'timeout'|'nofix'|null, e} */
    status(st, now) {
      if (!st || typeof st !== 'object' || typeof now !== 'number' || !Number.isFinite(now)) return { done: false, reason: null, e: null };
      const e = core.estimate(st, now);
      if (st.tFirst === null || typeof st.tFirst !== 'number' || !Number.isFinite(st.tFirst)) {
        const t0 = (typeof st.t0 === 'number' && Number.isFinite(st.t0)) ? st.t0 : 0;
        return now - t0 >= core.NOFIX_S ? { done: true, reason: 'nofix', e: null } : { done: false, reason: null, e: null };
      }
      const el = now - st.tFirst;
      if (e && e.n >= core.MIN_FIXES && e.acc <= core.GOOD_ACC && e.spread <= Math.max(3, e.acc) && el >= core.MIN_S) return { done: true, reason: 'locked', e };
      if (el >= core.TIMEOUT_S) return { done: true, reason: e ? 'timeout' : 'nofix', e };
      return { done: false, reason: null, e };
    },
    label(s) {
      if (!s || !s.e || !Number.isFinite(s.e.acc)) return '🛰 מחפש לוויינים…';
      return `🛰 ננעל על המיקום… ±${Math.round(s.e.acc)} מ' לפי הטלפון (${Number.isFinite(s.e.n) ? s.e.n : 0} קריאות)`;
    },
  };
  Object.freeze(core);
  if (typeof module !== 'undefined' && module && module.exports) module.exports = core;
  else if (root) try { root.GPSLock = core; } catch (_) {}
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
