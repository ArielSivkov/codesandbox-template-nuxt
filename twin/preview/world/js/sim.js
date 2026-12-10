/* 27wrld — sim.js : סימולציה טהורה, בלי three.js ובלי ציור (אפשר להריץ ב-Node או מעל מנוע של גדוד 6).
   1) מיקום השמש (אלגוריתם NOAA, דיוק ~0.01° בזווית; בלי שבירת אור אטמוספרית מתחת ל-0°).
   2) שדה רוח עירוני (קירוב! לא CFD): פרופיל לוגריתמי ממוצע זהה למודול הקנוני (גובה ערבוב, חופת בניינים), תיעול לאורך קירות, משבים = מערבולות דריידן (MIL-F-8785C) בסינתזה ספקטרלית, ממוצע 0.
   3) רחפן מרובע (quadcopter): מסה, דחף, גרר ריבועי + גרר רוטור ליניארי ביחס לאוויר (כולל רוח), בקר זווית/מהירות אנכית, אינטגרציה בצעד קבוע 1/120 ש'.
   יחידות SI. מערכת צירים כמו בעולם: x = מזרח, y = מעלה, z = דרום (−צפון). */
(function (G) {
'use strict';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const SIM = {};

// ---------------- 1. שמש
/** @returns {azimuth: מעלות מצפון אמיתי עם כיוון השעון, elevation: גובה נראה במעלות (כולל שבירה – אותה נוסחת NOAA כמו physics/src/sun.js), elevationGeometric: בלי שבירה}
 *  o.refraction === false → elevation גאומטרי. o.pressure (hPa, ברירת מחדל 1010) ו-o.temperature (°C, ברירת מחדל 10) – שבירה לפי מזג האוויר, כמו physics/src/sun.js. */
SIM.sunPosition = function (date, latDeg, lonDeg, o) {
  const jd = date.getTime() / 86400000 + 2440587.5, T = (jd - 2451545) / 36525;
  const L0 = ((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360 + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = M * D2R;
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
  const om = 125.04 - 1934.136 * T, lam = (L0 + C - 0.00569 - 0.00478 * Math.sin(om * D2R)) * D2R;
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60, eps = (eps0 + 0.00256 * Math.cos(om * D2R)) * D2R;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lam));
  const y = Math.tan(eps / 2) ** 2, L0r = L0 * D2R;
  const eot = 4 * R2D * (y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) - 0.5 * y * y * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));
  const utcMin = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const tst = ((utcMin + eot + 4 * lonDeg) % 1440 + 1440) % 1440;
  const ha = (tst / 4 - 180) * D2R, lat = latDeg * D2R;
  const cz = Math.min(1, Math.max(-1, Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha)));
  const elGeo = 90 - Math.acos(cz) * R2D;
  const el = o && o.refraction === false ? elGeo : elGeo + SIM.refraction(elGeo, o && o.pressure, o && o.temperature);
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) * R2D + 180;
  az = (az % 360 + 360) % 360;
  return { azimuth: az, elevation: el, elevationGeometric: elGeo, declination: decl * R2D, eot };
};
/** שבירה אטמוספרית (מעלות, להוסיף לגובה הגאומטרי) – נוסחת NOAA המלאה (gml.noaa.gov/grad/solcalc/calcdetails.html), מוגדרת ל-1010 hPa ו-10°C,
 *  ומוכפלת ב-(P/1010)·(283/(273+T)) (Meeus פרק 16, Saemundsson; אותו מקדם כמו NREL SPA משוואה 42). בלי P/T → אטמוספרה תקנית.
 *  כולל הענף מתחת ל-−0.575° (−20.774/tan h): בלעדיו השמש 'קפצה' 0.57° בדיוק באופק (באג שתוקן 24.11.2026).
 *  מקורב: שכבה אחת ליד הקרקע (לא פרופיל טמפרטורה אמיתי) – ליד האופק השבירה האמיתית משתנה ±0.2° גם בלחץ וטמפרטורה ידועים. */
SIM.refraction = function (h, pressureHPa, tempC) {
  if (h > 85) return 0;
  let r; if (h > 5) { const t = Math.tan(h * D2R); r = 58.1 / t - 0.07 / t ** 3 + 0.000086 / t ** 5; }
  else if (h > -0.575) r = 1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * 0.711)));
  else r = -20.774 / Math.tan(h * D2R);
  const P = Number.isFinite(pressureHPa) ? pressureHPa : 1010, T = Number.isFinite(tempC) ? tempC : 10;
  return r / 3600 * (P / 1010) * (283 / (273 + T));
};
/** וקטור יחידה לשמש בצירי העולם. gamma = התכנסות רשת ITM (מעלות): אזימוט רשת = אמיתי − gamma */
SIM.sunVector = function (sp, gammaDeg) {
  const az = (sp.azimuth - (gammaDeg || 0)) * D2R, el = sp.elevation * D2R;
  return { x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) };
};
/** התכנסות הרשת ברשת ישראל החדשה (TM, מרידיאן מרכזי 35.2045°): γ ≈ (λ−λ0)·sinφ */
SIM.itmConvergence = (latDeg, lonDeg) => (lonDeg - 35.2045169444) * Math.sin(latDeg * D2R);
/** קרינה ישירה יחסית לפי כיסוי עננים (Kasten & Czeplak 1980): G = G0·(1 − 0.75·N^3.4) */
SIM.cloudFactor = cover => 1 - 0.75 * Math.pow(Math.max(0, Math.min(1, cover)), 3.4);
/** הפרש שעון ישראל (דקות) לתאריך נתון – מהדפדפן (Intl), כולל שעון קיץ */
// ביצועים (02.12.2026): נקרא כמה פעמים בכל פריים (שמיים, מבנים, עדשה, host). יצירת Intl.DateTimeFormat בכל קריאה עלתה ~1% מזמן ה-CPU.
// עכשיו המעצב נוצר פעם אחת, והתוצאה נשמרת לכל שעה עגולה ב-UTC (בישראל המעבר לשעון קיץ/חורף קורה בדיוק על שעה עגולה ב-UTC, 23:00/00:00).
let _ilFmt = null; const _ilCache = new Map();
SIM.israelOffsetMin = function (date) {
  const ms = date.getTime(); if (!Number.isFinite(ms)) return 120;
  const hk = Math.floor(ms / 3600000), c = _ilCache.get(hk); if (c !== undefined) return c;
  let off = 120;
  try { if (!_ilFmt) _ilFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const h0 = new Date(hk * 3600000), p = {}; for (const x of _ilFmt.formatToParts(h0)) p[x.type] = x.value;
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute); off = Math.round((asUTC - h0.getTime()) / 60000); } catch (e) { off = 120; }
  if (_ilCache.size > 512) _ilCache.clear(); _ilCache.set(hk, off); return off;
};

