/* ESH27 · לוח היזם · מחלקת הבניינים — typology.js
   טיפולוגיה של בנייני אשדוד + מתמטיקת החזית (חלונות/קומות/מפרצים), רמות פירוט, אורות לילה, ציוד גג.
   קוד טהור (בלי three.js) – רץ בדפדפן (window.ESHBuildings.typology) ובצומת (require) לבדיקות.
   כלל ברזל: כל ערך מסומן 'data' (מהאריח/מקור מצוטט) או 'proc' (פרוצדורלי – הנחה חזותית). ראו SOURCES.txt. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root && typeof root === 'object') { try { root.ESHBuildings = root.ESHBuildings || {}; root.ESHBuildings.typology = api; } catch (_) {} }
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

// ---------- קודי טיפולוגיה (4 ביטים בשיידר) ----------
const T = Object.freeze({ GROUND: 0, VILLA: 1, WALKUP: 2, RAKEVET: 3, BLOCK: 4, TOWER: 5, COMMERCIAL: 6, PUBLIC: 7, INDUSTRIAL: 8, ANNEX: 9, LANDMARK: 10 });
const T_HE = Object.freeze(['קרקע', 'צמוד קרקע / קוטג\'', 'שיכון 3–4 קומות', 'בניין רכבת (בלוק ארוך)', 'בלוק 5–10 קומות', 'מגדל מגורים / משרדים', 'מסחר / קניון', 'מבנה ציבור', 'תעשייה / מחסן', 'מבנה עזר', 'ציון דרך']);
const MAT = Object.freeze({ PLASTER: 0, STONE: 1, CONCRETE: 2, GLASS: 3 });
const MAT_HE = Object.freeze(['שליכט / טיח', 'חיפוי אבן', 'בטון / פח', 'קיר מסך זכוכית']);
const posNum = v => { if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : 0; if (typeof v === 'string' && v.trim() !== '') { const n = +v; return Number.isFinite(n) && n > 0 ? n : 0; } return 0; };

const RE_PUBLIC = /בית ?כנסת|בית ?ספר|גן ילדים|היכל|מוזיאון|מתנ"?ס|בית ?חולים|מכללה|ישיבה|עירי|מונארט|synagog|school|museum/i;
const RE_COMM = /קניון|מרכז מסחרי|מרכזון|mall|seamall|סי טאוור/i;
const RE_TOWER = /טאוו?ר|tower|מגדל/i;
const TYP_VILLA = new Set(['house', 'detached', 'semidetached_house', 'bungalow', 'terrace', 'villa']);
const TYP_IND = new Set(['industrial', 'warehouse', 'manufacture', 'cowshed', 'hangar', 'storage_tank']);
const TYP_COMM = new Set(['retail', 'commercial', 'supermarket', 'kiosk']);
const TYP_PUB = new Set(['school', 'kindergarten', 'university', 'college', 'synagogue', 'civic', 'townhall', 'public', 'hospital', 'sports_centre', 'train_station', 'government', 'religious', 'museum']);
const TYP_ANNEX = new Set(['roof', 'shed', 'garage', 'garages', 'carport', 'hut', 'service', 'transformer_tower']);

/* classify(b) — b: { typ, name, area (מ"ר), floors, h (מ'), len, wid (מידות מלבן חוסם מכוון, מ'), floorsSrc ('R' = כלל אצבע) }
   מחזיר { code, he, basis, why } ; basis: 'data' (תג OSM / שם), 'shape' (גאומטריה), 'rule' (קומות משוערות). */
