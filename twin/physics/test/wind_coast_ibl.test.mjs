// שכבת גבול פנימית בקו החוף (07.12.2026, wind.js [W9]): רוח מהים ליבשה. מעל δ – עדיין פרופיל ימי; מתחת – צורת היבשה/העיר,
// מותאמת ל-δ (תנאי ההתאמה של Elliott 1958, כפי שנכתב ב-Li et al. 2022, JFM 949 A7, משוואה 2.4); δ = 0.1·x (Rao et al. 1974).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWind, IBL_SLOPE, seaUstar, seaZ0, logLaw } from '../src/wind.js';

const box = (x, h) => ({ x, z: 0, sx: 16, sz: 16, h, rot: 0 });
const TOWERS = [box(0, 40), box(30, 40)];          // Hm 40 → z0 4, d 28, zb 80
const KAPPA = 0.4;

test('בלי חוף (setCoast(null)) – הפרופיל זהה לגמרי למודל הקודם', () => {
  const a = createWind({ speed10: 6, buildings: TOWERS, gusts: false });
  const b = createWind({ speed10: 6, buildings: TOWERS, gusts: false });
  b.setCoast(300); b.setCoast(null);
  for (const z of [1, 10, 30, 41, 60, 79, 80, 120]) assert.equal(b.meanSpeed(z), a.meanSpeed(z), 'z=' + z);
});

test('מעל δ הרוח ימית, מתחת לה צורת העיר מותאמת ב-δ, ורציפה ב-δ וב-zb', () => {
  const w = createWind({ speed10: 6, buildings: TOWERS, gusts: false });
  const sea = createWind({ speed10: 6, sea: true, gusts: false }); sea.zb = w.zb;   // אותו גובה מיזוג
  w.setCoast(500);
  const de = w.iblTop();
  assert.equal(de, IBL_SLOPE * 500);                // 50 מ' (בין ראש החופה 40 ל-zb 80)
  for (const z of [50, 55, 70, 79.9]) assert.ok(Math.abs(w.meanSpeed(z) - sea.meanSpeed(z)) < 1e-9, 'ימי ב-z=' + z);
  for (const z of [80, 100, 150]) assert.equal(w.meanSpeed(z), w.localSpeed(z), 'מעל zb – מקומי, z=' + z);
  // תנאי ההתאמה: u*2 מתוך ההתאמה ב-δ; מתחת ל-δ ומעל החופה – חוק לוגריתמי עם u*2, z0 העירוני ו-d
  const uStarOpen = (6 * KAPPA) / Math.log(10 / 0.03), ub = logLaw(w.zb, uStarOpen, 0.03);
  const us1 = seaUstar(ub, w.zb), z01 = seaZ0(us1);
  const us2 = (us1 * Math.log(de / z01)) / Math.log((de - w.d) / w.z0);
  for (const z of [41, 45, 49.9]) assert.ok(Math.abs(w.meanSpeed(z) - logLaw(z, us2, w.z0, w.d)) < 1e-9, 'התאמת Elliott ב-z=' + z);
  for (const zb of [de, w.zb]) assert.ok(Math.abs(w.meanSpeed(zb - 1e-7) - w.meanSpeed(zb + 1e-7)) < 1e-5, 'רציפות ב-' + zb);
});

test('קרוב לחוף הרוח חזקה יותר, ובמרחק שבו δ ≥ zb היא חוזרת בדיוק לפרופיל העירוני', () => {
  const w = createWind({ speed10: 6, buildings: TOWERS, gusts: false });
  const city = (z) => w.localSpeed(z);
  const v = (x, z) => { w.setCoast(x); return w.meanSpeed(z); };
  for (const z of [20, 45, 60]) {
    assert.ok(v(0, z) > city(z) * 1.05, 'בקו החוף חזקה ב->5%, z=' + z);
    assert.ok(v(0, z) >= v(300, z) - 1e-12 && v(300, z) >= v(600, z) - 1e-12, 'יורדת עם המרחק, z=' + z);
    assert.equal(v(800, z), city(z), 'x=800 (δ=zb=80) = עירוני, z=' + z);
    assert.equal(v(3000, z), city(z), 'x=3000 = עירוני, z=' + z);
  }
});

test('יבשה פתוחה (בלי בניינים): בקו החוף = הפרופיל הימי מעל החופה; מעל הים – אין שינוי', () => {
  const open = createWind({ speed10: 6, gusts: false });
  const sea = createWind({ speed10: 6, sea: true, gusts: false });
  open.setCoast(0);
  for (const z of [2, 10, 40]) assert.ok(Math.abs(open.meanSpeed(z) - sea.meanSpeed(z)) < 1e-9, 'z=' + z);
  const s2 = createWind({ speed10: 6, sea: true, gusts: false }); s2.setCoast(100);
  for (const z of [5, 10, 40]) assert.equal(s2.meanSpeed(z), sea.meanSpeed(z));
});
