// בדיקות יחידה לסימולציה (בלי דפדפן): node tools/test-sim.js
const SIM = require('../js/sim.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const LAT = 31.8014, LON = 34.6435;
// 1) שמש: גובה בצהרי השמש = 90 − φ + δ
for (const [d, name] of [['2026-06-21', 'היפוך קיץ'], ['2026-03-20', 'שוויון'], ['2026-12-21', 'היפוך חורף']]) {
  let best = { elevation: -99 }, bt = null;
  for (let m = 8 * 60; m < 12 * 60; m++) { const t = new Date(d + 'T00:00:00Z'); t.setUTCMinutes(m); const sp = SIM.sunPosition(t, LAT, LON); if (sp.elevation > best.elevation) { best = sp; bt = t; } }
  const expect = 90 - LAT + best.declination;
  ok(Math.abs(best.elevation - expect) < 0.1, `${name}: גובה מרבי ${best.elevation.toFixed(2)}° (צפוי ${expect.toFixed(2)}°, δ=${best.declination.toFixed(2)}°) ב-${bt.toISOString().slice(11, 16)} UTC, אזימוט ${best.azimuth.toFixed(1)}°`);
  ok(Math.abs(best.azimuth - 180) < 2, `${name}: בצהרי השמש אזימוט ≈ 180°`);
}
const sp = SIM.sunPosition(new Date('2026-06-21T00:00:00Z'), LAT, LON); const de = SIM.sunPosition(new Date('2026-06-21T10:00:00Z'), LAT, LON).declination;
ok(Math.abs(de - 23.44) < 0.05, `נטיית השמש ביום היפוך הקיץ ${de.toFixed(3)}°`);
ok(sp.elevation < 0, 'חצות: השמש מתחת לאופק');
ok(Math.abs(SIM.itmConvergence(LAT, LON) + 0.29) < 0.02, `התכנסות רשת ITM באשדוד ${SIM.itmConvergence(LAT, LON).toFixed(3)}°`);
// 2) רחפן בשדה פתוח (בלי בניינים)
const flat = { H: () => 0, near: () => [], edge: () => ({ d: 1e9 }), collide: (x, z) => ({ x, z, hit: false }), floor: () => 0 };
SIM.weather.windSpeed = 0; SIM.weather.gust = 1;
let q = SIM.newDrone(0, 0, 0, 0);
for (let i = 0; i < 600; i++) SIM.stepDrone(q, { x: 0, y: 0, up: i < 240, down: false }, 1 / 60, i / 60, flat);
ok(Math.abs(q.thrust / (SIM.DRONE.mass * 9.81) - 1) < 0.02 && Math.abs(q.vy) < 0.05, `ריחוף: דחף ${(q.thrust / (SIM.DRONE.mass * 9.81)).toFixed(3)}g, גובה ${q.y.toFixed(1)} מ'`);
// מהירות מרבית ב-ATTI (זווית 30°, גרר ריבועי): v = sqrt(2·m·g·tanθ / (ρ·CdA))
q.gps = false; for (let i = 0; i < 1800; i++) SIM.stepDrone(q, { x: 0, y: 1 }, 1 / 60, 10 + i / 60, flat);
const P = SIM.DRONE, Th = P.mass * 9.81 / Math.cos(P.maxTilt), kr = P.cRotor * Th / (P.mass * 9.81), A2 = 0.5 * SIM.airDensity(q.y).rho * P.cdaH, F = P.mass * 9.81 * Math.tan(P.maxTilt);
const vth = (-kr + Math.sqrt(kr * kr + 4 * A2 * F)) / (2 * A2), vh = Math.hypot(q.vx, q.vz);   // ½ρCdA·v² + k·v = m·g·tanθ
ok(Math.abs(vh - vth) / vth < 0.05, `מהירות סופית ATTI ${vh.toFixed(2)} מ'/ש' (תאורטי ${vth.toFixed(2)})`);
// סחיפה ב-ATTI עם רוח 8 מ'/ש' ממערב, מקל במרכז → הרחפן נע מזרחה במהירות ≈ הרוח המקומית
SIM.weather.windSpeed = 8; SIM.weather.windFrom = 270; q = SIM.newDrone(0, 40, 0, 0); q.landed = false; q.gps = false;
for (let i = 0; i < 3600; i++) SIM.stepDrone(q, { x: 0, y: 0 }, 1 / 60, 50 + i / 60, flat);
const w = SIM.windAt(q.x, q.y, q.z, 110, flat);
ok(q.vx > 0 && Math.abs(q.vx - w.x) < 1.0, `ATTI ברוח: סחיפה מזרחה ${q.vx.toFixed(2)} מ'/ש' (רוח מקומית ${w.x.toFixed(2)} ±משבים)`);
// GPS ברוח: מחזיק מיקום (סחיפה קטנה)
q = SIM.newDrone(0, 40, 0, 0); q.landed = false; q.gps = true; for (let i = 0; i < 1800; i++) SIM.stepDrone(q, { x: 0, y: 0 }, 1 / 60, 50 + i / 60, flat);
ok(Math.hypot(q.vx, q.vz) < 1.0, `GPS ברוח: מהירות קרקע ${Math.hypot(q.vx, q.vz).toFixed(2)} מ'/ש', הטיה ${(q.pitch * 57.3).toFixed(1)}°/${(q.roll * 57.3).toFixed(1)}°`);
// 3) דיוק גאומטרי של הדחף ומגבלת הטיה כוללת (אלכסון לא נותן מהירות √2)
let worstN = 0; for (let p = -0.8; p <= 0.8; p += 0.1) for (let r = -0.8; r <= 0.8; r += 0.1) { const u = SIM.tiltUp(p, r); worstN = Math.max(worstN, Math.abs(Math.hypot(u.f, u.r, u.y) - 1)); }
ok(worstN < 1e-12, `וקטור הדחף הוא וקטור יחידה (סטייה מרבית ${worstN.toExponential(1)})`);
SIM.weather.windSpeed = 0; SIM.weather.gust = 1;
const fly = (gps, sx, sy) => { const d = SIM.newDrone(0, 50, 0, 0.3); d.landed = false; d.gps = gps; let mt = 0;
  for (let i = 0; i < 2400; i++) { SIM.stepDrone(d, { x: sx, y: sy }, 1 / 60, i / 60, flat); mt = Math.max(mt, Math.acos(Math.cos(d.pitch) * Math.cos(d.roll))); }
  return { v: Math.hypot(d.vx, d.vz), tilt: mt / D2R_, alt: d.y }; };
const D2R_ = Math.PI / 180, aS = fly(false, 0, 1), aD = fly(false, 1, 1), gD = fly(true, 1, 1);
ok(Math.abs(aD.v - aS.v) / aS.v < 0.01 && aD.tilt <= P.maxTilt / D2R_ + 0.05, `ATTI באלכסון: ${aD.v.toFixed(2)} מ'/ש' = ישר ${aS.v.toFixed(2)}, הטיה כוללת ${aD.tilt.toFixed(1)}° ≤ ${(P.maxTilt / D2R_).toFixed(0)}° (היה 24.0 מ'/ש' ו-47.9°)`);
ok(gD.v <= P.vMaxGPS + 0.1 && gD.tilt <= P.maxTilt / D2R_ + 0.05 && Math.abs(gD.alt - 50) < 0.2, `GPS באלכסון: ${gD.v.toFixed(2)} ≤ ${P.vMaxGPS} מ'/ש', הטיה ${gD.tilt.toFixed(1)}°, גובה נשמר ${gD.alt.toFixed(1)} מ' (היה 19.3 מ'/ש')`);
// חוזה: העותקים בעולם המאוחד ובתצוגה המקדימה זהים למקור
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '../js/sim.js'), 'utf8');
for (const c of ['../../integration/world/js/sim.js', '../../preview/world/js/sim.js']) { const f = path.join(__dirname, c); if (fs.existsSync(f)) ok(fs.readFileSync(f, 'utf8') === src, `העותק ${c.replace('../../', '')} זהה ל-game/js/sim.js`); }
for (const c of ['../../integration/world/js/itm.js', '../../preview/world/js/itm.js']) { const f = path.join(__dirname, c); if (fs.existsSync(f)) ok(fs.readFileSync(f, 'utf8') === fs.readFileSync(path.join(__dirname, '../js/itm.js'), 'utf8'), `העותק ${c.replace('../../', '')} זהה ל-game/js/itm.js`); }
// 4) שעות שמש בחזית: בלי שכנים, מול נוסחת אורך היום, ומול קיר אינסופי (חישוב אנליטי נפרד)
{ const none = () => [], base = { lat: LAT, lon: LON, gamma: SIM.itmConvergence(LAT, LON), near: none, x: 0, y: 1.5, z: 0, step: 2 };
  const dl = (decl) => { const f = LAT * Math.PI / 180, d = decl * Math.PI / 180, H0 = Math.acos((Math.sin(-0.833 * Math.PI / 180) - Math.sin(f) * Math.sin(d)) / (Math.cos(f) * Math.cos(d))); return 2 * H0 * 180 / Math.PI / 15; };
  const W12 = SIM.sunHours({ ...base, day: '2026-12-21' }), S12 = SIM.sunHours({ ...base, day: '2026-12-21', nx: 0, nz: 1 }), N12 = SIM.sunHours({ ...base, day: '2026-12-21', nx: 0, nz: -1 });
  const S6 = SIM.sunHours({ ...base, day: '2026-06-21', nx: 0, nz: 1 }), N6 = SIM.sunHours({ ...base, day: '2026-06-21', nx: 0, nz: -1 }), D6 = SIM.sunHours({ ...base, day: '2026-06-21' });
  ok(Math.abs(W12.dayHours - dl(-23.44)) < 0.08 && Math.abs(D6.dayHours - dl(23.44)) < 0.08, `אורך יום באשדוד: 21.12 ${W12.dayHours.toFixed(2)} ש' (נוסחה ${dl(-23.44).toFixed(2)}), 21.6 ${D6.dayHours.toFixed(2)} ש' (נוסחה ${dl(23.44).toFixed(2)})`);
  ok(Math.abs(S12.hours - W12.dayHours) < 0.05 && N12.hours === 0, `21.12 בלי שכנים: חזית דרום ${S12.hours.toFixed(2)} ש' (כל היום), צפון ${N12.hours} ש'`);
  ok(N6.hours > 1 && Math.abs(S6.hours + N6.hours - D6.dayHours) < 0.1, `21.6 בלי שכנים: דרום ${S6.hours.toFixed(2)} + צפון ${N6.hours.toFixed(2)} = יום ${D6.dayHours.toFixed(2)} ש'`);
  // קיר ארוך (4 ק"מ) בגובה 9 מ', 15 מ' מדרום לנקודה. מוסתר אם 1.5 + (D/dz)·tanEl < 9 – נספר כאן בנפרד
  const Dw = 15, Hw = 9, wall = { id: 'wall', p: new Float32Array([-2000, Dw, 2000, Dw, 2000, Dw + 10, -2000, Dw + 10]), n: 4, top: Hw, sigma: 3, minx: -2000, maxx: 2000, minz: Dw, maxz: Dw + 10 };
  const near1 = () => [wall], day = '2026-12-21', got = SIM.sunHours({ ...base, near: near1, day, nx: 0, nz: 1 });
  let lit = 0; const off = SIM.israelOffsetMin(new Date(Date.UTC(2026, 11, 21, 12))), t0 = Date.UTC(2026, 11, 21) - off * 60000;
  for (let m = 1; m < 1440; m += 2) { const sp = SIM.sunPosition(new Date(t0 + m * 60000), LAT, LON); if (sp.elevation <= 0) continue; const v = SIM.sunVector(sp, base.gamma), hl = Math.hypot(v.x, v.z);
    if (v.z / hl <= 0) continue; const t = Dw / (v.z / hl), xw = t * v.x / hl; if (Math.abs(xw) > 2000 || 1.5 + t * v.y / hl >= Hw) lit++; }
  ok(Math.abs(got.hours - lit * 2 / 60) < 0.05 && got.lo <= got.hours && got.hours <= got.hi && got.hi - got.lo > 0.1, `קיר 9±3 מ' במרחק 15 מ' דרומה, 21.12: ${got.hours.toFixed(2)} ש' (אנליטי ${(lit * 2 / 60).toFixed(2)}), טווח ${got.lo.toFixed(2)}–${got.hi.toFixed(2)}`);
  // זמני מעבר מדויקים: עיר סינתטית (60 קופסאות, זרע קבוע) מול ספירה ישירה כל 3 ש' (ייחוס בלתי תלוי באלגוריתם; שגיאת הייחוס ≤1.5 ש' למעבר).
  // לפני (ספירת דגימות כל 5 דק'): שגיאה עד 450 ש' (7.5 דק'); הבדיקה נכשלת על הקוד הישן.
  { let sd = 12345; const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648, city = [];
    for (let i = 0; i < 60; i++) { const cx = (rnd() - 0.5) * 300, cz = (rnd() - 0.5) * 300, w = 12 + rnd() * 18, d = 12 + rnd() * 18, top = 6 + rnd() * 54; if (Math.hypot(cx, cz) < 25) continue;
      city.push({ id: 'c' + i, p: new Float32Array([cx - w / 2, cz - d / 2, cx + w / 2, cz - d / 2, cx + w / 2, cz + d / 2, cx - w / 2, cz + d / 2]), n: 4, top, sigma: 3 + rnd() * 5, minx: cx - w / 2, maxx: cx + w / 2, minz: cz - d / 2, maxz: cz + d / 2 }); }
    const brute = (o, day) => { const [Y, M, D] = day.split('-').map(Number), off = SIM.israelOffsetMin(new Date(Date.UTC(Y, M - 1, D, 12))), t0 = Date.UTC(Y, M - 1, D) - off * 60000, dt = 0.05, c = [0, 0, 0, 0];
      for (let m = dt / 2; m < 1440; m += dt) { const sp = SIM.sunPosition(new Date(t0 + m * 60000), LAT, LON); if (sp.elevation <= 0) continue; c[0]++;
        const v = SIM.sunVector(sp, base.gamma), hl = Math.hypot(v.x, v.z), dx = v.x / hl, dz = v.z / hl, tn = v.y / hl; if (o.nx !== undefined && dx * o.nx + dz * o.nz <= 0) continue;
        let yMin = Infinity, lim = [Infinity, Infinity, Infinity]; for (const b of city) { const t = SIM.rayPolyEntry(b.p, b.n, o.x, o.z, dx, dz); if (t === Infinity) continue; const yr = o.y + t * tn;
          if (yr < b.top - b.sigma) lim[0] = 0; if (yr < b.top) lim[1] = 0; if (yr < b.top + b.sigma) lim[2] = 0; }
        for (let j = 0; j < 3; j++) if (lim[j]) c[j + 1]++; }
      return { dayHours: c[0] * dt / 60, hi: c[1] * dt / 60, hours: c[2] * dt / 60, lo: c[3] * dt / 60 }; };
    const P6 = [{ x: 20, z: 0, y: 1.5, nx: -1, nz: 0 }, { x: 7.5, z: -12.99, y: 1.5 }, { x: 0, z: 20, y: 11.5, nx: 0, nz: -1 }, { x: -15, z: 0, y: 1.5 }, { x: -17.3, z: -10, y: 21.5, nx: 0.866, nz: 0.5 }, { x: 0, z: -15, y: 1.5 }];
    let worst = 0, wOld = 0;
    for (const day of ['2026-12-21', '2026-06-21']) for (const q of P6) { const r = brute(q, day), g = SIM.sunHours({ ...base, ...q, near: () => city, day, step: 5 });
      for (const k of ['hours', 'lo', 'hi', 'dayHours']) worst = Math.max(worst, Math.abs(g[k] - r[k]) * 3600); }
    ok(worst < 15, `שעות שמש בעיר סינתטית (6 נקודות × 2 ימים, 4 מדדים) מול ספירה ישירה כל 3 ש': שגיאה מרבית ${worst.toFixed(1)} ש' (סף 15 ש'; קודם עד 450 ש')`); }
  // חזיתות של קופסה: נורמלים החוצה ובכיוון הנכון
  const box = { p: new Float32Array([0, 0, 20, 0, 20, 10, 0, 10]), n: 4 }, fp = SIM.facadePoints(box);
  ok(fp['דרום'] && fp['דרום'].nz > 0.99 && fp['דרום'].z > 10 && fp['צפון'].nz < -0.99 && fp['צפון'].z < 0 && fp['מזרח'].nx > 0.99 && fp['מערב'].nx < -0.99, 'נקודות חזית: 4 כיוונים, נורמלים החוצה'); }