function classify(b) {
  b = (b && typeof b === 'object') ? b : {};
  const typ = typeof b.typ === 'string' ? b.typ.toLowerCase() : '', name = typeof b.name === 'string' ? b.name : '';
  const area = posNum(b.area);
  const f = posNum(b.floors);
  const h = posNum(b.h) || f * 3;
  const len = posNum(b.len);
  const wid = posNum(b.wid);
  const elong = len && wid ? len / Math.max(wid, 0.5) : 1;
  const est = !b.floorsSrc || b.floorsSrc === 'R';            // קומות מכלל אצבע של גדוד 5
  const R = (code, basis, why) => ({ code, he: T_HE[code], basis, why });
  if (TYP_VILLA.has(typ)) return R(T.VILLA, 'data', 'building=' + typ);
  if (TYP_IND.has(typ)) return R(T.INDUSTRIAL, 'data', 'building=' + typ);
  if (TYP_ANNEX.has(typ)) return R(T.ANNEX, 'data', 'building=' + typ);
  if (typ === 'office' && h >= 35) return R(T.TOWER, 'data', 'building=office, גובה ≥ 35 מ\'');
  if (TYP_COMM.has(typ) || typ === 'office' || RE_COMM.test(name)) return R(T.COMMERCIAL, 'data', typ ? 'building=' + typ : 'שם: ' + name);
  if (TYP_PUB.has(typ) || RE_PUBLIC.test(name)) return R(T.PUBLIC, 'data', typ ? 'building=' + typ : 'שם: ' + name);
  if (area > 0 && area < 40) return R(T.ANNEX, 'shape', 'שטח < 40 מ"ר');
  if (f >= 11 || h >= 35 || (RE_TOWER.test(name) && f >= 8)) return R(T.TOWER, est && !RE_TOWER.test(name) ? 'rule' : 'data', f >= 11 ? f + ' קומות' : 'שם: ' + name);
  if (f > 0 && f <= 2 && area < 300) return R(T.VILLA, est ? 'rule' : 'data', f + ' קומות, ' + Math.round(area) + ' מ"ר');
  if (f >= 3 && f <= 9 && elong >= 2.6 && len >= 40) return R(T.RAKEVET, 'shape', 'יחס אורך/רוחב ' + elong.toFixed(1) + ', אורך ' + Math.round(len) + ' מ\'');
  if (f >= 5) return R(T.BLOCK, est ? 'rule' : 'data', f + ' קומות');
  if (area >= 3000 && f <= 3) return R(T.COMMERCIAL, 'shape', 'טביעה גדולה ונמוכה ' + Math.round(area) + ' מ"ר');
  return R(T.WALKUP, est ? 'rule' : 'data', (f || '?') + ' קומות');
}

/* פרמטרי חזית לכל טיפולוגיה — כולם פרוצדורליים (proc) אלא אם צוין. bay = רוחב מפרץ חלון (מ').
   pil = הסתברות קומת עמודים · balc = הסתברות עמודת מרפסות · closed = הסתברות מרפסת סגורה (סגירת מרפסות)
   shut = חלק ממוצע של תריס גלילה מוגף · ac = הסתברות מזגן מתחת לחלון · mat = התפלגות חומר [טיח, אבן, בטון, זכוכית] */
const FACADE = {
  [T.VILLA]:      { bay: 3.4, ww: 0.42, wh: 0.45, sill: 0.33, pil: 0.0, balc: 0.15, closed: 0.1, shut: 0.45, ac: 0.25, shop: 0, mat: [0.75, 0.25, 0, 0] },
  [T.WALKUP]:     { bay: 3.0, ww: 0.46, wh: 0.42, sill: 0.33, pil: 0.30, balc: 0.40, closed: 0.55, shut: 0.40, ac: 0.35, shop: 0, mat: [0.92, 0.08, 0, 0] },
  [T.RAKEVET]:    { bay: 3.0, ww: 0.46, wh: 0.42, sill: 0.33, pil: 0.20, balc: 0.40, closed: 0.55, shut: 0.40, ac: 0.35, shop: 0, mat: [0.95, 0.05, 0, 0] },
  [T.BLOCK]:      { bay: 3.2, ww: 0.50, wh: 0.45, sill: 0.30, pil: 0.70, balc: 0.30, closed: 0.35, shut: 0.35, ac: 0.30, shop: 0, mat: [0.65, 0.35, 0, 0] },
  [T.TOWER]:      { bay: 3.6, ww: 0.62, wh: 0.60, sill: 0.20, pil: 1.00, balc: 0.35, closed: 0.05, shut: 0.15, ac: 0.10, shop: 0, mat: [0.15, 0.55, 0, 0.30] },
  [T.COMMERCIAL]: { bay: 6.0, ww: 0.80, wh: 0.55, sill: 0.25, pil: 0.0, balc: 0.0, closed: 0, shut: 0.0, ac: 0.0, shop: 1, mat: [0.4, 0.2, 0.3, 0.1] },
  [T.PUBLIC]:     { bay: 4.5, ww: 0.55, wh: 0.45, sill: 0.35, pil: 0.0, balc: 0.0, closed: 0, shut: 0.10, ac: 0.20, shop: 0, mat: [0.5, 0.4, 0.1, 0] },
  [T.INDUSTRIAL]: { bay: 8.0, ww: 0.30, wh: 0.20, sill: 0.65, pil: 0.0, balc: 0.0, closed: 0, shut: 0.0, ac: 0.0, shop: 0, mat: [0.1, 0, 0.9, 0] },
  [T.ANNEX]:      { bay: 9.0, ww: 0.0, wh: 0.0, sill: 0.5, pil: 0.0, balc: 0.0, closed: 0, shut: 0.0, ac: 0.0, shop: 0, mat: [0.7, 0, 0.3, 0] },
  [T.LANDMARK]:   { bay: 3.6, ww: 0.60, wh: 0.55, sill: 0.22, pil: 1.00, balc: 0.25, closed: 0.0, shut: 0.1, ac: 0.0, shop: 0, mat: [0.1, 0.6, 0, 0.3] },
};

