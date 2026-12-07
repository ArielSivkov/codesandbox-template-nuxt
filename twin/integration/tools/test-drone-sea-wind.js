#!/usr/bin/env node
// הרחפן בעולם מעל הים מקבל את פרופיל הרוח הימי (צ'רנוק), ומשטר הרוח מתעדכן כשטסים יבשה↔ים↔עיר.
// נמצא 07.12.2026 (א): adapters/10-physics.js לא העביר sea:true ל-createWind, ו-H/z0/d נקבעו פעם אחת בכניסה.
// מעל הים ב-10 מ' ורוח 6 מ'/ש': 4.42 במקום 6.83; אחרי טיסה ממגדל לים: 0.89 (חיספוס עירוני ישן מעל המים).
// הבדיקה מריצה את המתאם האמיתי עם הקובץ הבנוי האמיתי (mods/physics/esh27-physics.js) ועולם מדומה (בלי דפדפן).
// הערך הצפוי = המודול הקנוני של הפיזיקה עם sea:true (wind.js [W7]: Charnock 1955, Smith 1988; מקורב – ים בשיווי משקל).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const WORLD = path.join(__dirname, '..', 'world');
const SRC = process.env.ADAPTER ? path.resolve(process.env.ADAPTER) : path.join(WORLD, 'adapters', '10-physics.js');
const PH = require(path.join(WORLD, 'mods', 'physics', 'esh27-physics.js'));

let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

// עולם מדומה: x < 0 ים (H = −1), x ≥ 0 יבשה (H = 5); מגדל 40 מ' ב-x=500
const TOWER = { minx: 490, maxx: 510, minz: -10, maxz: 10, cx: 500, cz: 0, top: 45 };
const H = (x) => (x < 0 ? -1 : 5);
// שכונה נמוכה (07.12, ריצה שנייה): 9 בתים בני 10 מ' סביב x=2000 – רחוקה מהמגדל, כדי לבדוק שהחיספוס מתעדכן בתוך העיר
const LOW = [];
for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const cx = 2000 + 40 * i, cz = 40 * j; LOW.push({ minx: cx - 8, maxx: cx + 8, minz: cz - 8, maxz: cz + 8, cx, cz, top: 15 }); }
const BOXES = [TOWER, ...LOW];
const winds = [], drones = [];
const PHw = Object.assign({}, PH, {
  createWind(o) { const w = PH.createWind(o); winds.push({ o, w }); return w; },
  createDrone(o) { const d = PH.createDrone(o); drones.push(d); return d; },
});
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; } }
let spec = null;
const ctx = { window: { ESH27Physics: PHw }, THREE: { Vector3: V3 }, YZW: { register: (s) => { spec = s; }, notice() {}, setTime() {} }, console, Math, Date };
vm.runInNewContext(fs.readFileSync(SRC, 'utf8'), ctx, { filename: SRC });
ok(!!spec && spec.modes && spec.modes[0].id === 'drone', 'המתאם נרשם עם מצב רחפן');

const world = {
  weather: { windSpeed: 6, windFrom: 270, gust: 1 },
  data: {
    H: (x, z) => H(x), floorAt: (x, z) => H(x),
    near: (x, z, r) => BOXES.filter((b) => Math.hypot(x - b.cx, z - b.cz) < r + 15),
    collide: () => null, W: {},
  },
  G27: { S: { heading: Math.PI / 2, cam: { yaw: Math.PI / 2, pitch: 0.3 } }, SIM: { sunPosition: () => ({ elevation: 0, azimuth: 0 }) },
    drone: { position: new V3(), quaternion: { set() {} }, userData: { props: [] }, visible: false } },
  providers: {}, sun: {}, clock: { date: new Date() }, player: {}, camera: { position: new V3(), lookAt() {} },
};
spec.init(world);
const mode = spec.modes[0];
const canon = (o) => PH.createWind(Object.assign({ speed10: 6, fromDeg: 270, gusts: false }, o));
const last = () => winds[winds.length - 1];
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// 1) כניסה מעל הים
mode.enter(world, 'walk', { x: -800, y: 0, z: 0 });
let L = last();
ok(L.o.sea === true && L.w.regime === 'sea', `כניסה מעל הים (x=−800): sea=${L.o.sea}, משטר ${L.w.regime}`);
const vSea = L.w.meanSpeed(10), vRef = canon({ sea: true }).meanSpeed(10), vLand = canon({}).meanSpeed(10);
ok(near(vSea, vRef, 1e-9), `רוח ממוצעת ב-10 מ' מעל הים ${vSea.toFixed(2)} = הקנוני הימי ${vRef.toFixed(2)} מ'/ש' (פרופיל יבשה: ${vLand.toFixed(2)})`);
ok(vSea > vLand * 1.3, 'מעל הים הרוח ב-10 מ\' חזקה ביותר מ-30% מפרופיל היבשה בלי בניינים (z0 0.0002 מול 1.0 מ\')');