// ---------------- 1ב. שעות שמש ישירה בנקודה (חזית / קרקע) – הצללה מבניינים שכנים, עם טווח מאי־ודאות הגובה
/** כניסת קרן אופקית (ox,oz)+t·(dx,dz) לפוליגון: t מינימלי > 0, 0 אם הנקודה בפנים, Infinity אם אין חיתוך */
function rayPolyEntry(p, n, ox, oz, dx, dz) {
  let tmin = Infinity, inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = p[j * 2], az = p[j * 2 + 1], ex = p[i * 2] - ax, ez = p[i * 2 + 1] - az;
    if ((p[i * 2 + 1] > oz) !== (az > oz) && ox < ex * (oz - az) / ez + ax) inside = !inside;
    const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) continue;
    const qx = ax - ox, qz = az - oz, t = (qx * ez - qz * ex) / den, s = (qx * dz - qz * dx) / den;
    if (s >= 0 && s <= 1 && t > 1e-6 && t < tmin) tmin = t;
  }
  return inside ? 0 : tmin;
}
SIM.rayPolyEntry = rayPolyEntry;
/** שעות שמש ישירה ביום אחד (לפי לוח ישראל). o = { x, y, z, nx?, nz? (נורמל חזית החוצה; בלי = משטח אופקי פתוח),
 *  day: 'YYYY-MM-DD', near(x,z,r) → בניינים {p,n,top,sigma,minx..maxz,id}, exclude: id, step: דקות (ברירת מחדל 5), lat, lon, gamma }
 *  מחזיר { hours, lo, hi (שעות כששכנים נמוכים/גבוהים ב-σ), first, last (דקות מחצות שעון ישראל), dayHours }.
 *  זמני המעבר (זריחה/שקיעה, שמש עוברת מאחורי החזית, כניסה/יציאה מצל של שכן) מחושבים בחיפוש בינארי עד 0.1 ש' בתוך כל צעד –
 *  לא נספרים בדגימות (קודם: שגיאה עד ±step/2 לכל מעבר, נמדד עד 7.5 דק' ביום).
 *  מקורב: אין הצללת תבליט/אופק, עצים ומרפסות; הבניינים מנסרות עם גג שטוח; רק אריחים טעונים;
 *  פער שמש בין שני שכנים, וצל קצר של שכן צר, נבדקים בפיצול הצעד עד 12 ש' (קצר מזה – לא נספר); "יום" = מרכז השמש הנראה מעל האופק. */
SIM.sunHours = function (o) {
  const step = o.step || 5, lat = o.lat, lon = o.lon, gam = o.gamma || 0, MAXR = 800, MAXTOP = 250, TOL = 0.1 / 60;
  const [Y, M, Dd] = o.day.split('-').map(Number), mid = new Date(Date.UTC(Y, M - 1, Dd, 12));
  const off = SIM.israelOffsetMin(mid), t0 = Date.UTC(Y, M - 1, Dd) - off * 60000;
  const cand = o.near(o.x, o.z, MAXR).filter(b => b.id !== o.exclude);   // פעם אחת לכל נקודה
  const d = new Date();
  /** מצב בדקה m: ביטים 1=יום, 2=מואר כשהשכנים ב-−σ, 4=מואר בגובה המשוער, 8=מואר כשהשכנים ב-+σ; BL[j] = הבניין שמצל בביט j */
  let BL = [null, null, null, null], SD = null;   // SD[i] = 1/3 = הטביעה של שכן i כולה מימין/משמאל לקרן, 2 = הקרן חוצה אותה בהיטל; 0 = נמוך/רחוק מכדי להצל
  const state = m => {
    BL = [null, null, null, null]; SD = new Int8Array(cand.length);
    d.setTime(t0 + m * 60000); const sp = SIM.sunPosition(d, lat, lon); if (sp.elevation <= 0) return 0;
    const v = SIM.sunVector(sp, gam), hl = Math.hypot(v.x, v.z), dx = v.x / hl, dz = v.z / hl, tanEl = v.y / hl;
    if (o.nx !== undefined && dx * o.nx + dz * o.nz <= 0) return 1;                // השמש מאחורי החזית
    const R = Math.min(MAXR, (MAXTOP - o.y) / tanEl);
    for (let i = 0; i < cand.length; i++) { const b = cand[i], s = b.sigma || 0;
      // דחייה מהירה: מלבן חוסם מול הקרן
      const cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2, rr = Math.hypot(b.maxx - b.minx, b.maxz - b.minz) / 2;
      const along = (cx - o.x) * dx + (cz - o.z) * dz; if (along < -rr || along > R + rr) continue;
      const perp = (cx - o.x) * dz - (cz - o.z) * dx;
      if (o.y + Math.max(0, along - rr) * tanEl < b.top + s) {
        if (Math.abs(perp) > rr) { SD[i] = perp > 0 ? 1 : 3; continue; }              // כל המעגל החוסם בצד אחד – גם הטביעה
        let pmin = Infinity, pmax = -Infinity; for (let k = 0; k < b.n; k++) { const q = (b.p[k * 2] - o.x) * dz - (b.p[k * 2 + 1] - o.z) * dx; if (q < pmin) pmin = q; if (q > pmax) pmax = q; }
        SD[i] = pmin > 0 ? 1 : pmax < 0 ? 3 : 2; }
      if (Math.abs(perp) > rr) continue;
      const t = rayPolyEntry(b.p, b.n, o.x, o.z, dx, dz); if (t === Infinity) continue;
      const yr = o.y + t * tanEl;                                                   // גובה הקרן בכניסה (הנמוך ביותר בתוך הטביעה)
      if (yr < b.top + s && !BL[3]) BL[3] = b; if (yr < b.top && !BL[2]) BL[2] = b; if (yr < b.top - s) { BL[1] = b; break; }
    }
    return 1 | (BL[1] ? 0 : 2) | (BL[2] ? 0 : 4) | (BL[3] ? 0 : 8);
  };
  /** הזמן שבו ביט k מתחלף בין a ל-b (החלפה אחת בתוך הצעד) */
  const edge = (a, b, sa, k) => { const on = sa & k; while (b - a > TOL) { const c = (a + b) / 2; if ((state(c) & k) === on) a = c; else b = c; } return (a + b) / 2; };
  const dur = [0, 0, 0, 0], BITS = [1, 2, 4, 8], MINSUB = 0.2; let first = null, last = null;
  /** קטע [a,b] מפוצל (עד 12 ש') כשייתכנו שני מעברים בתוכו: מוצל בשני הקצוות על ידי בניינים שונים (פער שמש קצר),
   *  או מואר בשני הקצוות כשהקרן נכנסה/יצאה/חצתה בהיטל את הטביעה של שכן גבוה מספיק (צל קצר של בניין צר או של פינה) */
  const split = (sa, ba, da, sb, bb, db) => { if (!(sa & 1) || !(sb & 1)) return false;
    for (let j = 1; j < 4; j++) { const k = BITS[j];
      if (!(sa & k) && !(sb & k) && ba[j] && bb[j] && ba[j] !== bb[j]) return true;
      if ((sa & k) && (sb & k)) { for (let i = 0; i < da.length; i++) if (da[i] !== db[i] && (da[i] === 2 || db[i] === 2 || (da[i] && db[i]))) return true; } }
    return false; };
  const seg = (a, sa, ba, da, b, sb, bb, db) => {
    if (b - a > MINSUB && split(sa, ba, da, sb, bb, db)) {
      const c = (a + b) / 2, sc = state(c), bc = BL, dc = SD; seg(a, sa, ba, da, c, sc, bc, dc); seg(c, sc, bc, dc, b, sb, bb, db); return; }
    for (let j = 0; j < 4; j++) { const k = BITS[j];
      if ((sa & k) === (sb & k)) { if (sa & k) dur[j] += b - a; continue; }
      const e = edge(a, b, sa, k); dur[j] += (sa & k) ? e - a : b - e;
      if (k === 4) { if (sb & k) { if (first === null) first = e; } else last = e; } }
    if ((sa & 4) && first === null) first = a; if ((sb & 4) && b === 1440) last = 1440;
  };
  let a = 0, sa = state(0), ba = BL, da = SD;
  for (let i = 1, N = Math.ceil(1440 / step); i <= N; i++) {
    const b = Math.min(1440, i * step), sb = state(b), bb = BL, db = SD;
    seg(a, sa, ba, da, b, sb, bb, db); a = b; sa = sb; ba = bb; da = db;
  }
  const h = m => m / 60;
  return { hours: h(dur[2]), lo: h(dur[3]), hi: h(dur[1]), first, last, dayHours: h(dur[0]) };
};
/** זריחה ושקיעה (דקות מחצות שעון ישראל): השפה העליונה באופק = גובה גאומטרי של המרכז −0.833° (חצי קוטר 0.267° + שבירה תקנית 0.567°, הגדרת NOAA/USNO). חיפוש בינארי. */
const GEO = { refraction: false };
SIM.sunRiseSet = function (day, lat, lon) {
  const [Y, M, D] = day.split('-').map(Number), off = SIM.israelOffsetMin(new Date(Date.UTC(Y, M - 1, D, 12))), t0 = Date.UTC(Y, M - 1, D) - off * 60000;
  const f = m => SIM.sunPosition(new Date(t0 + m * 60000), lat, lon, GEO).elevation + 0.833;
  let noon = 0, best = -99; for (let m = 0; m < 1440; m += 10) { const e = f(m); if (e > best) { best = e; noon = m; } }
  if (best < 0) return { rise: null, set: null, noon };
  const bis = (a, b) => { const up = f(a) < f(b); for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if ((f(c) < 0) === up) a = c; else b = c; } return (a + b) / 2; };
  return { rise: f(0) < 0 ? bis(0, noon) : null, set: f(1439.99) < 0 ? bis(noon, 1439.99) : null, noon };
};
/** נקודות מדידה לחזיתות בניין: לכל כיוון (דרום/מזרח/מערב/צפון) הקיר הארוך שהנורמל שלו הכי קרוב, 0.5 מ' מחוץ לקיר */
SIM.facadePoints = function (b) {
  const dirs = { 'דרום': [0, 1], 'מזרח': [1, 0], 'מערב': [-1, 0], 'צפון': [0, -1] }, out = {};
  const p = b.p, n = b.n; let area = 0; for (let i = 0, j = n - 1; i < n; j = i++) area += p[j * 2] * p[i * 2 + 1] - p[i * 2] * p[j * 2 + 1];
  const sg = area > 0 ? 1 : -1;
  for (const [name, [ux, uz]] of Object.entries(dirs)) {
    let best = null, bs = -1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = p[j * 2], az = p[j * 2 + 1], ex = p[i * 2] - ax, ez = p[i * 2 + 1] - az, L = Math.hypot(ex, ez); if (L < 3) continue;
      let nx = -ez / L * sg, nz = ex / L * sg; const mx = ax + ex / 2, mz = az + ez / 2;
      // ודא שהנורמל פונה החוצה: נקודה קטנה החוצה מחוץ לפוליגון
      if (rayPolyEntry(p, n, mx + nx * 0.3, mz + nz * 0.3, 1, 0.0001) === 0) { nx = -nx; nz = -nz; }
      const c = nx * ux + nz * uz; if (c < 0.5) continue; const sc = c * Math.sqrt(L); if (sc > bs) { bs = sc; best = { x: mx + nx * 0.5, z: mz + nz * 0.5, nx, nz, len: L }; }
    }
    if (best) out[name] = best;
  }
  return out;
};