for (const k of Object.keys(FACADE)) { Object.freeze(FACADE[k].mat); Object.freeze(FACADE[k]); }
Object.freeze(FACADE);

// ---------- גיבוב יציב (FNV-1a) → זרע 0..32767 ----------
function seedOf(id) {
  let h = 2166136261, s = '';
  if (typeof id !== 'symbol') { try { s = String(id); } catch (_) { s = ''; } }
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) & 32767;
}
const rnd = (seed, k) => {
  const sd = (typeof seed === 'number' && Number.isFinite(seed)) ? (seed | 0) : 0;
  const kk = (typeof k === 'number' && Number.isFinite(k)) ? (k | 0) : 0;
  let x = Math.imul(sd ^ Math.imul(kk + 1, 0x9E3779B1), 0x85EBCA6B) >>> 0;
  x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35) >>> 0; x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

const facadeOf = code => ((typeof code === 'number' || typeof code === 'string') && Object.prototype.hasOwnProperty.call(FACADE, code) ? FACADE[code] : FACADE[T.WALKUP]);
/* facadeFlags — בוחר דגלים פרוצדורליים יציבים לבניין: עמודים, חנויות בקומת קרקע, חומר.
   shopsData: true/false אם יש נתון (למשל shop=* מ-OSM או building=retail) — גובר על ההסתברות. */
function facadeFlags(code, seed, shopsData) {
  const P = facadeOf(code);
  const pil = rnd(seed, 1) < P.pil ? 1 : 0;
  const shop = shopsData === true ? 1 : shopsData === false ? 0 : (P.shop ? 1 : 0);
  let r = rnd(seed, 2), mat = 0; for (let i = 0; i < 4; i++) { if (r < P.mat[i]) { mat = i; break; } r -= P.mat[i]; }
  return { pil: shop ? 0 : pil, shop, mat };
}

/* facadeLayout — אותה נוסחה בדיוק כמו בשיידר (facades.js):
   מפרצים n = 0 אם הקיר קצר מ-2 מ', אחרת max(1, round(L / bay)); רוחב מפרץ = L / n.
   חלונות לקיר = n × קומות מאוכלסות (קומת קרקע לא נספרת אם היא קומת עמודים או חזית חנויות). */
function facadeLayout(wallLen, floors, code, flags) {
  const P = facadeOf(code);
  const wl = Number.isFinite(wallLen) && wallLen > 0 ? wallLen : 0;
  const fl = Number.isFinite(floors) && floors > 0 ? floors : 0;
  const n = wl < 2 || P.ww <= 0 ? 0 : Math.max(1, Math.round(wl / P.bay));
  const groundSpecial = flags && (flags.pil || flags.shop) ? 1 : 0;
  const winFloors = Math.max(0, fl - groundSpecial);
  return { bays: n, bayW: n ? wl / n : 0, winFloors, windows: n * winFloors, groundSpecial };
}

