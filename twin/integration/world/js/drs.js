/* רזולוציה דינמית (02.12.2026, בקשת אריאל: "שהמשחק יהיה חלק").
 * בטלפון רוב הזמן הולך על צביעת פיקסלים (שיידרים, צל, עננים). במקום לקפוץ ישר לשכבת איכות נמוכה (ההחלטה של host אחרי 5 ש' מתחת ל-36 fps),
 * מקטינים קודם את יחס הפיקסלים בצעדים קטנים, ומחזירים אותו כשיש מרווח. כל השאר (צל, עננים, צמחייה) נשאר כמו שהוא.
 *   - זמן פריים ממוצע (EMA של מילישניות, לא של fps) מעל 20 מ"ש (פחות מ-50 fps) במשך 1.2 ש' → יורדים צעד (‎-0.1).
 *   - מתחת ל-17.8 מ"ש (56 fps ומעלה, כלומר בתקרת מסך 60 הרץ) במשך 6 ש' → עולים צעד.
 *   - אם ירדנו תוך 10 ש' אחרי עלייה – התקרה ננעלת צעד מתחת למשך 90 ש', ובכל נדנוד נוסף פי 2 (עד 24 דק').
 *   - הרצפה: 70% מיחס הבסיס של השכבה, ולא מתחת ל-0.85 פיקסל לפיקסל CSS.
 * ?drs=0 מכבה. הפונקציה step טהורה – נבדקת ב-integration/tools/test-drs.js.
 */
(function (root) {
  'use strict';
  const P = { slowMs: 20, fastMs: 17.8, slowS: 1.2, fastS: 6, step: 0.1, minScale: 0.7, minPr: 0.85, bounceS: 10, lockS: 90, coolS: 1.0 };
  function create() { return { scale: 1, ema: 16.7, slow: 0, fast: 0, cool: 0, sinceUp: 1e9, ceil: 1, lockT: 0, lockN: 0, changes: 0 }; }
  /** צעד אחד. st = מצב (משתנה במקום), ms = זמן הפריים האחרון, dt = שניות, base = יחס הפיקסלים של השכבה.
   *  מחזיר יחס פיקסלים חדש אם צריך לשנות, אחרת null. */
  function step(st, ms, dt, base) {
    if (!(ms > 0) || !(dt > 0)) return null;
    st.ema += (Math.min(ms, 100) - st.ema) * 0.08;
    st.cool -= dt; st.sinceUp += dt;
    if (st.lockT > 0) { st.lockT -= dt; if (st.lockT <= 0) st.ceil = 1; }
    if (st.ema > P.slowMs) st.slow += dt; else st.slow = Math.max(0, st.slow - dt * 2);
    if (st.ema < P.fastMs) st.fast += dt; else st.fast = 0;
    const lo = Math.min(1, Math.max(P.minScale, P.minPr / Math.max(base, 1e-3)));
    let next = st.scale;
    if (st.cool <= 0 && st.slow > P.slowS && st.scale > lo + 1e-6) {
      next = Math.max(lo, st.scale - P.step);
      if (st.sinceUp < P.bounceS) { st.ceil = next; st.lockT = P.lockS * Math.pow(2, Math.min(st.lockN++, 4)); }
    } else if (st.cool <= 0 && st.fast > P.fastS && st.scale < Math.min(1, st.ceil) - 1e-6) {
      next = Math.min(1, st.ceil, st.scale + P.step); st.sinceUp = 0;
    }
    if (Math.abs(next - st.scale) < 1e-6) return null;
    st.scale = +next.toFixed(3); st.slow = 0; st.fast = 0; st.cool = P.coolS; st.changes++;
    return +(base * st.scale).toFixed(3);
  }
  const api = { P, create, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.YZDRS = api;
})(typeof window !== 'undefined' ? window : globalThis);
