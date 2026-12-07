// חיספוס עירוני מצפיפות הבנייה (07.12.2026, ערב) – Macdonald, Griffiths & Hall 1998 [W10] במקום כלל האצבע 0.1H / 0.7H.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWind, macdonaldRoughness, urbanMorphometry } from '../src/wind.js';

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} מול ${b}`);

test('הנוסחה מול חישוב עצמאי (פייתון, אותם קבועים A=4.43, β=1, CD=1.2, κ=0.4)', () => {
  // ערכים שחושבו בנפרד ב-python3 (math) מאותן משוואות, λp = λf = λ, H = 1
  const ref = { 0.05: [0.11813, 0.07540], 0.1: [0.22446, 0.12142], 0.15: [0.32008, 0.13496], 0.2: [0.40597, 0.13279],
    0.25: [0.48304, 0.12292], 0.3: [0.55210, 0.10949], 0.4: [0.66918, 0.08000], 0.5: [0.76244, 0.05309] };
  for (const [l, [d, z0]] of Object.entries(ref)) {
    const r = macdonaldRoughness(+l, +l, 100);   // H = 100 כדי שרצפת z0 ≥ 0.03 לא תתערב
    near(r.d / 100, d, 1e-5, 'd/H λ=' + l); near(r.z0 / 100, z0, 1e-5, 'z0/H λ=' + l);
  }
});

test('צורת העקומה: d עולה מ-0 ל-H, ל-z0 יש שיא ביניים (~0.135H סביב λ≈0.16)', () => {
  assert.equal(macdonaldRoughness(0, 0, 20).d, 0);
  near(macdonaldRoughness(0.99, 0.99, 20).d / 20, 1, 0.02, 'λp→1');
  let best = { z: 0, l: 0 }, prevD = -1;
  for (let i = 1; i < 99; i++) { const l = i / 100, r = macdonaldRoughness(l, l, 100);
    assert.ok(r.d > prevD, 'd מונוטוני'); prevD = r.d; if (r.z0 > best.z) best = { z: r.z0, l }; }
  assert.ok(best.l >= 0.1 && best.l <= 0.25, 'מיקום השיא ' + best.l);
  near(best.z / 100, 0.135, 0.01, 'גובה השיא');
  assert.equal(macdonaldRoughness(0.3, 0, 20).z0, 0.03);   // בלי שטח חזית – לא חלק יותר משטח פתוח
});

test('urbanMorphometry: λp מהשטח האמיתי, λf לפי כיוון הרוח, רק בניינים שמרכזם בתוך הדיסק', () => {
  const sq = (x, z, s, h) => ({ p: [x - s / 2, z - s / 2, x + s / 2, z - s / 2, x + s / 2, z + s / 2, x - s / 2, z + s / 2], h });
  const R = 100, A = Math.PI * R * R;
  const B = [sq(0, 0, 20, 10), sq(200, 0, 20, 30)];          // השני מחוץ לדיסק
  const ew = urbanMorphometry(B, 0, 0, R, 1, 0);              // רוח לאורך x
  near(ew.lambdaP, 400 / A, 1e-12, 'λp'); near(ew.lambdaF, 200 / A, 1e-12, 'λf ניצב'); assert.equal(ew.n, 1); assert.equal(ew.H, 10);
  const diag = urbanMorphometry(B, 0, 0, R, Math.SQRT1_2, Math.SQRT1_2);   // 45°: רוחב הצללית = אלכסון
  near(diag.lambdaF, 20 * Math.SQRT2 * 10 / A, 1e-9, 'λf באלכסון');
  const tri = urbanMorphometry([{ p: [0, 0, 10, 0, 0, 10], n: 3, h: 6 }], 0, 0, R, 0, 1);
  near(tri.lambdaP, 50 / A, 1e-12, 'משולש'); near(tri.lambdaF, 60 / A, 1e-12, 'משולש חזית');
});

test('createWind/setBuildings עם morph – Macdonald; בלי morph – בדיוק כמו קודם (המשחק הישן לא משתנה)', () => {
  const boxes = [{ x: 0, z: 0, sx: 16, sz: 16, h: 20, rot: 0 }];
  const old = createWind({ speed10: 6, buildings: boxes, gusts: false });
  assert.deepEqual([old.Hm, old.z0, old.d, old.roughness], [20, 2, 14, 'thumb']);
  const morph = { lambdaP: 0.25, lambdaF: 0.2, H: 20, n: 40 };
  const w = createWind({ speed10: 6, buildings: boxes, gusts: false, morph });
  const r = macdonaldRoughness(0.25, 0.2, 20);
  assert.deepEqual([w.Hm, w.z0, w.d, w.roughness], [20, r.z0, r.d, 'macdonald1998']);
  near(w.d / 20, 0.48304, 1e-5, 'd/H'); near(w.z0 / 20, 0.10375, 1e-4, 'z0/H');
  const s = createWind({ speed10: 6, buildings: boxes, gusts: false }); s.setBuildings(boxes, undefined, morph);
  for (const z of [2, 10, 25, 50, 100]) { assert.equal(s.meanSpeed(z), w.meanSpeed(z)); assert.ok(Number.isFinite(w.meanSpeed(z))); }
  s.setBuildings(boxes); assert.equal(s.d, old.d);   // חזרה לכלל האצבע כשאין morph
  // n = 0 (אין בניינים בדיסק) → כלל האצבע מהקופסאות
  assert.equal(createWind({ buildings: boxes, gusts: false, morph: { lambdaP: 0, lambdaF: 0, H: 0, n: 0 } }).d, 14);
});
