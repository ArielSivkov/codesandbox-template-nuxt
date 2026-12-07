// setBuildings (07.12.2026): החלפת הבניינים בטיסה מחשבת H/z0/d/zb בדיוק כמו createWind, ושומרת את מצב המשבים.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWind } from '../src/wind.js';

const box = (x, h) => ({ x, z: 0, sx: 16, sz: 16, h, rot: 0 });
const LOW = [box(0, 10), box(40, 10), box(80, 10)];
const TOWERS = [box(0, 40), box(30, 60)];

test('setBuildings = שדה חדש מאותם בניינים (פרופיל ממוצע, 1–200 מ\')', () => {
  const w = createWind({ speed10: 6, buildings: LOW, gusts: false });
  w.setBuildings(TOWERS);
  const ref = createWind({ speed10: 6, buildings: TOWERS, gusts: false });
  for (const k of ['Hm', 'z0', 'd', 'zb']) assert.equal(w[k], ref[k], k);
  assert.deepEqual([w.Hm, w.z0, w.d, w.zb], [50, 5, 35, 100]);   // 0.1H, 0.7H, 2H (Grimmond & Oke 1999)
  for (const z of [1, 5, 20, 36, 50, 80, 120, 200]) assert.equal(w.meanSpeed(z), ref.meanSpeed(z), 'z=' + z);
  w.setBuildings([]);
  const open = createWind({ speed10: 6, gusts: false });
  for (const z of [5, 10, 40]) assert.equal(w.meanSpeed(z), open.meanSpeed(z));
});

test('setBuildings שומר את מצב המשבים (אין התחלה מחדש של התהליך האקראי)', () => {
  const a = createWind({ speed10: 6, buildings: LOW, seed: 7 }), b = createWind({ speed10: 6, buildings: LOW, seed: 7 });
  for (let i = 0; i < 50; i++) { a.step(0.05, 30); b.step(0.05, 30); }
  a.setBuildings(TOWERS);
  assert.deepEqual(a.gustState(), b.gustState());
  const t0 = a.gustState().t; a.step(0.05, 30);
  assert.ok(Math.abs(a.gustState().t - t0 - 0.05) < 1e-12);   // התהליך ממשיך מאותו מצב (קבוע הזמן L/V מתעדכן לפי הרוח החדשה)
});
