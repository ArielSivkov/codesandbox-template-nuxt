// רזולוציה דינמית (js/drs.js): יורדת כשאיטי, עולה כשיש מרווח, לא מתנדנדת, לא יורדת מתחת לרצפה. node integration/tools/test-drs.js
'use strict';
const D = require('../world/js/drs.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
function run(st, ms, secs, base, fps = 60) { const dt = 1 / fps; let last = null; for (let t = 0; t < secs; t += dt) { const r = D.step(st, ms, dt, base); if (r != null) last = r; } return last; }
{ const st = D.create(); const r = run(st, 16.7, 30, 1.5); ok(r === null && st.scale === 1, 'מלא 60 fps: לא משנים כלום'); }
{ const st = D.create(); run(st, 28, 3, 1.5, 35); ok(st.scale < 1 && st.scale >= 0.8, `35 fps: ירידה הדרגתית (${st.scale} אחרי 3 ש')`); run(st, 28, 20, 1.5, 35); ok(Math.abs(st.scale - 0.7) < 1e-6, `נשאר איטי: עוצרים ברצפה 0.7 (${st.scale})`); }
{ const st = D.create(); run(st, 40, 30, 1.0, 25); ok(Math.abs(st.scale - 0.85) < 1e-6, `בסיס 1.0: רצפה 0.85 פיקסל (${st.scale})`); }
{ const st = D.create(); run(st, 28, 20, 1.5, 35); run(st, 16.7, 40, 1.5); ok(st.scale === 1, `חזר מרווח: עולים בחזרה ל-1 (${st.scale})`); }
{ // נדנוד: ברזולוציה מלאה איטי, צעד אחד מתחת מהיר
  const st = D.create(); let ups = 0, downs = 0, prev = st.scale;
  for (let t = 0; t < 300; t += 1 / 50) { const ms = st.scale > 0.95 ? 24 : 16.7; D.step(st, ms, 1 / 50, 1.5); if (st.scale > prev) ups++; if (st.scale < prev) downs++; prev = st.scale; }
  ok(ups + downs <= 8, `מצב גבולי 300 ש': לכל היותר 8 שינויים (${ups} עליות, ${downs} ירידות)`); ok(st.scale < 1, 'בסוף נשארים מתחת לסף הבעייתי'); }
{ const st = D.create(); ok(D.step(st, NaN, 0.016, 1.5) === null && D.step(st, 16, 0, 1.5) === null, 'קלט שבור מתעלם'); }
{ const st = D.create(); const r = run(st, 28, 3, 2.0, 35); ok(r != null && r < 2.0 && Math.abs(r - 2.0 * st.scale) < 0.01, `מחזיר יחס פיקסלים = בסיס × קנה מידה (${r})`); }
console.log(fail ? `drs: ${fail} נכשלו` : 'drs: הכול עבר'); process.exit(fail ? 1 : 0);
