// audio-core.js — מחלקת הקול, לוח היזם / עולם תאום של ישראל
// פונקציות טהורות בלבד (בלי Web Audio) — רצות גם ב-Node לבדיקות.
// מוסכמת צירים (כמו weather.js / game): x = מזרח, y = למעלה, z = דרום. מרחקים במטרים, מהירות במ/ש.

export const SPEED_OF_SOUND = 343;
const _hasOwn = Object.prototype.hasOwnProperty;
const _deepFreeze = o => {
  if (!o || typeof o !== 'object' || Object.isFrozen(o)) return o;
  Object.freeze(o);
  for (const k of Object.keys(o)) _deepFreeze(o[k]);
  return o;
};
const _num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
export const clamp = (v, a, b) => (typeof v !== 'number' || !Number.isFinite(v) ? a : v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => {
  const aS = _num(a, 0), bS = _num(b, aS), tS = _num(t, 0);
  return aS + (bS - aS) * tS;
};
export const dbToGain = db => (typeof db !== 'number' || !Number.isFinite(db) ? 1 : Math.pow(10, clamp(db, -240, 60) / 20));
export const gainToDb = g => 20 * Math.log10(Math.max(1e-12, _num(g, 1e-12)));

/** PRNG דטרמיניסטי (mulberry32) — כל הרעש והאירועים האקראיים נגזרים ממנו, אין Math.random. */
export function rng(seed = 27) {
  let a = (typeof seed === 'number' && Number.isFinite(seed) ? seed : 27) >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- מצבי תנועה ----------
export const MODES = _deepFreeze(['walk', 'car', 'helicopter', 'jetpack', 'drone', 'jet', 'spaceship', 'boat']);
export const MODE_ALIAS = _deepFreeze({ heli: 'helicopter', chopper: 'helicopter', foot: 'walk', ship: 'spaceship', plane: 'jet', uav: 'drone' });
export const normMode = m => { const k = typeof m === 'string' ? m.toLowerCase() : (typeof m === 'number' ? String(m) : ''); return _hasOwn.call(MODE_ALIAS, k) ? MODE_ALIAS[k] : k; };

/** פרמטרי מרחב לכל רכב: refDistance (בו העוצמה = 1), maxDistance, עדיפות, עוצמה בסיסית. */
export const VEHICLE_SPATIAL = _deepFreeze({
  walk:       { ref: 1.5, max: 60,   priority: 2, loud: 0.5 },
  car:        { ref: 6,   max: 600,  priority: 3, loud: 1.0 },
  helicopter: { ref: 40,  max: 4000, priority: 4, loud: 1.0 },
  jetpack:    { ref: 8,   max: 900,  priority: 3, loud: 1.0 },
  drone:      { ref: 2.5, max: 250,  priority: 2, loud: 0.7 },
  jet:        { ref: 80,  max: 9000, priority: 5, loud: 1.0 },
  spaceship:  { ref: 25,  max: 3000, priority: 4, loud: 0.9 },
  boat:       { ref: 10,  max: 1500, priority: 3, loud: 1.0 },
});

// ---------- רכב: מהירות → הילוך → סל"ד → תדר הצתה ----------
export const CAR = _deepFreeze({
  wheelR: 0.31, finalDrive: 3.9, gears: [3.5, 2.1, 1.45, 1.1, 0.87, 0.7],
  idle: 800, redline: 6500, shiftUp: 5600, shiftDown: 1900, cylinders: 4,
});
/** מחזיר {gear (1..6), rpm}. הילוך אוטומטי עם היסטרזיס (prevGear). מתחת ל-5 מ/ש — מצמד מחליק: הגז מעלה סל"ד. */
export function carRpm(speed, throttle = 0, prevGear = 1, cfg = CAR) {
  const C = (cfg && typeof cfg === 'object') ? cfg : CAR;
  const gears = Array.isArray(C.gears) && C.gears.length ? C.gears : CAR.gears;
  const wheelR = Number.isFinite(C.wheelR) && C.wheelR > 0 ? C.wheelR : CAR.wheelR;
  const finalDrive = Number.isFinite(C.finalDrive) && C.finalDrive > 0 ? C.finalDrive : CAR.finalDrive;
  const idle = Number.isFinite(C.idle) ? C.idle : CAR.idle;
  const redline = Number.isFinite(C.redline) ? C.redline : CAR.redline;
  const shiftUp = Number.isFinite(C.shiftUp) ? C.shiftUp : CAR.shiftUp;
  const shiftDown = Number.isFinite(C.shiftDown) ? C.shiftDown : CAR.shiftDown;
  const v = Number.isFinite(speed) ? Math.abs(speed) : 0, th = clamp(throttle, 0, 1);
  const wheelRpm = (v / (2 * Math.PI * wheelR)) * 60;
  const rpmIn = g => wheelRpm * (Number.isFinite(gears[g - 1]) ? gears[g - 1] : 1) * finalDrive;
  let g = clamp((Number.isFinite(prevGear) ? prevGear | 0 : 1) || 1, 1, gears.length);
  while (g < gears.length && rpmIn(g) > shiftUp) g++;
  while (g > 1 && rpmIn(g) < shiftDown && rpmIn(g - 1) < shiftUp * 0.92) g--;
  let rpm = rpmIn(g);
  const slip = idle + th * 2200 * clamp(1 - v / 5, 0, 1); // זינוק מעמידה
  rpm = Math.max(rpm, slip, idle);
  return { gear: g, rpm: Math.min(rpm, redline) };
}
/** מנוע 4 פעימות: הצתה כל 2 סיבובים לכל צילינדר → rpm/60 · cyl/2 (4 צילינדרים: 800 סל"ד → 26.7 הרץ). */
export const firingHz4 = (rpm, cyl = 4) => ((Number.isFinite(rpm) ? Math.max(0, rpm) : 0) / 60) * ((Number.isFinite(cyl) && cyl > 0 ? cyl : 4) / 2);
/** 2 פעימות (מנוע חיצוני): הצתה כל סיבוב → rpm/60 · cyl. */
export const firingHz2 = (rpm, cyl = 3) => ((Number.isFinite(rpm) ? Math.max(0, rpm) : 0) / 60) * (Number.isFinite(cyl) && cyl > 0 ? cyl : 3);

// ---------- מסוק ----------
export const HELI = _deepFreeze({ rotorRpm: 390, blades: 4, tailRatio: 5.4, tailBlades: 2 });
/** סל"ד רוטור: במצב פעיל קבוע כמעט (גוברנר), יורד קלות בקולקטיב גבוה. spool 0..1 בזמן הנעה. */
export const heliRotorRpm = (collective = 0.5, spool = 1, cfg = HELI) => {
  const C = (cfg && typeof cfg === 'object') ? cfg : HELI;
  return (Number.isFinite(C.rotorRpm) ? C.rotorRpm : HELI.rotorRpm) * clamp(spool, 0, 1) * (1.02 - 0.04 * clamp(collective, 0, 1));
};
/** תדר מעבר להבים (blade-pass) = rpm/60 · מספר להבים (390·4/60 = 26 הרץ). */
export const bladePassHz = (rotorRpm, blades = HELI.blades) => ((Number.isFinite(rotorRpm) ? Math.max(0, rotorRpm) : 0) / 60) * (Number.isFinite(blades) && blades > 0 ? blades : HELI.blades);

// ---------- רחפן ----------
export const DRONE = _deepFreeze({ rpmMax: 14000, blades: 2, idleThrust: 0.06 });
/** דחף ∝ rpm² ⇒ rpm ∝ √דחף. thrust 0..1 של דחף מקסימלי; מחזיר תדר מעבר להבים. */
export function droneMotorHz(thrust, cfg = DRONE) {
  const C = (cfg && typeof cfg === 'object') ? cfg : DRONE;
  const t = Math.max(Number.isFinite(C.idleThrust) ? C.idleThrust : DRONE.idleThrust, clamp(thrust, 0, 1));
  return ((Number.isFinite(C.rpmMax) ? C.rpmMax : DRONE.rpmMax) * Math.sqrt(t) / 60) * (Number.isFinite(C.blades) ? C.blades : DRONE.blades);
}

// ---------- סילון ----------
/** סיבוב טורבינה N1 (0.2 בסרק → 1.0): מסנן מסדר ראשון, האצה איטית (≈2.5 ש') מהאטה (≈1.6 ש'). */
export function jetSpool(n1, throttle, dt) {
  const cur = clamp(n1, 0, 1.1);
  if (!Number.isFinite(dt) || dt <= 0) return cur;
  const target = 0.2 + 0.8 * clamp(throttle, 0, 1);
  const tau = target > cur ? 2.5 : 1.6;
  return cur + (target - cur) * (1 - Math.exp(-dt / tau));
}
export const jetWhineHz = n1 => 700 + 3300 * clamp(n1, 0, 1.1);

// ---------- סירה (מנוע חיצוני 3 צילינדרים, 2 פעימות) ----------
export const BOAT = _deepFreeze({ idle: 900, max: 5800, cylinders: 3 });
export function boatRpm(throttle, cfg = BOAT) {
  const C = (cfg && typeof cfg === 'object') ? cfg : BOAT;
  const idle = Number.isFinite(C.idle) ? C.idle : BOAT.idle;
  const max = Number.isFinite(C.max) && C.max >= idle ? C.max : Math.max(idle, BOAT.max);
  return idle + (max - idle) * Math.pow(clamp(throttle, 0, 1), 0.8);
}

// ---------- חללית ----------
export const spaceshipHz = throttle => 48 * (1 + 0.6 * clamp(throttle, 0, 1));

// ---------- מרחק ----------
/** זהה לנוסחאות מפרט W3C של PannerNode: inverse / linear / exponential. */
export function distanceGain(d, opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const model = o.model || 'inverse';
  const refSafe = Number.isFinite(o.ref) && o.ref > 0 ? o.ref : 1;
  const maxSafe = Number.isFinite(o.max) && o.max >= refSafe ? o.max : Math.max(refSafe, 10000);
  const rollSafe = Number.isFinite(o.rolloff) && o.rolloff >= 0 ? o.rolloff : 1;
  const dSafe = Number.isFinite(d) ? d : refSafe;
  if (model === 'linear') {
    const dd = clamp(dSafe, refSafe, maxSafe);
    return maxSafe === refSafe ? 1 : clamp(1 - rollSafe * (dd - refSafe) / (maxSafe - refSafe), 0, 1);
  }
  const dd = Math.max(dSafe, refSafe);
  if (model === 'exponential') return Math.pow(dd / refSafe, -rollSafe);
  return refSafe / (refSafe + rollSafe * (dd - refSafe));
}
/** בליעת אוויר (קירוב): מעל ~100 מ' הגבוהים נחלשים. מחזיר תדר חיתוך למסנן low-pass. */
export const airAbsorptionCutoff = d => (!Number.isFinite(d) ? 20000 : clamp(20000 / (1 + Math.max(0, d) / 350), 900, 20000));
/** הסתרה: occ = מספר בניינים בקו הראייה (0, 1, 2+). בניין אחד: low-pass ‏1 ק"הרץ ו- −6dB; כל בניין נוסף מוריד עוד. */
export const occlusionCutoff = occ => (!Number.isFinite(occ) || occ <= 0 ? 20000 : clamp(1000 / Math.pow(1.8, occ - 1), 300, 1000));
export const occlusionGain = occ => (!Number.isFinite(occ) || occ <= 0 ? 1 : clamp(dbToGain(-6 * Math.min(occ, 3)), 0.12, 1));

/** דופלר: f' = f·(c + vL·u)/(c + vS·u), u = וקטור יחידה מהמאזין אל המקור. מוגבל ל-[0.5, 2]. */
export function dopplerFactor(sp, sv, lp, lv, c = SPEED_OF_SOUND) {
  if (!sp || !lp || !sv || !lv) return 1;
  if (!Number.isFinite(sp.x) || !Number.isFinite(sp.y) || !Number.isFinite(sp.z)
    || !Number.isFinite(lp.x) || !Number.isFinite(lp.y) || !Number.isFinite(lp.z)) return 1;
  const cSafe = Number.isFinite(c) && c > 0 ? c : SPEED_OF_SOUND;
  const dx = sp.x - lp.x, dy = sp.y - lp.y, dz = sp.z - lp.z;
  const d = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(d) || d < 1e-3) return 1;
  const ux = dx / d, uy = dy / d, uz = dz / d;
  const fn = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const vl = clamp(fn(lv.x) * ux + fn(lv.y) * uy + fn(lv.z) * uz, -0.9 * cSafe, 0.9 * cSafe);
  const vs = clamp(fn(sv.x) * ux + fn(sv.y) * uy + fn(sv.z) * uz, -0.9 * cSafe, 0.9 * cSafe);
  return clamp((cSafe + vl) / (cSafe + vs), 0.5, 2);
}

// ---------- מזג אוויר → קול ----------
/** מקבל רשומה מנורמלת של weather.js (wind_10m_ms, gust_ms, precip_mm) או את הפלט של weatherToVisual (wind{x,z}, rain 0..1). */
export function weatherToAudio(w) {
  const rec = (w && typeof w === 'object') ? w : {};
  let wind = 0;
  if (typeof rec.wind_10m_ms === 'number' && Number.isFinite(rec.wind_10m_ms)) wind = Math.max(0, rec.wind_10m_ms);
  else if (rec.wind && typeof rec.wind === 'object') wind = Math.hypot(Number.isFinite(rec.wind.x) ? rec.wind.x : 0, Number.isFinite(rec.wind.z) ? rec.wind.z : 0);
  else if (typeof rec.wind === 'number' && Number.isFinite(rec.wind)) wind = Math.max(0, rec.wind);
  const gustRaw = (typeof rec.gust_ms === 'number' && Number.isFinite(rec.gust_ms)) ? rec.gust_ms : wind * 1.4;
  const gust = Math.max(wind, gustRaw);
  let rain = 0;
  if (typeof rec.rain === 'number' && Number.isFinite(rec.rain)) rain = clamp(rec.rain, 0, 1);
  else if (typeof rec.precip_mm === 'number' && Number.isFinite(rec.precip_mm)) rain = rec.precip_mm <= 0.05 ? 0 : Math.min(1, Math.log1p(rec.precip_mm) / Math.log1p(10));
  const day = rec.day ?? rec.is_day ?? true;
  // daylight 0..1: כמה אור יום יש (לציוץ הציפורים). בלי ערך מפורש: 1 ביום, 0 בלילה.
  const daylight = typeof rec.daylight === 'number' && Number.isFinite(rec.daylight) ? clamp(rec.daylight, 0, 1) : (day !== false ? 1 : 0);
  return { wind, gust, rain, day: day !== false, daylight };
}
/** אור יום לפי גובה השמש (מעלות): 0 מתחת ל-−6° (סוף דמדומים אזרחיים), 1 מעל +6°, מעבר חלק ביניהם (מקהלת השחר והשקיעה). */
export function daylightOf(sunElevationDeg) { return typeof sunElevationDeg === 'number' && Number.isFinite(sunElevationDeg) ? clamp((sunElevationDeg + 6) / 12, 0, 1) : 1; }
/** רוח: שקט מתחת ל-1 מ/ש, רוויה ~18 מ/ש. מחזיר עוצמה ומרכז מסנן (משב מעלה את הגובה). gustPhase 0..1. */
export function windParams(windMs, gustMs, gustPhase = 0) {
  const wS = Number.isFinite(windMs) ? Math.min(200, Math.max(0, windMs)) : 0;
  const gS = Number.isFinite(gustMs) ? Math.min(200, Math.max(gS_fallback(wS), gustMs)) : wS;
  const v = Math.max(0, wS + (Math.max(gS, wS) - wS) * clamp(gustPhase, 0, 1));
  const gain = clamp(Math.pow(Math.max(0, v - 0.8) / 17, 1.3), 0, 1) * 0.55;
  return { gain, cutoff: clamp(250 + 95 * v, 250, 20000), whistle: clamp((v - 9) / 10, 0, 1) * 0.12, v };
}
function gS_fallback(w) { return w; }
export const rainGain = r => 0.38 * Math.pow(clamp(r, 0, 1), 0.7);
/** גלים: עוצמה ~1 עד 25 מ' מקו המים, ~−20dB ב-300 מ'; הגבוהים נבלעים במרחק. */
export function waveParams(shoreDist) {
  if (typeof shoreDist !== 'number' || !Number.isFinite(shoreDist)) return { gain: 0, cutoff: 400 };
  const d = Math.max(0, shoreDist);
  return { gain: 0.42 / (1 + Math.max(0, d - 25) / 33), cutoff: clamp(4200 / (1 + d / 120), 300, 4200) };
}
/** שכבות עיר לפי מרחק לכביש ראשי / פארק / נמל (מטרים). */
export function areaMix(opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const mainRoad = o.mainRoad ?? Infinity, park = o.park ?? Infinity, port = o.port ?? Infinity;
  const f = (d, half) => (typeof d === 'number' && isFinite(d) ? 1 / (1 + Math.pow(Math.max(0, d) / half, 2)) : 0);
  return { traffic: f(mainRoad, 90), park: f(park, 60), port: f(port, 350) };
}

// ---------- צעדים ----------
export const SURFACES = _deepFreeze({
  asphalt:  { lp: 2400, hp: 200, decay: 0.04,  thump: 85,  thumpAmt: 0.6, grit: 0.06, ring: 0,    gain: 0.8 },
  concrete: { lp: 2800, hp: 220, decay: 0.035, thump: 100, thumpAmt: 0.55, grit: 0.05, ring: 0,    gain: 0.8 },
  tile:     { lp: 3600, hp: 300, decay: 0.03,  thump: 130, thumpAmt: 0.6, grit: 0.03, ring: 0.06, gain: 0.7 },
  wood:     { lp: 2500, hp: 120, decay: 0.07,  thump: 170, thumpAmt: 0.9, grit: 0.05, ring: 0,    gain: 0.85 },
  grass:    { lp: 3200, hp: 600, decay: 0.12, thump: 70,  thumpAmt: 0.15, grit: 0.9, ring: 0,    gain: 0.55 },
  sand:     { lp: 2800, hp: 500, decay: 0.16,  thump: 60,  thumpAmt: 0.2, grit: 1.0,  ring: 0,    gain: 0.6 },
  metal:    { lp: 9000, hp: 500, decay: 0.05,  thump: 120, thumpAmt: 0.4, grit: 0.05, ring: 0.6,  gain: 0.75 },
  water:    { lp: 2200, hp: 200, decay: 0.2,   thump: 50,  thumpAmt: 0.2, grit: 0.4,  ring: 0,    gain: 0.6, bubbles: 1 },
});
export const surfaceOf = s => (typeof s === 'string' && _hasOwn.call(SURFACES, s) ? s : 'asphalt');
/** אורך צעד: 0.7 מ' בהליכה → ~1.4 מ' בריצה (6 מ/ש). */
export const strideLength = speed => clamp(0.55 + 0.15 * Math.abs(_num(speed, 0)), 0.6, 1.5);

// ---------- שבת ----------
/** מצב שבת: רק אווירה (רוח, גשם, ים, ציפורים, עיר, צעדים). אין מוזיקה, התראות, ממשק, קול, מנועים. */
export const BUSES = _deepFreeze(['engines', 'ambience', 'ui', 'voice', 'music']);
export const SHABBAT_ALLOWED = Object.freeze({ ambience: true, engines: false, ui: false, voice: false, music: false });
export function busAllowed(bus, shabbat, allowed = SHABBAT_ALLOWED) {
  if (!shabbat) return true;
  const tbl = (allowed && typeof allowed === 'object') ? allowed : SHABBAT_ALLOWED;
  return typeof bus === 'string' && _hasOwn.call(tbl, bus) ? !!tbl[bus] : false;
}

// ---------- הקצאת ערוצים (Voice limiting) ----------
/**
 * candidates: [{id, score}] — score = עדיפות × עוצמה משוערת. קולות מתחת ל-minScore נכבים תמיד.
 * היסטרזיס: קול שכבר פעיל נשאר אם מועמד חדש לא עולה עליו בפקטור hysteresis.
 * fixed = מספר ערוצים תפוסים (one-shots שמתנגנים עכשיו).
 */
export function allocateVoices(candidates, opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const max = Number.isFinite(o.max) ? o.max : 16;
  const prevActive = o.prevActive instanceof Set ? o.prevActive : new Set();
  const hysteresis = Number.isFinite(o.hysteresis) && o.hysteresis > 0 ? o.hysteresis : 1.25;
  const minScore = Number.isFinite(o.minScore) ? o.minScore : 1e-3;
  const fixed = Number.isFinite(o.fixed) ? Math.max(0, o.fixed) : 0;
  const slots = Math.max(0, Math.floor(max - fixed));
  const clean = Array.isArray(candidates) ? candidates.filter(c => c && typeof c === 'object' && c.id != null) : [];
  const cmpId = (a, b) => {
    if (a === b) return 0;
    const sa = typeof a === 'symbol' ? a.toString() : (typeof a === 'string' || typeof a === 'number' ? String(a) : '');
    const sb = typeof b === 'symbol' ? b.toString() : (typeof b === 'string' || typeof b === 'number' ? String(b) : '');
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  };
  const list = clean.filter(c => Number.isFinite(c.score) && c.score >= minScore)
    .map(c => ({ ...c, eff: prevActive.has(c.id) ? c.score * hysteresis : c.score }))
    .sort((a, b) => b.eff - a.eff || cmpId(a.id, b.id));
  const active = new Set(list.slice(0, slots).map(c => c.id));
  const virtual = new Set(clean.filter(c => !active.has(c.id)).map(c => c.id));
  return { active, virtual };
}

// ---------- הסתרה ע"י בניינים ----------
function segAabb2(ax, az, bx, bz, b) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  const ax_ = [[-dx, ax - b.minx], [dx, b.maxx - ax], [-dz, az - b.minz], [dz, b.maxz - az]];
  for (const [p, q] of ax_) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [t0, t1];
}
function segSeg(ax, az, bx, bz, cx, cz, dx, dz) {
  if (!Number.isFinite(cx) || !Number.isFinite(cz) || !Number.isFinite(dx) || !Number.isFinite(dz)) return false;
  const r1 = bx - ax, r2 = bz - az, s1 = dx - cx, s2 = dz - cz, den = r1 * s2 - r2 * s1;
  if (Math.abs(den) < 1e-12) return false;
  const t = ((cx - ax) * s2 - (cz - az) * s1) / den, u = ((cx - ax) * r2 - (cz - az) * r1) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
function pip(p, n, x, z) {
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[2 * i], zi = p[2 * i + 1], xj = p[2 * j], zj = p[2 * j + 1];
    if (!Number.isFinite(xi) || !Number.isFinite(zi) || !Number.isFinite(xj) || !Number.isFinite(zj)) continue;
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
/**
 * כמה בניינים חוסמים את הקו מקור→מאזין. בניין = {minx,maxx,minz,maxz, top|h, base?, p?(Float32 x,z), n?}
 * (אותו מבנה כמו W27 של המשחק). בודק גם גובה: אם הקו עובר מעל הגג — לא חוסם.
 */
export function countOccluders(a, b, buildings) {
  if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z) ||
      !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.z)) return 0;
  if (!buildings || typeof buildings[Symbol.iterator] !== 'function') return 0;
  let n = 0;
  for (const B of buildings) {
    if (!B || !Number.isFinite(B.minx) || !Number.isFinite(B.maxx) || !Number.isFinite(B.minz) || !Number.isFinite(B.maxz)) continue;
    const t = segAabb2(a.x, a.z, b.x, b.z, B);
    if (!t) continue;
    const rawTop = B.top ?? ((Number.isFinite(B.base) ? B.base : 0) + (Number.isFinite(B.h) ? B.h : 10));
    const top = Number.isFinite(rawTop) ? rawTop : 10;
    const yAt = tt => a.y + (b.y - a.y) * tt;
    if (Math.min(yAt(t[0]), yAt(t[1])) >= top) continue;
    if (B.p && B.p.length >= 6) {
      const maxPts = Math.floor(B.p.length / 2);
      const m = Number.isFinite(B.n) && B.n >= 3 ? Math.min(Math.floor(B.n), maxPts) : maxPts;
      if (m >= 3) {
        const p = B.p;
        let hit = pip(p, m, a.x, a.z) || pip(p, m, b.x, b.z);
        for (let i = 0, j = m - 1; !hit && i < m; j = i++) hit = segSeg(a.x, a.z, b.x, b.z, p[2 * j], p[2 * j + 1], p[2 * i], p[2 * i + 1]);
        if (!hit) continue;
      }
    }
    n++;
  }
  return n;
}

/** רעש חלק דטרמיניסטי (value noise 1D) — למשבי רוח ותנודות. */
export function smoothNoise(seed) {
  const r = rng(seed), vals = Array.from({ length: 256 }, r);
  return t => {
    const tS = Number.isFinite(t) ? t : 0;
    const i = Math.floor(tS), f = tS - i, a = vals[((i % 256) + 256) % 256], b = vals[(((i + 1) % 256) + 256) % 256];
    const s = f * f * (3 - 2 * f);
    return a + (b - a) * s;
  };
}
