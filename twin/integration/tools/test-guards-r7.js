#!/usr/bin/env node
/* test-guards-r7.js — מוטציות ששרדו בהרצה המלאה של סבב 97 (ענן, 20.12.2026): כבידת דמות וצובר הזמן (12), היסט MAPI (19),
 * תקציב קריאות של מושל הים (15), חזקת IDW בחצאיות (18), צעד זמן ב-EKF (73).
 * הרצה: node twin/integration/tools/test-guards-r7.js */
'use strict';
const path = require('path');
const A = f => require(path.join(__dirname, '..', 'world', 'adapters', f));
let fails = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };
const near = (a, b, t) => Number.isFinite(a) && Math.abs(a - b) <= t;

// ---- 12: כבידה 9.81 (לא 22 הישנה) וצובר זמן עם תקרה 0.25 ש'
{
  const P = A('12-phys2-core-fixes.js');
  ok(P.G_FOOT === 9.81 && P.LEGACY_G_FOOT === 22, `G_FOOT = ${P.G_FOOT} מ'/ש"² (לא ${P.LEGACY_G_FOOT})`);
  const ff = P.simulateFreeFall(30);
  const t = ff && ff.impactTimeS;
  const tExp = Math.sqrt(2 * 30 / 9.81);   // 2.473 ש'
  ok(near(t, tExp, 0.05), `נפילה חופשית 30 מ' ≈ ${tExp.toFixed(2)} ש' (${t})`);
  const v = P.createVehicleState();
  const r = P.stepVehicleFrame(v, {}, 2.0, []);
  ok(r.substeps === 15, `פריים של 2 ש' (קפיאה) → 15 תת-צעדים בלבד (תקרה 0.25 ש'), התקבל ${r.substeps}`);
}

// ---- 19: היסט MAPI = +1507.82 / +757.76 והמרה הפוכה סגורה
{
  const G = A('19-ashdod-gis-layer13-heights.js');
  const a = G.sampleToItm(1000, 2000), b = G.itmToSample(a.e, a.n);
  ok(near(a.e, 2507.82, 1e-6) && near(a.n, 2757.76, 1e-6), `sampleToItm(1000,2000) = (${a.e.toFixed(2)}, ${a.n.toFixed(2)})`);
  ok(near(b.e, 1000, 1e-6) && near(b.n, 2000, 1e-6), 'itmToSample(sampleToItm(x)) = x');
}
// gis-cell (Math.round במקום floor ב-buildSpatialHash) מסומן ידוע/שקול: queryNearest סורק ±ceil(r/32) תאים, וחצי תא לא מאבד רשומה.

// ---- 15: תקציב קריאות ברירת מחדל 98 (100 קריאות = חריגה)
{
  const S = A('15-sea-lod-governor.js');
  const r = S.governSceneBudget({ nonSeaDrawCalls: 96, nonSeaTriangles: 100000, tier: 'low' });
  ok(r.drawCallBudget === 98 && r.withinDrawCallBudget === false, `מושל הים: תקציב ${r.drawCallBudget}, 100 קריאות = מעל (${r.withinDrawCallBudget})`);
  const r2 = S.governSceneBudget({ nonSeaDrawCalls: 60, nonSeaTriangles: 100000, tier: 'low' });
  ok(r2.withinDrawCallBudget === true, 'מושל הים: 64 קריאות בתוך התקציב');
}

// ---- 18: IDW ברירת מחדל חזקה 2 (נקודה באמצע בין 0 ל-30 מ', קרובה פי 2 לאחת)
{
  const C = A('18-carmel-judea-terrain-skirts.js');
  const s = C.createTerrainSampler({ controlPoints: [{ e: 0, n: 0, z: 0 }, { e: 30, n: 0, z: 30 }] });
  const z = s(10, 0);   // מרחקים 10 ו-20: משקלים 1/100, 1/400 → z = 30·(1/400)/(1/100+1/400) = 6
  ok(near(z, 6, 1e-6), `IDW חזקה 2: z(10,0) = ${z} (צפוי 6; בחזקה 1 היה 10)`);
}

// ---- 73: צעד EKF חסום ב-0.25 ש' (צעד של 25 ש' לא "מטיס" את המצב הנומינלי)
{
  const E = A('73-gnss-leo-ekf.js');
  const e1 = E.createNavigationEkfEngine(), e2 = E.createNavigationEkfEngine();
  const p0 = Object.assign({}, e1.nominal.pos);
  e1.stepNavigation(1, 0.25, null, null, { leoAidingActive: false });
  e2.stepNavigation(1, 25, null, null, { leoAidingActive: false });
  const d1 = Math.hypot(e1.nominal.pos.x - p0.x, e1.nominal.pos.y - p0.y, e1.nominal.pos.z - p0.z);
  const d2 = Math.hypot(e2.nominal.pos.x - p0.x, e2.nominal.pos.y - p0.y, e2.nominal.pos.z - p0.z);
  ok(Number.isFinite(d1) && Number.isFinite(d2) && Math.abs(d2 - d1) < 0.5, `EKF: צעד 25 ש' נחסם ל-0.25 (תזוזה ${d1.toFixed(3)} מול ${d2.toFixed(3)} מ')`);
}

console.log(fails ? `נכשלו ${fails}` : 'כל בדיקות סבב 7 (ענן) עברו');
process.exit(fails ? 1 : 0);
