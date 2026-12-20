#!/usr/bin/env node
/* test-guards-r6.js — סבב 54 בענן (20.12.2026): מאחד קריאות הציור (14) אופה אביזרי lab-* מסוג InstancedMesh סטטיים לדלי צבע-קודקוד.
 * בודק עם three.min.js האמיתי (בלי דפדפן): מה נאפה, מה לא נוגעים בו, שהמיקום והצבע נשמרים, ושה-dispose / ניתוק מתאם מחזירים הכול.
 * הרצה: node twin/integration/tools/test-guards-r6.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const WD = path.join(__dirname, '..', 'world');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };
const ctx = { console }; ctx.self = ctx; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(WD, 'vendor', 'three.min.js'), 'utf8'), ctx);
const T = ctx.THREE;
const DC = require(path.join(WD, 'adapters', '14-drawcall-coalescer-120gate.js'));

function inst(name, n, color, opts) {
  const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.9 }, opts || {})), n);
  m.name = name;
  for (let i = 0; i < n; i++) m.setMatrixAt(i, new T.Matrix4().makeTranslation(i * 3, 0, 0));
  return m;
}
function build() {
  const scene = new T.Scene();
  const benches = new T.Group(); benches.name = 'lab-test-benches'; benches.position.set(100, 0, 50);
  const seat = inst('seat', 3, 0x885522), leg = inst('leg', 4, 0x333333);
  benches.add(seat, leg); scene.add(benches);
  const chess = new T.Group(); chess.name = 'lab-chess-station'; const men = inst('men', 4, 0xffffff); chess.add(men); scene.add(chess);
  const cars = new T.Group(); cars.name = 'lab-test-cars'; const car = inst('car', 2, 0xffffff); car.instanceColor = new T.InstancedBufferAttribute(new Float32Array(6).fill(1), 3); cars.add(car); scene.add(cars);
  const glow = new T.Group(); glow.name = 'lab-test-led'; const led = inst('led', 2, 0xffffff, { emissive: 0xffcc66, emissiveIntensity: 1 }); glow.add(led); scene.add(glow);
  const dyn = new T.Group(); dyn.name = 'lab-test-dyn'; const mv = inst('mv', 2, 0x777777); mv.instanceMatrix.setUsage(T.DynamicDrawUsage); dyn.add(mv); scene.add(dyn);
  const off = new T.Group(); off.name = 'lab-test-hidden'; off.visible = false; const hid = inst('hid', 2, 0x777777); off.add(hid); scene.add(off);
  const outside = inst('street-sign', 3, 0x777777); scene.add(outside);   // לא תחת lab-* – לא נוגעים
  scene.updateMatrixWorld(true);
  return { scene, benches, seat, leg, men, car, led, mv, hid, outside };
}

{
  const s = build();
  const h = DC.coalesceIntegrationScene(T, s.scene);
  ok(!s.seat.visible && !s.leg.visible, 'ספסלי lab (InstancedMesh סטטי, צבע אחיד) נאפו והמקור הוסתר');
  ok(h.expandedLabOwners === 2, `2 בעלים נאפו (${h.expandedLabOwners})`);
  ok(s.men.visible, 'עמדת השחמט לא נאפית (מתעדכנת)');
  ok(s.car.visible, 'InstancedMesh עם instanceColor לא נאפה');
  ok(s.led.visible, 'חומר זוהר (LED) לא נאפה');
  ok(s.mv.visible, 'DynamicDrawUsage לא נאפה');
  ok(s.hid.visible, 'אביזר תחת קבוצה מוסתרת לא נאפה (המקור לא נוגע)');
  ok(s.outside.visible, 'InstancedMesh מחוץ ל-lab-* לא נאפה');
  const batch = s.scene.getObjectByName('yzw_adapter14_batches');
  const merged = batch && batch.children.find(c => c.userData && c.userData.isCoalescedBatch);
  ok(!!merged && merged.userData.sourceMeshCount === 7, `באצ' אחד עם 7 מופעים (3 מושבים + 4 רגליים): ${merged && merged.userData.sourceMeshCount}`);
  if (merged) {
    const pos = merged.geometry.attributes.position, col = merged.geometry.attributes.color;
    ok(pos.count === 7 * 24 && merged.geometry.index.count === 7 * 36, `גאומטריה: ${pos.count} קודקודים (7×24)`);
    // מופע 2 של המושב: מרכז ב-(100+6, 0, 50) בעולם
    let cx = 0; for (let i = 2 * 24; i < 3 * 24; i++) cx += pos.getX(i); cx /= 24;
    ok(Math.abs(cx - 106) < 1e-4, `מיקום עולמי נשמר (מושב 3: x=${cx.toFixed(3)}, צפוי 106)`);
    const c0 = new T.Color(0x885522), cl = new T.Color(0x333333);
    ok(Math.abs(col.getX(0) - c0.r) < 1e-6 && Math.abs(col.getX(3 * 24) - cl.r) < 1e-6, 'צבע החומר נאפה לצבע קודקוד (מושב / רגל)');
    ok(merged.material.vertexColors === true && merged.material !== s.seat.material, 'חומר הבאצ\' משוכפל עם vertexColors');
  }
  // ניתוק המתאם (dispose של lab) → ה-handle מזהה ומשחרר; dispose מחזיר את המקור
  s.scene.remove(s.benches);
  ok(h.ownersDetached() === true, 'ownersDetached מזהה שהמתאם הוסר מהסצנה');
  h.dispose();
  ok(s.seat.visible && s.leg.visible, 'dispose מחזיר את המקורות לגלויים');
  ok(!s.scene.getObjectByName('yzw_adapter14_batches'), 'dispose מסיר את קבוצת הבאצ\'ים הריקה');
}
{
  const s = build();
  const h = DC.coalesceIntegrationScene(T, s.scene, { expandLabInstanced: false });
  ok(s.seat.visible && s.leg.visible && h.expandedLabOwners === 0, 'expandLabInstanced:false משאיר הכול כמו קודם');
}
{
  // אביזר יחיד עם חומר ייחודי: הדלי שלו בגודל 1 → לא נאפה → חייב להישאר גלוי (לא להיעלם)
  const scene = new T.Scene(); const g = new T.Group(); g.name = 'lab-test-lone'; const lone = inst('lone', 1, 0x123456, { roughness: 0.1, metalness: 0.9 }); g.add(lone); scene.add(g); scene.updateMatrixWorld(true);
  const h = DC.coalesceIntegrationScene(T, scene);
  ok(lone.visible && h.expandedLabOwners === 0, 'אביזר lab יחיד בלי שותף לדלי נשאר גלוי (לא נעלם)');
}
{
  // tick: מתאם lab שהוסר (dispose) → הבאצ' שלו משתחרר ולא נשאר "רוח" בסצנה
  const s = build();
  const world = { scene: s.scene, THREE: T };
  DC.ADAPTER_SPEC.init(world);
  ok(!s.seat.visible, 'init: הספסלים נאפו');
  s.scene.remove(s.benches);
  DC.ADAPTER_SPEC.tick(world, 1);
  const batch = s.scene.getObjectByName('yzw_adapter14_batches');
  const ghost = batch ? batch.children.filter(c => c.userData && c.userData.isCoalescedBatch && c.userData.faceRangeLut.some(f => f.name === 'seat')).length : 0;
  ok(ghost === 0, `tick: אחרי הסרת המתאם אין באצ' רפאים של הספסלים (${ghost})`);
  DC.ADAPTER_SPEC.dispose();
}
{
  // סבב 51: ה-API בדפדפן (window.YZW_VersionHUD) חושף evaluateTelemetryHealth – קנרית שער התקציב ב-ci browser קוראת לו
  const src = fs.readFileSync(path.join(WD, 'adapters', '01-version-hud.js'), 'utf8');
  const blk = (src.match(/window\.YZW_VersionHUD = \{([\s\S]*?)\n\s*\};/) || [])[1] || '';
  ok(/\bevaluateTelemetryHealth\s*:\s*evaluateTelemetryHealth\b/.test(blk), 'window.YZW_VersionHUD חושף evaluateTelemetryHealth (קנרית הדפדפן)');
}
console.log(fails ? `נכשלו ${fails}` : 'כל בדיקות סבב 6 (ענן) עברו');
process.exit(fails ? 1 : 0);
