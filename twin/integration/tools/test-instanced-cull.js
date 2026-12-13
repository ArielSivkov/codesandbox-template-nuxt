#!/usr/bin/env node
/**
 * test-instanced-cull.js — בדיקות יחידה לחיתוך פרוסטום של InstancedMesh (מתאם 14, 0.7.4)
 * isCullableInstanced · cullOffscreenInstanced · installSceneCullHook
 */
'use strict';
const path = require('path');
const vm = require('vm');
const fs = require('fs');
const ctx = { console, Math, Float32Array, Uint16Array, Uint32Array, Int32Array, Array, Object, Number, Symbol };
ctx.self = ctx; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'world', 'vendor', 'three.min.js'), 'utf8'), ctx);
const THREE = ctx.THREE;
const C = require(path.join(__dirname, '..', 'world', 'adapters', '14-drawcall-coalescer-120gate.js'));
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; } else { fail++; console.log('✗ ' + m); } }

function inst(name, x, opts) {
  opts = opts || {};
  const mat = new THREE.MeshBasicMaterial();
  if (opts.obc) mat.onBeforeCompile = function () {};
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 3);
  const M = new THREE.Matrix4();
  for (let i = 0; i < 3; i++) { M.makeTranslation(x + i * 2, 0, 0); m.setMatrixAt(i, M); }
  m.frustumCulled = false; m.name = name;
  if (opts.ud) Object.assign(m.userData, opts.ud);
  return m;
}
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
cam.position.set(0, 0, 10); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
const vis = inst('props-in', -2), off = inst('props-off', 5000), behind = inst('props-behind', 0);
behind.position.z = 200;
const vegFar = inst('veg-far-EUCA', 5000), obc = inst('custom-obc', 5000, { obc: true }), noc = inst('nocull', 5000, { ud: { noCull: true } });
const culledTrue = inst('fc-true', 5000); culledTrue.frustumCulled = true;
[vis, off, behind, vegFar, obc, noc, culledTrue].forEach(o => scene.add(o));
scene.updateMatrixWorld(true);

ok(C.isCullableInstanced(vis), 'רהיט רגיל ניתן לחיתוך');
ok(!C.isCullableInstanced(vegFar), 'veg-far לא נחתך (billboard בשיידר)');
ok(!C.isCullableInstanced(obc), 'חומר עם onBeforeCompile לא נחתך');
ok(!C.isCullableInstanced(noc), 'userData.noCull מכובד');
ok(!C.isCullableInstanced(culledTrue), 'frustumCulled=true נשאר ל-three');
ok(!C.isCullableInstanced({}), 'אובייקט ריק');

const hidden = C.cullOffscreenInstanced(THREE, scene, cam);
ok(hidden.indexOf(off) >= 0 && !off.visible, 'רשת רחוקה מחוץ למסך מוסתרת');
ok(hidden.indexOf(behind) >= 0, 'רשת מאחורי המצלמה מוסתרת');
ok(hidden.indexOf(vis) < 0 && vis.visible, 'רשת בתוך המסך נשארת');
ok(vegFar.visible && obc.visible && noc.visible && culledTrue.visible, 'חריגים לא נגעו');
hidden.forEach(n => { n.visible = true; });

// hook: סדר, החזרה, הסרה
const order = [];
scene.onBeforeRender = function () { order.push('prev'); off.visible = true; };
scene.onAfterRender = function () { order.push('prevAfter'); };
ok(C.installSceneCullHook(THREE, scene) === true, 'hook הותקן');
ok(C.installSceneCullHook(THREE, scene) === false, 'התקנה כפולה נדחית');
scene.onBeforeRender(null, scene, cam);
ok(order[0] === 'prev', 'ה-hook הקודם רץ לפני החיתוך');
ok(!off.visible, 'החיתוך רץ אחרי ה-hook הקודם (לא נדרס)');
scene.onAfterRender(null, scene, cam);
ok(off.visible && behind.visible, 'onAfterRender מחזיר את הנראות');
ok(order[1] === 'prevAfter', 'onAfterRender הקודם נקרא');
scene.onBeforeRender(null, scene, cam);
scene.onBeforeRender(null, scene, cam); // render שנזרק בלי after
scene.onAfterRender(null, scene, cam);
ok(off.visible, 'render שנזרק לא משאיר רשת מוסתרת');
scene.__yzw14CullHook.uninstall();
ok(!scene.__yzw14CullHook, 'הסרה מנקה את הסימון');

console.log(fail ? `✗ ${fail} נכשלו, ${pass} עברו` : `✓ חיתוך InstancedMesh: ${pass} בדיקות עברו`);
process.exit(fail ? 1 : 0);
