#!/usr/bin/env node
/* test-power-centers.js — בדיקת Node לשכבת "100 מוקדי הכוח" (adapters/47-power-centers.js + data/national/power_centers_100.geojson).
 * הרצה: node twin/integration/tools/test-power-centers.js (יציאה 1 בכישלון)
 */
'use strict';

const fs = require('fs');
const path = require('path');

const WORLD_DIR = path.join(__dirname, '..', 'world');
const PC = require(path.join(WORLD_DIR, 'adapters', '47-power-centers.js'));
const ITM = require(path.join(WORLD_DIR, 'js', 'itm.js'));
const DATA_PATH = path.join(WORLD_DIR, PC.DATA_URL);

let fails = 0;
function ok(cond, msg) {
  console.log((cond ? '✔ ' : '✘ ') + msg);
  if (!cond) fails++;
}

// 1) טעינת קובץ הנתונים ואימות 100 נקודות
ok(fs.existsSync(DATA_PATH), 'קובץ הנתונים קיים ב-world/data/national/power_centers_100.geojson');
const rawText = fs.readFileSync(DATA_PATH, 'utf8');
const parsed = PC.parseGeoJSON(rawText);
ok(parsed.ok, 'parseGeoJSON מחזיר ok=true');
ok(parsed.features.length === 100, `נטענו בדיוק 100 מוקדי כוח (בפועל: ${parsed.features.length})`);
ok(parsed.byId.size === 100, `כל 100 המזהים ייחודיים (${parsed.byId.size})`);

// 2) אימות שדות, צבעי קטגוריות וטווח ITM/WGS84 בישראל
const badRecords = [];
let maxItmDiffM = 0;
for (const f of parsed.features) {
  const validGeo = f.lat >= 29.0 && f.lat <= 33.6 && f.lon >= 34.0 && f.lon <= 36.0;
  const validItm = f.itm_e >= 130000 && f.itm_e <= 290000 && f.itm_n >= 370000 && f.itm_n <= 820000;
  const validText = f.name_he.length >= 2 && f.why_he.length >= 2 && f.district.length >= 2;
  const knownColor = f.color && f.color !== PC.FALLBACK_COLOR;
  if (!validGeo || !validItm || !validText || !knownColor) badRecords.push(f.id);
  const conv = ITM.wgs84ToItm(f.lat, f.lon);
  const diff = Math.hypot(conv.E - f.itm_e, conv.N - f.itm_n);
  if (diff > maxItmDiffM) maxItmDiffM = diff;
}
ok(badRecords.length === 0, `כל 100 הרשומות תקינות עם שם, הסבר, מחוז, ITM וצבע קטגוריה (חריגות: ${badRecords.length})`);
ok(Object.keys(parsed.categories).length === 7, `7 קטגוריות ממופות (${Object.keys(parsed.categories).join(', ')})`);
ok(maxItmDiffM < 50, `עקביות ITM מול WGS84 לכל 100 הנקודות (סטייה מרבית ${maxItmDiffM.toFixed(1)} מ')`);

// 3) סף עין גדולה > 6 ק"מ
ok(!PC.isBigEyeActive(null, null), 'עין גדולה כבויה כשאין מצב dev');
ok(!PC.isBigEyeActive({ on: false, dist: 15000 }, { alt: 12000 }), 'לא מוצג כשמצב dev כבוי');
ok(!PC.isBigEyeActive({ on: true, dist: 5999 }, { alt: 5500 }), 'מוסתר מתחת ל-6 ק"מ');
ok(!PC.isBigEyeActive({ on: true, dist: 6000 }, { alt: 6000 }), 'מוסתר בגבול 6000 מ׳ בדיוק');
ok(PC.isBigEyeActive({ on: true, dist: 6001 }, { alt: 4000 }), 'מוצג מעל 6 ק"מ לפי dist');
ok(PC.isBigEyeActive({ on: true, dist: 5000 }, { alt: 7500 }), 'מוצג מעל 6 ק"מ לפי alt');

// 4) תחום אריחים
const bounds = { minx: -8000, maxx: 8000, minz: -8000, maxz: 8000 };
ok(PC.inTileBounds({ x: 0, z: 0 }, bounds), 'נקודה במרכז האריחים בתוך התחום');
ok(!PC.inTileBounds({ x: 25000, z: 0 }, bounds), 'נקודה רחוקה מחוץ לתחום האריחים');
ok(!PC.inTileBounds({ x: NaN, z: 0 }, bounds), 'נקודה עם NaN מחוץ לתחום');

