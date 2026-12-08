// בדיקות הצל של המודול הקנוני (physics/src/shadow.js) – עד 08.12.2026 לא היה לו אף בדיקה משלו.
// מקורות אמת: (1) גאומטריה אנליטית (L = h/tan e, שטח צל של תיבה), (2) צעידה לאורך הקרן אל השמש (שיטה בלתי תלויה),
// (3) המימוש השני בריפו – present/js/geo.js prismShadow (מצגת היזם), שנבדק מול pvlib SPA ב-present/tests.
// הרצה: cd twin/physics && node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as S from '../src/shadow.js';
import { sunVector } from '../src/sun.js';

const require = createRequire(import.meta.url);
const GEO = require('../../present/js/geo.js');
const D2R = Math.PI / 180;
// צורת L: 30×30 מ' בלי ריבוע 20×20 (x מזרח, z דרום – מסגרת התאום)
const L_SHAPE = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]];
const BOX = [[0, 0], [20, 0], [20, 30], [0, 30]];
const SUNS = [[160, 30], [180, 35], [210, 25], [135, 45], [240, 12], [90, 20], [300, 15]];   // [אזימוט, גובה] במעלות

/** צעידה לאורך הקרן מנקודת קרקע אל השמש: האם היא עוברת דרך המנסרה (0..h)? צעד 5 ס"מ לאורך הקרן – שיטה בלתי תלויה, איטית */
function marchShadowed(x, z, fp, h, sd) {
  const tMax = h / sd.y;
  for (let t = 0; t <= tMax; t += 0.05) if (S.pointInPolygon(x + sd.x * t, z + sd.z * t, fp)) return true;
  return false;
}
/** שטח איחוד בספירת רשת 0.25 מ' (מרכזי תאים) */
function gridArea(inside, x0, x1, z0, z1, step = 0.25) {
  let n = 0;
  for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) if (inside(x, z)) n++;
  return n * step * step;
}
const polyArea = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return Math.abs(a / 2); };

test('אורך וכיוון: L = h/tan(e), הצל מנוגד לשמש, ותואם להיטל קודקוד הגג (projectToGround)', () => {
  for (const [az, el] of SUNS) {
    const sh = S.shadowFromSun(30, { azimuth: az, elevation: el });
    assert.ok(Math.abs(sh.length - 30 / Math.tan(el * D2R)) < 1e-9);
    assert.ok(Math.abs(sh.azimuth - ((az + 180) % 360)) < 1e-9);
    const p = S.projectToGround({ x: 0, y: 30, z: 0 }, sunVector(el, az), 0);
    assert.ok(Math.hypot(p.x - sh.dx, p.z - sh.dz) < 1e-9, `az ${az} el ${el}: ${p.x},${p.z} מול ${sh.dx},${sh.dz}`);
  }
  assert.equal(S.shadowFromSun(30, { azimuth: 180, elevation: -1 }), null);
});

test('הפוך: heightFromShadow(אורך הצל) מחזיר את הגובה, ו-σ לפי נוסחת ההתפשטות (כמו pipeline/yazam/shadow.py)', () => {
  const date = new Date(Date.UTC(2026, 5, 21, 9, 0)), lat = 31.80, lon = 34.65;   // אשדוד, 21.6 12:00 שעון ישראל
  const r0 = S.heightFromShadow(10, date, lat, lon);
  const L = 25 / Math.tan(r0.sun_elev * D2R);
  const r = S.heightFromShadow(L, date, lat, lon, 0.5, 0.1);
  assert.ok(Math.abs(r.h - 25) < 1e-9, r.h);
  const t = Math.tan(r.sun_elev * D2R), sig = Math.hypot(t * 0.5, L / Math.cos(r.sun_elev * D2R) ** 2 * 0.1 * D2R);
  assert.ok(Math.abs(r.sigma - sig) < 1e-12);
  assert.throws(() => S.heightFromShadow(10, new Date(Date.UTC(2026, 5, 21, 2, 0)), lat, lon), /too low/);   // 05:00 – שמש נמוכה
});

test('חצי־צל [S2]: ברוחב L·0.533° בשמש נמוכה, וגדל ב-1/cos(e)', () => {
  assert.ok(Math.abs(S.penumbraWidth(100, 0.001) - 100 * 0.533 * D2R) < 1e-6);
  assert.ok(Math.abs(S.penumbraWidth(100, 60) - 200 * 0.533 * D2R) < 1e-9);
});

