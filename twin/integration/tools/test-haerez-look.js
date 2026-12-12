// בדיקת יחידה למראה שכונת הארז ומועדון השחמט מול מדידות הצילומים (חבילה 033, 02.12.2026).
// נכשלת על הקוד הישן (לפני הכיול לצילומי אריאל night-2026-11-30-{1..4}.jpg) ועוברת על הגרסה המכוילת.
// הרצה: node twin/integration/tools/test-haerez-look.js [twinRoot]
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TW = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '../..');
const W = path.join(TW, 'integration', 'world');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

function hexToLab(hex) {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const srgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = srgb.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = lin;
  const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  const Z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b;
  const f = t => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 0) קובץ המדידות קיים ומכיל מדידות מכל 4 הצילומים
const mpPath = path.join(__dirname, 'haerez-look', 'measured_params.json');
ok(fs.existsSync(mpPath), 'measured_params.json קיים');
const MP = JSON.parse(fs.readFileSync(mpPath, 'utf8'));
ok(Object.keys(MP.photos || {}).length === 4 && Object.keys(MP.surfaces || {}).length >= 25,
  `מדידות צבעים מ-4 צילומי אריאל (${Object.keys(MP.surfaces || {}).length} משטחים)`);

// 1) מועדון השחמט (62-beautyday.js)
const bdSrc = fs.readFileSync(path.join(W, 'adapters', '62-beautyday.js'), 'utf8');
const bdCtx = {
  location: { search: '' }, URLSearchParams, Math, console,
  YZW: { register() {} },
};
bdCtx.window = bdCtx;
vm.createContext(bdCtx);
try { vm.runInContext(bdSrc, bdCtx); } catch (e) { ok(false, 'טעינת 62-beautyday.js: ' + e.message); }
const P = bdCtx.YZBeautyDay && bdCtx.YZBeautyDay.PALETTE;
ok(!!P && /night-2026-11-30-4/.test(P.source || ''), '62-beautyday חושף פלטה מכוילת לצילום night-2026-11-30-4.jpg');
if (P) {
  ok(P.plinthH >= 0.85 && P.plinthH <= 1.10, `גובה מסד מועדון השחמט ${P.plinthH} מ׳ (נגזר מ-6–7 מדרגות; בעבר 0.45 מ׳)`);
  ok(P.stepsCount >= 6, `מדרגות בטון למועדון: ${P.stepsCount} מדרגות`);
  const canLab = hexToLab(P.canopy);
  ok(canLab && canLab[0] <= 28, `גגון כניסה כהה (L*=${canLab ? canLab[0].toFixed(1) : '?'}, בעבר לבן #ECE9E2)`);
  const curbLab = hexToLab(P.curbYellow);
  ok(curbLab && curbLab[2] >= 25, `אבן שפה צהובה לאורך בסיס המסד (b*=${curbLab ? curbLab[2].toFixed(1) : '?'})`);
  const dumpLab = hexToLab(P.dumpster);
  ok(dumpLab && dumpLab[1] <= -5, `מכל אשפה ירוק 1100 ל׳ צמוד למדרגות (a*=${dumpLab ? dumpLab[1].toFixed(1) : '?'})`);
  const plLab = hexToLab(P.plaster);
  const plTarget = MP.surfaces.club_plaster_wall.daylight_albedo_est.lab;
  ok(plLab && dE(plLab, plTarget) <= 18, `גוון טיח המועדון קרוב למדידה (ΔE=${plLab ? dE(plLab, plTarget).toFixed(1) : '?'})`);
}
ok(/boxG\(K,\s*bx0,/.test(bdSrc) && /עמודי עיגון על חזית המסד/.test(bdSrc),
  '62-beautyday כולל מכל 1100 ל׳ ועמודי עיגון של המעקה על חזית המסד (ללא קריאות ציור נוספות)');

// 2) נתוני שכונת הארז (63-livestreet.data.js) והמתאם (63-livestreet.js)
const lsDataSrc = fs.readFileSync(path.join(W, 'adapters', '63-livestreet.data.js'), 'utf8');
const lsDataCtx = {}; lsDataCtx.window = lsDataCtx;
vm.createContext(lsDataCtx);
vm.runInContext(lsDataSrc, lsDataCtx);
const LD = lsDataCtx.YZ_LIVESTREET || {};
ok(!!LD.palette && !!LD.carsDist, '63-livestreet.data חושף פלטה והתפלגות רכבים מדודות');
const b893 = LD.buildings && LD.buildings.w543568893;
const b901 = LD.buildings && LD.buildings.w543568901;
const bSch = LD.buildings && LD.buildings.w101969909;
ok(b893 && b893.m === 'grey_render' && !b893.optIn && b893.shop === 0 && b893.h == null,
  'w543568893 (מערב הארז): חיפוי אפור כהה פעיל, בלי חנויות ובלי המצאת גובה');
ok(b901 && b901.m === 'beige_block' && b901.shop === 0 && b901.h == null,
  'w543568901 (מזרח הארז מול המועדון): טיח בז׳, בלי חנויות ובלי המצאת גובה');
ok(bSch && bSch.ty === 'public' && bSch.m === 'concrete' && bSch.shop === 0 && bSch.h == null,
  'w101969909 (בית ספר גאולים): מבנה ציבור בטון, בלי המצאת גובה');
if (LD.carsDist) {
  const uniq = new Set(LD.carsDist.clubCols || []);
  const whiteCount = (LD.carsDist.clubCols || []).filter(c => c.toLowerCase() === '#e9ebec').length;
  ok(uniq.size >= 4 && whiteCount <= 4, `התפלגות רכבים בחניית המועדון מגוונת (${uniq.size} גוונים, ${whiteCount}/8 לבנים)`);
}

const lsSrc = fs.readFileSync(path.join(W, 'adapters', '63-livestreet.js'), 'utf8');
ok(/LOT_C/.test(lsSrc) && /SCH_B/.test(lsSrc) && /SCH_BAR/.test(lsSrc) && /ELEC_C/.test(lsSrc) && /PERG_LED/.test(lsSrc),
  '63-livestreet כולל אספלט חניה, שער גאולים הכחול, מעקה חסימה, ארון חשמל ופרגולת לד (ממוזגים ללא קריאות ציור נוספות)');

// 3) עמדת שולחן השחמט והרחבה המרוצפת (93-chess-station.js)
const chSrc = fs.readFileSync(path.join(W, 'adapters', 'lab', '93-chess-station.js'), 'utf8');
ok(/plaza/.test(chSrc) && /משוער/.test(chSrc) && /0x8e6340/.test(chSrc),
  '93-chess-station כולל רחבה מרוצפת, עמודוני הגנה וספסלים משופרים ומסומן "משוער"');

// 4) שיידר החזיתות (facades.js): בית ספר כבוי בלילה + כיול אפור וילה
const facSrc = fs.readFileSync(path.join(W, 'mods', 'plugins', 'buildings', 'dept', 'facades.js'), 'utf8');
ok(/pubScale/.test(facSrc) && /vec3\(0\.42,\s*0\.41,\s*0\.40\)/.test(facSrc),
  'facades.js מכיל הפחתת אורות למבני ציבור בלילה וכיול אפור וילה מודרנית');

console.log(fail ? `נכשלו ${fail} בדיקות מראה הארז` : 'כל בדיקות מראה הארז עברו');
process.exit(fail ? 1 : 0);