// 5) סינון URL ו-XSS בכרטיס
ok(PC.isSafeUrl('https://en.wikipedia.org/wiki/Knesset'), 'קישור https מאושר');
ok(!PC.isSafeUrl('javascript:alert(1)'), 'קישור javascript נדחה');
ok(!PC.isSafeUrl('data:text/html,<script>'), 'קישור data נדחה');

const knesset = parsed.byId.get(1);
const cardIn = PC.buildCardHtml(knesset, true);
const cardOut = PC.buildCardHtml(knesset, false);
ok(cardIn.includes('הכנסת') && cardIn.includes(knesset.why_he) && cardIn.includes('yzPcFly'), 'כרטיס בתוך תחום האריחים כולל שם, למה, מקור וכפתור טיסה');
ok(cardOut.includes('הכנסת') && !cardOut.includes('yzPcFly'), 'כרטיס מחוץ לתחום אינו מציג כפתור טיסה');
const xssCard = PC.buildCardHtml(Object.assign({}, knesset, { name_he: '<img src=x onerror=alert(1)>' }), false);
ok(!xssCard.includes('<img src=x'), 'כרטיס מבריח תגי HTML מסוכנים');

// 6) סינון חפיפת תוויות
const pts = [
  { visible: true, sx: 100, sy: 100 },
  { visible: true, sx: 110, sy: 105 },
  { visible: true, sx: 300, sy: 250 },
  { visible: false, sx: 400, sy: 400 },
];
const shownLabels = PC.declutterLabels(pts, 80, 22);
ok(shownLabels === 2 && pts[0].showLabel && !pts[1].showLabel && pts[2].showLabel && !pts[3].showLabel, 'סינון חפיפת תוויות מונע עלייה של תוויות סמוכות זו על זו');

// 7) עמידות לקלטים משובשים
ok(!PC.parseGeoJSON('not json').ok, 'JSON פגום מטופל ללא קריסה');
ok(!PC.parseGeoJSON({ type: 'Point' }).ok, 'אובייקט שאינו FeatureCollection נדחה ללא קריסה');
ok(PC.categoryColor(Symbol('x')) === PC.FALLBACK_COLOR, 'קלט Symbol לצבע קטגוריה מחזיר צבע ברירת מחדל ללא קריסה');

// 7ב) מצב עיר: בחירת מצב ונראות סיכה בתוך תחום האריחים
ok(PC.pickMode(true, true, true) === 'globe' && PC.pickMode(false, true, true) === 'eye', 'כדור קודם לעין גדולה, עין גדולה קודמת לעיר');
ok(PC.pickMode(false, false, true) === 'city' && PC.pickMode(false, false, false) === null, 'מצב עיר רק כשהמתג דלוק');
const B0 = { minx: -1000, maxx: 1000, minz: -1000, maxz: 1000 };
ok(PC.cityPinVisible({ x: 100, z: 100 }, B0, { x: 0, z: 0 }), 'סיכה קרובה בתוך התחום נראית במצב עיר');
ok(!PC.cityPinVisible({ x: 5000, z: 0 }, B0, { x: 0, z: 0 }), 'סיכה מחוץ לתחום האריחים לא נראית במצב עיר');
ok(!PC.cityPinVisible({ x: 900, z: 0 }, B0, { x: -900, z: 0 }, 1000), 'סיכה רחוקה מהמצלמה לא נראית במצב עיר');
ok(!PC.cityPinVisible({ x: NaN, z: 0 }, B0, { x: 0, z: 0 }), 'סיכה עם NaN לא נראית במצב עיר');
const nAshdod = parsed.features.filter(f => f.city === 'אשדוד').length;
ok(nAshdod >= 7, `לפחות 7 מוקדים באשדוד למצב העיר (בפועל: ${nAshdod})`);
const MIL = /בסיס|צבא|צה"ל|צה״ל|ביטחוני|מתקן מודיעין|גרעיני|קריה למחקר/;
ok(!parsed.features.some(f => MIL.test(f.name_he) || MIL.test(f.category)), 'אין אתרים צבאיים או ביטחוניים בנתונים');

// 8) אימות תג סקריפט ב-index.html
const indexHtml = fs.readFileSync(path.join(WORLD_DIR, 'index.html'), 'utf8');
ok(indexHtml.includes('adapters/47-power-centers.js'), 'תג הסקריפט adapters/47-power-centers.js רשום ב-index.html');

console.log(fails ? `\n${fails} כישלונות` : '\nמוכן — כל בדיקות 100 מוקדי הכוח עברו בהצלחה');
process.exit(fails ? 1 : 0);
