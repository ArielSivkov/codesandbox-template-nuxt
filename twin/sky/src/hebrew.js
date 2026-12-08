/* ESH27 twin — sky & time — hebrew.js
 * Fixed (arithmetic) Hebrew calendar and the molad, after Reingold & Dershowitz, "Calendrical Calculations"
 * (3rd ed. 2008, ch.8) — the rules of Rambam, Hilchot Kiddush HaChodesh ch.6–8 (molad BaHaRaD, dechiyot
 * Lo AD"U Rosh, Molad Zaken, GaTaRaD, BeTU'TaKPaT). Validated in test/hebrew.test.mjs against python
 * `convertdate` and the `zmanim` (KosherJava port) molad.
 * Day boundary: a Hebrew date begins at the previous sunset — the functions here convert CIVIL days
 * (the daytime part); use {afterSunset:true} for an instant after sunset.
 */
const EPOCH = -1373427;                      // R.D. of 1 Tishrei AM 1 (Julian 7 Oct 3761 BCE)
const RD_JD = 1721424.5;                     // JD = RD + RD_JD (RD counts from midnight)
const floor = Math.floor, mod = (a, n) => ((a % n) + n) % n;
export const MONTHS_HE = Object.freeze(['', 'ניסן', 'אייר', 'סיוון', 'תמוז', 'אב', 'אלול', 'תשרי', 'חשוון', 'כסלו', 'טבת', 'שבט', 'אדר', 'אדר ב׳']);
export const DAYS_HE = Object.freeze(['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']);

const prop = (o, k) => { if (!o || typeof o !== 'object') return undefined; try { return o[k]; } catch (_) { return undefined; } };
const safeYear = y => Number.isFinite(y) ? Math.max(-100000, Math.min(100000, floor(y))) : 5760;
export const isLeap = y => Number.isFinite(y) && mod(7 * floor(y) + 1, 19) < 7;
export const lastMonth = y => (isLeap(y) ? 13 : 12);
function elapsedDays(y) {
  const yi = safeYear(y);
  const months = floor((235 * yi - 234) / 19), parts = 12084 + 13753 * months, days = 29 * months + floor(parts / 25920);
  return mod(3 * (days + 1), 7) < 3 ? days + 1 : days;
}
function yearCorrection(y) {
  const yi = safeYear(y);
  const ny0 = elapsedDays(yi - 1), ny1 = elapsedDays(yi), ny2 = elapsedDays(yi + 1);
  return ny2 - ny1 === 356 ? 2 : ny1 - ny0 === 382 ? 1 : 0;
}
export const newYear = y => { const yi = safeYear(y); return EPOCH + elapsedDays(yi) + yearCorrection(yi); };
export const daysInYear = y => { const yi = safeYear(y); return newYear(yi + 1) - newYear(yi); };
const longHeshvan = y => mod(daysInYear(y), 10) === 5, shortKislev = y => mod(daysInYear(y), 10) === 3;
export function monthLength(m, y) {
  if (!Number.isFinite(m) || !Number.isFinite(y)) return 29;
  const mi = floor(m);
  if (mi === 2 || mi === 4 || mi === 6 || mi === 10 || mi === 13 || (mi === 12 && !isLeap(y)) || (mi === 8 && !longHeshvan(y)) || (mi === 9 && shortKislev(y))) return 29;
  return 30;
}
/** Hebrew (y, m, d) → R.D. fixed day. Months: 1 = Nisan … 7 = Tishrei … 12 = Adar (I), 13 = Adar II. */
export function rdFromHebrew(y, m, d) {
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return newYear(5760);
  const yi = Math.max(-100000, Math.min(100000, floor(y)));
  const lm = lastMonth(yi);
  const mi = Math.max(1, Math.min(lm, floor(m)));
  const di = Math.max(1, Math.min(31, floor(d)));
  let rd = newYear(yi) + di - 1;
  if (mi < 7) { for (let k = 7; k <= lm; k++) rd += monthLength(k, yi); for (let k = 1; k < mi; k++) rd += monthLength(k, yi); }
  else for (let k = 7; k < mi; k++) rd += monthLength(k, yi);
  return rd;
}
export function hebrewFromRd(rd) {
  if (!Number.isFinite(rd) || Math.abs(rd) > 1e7) return { y: 5760, m: 10, d: 23 };
  rd = floor(rd);
  const approx = floor((rd - EPOCH) / (35975351 / 98496)) + 1;
  let y = approx - 1;
  for (let guard = 0; newYear(y + 1) <= rd && guard < 16; guard++) y++;          // R-D: MAX y ≥ approx−1 with new-year(y) ≤ date
  let m = rd < rdFromHebrew(y, 1, 1) ? 7 : 1;
  for (let g = 0; rd > rdFromHebrew(y, m, monthLength(m, y)); g++) { if (g > 13) return { y: 5760, m: 10, d: 23 }; m = m === lastMonth(y) ? 1 : m + 1; }
  return { y, m, d: rd - rdFromHebrew(y, m, 1) + 1 };
}
export const rdFromJd = jd => Number.isFinite(jd) ? floor(jd - RD_JD) : 730120;
export const jdFromRd = rd => Number.isFinite(rd) ? rd + RD_JD : 2451544.5;      // midnight starting that civil day (UT-based, not local!)

