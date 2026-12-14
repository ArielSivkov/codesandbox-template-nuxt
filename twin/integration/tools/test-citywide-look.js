#!/usr/bin/env node
/* test-citywide-look.js — בדיקת Node לכיול פלטת הטיח הליניארית, רצף חזיתות/צמחייה, הגנת שיידרים ורחבת החניה (סבב 16).
 * הרצה: node twin/integration/tools/test-citywide-look.js (יציאה 1 בכישלון)
 */
'use strict';

const fs = require('fs');
const path = require('path');

const INT_DIR = path.join(__dirname, '..', 'world');
const PREV_DIR = path.join(__dirname, '..', '..', 'preview', 'world');

let fails = 0;
function ok(cond, msg) {
  console.log((cond ? '✔ ' : '✘ ') + msg);
  if (!cond) fails++;
}

// 1) כיול פלטת LOOK.pal ו-LOOK.stone למרחב ליניארי פיזיקלי (0.20..0.86)
const pluginPath = path.join(INT_DIR, 'mods', 'plugins', 'buildings', 'plugin.js');
const pluginSrc = fs.readFileSync(pluginPath, 'utf8');
const palMatch = pluginSrc.match(/pal:\s*(\[\[[\s\S]*?\]\])/);
const stoneMatch = pluginSrc.match(/stone:\s*(\[[^\]]+\])/);
ok(!!palMatch, 'נמצא מערך LOOK.pal בתוך plugins/buildings/plugin.js');
ok(!!stoneMatch, 'נמצא ערך LOOK.stone בתוך plugins/buildings/plugin.js');

if (palMatch && stoneMatch) {
  const pal = JSON.parse(palMatch[1]);
  const stone = JSON.parse(stoneMatch[1]);
  ok(Array.isArray(pal) && pal.length === 8, `LOOK.pal מכיל בדיוק 8 גוונים (בפועל: ${pal.length})`);
  const flatPal = pal.flat();
  const maxPal = Math.max(...flatPal);
  const minPal = Math.min(...flatPal);
  ok(minPal >= 0.20 && maxPal <= 0.86, `כל ערוצי LOOK.pal בטווח אלבדו ליניארי [0.20, 0.86] (בפועל: ${minPal.toFixed(2)}..${maxPal.toFixed(2)})`);
  const hasNeonYellowOrPink = pal.some(([r, g, b]) => (r > 0.88) || (r - b > 0.25 && g > 0.85));
  ok(!hasNeonYellowOrPink, 'אין ב-LOOK.pal ערכי sRGB שרופים (>0.88) או צהוב לימוני רווי');
  const stoneOk = Array.isArray(stone) && stone.length === 3 && stone.every(c => c >= 0.20 && c <= 0.86);
  ok(stoneOk, `LOOK.stone בטווח ליניארי [0.20, 0.86] (בפועל: ${JSON.stringify(stone)})`);
}

const prevPluginPath = path.join(PREV_DIR, 'mods', 'plugins', 'buildings', 'plugin.js');
ok(
  fs.existsSync(prevPluginPath) && Buffer.compare(fs.readFileSync(pluginPath), fs.readFileSync(prevPluginPath)) === 0,
  'preview/world/mods/plugins/buildings/plugin.js מסונכרן זהה למקור'
);

// 2) רצף חזיתות D.hcap ושמירת yz:vegetation ב-40-dev.js
const devPath = path.join(INT_DIR, 'adapters', '40-dev.js');
const devSrc = fs.readFileSync(devPath, 'utf8');
ok(
  /D\.hcap\s*=\s*alt\s*<\s*450\s*\?\s*null\s*:\s*alt\s*<\s*950\s*\?\s*650\s*:\s*alt\s*<\s*1500\s*\?\s*420\s*:\s*0/.test(devSrc),
  'D.hcap מורחב ל-null עד 450 מ׳, 650 עד 950 מ׳, ו-420 עד 1500 מ׳'
);
ok(
  /o\.name\s*===\s*['"]yz:vegetation['"]\s*&&\s*band\s*<\s*3/.test(devSrc),
  'aerialHide משמר את yz:vegetation עד band < 3 (גובה 2,500 מ׳)'
);
const prevDevPath = path.join(PREV_DIR, 'adapters', '40-dev.js');
ok(
  fs.existsSync(prevDevPath) && Buffer.compare(fs.readFileSync(devPath), fs.readFileSync(prevDevPath)) === 0,
  'preview/world/adapters/40-dev.js מסונכרן זהה למקור'
);

// 3) הגנת שיידרים מותאמים (onBeforeCompile / uClubLamp / uLsLamp) במלכד קריאות הציור
const coalescer = require(path.join(INT_DIR, 'adapters', '14-drawcall-coalescer-120gate.js'));
const plainMat = { color: { r: 0.5, g: 0.5, b: 0.5 }, onBeforeCompile: function defaultEmpty() {} };
const protoBase = Object.create({ onBeforeCompile: function () {} });
protoBase.color = { r: 0.5, g: 0.5, b: 0.5 };
ok(coalescer.canUseVertexColorBucket(protoBase) === true, 'חומר רגיל (ללא onBeforeCompile עצמי) מאושר לאיחוד');

const customShaderMat = { color: { r: 0.5, g: 0.5, b: 0.5 }, onBeforeCompile: function (sh) { sh.uniforms.uX = 1; } };
ok(coalescer.canUseVertexColorBucket(customShaderMat) === false, 'חומר עם onBeforeCompile מותאם אישית נדחה מאיחוד');

const clubLampMat = { color: { r: 0.5, g: 0.5, b: 0.5 }, userData: { uClubLamp: { value: 1 } } };
ok(coalescer.canUseVertexColorBucket(clubLampMat) === false, 'חומר עם userData.uClubLamp נדחה מאיחוד');

const lsLampMat = { color: { r: 0.5, g: 0.5, b: 0.5 }, userData: { uLsLamp: { value: 1 } } };
ok(coalescer.canUseVertexColorBucket(lsLampMat) === false, 'חומר עם userData.uLsLamp נדחה מאיחוד');

ok(coalescer.isNodeLockedOrDynamic({ name: 'beautyday.club.detail' }) === true, 'צומת beautyday מוגן מליכוד');
ok(coalescer.isNodeLockedOrDynamic({ name: 'livestreet:props' }) === true, 'צומת livestreet מוגן מליכוד');

// 4) מניעת Z-fighting בחניית מועדון השחמט ב-63-livestreet.js
const lsPath = path.join(INT_DIR, 'adapters', '63-livestreet.js');
const lsSrc = fs.readFileSync(lsPath, 'utf8');
ok(
  /ptL\(aa0,\s*dd0,\s*0\.09\)/.test(lsSrc) && !/ptL\(aa0,\s*dd0,\s*0\.035\)/.test(lsSrc),
  'רחבת חניית מועדון השחמט מוגבהת ל-0.09 מ׳ מעל סרט המדרכה (0.06 מ׳)'
);
ok(
  /ptL\(a\s*-\s*0\.05,\s*dd0,\s*0\.105\)/.test(lsSrc),
  'קווי תאי החניה מוגבהים מעל משטח החניה (0.105 מ׳)'
);

console.log(fails ? `\n${fails} כישלונות` : '\nמוכן — כל בדיקות היופי העירוני וכיול הפלטה עברו בהצלחה');
process.exit(fails ? 1 : 0);
