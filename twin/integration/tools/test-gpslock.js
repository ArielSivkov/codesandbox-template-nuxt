// בדיקת נעילת ה-GPS (לוגיקה טהורה): node integration/tools/test-gpslock.js
const G = require('../world/js/gpslock.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const P = { lat: 31.8, lon: 34.65 }, m2lat = m => m / 110900, m2lon = m => m / (111320 * Math.cos(31.8 * Math.PI / 180));
const fix = (t, acc, dE = 0, dN = 0) => ({ lat: P.lat + m2lat(dN), lon: P.lon + m2lon(dE), acc, t });
const feed = (fixes, now, t0 = 0) => { const st = G.create(t0); fixes.forEach(f => G.push(st, f)); return G.status(st, now); };

// 1) קריאה ראשונה גסה ואז התייצבות: ננעל, והקריאה הגסה לא מושכת את המיקום
{ const s = feed([fix(0, 40, 30, 0), fix(1, 12, 6, 2), fix(2, 4, 1, 0), fix(3, 4, -1, 1), fix(4, 3, 0, -1)], 4);
  ok(s.done && s.reason === 'locked', `קריאות מתייצבות → ננעל (${s.reason})`);
  ok(s.e && G.dist(s.e, P) < 1.5 && s.e.acc === 3, `המיקום ${s.e && G.dist(s.e, P).toFixed(2)} מ' מהאמת; הדיוק המוצג הוא של הקריאה הטובה (±${s.e && s.e.acc})`); }
// 2) לא ננעלים על קריאה אחת טובה (גם אם היא מדווחת ±3)
{ const s = feed([fix(0, 3)], 5); ok(!s.done, 'קריאה טובה אחת – עדיין לא ננעל'); }
// 3) לא ננעלים לפני MIN_S גם עם 3 קריאות טובות
{ const s = feed([fix(0, 3), fix(0.5, 3), fix(1, 3)], 1); ok(!s.done, 'שלוש קריאות בשנייה הראשונה – מחכים'); }
// 4) קריאות טובות על הנייר אבל קופצות 15 מ' – לא ננעל; אחרי 12 ש' נכנס עם סיבת timeout
{ const f = [fix(0, 4, 0, 0), fix(1, 4, 15, 0), fix(2, 4, -12, 3), fix(3, 4, 14, -4)];
  ok(!feed(f, 3).done, 'קריאות שקופצות 15 מ׳ – לא ננעל');
  const s = feed(f.concat([fix(11, 4, 10, 0), fix(12, 4, -9, 0)]), 12); ok(s.done && s.reason === 'timeout' && s.e, `אחרי 12 ש׳ נכנסים עם הטוב שיש (${s.reason})`); }
// 5) דיוק בינוני (±9) יציב: לא "ננעל", נכנס ב-timeout ומדווח ±9 ולא פחות
{ const f = []; for (let t = 0; t <= 12; t++) f.push(fix(t, 9, (t % 3) - 1, 0)); const s = feed(f, 12);
  ok(s.done && s.reason === 'timeout' && s.e.acc === 9, `±9 יציב → timeout, מדווח ±${s.e && s.e.acc} (לא משפרים על הנייר)`); }
// 6) קריאות ישנות לא נספרות (חלון 6 ש')
{ const st = G.create(0); [fix(0, 3), fix(1, 3), fix(2, 3)].forEach(f => G.push(st, f)); const e = G.estimate(st, 9); ok(e === null, 'קריאות בנות יותר מ-6 ש׳ לא נכנסות להערכה'); }
// 7) בלי אף קריאה: ממתינים (חלון ההרשאה), ומוותרים אחרי 25 ש'
{ const st = G.create(0); ok(!G.status(st, 20).done && G.status(st, 25).reason === 'nofix', 'בלי קריאות: מחכים עד 25 ש׳ ואז מוותרים'); }
// 8) קלט פגום נדחה
{ const st = G.create(0); ok(!G.push(st, { lat: NaN, lon: 1, acc: 3, t: 0 }) && !G.push(st, { lat: 31, lon: 34, acc: -1, t: 0 }) && !G.push(st, null) && st.fixes.length === 0, 'NaN / דיוק שלילי / null נדחים'); }
// 9) קריאה גסה מ-50 מ' לא נכנסת
{ const s = feed([fix(0, 80, 60, 0), fix(1, 90, -50, 0)], 2); ok(s.e === null, 'קריאות ±80 לא נכנסות'); }
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