/**
 * Hebrew date of an instant (JD UT) at a place: local civil day by lon/15 (local mean time), +1 after sunset.
 * @param {number} jdUT
 * @param {object} o {lon=35.2354, afterSunset=false, tzHours (overrides lon/15)}
 */
export function hebrewDate(jdUT, o = {}) {
  const safeJd = Number.isFinite(jdUT) ? jdUT : 2451545.0;
  const tzHours = prop(o, 'tzHours'), lon = prop(o, 'lon'), afterSunset = prop(o, 'afterSunset');
  const off = Number.isFinite(tzHours) ? tzHours / 24 : (Number.isFinite(lon) ? lon : 35.2354) / 360;
  const rd = rdFromJd(safeJd + off) + (afterSunset ? 1 : 0);
  const h = hebrewFromRd(rd);
  return Object.assign(h, { rd, dow: mod(rd, 7), monthName: monthName(h.m, h.y), text: formatHebrew(h) });
}
export function monthName(m, y) {
  if (!Number.isFinite(m)) return '';
  const mi = floor(m);
  if (mi < 1 || mi >= MONTHS_HE.length) return '';
  return mi === 12 && isLeap(y) ? 'אדר א׳' : MONTHS_HE[mi];
}

/**
 * Molad of Hebrew month (y, m) — mean conjunction (Rambam KH"Ch 6). Returns the traditional notation
 * (day of week, hours counted from 18:00 of the previous evening, chalakim = 1/1080 hour) and the instant.
 * moment = R.D. days in "Jerusalem time"; as KosherJava, the instant in UT is moment − 35.2354°/360 (Jerusalem
 * local MEAN time). [the halachic sources do not define a time zone; this convention is KosherJava's]
 */
export function molad(y, m) {
  if (!Number.isFinite(y) || !Number.isFinite(m)) {
    const fallbackRd = newYear(5760);
    return { y: 5760, m: 7, moment: fallbackRd, dow: mod(fallbackRd, 7), hours: 0, chalakim: 0, minutes: 0, chalakimRem: 0,
      jdUT: fallbackRd + RD_JD - 35.2354 / 360, text: '' };
  }
  const yi = safeYear(y);
  const mi = Math.max(1, Math.min(lastMonth(yi), floor(m)));
  const yy = mi < 7 ? yi + 1 : yi, monthsElapsed = mi - 7 + floor((235 * yy - 234) / 19);
  const moment = EPOCH - 876 / 25920 + monthsElapsed * (29 + 12 / 24 + 793 / 25920);
  const t = moment + 0.25;                         // day count starting 18:00 the evening before
  const day = floor(t), frac = t - day, partsTotal = Math.round(frac * 25920);
  const hours = floor(partsTotal / 1080), chalakim = partsTotal % 1080;
  return { y: yi, m: mi, moment, dow: mod(day, 7), hours, chalakim, minutes: floor(chalakim / 18), chalakimRem: chalakim % 18,
    jdUT: moment + RD_JD - 35.2354 / 360,
    text: `יום ${DAYS_HE[mod(day, 7)]}, ${hours} שעות ו-${chalakim} חלקים (מ-18:00 בערב הקודם, שעון ירושלים)` };
}

// ---------------------------------------------------------------- Hebrew numerals
const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], HUND = ['', 'ק', 'ר', 'ש', 'ת'];
/** Gematria for 1..999 (15 → ט״ו, 16 → ט״ז); thousands → "ה׳" prefix when withThousands. */
export function gematria(n, withThousands = false) {
  if (!Number.isFinite(n)) return '';
  n = floor(n);
  if (n <= 0) return '';
  let s = '', th = floor(n / 1000); n %= 1000;
  let h = floor(n / 100); while (h > 4) { s += 'ת'; h -= 4; } s += HUND[h] || '';
  let r = n % 100;
  if (r === 15) s += 'טו'; else if (r === 16) s += 'טז'; else s += (TENS[floor(r / 10)] || '') + (ONES[r % 10] || '');
  if (s.length > 0) s = s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳';
  if (withThousands && th > 0) {
    const thStr = th < ONES.length ? ONES[th] + '׳' : String(th) + '׳';
    return thStr + s;
  }
  return s;
}
export function formatHebrew(h) {
  if (!h || typeof h !== 'object') return '';
  const d = prop(h, 'd'), m = prop(h, 'm'), y = prop(h, 'y');
  return `${gematria(d)} ב${monthName(m, y)} ${gematria(y, true)}`;
}