// 2) כניסה ליד מגדל → עיר; טיסה לים → המשטר מתחלף, בלי חיספוס עירוני ישן
const nW = winds.length;
mode.enter(world, 'walk', { x: 470, y: 5, z: 0 });
L = last();
ok(L.w.regime === 'urban' && L.o.sea === false && L.w.Hm > 30, `כניסה ליד מגדל: משטר ${L.w.regime}, גובה ממוצע ${L.w.Hm.toFixed(0)} מ'`);
const d = drones[drones.length - 1];
d.s.p.x = -900; d.s.p.y = 30; d.s.p.z = 0;
for (let i = 0; i < 3; i++) mode.update(1, world, { x: 0, y: 0 });
L = last();
ok(winds.length > nW + 1 && L.w.regime === 'sea', `אחרי טיסה ממגדל לים: נבנתה רוח חדשה, משטר ${L.w.regime}`);
const vAfter = L.w.meanSpeed(10);
ok(near(vAfter, vRef, 1e-9), `ב-10 מ' מעל הים אחרי הטיסה ${vAfter.toFixed(2)} מ'/ש' (קנוני ${vRef.toFixed(2)}; לפני התיקון 0.89)`);

// 3) חזרה ליבשה ריקה → open (לא ים)
d.s.p.x = 200; d.s.p.y = 30;
for (let i = 0; i < 3; i++) mode.update(1, world, { x: 0, y: 0 });
L = last();
// 200 מ' מהחוף ורוח מערבית (מהים): שכבת גבול פנימית, fetch = 210 (צעדי 10 מ'), δ = 21 מ'; ב-10 מ' (מתחת ל-δ) צורת היבשה, מותאמת לימי ב-δ
const vOpenCoast = (() => { const c = canon({}); c.setCoast(210); return c.meanSpeed(10); })();
ok(L.w.regime === 'open' && L.o.sea === false && L.w.coastFetch === 210 && near(L.w.meanSpeed(10), vOpenCoast, 1e-9),
  `חזרה ליבשה בלי בניינים 200 מ' מהחוף: משטר ${L.w.regime}, fetch ${L.w.coastFetch} מ', ${L.w.meanSpeed(10).toFixed(2)} מ'/ש' (קנוני עם חוף ${vOpenCoast.toFixed(2)}; בלי חוף ${vLand.toFixed(2)})`);

// 4) הרחפן ממשיך לטוס אחרי החלפת הרוח (מצב תקין, בלי NaN)
const r = mode.update(0.05, world, { x: 0, y: 0, up: true });
ok([r.x, r.y, r.z].every(Number.isFinite), `הרחפן ממשיך אחרי מעבר משטר (y=${r.y.toFixed(2)})`);
let hud = { textContent: '' }; world.player.mode = 'drone';
d.s.p.x = -900; for (let i = 0; i < 3; i++) mode.update(1, world, { x: 0, y: 0 });
spec.hudPanels[0].render(hud, world);
ok(/מעל הים, משוער/.test(hud.textContent), 'ה-HUD מסמן "מעל הים, משוער" (ים בשיווי משקל, בלי שכבת גבול בקו החוף)');

// 5) בתוך העיר: המראה בשכונה נמוכה וטיסה אל המגדל → H/z0/d של המקום החדש, בלי לאפס את המשבים (wind.js [W8])
//    לפני התיקון המתאם החליף רק את רשימת הבניינים, והחיספוס נשאר של נקודת ההמראה (H=10, z0=1, d=7 ליד מגדל של 40 מ').
mode.enter(world, 'walk', { x: 1990, y: 5, z: 0 });
const nW2 = winds.length, W5 = last().w;
ok(W5.regime === 'urban' && Math.abs(W5.Hm - 10) < 1e-9, `המראה בשכונה נמוכה: משטר ${W5.regime}, גובה ממוצע ${W5.Hm.toFixed(1)} מ'`);
const d5 = drones[drones.length - 1];
for (let i = 0; i < 40; i++) W5.step(0.05, 30);
const g0 = W5.gustState();
d5.s.p.x = 560; d5.s.p.y = 60; d5.s.p.z = 0;
mode.update(2.1, world, { x: 0, y: 0 });
const Wn = last().w;
const ref5 = canon({ buildings: Wn.buildings }); ref5.setCoast(570);   // 560 מ' מקו החוף (x=0), צעדי 10 מ' → 570
ok(Wn === W5 && winds.length === nW2, 'אותו שדה רוח (בלי בנייה מחדש) – המשבים נמשכים');
ok(Math.abs(Wn.Hm - 40) < 1e-9 && Math.abs(Wn.z0 - 4) < 1e-9 && Math.abs(Wn.d - 28) < 1e-9 && Wn.zb === 80,
  `ליד המגדל: H ${Wn.Hm.toFixed(1)} מ', z0 ${Wn.z0.toFixed(2)}, d ${Wn.d.toFixed(1)}, zb ${Wn.zb} (צפוי 40 / 4 / 28 / 80 – Grimmond & Oke 1999)`);
