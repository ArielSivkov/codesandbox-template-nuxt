// זוהר ראש הפנס בלילה מול צילומי אריאל (משימה 8 ②, 01.12): הזוהר היה כתום (טבעת חיצונית 255,190,110), בצילומים הוא לבן־חם.
// הבדיקה: (1) זוהר פנימי/חיצוני בטווח ΔE ≤ 3 ממדידת הצילומים (data/photo-analysis/night-2026-11-30.json, tools/night_halo.py);
// (2) בהירות הזוהר החיצוני נשמרה (משנים גוון, לא עוצמה); (3) כתמי הקרקע לא הולבנו – ניסיון לצבוע אותם ב-lampC הכפיל את
// הפיקסלים הלבנים במבט 60 מ' (522→1,294) ובוטל; פער הגוון שלהם מתועד כפער ידוע. ΔE = ΔE76 של גוון בלבד (Lab אחרי נרמול בהירות).
const fs = require('fs'), path = require('path'), vm = require('vm');
const TW = path.join(__dirname, '../..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
function lab(c) {   // ליניארי sRGB → Lab (D65) אחרי נרמול Y=1
  const k = 1 / Y(c), r = c[0] * k, g = c[1] * k, b = c[2] * k;
  const X = 0.4124 * r + 0.3576 * g + 0.1805 * b, YY = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
  const f = (t) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116, fx = f(X / 0.95047), fy = f(YY), fz = f(Z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const ctx = { THREE: { Color: class { constructor(r = 1, g = 1, b = 1) { this.r = r; this.g = g; this.b = b; } } }, YZW: { register() {} }, Math, console };
ctx.window = ctx; vm.createContext(ctx);
try { vm.runInContext(fs.readFileSync(path.join(TW, 'integration/world/adapters/30-atmo-lite.js'), 'utf8'), ctx); } catch (e) { ok(false, 'טעינת 30-atmo-lite: ' + e.message); }
const A = ctx.YZAtmoLite || {};
const OLD_IN = [255, 245, 220].map(lin), OLD_OUT = [255, 190, 110].map(lin);
const src = fs.readFileSync(path.join(TW, 'integration/world/adapters/30-atmo-lite.js'), 'utf8');
ok(A.HALO && Array.isArray(A.HALO.inner), 'atmo-lite חושף HALO');
ok(/color: new THREE\.Color\(1\.8, 1\.4, 1\.0\)/.test(src), 'כתמי הקרקע לא הולבנו (לבנים → רוויה לבנה, הגליץ\' של 30.11)');
if (A.HALO && Array.isArray(A.HALO.inner)) {
  const H = A.HALO;
  const ph = JSON.parse(fs.readFileSync(path.join(TW, 'data/photo-analysis/night-2026-11-30.json'), 'utf8')).photos.filter(p => p.lamp_core);
  ok(ph.length === 2, `מדידת זוהר הפנס בשני צילומים (${ph.length})`);
  const mean = (ring) => [0, 1, 2].map(i => ph.reduce((s, p) => s + p.lamp_core.rings[ring].rgb[i], 0) / ph.length);
  const in0 = mean('40-80'), out0 = mean('80-120'), inN = H.inner.map(lin), outN = H.outer.map(lin);
  ok(dE(inN, in0) <= 3, `זוהר פנימי מול הצילומים: ΔE ${dE(inN, in0).toFixed(1)} (היה ${dE(OLD_IN, in0).toFixed(1)})`);
  ok(dE(outN, out0) <= 3, `זוהר חיצוני מול הצילומים: ΔE ${dE(outN, out0).toFixed(1)} (היה ${dE(OLD_OUT, out0).toFixed(1)})`);
  ok(Math.abs(Y(outN) - Y(OLD_OUT)) < 0.03, `בהירות הזוהר החיצוני נשמרה: Y ${Y(outN).toFixed(3)} (היה ${Y(OLD_OUT).toFixed(3)})`);
}
console.log(fail ? `נכשלו ${fail}` : 'הכול עבר'); process.exit(fail ? 1 : 0);