/* פנימי: אורך/רוחב של מלבן חוסם מכוון לפי הקיר הארוך ביותר. segs = [[ax,an,bx,bn],...] */
function footprintDims(segs) {
  if (!Array.isArray(segs) || !segs.length) return { len: 0, wid: 0, perim: 0 };
  let best = null, bl = 0, perim = 0;
  const clean = [];
  for (const s of segs) {
    if (!Array.isArray(s) || s.length < 4) continue;
    if (!Number.isFinite(s[0]) || !Number.isFinite(s[1]) || !Number.isFinite(s[2]) || !Number.isFinite(s[3])) continue;
    if (Math.abs(s[0]) > 1e8 || Math.abs(s[1]) > 1e8 || Math.abs(s[2]) > 1e8 || Math.abs(s[3]) > 1e8) continue;
    const l = Math.hypot(s[2] - s[0], s[3] - s[1]);
    if (!Number.isFinite(l) || l <= 0) continue;
    clean.push(s); perim += l; if (l > bl) { bl = l; best = s; }
  }
  if (!best || !(bl > 0)) return { len: 0, wid: 0, perim: 0 };
  const ux = (best[2] - best[0]) / bl, un = (best[3] - best[1]) / bl;
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const s of clean) for (const [x, n] of [[s[0], s[1]], [s[2], s[3]]]) { const a = x * ux + n * un, b = -x * un + n * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const L = a1 - a0, W = b1 - b0, ca = (a0 + a1) / 2, cb = (b0 + b1) / 2;
  // ang: כיוון הקיר הארוך (רדיאנים, ממזרח נגד כיוון השעון) · cx/cn: מרכז המלבן המכוון
  return { len: Math.max(L, W), wid: Math.min(L, W), perim, ang: Math.atan2(un, ux) + (W > L ? Math.PI / 2 : 0), cx: ca * ux - cb * un, cn: ca * un + cb * ux };
}

// ---------- רמות פירוט (LOD) ----------
/* שלוש רמות: 2 = קרוב (חזית מלאה + ציוד גג), 1 = בינוני (חלונות בלי פרטים קטנים, בלי ציוד גג), 0 = רחוק (צבע ממוצע שטוח).
   היסטרזיס 15% – לא מהבהב בגבול. אותם קבועים נשלחים לשיידר (uNear/uFar). */
const LOD = Object.freeze({ NEAR: 450, FAR: 1400, CLUTTER: 420, HYST: 1.15 });
function lodFor(dist, prev) {
  if (typeof dist !== 'number' || !Number.isFinite(dist) || dist < 0) return 0;
  let w = dist < LOD.NEAR ? 2 : dist < LOD.FAR ? 1 : 0;
  if ((prev === 1 || prev === 2) && prev > w) { const lim = prev === 2 ? LOD.NEAR : LOD.FAR; if (dist < lim * LOD.HYST) w = prev; }
  return w;
}
function clutterOn(dist, wasOn) { return typeof dist === 'number' && Number.isFinite(dist) && dist < LOD.CLUTTER * (wasOn ? LOD.HYST : 1); }

// ---------- אורות לילה ----------
/* חלק החלונות הדולקים לפי שעה מקומית (פרוצדורלי – אין מקור מדוד; עקומה סבירה למגורים). */
const LIT = Object.freeze([[0, 0.22], [1, 0.14], [3, 0.07], [5, 0.08], [6, 0.18], [7, 0.20], [8, 0.10], [16, 0.10], [17, 0.25], [18, 0.45], [19, 0.60], [21, 0.65], [22, 0.55], [23, 0.38], [24, 0.22]].map(p => Object.freeze(p)));
function litFraction(hour) { const h = (typeof hour === 'number' && Number.isFinite(hour)) ? ((hour % 24) + 24) % 24 : 12; for (let i = 1; i < LIT.length; i++) if (h <= LIT[i][0]) { const [h0, v0] = LIT[i - 1], [h1, v1] = LIT[i]; return v0 + (v1 - v0) * (h - h0) / (h1 - h0); } return LIT[0][1]; }
/* night = 0 ביום, 1 בלילה, לפי גובה השמש (מעלות): דמדומים אזרחיים עד −6°. */
function nightFactor(sunAltDeg) { return (typeof sunAltDeg === 'number' && Number.isFinite(sunAltDeg)) ? Math.min(1, Math.max(0, (4 - sunAltDeg) / 10)) : 0; }

