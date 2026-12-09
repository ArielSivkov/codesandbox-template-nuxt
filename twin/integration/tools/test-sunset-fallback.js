// שקיעה בגיבוי של המארח (host.js → sunsetUTC, משמש לכניסת שבת כשמחלקות השמיים והפיזיקה לא נטענו, למשל בתחילת הטעינה).
// הבאג (נמצא 09.12.2026): החיפוש הבינארי השווה את הגובה *הנראה* (SIM.sunPosition מוסיף שבירה כברירת מחדל) ל-−0.833°,
// אבל −0.833° כבר כולל את השבירה התקנית (34') + חצי קוטר (16') – הגדרת NOAA/USNO/SPA היא על הגובה *הגאומטרי*.
// שבירה נספרה פעמיים → השקיעה יצאה מאוחרת בכדקה וחצי, וכניסת שבת בגיבוי – מאוחרת בהתאם.
// הבדיקה: מריצה את sunsetUTC מכל עותקי host.js (בלי ספקים) מול NREL SPA (pvlib 0.16.1, physics/test/spa_reference.json).
// סף: 30 שנ' (NOAA מול SPA ±~10 שנ' באשדוד; הבאג הישן ~60–110 שנ'). נכשלת על הקוד הישן.
const fs = require('fs'), path = require('path'), vm = require('vm');
const T = path.join(__dirname, '..', '..');
const SIM = require(path.join(T, 'integration/world/js/sim.js'));
const REF = JSON.parse(fs.readFileSync(path.join(T, 'physics/test/spa_reference.json'), 'utf8')).sunTimes.filter(r => r.site === 'ashdod');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
ok(REF.length >= 6, `ייחוס SPA: ${REF.length} תאריכים באשדוד`);
const COPIES = ['integration/world/host/host.js', 'integration/host/host.js', 'preview/world/host/host.js'];
// גוף הפונקציה לפי איזון סוגריים מסולסלים (הקבצים בלי מחרוזות עם סוגריים בפונקציות האלה)
const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) return null; let k = src.indexOf('{', src.indexOf(')', i)), depth = 0;
  for (; k < src.length; k++) { if (src[k] === '{') depth++; else if (src[k] === '}' && --depth === 0) return src.slice(i, k + 1); } return null; };
for (const rel of COPIES) {
  const src = fs.readFileSync(path.join(T, rel), 'utf8');
  const parts = ['ilOff', 'fromIL', 'zman', 'sunsetUTC'].map(n => n === 'ilOff' ? 'const ilOff = d => world.G27.SIM.israelOffsetMin(d);' : grab(src, n));
  if (parts.some(p => !p)) { ok(false, `${rel}: לא נמצאו sunsetUTC/fromIL/zman`); continue; }
  const ctx = { world: { G27: { SIM }, providers: {} }, LAT: 31.8014, LON: 34.6435, Date, Math, console };
  vm.createContext(ctx);
  vm.runInContext('const jdMs = jd => (jd - 2440587.5) * 86400000;\n' + parts.join('\n') + '\nthis.sunsetUTC = sunsetUTC;', ctx);
  let worst = 0, sum = 0;
  for (const r of REF) { const e = (ctx.sunsetUTC(r.y, r.m - 1, r.d) - r.sunset) / 1000; worst = Math.max(worst, Math.abs(e)); sum += e; }
  ok(worst <= 30, `${rel}: שקיעה בגיבוי מול SPA – שגיאה מרבית ${worst.toFixed(1)} שנ', ממוצעת ${(sum / REF.length).toFixed(1)} שנ' (סף 30)`);
}
// אותו כלל כמו SIM.sunRiseSet (שנבדק ב-test-sim): גובה גאומטרי
const rs = REF.map(r => { const x = SIM.sunRiseSet(`${r.y}-${String(r.m).padStart(2, '0')}-${String(r.d).padStart(2, '0')}`, r.lat, r.lon); return x.set; });
ok(rs.every(Number.isFinite), 'SIM.sunRiseSet מחזיר שקיעה לכל התאריכים');
if (fail) { console.log(`נכשלו ${fail}`); process.exit(1); }
console.log('שקיעה בגיבוי המארח: עבר');