// 5) זריחה ושקיעה באשדוד מול NREL SPA (pvlib, 23.11.2026): 06:16:34 / 16:38:45
{ const r = SIM.sunRiseSet('2026-11-23', LAT, LON), ref = [6 * 60 + 16 + 34 / 60, 16 * 60 + 38 + 45 / 60];
  ok(Math.abs(r.rise - ref[0]) < 1 && Math.abs(r.set - ref[1]) < 1, `זריחה ${(r.rise / 60 | 0)}:${(r.rise % 60).toFixed(1)} (SPA 6:16.6), שקיעה ${(r.set / 60 | 0)}:${(r.set % 60).toFixed(1)} (SPA 16:38.8) – פחות מדקה`); }
// פרופיל רוח: חזק יותר בגובה
SIM.weather.windSpeed = 8; SIM.weather.gust = 1.5;
const a = SIM.windAt(0, 2, 0, 0, flat).speed, b = SIM.windAt(0, 60, 0, 0, flat).speed; ok(b > a, `רוח ב-60 מ' (${b.toFixed(1)}) > ב-2 מ' (${a.toFixed(1)})`);
// פרופיל רוח ממוצע: זהה למודול הקנוני physics/src/wind.js (חוק לוגריתמי, גובה ערבוב 60 מ' – Wieringa 1986, d=0.7H/z0=0.1H – Grimmond & Oke 1999, חופה – Macdonald 2000)
(async () => {
  const { createWind } = await import('../../physics/src/wind.js');
  let maxRel = 0, under = true, eq60 = 0;
  for (const H of [0, 6, 12, 20, 35, 60, 100]) {
    const C = createWind(H ? { speed10: 7, meanHeight: H, gusts: false } : { speed10: 7, z0: 0.03, d: 0, gusts: false });   // H=0: שטח פתוח (ברירת המחדל הקנונית בלי גבהים היא עיר z0=1)
    for (let z = 0.5; z <= 150; z += 0.5) { const g = SIM.meanWind(7, z, H), c = C.meanSpeed(z); maxRel = Math.max(maxRel, Math.abs(g - c) / Math.max(c, 0.05));
      if (H > 0 && z < Math.max(60, 2 * H) && g > SIM.meanWind(7, z, 0) + 1e-9) under = false; }
    if (H > 0) { const zb = Math.max(60, 2 * H); eq60 = Math.max(eq60, Math.abs(SIM.meanWind(7, zb, H) - SIM.meanWind(7, zb, 0))); }   // גובה ערבוב ≥ 2H
  }
  ok(maxRel < 1e-9, `פרופיל רוח במשחק = המודול הקנוני (סטייה יחסית מרבית ${maxRel.toExponential(1)}, 6 גובהי עיר × 300 גבהים)`);
  ok(under && eq60 < 1e-9, `עיר מאטה את הרוח: מתחת ל-60 מ' רוח עירונית ≤ שטח פתוח, ובגובה הערבוב שוות (הפרש ${eq60.toExponential(1)})`);
  ok(Math.abs(SIM.meanWind(7, 10, 0) - 7) < 1e-9, `שטח פתוח ב-10 מ' = רוח התחנה (${SIM.meanWind(7, 10, 0).toFixed(3)})`);
  // בשכונה של בניינים בגובה 20 מ' (שני בלוקים 20×20 מ' במרחק 30 מ'), בלי משבים: windAt בגגות = meanWind
  const sq = (cx, cz, h) => ({ top: h, base: 0, p: [cx - 10, cz - 10, cx + 10, cz - 10, cx + 10, cz + 10, cx - 10, cz + 10], n: 4, cx, cz, minx: cx - 10, maxx: cx + 10, minz: cz - 10, maxz: cz + 10 });
  const bs = [sq(30, 0, 20), sq(-30, 0, 20)], town = { H: () => 0, near: () => bs, edge: (b, x, z) => ({ d: 20, px: x + 20, pz: z }) };
  SIM.weather.windSpeed = 6; SIM.weather.gust = 1; const o30 = SIM.windAt(0, 30, 0, 0, town), r30 = Math.hypot(o30.x, o30.z);   // אופקי (מעל הגגות יש רכיב אנכי קטן)
  ok(Math.abs(r30 - SIM.meanWind(6, 30, 20)) < 1e-9 && r30 < 6.91 * 0.8, `שכונה 20 מ', רוח 6 מ'/ש': ב-30 מ' ${r30.toFixed(2)} מ'/ש' (היה 6.91 – העיר הגבירה רוח במקום להאט)`);
  // משבים = דריידן (MIL-F-8785C). (1) ממוצע וקטור הרוח לאורך הזרימה = הרוח הממוצעת (המהירות הסקלרית גדולה ממנה – נכון פיזיקלית)
  { const open = { H: () => 0, near: () => [] }; SIM.weather.windSpeed = 6; SIM.weather.windFrom = 270;
    for (const G of [1.5, 2.5]) { SIM.weather.gust = G; let s = 0, sp = 0, N = 0;
      for (let k = 0; k < 400; k++) for (let t = 0; t < 600; t += 3.7) { const o = SIM.windAt(k * 173.1, 10, k * 91.7, t + k * 1000, open); s += o.x / 6; sp += o.speed / 6; N++; }
      ok(Math.abs(s / N - 1) < 0.02 && sp / N >= s / N, `משבים G=${G}: ממוצע רכיב הרוח לאורך הזרימה / רוח ממוצעת = ${(s / N).toFixed(4)} (יעד 1 ±2%); מהירות סקלרית ${(sp / N).toFixed(3)}`); } }
  // (2) זהות לנוסחאות הקנוניות של דריידן
  { const { drydenParams: dp } = await import('../../physics/src/wind.js'); let mx = 0;
    for (const h of [1, 3, 10, 30, 100, 400]) for (const W of [2, 7, 15]) { const a = SIM.drydenParams(h, W), b = dp(h, W); for (const k in b) mx = Math.max(mx, Math.abs(a[k] - b[k])); }
    ok(mx < 1e-12, `דריידן במשחק = המודול הקנוני (σ ו-L, 18 צירופים, סטייה ${mx.toExponential(1)})`); }
  // (3) שונות ופונקציית מתאם לאורך הרוח מול דריידן: Ru(L)=e⁻¹, Rv(L)=½e⁻¹, Rw(L)=½e⁻¹ (8785C)
  { const u10 = 6, h = 10, sc = 1, p = SIM.drydenParams(h, SIM.W20(u10)), o1 = {}, o2 = {};
    let ss = [0, 0, 0], cr = [0, 0, 0], N = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 60000; n++) { const xi = rnd() * 40000, eta = rnd() * 4000, t = rnd() * 3000;
      SIM.gustAt(xi, eta, h, h, t, u10, sc, o1);
      const g = [o1.u, o1.v, o1.w]; for (let c = 0; c < 3; c++) ss[c] += g[c] * g[c];
      const L = [p.Lu, p.Lv, p.Lw];
      for (let c = 0; c < 3; c++) { SIM.gustAt(xi + L[c], eta, h, h, t, u10, sc, o2); cr[c] += g[c] * [o2.u, o2.v, o2.w][c]; }
      N++; }
    const sd = ss.map(v => Math.sqrt(v / N)), ref = [p.sigmaU, p.sigmaV, p.sigmaW], R = cr.map((v, c) => v / ss[c]), Rref = [Math.exp(-1), 0.5 * Math.exp(-1), 0.5 * Math.exp(-1)];
    const eS = Math.max(...sd.map((v, c) => Math.abs(v / ref[c] - 1))), eR = Math.max(...R.map((v, c) => Math.abs(v - Rref[c])));
    ok(eS < 0.04, `משבים ב-10 מ', רוח 6: σu,σv,σw = ${sd.map(v => v.toFixed(3)).join(', ')} מול דריידן ${ref.map(v => v.toFixed(3)).join(', ')} (סטייה ${(eS * 100).toFixed(1)}%, סף 4%)`);
    ok(eR < 0.05, `מתאם במרחק L: u ${R[0].toFixed(3)}/${Rref[0].toFixed(3)}, v ${R[1].toFixed(3)}/${Rref[1].toFixed(3)}, w ${R[2].toFixed(3)}/${Rref[2].toFixed(3)} (סף ±0.05)`); }
  // (4) עוצמה מיחס המשב: G=1 → 0; G=1.5 בשטח פתוח → משב שיא 3 ש' ב-10 דק' ≈ G (בדיקת עקביות, g=3 מקורב)
  { SIM.weather.gust = 1; const o = SIM.windAt(0, 10, 0, 3, { H: () => 0, near: () => [] });
    ok(o.gu === 0 && o.gv === 0 && o.gw === 0, 'G=1 → בלי משבים (רוח ממוצעת בלבד)');
    const u10 = 6, sc = SIM.turbScale(1.5, u10), ob = {}; let gsum = 0, W = 0;
    for (let k = 0; k < 60; k++) { const buf = []; for (let t = 0; t < 600; t += 0.25) { SIM.gustAt(k * 5000, k * 300, 10, 10, t, u10, sc, ob); buf.push(u10 + ob.u); }
      let mx = 0, acc = 0; for (let i = 0; i < buf.length; i++) { acc += buf[i]; if (i >= 12) acc -= buf[i - 12]; if (i >= 11) mx = Math.max(mx, acc / 12); }
      gsum += mx / (buf.reduce((a, b) => a + b, 0) / buf.length); W++; }
    const Gm = gsum / W; ok(Math.abs(Gm - 1.5) < 0.15, `G=1.5 (s=${sc.toFixed(2)}): יחס משב 3 ש' / ממוצע 10 דק' בסימולציה ${Gm.toFixed(2)} (60 חלונות, סף ±0.15)`); }
  // קיר אטום: רכיב הרוח הניצב לקיר → 0 על פני הקיר (תנאי אי־חדירה u·n=0; גם המשבים – "חסימה", Hunt & Graham 1978, JFM 84:209).
  // קיר צפוני (בניין 20×20×30 מ'), רוח מ-200° (בעיקר אל הקיר, מעט לאורכו). מודדים מול אותה נקודה במרחק 20 מ' (מחוץ לשכבת הקיר).
  { const bw = { top: 30, base: 0, p: [-10, -35, 10, -35, 10, -15, -10, -15], n: 4, cx: 0, cz: -25, minx: -10, maxx: 10, minz: -35, maxz: -15 };
    const wallW = { H: () => 0, near: () => [bw], edge: (b, x, z) => ({ d: z - (-15), px: x, pz: -15 }) };   // נורמל מהקיר אל הנקודה = +z
    const sv = Object.assign({}, SIM.weather); Object.assign(SIM.weather, { windSpeed: 6, windFrom: 200, gust: 1 });
    const vn = (d, t) => SIM.windAt(0, 5, -15 + d, t || 0, wallW).z, vt = (d) => SIM.windAt(0, 5, -15 + d, 0, wallW).x;
    const lf = (d) => SIM.windAt(0, 5, -15 + d, 0, wallW).lee, free = vn(20) / lf(20), at = vn(0.35), mid = vn(7) / lf(7);   // ÷ מקדם H3 (חזית הרוח) – כאן נבדקת שכבת הקיר לבדה
    ok(free < -0.5 && Math.abs(at) < 0.05 * Math.abs(free) && Math.abs(mid / free - 0.5) < 0.05 && Math.abs(vt(0.35)) > Math.abs(vt(20)),
      `קיר אטום: רוח ניצבת לקיר ${Math.abs(free).toFixed(2)} מ'/ש' ב-20 מ' → ${Math.abs(at).toFixed(3)} ב-0.35 מ' (סף 5%; היה 36% – הרוח "נכנסה" לקיר), ${Math.abs(mid).toFixed(2)} ב-7 מ'; לאורך הקיר ${Math.abs(vt(0.35)).toFixed(2)} (מתועלת)`);
    SIM.weather.gust = 1.5; let mx = 0, mf = 0; for (let t = 0; t < 300; t += 0.7) { mx = Math.max(mx, Math.abs(vn(0.35, t))); mf = Math.max(mf, Math.abs(vn(20, t))); }
    ok(mx < 0.05 * mf, `קיר אטום עם משבים (G=1.5): שיא הרכיב הניצב ב-0.35 מ' ${mx.toFixed(3)} מול ${mf.toFixed(2)} ב-20 מ' (סף 5%)`);
    Object.assign(SIM.weather, sv); }
  // צל רוח מאחורי בניין (H2, ASHRAE/Wilson 1979): המשחק = המודול הקנוני physics/src/wind.js, גם בקופסה מסובבת
  { const { createWind: cw } = await import('../../physics/src/wind.js');
    const box = (x, z, sx, sz, h, rot) => { const c = Math.cos(rot), s = Math.sin(rot), p = [];
      for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = a * sx / 2, lz = d * sz / 2; p.push(x + lx * c - lz * s, z + lx * s + lz * c); }
      const xs = p.filter((_, i) => i % 2 === 0), zs = p.filter((_, i) => i % 2 === 1);
      return { top: h, base: 0, p, n: 4, cx: x, cz: z, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) }; };
    let mx = 0, nLee = 0;
    for (const [sx, sz, h, rot, from] of [[40, 20, 30, 0, 270], [20, 60, 12, 0.5, 250], [30, 30, 80, 1.1, 300]]) {
      const C = cw({ speed10: 6, fromDeg: from, gusts: false, buildings: [{ x: 0, z: 0, sx, sz, h, rot }] }), fa = ((from + 180) % 360) * D2R_, gb = box(0, 0, sx, sz, h, rot);
      for (let x = -200; x <= 200; x += 7) for (let z = -200; z <= 200; z += 7) for (const y of [1.5, 0.5 * h, 0.95 * h]) {
        const o = C.at(x, y, z), f = o.mean / C.meanSpeed(y);
        if (o.zone !== 'lee-cavity' && o.zone !== 'lee-wake') continue; nLee++;
        mx = Math.max(mx, Math.abs(SIM.leeFactor(x, y, z, gb, fa) - f)); } }
    ok(nLee > 500 && mx < 1e-9, `צל רוח (H2) במשחק = המודול הקנוני: ${nLee} נקודות בצל של 3 בניינים (אחד מסובב), סטייה מרבית ${mx.toExponential(1)}`);
    // אורך חלל ההיפוך מול מדידה: קובייה h=20 מ' (R=h), רוח מערבית, 2 מ' מעל הקרקע בציר – עד איפה החלל (במשחק ובמודול) מול 1.4h הנמדד
    { const ref = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../physics/test/wind_cube_reattachment.json'), 'utf8'));
      const h = 20, cube = box(0, 0, h, h, h, 0), C = cw({ speed10: 6, fromDeg: 270, gusts: false, buildings: [{ x: 0, z: 0, sx: h, sz: h, h, rot: 0 }] });
      let xg = 0, xm = 0; const O = {};
      for (let s = 0.005; s < 4; s += 0.005) { const x = h / 2 + s * h; O.cav = false; SIM.leeFactor(x, 2, 0, cube, 90 * D2R_, O);
        if (O.cav) xg = s; if (C.at(x, 2, 0).zone === 'lee-cavity') xm = s; }
      const e = Math.abs(xg - ref.xr_from_rear_face_over_h);
      ok(Math.abs(SIM.ashraeR(h, h) - h) < 1e-9 && Math.abs(xg - xm) < 0.011 && e <= ref.tolerance_over_h,
        `חלל ההיפוך מאחורי קובייה מול מדידה (Hearst ואח' 2016, JFM 804): במשחק ${xg.toFixed(2)}h, במודול ${xm.toFixed(2)}h, נמדד ${ref.xr_from_rear_face_over_h}h – שגיאה ${e.toFixed(2)}h (סף ${ref.tolerance_over_h}h; ASHRAE 1.0h → שגיאה 0.40h)`); }
    // windAt: 20 מ' מאחורי בניין 40×20×30 (R=${'≈'}33 מ' → בתוך חלל ההיפוך), מחוץ לשכבת הקיר (14 מ') → 0.15 מהרוח בלי הבניין
    const bw = box(0, 0, 20, 40, 30, 0), sv = Object.assign({}, SIM.weather); Object.assign(SIM.weather, { windSpeed: 6, windFrom: 270, gust: 1 });
    const edge = (b, x, z) => ({ d: Math.max(0, x - 10), px: 10, pz: z });
    const withB = SIM.windAt(30, 5, 0, 0, { H: () => 0, near: () => [bw], edge }), upW = SIM.windAt(-30, 5, 0, 0, { H: () => 0, near: () => [bw], edge: (b, x, z) => ({ d: 20, px: -10, pz: z }) });
    const ref = SIM.meanWind(6, 5, 30), r = withB.mean / ref, R = SIM.ashraeR(30, 40);
    ok(Math.abs(r - 0.15) < 1e-9 && upW.lee === 1 && Math.abs(withB.lee - 0.15) < 1e-12, `רוח מערבית 6 מ'/ש', 5 מ' מעל הקרקע, 20 מ' מאחורי בניין 30 מ' (R=${R.toFixed(1)} מ'): ${withB.mean.toFixed(2)} מ'/ש' = ×${r.toFixed(2)} (חלל היפוך); לפני הבניין ×${upW.lee}`);
    Object.assign(SIM.weather, sv); }
  // תיעול ברחוב (H5, Oke 1988): המשחק = המודול הקנוני physics/src/wind.js (שני קירות, ציר הרחוב, צל רוח), גם ברחוב מסובב
  { const { createWind: cw } = await import('../../physics/src/wind.js');
    const box = (x, z, sx, sz, h, rot) => { const c = Math.cos(rot), s = Math.sin(rot), p = [];
      for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = a * sx / 2, lz = d * sz / 2; p.push(x + lx * c - lz * s, z + lx * s + lz * c); }
      const xs = p.filter((_, i) => i % 2 === 0), zs = p.filter((_, i) => i % 2 === 1);
      return { top: h, base: 0, p, n: 4, cx: x, cz: z, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) }; };
    const inPoly = (b, x, z) => { let c = false; for (let i = 0, j = b.n - 1; i < b.n; j = i++) { const xi = b.p[i * 2], zi = b.p[i * 2 + 1], xj = b.p[j * 2], zj = b.p[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    let mxF = 0, mxD = 0, nCan = 0, nAll = 0;
    // [בניינים (x,z,sx,sz,h) לאורך ציר מסובב ב-rot], כיווני רוח
    for (const [rot, bs, froms] of [[0, [[0, -30, 120, 20, 30], [0, 25, 120, 30, 18]], [270, 250, 300, 0]], [0.6, [[0, -22, 90, 16, 40], [10, 20, 70, 24, 25], [-80, 0, 20, 20, 12]], [235, 270, 215]]]) {
      const c = Math.cos(rot), s = Math.sin(rot), B = bs.map(([x, z, sx, sz, h]) => ({ x: x * c - z * s, z: x * s + z * c, sx, sz, h, rot }));
      const G = B.map(b => box(b.x, b.z, b.sx, b.sz, b.h, rot));
      for (const from of froms) {
        const C = cw({ speed10: 6, fromDeg: from, gusts: false, buildings: B }), fa = ((from + 180) % 360) * D2R_;
        for (let x = -119.5; x <= 120; x += 6) for (let z = -59.7; z <= 60; z += 3) for (const y of [2, 10, 22]) {   // לא על פני הקירות עצמם (s=0 – גבול)
          if (G.some(b => inPoly(b, x, z))) continue;
          const o = C.at(x, y, z); if (!['free', 'lee-wake', 'lee-cavity', 'canyon-channel'].includes(o.zone)) continue;
          let lee = 1, cav = false; const L = {}; for (const b of G) { L.cav = false; const k = SIM.leeFactor(x, y, z, b, fa, L); if (k < lee) { lee = k; cav = L.cav; } }
          const cn = cav ? null : SIM.canyonAt(x, y, z, fa, G, 0), f = lee * (cn ? cn.f : 1), f0 = o.mean / C.meanSpeed(y);
          nAll++; if (o.zone === 'canyon-channel') nCan++;
          if ((o.zone === 'canyon-channel') !== !!cn) { mxF = 9; continue; }
          mxF = Math.max(mxF, Math.abs(f - f0));
          if (cn) { const l = Math.hypot(o.x, o.z); mxD = Math.max(mxD, Math.hypot(cn.x - o.x / l, cn.z - o.z / l)); } } } }
    ok(nCan > 300 && mxF < 1e-9 && mxD < 1e-9, `תיעול ברחוב (H5) במשחק = המודול הקנוני: ${nCan} נקודות מתועלות מתוך ${nAll} (2 רחובות, אחד מסובב, 7 כיווני רוח), סטייה במהירות ${mxF.toExponential(1)}, בכיוון ${mxD.toExponential(1)}`);
    // windAt: רחוב ברוחב 30 מ' בין שני בניינים 30 מ', רוח 6 מ'/ש' לאורך הרחוב; באמצע (15 מ' מכל קיר – מחוץ לשכבת הקיר) ×1.3, ו-2 מ' מהקיר לא ×1.3×1.26
    const bA = box(0, -25, 200, 20, 30, 0), bB = box(0, 25, 200, 20, 30, 0);
    const edge = (b, x, z) => { const zf = b.cz < 0 ? -15 : 15; return { d: Math.abs(z - zf), px: x, pz: zf }; };
    const St = { H: () => 0, near: () => [bA, bB], edge }, sv = Object.assign({}, SIM.weather); Object.assign(SIM.weather, { windSpeed: 6, windFrom: 270, gust: 1 });
    const ref = SIM.meanWind(6, 5, 30), mid = SIM.windAt(0, 5, 0, 0, St), wall = SIM.windAt(0, 5, 13, 0, St);
    SIM.weather.windFrom = 240; const ob = SIM.windAt(0, 5, 0, 0, St), ang = Math.atan2(Math.abs(ob.z), ob.x) / D2R_;
    ok(Math.abs(mid.mean / ref - 1.3) < 1e-9 && Math.abs(wall.x / ref - 1.3) < 1e-6 && ang < 30 && ang > 5,
      `רחוב 30×30 מ', רוח 6 מ'/ש' לאורכו, 5 מ' מעל הכביש: ${(mid.mean).toFixed(2)} מ'/ש' = ×${(mid.mean / ref).toFixed(2)} (תיעול; היה ×1.00), 2 מ' מהקיר ×${(wall.x / ref).toFixed(2)} (לא ×${(1.3 * (1 + 0.3 * 12 / 14)).toFixed(2)}); רוח 30° מהציר מוסטת ל-${ang.toFixed(1)}°`);
    Object.assign(SIM.weather, sv); }
  // חזית הרוח (H3, ASHRAE/Wilson 1979): המשחק = המודול הקנוני physics/src/wind.js – מקדם המהירות והזרימה האנכית, גם בקופסה מסובבת ובשני בניינים
  { const { createWind: cw } = await import('../../physics/src/wind.js');
    const box = (x, z, sx, sz, h, rot) => { const c = Math.cos(rot), s = Math.sin(rot), p = [];
      for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = a * sx / 2, lz = d * sz / 2; p.push(x + lx * c - lz * s, z + lx * s + lz * c); }
      const xs = p.filter((_, i) => i % 2 === 0), zs = p.filter((_, i) => i % 2 === 1);
      return { top: h, base: 0, p, n: 4, cx: x, cz: z, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) }; };
    let mxF = 0, mxV = 0, nW = 0, nUp = 0, nDn = 0; const O = {};
    for (const [bs, from] of [[[[0, 0, 40, 20, 30, 0]], 270], [[[0, 0, 20, 60, 12, 0.5]], 250], [[[0, 0, 30, 30, 80, 1.1]], 300], [[[0, -40, 60, 20, 25, 0], [-60, 30, 20, 20, 40, 0.3]], 235]]) {
      const B = bs.map(([x, z, sx, sz, h, rot]) => ({ x, z, sx, sz, h, rot })), G = B.map(b => box(b.x, b.z, b.sx, b.sz, b.h, b.rot));
      const C = cw({ speed10: 6, fromDeg: from, gusts: false, buildings: B }), fa = ((from + 180) % 360) * D2R_;
      for (let x = -150; x <= 150; x += 2.5) for (let z = -150; z <= 150; z += 2.5) for (const y of [1.5, 8, 0.3 * B[0].h, 0.7 * B[0].h, 0.95 * B[0].h]) {
        const o = C.at(x, y, z); if (o.zone !== 'windward') continue; nW++;
        let f = 1, vy = 0; for (const b of G) { const k = SIM.leeFactor(x, y, z, b, fa); if (k < f) f = k; const kw = SIM.windwardFactor(x, y, z, b, fa, O); vy += O.vy; if (kw < f) f = kw; }
        const f0 = o.mean / C.meanSpeed(y), v0 = o.y / o.mean; if (v0 > 0) nUp++; else if (v0 < 0) nDn++;
        mxF = Math.max(mxF, Math.abs(f - f0)); mxV = Math.max(mxV, Math.abs(vy - v0)); } }
    ok(nW > 500 && nUp > 50 && nDn > 50 && mxF < 1e-9 && mxV < 1e-9, `חזית הרוח (H3) במשחק = המודול הקנוני: ${nW} נקודות מול חזיתות (4 מקרים, מסובבים, שני בניינים; ${nUp} בזרם עולה, ${nDn} בזרם יורד), סטייה במהירות ${mxF.toExponential(1)}, בזרימה האנכית ${mxV.toExponential(1)}`);
    // windAt: בניין 40 מ' רוחב × 30 מ' גובה, רוח מערבית 6 מ'/ש'; 3 מ' לפני החזית (מחוץ לחלל ההיפוך, בתוך שכבת הקיר)
    const bw = box(0, 0, 20, 40, 30, 0), sv = Object.assign({}, SIM.weather); Object.assign(SIM.weather, { windSpeed: 6, windFrom: 270, gust: 1 });
    const Wd = { H: () => 0, near: () => [bw], edge: (b, x, z) => ({ d: Math.max(0, -10 - x), px: -10, pz: z }) };
    const R = SIM.ashraeR(30, 40), lo = SIM.windAt(-13, 6, 0, 0, Wd), hi = SIM.windAt(-13, 25, 0, 0, Wd), far = SIM.windAt(-13 - R, 6, 0, 0, Wd);
    const prox = 1 - 3 / (0.5 * R), Ulo = SIM.meanWind(6, 6, 30) * (1 - 0.5 * prox), Uhi = SIM.meanWind(6, 25, 30) * (1 - 0.5 * prox);
    ok(Math.abs(lo.y - (-0.15 * prox * Ulo)) < 1e-9 && Math.abs(hi.y - 0.3 * prox * Uhi) < 1e-9 && lo.windward && far.y === 0 && !far.windward && lo.canyon === 1,
      `חזית רוח (R=${R.toFixed(1)} מ'), 3 מ' לפני בניין 30 מ', רוח 6 מ'/ש': ב-6 מ' זרם יורד ${lo.y.toFixed(2)} מ'/ש', ב-25 מ' זרם עולה +${hi.y.toFixed(2)} מ'/ש' (היה 0 בשניהם); מקדם מהירות ×${lo.lee.toFixed(2)}; ב-R מהחזית 0`);
    const g = SIM.windAt(-13, 1.5, 0, 0, Wd);
    ok(Math.abs(g.y / lo.y - (1.5 / 3) * (SIM.meanWind(6, 1.5, 30) / SIM.meanWind(6, 6, 30))) < 1e-9, `ליד הקרקע הזרם היורד דועך (×min(1,z/3)): ב-1.5 מ' ${g.y.toFixed(3)} מ'/ש' – אין זרימה דרך הקרקע (מקורב)`);
    Object.assign(SIM.weather, sv); }
  // גג (H4, ASHRAE/Wilson 1979): המשחק = המודול הקנוני physics/src/wind.js – בועת ההיפרדות ושכבת ההאצה מעל הגג, גם בקופסה מסובבת ובשני בניינים
  { const { createWind: cw } = await import('../../physics/src/wind.js');
    const box = (x, z, sx, sz, h, rot) => { const c = Math.cos(rot), s = Math.sin(rot), p = [];
      for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = a * sx / 2, lz = d * sz / 2; p.push(x + lx * c - lz * s, z + lx * s + lz * c); }
      const xs = p.filter((_, i) => i % 2 === 0), zs = p.filter((_, i) => i % 2 === 1);
      return { top: h, base: 0, p, n: 4, cx: x, cz: z, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) }; };
    let mxF = 0, nS = 0, nU = 0, nMis = 0; const O = {};
    for (const [bs, from] of [[[[0, 0, 40, 20, 30, 0]], 270], [[[0, 0, 20, 60, 12, 0.5]], 250], [[[0, 0, 30, 30, 80, 1.1]], 300], [[[0, -40, 60, 20, 25, 0], [-60, 30, 20, 20, 40, 0.3]], 235]]) {
      const B = bs.map(([x, z, sx, sz, h, rot]) => ({ x, z, sx, sz, h, rot })), G = B.map(b => box(b.x, b.z, b.sx, b.sz, b.h, b.rot));
      const C = cw({ speed10: 6, fromDeg: from, gusts: false, buildings: B }), fa = ((from + 180) % 360) * D2R_;
      for (let x = -100; x <= 100; x += 1.7) for (let z = -100; z <= 100; z += 1.7) for (const dy of [0.4, 1.5, 3, 6, 12, 25, 60]) for (const b0 of B) {
        const y = b0.h + dy, o = C.at(x, y, z);
        let f = 1, sep = 1, up = 1; for (const b of G) { const k = SIM.leeFactor(x, y, z, b, fa); if (k < f) f = k; const kw = SIM.windwardFactor(x, y, z, b, fa, O); if (kw < f) f = kw;
          const kr = SIM.roofFactor(x, y, z, b, fa, O); if (O.roof === 1) sep = Math.min(sep, kr); else if (O.roof === 2 && kr > up) up = kr; }
        const roof = sep < 1 || (up > 1 && f === 1); if (sep < 1) f = Math.min(f, sep); else if (roof) f = up;
        const isRoof = o.zone === 'roof-separation' || o.zone === 'roof-speedup';
        if (isRoof !== roof) { nMis++; continue; } if (!isRoof) continue;
        if (o.zone === 'roof-separation') nS++; else nU++;
        mxF = Math.max(mxF, Math.abs(f - o.mean / C.meanSpeed(y))); } }
    ok(nS > 300 && nU > 1000 && nMis === 0 && mxF < 1e-9, `גג (H4) במשחק = המודול הקנוני: ${nS} נקודות בבועת ההיפרדות, ${nU} בשכבת ההאצה (4 מקרים, מסובבים, שני בניינים), אזור שגוי ב-${nMis}, סטייה מרבית ${mxF.toExponential(1)}`);
    // אורך בועת הגג מול מדידה: קובייה h=20 מ' (R=h), רוח מערבית, 0.5 מ' מעל הגג בציר – עד איפה הבועה (במשחק ובמודול) מול x̃t הנמדד
    { const ref = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../physics/test/wind_cube_roof_attachment.json'), 'utf8'));
      const h = 20, cube = box(0, 0, h, h, h, 0), C = cw({ speed10: 6, fromDeg: 270, gusts: false, buildings: [{ x: 0, z: 0, sx: h, sz: h, h, rot: 0 }] });
      let xg = 0, xm = 0;
      for (let s = 0.0025; s < 1; s += 0.005) { const x = -h / 2 + s * h; SIM.roofFactor(x, h + 0.5, 0, cube, 90 * D2R_, O);
        if (O.roof === 1) xg = s; if (C.at(x, h + 0.5, 0).zone === 'roof-separation') xm = s; }
      const med = ref.median_from_leading_edge_over_h, e = Math.abs(xg - med), conv = ref.xt_from_centre_over_h.every((v, i) => Math.abs(v + 0.5 - ref.xt_from_leading_edge_over_h[i]) < 1e-9);
      ok(conv && Math.abs(xg - xm) < 0.011 && e <= ref.tolerance_over_h,
        `בועת הגג של קובייה מול מדידה (Hearst ואח' 2016, JFM 804, x̃t): במשחק ${xg.toFixed(2)}h משפת הגג הקדמית, במודול ${xm.toFixed(2)}h, נמדד ${med}h (חציון, ${Math.min(...ref.xt_from_leading_edge_over_h)}–${Math.max(...ref.xt_from_leading_edge_over_h)}h) – שגיאה ${e.toFixed(2)}h (סף ${ref.tolerance_over_h}h); גובה הבועה 0.22R לא נמדד (ASHRAE)`); }
    // windAt: בניין 20×40×30 מ' (R≈33 מ'), רוח מערבית 6 מ'/ש': 1 מ' מעל הגג, 5 מ' משפת הגג הפונה לרוח → ×0.3 (בועת היפרדות; היה ×1); 15 מ' מעל הגג → האצה
    const bw = box(0, 0, 20, 40, 30, 0), sv = Object.assign({}, SIM.weather); Object.assign(SIM.weather, { windSpeed: 6, windFrom: 270, gust: 1 });
    const Wd = { H: () => 0, near: () => [bw], edge: (b, x, z) => ({ d: 1e9, px: x, pz: z }) }, R = SIM.ashraeR(30, 40);
    const sepP = SIM.windAt(-5, 31, 0, 0, Wd), upP = SIM.windAt(-5, 45, 0, 0, Wd), kUp = 1 + 0.25 * Math.exp(-15 / (0.3 * R));
    const rS = sepP.mean / SIM.meanWind(6, 31, 30), rU = upP.mean / SIM.meanWind(6, 45, 30);
    ok(Math.abs(rS - 0.3) < 1e-9 && sepP.roof === 1 && Math.abs(rU - kUp) < 1e-9 && upP.roof === 2 && sepP.canyon === 1,
      `גג בניין 30 מ' (R=${R.toFixed(1)} מ'), רוח 6 מ'/ש': 1 מ' מעל הגג ליד השפה ${sepP.mean.toFixed(2)} מ'/ש' = ×${rS.toFixed(2)} (בועת היפרדות; היה ×1.00), 15 מ' מעל הגג ×${rU.toFixed(3)} (האצה)`);
    Object.assign(SIM.weather, sv); }
  // ים: חספוס צ'רנוק (Charnock 1955; Smith 1988) מול מקדם הגרר הנמדד של Smith 1980: CD10 = (0.61 + 0.063·U10)·10⁻³ (6–22 מ'/ש')
  { let worst = 0, rep = '';
    for (let U = 6; U <= 22; U += 2) { const us = SIM.seaUstar(U, 10), cd = (us / U) ** 2, ref = (0.61 + 0.063 * U) * 1e-3, e = Math.abs(cd - ref) / ref;
      if (e > worst) worst = e; if (U === 10) rep = `${(cd * 1e3).toFixed(2)}·10⁻³ מול ${(ref * 1e3).toFixed(2)}`;
      const back = us / 0.4 * Math.log(10 / SIM.seaZ0(us)); if (Math.abs(back - U) > 1e-9) worst = 9; }
    ok(worst < 0.15, `ים: מקדם גרר ב-10 מ'/ש' ${rep} (Smith 1980); סטייה מרבית ${(worst * 100).toFixed(1)}% ב-6–22 מ'/ש' (סף 15%), משוואה סתומה נפתרת עד 1e-9`); }
  { const { createWind: cw, seaZ0 } = await import('../../physics/src/wind.js'); let mx = 0;
    for (const u10 of [2, 6, 12, 20]) { const C = cw({ speed10: u10, sea: true, gusts: false }); for (let z = 0.5; z <= 150; z += 0.5) { const g = SIM.meanWind(u10, z, 0, true), c = C.meanSpeed(z); mx = Math.max(mx, Math.abs(g - c) / c); } }
    const s10 = SIM.meanWind(6, 10, 0, true), l10 = SIM.meanWind(6, 10, 0), s60 = SIM.meanWind(6, 60, 0, true), l60 = SIM.meanWind(6, 60, 0);
    ok(mx < 1e-9, `ים: פרופיל במשחק = המודול הקנוני (סטייה ${mx.toExponential(1)}, 4 רוחות × 300 גבהים)`);
    ok(s10 > l10 && Math.abs(s60 - l60) < 1e-9 && seaZ0(0.25) < 0.001, `ים: רוח תחנה 6 מ'/ש' → מעל הים ב-10 מ' ${s10.toFixed(2)} (יבשה ${l10.toFixed(2)}, z0 ים ≈ ${(seaZ0(0.25) * 1000).toFixed(2)} מ"מ מול 30 מ"מ), בגובה הערבוב שווה ${s60.toFixed(2)}`);
    SIM.weather.windSpeed = 6; SIM.weather.gust = 1; const seaW = { H: () => -5, near: () => [], isSea: () => true }, o = SIM.windAt(0, 10, 0, 0, seaW);
    ok(o.sea && Math.abs(Math.hypot(o.x, o.z) - s10) < 1e-9, `windAt מעל הים משתמש בפרופיל הימי (${Math.hypot(o.x, o.z).toFixed(2)} מ'/ש')`); }
  // משימה 1: מקור אחד – סקריפט הסנכרון מחזיר 0 הבדלים בין המקור לכל העותקים
  { const sc = require('../../integration/tools/sync-copies.js').run(true);
    ok(sc.diffs.length === 0, `איחוד העותקים: ${sc.pairs} עותקים, ${sc.diffs.length} הבדלים${sc.diffs.length ? ' (' + sc.diffs.join(', ') + ') – הריצו node integration/tools/sync-copies.js' : ''}`); }
  // שמש במשחק מול NREL SPA (Reda & Andreas 2008, 812 מיקומים) ומול המודול הקנוני physics/src/sun.js
  { const REF = require('../../physics/test/spa_reference.json'), C = await import('../../physics/src/sun.js'); let eg = 0, ec = 0, ea = 0;
    for (const q of REF.positions) { const g = SIM.sunPosition(new Date(q.ms), q.lat, q.lon, { refraction: false }), a = SIM.sunPosition(new Date(q.ms), q.lat, q.lon), c = C.sunPosition(q.ms, q.lat, q.lon);
      const dAz = Math.abs(((g.azimuth - q.azimuth) % 360 + 540) % 360 - 180);
      eg = Math.max(eg, Math.hypot(g.elevation - q.elevation, dAz * Math.cos(q.elevation * Math.PI / 180)));
      ec = Math.max(ec, Math.abs(a.elevation - c.elevation)); ea = Math.max(ea, Math.abs(((a.azimuth - c.azimuth) % 360 + 540) % 360 - 180)); }
    ok(eg < 0.02, `שמש גאומטרית מול NREL SPA: סטייה זוויתית מרבית ${eg.toFixed(4)}° ב-${REF.positions.length} מיקומים (סף 0.02°; בלי פרלקסה)`);
    ok(ec < 0.01 && ea < 0.03, `שמש נראית (עם שבירה) מול המודול הקנוני: גובה ${ec.toFixed(4)}°, אזימוט ${ea.toFixed(4)}° (היה 0.576° באופק)`);
    // רציפות באופק: אין קפיצה בגובה הנראה סביב −0.575° (לפני התיקון: 0.57°)
    let jump = 0; for (let h = -2; h < 2; h += 0.001) jump = Math.max(jump, Math.abs((h + 0.001 + SIM.refraction(h + 0.001)) - (h + SIM.refraction(h))));
    ok(jump < 0.005, `שבירה רציפה באופק: קפיצה מרבית ${jump.toFixed(4)}° לצעד 0.001° (היה 0.575°); באופק הגאומטרי ${SIM.refraction(0).toFixed(3)}° (NOAA 1735″)`);
    let es = 0, ns = 0; for (const t of REF.sunTimes || []) { const day = `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
      const off = SIM.israelOffsetMin(new Date(Date.UTC(t.y, t.m - 1, t.d, 12))), t0 = Date.UTC(t.y, t.m - 1, t.d) - off * 60000, r = SIM.sunRiseSet(day, t.lat, t.lon);
      if (r.rise == null || r.set == null) continue; es = Math.max(es, Math.abs(t0 + r.rise * 60000 - t.sunrise), Math.abs(t0 + r.set * 60000 - t.sunset)) ; ns++; }
    ok(ns > 50 && es < 20000, `זריחה ושקיעה במשחק מול NREL SPA: סטייה מרבית ${(es / 1000).toFixed(1)} ש' ב-${ns} ימים (סף 20 ש')`);
    const rs = SIM.sunRiseSet('2026-06-21', LAT, LON), hm = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;
    ok(rs.rise > 5 * 60 + 25 && rs.rise < 5 * 60 + 40 && rs.set > 19 * 60 + 40 && rs.set < 19 * 60 + 55, `זריחה/שקיעה 21.6 באשדוד (גאומטרי −0.833°): ${hm(rs.rise)} / ${hm(rs.set)}`); }
  // שבירה לפי מזג האוויר (24.11.2026): (P/1010)·(283/(273+T)) – זהות למודול הקנוני ובדיקה מול NREL SPA עם 12 צירופי לחץ/טמפרטורה
  { const C = await import('../../physics/src/sun.js'), R = require('../../physics/test/spa_refraction_pt.json').rows; let mi = 0;
    for (let h = -2; h <= 86; h += 0.05) for (const P of [950, 1010, 1035]) for (const T of [-10, 10, 25, 45]) mi = Math.max(mi, Math.abs(SIM.refraction(h, P, T) - C.refractionNOAA(h, P, T)));
    ok(mi < 1e-12 && SIM.refraction(10) === SIM.refraction(10, 1010, 10), `שבירה עם לחץ/טמפרטורה במשחק = המודול הקנוני (סטייה ${mi.toExponential(1)}, 1,761 גבהים × 12 צירופים); בלי P/T = 1010 hPa/10°C`);
    const LIM = -0.8333; const base = {}; for (const r of R) if (r.p === 1010 && r.t === 10) base[r.ms] = r;
    let dd = 0, nd = 0, eAft = 0, eBef = 0, na = 0;
    for (const r of R) { if (r.elGeo < LIM + 0.3) continue;   // SPA מוסיף שבירה רק מעל האופק הנראה; מרווח 0.3° מהסף
      const b = base[r.ms]; if (!b) continue;
      const dSpa = (r.elApp - r.elGeo) - (b.elApp - b.elGeo), dG = SIM.refraction(r.elGeo, r.p, r.t) - SIM.refraction(b.elGeo);
      dd = Math.max(dd, Math.abs(dG - dSpa)); nd++;
      if (r.elGeo >= 2) { const g = SIM.sunPosition(new Date(r.ms), 31.8014, 34.6435, { pressure: r.p, temperature: r.t }), g0 = SIM.sunPosition(new Date(r.ms), 31.8014, 34.6435);
        eAft = Math.max(eAft, Math.abs(g.elevation - r.elApp)); eBef = Math.max(eBef, Math.abs(g0.elevation - r.elApp)); na++; } }
    ok(nd > 400 && dd < 0.003, `תגובת השבירה ללחץ/טמפרטורה מול NREL SPA: סטייה מרבית ${dd.toFixed(4)}° ב-${nd} דגימות (גובה −0.5°…15°, 980–1030 hPa, 0–40°C; סף 0.003°)`);
    ok(na > 200 && eAft < 0.02 && eAft < eBef, `גובה שמש נראה ≥2° מול SPA עם מזג אוויר: סטייה מרבית ${eBef.toFixed(4)}° → ${eAft.toFixed(4)}° ב-${na} דגימות (סף 0.02°)`);
    const h0 = T => SIM.refraction(0, 1010, T); ok(h0(36) < h0(10) && h0(0) > h0(10), `שבירה באופק: שרב 36°C ‏${h0(36).toFixed(3)}° · תקני 10°C ‏${h0(10).toFixed(3)}° · קור 0°C ‏${h0(0).toFixed(3)}°`); }
  // צפיפות האוויר (רחפן): ISA מול המודול הקנוני aviation/src/atmo.js (ISO 2533), ואוויר אמיתי מ-Open-Meteo
  { const { isa } = await import('../../aviation/src/atmo.js'); const W0 = { windSpeed: 0, windFrom: 270, gust: 1 }; let mx = 0;
    for (let h = 0; h <= 3000; h += 50) mx = Math.max(mx, Math.abs(SIM.airDensity(h, W0).rho / isa(h).rho - 1));
    ok(mx < 5e-4 && Math.abs(SIM.airDensity(0, W0).rho - 1.225) < 1e-4, `צפיפות אוויר בלי נתונים = ISA: ‏0 מ' ${SIM.airDensity(0, W0).rho.toFixed(4)}, חרמון 2,814 מ' ${SIM.airDensity(2814, W0).rho.toFixed(4)} ק"ג/מ"ק; סטייה מרבית מ-atmo.js ‏${(mx * 100).toFixed(3)}% (0–3,000 מ')`);
    // טבלת ISO 2533: 1,000 מ' 1.1117, 2,000 מ' 1.0066 (גובה גאומטרי; ההפרש מגאופוטנציאלי < 0.03%)
    ok(Math.abs(SIM.airDensity(1000, W0).rho - 1.1117) < 0.001 && Math.abs(SIM.airDensity(2000, W0).rho - 1.0066) < 0.001, `טבלת ISA: 1,000 מ' ${SIM.airDensity(1000, W0).rho.toFixed(4)} (1.1117), 2,000 מ' ${SIM.airDensity(2000, W0).rho.toFixed(4)} (1.0066)`);
    // אוויר יבש 30°C, 1013.25 hPa: ρ = p/(R·T) = 1.1644; לח 100%: e = 42.43 hPa (Tetens), ρ נמוך פי (1 − 0.378·e/p) בערך
    const dry = SIM.airDensity(0, { temperature: 30, pressureMSL: 1013.25 }).rho, wet = SIM.airDensity(0, { temperature: 30, pressureMSL: 1013.25, humidity: 100 }).rho;
    const e30 = 6.1078 * Math.pow(10, 7.5 * 30 / 267.3), rel = 1 - wet / dry, relTh = (1 - 287.05287 / 461.5) * e30 / 1013.25;
    ok(Math.abs(dry - 1.1644) < 5e-4 && Math.abs(rel - relTh) < 1e-9, `אוויר חם: יבש 30°C ‏${dry.toFixed(4)} (1.1644), רווי ${wet.toFixed(4)} – קל ב-${(rel * 100).toFixed(2)}% (תאורטי ${(relTh * 100).toFixed(2)}%, e=${e30.toFixed(2)} hPa)`);
    // Open-Meteo: השדות החדשים נקראים, וגובה נקודת הרשת מוריד את T2m לפני הים (−6.5°C/ק"מ)
    const om = SIM.fromOpenMeteo({ elevation: 20, current: { time: 'x', wind_speed_10m: 5, wind_direction_10m: 250, wind_gusts_10m: 8, cloud_cover: 40, precipitation: 0, temperature_2m: 31, relative_humidity_2m: 60, pressure_msl: 1008 } });
    const aG = SIM.airDensity(20, om);
    ok(om.temperature === 31 && om.humidity === 60 && om.pressureMSL === 1008 && om.elev === 20 && Math.abs(aG.T - 304.15) < 1e-9 && !aG.isa && /temperature_2m/.test(SIM.openMeteoURL(31.8, 34.6)), `Open-Meteo: 31°C, 60%, 1008 hPa בגובה 20 מ' → T בתחנה ${(aG.T - 273.15).toFixed(2)}°C, ρ ${aG.rho.toFixed(4)} ק"ג/מ"ק (−${((1 - aG.rho / 1.225) * 100).toFixed(1)}% מ-ISA)`);
    const omOld = SIM.fromOpenMeteo({ current: { wind_speed_10m: 5, wind_direction_10m: 250, wind_gusts_10m: 8, cloud_cover: 40, precipitation: 0 } });
    ok(SIM.airDensity(0, omOld).isa && Math.abs(SIM.airDensity(0, omOld).rho - 1.225) < 1e-4, 'תשובה ישנה בלי טמפרטורה/לחץ → נשאר ISA');
    // רחפן באוויר דליל: דחף הריחוף = m·g (בקר), דחף מרבי ∝ ρ; מהירות סופית ATTI לפי ρ המקומי
    const sv = Object.assign({}, SIM.weather); Object.assign(SIM.weather, { windSpeed: 0, gust: 1 }); delete SIM.weather.temperature; delete SIM.weather.pressureMSL;
    const climb = (y0) => { const d = SIM.newDrone(0, y0, 0, 0); d.landed = false; let mT = 0; for (let i = 0; i < 120; i++) { SIM.stepDrone(d, { x: 0, y: 0, up: true }, 1 / 60, i / 60, { ...flat, floor: () => y0 - 50 }); mT = Math.max(mT, d.thrust); } return { mT, d }; };
    const lo = climb(30), hi = climb(2814), sgH = SIM.airDensity(2814).rho / 1.225;
    ok(Math.abs(lo.mT / (P.mass * 9.81) - P.tw * SIM.airDensity(lo.d.y).rho / 1.225) < 0.01 && Math.abs(hi.mT / (P.mass * 9.81) - P.tw * sgH) < 0.02 && hi.d.vy > 0, `דחף מרבי: אשדוד ${(lo.mT / (P.mass * 9.81)).toFixed(2)}g, חרמון ${(hi.mT / (P.mass * 9.81)).toFixed(2)}g (צפוי ${(P.tw * sgH).toFixed(2)}g = 2.2·ρ/ρ0; היה 2.20 בכל גובה)`);
    const term = (y0) => { const d = SIM.newDrone(0, y0, 0, 0); d.landed = false; d.gps = false; for (let i = 0; i < 1800; i++) SIM.stepDrone(d, { x: 0, y: 1 }, 1 / 60, i / 60, { ...flat, floor: () => y0 - 50 });
      const r = SIM.airDensity(d.y).rho, A = 0.5 * r * P.cdaH; return { v: Math.hypot(d.vx, d.vz), th: (-kr + Math.sqrt(kr * kr + 4 * A * F)) / (2 * A), alt: d.y }; };
    const tH = term(2814), tL = term(30);
    ok(Math.abs(tH.v - tH.th) / tH.th < 0.05 && tH.v > tL.v && Math.abs(tH.alt - 2814) < 1, `מהירות סופית ATTI: חרמון ${tH.v.toFixed(2)} מ'/ש' (תאורטי ${tH.th.toFixed(2)}) > אשדוד ${tL.v.toFixed(2)} – גרר קטן באוויר דליל`);
    Object.assign(SIM.weather, sv); }
  console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
})();