test('תיבה: שטח הצל = w·d + L·(w|cos az| + d|sin az|) (אנליטי), shadowRegions = מצולע קמור אחד', () => {
  const w = 20, d = 30, h = 40;
  for (const [az, el] of SUNS) {
    const reg = S.shadowRegions(BOX, h, sunVector(el, az));
    assert.equal(reg.length, 1);
    const Ls = h / Math.tan(el * D2R), a = az * D2R, want = w * d + Ls * (w * Math.abs(Math.cos(a)) + d * Math.abs(Math.sin(a)));
    assert.ok(Math.abs(polyArea(reg[0]) - want) < 1e-6 * want, `az ${az} el ${el}: ${polyArea(reg[0])} מול ${want}`);
  }
  assert.equal(S.shadowRegions(BOX, 10, sunVector(-2, 180)), null);
});

test('צורת L (קעורה): shadowRegions מסכים עם צעידה לאורך הקרן; המעטפת הקמורה הישנה מגזימה', () => {
  const h = 20;
  for (const [az, el] of [[160, 30], [215, 22], [100, 40]]) {
    const sd = sunVector(el, az), reg = S.shadowRegions(L_SHAPE, h, sd), hull = S.shadowPolygon(L_SHAPE, h, sd);
    assert.ok(reg.length === 7, 'בסיס + 6 צלעות');
    let agree = 0, tot = 0, hullWrong = 0;
    for (let x = -60.3; x <= 90; x += 1.7) for (let z = -60.1; z <= 90; z += 1.9) {
      const m = marchShadowed(x, z, L_SHAPE, h, sd);
      tot++; if (S.inShadowRegions(x, z, reg) === m) agree++;
      if (S.pointInPolygon(x, z, hull) && !m) hullWrong++;
    }
    // הפער היחיד המותר: נקודות שנופלות במרחק < צעד הצעידה מקו הגבול
    assert.ok(agree / tot > 0.998, `az ${az}: ${agree}/${tot}`);
    assert.ok(hullWrong > 0, 'המעטפת הקמורה הייתה אמורה לכלול נקודות מוארות');
    console.log(`# az ${az}° el ${el}°: shadowRegions מסכים ב-${agree}/${tot}; המעטפת הקמורה סימנה ${hullWrong} נקודות מוארות כמוצלות`);
  }
  // גודל ההגזמה של המעטפת במקרה המתועד ב-[S3]
  const sd = sunVector(30, 160), reg = S.shadowRegions(L_SHAPE, 20, sd), hull = S.shadowPolygon(L_SHAPE, 20, sd);
  const exact = gridArea((x, z) => S.inShadowRegions(x, z, reg), -20, 50, -50, 40), hullA = polyArea(hull);
  const over = hullA / exact - 1;
  console.log(`# L 30×30 עם חריץ 20×20, h 20, az 160 el 30: מדויק ${exact.toFixed(1)} מ"ר, מעטפת ${hullA.toFixed(1)} מ"ר (+${(over * 100).toFixed(1)}%)`);
  assert.ok(over > 0.10 && over < 0.125, over);
});

test('שני מימושים בריפו מסכימים: physics shadowRegions = present/js/geo.js prismShadow (מצגת היזם)', () => {
  // geo: x מזרח, y צפון, וקטור שמש [sin az cos e, cos az cos e, sin e]; physics: x מזרח, z דרום → z = −y
  const toGeo = (fp) => fp.map(([x, z]) => [x, -z]);
  for (const fp of [BOX, L_SHAPE]) for (const [az, el] of SUNS) {
    const reg = S.shadowRegions(fp, 25, sunVector(el, az)), g = GEO.prismShadow(toGeo(fp), 0, 25, 0, az, el);
    let diff = 0, tot = 0;
    for (let x = -80.3; x <= 110; x += 2.3) for (let z = -110.1; z <= 110; z += 2.1) {
      const a = S.inShadowRegions(x, z, reg), b = g.polys.some((p) => GEO.pointInPolygon(x, -z, p));
      tot++; if (a !== b) diff++;
    }
    assert.equal(diff, 0, `${fp === BOX ? 'תיבה' : 'L'} az ${az} el ${el}: ${diff}/${tot} נקודות שונות`);
  }
});

test('isConvexPolygon: תיבה, משולש, מצולע עם קודקוד על קו ישר – קמורים; L – לא', () => {
  assert.ok(S.isConvexPolygon(BOX));
  assert.ok(S.isConvexPolygon([[0, 0], [5, 0], [0, 5]]));
  assert.ok(S.isConvexPolygon([[0, 0], [5, 0], [10, 0], [10, 5], [0, 5]]));
  assert.ok(!S.isConvexPolygon(L_SHAPE));
  assert.ok(!S.isConvexPolygon(L_SHAPE.slice().reverse()));
});