// ---------- ציוד גג (דודי שמש, מיכלי מים, מזגנים, חדר מדרגות) ----------
/* חוק דודי השמש (1980): חובה בבנייני מגורים חדשים עד 27 מ'; הרחבה 2012: מעל 27 מ' – לשבע הקומות העליונות (solarthermalworld.org).
   יחידות לקומה ≈ שטח טביעה / 110 מ"ר (proc: דירה ממוצעת + שטחים משותפים). קיבולת: מערכת לכל 6 מ"ר גג. */
const RESID = new Set([T.VILLA, T.WALKUP, T.RAKEVET, T.BLOCK, T.TOWER]);
function roofKit(code, floors, area, h, seed) {
  const out = { solar: 0, tank: 0, ac: 0, stair: 0, basis: 'proc' };
  const fl = Number.isFinite(floors) && floors > 0 ? Math.min(250, floors) : 0;
  const ar = Number.isFinite(area) && area > 0 ? Math.min(1e6, area) : 0;
  const hh = Number.isFinite(h) && h > 0 ? Math.min(1000, h) : fl * 3;
  if (code === T.ANNEX || code === T.GROUND || ar < 25) return out;
  const roofCap = Math.min(200, Math.floor(ar * 0.8 / 6));
  if (RESID.has(code)) {
    const upf = code === T.VILLA ? 1 : Math.max(1, Math.min(12, Math.round(ar / 110)));
    const solarFloors = hh <= 27 ? fl : Math.min(7, fl);
    out.solar = Math.min(200, Math.min(roofCap, upf * solarFloors));
    out.tank = Math.min(100, code === T.VILLA ? (rnd(seed, 7) < 0.4 ? 1 : 0) : Math.max(1, Math.round(upf * fl / 14)));
    const acShare = code === T.TOWER ? 0.15 : code === T.BLOCK ? 0.35 : 0.5;
    out.ac = Math.min(200, Math.min(Math.max(0, roofCap - out.solar), Math.round(upf * fl * acShare)));
    out.stair = Math.min(20, code === T.VILLA ? 0 : Math.max(1, Math.round(Math.sqrt(ar) / 22)));
  } else if (code === T.COMMERCIAL || code === T.PUBLIC || code === T.LANDMARK) {
    out.ac = Math.min(200, Math.min(roofCap, Math.round(ar / 120))); out.stair = 1; out.tank = ar > 400 ? 1 : 0;
  } else if (code === T.INDUSTRIAL) { out.ac = Math.min(200, Math.min(roofCap, Math.round(ar / 400))); }
  return out;
}

// ---------- צבע הגג (משוער) ----------
/* אין צבע גג בשום שכבת נתונים, ולכן הכול כאן 'proc' = משוער: הצבע נבחר לפי הזרע של הבניין ולא נמדד. ערכים ליניאריים.
   ROOF = גג שטוח: [עד תא (מתוך 16 תאי זרע), r, g, b, שם] — 13 מ-16 התאים בהירים. ROOF_TILE = רעפים (טרקוטה).
   אותם מספרים בדיוק בשלושה מקומות, כדי שגג ישמור על צבעו כשהמצלמה יורדת אליו: כאן (השיידר ותוסף הבניינים קוראים מכאן),
   ובעותק קצר ב-js/world.js (buildBuildingGeo, הרמה הרחוקה, שנבנית לפני שהקובץ הזה נטען). tools/test-fronts.js בודק שהם זהים.
   חשבון שלמים בלבד: כך השיידר ו-JS בוחרים תמיד אותו תא. */
