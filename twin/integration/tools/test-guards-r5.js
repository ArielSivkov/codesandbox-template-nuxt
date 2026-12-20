#!/usr/bin/env node
/* test-guards-r5.js — מוטציות ששרדו בסבבים 31–50 (ריצת הענן 20.12.2026): קרקע רחוקה (41), שקלול GPS, FSPL (72),
 * מקור צף (77), מאחד קריאות ציור (14), מעקה הלידו ותקציב מושל הים (81).
 * הרצה: node twin/integration/tools/test-guards-r5.js */
'use strict';
const path = require('path');
const WD = path.join(__dirname, '..', 'world');
const A = f => require(path.join(WD, 'adapters', f));
let fails = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };
const near = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= tol;

// ---- 41-far: קוצי גבול הים ותיבת הים
const FAR = A('41-far.js');
{
  const NT = 41, land = () => { const h = new Array(NT * NT).fill(0.5); return h; };
  // אריח יבשה מלא (0.5 מ'): אסור לגעת בשום קודקוד
  const t1 = { hgt: land() };
  ok(FAR.fixSeaBorderSpikes(t1) === 0 && t1.hgt.every(v => v === 0.5), 'far: אריח יבשה (0.5 מ\') – 0 קודקודים "מתוקנים" לים');
  // אריח ים (-2.5) עם קודקוד גבול אחד מורם ל-1 מ' (הקוץ מממצא 12) → מתוקן ל-‎-2.5
  const h2 = new Array(NT * NT).fill(-2.5); h2[20] = 1.0;
  const t2 = { hgt: h2 };
  ok(FAR.fixSeaBorderSpikes(t2) === 1 && h2[20] === -2.5, 'far: קוץ יבשה בגבול אריח ים מתוקן (בדיוק 1)');
  const sea = { visible: true, position: { x: 10, z: 20 } };
  const b = FAR.computeSeaBox(sea, null, null);
  ok(b[0] === 10 && b[1] === 20 && b[2] === 7990, 'far: תיבת הים כשהים גלוי = [x, z, 7990]');
  const b2 = FAR.computeSeaBox({ visible: false, position: { x: 1, z: 2 } }, { visible: true }, { x: 5, z: 6 });
  ok(b2[0] === 5 && b2[1] === 6 && b2[2] === 14700, 'far: אוקיינוס סביב המצלמה = [cx, cz, 14700]');
}

// ---- gpslock: שקלול לפי 1/σ²
{
  const G = require(path.join(WD, 'js', 'gpslock.js'));
  const st = G.create(0);
  G.push(st, { lat: 31.80000, lon: 34.65, acc: 2, t: 1 });
  G.push(st, { lat: 31.80010, lon: 34.65, acc: 4, t: 1 });
  const e = G.estimate(st, 2);
  // משקלים 1/4 ו-1/16 → 0.8 מהדרך לקריאה הטובה: 31.80002
  ok(e && near(e.lat, 31.80002, 2e-7), `gps: ממוצע משוקלל 1/σ² (צפוי 31.80002, התקבל ${e && e.lat.toFixed(6)})`);
}

// ---- 72-rf: FSPL מול ערך ידוע (Friis): 550 ק"מ ב-12 GHz ≈ 168.84 dB
{
  const RF = A('72-rf-link-budget.js');
  const v = RF.computeFsplDb(550000, 12e9);
  const ref = 20 * Math.log10(4 * Math.PI * 550000 * 12e9 / 299792458);
  ok(near(v, ref, 1e-9) && near(v, 168.84, 0.05), `rf: FSPL(550 ק"מ, 12 GHz) = ${v.toFixed(2)} dB (Friis 168.84)`);
  ok(near(RF.computeFsplDb(1100000, 12e9) - v, 6.02, 0.01), 'rf: כפל מרחק = +6.02 dB');
}

// ---- 77: מקור צף מתבסס מחדש מעל 512 מ'
{
  const FO = A('77-floating-origin-lod.js');
  const c = new FO.FloatingOriginScaleController();
  c.updateAtDistance(100);
  const r0 = c.rebaseCount;
  c.updateAtDistance(5000);
  ok(c.rebaseCount === r0 + 1, `fo: מרחק 5 ק"מ מעוגן → התבססות מחדש (${r0}→${c.rebaseCount})`);
  const d = Math.hypot(c.cameraEnu64[0] - c.anchorEnu64[0], c.cameraEnu64[1] - c.anchorEnu64[1], c.cameraEnu64[2] - c.anchorEnu64[2]);
  ok(d < 1, `fo: אחרי ההתבססות המצלמה בתוך 1 מ' מהעוגן (${d.toFixed(2)})`);
}

// ---- 14: מה אסור לאחד
{
  const DC = A('14-drawcall-coalescer-120gate.js');
  for (const k of ['isInstancedMesh', 'isPoints', 'isLine', 'isSprite', 'isSkinnedMesh'])
    ok(DC.isNodeLockedOrDynamic({ [k]: true, name: 'x' }) === true, `dc: ${k} לא מאוחד`);
  ok(DC.isNodeLockedOrDynamic({ name: 'ariel-car-body' }) && DC.isNodeLockedOrDynamic({ name: 'x', parent: { name: 'ariel_car' } }), 'dc: הרכב של אריאל (וילדיו) לא מאוחד');
  ok(!DC.isNodeLockedOrDynamic({ name: 'bench_42' }), 'dc: ספסל סטטי כן מאוחד');
  ok(!DC.isNodeLockedOrDynamic({ name: 'x', parent: { name: 'lab-water-towers' } }) && !DC.isNodeLockedOrDynamic({ name: 'lab-haerez-water-meters' }), 'dc: מגדלי מים / מוני מים סטטיים כן מאוחדים (סבב 53)');
  ok(DC.isNodeLockedOrDynamic({ name: 'water' }) && DC.isNodeLockedOrDynamic({ name: 'sea-water-plane' }), 'dc: משטח מים חי לא מאוחד');
  const col = { r: 0.5, g: 0.5, b: 0.5 };
  ok(DC.canUseVertexColorBucket({ color: col }) === true, 'dc: חומר אטום פשוט → דלי צבע קודקוד');
  ok(DC.canUseVertexColorBucket({ color: col, emissive: { getHex: () => 0xffcc66 }, emissiveIntensity: 1 }) === false, 'dc: חומר זוהר (פנס) לא נאפה לצבע קודקוד');
  ok(DC.canUseVertexColorBucket({ color: col, transparent: true, opacity: 0.5 }) === false, 'dc: חומר שקוף לא נאפה לאטום');
}

// ---- 81: מעקה הלידו ותקרת 120
{
  const L = A('81-lido-railing-itm-fix.js');
  const fn = L.patchLidoRailingAndGovernor || (L.default && L.default.patchLidoRailingAndGovernor);
  ok(typeof fn === 'function', '81: patchLidoRailingAndGovernor מיוצא');
  if (typeof fn === 'function') {
    const reg = { lidoRailing: { itmE: 0, itmN: 0, elevationM: 0 }, seaLodGovernor: { SCENE_DRAW_CALL_BUDGET: 5 } };
    fn(reg);
    ok(reg.lidoRailing.itmE === 165695 && reg.lidoRailing.itmN === 635150, '81: מעקה הלידו בעוגן ITM ‏165695/635150');
    ok(reg.seaLodGovernor.SCENE_DRAW_CALL_BUDGET === 120, '81: תקציב מושל הים = שער 120');
  }
}

console.log(fails ? `נכשלו ${fails}` : 'כל בדיקות סבב 5 (ענן) עברו');
process.exit(fails ? 1 : 0);
