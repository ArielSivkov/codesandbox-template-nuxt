// הקובץ הבנוי שהעולם טוען (mods/physics/esh27-physics.js) חייב להתנהג בדיוק כמו המודול הקנוני ב-src.
// נמצא 06.12.2026: הקובץ הבנוי היה מ-23.11 – הרחפן בעולם רץ עם חלל היפוך 1.0R (ASHRAE) במקום 1.4R המכויל,
// ובלי פרופיל הרוח מעל הים (צ'רנוק). הבדיקה נכשלת על הקובץ הישן (BUNDLE=נתיב מאפשר לבדוק קובץ אחר).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as SRC from '../src/index.js';
import { build, TARGETS } from '../tools/build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TWIN = path.resolve(HERE, '../..');
const require = createRequire(import.meta.url);
const bundlePath = process.env.BUNDLE ? path.resolve(process.env.BUNDLE) : path.join(TWIN, TARGETS[0]);
const B = require(bundlePath);

test('הקובץ הבנוי בשני העולמות = בנייה טרייה מ-src (node physics/tools/build.mjs)', { skip: !!process.env.BUNDLE }, () => {
  const fresh = build();
  for (const t of TARGETS) assert.ok(fs.readFileSync(path.join(TWIN, t), 'utf8') === fresh, `${t} ישן – הריצו node physics/tools/build.mjs`);
});

test('אותו API: כל שם שהמודול הקנוני מייצא קיים בקובץ הבנוי', () => {
  const missing = Object.keys(SRC).filter((k) => !(k in B));
  assert.deepEqual(missing, []);
});

test('רוח עירונית בקובץ הבנוי = המודול הקנוני (H1–H5, משבים, 3 בניינים אחד מסובב), כולל חלל ההיפוך 1.4R', () => {
  const buildings = [{ x: 0, z: 0, sx: 20, sz: 20, h: 30 }, { x: 70, z: 10, sx: 15, sz: 40, h: 18, rot: 0.4 }, { x: -40, z: 60, sx: 30, sz: 12, h: 45 }];
  const mk = (M) => M.createWind({ speed10: 6, fromDeg: 270, buildings, gusts: true, seed: 7 });
  const a = mk(SRC), b = mk(B);
  let n = 0, mx = 0;
  for (let t = 0; t < 20; t++) { a.step(0.05, 10); b.step(0.05, 10); }
  for (let x = -80; x <= 120; x += 4) for (const y of [1.5, 5, 12, 25, 31, 40, 60]) for (let z = -40; z <= 90; z += 5) {
    const p = a.at(x, y, z), q = b.at(x, y, z);
    mx = Math.max(mx, Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z)); n++;
  }
  assert.ok(mx < 1e-12, `סטייה מרבית ${mx} ב-${n} נקודות`);
  // חלל ההיפוך: רוח מערבית, בניין 30×20 (R≈23.6 מ'), 1.2R מאחורי הפאה – בתוך החלל רק אם Lr = 1.4R (ב-1.0R כבר בהתאוששות)
  const R = SRC.ashraeR(30, 20), xs = 10 + 1.2 * R;
  const one = (M, fx) => M.createWind({ speed10: 6, fromDeg: 270, buildings: [buildings[0]], gusts: false, urbanEffects: fx });
  const at = one(B, true).at(xs, 5, 0), r = at.mean / one(B, false).at(xs, 5, 0).mean;
  assert.equal(SRC.LEE_LR, 1.4);
  assert.ok(at.zone === 'lee-cavity' && Math.abs(r - 0.15) < 1e-9, `1.2R מאחורי הבניין: ${at.zone}, יחס רוח ${r.toFixed(3)} (בחלל = 0.15)`);
});

test('רוח מעל הים בקובץ הבנוי = המודול הקנוני (חספוס צ\'רנוק, Smith 1988)', () => {
  const a = SRC.createWind({ speed10: 8, fromDeg: 250, sea: true }), b = B.createWind({ speed10: 8, fromDeg: 250, sea: true });
  let mx = 0;
  for (let z = 1; z <= 120; z += 0.5) { const p = a.at(0, z, 0), q = b.at(0, z, 0); mx = Math.max(mx, Math.abs(p.x - q.x), Math.abs(p.z - q.z)); }
  assert.ok(mx < 1e-12, `סטייה מרבית ${mx}`);
  const land = SRC.createWind({ speed10: 8, fromDeg: 250 }).at(0, 10, 0);
  const sea = b.at(0, 10, 0);
  assert.ok(Math.hypot(sea.x, sea.z) > Math.hypot(land.x, land.z), 'מעל הים ב-10 מ\' הרוח חזקה מהיבשה');
});

test('רחפן בקובץ הבנוי = המודול הקנוני: 20 ש\' טיסה ברוח עם משבים בין בניינים, אותו מסלול ואותה סוללה', () => {
  const buildings = [{ x: 0, z: -40, sx: 20, sz: 20, h: 30 }];
  const run = (M) => {
    const d = M.createDrone({ position: [0, 0, 0] }), w = M.createWind({ speed10: 7, fromDeg: 180, buildings, gusts: true, seed: 3 });
    const st = M.createStepper(d, { wind: w, collide: M.boxCollider(buildings) });
    for (let i = 0; i < 1200; i++) st.advance(1 / 60, { throttle: i < 200 ? 0.6 : 0, pitch: i > 300 ? 0.5 : 0, roll: i > 700 ? -0.3 : 0 });
    return d;
  };
  const a = run(SRC), b = run(B);
  const dp = Math.hypot(a.s.p.x - b.s.p.x, a.s.p.y - b.s.p.y, a.s.p.z - b.s.p.z);
  assert.ok(dp < 1e-9 && Math.abs(a.soc() - b.soc()) < 1e-12, `הפרש מיקום ${dp}, סוללה ${a.soc()} מול ${b.soc()}`);
});