// ---------------- 2. מזג אוויר + רוח
SIM.weather = { windSpeed: 6, windFrom: 270, gust: 1.5, cloud: 0.2, rain: 0, source: 'ידני' };
// טמפרטורה/לחץ/לחות לא מוגדרים כברירת מחדל → אטמוספרה תקנית (ISA). Open-Meteo ממלא: temperature (°C ב-2 מ'), pressureMSL (hPa), humidity (%), elev (גובה נקודת הרשת, מ').
/** צפיפות האוויר בגובה h (מ' מעל פני הים) → {rho ק"ג/מ"ק, T קלווין, p hPa, isa: האם בלי נתוני אמת}.
 *  בלי נתוני מזג אוויר: ISA (ISO 2533:1975) – 15°C ו-1013.25 hPa בפני הים, ירידה 6.5°C לק"מ; ρ(0) = 1.225 בדיוק (נבדק מול mods/aviation/src/atmo.js).
 *  עם נתונים: T0 = T2m + 0.0065·elev (טמפרטורה מורדת לפני הים), p(h) = pMSL·(1 − 0.0065·h/T0)^(g0/(R·0.0065)) (הנוסחה הברומטרית של ICAO),
 *  T(h) = T0 − 0.0065·h; אוויר לח: ρ = (p−e)/(Rd·T) + e/(Rv·T), e = RH·6.1078·10^(7.5t/(t+237.3)) hPa (Tetens 1930).
 *  מקורב: שיעור ירידת טמפרטורה תקני (לא סונדה אמיתית), לחץ האדים קבוע עם הגובה, בלי היפוך טמפרטורה. */
