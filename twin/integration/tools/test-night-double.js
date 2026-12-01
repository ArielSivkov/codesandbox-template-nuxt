// כתמים לבנים בלילה ממבט על (משימה 8 ①, תצפית אריאל מהטלפון 30.11): K הפנסים הקרובים קיבלו גם אור אמיתי בשיידר
// (53-materials-hd) וגם כתם אור שטוח מלא של atmo-lite → ספירה כפולה → רוויה לבנה סביב הפנסים שמתחת למצלמה.
// נמדד ב-swiftshader (412×915, בינונית, 23:20, מבט על 60 מ'): פיקסלים לבנים (כל ערוץ ≥235) 1,602 → 154.
// הבדיקה: (1) לכל פנס, משקל השיידר + משקל הכתם ≤ בסיס הכתם (אין ספירה כפולה); (2) משקל השיידר דועך ברכות
// בקצה הבחירה (אין קפיצה 1→0 כשפנס יוצא מ-K); (3) אחרי שהפנס יוצא מהקבוצה הכתם שלו חוזר לבסיס. נכשלת על הקוד הישן.
// הכתמים השטוחים עצמם קירוב (לא אור פיזיקלי) – הבדיקה לא טוענת לדיוק פוטומטרי.
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '../world/adapters');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
class Col { constructor(r = 1, g = 1, b = 1) { this.r = r; this.g = g; this.b = b; } setScalar(v) { this.r = this.g = this.b = v; return this; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } }
const ctx = { THREE: { Vector2: V2, Vector3: V3, Color: Col }, YZW: { register() {} }, Math, console, performance: { now: () => 0 }, location: { search: '' } };
ctx.window = ctx; vm.createContext(ctx);
const src = fs.readFileSync(path.join(W, '53-materials-hd.js'), 'utf8');
ok(/uEshLampW\[i\]/.test(src), 'השיידר מכפיל את אור כל פנס במשקל שלו (uEshLampW[i])');
ok(/A\.onRebuild/.test(fs.readFileSync(path.join(W, '30-atmo-lite.js'), 'utf8')), 'atmo-lite קורא ל-onRebuild אחרי בניית הכתמים (אחרת הצבעים מתאפסים לבסיס)');
try { vm.runInContext(src, ctx); } catch (e) { ok(false, 'טעינת 53-materials-hd בסביבה מדומה: ' + e.message); }
const H = ctx.YZHd || {};
ok(typeof H.lampWeights === 'function' && typeof H.poolSplit === 'function', 'חושף lampWeights ו-poolSplit');
if (typeof H.lampWeights === 'function' && typeof H.poolSplit === 'function') {
  // (2) דעיכה בקצה: K=4, מועמדים במרחקים 10,20,30,39 ו-40 (ה-K+1)
  const d2 = [10, 20, 30, 39].map(d => d * d), w = H.lampWeights(d2, 4, 40 * 40, []);
  ok(w[0] === 1 && w[1] === 1, `פנסים פנימיים במשקל מלא (${w[0]}, ${w[1]})`);
  ok(w[3] < 0.05, `הפנס הרביעי (39 מ' מול קצה 40) כמעט כבוי בשיידר: ${w[3].toFixed(3)} (היה 1 → קפיצה כשהוא יוצא)`);
  const all = H.lampWeights([100, 400], 2, Infinity, []); ok(all[0] === 1 && all[1] === 1, 'פחות מ-K+1 מועמדים: אין קצה, משקל מלא');
  // רציפות: פנס שזז מבפנים אל הקצה – משקל השיידר יורד בלי קפיצה > 0.1 בצעד של 0.25 מ'
  let maxJump = 0, prev = 1; for (let d = 20; d <= 40; d += 0.25) { const x = H.lampWeights([d * d], 1, 40 * 40, [])[0]; maxJump = Math.max(maxJump, Math.abs(x - prev)); prev = x; }
  ok(maxJump < 0.1 && prev === 0, `משקל רציף עד 0 בקצה (קפיצה מרבית ${maxJump.toFixed(3)})`);
  // (1)+(3) כתמים: 6 פנסים, בסיס (דעיכת atmo-lite) שונה לכל אחד
  const baseW = [1, 1, 0.8, 1, 0.5, 1], cnt = baseW.length, col = new Float32Array(cnt * 3); baseW.forEach((b, i) => col.fill(b, i * 3, i * 3 + 3));
  const pool = []; const A = { cnt, lamps: { geometry: { attributes: { color: { array: col } } } }, pools: { instanceColor: {}, setColorAt(i, c) { pool[i] = c.r; } } };
  baseW.forEach((b, i) => { pool[i] = b; });
  const T = [], idx = [2, 0, 4], sw = [1, 0.6, 0.25];
  H.poolSplit(A, idx, sw, 3, T);
  let worst = 0; idx.forEach((j, i) => { worst = Math.max(worst, sw[i] * baseW[j] + pool[j] - baseW[j]); });
  ok(worst <= 1e-6, `שיידר + כתם ≤ בסיס לכל פנס מואר (חריגה מרבית ${worst.toFixed(3)}; בקוד הישן: +1.0 = ספירה כפולה)`);
  ok(pool[1] === 1 && pool[3] === 1 && pool[5] === 1, 'פנסים שלא בשיידר – הכתם נשאר בבסיס');
  H.poolSplit(A, [5], [1], 1, T);
  ok(Math.abs(pool[2] - 0.8) < 1e-6 && pool[0] === 1 && pool[4] === 0.5 && pool[5] === 0, 'פנס שיצא מהקבוצה – הכתם חוזר לבסיס; הנכנס מוחלש');
  H.poolSplit(A, [], [], 0, T); ok(pool[5] === 1 && T.length === 0, 'כיבוי הפנסים בשיידר (lamps=false / יום) – כל הכתמים חוזרים לבסיס');
}
console.log(fail ? `נכשלו ${fail}` : 'הכול עבר'); process.exit(fail ? 1 : 0);
