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

// צוות אדום 0.7.4 #1: עטיפה אחרי ה-hook (facades) ואז dispose — אסור שרשת תישאר מוסתרת או ש-hook שני יותקן
{
  const sc2 = new THREE.Scene(); const far2 = inst('props-far2', 5000); sc2.add(far2); sc2.updateMatrixWorld(true);
  ok(C.installSceneCullHook(THREE, sc2), 'hook על סצנה 2');
  const pb = sc2.onBeforeRender, pa = sc2.onAfterRender;
  sc2.onBeforeRender = function () { return pb.apply(this, arguments); };
  sc2.onAfterRender = function () { return pa.apply(this, arguments); };
  sc2.__yzw14CullHook.uninstall();
  ok(!!sc2.__yzw14CullHook, 'כשעטוף — הסימון נשמר (אין התקנה כפולה)');
  sc2.onBeforeRender(null, sc2, cam);
  ok(far2.visible, 'אחרי dispose ה-hook העטוף לא חותך');
  sc2.onAfterRender(null, sc2, cam);
  ok(far2.visible, 'נראות מחוץ ל-render אחרי dispose');
  ok(C.installSceneCullHook(THREE, sc2) === true, 'init חוזר מפעיל מחדש את אותו hook');
  sc2.onBeforeRender(null, sc2, cam);
  ok(!far2.visible, 'אחרי הפעלה מחדש חותך שוב');
  sc2.onAfterRender(null, sc2, cam);
  ok(far2.visible, 'ומחזיר אחרי render');
}
// #2: צל קפוא — מטילי צל לא נחתכים
{
  const sc3 = new THREE.Scene(); const L = new THREE.DirectionalLight(); L.castShadow = true; L.shadow.autoUpdate = false; L.shadow.needsUpdate = true; sc3.add(L);
  const caster = inst('caster', 5000); caster.castShadow = true; sc3.add(caster); sc3.updateMatrixWorld(true);
  const h3 = C.cullOffscreenInstanced(THREE, sc3, cam);
  ok(h3.indexOf(caster) < 0, 'מטיל צל לא נחתך כשמפת הצל הקפואה נאפית');
  L.shadow.needsUpdate = false;
  ok(C.cullOffscreenInstanced(THREE, sc3, cam).indexOf(caster) >= 0, 'צל קפוא בלי אפייה — נחתך (מעבר הצל לא רץ)');
  caster.visible = true;
  L.shadow.autoUpdate = true; caster.castShadow = false;
  ok(C.cullOffscreenInstanced(THREE, sc3, cam).indexOf(caster) >= 0, 'בלי צל — נחתך');
}
// #3: ילדים / customDepthMaterial
{
  const p = inst('parent', 5000); p.add(new THREE.Object3D());
  ok(!C.isCullableInstanced(p), 'InstancedMesh עם ילדים לא נחתך');
  const d = inst('depth', 5000); d.customDepthMaterial = new THREE.MeshDepthMaterial();
  ok(!C.isCullableInstanced(d), 'customDepthMaterial לא נחתך');
}

console.log(fail ? `✗ ${fail} נכשלו, ${pass} עברו` : `✓ חיתוך InstancedMesh: ${pass} בדיקות עברו`);
process.exit(fail ? 1 : 0);