SIM.airDensity = function (h, w) {
  w = w || SIM.weather; const G0A = 9.80665, RD = 287.05287, RV = 461.5, LR = 0.0065;
  const hh = Math.max(-500, Math.min(11000, h || 0)), live = isFinite(w.temperature) && isFinite(w.pressureMSL);
  const T0 = live ? w.temperature + 273.15 + LR * Math.max(0, w.elev || 0) : 288.15, P0 = live ? w.pressureMSL : 1013.25;
  const T = T0 - LR * hh, p = P0 * Math.pow(T / T0, G0A / (RD * LR));
  const tc = live ? w.temperature : 15, e = live && isFinite(w.humidity) ? Math.min(p * 0.2, Math.max(0, w.humidity) / 100 * 6.1078 * Math.pow(10, 7.5 * tc / (tc + 237.3))) : 0;
  return { rho: ((p - e) / (RD * T) + e / (RV * T)) * 100, T, p, isa: !live };
};
/** מתאם ל-Open-Meteo (חינמי, בלי מפתח). כבוי בגרסה הלא-מקוונת: נקרא רק כשמפעילים במפורש (?live=1). */
SIM.openMeteoURL = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,temperature_2m,relative_humidity_2m,pressure_msl&wind_speed_unit=ms&timezone=Asia%2FJerusalem`;
SIM.fromOpenMeteo = function (j) {
  const c = j && j.current; if (!c) throw new Error('תשובה בלי current');
  return { windSpeed: +c.wind_speed_10m, windFrom: +c.wind_direction_10m, gust: c.wind_speed_10m > 0.3 ? Math.min(3, c.wind_gusts_10m / c.wind_speed_10m) : 1.3, cloud: (+c.cloud_cover) / 100, rain: +c.precipitation * (+c.interval > 0 ? 3600 / +c.interval : 1),   // משקעי current = סכום המרווח (interval בשניות; 15 דק' לפי התיעוד) → מ"מ/שעה
    temperature: c.temperature_2m == null ? undefined : +c.temperature_2m, humidity: c.relative_humidity_2m == null ? undefined : +c.relative_humidity_2m, pressureMSL: c.pressure_msl == null ? undefined : +c.pressure_msl, elev: isFinite(+j.elevation) ? +j.elevation : 0,
    source: 'Open-Meteo ' + (c.time || '') };
};
SIM.fetchWeather = async function (lat, lon) { const r = await fetch(SIM.openMeteoURL(lat, lon)); if (!r.ok) throw new Error('HTTP ' + r.status); return SIM.fromOpenMeteo(await r.json()); };

/** פרופיל רוח ממוצע (בלי משבים ובלי השפעת קיר מקומית), מ'/ש'. u10 = רוח 10 מ' בשטח פתוח (תחנה / Open-Meteo wind_speed_10m),
 *  z = גובה מעל הקרקע, hm = גובה בניינים ממוצע סביב (0 = שטח פתוח). אותן נוסחאות כמו physics/src/wind.js (meanSpeed):
 *  חוק לוגריתמי u = (u*)÷κ·ln((z−d)/z0), κ=0.4; שטח פתוח z0=0.03 מ' (WMO/Davenport); עיר: d=0.7·H, z0=0.1·H (Grimmond & Oke 1999);
 *  מעבר שטח פתוח→עיר בגובה ערבוב zb=60 מ' שבו שני הפרופילים שווים (Wieringa 1986); מתחת לגג: u(H)·e^{2(z/H−1)} (Macdonald 2000, a=2 משוער).
 *  ים (sea=true, בלי בניינים): חספוס צ'רנוק z0 = α·u*²/g + 0.11·ν/u*, α=0.011 (Charnock 1955; Smith 1988), u* נפתר במשוואה סתומה;
 *  רוח התחנה עוברת לים דרך אותו גובה ערבוב. נבדק מול מקדם הגרר של Smith 1980: CD10 = (0.61+0.063·U10)·10⁻³.
 *  מקורב: ים בשיווי משקל (בלי שכבת גבול פנימית ליד החוף, בלי גיל גלים), יציבות ניטרלית בלבד, H הוא ממוצע הבניינים ברדיוס 40 מ' ולא שדה גבהים. */
const KAPPA = 0.4, Z0_OPEN = 0.03, ZB = 60, CANOPY_A = 2;
const lawLog = (z, us, z0, d) => (z - d <= z0 ? 0 : us / KAPPA * Math.log((z - d) / z0));
const CHARNOCK = 0.011, NU_AIR = 1.5e-5, G0 = 9.81;
SIM.seaZ0 = (us) => { const u = Math.max(us, 1e-3); return CHARNOCK * u * u / G0 + 0.11 * NU_AIR / u; };
SIM.seaUstar = function (U, z) {   // u* מעל ים כך שהחוק הלוגריתמי נותן U בגובה z (נקודת שבת)
  if (!(U > 0)) return 0; let us = Math.max(0.04 * U, 1e-3);
  for (let i = 0; i < 100; i++) { const n = KAPPA * U / Math.log(z / SIM.seaZ0(us)); if (Math.abs(n - us) < 1e-12) return n; us = n; }
  return us;
};
let seaCache = { ub: -1, us: 0, z0: 0 };
SIM.meanWind = function (u10, z, hm, sea) {
  const usO = u10 * KAPPA / Math.log(10 / Z0_OPEN);
  if (sea && !(hm > 0)) {                                                       // ים פתוח: חספוס צ'רנוק
    const ub = lawLog(ZB, usO, Z0_OPEN, 0);
    if (ub !== seaCache.ub) { const us = SIM.seaUstar(ub, ZB); seaCache = { ub, us, z0: SIM.seaZ0(us) }; }
    return lawLog(Math.max(z, seaCache.z0 * 1.0001), seaCache.us, seaCache.z0, 0);
  }
  if (!(hm > 0)) return lawLog(Math.max(z, Z0_OPEN * 1.0001), usO, Z0_OPEN, 0);
  const z0 = Math.max(0.1 * hm, Z0_OPEN), d = 0.7 * hm, zb = Math.max(ZB, 2 * hm), us = lawLog(zb, usO, Z0_OPEN, 0) * KAPPA / Math.log((zb - d) / z0);   // גובה ערבוב ≥ 2H (Grimmond & Oke 1999) – ליד מגדלים d>60 נתן לוג של שלילי = NaN
  const Hc = Math.max(hm, d + 1.5 * z0);
  if (z >= Hc) return lawLog(z, us, z0, d);
  return lawLog(Hc, us, z0, d) * Math.exp(CANOPY_A * (Math.max(z, 0) / Hc - 1));
};
// ---- משבים: מערבולות דריידן (MIL-F-8785C, נמוך: σw=0.1·W20, σu=σv=σw/(0.177+0.000823h)^0.4, Lw=h, Lu=Lv=h/(…)^1.2, h ברגל)
// אותן נוסחאות בדיוק כמו drydenParams ב-physics/src/wind.js (נבדק ב-test-sim). שדה "קפוא" (טיילור): u'(ξ−Uc·t) – פונקציה טהורה
// של מקום וזמן, בלי מצב, ולכן אותו משב בדיוק לרחפן, למסוק ולמחוון. סינתזה ספקטרלית (Shinozuka & Deodatis 1991):
// u' = Σ aᵢ·cos(Kᵢ·(ξ−Uc·t) + cᵢ·Kᵢ·η + eᵢ·Kᵢ·y + φᵢ), aᵢ = √(2·Φ(Kᵢ)·ΔKᵢ), 64 מספרי גל לוגריתמיים (אורך גל 1.5 מ' – 20 ק"מ),
// השונות מנורמלת ל-σ² בדיוק. Φu = σ²·(2L/π)/(1+(LK)²); Φv,w = σ²·(L/π)(1+3(LK)²)/(1+(LK)²)² (הצורה המלאה של דריידן, גם ל-v,w).
// עוצמה: G (יחס משב/רוח ממוצעת, מהמחוון או Open-Meteo) → כפל עוצמה s = (G−1)/(3·Iu10), כי G ≈ 1 + g·Iu עם g≈3 למשב 3 ש'
// (Wieringa 1973; Harper, Kepert & Ginger 2010, WMO/TD-1555). G=1 → בלי משבים. בברירת המחדל G=1.5 → s≈0.96 (דריידן כמעט כמו שהוא).
// מקורב: Uc = רוח התחנה (לא הרוח המקומית), קוהרנטיות רוחבית/אנכית אמפירית (cᵢ∈[−1,1], eᵢ∈[−0.5,0.5]), דריידן נגזר לשטח פתוח –
// אין מערבולות שבניינים משילים (כמו [W5][W6] במודול הקנוני), עוצמה אחידה גם בתוך חופת הבניינים.
const FT = 0.3048;
SIM.drydenParams = function (hMeters, W20) {
  const hf = Math.max(10, Math.min(1000, hMeters / FT)), sw = 0.1 * W20, k = 0.177 + 0.000823 * hf, su = sw / Math.pow(k, 0.4);
  const Lw = hf * FT, Lu = (hf / Math.pow(k, 1.2)) * FT;
  return { sigmaU: su, sigmaV: su, sigmaW: sw, Lu, Lv: Lu, Lw };
};
SIM.W20 = (u10) => lawLog(20 * FT, u10 * KAPPA / Math.log(10 / Z0_OPEN), Z0_OPEN, 0);   // רוח בגובה 20 רגל בשטח פתוח
SIM.GUST_PEAK = 3;                                                     // g – מקדם שיא למשב 3 ש' (מקורב, 2.5–3.5 בספרות)
SIM.turbScale = function (G, u10) {
  if (!(G > 1) || !(u10 > 0)) return 0;
  const Iu10 = SIM.drydenParams(10, SIM.W20(u10)).sigmaU / u10;       // עוצמת מערבולות של דריידן ב-10 מ' (≈0.17, בלי תלות ב-u10)
  return (G - 1) / (SIM.GUST_PEAK * Iu10);
};
const NK = 64, KMIN = 2 * Math.PI / 20000, KMAX = 2 * Math.PI / 1.5;
const GK = new Float64Array(NK), GDK = new Float64Array(NK), GPH = [new Float64Array(NK), new Float64Array(NK), new Float64Array(NK)];
const GC = [new Float64Array(NK), new Float64Array(NK), new Float64Array(NK)], GE = [new Float64Array(NK), new Float64Array(NK), new Float64Array(NK)];
{ let a = 0x2f6b1e9d >>> 0; const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // mulberry32, זרע קבוע = עולם חוזר
  const r = Math.log(KMAX / KMIN) / NK;
  for (let i = 0; i < NK; i++) { GK[i] = KMIN * Math.exp((i + 0.5) * r); GDK[i] = KMIN * (Math.exp((i + 1) * r) - Math.exp(i * r));
    for (let c = 0; c < 3; c++) { GPH[c][i] = 2 * Math.PI * rnd(); GC[c][i] = 2 * rnd() - 1; GE[c][i] = rnd() - 0.5; } } }
const gAmp = [new Float64Array(NK), new Float64Array(NK), new Float64Array(NK)];
/** משב (u לאורך הרוח, v רוחבי, w אנכי), מ'/ש', בנקודה: ξ לאורך הרוח, η רוחבי, y גובה מוחלט, zag גובה מעל הקרקע. */
SIM.gustAt = function (xi, eta, y, zag, t, u10, scale, out) {
  out = out || {}; out.u = out.v = out.w = 0;
  if (!(scale > 0) || !(u10 > 0)) return out;
  const p = SIM.drydenParams(Math.max(zag, 3), SIM.W20(u10)), Uc = Math.max(1, u10), s0 = xi - Uc * t;
  const Ls = [p.Lu, p.Lv, p.Lw], sg = [p.sigmaU * scale, p.sigmaV * scale, p.sigmaW * scale], res = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const L = Ls[c], A = gAmp[c]; let tot = 0;
    for (let i = 0; i < NK; i++) { const x = L * GK[i], x2 = x * x;
      const phi = c === 0 ? 2 * L / Math.PI / (1 + x2) : L / Math.PI * (1 + 3 * x2) / ((1 + x2) * (1 + x2));
      A[i] = phi * GDK[i]; tot += A[i]; }
    const nrm = sg[c] * Math.SQRT2 / Math.sqrt(tot); let v = 0;          // Σ aᵢ²/2 = σ² בדיוק
    const ph = GPH[c], cc = GC[c], ee = GE[c];
    for (let i = 0; i < NK; i++) { const K = GK[i]; v += Math.sqrt(A[i]) * Math.cos(K * (s0 + cc[i] * eta + ee[i] * y) + ph[i]); }
    res[c] = v * nrm;
  }
  out.u = res[0]; out.v = res[1]; out.w = res[2] * Math.min(1, zag / 3);  // ליד הקרקע אין זרימה דרכה (כמו במודול הקנוני)
  return out;
};
const gTmp = {};
/** אורך הקנה של ASHRAE (Wilson 1979): R = Bs^0.67·BL^0.33, Bs/BL = הקטן/הגדול מבין גובה ורוחב החזית – זהה ל-ashraeR הקנוני. */
SIM.ashraeR = function (h, w) { const bs = Math.min(h, w), bl = Math.max(h, w); return Math.pow(bs, 0.67) * Math.pow(bl, 0.33); };
SIM.LEE_R = 150;
SIM.LEE_LR = 1.4;   // אורך חלל ההיפוך ביחידות R – מכויל מול מדידת קובייה (ראו leeFactor); ASHRAE: 1.0
/** H2 – מקדם מהירות בצל הרוח של בניין b (מצולע p,n; top,base) בנקודה (x,y,z), זרימה לכיוון flowAz (רדיאנים).
 *  חלל ההיפוך 0<s<Lr מאחורי החזית האחורית ומתחת לגג: ×0.15; התאוששות ליניארית ל-×1 ב-s = Lr+4R; שוליים רכים לרוחב ובגובה.
 *  Lr = 1.4R – מכויל (03.12.2026) מול מדידה ולא 1.0R של ASHRAE: נקודת ההיצמדות מחדש 1.4h מאחורי הפאה האחורית של קובייה
 *  בשכבת גבול טורבולנטית (Hearst, Gomit & Ganapathisubramani 2016, J. Fluid Mech. 804, doi:10.1017/jfm.2016.565, טבלה 2:
 *  x_R/h = 1.87–1.90 ממרכז הקובייה, 4 מקרים, לא תלוי בטורבולנציה). מדידה אחת (n=1, קובייה); צורות אחרות – לפי קנה R (מקורב).
 *  זהה ל-H2 ב-physics/src/wind.js (נבדק בבדיקה מול המודול). מקורב: 0.15 ו-4R (אורך ההתאוששות) מספרים עגולים מונחים (לא הותאמו למדידה);
 *  ASHRAE מציין שמערבולות במעלה הזרם יכולות לקצר את האזורים עד חצי. מצולע → היטל מלבני לאורך הרוח ולרוחבה (כמו הקופסה הקנונית). */
SIM.leeFactor = function (x, y, z, b, flowAz, o) {   // o (רשות): o.cav = true אם הנקודה בחלל ההיפוך (s < Lr)
  const h = b.top - (b.base || 0), yy = y - (b.base || 0); if (!(h > 0) || yy >= h) return 1;
  const ux = Math.sin(flowAz), uz = -Math.cos(flowAz), px = -uz, pz = ux, p = b.p, n = b.n;
  const cx = b.cx, cz = b.cz; let aMin = 1e9, aMax = -1e9, cMin = 1e9, cMax = -1e9;
  for (let i = 0; i < n; i++) { const dx = p[i * 2] - cx, dz = p[i * 2 + 1] - cz, a = dx * ux + dz * uz, c = dx * px + dz * pz;
    if (a < aMin) aMin = a; if (a > aMax) aMax = a; if (c < cMin) cMin = c; if (c > cMax) cMax = c; }
  const dx = x - cx, dz = z - cz, along = dx * ux + dz * uz, cross = dx * px + dz * pz - (cMin + cMax) / 2, hw = (cMax - cMin) / 2;
  const sLee = along - aMax; if (!(sLee > 0)) return 1;
  const R = SIM.ashraeR(h, 2 * hw), latFade = Math.max(0, Math.min(1, (hw + 0.25 * R - Math.abs(cross)) / (0.5 * R)));
  if (latFade <= 0) return 1;
  const Lr = SIM.LEE_LR * R, Lrec = Lr + 4 * R; let k;
  if (sLee < Lr) k = 0.15; else if (sLee < Lrec) k = 0.15 + 0.85 * (sLee - Lr) / (Lrec - Lr); else return 1;
  if (o) o.cav = sLee < Lr;
  return 1 - (1 - k) * latFade * Math.min(1, (h - yy) / (0.2 * h));
};
/** H3 – חזית הרוח של בניין b: בנקודה שלפני החזית הפונה לרוח (s < 0.5R, מתחת לגג) המהירות יורדת עד ×0.5 על פני החזית,
 *  ונוצרת זרימה אנכית: מעל 0.6h עולה (+0.3·U), מתחת יורדת (−0.15·U) – "המערבולת העומדת" שמורידה את רוח הגגות אל הרחוב
 *  (ASHRAE Handbook Fundamentals, Airflow around buildings; Wilson 1979). זהה ל-H3 ב-physics/src/wind.js (נבדק מול המודול).
 *  מקורב: 0.5, 0.6, 0.3, 0.15 הם מספרים עגולים מונחים (לא הותאמו למדידה); מצולע → היטל מלבני כמו ב-H2.
 *  מחזיר את מקדם המהירות (1 = אין השפעה); o.vy = הרכיב האנכי ביחידות של U (0 אם מחוץ לאזור). */
SIM.windwardFactor = function (x, y, z, b, flowAz, o) {
  if (o) o.vy = 0;
  const h = b.top - (b.base || 0), yy = y - (b.base || 0); if (!(h > 0) || yy >= h) return 1;
  const ux = Math.sin(flowAz), uz = -Math.cos(flowAz), px = -uz, pz = ux, p = b.p, n = b.n;
  const cx = b.cx, cz = b.cz; let aMin = 1e9, cMin = 1e9, cMax = -1e9;
  for (let i = 0; i < n; i++) { const dx = p[i * 2] - cx, dz = p[i * 2 + 1] - cz, a = dx * ux + dz * uz, c = dx * px + dz * pz;
    if (a < aMin) aMin = a; if (c < cMin) cMin = c; if (c > cMax) cMax = c; }
  const dx = x - cx, dz = z - cz, along = dx * ux + dz * uz, cross = dx * px + dz * pz - (cMin + cMax) / 2, hw = (cMax - cMin) / 2;
  const sUp = aMin - along; if (!(sUp > 0)) return 1;
  const R = SIM.ashraeR(h, 2 * hw); if (!(sUp < 0.5 * R)) return 1;
  const latFade = Math.max(0, Math.min(1, (hw + 0.25 * R - Math.abs(cross)) / (0.5 * R))); if (latFade <= 0) return 1;
  const prox = (1 - sUp / (0.5 * R)) * latFade;
  if (o) o.vy = (yy > 0.6 * h ? 0.3 : -0.15) * prox;
  return 1 - 0.5 * prox;
};
/** H4 – מעל הגג של בניין b (הנקודה בתוך מצולע הטביעה ומעל הגג): ליד שפת הגג הפונה לרוח (עד 0.9R ממנה) ובגובה עד Hc = 0.22R מעל הגג –
 *  בועת היפרדות, מהירות ×0.3; מעליה (עד 3R) שכבת האצה ×(1 + 0.25·e^(−Δz/0.3R)). Hc, Lc = 0.9R ו-R מ-ASHRAE Handbook Fundamentals
 *  (Airflow around buildings; Wilson 1979). Lc = 0.9R נבדק (06.12.2026) מול מדידה: קובייה בשכבת גבול טורבולנטית – הזרם נצמד לגג בחציון
 *  0.85–0.98h משפת הגג הקדמית (Hearst ואח' 2016, J. Fluid Mech. 804, טבלה 2: x̃t/h = 0.35–0.48 ממרכז הקובייה), שגיאה 0.05h – לא שונה.
 *  זהה ל-H4 ב-physics/src/wind.js (נבדק מול המודול). מקורב: 0.3 ו-0.25 מספרים עגולים מונחים
 *  (לא הותאמו למדידה); ASHRAE: מערבולות במעלה הזרם יכולות לקצר את האזורים עד חצי; מצולע → היטל מלבני כמו ב-H2.
 *  מחזיר את מקדם המהירות (1 = לא מעל הגג); o.roof = 0 (לא), 1 (בועת היפרדות), 2 (שכבת האצה). */
SIM.roofFactor = function (x, y, z, b, flowAz, o) {
  if (o) o.roof = 0;
  const h = b.top - (b.base || 0), yy = y - (b.base || 0); if (!(h > 0) || !(yy > h)) return 1;
  if (b.minx !== undefined && (x < b.minx || x > b.maxx || z < b.minz || z > b.maxz)) return 1;
  const p = b.p, n = b.n; let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; }
  if (!inside) return 1;
  const ux = Math.sin(flowAz), uz = -Math.cos(flowAz), px = -uz, pz = ux, cx = b.cx, cz = b.cz; let aMin = 1e9, cMin = 1e9, cMax = -1e9;
  for (let i = 0; i < n; i++) { const dx = p[i * 2] - cx, dz = p[i * 2 + 1] - cz, a = dx * ux + dz * uz, c = dx * px + dz * pz;
    if (a < aMin) aMin = a; if (c < cMin) cMin = c; if (c > cMax) cMax = c; }
  const R = SIM.ashraeR(h, cMax - cMin), dzRoof = yy - h, fromUpwind = (x - cx) * ux + (z - cz) * uz - aMin;
  if (dzRoof < 0.22 * R && fromUpwind < 0.9 * R) { if (o) o.roof = 1; return 0.3; }
  if (dzRoof < 3 * R) { if (o) o.roof = 2; return 1 + 0.25 * Math.exp(-dzRoof / (0.3 * R)); }
  return 1;
};
/** H5 – תיעול ברחוב ("קניון"): קרן דו־ממדית מהנקודה לרוחב הרוח, עד 60 מ', אל צלעות מצולעי בניינים גבוהים מהנקודה. זהה לקרן של physics/src/wind.js.
 *  מחזיר את הבניין הקרוב (או null); SIM._ray = {t, ex, ez} – מרחק וכיוון הצלע (יחידה). */
SIM.CANYON_R = 60;
const RAY = { t: 0, ex: 0, ez: 0 };
SIM.canyonRay = function (x, z, y, dx, dz, list) {
  let bt = SIM.CANYON_R, best = null, bex = 0, bez = 0;
  for (const b of list) {
    if (!(b.top > y)) continue;
    if (b.minx - x > bt || x - b.maxx > bt || b.minz - z > bt || z - b.maxz > bt) continue;
    const p = b.p, n = b.n;
    for (let i = 0; i < n; i++) {
      const j = i + 1 < n ? i + 1 : 0, ax = p[i * 2], az = p[i * 2 + 1], ex = p[j * 2] - ax, ez = p[j * 2 + 1] - az;
      const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) continue;
      const wx = ax - x, wz = az - z, t = (wx * ez - wz * ex) / den, s = (wx * dz - wz * dx) / den;   // P + t·d = A + s·e
      if (s < 0 || s > 1 || !(t > 0) || t >= bt) continue;
      bt = t; best = b; bex = ex; bez = ez;
    }
  }
  if (best) { const l = Math.hypot(bex, bez) || 1; RAY.t = bt; RAY.ex = bex / l; RAY.ez = bez / l; }
  return best;
};
/** H5 של המודול הקנוני (Oke 1988, Energy & Buildings 11:103): קירות משני צידי הרוח (≤60 מ' כל צד) וציר הרחוב קרוב לכיוון הרוח (|cos|>0.7) →
 *  מהירות ×(1 + 0.3·k·min(1, H/W)), k = (|cos|−0.7)/0.3, והכיוון מוסט אל ציר הרחוב במשקל k. H = הנמוך משני הקירות (מעל הקרקע g), W = רוחב הרחוב.
 *  מקורב: 0.3 ו-0.7 מספרים עגולים מונחים (לא הותאמו למדידה); ציר הרחוב = כיוון הצלע הקרובה בצד אחד. מחזיר null אם אין תיעול, אחרת out = {f, x, z, k, w, h}. */
SIM.canyonAt = function (x, y, z, flowAz, list, g, out) {
  const ux = Math.sin(flowAz), uz = -Math.cos(flowAz), px = -uz, pz = ux;
  const bL = SIM.canyonRay(x, z, y, px, pz, list); if (!bL) return null;
  const tL = RAY.t, tx = RAY.ex, tz = RAY.ez;
  const bR = SIM.canyonRay(x, z, y, -px, -pz, list); if (!bR) return null;
  const Wd = tL + RAY.t, g0 = Math.max(g || 0, 0), H = Math.min(bL.top, bR.top) - g0;
  const al = tx * ux + tz * uz, a = Math.abs(al); if (!(a > 0.7)) return null;
  const k = (a - 0.7) / 0.3, sg = al >= 0 ? 1 : -1;
  let dX = ux * (1 - k) + tx * sg * k, dZ = uz * (1 - k) + tz * sg * k; const nn = Math.hypot(dX, dZ) || 1;
  out = out || {}; out.f = 1 + 0.3 * k * Math.min(1, H / Wd); out.x = dX / nn; out.z = dZ / nn; out.k = k; out.w = Wd; out.h = H;
  return out;
};
const CAN = {}, LEEO = {};
/** רוח מקומית (מ'/ש') בנקודה. world = { H(x,z), near(x,z,r) → בניינים {top,base,p,n,cx,cz,minx..}, edge(b,x,z) → {d,px,pz} }.
 *  מחזיר out = {x,y,z, speed, canopy, info} */
SIM.windAt = function (x, y, z, t, world, out) {
  out = out || {}; const w = SIM.weather;
  const flowAz = ((w.windFrom + 180) % 360) * D2R;                     // כיוון זרימה (לאן)
  let ux = Math.sin(flowAz), uz = -Math.cos(flowAz);
  const g = world.H(x, z), zag = Math.max(0.3, y - Math.max(g, 0));
  // בניינים סביב (רדיוס 40 מ'): גובה ממוצע/מקסימלי → הסטת גובה אפס d ≈ 0.7·H̄
  let hs = 0, n = 0, hmax = 0, nearB = null, nearD = 1e9;
  const list = world.near(x, z, 40);
  for (const b of list) { const h = b.top - Math.max(g, 0); hs += h; n++; if (h > hmax) hmax = h; }
  const hm = n ? hs / n : 0;
  const sea = !n && world.isSea ? world.isSea(x, z) : false;               // מעל הים (בלי בניינים סביב): חספוס צ'רנוק
  let U = SIM.meanWind(w.windSpeed, zag, hm, sea);                              // פרופיל ממוצע – זהה למודול הקנוני physics/src/wind.js
  // צל רוח מאחורי בניינים (H2 של המודול הקנוני physics/src/wind.js, ASHRAE/Wilson 1979): מחפשים עד 150 מ' (סוף ההתאוששות Lr+4R = 5.4R; במגדל 30×100 מ' ≈ 240 – נחתך; מקורב)
  // + חזית הרוח (H3): המקדם הקטן מכל הבניינים קובע (כמו במודול הקנוני), והזרימה האנכית של H3 מצטברת מכל החזיתות
  let lee = 1, cav = false, ww = false, vy = 0, rsep = 1, rup = 1, roof = 0; const far = world.near(x, z, SIM.LEE_R);
  for (const b of far) {
    LEEO.cav = false; const k = SIM.leeFactor(x, y, z, b, flowAz, LEEO); if (k < lee) { lee = k; cav = LEEO.cav; ww = false; }
    const kw = SIM.windwardFactor(x, y, z, b, flowAz, LEEO); vy += LEEO.vy; if (kw < lee) { lee = kw; cav = false; ww = true; }
    const kr = SIM.roofFactor(x, y, z, b, flowAz, LEEO); if (LEEO.roof === 1) { if (kr < rsep) rsep = kr; } else if (LEEO.roof === 2 && kr > rup) rup = kr;
  }
  // מעל גג (H4): בועת ההיפרדות מקטינה (min); שכבת ההאצה רק כשאין הקטנה אחרת (צל/חזית של בניין גבוה יותר) – כלל דטרמיניסטי;
  // במודול הקנוני התוצאה במקרה נדיר כזה תלויה בסדר הבניינים ברשימה (מקורב)
  if (rsep < 1) { roof = 1; if (rsep < lee) { lee = rsep; cav = false; ww = false; } } else if (rup > 1 && lee === 1) { roof = 2; lee = rup; }
  // תיעול ברחוב (H5, Oke 1988) – כמו במודול הקנוני: לא בחלל ההיפוך, לא מול חזית הרוח ולא מעל גג. מקורב (ראו SIM.canyonAt)
  let can = 1; out.canyon = 1; out.windward = ww; out.roof = roof;
  if (!cav && !ww && !roof && SIM.canyonAt(x, y, z, flowAz, far, g, CAN)) { ux = CAN.x; uz = CAN.z; can = CAN.f; U *= can; out.canyon = can; }
  // H3: זרימה אנכית (אחרי המקדם, לפני שכבת הקיר – אי־חדירה מגבילה רק את הרכיב הניצב לקיר). ליד הקרקע ×min(1, z/3) – אין זרימה דרך הקרקע
  // (אותו כלל שהמודול הקנוני מחיל על המשב האנכי; ב-H3 הקנוני אין דעיכה כזו – כאן הוספה, מקורבת: הזרם היורד הופך בפועל לזרימה אופקית לאורך הקרקע)
  const wv = vy * U * lee * Math.min(1, zag / 3);
  let canopy = 0, wk = 0, wnx = 0, wnz = 0;                                // wk: משקל שכבת הקיר (1 על הקיר, 0 ב-14 מ'), wn: נורמל מהקיר
  if (n && zag < hmax) {                                                   // בתוך חופת הבניינים (ההאטה כבר בפרופיל החופה)
    canopy = 1;
    for (const b of list) { if (y > b.top) continue; const e = world.edge(b, x, z); if (e.d < nearD) { nearD = e.d; nearB = e; } }
    if (nearB && nearD < 14) {                                             // תיעול לאורך הקיר הקרוב
      // רכיב ניצב: ×(1−k) → 0 על פני הקיר (תנאי אי־חדירה u·n = 0 של קיר מוצק). רכיב מקביל: ×(1+0.3k) – מקורב (מספר עגול מונח, כמו H5 ב-physics/src/wind.js).
      // מקורב: עובי שכבת הקיר 14 מ' ודעיכה ליניארית – מונחים, לא נמדדו. (עד 02.12.2026 הרכיב הניצב היה ×(1−0.65k): 35% מהרוח "נכנסה" לקיר.)
      let tx = x - nearB.px, tz = z - nearB.pz; const l = Math.hypot(tx, tz) || 1; const nx = tx / l, nz = tz / l;   // נורמל מהקיר
      const ex = -nz, ez = nx; const par = ux * ex + uz * ez, perp = ux * nx + uz * nz; const k = 1 - nearD / 14;
      wk = k; wnx = nx; wnz = nz;
      const pf = Math.max(1, (1 + 0.3 * k) / can);                       // בתוך רחוב מתועל: ההאצה לאורך הקיר = max(תיעול, קיר) – לא מכפלה (אותה הנחת Oke פעמיים)
      const fx = ex * par * pf + nx * perp * (1 - k), fz = ez * par * pf + nz * perp * (1 - k);
      const fl = Math.hypot(fx, fz), mag = Math.hypot(par * pf, perp * (1 - k)); if (fl > 1e-12) { ux = fx / fl; uz = fz / fl; } U *= mag;
    }
  }
  U *= lee; out.lee = lee;
  const fx0 = Math.sin(flowAz), fz0 = -Math.cos(flowAz);                     // ξ, η לפי כיוון הרוח הכללי (לא המתועל) – השדה הקפוא לא זז עם הקיר
  SIM.gustAt(x * fx0 + z * fz0, -x * fz0 + z * fx0, y, zag, t, w.windSpeed, SIM.turbScale(w.gust, w.windSpeed), gTmp);
  const px = -uz, pz = ux;                                                // u' לאורך הזרימה המקומית, v' רוחבי לה
  let gx = ux * gTmp.u + px * gTmp.v, gz = uz * gTmp.u + pz * gTmp.v; const vert = gTmp.w;
  if (wk > 0) { const gn = gx * wnx + gz * wnz; gx -= gn * wk * wnx; gz -= gn * wk * wnz; }   // גם המשב לא חודר לקיר: רכיבו הניצב ×(1−k) ("חסימה" – Hunt & Graham 1978, JFM 84:209; דעיכה ליניארית מקורבת)
  out.x = ux * U + gx; out.z = uz * U + gz; out.y = vert + wv; out.vy = wv; out.mean = U; out.gu = gTmp.u; out.gv = gTmp.v; out.gw = gTmp.w; out.speed = Math.hypot(out.x, out.y, out.z); out.canopy = canopy; out.hm = hm; out.sea = sea;
  return out;
};

// ---------------- 3. רחפן
// rho = צפיפות הייחוס (ISA בפני הים) של tw ו-cdaH; בטיסה הצפיפות המקומית מ-SIM.airDensity(גובה, מזג אוויר): גרר ∝ ρ, דחף מרבי ∝ ρ
// (מדחף בסיבובים מרביים: T = C_T·ρ·n²·D⁴ – תורת המדחף; מקורב: C_T קבוע, בלי תלות של המנוע בטמפרטורה). מסה, דחף לריחוף – ללא שינוי.
SIM.DRONE = { mass: 0.9, tw: 2.2, cdaH: 0.018, cdaV: 0.035, rho: 1.225, maxTilt: 35 * D2R, tau: 0.12, yawRate: 120 * D2R, vUp: 5, vDn: 3.5, vMaxGPS: 14, kv: 0.09, kz: 4, r: 0.35, cRotor: 0.12, ki: 0.12 };   // cRotor: גרר רוטור ליניארי (blade flapping) נ'·ש'/מ' בריחוף
/** כיוון הדחף (ציר "מעלה" של הגוף) אחרי pitch ואז roll – וקטור יחידה מדויק (כמו rotateX(−pitch)·rotateZ(roll) בציור).
 *  f = רכיב קדימה, r = ימינה, y = מעלה. f² + r² + y² = 1 לכל זווית. */
SIM.tiltUp = (p, r) => ({ f: -Math.sin(p) * Math.cos(r), r: Math.sin(r), y: Math.cos(p) * Math.cos(r) });
/** הגבלת הטיה כוללת: θ = acos(cos p · cos r) ≤ max, באותו כיוון (כמו בבקרי טיסה – מגבלה על הזווית הכוללת, לא לכל ציר בנפרד). */
SIM.limitTilt = function (p, r, max) {
  const u = SIM.tiltUp(p, r); if (u.y >= Math.cos(max)) return [p, r];
  const hl = Math.hypot(u.f, u.r) || 1, k = Math.sin(max) / hl, uf = u.f * k, ur = u.r * k, uy = Math.cos(max);
  return [Math.atan2(-uf, uy), Math.asin(ur)];
};
/** ATTI: הטיה כוללת = |מקל|·max בכיוון המקל (ix ימינה, iy קדימה) → [pitch, roll]. */
SIM.tiltFromStick = function (ix, iy, max) {
  const m = Math.hypot(ix, iy); if (m < 1e-9) return [0, 0];
  const th = Math.min(1, m) * max, uf = Math.sin(th) * iy / m, ur = Math.sin(th) * ix / m;
  return [Math.atan2(-uf, Math.cos(th)), Math.asin(ur)];
};
SIM.newDrone = (x, y, z, yaw) => ({ x, y, z, vx: 0, vy: 0, vz: 0, yaw: yaw || 0, pitch: 0, roll: 0, thrust: 0, landed: true, gps: true, wind: { x: 0, y: 0, z: 0, speed: 0 }, air: 0, hit: 0, acc: 0 });
/** צעד רחפן. inp: {x,y (−1..1 מקל), up, down, yawIn}. world כמו ב-windAt + collide(x,z,r,y0,y1), floor(x,z,y) */
SIM.stepDrone = function (s, inp, dt, t, world) {
  const P = SIM.DRONE, g = 9.81, h = 1 / 120;
  const rho = SIM.airDensity(s.y).rho, sg = rho / P.rho; s.rho = rho;   // פעם אחת לקריאה (הגובה משתנה בס"מ בין צעדים)
  s.acc += Math.min(dt, 0.1);
  while (s.acc >= h) { s.acc -= h; t += h;
    SIM.windAt(s.x, s.y, s.z, t, world, s.wind);
    // מקל עגול: עוצמה ≤ 1 (אלכסון במקלדת לא נותן √2)
    const sm = Math.hypot(inp.x || 0, inp.y || 0), sk = sm > 1 ? 1 / sm : 1, ix = (inp.x || 0) * sk, iy = (inp.y || 0) * sk;
    // יעדי זווית: GPS = בקר מהירות (כמו מצב "רגיל" ברחפנים מסחריים), ATTI = המקל קובע זווית ישירות (הרוח מסיחה)
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
    let tp, tr;
    if (s.gps) { const vfT = iy * P.vMaxGPS, vrT = ix * P.vMaxGPS;   // מהירות יעד במסגרת הרחפן
      const vf = s.vx * sy + s.vz * cy, vr = -s.vx * cy + s.vz * sy;
      const ef = vfT - vf, er = vrT - vr; if (!s.landed) { s.iF = Math.max(-3, Math.min(3, (s.iF || 0) + ef * h)); s.iR = Math.max(-3, Math.min(3, (s.iR || 0) + er * h)); }   // PI: מבטל סחיפה ברוח קבועה
      tp = -Math.max(-P.maxTilt, Math.min(P.maxTilt, P.kv * ef * 3 + P.ki * (s.iF || 0))); tr = Math.max(-P.maxTilt, Math.min(P.maxTilt, P.kv * er * 3 + P.ki * (s.iR || 0))); }
    else { s.iF = s.iR = 0; }
    if (!s.gps) {
      [tp, tr] = SIM.tiltFromStick(ix, iy, P.maxTilt); }
    [tp, tr] = SIM.limitTilt(tp, tr, P.maxTilt);
    const a = 1 - Math.exp(-h / P.tau); s.pitch += (tp - s.pitch) * a; s.roll += (tr - s.roll) * a;   // תגובת זווית מסדר ראשון
    s.yaw -= (inp.yawIn || 0) * P.yawRate * h;
    // דחף: בקר מהירות אנכית, מוגבל ל-T/W
    const vzT = inp.up ? P.vUp : inp.down ? -P.vDn : 0;
    const cosT = Math.cos(s.pitch) * Math.cos(s.roll);
    let T = P.mass * (g + P.kz * (vzT - s.vy)) / Math.max(0.5, cosT); T = Math.max(0, Math.min(P.mass * g * P.tw * sg, T));
    if (s.landed && !inp.up) T = 0;
    s.thrust = T;
    // וקטור הדחף: ציר "מעלה" של הגוף אחרי yaw→pitch→roll. pitch<0 = אף למטה → תאוצה קדימה
    const fwdX = sy, fwdZ = cy, rtX = -cy, rtZ = sy;
    const U = SIM.tiltUp(s.pitch, s.roll), ux = U.f * fwdX + U.r * rtX, uz = U.f * fwdZ + U.r * rtZ, uy = U.y;
    // גרר ריבועי על המהירות היחסית לאוויר
    const rx = s.vx - s.wind.x, ry = s.vy - s.wind.y, rz = s.vz - s.wind.z, rh = Math.hypot(rx, rz);
    const kr = P.cRotor * T / (P.mass * g);   // גרר רוטור יחסי לדחף
    const fdx = -0.5 * rho * P.cdaH * rh * rx - kr * rx, fdz = -0.5 * rho * P.cdaH * rh * rz - kr * rz, fdy = -0.5 * rho * P.cdaV * Math.abs(ry) * ry;   // kr: גרר רוטור ∝ דחף (מקורב, בלי תלות ב-ρ)
    s.air = Math.hypot(rx, ry, rz);
    if (!s.landed || T > P.mass * g) {
      s.vx += (T * ux + fdx) / P.mass * h; s.vz += (T * uz + fdz) / P.mass * h; s.vy += ((T * uy + fdy) / P.mass - g) * h;
      s.landed = false;
    }
    let nx = s.x + s.vx * h, ny = s.y + s.vy * h, nz = s.z + s.vz * h;
    const c = world.collide(nx, nz, P.r, ny - 0.1, ny + 0.15);
    if (c.hit) { const vn = s.vx * c.nx + s.vz * c.nz; if (vn < 0) { s.hit = Math.max(s.hit, -vn); s.vx -= 1.4 * vn * c.nx; s.vz -= 1.4 * vn * c.nz; } nx = c.x; nz = c.z; }
    const fl = Math.max(world.floor(nx, nz, ny + 0.3), 0);
    if (ny <= fl) { ny = fl; if (s.vy < 0) { if (s.vy < -4) s.hit = Math.max(s.hit, -s.vy); s.vy = 0; } if (T < P.mass * g * 1.02) { s.landed = true; s.vx *= 0.8; s.vz *= 0.8; s.pitch *= 0.8; s.roll *= 0.8; } }
    s.x = nx; s.y = ny; s.z = nz;
  }
  return s;
};

G.SIM = SIM;
if (typeof module !== 'undefined') module.exports = SIM;
})(typeof window !== 'undefined' ? window : globalThis);