const ROOF = Object.freeze([[5, 0.82, 0.80, 0.75, 'סיד'], [10, 0.62, 0.60, 0.56, 'אפור בהיר'], [13, 0.64, 0.56, 0.44, "בז'"], [15, 0.42, 0.40, 0.37, 'אפור'], [16, 0.17, 0.16, 0.15, 'זפת']].map(r => Object.freeze(r)));
const ROOF_TILE = Object.freeze([0.38, 0.115, 0.06]);
const seedInt = s => (typeof s === 'number' && Number.isFinite(s)) ? (s | 0) & 32767 : 0;
function roofFlat(seed) { const s = seedInt(seed), c = (s >> 3) & 15, k = 0.95 + 0.03 * ((s >> 1) & 3), r = ROOF.find(q => c < q[0]); return [r[1] * k, r[2] * k, r[3] * k]; }
function roofTiles(seed) { const k = 0.82 + ((seedInt(seed) >> 4) % 20) / 100; return ROOF_TILE.map(v => v * k); }
/* עמודות מרפסת כהות בבלוקים של 6 קומות ומעלה (כמו בצילום מ-13.12 מנקודה גבוהה במזרח העיר): גוון המעקה לפי הזרע — חום / אוקר / אפור; 1 מ-8 בלי. משוער. */
const BALC_TINT = Object.freeze([[3, 0.52, 0.43, 0.34], [5, 0.68, 0.57, 0.42], [7, 0.54, 0.54, 0.53]].map(r => Object.freeze(r)));
function balcTint(code, floors, seed) { if (!(floors >= 6) || ![T.WALKUP, T.RAKEVET, T.BLOCK, T.TOWER].includes(code)) return null; const c = (seedInt(seed) >> 7) & 7, r = BALC_TINT.find(q => c < q[0]); return r ? [r[1], r[2], r[3]] : null; }

// ---------- אריזה לשיידר (Int16) ----------
/* afc.z = code | floors<<4 | pil<<10 | shop<<11 | mat<<12  (≤ 14 ביטים) */
function pack(code, floors, flags) {
  flags = (flags && typeof flags === 'object') ? flags : {};
  const c = Number.isFinite(code) ? Math.min(15, Math.max(0, Math.floor(code))) : 0;
  const f = Number.isFinite(floors) ? Math.min(63, Math.max(0, Math.floor(floors))) : 0;
  const pil = flags.pil ? 1 : 0;
  const shop = flags.shop ? 1 : 0;
  const mat = Number.isFinite(flags.mat) ? Math.min(7, Math.max(0, Math.floor(flags.mat))) : 0;
  return c | (f << 4) | (pil << 10) | (shop << 11) | (mat << 12);
}
function unpack(p) { const n = (typeof p === 'number' && Number.isFinite(p)) ? (p | 0) : 0; return { code: n & 15, floors: (n >> 4) & 63, pil: (n >> 10) & 1, shop: (n >> 11) & 1, mat: (n >> 12) & 7 }; }

// ---------- רובעים ----------
/* אין גבולות רובעים באריחים הנוכחיים – לכן quarterOf מחזיר null עד שהצינור יוסיף שדה q (ראו pipeline/typology.py).
   עובדות מצוטטות לרובעים (ללא קואורדינטות): */
const QUARTERS = Object.freeze({
  "רובע א'": Object.freeze({ era: 'הרובע הראשון והוותיק', src: 'https://www.nadlancenter.co.il/article/8384' }),
  "רובע ה'": Object.freeze({ era: 'מבנים בני 4 קומות (אבן עזרא, פינוי-בינוי)', src: 'https://www.nadlancenter.co.il/article/7731' }),
  'הדקל': Object.freeze({ era: '9 בנייני מגורים שנבנו בתחילת שנות ה-60', src: 'https://www.nadlancenter.co.il/article/7731' }),
  'רובע י"א': Object.freeze({ era: 'בניין 8 קומות על עמודים + 2 דירות גג', src: 'https://www.ynet.co.il/articles/mobile/0,7340,L-4190171,00.html' }),
  'הסיטי': Object.freeze({ era: 'מגדלים 2014–2021 (מגדלי K, מגדל דמרי)', src: 'https://www.skyscrapercenter.com/building/dimri-tower/49478' }),
});

return Object.freeze({ T, T_HE, MAT, MAT_HE, FACADE, classify, facadeFlags, facadeLayout, footprintDims, seedOf, rnd, LOD, lodFor, clutterOn, litFraction, nightFactor, roofKit, pack, unpack, QUARTERS, RESID,
  ROOF, ROOF_TILE, roofFlat, roofTiles, BALC_TINT, balcTint });
});
