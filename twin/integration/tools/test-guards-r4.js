#!/usr/bin/env node
/* test-guards-r4.js — בדיקות שנכתבו כי מוטציה (mutate.js) שרדה: ITM k0, נרמול NFC לחדר, גבולות אריח מוקדי כוח, קו רוחב לא תקין.
 * הרצה: node twin/integration/tools/test-guards-r4.js */
'use strict';
const path = require('path');
const W = path.join(__dirname, '..', 'world');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };

// ITM: ערכי זהב (חושבו מהקוד שאומת מול PROJ ב-game/tools/test-itm.py; נקודה רחוקה מהמרידיאן מגלה שגיאת k0/FE/FN)
const ITM = require(path.join(W, 'js', 'itm.js'));
const GOLD = [[32.0853, 34.7818, 179556.0299, 665855.3891], [29.5577, 34.9519, 194982.1154, 385574.2843], [33.1, 35.5, 247046.4178, 778344.9037], [31.8014, 34.6435, 166336.3093, 634433.3762]];
for (const [la, lo, E, N] of GOLD) {
  const r = ITM.wgs84ToItm(la, lo);
  ok(Math.hypot(r.E - E, r.N - N) < 0.001, `ITM ${la},${lo} → ${E},${N} (סטייה ${Math.hypot(r.E - E, r.N - N).toFixed(4)} מ')`);
  const b = ITM.itmToWgs84(E, N);
  ok(Math.abs(b.lat - la) * 111320 < 0.001 && Math.abs(b.lon - lo) * 94000 < 0.001, `ITM הפוך ${E},${N} חוזר לנקודה`);
}

// מוקדי כוח
const PC = require(path.join(W, 'adapters', '47-power-centers.js'));
const B = { minx: -8000, maxx: 8000, minz: -8000, maxz: 8000 };
ok(PC.inTileBounds({ x: -8000, z: 0 }, B) && PC.inTileBounds({ x: 8000, z: 0 }, B) && PC.inTileBounds({ x: 0, z: -8000 }, B) && PC.inTileBounds({ x: 0, z: 8000 }, B), 'קצוות התחום (±8000) נכללים');
ok(!PC.inTileBounds({ x: -8001, z: 0 }, B) && !PC.inTileBounds({ x: 8001, z: 0 }, B) && !PC.inTileBounds({ x: 0, z: -8001 }, B) && !PC.inTileBounds({ x: 0, z: 8001 }, B), 'חצי מטר מעבר לכל אחד מארבעת הצדדים = מחוץ לתחום');
const fc = pts => JSON.stringify({ type: 'FeatureCollection', features: pts.map((p, i) => ({ type: 'Feature', properties: { id: 'p' + i, name_he: 'מוקד ' + i, lat: p[0], lon: p[1], itm_e: 170000, itm_n: 630000 }, geometry: { type: 'Point', coordinates: [p[1], p[0]] } })) });
const r = PC.parseGeoJSON(fc([[31.8, 34.6], [91, 34.6], [-91, 34.6], [31.8, 181], [31.8, -181], [90, 180]]));
ok(r.features.length === 2, `רק קואורדינטות חוקיות נשארות (2: רגילה וקצה 90/180), בפועל ${r.features.length}`);

// חדר P2P: נרמול NFC (לטינית עם סימן משולב; בעברית בלי ניקוד NFD = NFC ולכן לא נתפס)
(async () => {
  const C = require(path.join(W, 'adapters', '64-mp-p2p.js'));
  ok(!!C && typeof C.norm === 'function', 'core.norm זמין');
  if (C) ok(C.norm('café') === C.norm('café') && C.norm('café').endsWith('café'), 'חדר "café" ב-NFD ו-NFC = אותו חדר');
  console.log(fails ? `נכשלו ${fails}` : 'כל בדיקות סבב 4 עברו');
  process.exit(fails ? 1 : 0);
})();
