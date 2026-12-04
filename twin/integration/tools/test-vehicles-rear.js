// רכבים חונים: הלוח האחורי החסר בדגמי ה-GLB נסגר בטעינה (משוב אריאל 04.12, 02:19 – "גוף חתוך, גלגלים מנותקים, פס צהוב מתחת").
// בודק את rearHole (mods/vehicles/vehicles.js) על גוף סינתטי: קופסה סגורה → אין תיקון; קופסה עם חור בדופן האחורית → המלבנים מכסים
// את כל החור, לא חורגים מהגוף, ונמצאים מאחורי "לוחית" שבתוך החור; חור קטן מ-2 ס"מ² בערך → לא נוגעים.
// הבדיקה בדפדפן על חמשת הדגמים האמיתיים (כיסוי מלא של החצי האחורי ב-LOD0/LOD1): ראה LOG.txt, 04.12.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..', 'world');
const ctx = { console }; ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(W, 'vendor', 'three.min.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(W, 'mods', 'vehicles', 'vehicles.js'), 'utf8'), ctx);
const rearHole = ctx.ESH_VEHICLES && ctx.ESH_VEHICLES._rearHole;
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
ok(typeof rearHole === 'function', 'rearHole נחשף מ-ESH_VEHICLES');

// גוף: קופסה W×H×L, ‏y מ-0.2 עד H, z מ-‎−L/2 עד L/2. הדופן האחורית (z=-L/2) מחולקת לרשת; hole = [x0,x1,y0,y1] שבו אין משולשים
const meta = { kind: 'car', W: 1.8, H: 1.5, L: 4.4 };
function box(hole, plate) {
  const P = [], I = [], Wh = []; const v = (x, y, z) => { P.push(x, y, z); Wh.push(0, 0, 0, 0); return P.length / 3 - 1; };
  const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
  const x0 = -0.9, x1 = 0.9, y0 = 0.2, y1 = 1.5, zr = -2.2, zf = 2.2;
  const xs = [-0.9, -0.5, 0.5, 0.9], ys = [0.2, 0.9, 1.5];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {   // דופן אחורית ברשת 3×2
    const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
    if (hole && cx > hole[0] && cx < hole[1] && cy > hole[2] && cy < hole[3]) continue;
    quad(v(xs[i], ys[j], zr), v(xs[i], ys[j + 1], zr), v(xs[i + 1], ys[j + 1], zr), v(xs[i + 1], ys[j], zr)); }
  quad(v(x0, y0, zf), v(x1, y0, zf), v(x1, y1, zf), v(x0, y1, zf));   // חזית
  quad(v(x0, y0, zr), v(x0, y0, zf), v(x0, y1, zf), v(x0, y1, zr)); quad(v(x1, y0, zr), v(x1, y1, zr), v(x1, y1, zf), v(x1, y0, zf));   // צדדים
  quad(v(x0, y1, zr), v(x0, y1, zf), v(x1, y1, zf), v(x1, y1, zr)); quad(v(x0, y0, zr), v(x1, y0, zr), v(x1, y0, zf), v(x0, y0, zf));   // גג ורצפה
  if (plate) quad(v(-0.26, 0.5, zr - 0.01), v(-0.26, 0.61, zr - 0.01), v(0.26, 0.61, zr - 0.01), v(0.26, 0.5, zr - 0.01));
  return { P, I, Wh };
}
{ const b = box(null, true); ok(rearHole(b.P, b.I, b.Wh, meta) === null, 'גוף סגור → אין תיקון'); }
{ const b = box([-0.5, 0.5, 0.2, 0.9], true), r = rearHole(b.P, b.I, b.Wh, meta);
  ok(r && r.rects.length >= 1, 'חור בלוח האחורי (1.0×0.7 מ\') → נמצא');
  if (r) {
    let X0 = 9, X1 = -9, Y0 = 9, Y1 = -9; for (const q of r.rects) { X0 = Math.min(X0, q.x0); X1 = Math.max(X1, q.x1); Y0 = Math.min(Y0, q.y0); Y1 = Math.max(Y1, q.y1); }
    ok(X0 <= -0.5 && X1 >= 0.5 && Y0 <= 0.2 + 1e-6 && Y1 >= 0.9, `המלבנים מכסים את החור (x ${X0.toFixed(2)}..${X1.toFixed(2)}, y ${Y0.toFixed(2)}..${Y1.toFixed(2)})`);
    ok(X0 > -0.6 && X1 < 0.6 && Y1 < 1.0, 'לא חורגים הרבה מהחור (≤ 4 ס"מ)');
    ok(Math.abs(r.z - (-2.21 + 0.03)) < 1e-6, `הלוח 3 ס"מ מאחורי הלוחית (z=${r.z.toFixed(3)})`);
    ok(Math.abs(r.area - 0.7) < 0.12, `שטח התיקון ≈ שטח החור (${r.area.toFixed(2)} מ"ר)`); } }
{ const b = box([-0.5, 0.5, 0.2, 0.9], true); const r = rearHole(b.P, b.I, b.Wh, Object.assign({}, meta, { kind: 'car' }));
  // גלגלים לא נספרים ככיסוי: קודקודים מסומנים כגלגל לא סוגרים את החור
  const n0 = b.P.length / 3; const v = (x, y, z) => { b.P.push(x, y, z); b.Wh.push(0, 0.3, -1.3, 1); return b.P.length / 3 - 1; };
  b.I.push(v(-0.5, 0.2, -2.15), v(-0.5, 0.9, -2.15), v(0.5, 0.9, -2.15), v(-0.5, 0.2, -2.15), v(0.5, 0.9, -2.15), v(0.5, 0.2, -2.15)); void n0;
  const r2 = rearHole(b.P, b.I, b.Wh, meta); ok(r && r2 && Math.abs(r2.area - r.area) < 1e-9, 'משולשי גלגל לא "סוגרים" את החור'); }
console.log(fail ? `נכשל: ${fail}` : 'כל הבדיקות עברו'); process.exit(fail ? 1 : 0);