const v50 = Wn.meanSpeed(50), r50 = ref5.meanSpeed(50);
ok(near(v50, r50, 1e-9) && Wn.coastFetch === 570, `רוח ממוצעת ב-50 מ' ליד המגדל ${v50.toFixed(2)} = שדה חדש מאותם בניינים עם חוף ב-570 מ' ${r50.toFixed(2)} מ'/ש'`);
const g1 = Wn.gustState();
ok(g1.t > g0.t && Number.isFinite(g1.u), `מצב המשבים נשמר ונמשך (t ${g0.t.toFixed(2)}→${g1.t.toFixed(2)} ש')`);
mode.update(0.05, world, { x: 0, y: 0 });

// 6) שכבת גבול פנימית בקו החוף (wind.js [W9], 07.12.2026 ריצה שלישית): רוח מהים → fetch מקו החוף; רוח מהיבשה או רחוק מהחוף → בלי
const nofetch = canon({ buildings: Wn.buildings });
ok(Wn.meanSpeed(50) > nofetch.meanSpeed(50) * 1.05, `ליד המגדל, 570 מ' מהחוף, ב-50 מ': ${Wn.meanSpeed(50).toFixed(2)} מול ${nofetch.meanSpeed(50).toFixed(2)} מ'/ש' בלי חוף (50 מ' מתחת ל-δ=57 מ': צורת העיר, מותאמת לרוח הימית ב-δ)`);
hud = { textContent: '' }; spec.hudPanels[0].render(hud, world);
ok(/רוח מהים, משוער/.test(hud.textContent), 'ה-HUD מסמן "רוח מהים, משוער" ליד החוף');
world.weather.windFrom = 90; mode.update(2.1, world, { x: 0, y: 0 });
ok(last().w.coastFetch === null && near(last().w.meanSpeed(50), nofetch.meanSpeed(50), 1e-9), 'רוח מזרחית (מהיבשה לים): בלי שכבת חוף – הפרופיל העירוני כמו קודם');
world.weather.windFrom = 270;
d5.s.p.x = 2000; d5.s.p.y = 60; mode.update(2.1, world, { x: 0, y: 0 });
ok(last().w.coastFetch === null && near(last().w.meanSpeed(30), canon({ buildings: last().w.buildings }).meanSpeed(30), 1e-9), 'שכונה 2 ק"מ מהחוף (δ ≥ zb): בדיוק המודל הקודם');

// 7) חיספוס מצפיפות הבנייה (07.12.2026 ערב, wind.js [W10]): כשלבניינים יש טביעה אמיתית (p, n), d ו-z0 לפי Macdonald et al. 1998
//    מ-λp ו-λf בדיסק של 160 מ', ולא 0.7H/0.1H. לפני התיקון: בשכונה הנמוכה d=7, z0=1 (כלל האצבע).
for (const b of BOXES) { b.p = [b.minx, b.minz, b.maxx, b.minz, b.maxx, b.maxz, b.minx, b.maxz]; b.n = 4; }
mode.enter(world, 'walk', { x: 1990, y: 5, z: 0 });
const W7 = last().w, lot = Math.PI * 160 * 160;
const ex = PH.macdonaldRoughness(9 * 256 / lot, W7.morph ? W7.morph.lambdaF : NaN, 10);
ok(W7.roughness === 'macdonald1998' && W7.morph && W7.morph.n === 9 && near(W7.morph.lambdaP, 9 * 256 / lot, 1e-12),
  `שכונה נמוכה: ${W7.morph ? W7.morph.n : 0} טביעות, λp ${W7.morph ? W7.morph.lambdaP.toFixed(4) : '-'} (צפוי ${(9 * 256 / lot).toFixed(4)})`);
ok(W7.morph && Math.abs(W7.morph.lambdaF - 9 * 16 * 10 / lot) < 1e-4,
  `λf ${W7.morph ? W7.morph.lambdaF.toFixed(4) : '-'} ≈ 9·16·10/שטח = ${(9 * 16 * 10 / lot).toFixed(4)} (רוח מערבית; GAMMA מסובב מעט)`);
ok(near(W7.d, ex.d, 1e-12) && near(W7.z0, ex.z0, 1e-12) && W7.d < 7 - 1,
  `d ${W7.d.toFixed(2)} מ', z0 ${W7.z0.toFixed(2)} מ' (Macdonald; כלל האצבע נתן 7 / 1)`);
const d7 = drones[drones.length - 1], lf270 = W7.morph.lambdaF;
world.weather.windFrom = 225; d7.s.p.x = 2000; d7.s.p.y = 30; mode.update(2.1, world, { x: 0, y: 0 });
ok(last().w === W7 && W7.morph.lambdaF > lf270 * 1.3, `רוח בזווית 45°: λf ${lf270.toFixed(4)}→${W7.morph.lambdaF.toFixed(4)} (חזית רחבה יותר), מתעדכן כל 2 ש'`);
world.weather.windFrom = 270;
console.log(fails ? `\n${fails} כישלונות` : '\nרוח הים ברחפן: כל הבדיקות עברו');
process.exit(fails ? 1 : 0);
