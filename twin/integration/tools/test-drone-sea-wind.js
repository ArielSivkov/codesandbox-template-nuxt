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
    near: (x, z, r) => (Math.hypot(x - TOWER.cx, z - TOWER.cz) < r + 15 ? [TOWER] : []),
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
ok(L.w.regime === 'open' && L.o.sea === false && near(L.w.meanSpeed(10), vLand, 1e-9), `חזרה ליבשה בלי בניינים: משטר ${L.w.regime}, ${L.w.meanSpeed(10).toFixed(2)} מ'/ש'`);

// 4) הרחפן ממשיך לטוס אחרי החלפת הרוח (מצב תקין, בלי NaN)
const r = mode.update(0.05, world, { x: 0, y: 0, up: true });
ok([r.x, r.y, r.z].every(Number.isFinite), `הרחפן ממשיך אחרי מעבר משטר (y=${r.y.toFixed(2)})`);
let hud = { textContent: '' }; world.player.mode = 'drone';
d.s.p.x = -900; for (let i = 0; i < 3; i++) mode.update(1, world, { x: 0, y: 0 });
spec.hudPanels[0].render(hud, world);
ok(/מעל הים, משוער/.test(hud.textContent), 'ה-HUD מסמן "מעל הים, משוער" (ים בשיווי משקל, בלי שכבת גבול בקו החוף)');

console.log(fails ? `\n${fails} כישלונות` : '\nרוח הים ברחפן: כל הבדיקות עברו');
process.exit(fails ? 1 : 0);
