/* ESH27 twin physics 0.1.0 — generated from physics/src/. Do not edit directly. */
(function (G) {
'use strict';
const __m = {};

// ===== src/sun.js
__m.sun = (function () {
/* ESH27 twin physics — sun.js
 * Solar position, sunrise / sunset / solar noon, Israel time zone, ENU direction vector.
 *
 * Algorithm: NOAA Solar Calculator (equations from Jean Meeus, "Astronomical Algorithms"),
 *   https://gml.noaa.gov/grad/solcalc/calcdetails.html  (spreadsheet NOAA_Solar_Calculations_day.xls)
 *   NOAA states ~1 min accuracy for sunrise/sunset within +/-72 deg latitude; the angle accuracy of
 *   this low-precision theory is ~0.01 deg for 1800–2100 (validated here against USNO and NREL SPA,
 *   see test/sun.test.mjs + test/spa_reference.json: max 0.013°, median 0.0036°, rise/set ≤ 3 s).
 *
 * APPROXIMATIONS (labeled):
 *   [A1] ΔT (TT−UT ≈ 69 s) is ignored: shifts solar longitude by ~0.0008 deg — negligible.
 *   [A2] Refraction: NOAA piecewise formula (standard atmosphere 1010 hPa, 10 °C). Optional
 *        pressure/temperature scaling (P/1010)·(283/(273+T)) as in Meeus ch.16 (Saemundsson).
 *        Real refraction near the horizon varies by ±0.2 deg with weather — no formula fixes that.
 *   [A3] Optional topocentric parallax: elevation −= 8.794"·cos(elev) (Meeus ch.40, first order).
 *   [A4] Sunrise/sunset: sun's upper limb at the sea-level horizon, 0.833 deg below (34' refraction +
 *        16' semidiameter), as NOAA and USNO. Observer height / terrain horizon are NOT included.
 *
 * Frame convention of the twin (same as twin/game/js/sim.js):
 *   x = east, y = up, z = south (north = −z). Right-handed, so it IS three.js world space
 *   (three.js camera looks down −z = north by default).
 *   If ground coordinates come from ITM (EPSG:2039) as (E, N): three.x = E − E0, three.z = −(N − N0).
 *   ITM "grid north" differs from true north by the meridian convergence γ (≈ −0.29° at Ashdod);
 *   pass gammaDeg = itmConvergence(lat, lon) to sunVector() so that the light hits the grid correctly.
 */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

const mod = (a, n) => ((a % n) + n) % n;
const MAX_DATE_MS = 8.6e15;
function safeEpochMs(date, fallback = Date.now()) {
  let raw = NaN;
  if (typeof date === 'number') raw = date;
  else if (date && typeof date.getTime === 'function') { try { raw = date.getTime(); } catch (_) { raw = NaN; } }
  return (Number.isFinite(raw) && Math.abs(raw) <= MAX_DATE_MS) ? raw : fallback;
}

/** Julian Day from a JS Date / epoch milliseconds (UTC). */
function julianDay(date) {
  const ms = safeEpochMs(date);
  return ms / 86400000 + 2440587.5;
}

/** Low-level NOAA quantities for an instant. Returns degrees / minutes. */
function solarCoordinates(date) {
  const jd = julianDay(date);
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const eRaw = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const e = Math.max(0, Math.min(0.9, eRaw));
  const Mr = M * D2R;
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
            Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
  const trueLong = L0 + C;
  const trueAnom = M + C;
  const R = Math.max(0.1, (1.000001018 * (1 - e * e)) / Math.max(0.05, 1 + e * Math.cos(trueAnom * D2R))); // AU
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * D2R);         // apparent longitude
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * D2R);
  const lr = lambda * D2R, er = eps * D2R;
  const ra = mod(Math.atan2(Math.cos(er) * Math.sin(lr), Math.cos(lr)) * R2D, 360);
  const decl = Math.asin(Math.sin(er) * Math.sin(lr)) * R2D;
  const y = Math.tan(er / 2) ** 2;
  const L0r = L0 * D2R;
  const eqTime = 4 * R2D * (y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) +
    4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) - 0.5 * y * y * Math.sin(4 * L0r) -
    1.25 * e * e * Math.sin(2 * Mr));                                            // minutes
  return { jd, T, declination: decl, rightAscension: ra, eqTime, distanceAU: R, apparentLongitude: lambda };
}

/** Atmospheric refraction (deg) to ADD to the geometric elevation (deg). NOAA formula [A2]. */
function refractionNOAA(elevDeg, pressureHPa = 1010, tempC = 10) {
  if (!Number.isFinite(elevDeg)) return 0;
  const h = Math.max(-89, Math.min(90, elevDeg));
  const p = Number.isFinite(pressureHPa) ? Math.max(0, pressureHPa) : 1010;
  const tc = Number.isFinite(tempC) ? Math.max(-100, tempC) : 10;
  let r;
  if (h > 85) r = 0;
  else if (h > 5) { const t = Math.tan(h * D2R); r = 58.1 / t - 0.07 / t ** 3 + 0.000086 / t ** 5; }
  else if (h > -0.575) r = 1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * 0.711)));
  else r = -20.774 / Math.tan(h * D2R);
  r /= 3600;
  return r * (p / 1010) * (283 / (273 + tc));
}

/**
 * Solar position.
 * @param {Date|number} date  instant (UTC epoch)
 * @param {number} lat  degrees north
 * @param {number} lon  degrees east
 * @param {object} [o] {refraction=true, pressure=1010 hPa, temperature=10 °C, parallax=false}
 * @returns {{elevation, azimuth, zenith, elevationGeometric, refraction, declination, eqTime, hourAngle}}
 *   azimuth: degrees from TRUE north, clockwise (east = 90).
 */
function sunPosition(date, lat, lon, o = {}) {
  const opt = o && typeof o === 'object' ? o : {};
  const ms = safeEpochMs(date);
  const la = Number.isFinite(lat) ? Math.max(-90, Math.min(90, lat)) : 0;
  const lo = Number.isFinite(lon) ? (mod(lon + 180, 360) - 180) : 0;
  const sc = solarCoordinates(ms);
  const utcMin = mod(ms / 60000, 1440);
  const tst = mod(utcMin + sc.eqTime + 4 * lo, 1440);
  const ha = tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180;                          // hour angle, deg
  const latr = la * D2R, dr = sc.declination * D2R, har = ha * D2R;
  const cz = Math.min(1, Math.max(-1, Math.sin(latr) * Math.sin(dr) + Math.cos(latr) * Math.cos(dr) * Math.cos(har)));
  let elevGeo = 90 - Math.acos(cz) * R2D;
  if (opt.parallax) elevGeo -= (8.794 / 3600) * Math.cos(elevGeo * D2R) / sc.distanceAU;   // [A3]
  const refr = opt.refraction === false ? 0 : refractionNOAA(elevGeo, opt.pressure ?? 1010, opt.temperature ?? 10);
  const elevation = elevGeo + refr;
  const az = mod(Math.atan2(Math.sin(har), Math.cos(har) * Math.sin(latr) - Math.tan(dr) * Math.cos(latr)) * R2D + 180, 360);
  return { elevation, azimuth: az, zenith: 90 - elevation, elevationGeometric: elevGeo, refraction: refr,
           declination: sc.declination, eqTime: sc.eqTime, hourAngle: ha };
}

/** Unit vector toward the sun in the twin frame (x east, y up, z south). gammaDeg: ITM convergence. */
function sunVector(elevationDeg, azimuthDeg, gammaDeg = 0) {
  const el = Number.isFinite(elevationDeg) ? elevationDeg : 0;
  const az = Number.isFinite(azimuthDeg) ? azimuthDeg : 0;
  const gm = Number.isFinite(gammaDeg) ? gammaDeg : 0;
  const a = (az - gm) * D2R, e = el * D2R;
  return { x: Math.cos(e) * Math.sin(a), y: Math.sin(e), z: -Math.cos(e) * Math.cos(a) };
}

/** Meridian convergence of ITM (EPSG:2039; TM, central meridian 35°12'16.261"E).
 *  First-order TM formula γ ≈ Δλ·sinφ (error < 0.001° inside Israel, checked vs pyproj in tests).
 *  grid azimuth = true azimuth − γ. */
const ITM_LON0 = 35 + 12 / 60 + 16.261 / 3600;
function itmConvergence(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 0;
  const la = Math.max(-90, Math.min(90, lat));
  const lo = mod(lon + 180, 360) - 180;
  const dl = (lo - ITM_LON0) * D2R, p = la * D2R;
  // TM series (Snyder 1987, "Map Projections – A Working Manual", USGS PP 1395, §8):
  // γ = Δλ·sinφ·[1 + (Δλ·cosφ)²/3·(1 + 3η² + …)]; the η² (ellipsoid) part is ignored [approx, <1e-5 deg here]
  return R2D * dl * Math.sin(p) * (1 + (dl * Math.cos(p)) ** 2 / 3);
}

// ---------------------------------------------------------------- time zones
/** UTC offset (minutes) of an IANA zone at an instant, via Intl (full ICU in Node ≥13 and browsers). */
function tzOffsetMinutes(date, timeZone = 'Asia/Jerusalem') {
  const ms = safeEpochMs(date);
  const tz = (typeof timeZone === 'string' && timeZone) ? timeZone : 'Asia/Jerusalem';
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = {};
    for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUTC - Math.floor(ms / 1000) * 1000) / 60000);
  } catch (_e) {
    if (tz === 'Asia/Jerusalem') return israelOffsetRule(ms);
    return 0;
  }
}

/** Israel's statutory rule (Time Determination Law, amended 2013): DST from the Friday before the last
 *  Sunday of March, 02:00 local, until the last Sunday of October, 02:00 local. Fallback when Intl lacks ICU. */
function israelOffsetRule(ms) {
  const safeMs = safeEpochMs(ms);
  const y = new Date(safeMs).getUTCFullYear();
  const lastSunday = (month) => { const d = new Date(Date.UTC(y, month + 1, 0)); return d.getUTCDate() - d.getUTCDay(); };
  const start = Date.UTC(y, 2, lastSunday(2) - 2, 0, 0);       // Fri 02:00 IST = 00:00 UTC
  const end = Date.UTC(y, 9, lastSunday(9), -1, 0);           // Sun 02:00 IDT = 23:00 UTC Saturday
  return safeMs >= start && safeMs < end ? 180 : 120;
}

/** Convert a local wall-clock time in a zone to a UTC Date (handles DST; ambiguous hour → first). */
function localToUtc(y, m, d, hh = 0, mm = 0, ss = 0, timeZone = 'Asia/Jerusalem') {
  const yy = (Number.isFinite(y) && y >= -200000 && y <= 200000) ? y : 2000;
  const mo = Number.isFinite(m) ? Math.max(-1200, Math.min(1200, m)) : 1;
  const dd = Number.isFinite(d) ? Math.max(-36600, Math.min(36600, d)) : 1;
  const h0 = Number.isFinite(hh) ? Math.max(-8760, Math.min(8760, hh)) : 0;
  const m0 = Number.isFinite(mm) ? Math.max(-525600, Math.min(525600, mm)) : 0;
  const s0 = Number.isFinite(ss) ? Math.max(-31536000, Math.min(31536000, ss)) : 0;
  const naive = Date.UTC(yy, mo - 1, dd, h0, m0, s0);
  if (!Number.isFinite(naive)) return new Date(Date.UTC(2000, 0, 1));
  let ms = naive - tzOffsetMinutes(naive, timeZone) * 60000;
  ms = naive - tzOffsetMinutes(ms, timeZone) * 60000;
  return new Date(ms);
}

/** Format a UTC instant as local "HH:MM:SS" in the zone. */
function formatLocal(date, timeZone = 'Asia/Jerusalem') {
  const ms = safeEpochMs(date);
  const t = new Date(ms + tzOffsetMinutes(ms, timeZone) * 60000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}`;
}

// ---------------------------------------------------------------- rise / set / noon
/**
 * Sunrise, sunset, solar noon for a LOCAL calendar date.
 * NOAA method, but iterated (3x) so declination / equation of time are evaluated at the event itself
 * (the NOAA spreadsheet evaluates them once at the input time; iteration removes ~10–20 s of error).
 * @returns {{sunrise: Date|null, sunset: Date|null, solarNoon: Date, dayLengthMin, local:{...}, utcOffsetMin}}
 *   null sunrise/sunset → polar day/night (not reachable in Israel).
 */
function sunTimes(y, m, d, lat, lon, timeZone = 'Asia/Jerusalem', zenithDeg = 90.833) {
  const yOk = Number.isFinite(y) && y >= -200000 && y <= 200000;
  const mOk = Number.isFinite(m) && m >= 1 && m <= 12;
  const dOk = Number.isFinite(d) && d >= 1 && d <= 31;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !yOk || !mOk || !dOk) {
    const fallback = new Date(Date.UTC(yOk ? y : 2026, (mOk ? m : 1) - 1, dOk ? d : 1, 12));
    const off = tzOffsetMinutes(fallback, timeZone);
    return { sunrise: null, sunset: null, solarNoon: fallback, dayLengthMin: null, utcOffsetMin: off, local: { sunrise: null, sunset: null, solarNoon: formatLocal(fallback, timeZone) } };
  }
  const latr = Math.max(-89.9, Math.min(89.9, lat)) * D2R;
  const lonN = mod(lon + 180, 360) - 180;
  const zDeg = Number.isFinite(zenithDeg) ? zenithDeg : 90.833;
  const event = (kind) => {
    // first guess: solar noon of that calendar date (≈ 12:00 UTC − lon/15 h). Valid while |UTC offset − lon/15| < 12 h.
    let t = Date.UTC(y, m - 1, d, 12) - (lonN / 15) * 3600000;
    for (let i = 0; i < 4; i++) {
      const sc = solarCoordinates(t);
      const dr = sc.declination * D2R;
      let haDeg = 0;
      if (kind !== 0) {
        const c = Math.cos(zDeg * D2R) / (Math.cos(latr) * Math.cos(dr)) - Math.tan(latr) * Math.tan(dr);
        if (!Number.isFinite(c) || c > 1 || c < -1) return null;
        haDeg = Math.acos(c) * R2D * kind; // kind −1 rise, +1 set
      }
      // minutes after 00:00 UTC of the UTC day containing t
      const utcDay = Math.floor(t / 86400000) * 86400000;
      let minUTC = 720 - 4 * (lonN - haDeg) - sc.eqTime;
      let tn = utcDay + minUTC * 60000;
      // keep the event within ±12 h of the previous estimate (day roll-over, O(1))
      tn -= Math.round((tn - t) / 86400000) * 86400000;
      t = tn;
    }
    return new Date(Math.round(t));
  };
  const sunrise = event(-1), sunset = event(1), solarNoon = event(0);
  const off = tzOffsetMinutes(solarNoon, timeZone);
  return {
    sunrise, sunset, solarNoon,
    dayLengthMin: sunrise && sunset ? (sunset - sunrise) / 60000 : null,
    utcOffsetMin: off,
    local: {
      sunrise: sunrise && formatLocal(sunrise, timeZone),
      sunset: sunset && formatLocal(sunset, timeZone),
      solarNoon: formatLocal(solarNoon, timeZone),
    },
  };
}
return { julianDay, solarCoordinates, refractionNOAA, sunPosition, sunVector, itmConvergence, tzOffsetMinutes, israelOffsetRule, localToUtc, formatLocal, sunTimes, D2R, R2D, ITM_LON0 };
})();

// ===== src/shadow.js
__m.shadow = (function () {
/* ESH27 twin physics — shadow.js
 * Shadow of a vertical object / prism building on FLAT, HORIZONTAL ground.
 *
 *   length L = h / tan(elevation)          (h above the ground plane)
 *   direction = sun azimuth + 180°         (shadow points away from the sun)
 *   inverse:  h = L · tan(elevation)  with error propagation identical to
 *             twin/pipeline/yazam/shadow.py:  dH = sqrt((tan(e)·dL)² + (L·sec²(e)·de)²)
 *
 * APPROXIMATIONS (labeled):
 *   [S1] Flat horizontal ground. Slopes / other buildings receiving the shadow are not modelled here
 *        (the 3D renderer's shadow map handles that visually).
 *   [S2] Sun as a point source: real shadows have a penumbra of width ≈ L·0.53° (sun's angular diameter),
 *        e.g. 0.9 m for a 100 m long shadow. penumbraWidth() reports it.
 *   [S3] shadowPolygon(): union of footprint and the footprint translated by the shadow vector, computed as
 *        a convex hull — EXACT for convex footprints, an over-estimate for concave (L/U-shaped) ones.
 *   Elevation uses the refracted (apparent) sun by default, because light follows the refracted ray.
 *   NOTE: shadow.py uses the geometric (unrefracted) elevation; difference is ~0.16° at 5°, 0.09° at 10°.
 */
const { sunPosition, D2R } = __m.sun;
/** Shadow of height h (m) for a given sun {elevation, azimuth} (deg). Returns null when sun ≤ 0°. */
function shadowFromSun(h, sun, gammaDeg = 0) {
  if (!sun || typeof sun !== 'object' || !Number.isFinite(h) || h < 0) return null;
  let elev, az;
  try { elev = sun.elevation; az = sun.azimuth; } catch (_) { return null; }
  if (!Number.isFinite(elev) || !Number.isFinite(az) || elev <= 0) return null;
  const el = Math.min(89.999, elev);
  const t = Math.tan(el * D2R);
  const L = h / t;
  if (!Number.isFinite(L)) return null;
  const dirAz = ((az + 180) % 360 + 360) % 360;  // true azimuth of the shadow direction [0,360)
  const a = (dirAz - (Number.isFinite(gammaDeg) ? gammaDeg : 0)) * D2R;                      // grid azimuth if gamma given
  // ground vector in the twin frame (x east, z south)
  return { length: L, azimuth: dirAz, dx: L * Math.sin(a), dz: -L * Math.cos(a), ratio: 1 / t,
           penumbra: penumbraWidth(L, el) };
}

/** Shadow of height h at an instant and place (uses sun.js). */
function shadowAt(h, date, lat, lon, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const sun = sunPosition(date, lat, lon, o);
  return { sun, shadow: shadowFromSun(h, sun, o.gammaDeg || 0) };
}

/** Width of the penumbra at the shadow tip (m) [S2]: object-top-to-tip distance × sun angular diameter. */
function penumbraWidth(L, elevationDeg, sunDiamDeg = 0.533) {
  if (!Number.isFinite(L) || !Number.isFinite(elevationDeg)) return 0;
  const sd = Number.isFinite(sunDiamDeg) ? sunDiamDeg : 0.533;
  const c = Math.max(1e-4, Math.cos(Math.max(-89.9, Math.min(89.9, elevationDeg)) * D2R));
  const slant = L / c;
  const out = slant * sd * D2R;
  return Number.isFinite(out) ? out : 0;
}

/** Inverse: height from a measured shadow length (mirrors shadow.py height_from_shadow). */
function heightFromShadow(L, date, lat, lon, lenSigma = 0.5, elevSigmaDeg = 0.1, opts = { refraction: false }) {
  if (!Number.isFinite(L) || L < 0 || L > 1e12) throw new Error('invalid shadow length (must be finite and non-negative)');
  const o = opts && typeof opts === 'object' ? opts : { refraction: false };
  const ls = Number.isFinite(lenSigma) ? lenSigma : 0.5;
  const es = Number.isFinite(elevSigmaDeg) ? elevSigmaDeg : 0.1;
  const s = sunPosition(date, lat, lon, o);
  if (s.elevation <= 5) throw new Error(`sun too low for a reliable measurement (${s.elevation.toFixed(1)} deg)`);
  const el = Math.min(89.999, s.elevation);
  const t = Math.tan(el * D2R);
  const h = L * t;
  const sigma = Math.hypot(t * ls, L / Math.cos(el * D2R) ** 2 * es * D2R);
  return { h, sigma, sun_elev: s.elevation, sun_az: s.azimuth, shadow_dir_az: (s.azimuth + 180) % 360 };
}

/** Project a 3D point (x,y,z) along the sun ray onto the plane y = groundY. sunDir = sunVector(...). */
function projectToGround(p, sunDir, groundY = 0) {
  if (!p || !sunDir || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) ||
      !Number.isFinite(sunDir.x) || !Number.isFinite(sunDir.y) || !Number.isFinite(sunDir.z) ||
      !(sunDir.y > 1e-6) || !Number.isFinite(groundY)) return null;
  const k = (p.y - groundY) / sunDir.y;
  if (!Number.isFinite(k)) return null;
  const rx = p.x - sunDir.x * k, rz = p.z - sunDir.z * k;
  if (!Number.isFinite(rx) || !Number.isFinite(rz)) return null;
  return { x: rx, y: groundY, z: rz };
}

/** Shadow polygon of a prism building (footprint [[x,z],...], height h above ground) [S3]. */
function shadowPolygon(footprint, h, sunDir) {
  if (!Array.isArray(footprint) || !footprint.length || !sunDir || !Number.isFinite(sunDir.x) ||
      !Number.isFinite(sunDir.y) || !Number.isFinite(sunDir.z) || !(sunDir.y > 1e-4) || !Number.isFinite(h) || h < 0) return null;
  const valid = footprint.filter(q => Array.isArray(q) && q.length >= 2 && Number.isFinite(q[0]) && Number.isFinite(q[1]));
  if (!valid.length) return [];
  const k = h / sunDir.y;
  if (!Number.isFinite(k)) return null;
  const pts = valid.map(([x, z]) => [x, z]);
  for (const [x, z] of valid) {
    const sx = x - sunDir.x * k, sz = z - sunDir.z * k;
    if (!Number.isFinite(sx) || !Number.isFinite(sz)) return null;
    pts.push([sx, sz]);
  }
  return convexHull(pts);
}

/** Point-in-polygon (ray casting), polygon [[x,z],...]. */
function pointInPolygon(x, z, poly) {
  if (!Array.isArray(poly) || poly.length < 3 || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  const valid = poly.filter(q => Array.isArray(q) && q.length >= 2 && Number.isFinite(q[0]) && Number.isFinite(q[1]));
  if (valid.length < 3) return false;
  let inside = false;
  for (let i = 0, j = valid.length - 1; i < valid.length; j = i++) {
    const [xi, zi] = valid[i], [xj, zj] = valid[j];
    if ((zi > z) !== (zj > z)) {
      const t = (z - zi) / (zj - zi);
      if (Number.isFinite(t) && x < xi + (xj - xi) * t) inside = !inside;
    }
  }
  return inside;
}

/** Andrew's monotone chain convex hull. */
function convexHull(points) {
  if (!Array.isArray(points) || !points.length) return [];
  const raw = points.filter(q => Array.isArray(q) && q.length >= 2 && Number.isFinite(q[0]) && Number.isFinite(q[1]))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const p = [];
  for (const q of raw) {
    const prev = p[p.length - 1];
    if (!prev || prev[0] !== q[0] || prev[1] !== q[1]) p.push(q);
  }
  if (p.length < 3) return p;
  let scale = 1;
  for (const q of p) { const m = Math.max(Math.abs(q[0]), Math.abs(q[1])); if (m > scale) scale = m; }
  const inv = scale > 1e100 ? 1 / scale : 1;
  const cross = (o, a, b) => ((a[0] - o[0]) * inv) * ((b[1] - o[1]) * inv) - ((a[1] - o[1]) * inv) * ((b[0] - o[0]) * inv);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}
return { shadowFromSun, shadowAt, penumbraWidth, heightFromShadow, projectToGround, shadowPolygon, pointInPolygon, convexHull };
})();

// ===== src/wind.js
__m.wind = (function () {
/* ESH27 twin physics — wind.js
 * Wind field for drone/flight tests in a city.  *** NOT CFD. *** Mean profile + turbulence are standard
 * engineering models; the building effects are labeled HEURISTICS that only reproduce the qualitative
 * features of real urban flow (shelter, roof separation/speed-up, channelling). Use for training, demos and
 * first-order checks — never to certify a flight or a structure.
 *
 * MEAN PROFILE (neutral stability):
 *   u(z) = u* /κ · ln((z − d)/z0)                                     log law, κ = 0.4
 *   z0 (roughness length) from the WMO/Davenport classes  https://codes.wmo.int/wmdr/SurfaceRoughnessDavenport
 *     open 0.03 m, "closed" (homogeneous city) 1.0 m, "chaotic" (centre with high-rise) ≥ 2 m.
 *   If building heights are known: d ≈ 0.7·H, z0 ≈ 0.1·H (Grimmond & Oke 1999 rule of thumb,
 *     J. Appl. Meteor. 38:1262 "Aerodynamic properties of urban areas derived from analysis of surface form").
 *   Input wind = a met-station value at 10 m over OPEN terrain (z0 = 0.03 m, e.g. Open-Meteo wind_speed_10m).
 *   It is carried to the city through a blending height zb = 60 m where both profiles meet [W1]
 *   (Wieringa 1986, QJRMS 112:867 — roughness-dependent interpolation of wind).
 *   [W2] Below roof level (z < d + z0 … H) the log law is invalid: an exponential canopy profile
 *        u(z) = u(H)·exp(a(z/H − 1)), a = 2 is used (Macdonald 2000, BLM 97:25; a is an assumed value).
 *
 * TURBULENCE (gusts): Dryden low-altitude model, MIL-F-8785C / MIL-HDBK-1797, as documented in
 *   https://www.mathworks.com/help/aeroblks/drydenwindturbulencemodelcontinuous.html
 *   h in feet:  σw = 0.1·W20,  σu = σv = σw/(0.177 + 0.000823h)^0.4,  Lw = h,  Lu = Lv = h/(0.177+0.000823h)^1.2
 *   W20 = mean wind at 20 ft (6.1 m).
 *   [W3] Each component is generated as a first-order Gauss–Markov process with time constant L/V
 *        (exact discretisation). This is exactly Dryden's u-spectrum; for v, w Dryden uses a 2nd-order
 *        filter — the first-order version has the same variance and correlation time (approximation).
 *   [W4] Taylor frozen turbulence with V = max(local mean wind, 1 m/s) (the drone may hover).
 *   [W5] Turbulence is spatially uniform (one random state per field). No eddies shed by buildings.
 *   [W6] Dryden was derived for open terrain / aircraft; real urban turbulence intensity near roofs is
 *        typically higher. `turbulenceScale` lets a user raise it; default 1 (no invented factor).
 *
 * BUILDING HEURISTICS (labeled H1–H5), boxes {x, z, sx, sz, h, rot}:
 *   Scale length R = Bs^0.67·BL^0.33 (Bs/BL = smaller/larger of height and cross-wind width), and the roof
 *   recirculation Hc = 0.22R, Lc = 0.9R, downwind cavity Lr = R — ASHRAE Handbook Fundamentals ch.
 *   "Airflow around buildings" (Wilson 1979); ASHRAE says these are approximate and that upwind
 *   turbulence may halve the coefficients.
 *   H1 inside a building: 0.
 *   H2 lee cavity (0 < s < Lr, below roof): speed × 0.15; then linear recovery to × 1 at s = Lr + 4R.
 *   H3 windward face (upwind, s < 0.5R): speed reduced to × 0.5 at the face, upwash above 0.6h,
 *      downwash below (the "standing vortex" that brings roof-level wind to the street).
 *   H4 roof: within Hc of the roof near the upwind edge → × 0.3 (separation bubble); above that
 *      a speed-up layer × (1 + 0.25·exp(−Δz/0.3R)).
 *   H5 street canyon: if walls exist on BOTH sides across the wind within 60 m and the canyon axis is
 *      aligned with the wind (|cos| > 0.7), speed × (1 + 0.3·k·min(1, H/W)) and the direction is steered
 *      along the canyon ("channelling", Oke 1988, Energy & Buildings 11:103). Perpendicular canyons
 *      are covered by H2 (Oke's skimming / wake-interference regimes, qualitatively).
 *   The numeric factors 0.15, 0.5, 0.3, 0.25, 0.3 are ASSUMED round numbers, not fitted to data.
 *
 * SEA SURFACE (option sea: true, no buildings):
 *   z0 = α·u*²/g + 0.11·ν/u*,  α = 0.011, ν = 1.5e-5 m²/s  (Charnock 1955, QJRMS 81:639; smooth-flow term and
 *   α from Smith 1988, JGR 93(C12):15467). u* is solved implicitly with the log law. The land station wind is
 *   carried to the sea through the same blending height zb (Wieringa 1986), so at zb sea = land.
 *   Checked against the bulk drag coefficient of Smith 1980 (JPO 10:709) CD10 = (0.61 + 0.063·U10)·1e-3.
 *   [W7] APPROXIMATION: equilibrium sea (no fetch / internal boundary layer at the coast, no wave age:
 *        α ranges 0.011–0.018 in the literature), neutral stability.
 */
const CHARNOCK_ALPHA = 0.011, NU_AIR = 1.5e-5, G0 = 9.81;

const D2R = Math.PI / 180;
const KAPPA = 0.4;
const FT = 0.3048;

/** Deterministic PRNG (mulberry32) + Box–Muller normal. */
function makeRng(seed = 1) {
  let a = (typeof seed === 'number' && Number.isFinite(seed)) ? (seed >>> 0) : 1;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let spare = null;
  const n = () => { if (spare !== null) { const s = spare; spare = null; return s; }
    let x = 0, y = 0; while (x === 0) x = u(); y = u();
    const r = Math.sqrt(-2 * Math.log(x)); spare = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); };
  return { uniform: u, normal: n };
}

/** Log-law speed at height z (above ground) for friction velocity uStar. */
function logLaw(z, uStar, z0, d = 0) {
  if (!Number.isFinite(z) || !Number.isFinite(uStar) || !Number.isFinite(z0) || !Number.isFinite(d) || !(z0 > 0)) return 0;
  const zz = z - d;
  if (zz <= z0) return 0;
  return (uStar / KAPPA) * Math.log(zz / z0);
}

/** Sea roughness length (m) for friction velocity uStar (Charnock + smooth flow). [W7] */
function seaZ0(uStar) {
  const u = Number.isFinite(uStar) ? Math.max(uStar, 1e-3) : 1e-3;
  return CHARNOCK_ALPHA * u * u / G0 + 0.11 * NU_AIR / u;
}

/** Friction velocity over the sea such that the log law gives speed U at height z (fixed point, |Δ| < 1e-12). */
function seaUstar(U, z) {
  if (!(Number.isFinite(U) && U > 0) || !(Number.isFinite(z) && z > 0)) return 0;
  let us = Math.max(0.04 * U, 1e-3);
  for (let i = 0; i < 100; i++) {
    const z0 = seaZ0(us);
    if (z <= z0 * 1.0001) return 0;
    const n = (KAPPA * U) / Math.log(z / z0);
    if (!Number.isFinite(n)) return 0;
    if (Math.abs(n - us) < 1e-12) return n;
    us = n;
  }
  return us;
}

/** Dryden low-altitude intensities and scales (SI in, SI out). h in metres (clamped ≥ 3 m). */
function drydenParams(hMeters, W20) {
  const hm = Number.isFinite(hMeters) ? hMeters : 10;
  const w20 = Number.isFinite(W20) ? Math.max(0, W20) : 0;
  const hf = Math.max(10, Math.min(1000, hm / FT));            // MIL spec low-alt formulas, ft
  const sw = 0.1 * w20;
  const k = 0.177 + 0.000823 * hf;
  const su = sw / Math.pow(k, 0.4);
  const Lw = hf * FT, Lu = (hf / Math.pow(k, 1.2)) * FT;
  return { sigmaU: su, sigmaV: su, sigmaW: sw, Lu, Lv: Lu, Lw };
}

/** ASHRAE / Wilson scaling length R for an upwind face of height h and cross-wind width w. */
function ashraeR(h, w) {
  const hh = Number.isFinite(h) && h > 0 ? h : 0;
  const ww = Number.isFinite(w) && w > 0 ? w : 0;
  if (hh === 0 || ww === 0) return 0;
  const bs = Math.min(hh, ww), bl = Math.max(hh, ww);
  return Math.pow(bs, 0.67) * Math.pow(bl, 0.33);
}

/**
 * Create a wind field.
 * @param {object} o
 *   speed10   m/s at 10 m over open terrain (met-station / forecast value)
 *   fromDeg   meteorological direction the wind blows FROM, degrees from true north (270 = westerly)
 *   gammaDeg  ITM convergence (sun.itmConvergence) if the twin is laid out on the ITM grid
 *   z0, d     urban roughness length and displacement (default from buildings: 0.1H / 0.7H, else 1.0 / 0)
 *   buildings [{x, z, sx, sz, h, rot}]  boxes in the twin frame (x east, z south), rot (rad) about +y with
 *             local x axis = (cos rot, sin rot) in (x,z)  → three.js mesh.rotation.y = −rot
 *   gusts     true/false, seed, turbulenceScale (default 1)
 *   groundY   ground elevation (flat) [assumption: flat ground]
 */
function createWind(o = {}) {
  const opt = o && typeof o === 'object' ? o : {};
  const fin = (v, fb) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
  const rawB = Array.isArray(opt.buildings) ? opt.buildings.filter(b => b && typeof b === 'object' &&
    Number.isFinite(b.x) && Number.isFinite(b.z) && Number.isFinite(b.sx) && Number.isFinite(b.sz) && Number.isFinite(b.h)) : [];
  const W = {
    speed10: Math.max(0, Math.min(200, fin(opt.speed10, 5))), fromDeg: fin(opt.fromDeg, 270), gammaDeg: fin(opt.gammaDeg, 0),
    buildings: rawB, gusts: opt.gusts ?? true, turbulenceScale: Math.max(0, Math.min(20, fin(opt.turbulenceScale, 1))),
    groundY: fin(opt.groundY, 0), zb: 60, z0open: 0.03, canopyA: 2, urbanEffects: opt.urbanEffects ?? true,
    sea: !!opt.sea,
  };
  const hs = W.buildings.map((b) => Math.max(0, b.h));
  const Hm = Number.isFinite(opt.meanHeight) ? Math.max(0, opt.meanHeight) : (hs.length ? hs.reduce((a, b) => a + b, 0) / hs.length : 0);
  W.Hm = Hm;
  W.z0 = Number.isFinite(opt.z0) && opt.z0 > 0 ? opt.z0 : (Hm > 0 ? Math.max(0.1 * Hm, 0.03) : 1.0);
  W.d = Number.isFinite(opt.d) && opt.d >= 0 ? opt.d : (Hm > 0 ? 0.7 * Hm : 0);
  W.zb = Math.max(W.zb, 2 * Hm, W.d + W.z0 * 2);   // blending height >= 2H and strictly above d + z0
  const rng = makeRng(opt.seed ?? 12345);
  const gs = { u: 0, v: 0, w: 0, t: 0 };

  const flow = () => {
    const fd = Number.isFinite(W.fromDeg) ? W.fromDeg : 270;
    const gd = Number.isFinite(W.gammaDeg) ? W.gammaDeg : 0;
    const a = ((fd + 180) - gd) * D2R;
    return { x: Math.sin(a), z: -Math.cos(a) };
  };

  /** Mean (no gust, no buildings) horizontal speed at height above ground z. */
  function meanSpeed(z) {
    const sp10 = (typeof W.speed10 === 'number' && Number.isFinite(W.speed10) && W.speed10 > 0) ? W.speed10 : 0;
    if (!Number.isFinite(z) || sp10 === 0) return 0;
    const z0open = (typeof W.z0open === 'number' && Number.isFinite(W.z0open) && W.z0open > 0 && W.z0open < 10) ? W.z0open : 0.03;
    const hm = (typeof W.Hm === 'number' && Number.isFinite(W.Hm) && W.Hm > 0) ? W.Hm : 0;
    const z0 = (typeof W.z0 === 'number' && Number.isFinite(W.z0) && W.z0 > 0) ? W.z0 : 1.0;
    const d = (typeof W.d === 'number' && Number.isFinite(W.d) && W.d >= 0) ? W.d : 0;
    const zb = Math.max((typeof W.zb === 'number' && Number.isFinite(W.zb) && W.zb > 0) ? W.zb : 60, 2 * hm, d + z0 * 2);
    const canopyA = (typeof W.canopyA === 'number' && Number.isFinite(W.canopyA) && W.canopyA >= 0) ? W.canopyA : 2;
    const uStarOpen = (sp10 * KAPPA) / Math.log(10 / z0open);
    const ub = logLaw(zb, uStarOpen, z0open);                   // [W1] speed at blending height
    if (W.sea && !(hm > 0)) {                                     // [W7] open sea, Charnock roughness
      const us = seaUstar(ub, zb), z0s = seaZ0(us);
      return logLaw(Math.max(z, z0s * 1.0001), us, z0s);
    }
    const uStar = (ub * KAPPA) / Math.log((zb - d) / z0);
    const Hc = Math.max(hm, d + z0 * 1.5);
    if (z >= Hc || d === 0) return logLaw(Math.max(z, d + z0 * 1.0001), uStar, z0, d);
    const uH = logLaw(Hc, uStar, z0, d);
    return uH * Math.exp(canopyA * (Math.max(z, 0) / Hc - 1)); // [W2]
  }
  W.meanSpeed = meanSpeed;
  W.W20 = () => {                                                  // 20 ft wind over open terrain
    const sp10 = (typeof W.speed10 === 'number' && Number.isFinite(W.speed10) && W.speed10 > 0) ? W.speed10 : 0;
    const z0open = (typeof W.z0open === 'number' && Number.isFinite(W.z0open) && W.z0open > 0 && W.z0open < 10) ? W.z0open : 0.03;
    const uStarOpen = (sp10 * KAPPA) / Math.log(10 / z0open);
    return logLaw(6.096, uStarOpen, z0open);
  };

  /** Advance turbulence by dt at reference height h (call once per physics step). [W3][W4][W5] */
  W.step = function (dt, h = 10) {
    if (!Number.isFinite(dt) || dt < 0) return;
    const sdt = Math.min(dt, 60);
    const hh = Number.isFinite(h) ? Math.max(h, 3) : 10;
    gs.t += sdt;
    const sp10 = (typeof W.speed10 === 'number' && Number.isFinite(W.speed10) && W.speed10 > 0) ? W.speed10 : 0;
    if (!W.gusts || !(sp10 > 0)) { gs.u = gs.v = gs.w = 0; return; }
    const V = Math.max(1, meanSpeed(hh));
    const p = drydenParams(hh, W.W20());
    for (const [k, L] of [['u', p.Lu], ['v', p.Lv], ['w', p.Lw]]) {
      const a = Math.exp(-(V * sdt) / Math.max(L, 1e-6));
      gs[k] = a * gs[k] + Math.sqrt(Math.max(0, 1 - a * a)) * rng.normal();      // unit-variance process
    }
  };
  W.gustState = () => ({ ...gs });

  /** Local building modification (H1–H5). Returns {fx, fz (direction), f (speed factor), vy (vertical, × U), zone}. */
  function urban(x, y, z, fl) {
    let f = 1, vy = 0, zone = 'free', dirX = fl.x, dirZ = fl.z;
    const gY = (typeof W.groundY === 'number' && Number.isFinite(W.groundY)) ? W.groundY : 0;
    const yy = y - gY;
    const px = -fl.z, pz = fl.x; // cross-wind unit vector
    const blds = Array.isArray(W.buildings) ? W.buildings : [];
    for (const b of blds) {
      if (!b || typeof b !== 'object' || !(typeof b.h === 'number' && Number.isFinite(b.h) && b.h > 0) || !(typeof b.sx === 'number' && Number.isFinite(b.sx) && b.sx > 0) || !(typeof b.sz === 'number' && Number.isFinite(b.sz) && b.sz > 0) || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
      const rot = (typeof b.rot === 'number' && Number.isFinite(b.rot)) ? b.rot : 0;
      const c = Math.cos(rot), s = Math.sin(rot);
      const dx = x - b.x, dz = z - b.z;
      const lx = dx * c + dz * s, lz = -dx * s + dz * c;
      const inFoot = Math.abs(lx) <= b.sx / 2 && Math.abs(lz) <= b.sz / 2;
      if (inFoot && yy <= b.h) return { f: 0, vy: 0, fx: dirX, fz: dirZ, zone: 'inside' };          // H1
      // projections of the box on along-wind (hl) and cross-wind (hw) axes (bounding approx for rotated boxes)
      const exw = c * fl.x + s * fl.z, ezw = -s * fl.x + c * fl.z;
      const hl = Math.abs(b.sx / 2 * exw) + Math.abs(b.sz / 2 * ezw);
      const hw = Math.abs(b.sx / 2 * (c * px + s * pz)) + Math.abs(b.sz / 2 * (-s * px + c * pz));
      const along = dx * fl.x + dz * fl.z, cross = dx * px + dz * pz;
      const R = ashraeR(b.h, 2 * hw);
      if (!(R > 1e-6)) continue;
      const latFade = Math.max(0, Math.min(1, (hw + 0.25 * R - Math.abs(cross)) / (0.5 * R)));  // soft lateral edge
      if (inFoot) { // H4 roof
        const dzRoof = yy - b.h, fromUpwind = along + hl;
        if (dzRoof < 0.22 * R && fromUpwind < 0.9 * R) { f = Math.min(f, 0.3); zone = 'roof-separation'; }
        else if (dzRoof < 3 * R) { const k = 1 + 0.25 * Math.exp(-dzRoof / (0.3 * R)); if (zone === 'free' || k > f) { f = Math.max(f, k); zone = 'roof-speedup'; } }
        continue;
      }
      if (latFade <= 0) continue;
      const sLee = along - hl;     // distance behind leeward face
      const sUp = -along - hl;     // distance in front of windward face
      if (sLee > 0 && yy < b.h) {  // H2
        const Lr = R, Lrec = R + 4 * R;
        let k;
        if (sLee < Lr) k = 0.15; else if (sLee < Lrec) k = 0.15 + 0.85 * (sLee - Lr) / (Lrec - Lr); else k = 1;
        k = 1 - (1 - k) * latFade * Math.min(1, (b.h - yy) / (0.2 * b.h) + 0.0);
        if (k < f) { f = k; zone = sLee < Lr ? 'lee-cavity' : 'lee-wake'; }
      } else if (sUp > 0 && sUp < 0.5 * R && yy < b.h) {           // H3
        const prox = (1 - sUp / (0.5 * R)) * latFade;
        const k = 1 - 0.5 * prox;
        if (k < f) { f = k; zone = 'windward'; }
        vy += (yy > 0.6 * b.h ? 0.3 : -0.15) * prox;
      }
    }
    // H5 street canyon / channelling
    if (zone === 'free' || zone === 'lee-wake') {
      const hitL = ray(x, z, yy, px, pz), hitR = ray(x, z, yy, -px, -pz);
      if (hitL && hitR) {
        const Wd = hitL.t + hitR.t, H = Math.min(hitL.h, hitR.h);
        const tx = -hitL.nz, tz = hitL.nx;                          // wall tangent = canyon axis
        const al = tx * fl.x + tz * fl.z, a = Math.abs(al);
        if (a > 0.7 && Wd > 1e-6) {
          const k = (a - 0.7) / 0.3;
          f *= 1 + 0.3 * k * Math.min(1, H / Wd);
          const sg = al >= 0 ? 1 : -1;
          dirX = fl.x * (1 - k) + tx * sg * k; dirZ = fl.z * (1 - k) + tz * sg * k;
          const n = Math.hypot(dirX, dirZ) || 1; dirX /= n; dirZ /= n;
          zone = 'canyon-channel';
        }
      }
    }
    return { f, vy, fx: dirX, fz: dirZ, zone };
  }

  /** 2D ray vs building boxes taller than yy (max 60 m). Returns nearest {t, h, nx, nz}. */
  function ray(x, z, yy, dx, dz) {
    let best = null;
    const blds = Array.isArray(W.buildings) ? W.buildings : [];
    for (const b of blds) {
      if (!b || typeof b !== 'object' || !(typeof b.h === 'number' && Number.isFinite(b.h) && b.h > yy) || !(typeof b.sx === 'number' && Number.isFinite(b.sx) && b.sx > 0) || !(typeof b.sz === 'number' && Number.isFinite(b.sz) && b.sz > 0) || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
      const rot = (typeof b.rot === 'number' && Number.isFinite(b.rot)) ? b.rot : 0;
      const c = Math.cos(rot), s = Math.sin(rot);
      const ox = (x - b.x) * c + (z - b.z) * s, oz = -(x - b.x) * s + (z - b.z) * c;
      const vx = dx * c + dz * s, vz = -dx * s + dz * c;
      let t0 = 0, t1 = 60, nAxis = -1, nSign = 0;
      for (const [o, v, half, ax] of [[ox, vx, b.sx / 2, 0], [oz, vz, b.sz / 2, 1]]) {
        if (Math.abs(v) < 1e-12) { if (Math.abs(o) > half) { t0 = 1e9; break; } continue; }
        let ta = (-half - o) / v, tb = (half - o) / v, sg = -1;
        if (ta > tb) { const q = ta; ta = tb; tb = q; sg = 1; }
        if (ta > t0) { t0 = ta; nAxis = ax; nSign = sg; }
        if (tb < t1) t1 = tb;
      }
      if (t0 <= t1 && t0 > 0 && t0 < 60 && (!best || t0 < best.t)) {
        const lnx = nAxis === 0 ? nSign : 0, lnz = nAxis === 1 ? nSign : 0;
        best = { t: t0, h: b.h, nx: lnx * c - lnz * s, nz: lnx * s + lnz * c };
      }
    }
    return best;
  }

  /**
   * Wind vector (m/s) at a point in the twin frame. out = {x,y,z, speed, mean, zone, gust:{u,v,w}}
   */
  W.at = function (x, y, z, out = {}) {
    if (!out || typeof out !== 'object' || !Object.isExtensible(out) || Object.isFrozen(out)) out = {};
    const gY = (typeof W.groundY === 'number' && Number.isFinite(W.groundY)) ? W.groundY : 0;
    const px0 = Number.isFinite(x) ? x : 0, py0 = Number.isFinite(y) ? y : gY, pz0 = Number.isFinite(z) ? z : 0;
    const fl = flow();
    const zz = Math.max(0, py0 - gY);
    let U = meanSpeed(zz);
    const hasBlds = Array.isArray(W.buildings) && W.buildings.length > 0;
    let u = W.urbanEffects && hasBlds ? urban(px0, py0, pz0, fl) : { f: 1, vy: 0, fx: fl.x, fz: fl.z, zone: 'free' };
    U *= u.f;
    let gx = 0, gy = 0, gz = 0;
    if (W.gusts && u.zone !== 'inside') {
      const p = drydenParams(Math.max(zz, 3), W.W20());
      const s = (typeof W.turbulenceScale === 'number' && Number.isFinite(W.turbulenceScale) && W.turbulenceScale >= 0) ? Math.min(20, W.turbulenceScale) : 1;
      const gu = gs.u * p.sigmaU * s, gv = gs.v * p.sigmaV * s, gw = gs.w * p.sigmaW * s;
      const px = -u.fz, pz = u.fx;
      gx = u.fx * gu + px * gv; gz = u.fz * gu + pz * gv; gy = gw;
      // near the ground the vertical gust must vanish (no flow through the ground)
      gy *= Math.min(1, zz / 3);
    }
    const rx = u.fx * U + gx, rz = u.fz * U + gz, ry = u.vy * U + gy, rSpd = Math.hypot(rx, ry, rz);
    try {
      out.x = rx; out.z = rz; out.y = ry;
      out.speed = rSpd; out.mean = U; out.zone = u.zone;
    } catch (_) {
      return { x: rx, y: ry, z: rz, speed: rSpd, mean: U, zone: u.zone };
    }
    return out;
  };
  return W;
}
return { makeRng, logLaw, seaZ0, seaUstar, drydenParams, ashraeR, createWind, CHARNOCK_ALPHA };
})();

// ===== src/drone.js
__m.drone = (function () {
/* ESH27 twin physics — drone.js
 * Quadcopter rigid-body model (6-DoF) + cascaded controller for "arcade" stick input,
 * fixed-timestep integration that is independent of the render frame rate.
 *
 * FRAMES: world = twin frame (x east, y up, z south). Body frame: x = right, y = up (thrust axis),
 *   z = back, i.e. forward is −z — the same convention as a three.js Object3D, so
 *   mesh.quaternion.set(q.x, q.y, q.z, q.w) and mesh.position.copy(p) render it directly.
 *
 * PHYSICS:
 *   rotor thrust T_i = kT·Ω_i², reaction torque Q_i = ±kQ·Ω_i²  (standard quadrotor model, e.g.
 *     Mahony, Kumar & Corke 2012, IEEE RAM 19(3) "Multirotor Aerial Vehicles")
 *   m·dv/dt = R·(0, ΣT, 0) − m·g·ŷ + F_drag(v − wind)
 *   I·dω/dt = τ − ω × Iω − c_ω·ω
 *   F_drag = −½ρ|v_r|·diag(CdA_side, CdA_top, CdA_side)·v_r   in body axes (quadratic) [D1]
 *   Motor: first-order lag τ_m on Ω [D2]. Battery: energy integrator, voltage(SOC), Ω_max ∝ V [D3].
 *   Rotor power: momentum theory P = T^1.5/√(2ρA) / FM / η + drag power [D4].
 *
 * INTEGRATION: semi-implicit (symplectic) Euler, h = 1/250 s; rotation by exact quaternion exponential.
 *   Stepper counts steps from the accumulated sim time → the same step sequence at 30, 60 or 144 fps.
 *
 * PARAMETERS — "phantom4pro" preset, from DJI Phantom 4 Pro V2.0 specifications
 *   https://www.dji.com/support/product/phantom-4-pro-v2  (takeoff weight 1375 g, diagonal 350 mm,
 *   max speed 72 km/h S-mode, max ascent 6 m/s, descent 4 m/s, max tilt 42° S / 25° P,
 *   max angular speed 250°/s S, wind resistance 10 m/s, 5870 mAh 15.2 V 89.2 Wh, ~30 min).
 *   ESTIMATES (not published by DJI, labeled):
 *     [E1] thrust/weight 2.0 (a 42° bank in level flight needs ≥ 1/cos42° = 1.35; 2 is a common design value)
 *     [E2] Ω_max 1000 rad/s, so kT = T_max/Ω_max²; kQ = 0.016 m·kT (typical torque/thrust ratio for 9–10" props)
 *     [E3] inertia from a box body (1.135 kg, 0.20×0.10×0.20 m) + 4 point motors (60 g) at the arm ends
 *     [E4] CdA_top 0.06 m² assumed (plan area ~0.06 m² × Cd ~1); CdA_side 0.0495 m² then CALIBRATED so that
 *          steady level flight at the published max tilt 42° gives the published 20 m/s (assumes S-mode speed
 *          is drag-limited at max tilt). Steady state in body-axis drag:
 *          tanθ = q(a·cos²θ + b·sin²θ) / (m·g + q(b − a)·sinθ·cosθ),  q = ½ρv², a = CdA_side, b = CdA_top
 *     [E5] prop radius 0.119 m (9.4" 9450 props), figure of merit 0.6, motor+ESC efficiency 0.85
 *     [D2] τ_m 0.03 s; [D3] 4S LiPo V_oc = 14.0 + 2.8·SOC (linear — real curve is flatter mid-range)
 */

const G = 9.80665;

const PRESETS = Object.freeze({
  phantom4pro: Object.freeze({
    name: 'DJI Phantom 4 Pro V2.0 class (1.375 kg)',
    mass: 1.375, arm: 0.175, rho: 1.225,
    thrustToWeight: 2.0, omegaMax: 1000, kQoverkT: 0.016, motorTau: 0.03,
    inertia: Object.freeze([0.0083, 0.0147, 0.0083]), angDamp: 0.002,
    cdaSide: 0.0495, cdaTop: 0.06,
    propRadius: 0.119, figureOfMerit: 0.6, etaElec: 0.85,
    batteryWh: 89.2, vFull: 16.8, vEmpty: 14.0,
    // controller limits (S-mode values from DJI spec)
    maxTiltDeg: 42, maxSpeed: 20, maxUp: 6, maxDown: 4, maxRateDeg: 250, yawRateDeg: 150,
  }),
});

// ------------------------------------------------------------------ small vector / quaternion helpers
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = (a) => Math.hypot(a.x, a.y, a.z);
const scl = (a, s) => v3(a.x * s, a.y * s, a.z * s);
const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const norm = (a) => { const l = len(a) || 1; return scl(a, 1 / l); };
const clamp = (x, a, b) => (!Number.isFinite(x) ? a : Math.max(a, Math.min(b, x)));
const fin0 = (x) => (Number.isFinite(x) ? x : 0);

function qMul(a, b) {
  if (!a || !b) return { w: 1, x: 0, y: 0, z: 0 };
  return { w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
           y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w };
}
function qRotate(q, v) { // body → world
  if (!q || !v) return v3();
  const { w, x, y, z } = q;
  const tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x);
  return v3(v.x + w * tx + (y * tz - z * ty), v.y + w * ty + (z * tx - x * tz), v.z + w * tz + (x * ty - y * tx));
}
const qConj = (q) => ({ w: q.w, x: -q.x, y: -q.y, z: -q.z });
const qRotateInv = (q, v) => qRotate(qConj(q), v);
function qNorm(q) { const l = Math.hypot(q.w, q.x, q.y, q.z); return l > 1e-12 ? { w: q.w / l, x: q.x / l, y: q.y / l, z: q.z / l } : { w: 1, x: 0, y: 0, z: 0 }; }
function qFromAxisAngle(ax, ang) {
  if (!ax || !Number.isFinite(ang)) return { w: 1, x: 0, y: 0, z: 0 };
  const s = Math.sin(ang / 2), a = norm(ax);
  return { w: Math.cos(ang / 2), x: a.x * s, y: a.y * s, z: a.z * s };
}
/** Rotation matrix columns (body axes in world) → quaternion. */
function qFromBasis(bx, by, bz) {
  const m00 = bx.x, m01 = by.x, m02 = bz.x, m10 = bx.y, m11 = by.y, m12 = bz.y, m20 = bx.z, m21 = by.z, m22 = bz.z;
  const tr = m00 + m11 + m22; let q;
  if (tr > 0) { const s = Math.sqrt(Math.max(1e-12, tr + 1)) * 2; q = { w: 0.25 * s, x: (m21 - m12) / s, y: (m02 - m20) / s, z: (m10 - m01) / s }; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(Math.max(1e-12, 1 + m00 - m11 - m22)) * 2; q = { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s }; }
  else if (m11 > m22) { const s = Math.sqrt(Math.max(1e-12, 1 + m11 - m00 - m22)) * 2; q = { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s }; }
  else { const s = Math.sqrt(Math.max(1e-12, 1 + m22 - m00 - m11)) * 2; q = { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s }; }
  return qNorm(q);
}

function invert4(M) {
  const n = 4, A = M.map((r, i) => [...r, ...[0, 0, 0, 0].map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c]; for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((r) => r.slice(n));
}

// ------------------------------------------------------------------ model
function createDrone(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const P = { ...PRESETS.phantom4pro, ...(o.params && typeof o.params === 'object' ? o.params : {}) };
  const posNum = (v, fb) => (Number.isFinite(v) && v > 0 ? v : fb);
  P.mass = posNum(P.mass, PRESETS.phantom4pro.mass);
  P.arm = posNum(P.arm, PRESETS.phantom4pro.arm);
  P.rho = posNum(P.rho, PRESETS.phantom4pro.rho);
  P.thrustToWeight = posNum(P.thrustToWeight, PRESETS.phantom4pro.thrustToWeight);
  P.omegaMax = posNum(P.omegaMax, PRESETS.phantom4pro.omegaMax);
  P.kQoverkT = posNum(P.kQoverkT, PRESETS.phantom4pro.kQoverkT);
  P.motorTau = posNum(P.motorTau, PRESETS.phantom4pro.motorTau);
  P.propRadius = posNum(P.propRadius, PRESETS.phantom4pro.propRadius);
  P.figureOfMerit = posNum(P.figureOfMerit, PRESETS.phantom4pro.figureOfMerit);
  P.etaElec = posNum(P.etaElec, PRESETS.phantom4pro.etaElec);
  P.batteryWh = posNum(P.batteryWh, PRESETS.phantom4pro.batteryWh);
  P.vFull = posNum(P.vFull, PRESETS.phantom4pro.vFull);
  P.vEmpty = (typeof P.vEmpty === 'number' && Number.isFinite(P.vEmpty) && P.vEmpty >= 0 && P.vEmpty <= P.vFull) ? P.vEmpty : Math.min(PRESETS.phantom4pro.vEmpty, P.vFull);
  const nnNum = (v, fb) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fb);
  P.angDamp = nnNum(P.angDamp, PRESETS.phantom4pro.angDamp);
  P.cdaSide = nnNum(P.cdaSide, PRESETS.phantom4pro.cdaSide);
  P.cdaTop = nnNum(P.cdaTop, PRESETS.phantom4pro.cdaTop);
  P.maxTiltDeg = clamp(posNum(P.maxTiltDeg, PRESETS.phantom4pro.maxTiltDeg), 1, 75);
  P.maxSpeed = posNum(P.maxSpeed, PRESETS.phantom4pro.maxSpeed);
  P.maxUp = posNum(P.maxUp, PRESETS.phantom4pro.maxUp);
  P.maxDown = posNum(P.maxDown, PRESETS.phantom4pro.maxDown);
  P.maxRateDeg = posNum(P.maxRateDeg, PRESETS.phantom4pro.maxRateDeg);
  P.yawRateDeg = posNum(P.yawRateDeg, PRESETS.phantom4pro.yawRateDeg);
  if (!Array.isArray(P.inertia) || P.inertia.length < 3 || P.inertia.some(x => !(Number.isFinite(x) && x > 0))) {
    P.inertia = PRESETS.phantom4pro.inertia.slice();
  }
  const tMaxRotor = (P.thrustToWeight * P.mass * G) / 4;
  P.kT = tMaxRotor / (P.omegaMax * P.omegaMax);
  P.kQ = P.kQoverkT * P.kT;
  P.diskArea = Math.PI * P.propRadius ** 2;
  const a = P.arm / Math.SQRT2;
  // rotors: front-right, front-left, rear-left, rear-right (forward = −z). yaw: +1 → +y body torque.
  const rotors = [
    { x: a, z: -a, yaw: -1 }, { x: -a, z: -a, yaw: +1 }, { x: -a, z: a, yaw: -1 }, { x: a, z: a, yaw: +1 },
  ];
  // [T, τx, τy, τz] = M · u,  u_i = Ω_i²   (τ from r × (0,T,0) = (−z·T, 0, x·T))
  const M = [rotors.map(() => P.kT), rotors.map((r) => -r.z * P.kT), rotors.map((r) => r.yaw * P.kQ), rotors.map((r) => r.x * P.kT)];
  const Minv = invert4(M);

  const initPos = Array.isArray(o.position) ? o.position : [0, 0, 0];
  const initYaw = Number.isFinite(o.yaw) ? o.yaw : 0;
  const s = {
    p: v3(fin0(initPos[0]), fin0(initPos[1]), fin0(initPos[2])), v: v3(), q: { w: 1, x: 0, y: 0, z: 0 }, w: v3(),
    omega: [0, 0, 0, 0], energyWh: 0, t: 0, landed: true, collided: 0,
    // controller memory
    iv: v3(), yawDes: initYaw,
  };
  if (initYaw) s.q = qFromAxisAngle(v3(0, 1, 0), -initYaw); // opts.yaw = heading (rad, clockwise from north)
  const I = P.inertia;

  const D = {
    P, s, rotors, mode: o.mode || 'gps', groundY: Number.isFinite(o.groundY) ? o.groundY : 0, motorsEnabled: true,
    lastThrust: 0, lastPower: 0, lastWind: v3(), lastCmd: null,
  };

  D.soc = () => clamp(1 - s.energyWh / P.batteryWh, 0, 1);
  D.voltage = () => P.vEmpty + (P.vFull - P.vEmpty) * D.soc();       // [D3]
  D.omegaMaxNow = () => P.omegaMax * D.voltage() / P.vFull;          // [D3] BLDC speed ∝ voltage
  D.hoverOmega = () => Math.sqrt((P.mass * G) / (4 * P.kT));
  D.rotorPower = (T) => (Number.isFinite(T) && T > 0 ? Math.pow(T, 1.5) / Math.sqrt(2 * P.rho * P.diskArea) / P.figureOfMerit / P.etaElec : 0); // [D4]

  /** Forward direction (horizontal, world) of the current heading. */
  D.heading = () => { const f = qRotate(s.q, v3(0, 0, -1)); return Math.atan2(f.x, -f.z); }; // 0 = north, + clockwise

  /** Cascaded controller: sticks → rotor speed commands Ω²_cmd. in = {throttle, pitch, roll, yaw} ∈ [−1,1]. */
  function control(inp, h, wind) {
    const tilt = (P.maxTiltDeg * Math.PI) / 180;
    // yawDes = desired heading ψ (0 = north, clockwise +). stick right → turn right.
    s.yawDes += (inp.yaw || 0) * (P.yawRateDeg * Math.PI / 180) * h;
    const fw = v3(Math.sin(s.yawDes), 0, -Math.cos(s.yawDes));
    const right = v3(-fw.z, 0, fw.x);                                   // fw × up
    let F; // desired force (world, N) excluding gravity compensation handled below
    const vyDes = (inp.throttle || 0) >= 0 ? (inp.throttle || 0) * P.maxUp : (inp.throttle || 0) * P.maxDown;
    // vertical: P + I + drag feed-forward on the commanded climb rate relative to the air
    const vry = vyDes - wind.y;
    const ay = 4.0 * (vyDes - s.v.y) + s.iv.y + 0.5 * P.rho * P.cdaTop * Math.abs(vry) * vry / P.mass;
    if (D.mode === 'atti') {
      // stick → tilt angle directly; altitude handled by vertical-speed loop; wind is NOT compensated
      const ax = G * Math.tan(tilt) * (inp.pitch || 0), ar = G * Math.tan(tilt) * (inp.roll || 0);
      F = add(scl(fw, ax * P.mass), scl(right, ar * P.mass));
      F.y = P.mass * (G + ay);
      s.iv.y = clamp(s.iv.y + 2.0 * (vyDes - s.v.y) * h, -3, 3);
    } else {
      let cx = inp.pitch || 0, cr = inp.roll || 0; const m = Math.hypot(cx, cr); if (m > 1) { cx /= m; cr /= m; }
      const vDes = add(scl(fw, cx * P.maxSpeed), scl(right, cr * P.maxSpeed));
      const ev = v3(vDes.x - s.v.x, 0, vDes.z - s.v.z);
      // velocity PI (+ integral handles wind & drag); gains chosen for ~1 s velocity response
      const kp = 1.8, ki = 0.6;
      s.iv.x = clamp(s.iv.x + ki * ev.x * h, -8, 8); s.iv.z = clamp(s.iv.z + ki * ev.z * h, -8, 8);
      s.iv.y = clamp(s.iv.y + 2.0 * (vyDes - s.v.y) * h, -3, 3);
      // drag feed-forward at the commanded velocity relative to the measured wind (GPS drones estimate wind)
      const vr = sub(vDes, wind); const vrh = Math.hypot(vr.x, vr.z);
      const ffx = 0.5 * P.rho * P.cdaSide * vrh * vr.x / P.mass, ffz = 0.5 * P.rho * P.cdaSide * vrh * vr.z / P.mass;
      const ax = kp * ev.x + s.iv.x + ffx * 0.8, az = kp * ev.z + s.iv.z + ffz * 0.8;
      F = v3(P.mass * ax, P.mass * (G + ay), P.mass * az);
    }
    // tilt limit: |F_h| ≤ F_y·tan(tilt)
    const fh = Math.hypot(F.x, F.z), fhMax = Math.max(0, F.y) * Math.tan(tilt);
    if (fh > fhMax) { F.x *= fhMax / fh; F.z *= fhMax / fh; }
    if (F.y < 0.1 * P.mass * G) F.y = 0.1 * P.mass * G;
    // desired attitude: body y ∥ F, heading yawDes
    const b3 = norm(F);
    const b1 = norm(cross(fw, b3));            // body x (right) = forward × up
    const bz = cross(b1, b3);                  // body z (back)
    const qd = qFromBasis(b1, b3, bz);
    // collective thrust = projection on the CURRENT body y axis
    const by = qRotate(s.q, v3(0, 1, 0));
    const Tc = Math.max(0, dot(F, by));
    // attitude error (body frame): qe = q⁻¹ ⊗ qd, ω_des = 2·Kq·sign(w)·vec(qe)
    let qe = qMul(qConj(s.q), qd); if (qe.w < 0) qe = { w: -qe.w, x: -qe.x, y: -qe.y, z: -qe.z };
    const kAtt = 8, rmax = (P.maxRateDeg * Math.PI) / 180;
    const yawFF = -(inp.yaw || 0) * (P.yawRateDeg * Math.PI / 180);   // heading ψ̇ = −ω_y
    const wDes = v3(clamp(2 * kAtt * qe.x, -rmax, rmax), clamp(yawFF + 2 * 4 * qe.y, -rmax, rmax), clamp(2 * kAtt * qe.z, -rmax, rmax));
    // rate loop (P + gyroscopic compensation)
    const kw = 25;
    const Iw = v3(I[0] * s.w.x, I[1] * s.w.y, I[2] * s.w.z);
    const gyro = cross(s.w, Iw);
    const tau = v3(I[0] * kw * (wDes.x - s.w.x) + gyro.x, I[1] * kw * 0.6 * (wDes.y - s.w.y) + gyro.y, I[2] * kw * (wDes.z - s.w.z) + gyro.z);
    return mix(Tc, tau);
  }

  /** Mixer with saturation: keep roll/pitch, sacrifice yaw first, then clamp. [approximation] */
  function mix(T, tau) {
    const om = D.omegaMaxNow(), uMax = om * om;
    const solve = (t, tx, ty, tz) => Minv.map((r) => r[0] * t + r[1] * tx + r[2] * ty + r[3] * tz);
    const u0 = solve(T, tau.x, 0, tau.z), uy = solve(0, 0, tau.y, 0);
    // largest fraction λ ∈ [0,1] of the yaw torque that keeps every rotor inside [0, uMax]
    let lam = 1;
    for (let i = 0; i < 4; i++) {
      if (uy[i] > 0) lam = Math.min(lam, Math.max(0, (uMax - u0[i]) / uy[i]));
      else if (uy[i] < 0) lam = Math.min(lam, Math.max(0, -u0[i] / uy[i]));
    }
    let u = u0.map((x, i) => x + lam * uy[i]);
    if (u.some((x) => x < 0 || x > uMax)) {
      // shift collective to fit the differential part into [0, uMax]
      const lo = Math.min(...u), hi = Math.max(...u);
      if (hi - lo <= uMax) { const sh = lo < 0 ? -lo : hi > uMax ? uMax - hi : 0; u = u.map((x) => x + sh); }
    }
    return u.map((x) => clamp(x, 0, uMax));
  }

  /** One fixed physics step of length h. wind: createWind() object or null. collide(p, r) optional. */
  D.step = function (h, inp = {}, wind = null, collide = null) {
    if (!Number.isFinite(h) || h <= 0) return s;
    h = Math.min(h, 0.1);
    const rawIn = inp || {};
    inp = { throttle: clamp(fin0(rawIn.throttle), -1, 1), pitch: clamp(fin0(rawIn.pitch), -1, 1), roll: clamp(fin0(rawIn.roll), -1, 1), yaw: clamp(fin0(rawIn.yaw), -1, 1) };
    let wvRaw = null;
    if (wind && typeof wind.at === 'function') { try { wvRaw = wind.at(s.p.x, s.p.y, s.p.z); } catch { wvRaw = null; } }
    const wv = wvRaw ? v3(fin0(wvRaw.x), fin0(wvRaw.y), fin0(wvRaw.z)) : v3();
    D.lastWind = wv;
    // ---- controller → motor commands
    const armed = D.motorsEnabled && !(s.landed && (inp.throttle || 0) <= 0.05);
    let uCmd = armed ? control(inp, h, wv) : [0, 0, 0, 0];
    if (!armed) { s.iv = v3(); s.yawDes = D.heading(); }
    // ---- motors (first-order lag, exact discretisation) [D2]
    const am = 1 - Math.exp(-h / P.motorTau);
    let Tsum = 0, tauB = v3(), power = 0;
    for (let i = 0; i < 4; i++) {
      const target = Math.sqrt(uCmd[i]);
      s.omega[i] += (target - s.omega[i]) * am;
      const u = s.omega[i] * s.omega[i], Ti = P.kT * u, r = rotors[i];
      Tsum += Ti;
      tauB = add(tauB, v3(-r.z * Ti, r.yaw * P.kQ * u, r.x * Ti));
      power += D.rotorPower(Ti);
    }
    // ---- forces (world)
    const thrustW = qRotate(s.q, v3(0, Tsum, 0));
    const vr = sub(s.v, wv);
    const vrb = qRotateInv(s.q, vr), sp = len(vrb);
    const dragB = v3(-0.5 * P.rho * P.cdaSide * sp * vrb.x, -0.5 * P.rho * P.cdaTop * sp * vrb.y, -0.5 * P.rho * P.cdaSide * sp * vrb.z); // [D1]
    const dragW = qRotate(s.q, dragB);
    const acc = v3((thrustW.x + dragW.x) / P.mass, (thrustW.y + dragW.y) / P.mass - G, (thrustW.z + dragW.z) / P.mass);
    // ---- semi-implicit Euler: v first, then p with new v
    s.v = add(s.v, scl(acc, h));
    if (s.landed && acc.y <= 0) { s.v = v3(); }
    else s.landed = false;
    s.p = add(s.p, scl(s.v, h));
    // ---- rotation
    const Iw = v3(I[0] * s.w.x, I[1] * s.w.y, I[2] * s.w.z);
    const gy = cross(s.w, Iw);
    const wdot = v3((tauB.x - gy.x - P.angDamp * s.w.x) / I[0], (tauB.y - gy.y - P.angDamp * s.w.y) / I[1], (tauB.z - gy.z - P.angDamp * s.w.z) / I[2]);
    s.w = add(s.w, scl(wdot, h));
    const wl = len(s.w);
    if (wl > 1e-12) s.q = qNorm(qMul(s.q, qFromAxisAngle(s.w, wl * h)));
    // ---- ground contact (flat ground at groundY) — simple inelastic landing [approximation]
    if (s.p.y <= D.groundY) {
      s.p.y = D.groundY;
      if (s.v.y < -3) s.collided = Math.max(s.collided, -s.v.y);
      s.v = v3(0, 0, 0); s.w = v3();
      // level the body on the ground, keep heading
      const yaw = D.heading(); s.q = qFromAxisAngle(v3(0, 1, 0), -yaw);
      s.landed = true;
    }
    if (typeof collide === 'function') {
      try {
        const c = collide(s.p, 0.3, s.v);
        if (c && c.p && c.v &&
            Number.isFinite(c.p.x) && Number.isFinite(c.p.y) && Number.isFinite(c.p.z) &&
            Number.isFinite(c.v.x) && Number.isFinite(c.v.y) && Number.isFinite(c.v.z)) {
          s.p = v3(c.p.x, c.p.y, c.p.z); s.v = v3(c.v.x, c.v.y, c.v.z); s.collided = Math.max(s.collided, fin0(c.impact));
        }
      } catch { /* ignore faulty collider */ }
    }
    // ---- battery
    D.lastPower = power; // [D4] hover-type induced power of each rotor at its current thrust (no forward-flight benefit)
    s.energyWh += (power * h) / 3600;
    D.lastThrust = Tsum;
    s.t += h;
    return s;
  };

  /** Mechanical energy (J): kinetic (translational + rotational) + potential. */
  D.mechanicalEnergy = () => 0.5 * P.mass * dot(s.v, s.v) + 0.5 * (I[0] * s.w.x ** 2 + I[1] * s.w.y ** 2 + I[2] * s.w.z ** 2) + P.mass * G * (s.p.y - D.groundY);
  /** Euler angles for UI (deg): pitch (+ nose up), roll (+ right wing down), yaw (heading from north, clockwise). */
  D.attitude = () => {
    const f = qRotate(s.q, v3(0, 0, -1)), r = qRotate(s.q, v3(1, 0, 0));
    return { pitch: Math.asin(clamp(f.y, -1, 1)) * 180 / Math.PI, roll: -Math.asin(clamp(r.y, -1, 1)) * 180 / Math.PI, yaw: ((D.heading() * 180 / Math.PI) + 360) % 360 };
  };
  return D;
}

/**
 * Fixed-timestep stepper (frame-rate independent). Steps are derived from total elapsed time, so the
 * physics step sequence is identical for any frame rate. maxFrame clamps long frames (tab in background)
 * — the ONLY case where determinism across frame rates is given up.
 */
function createStepper(drone, opts) {
  if (!drone || !drone.s || !drone.s.p || !drone.s.q || typeof drone.step !== 'function') return null;
  const o = (opts && typeof opts === 'object') ? opts : {};
  const h = (Number.isFinite(o.h) && o.h > 1e-6) ? Math.max(1 / 2000, Math.min(0.1, o.h)) : (1 / 250);
  const wind = o.wind ?? null;
  const collide = o.collide ?? null;
  const maxFrame = (Number.isFinite(o.maxFrame) && o.maxFrame > 0) ? Math.min(2, o.maxFrame) : 0.25;
  const input = o.input ?? null;
  let simTime = 0, steps = 0;
  const prev = { p: { ...drone.s.p }, q: { ...drone.s.q } };
  const S = {
    h, get time() { return steps * h; }, get steps() { return steps; },
    /** advance by a render frame; inp = sticks (held constant during the frame) or a function(t) → sticks */
    advance(frameDt, inp = {}) {
      const dt = Number.isFinite(frameDt) ? Math.max(0, Math.min(frameDt, maxFrame)) : 0;
      simTime += dt;
      const target = Math.floor(simTime / h + 1e-7);
      let n = 0;
      while (steps < target && n < 2000) {
        prev.p = { ...drone.s.p }; prev.q = { ...drone.s.q };
        const src = input || inp || {};
        let sticks = {};
        if (typeof src === 'function') { try { sticks = src(steps * h) || {}; } catch (_) { sticks = {}; } }
        else sticks = src;
        if (wind && typeof wind.step === 'function') { try { wind.step(h, Math.max(drone.s.p.y - drone.groundY, 3)); } catch (_) {} }
        drone.step(h, sticks, wind, collide);
        steps++; n++;
      }
      if (steps < target) simTime = steps * h;
      return Math.max(0, Math.min(1, (simTime - steps * h) / h)); // interpolation alpha in [0,1)
    },
    /** interpolated pose for rendering */
    pose(alpha) {
      const a = clamp(alpha, 0, 1), p = drone.s.p, q = drone.s.q;
      let pq = prev.q; if (pq.w * q.w + pq.x * q.x + pq.y * q.y + pq.z * q.z < 0) pq = { w: -pq.w, x: -pq.x, y: -pq.y, z: -pq.z };
      const qi = qNorm({ w: pq.w + (q.w - pq.w) * a, x: pq.x + (q.x - pq.x) * a, y: pq.y + (q.y - pq.y) * a, z: pq.z + (q.z - pq.z) * a });
      return { p: v3(prev.p.x + (p.x - prev.p.x) * a, prev.p.y + (p.y - prev.p.y) * a, prev.p.z + (p.z - prev.p.z) * a), q: qi };
    },
  };
  return S;
}

/** Axis-aligned/rotated box collision for buildings [{x,z,sx,sz,h,rot}] (sphere radius r). Simple push-out
 *  + 30 % restitution [approximation, for demos]. */
function boxCollider(buildings, groundY = 0) {
  const list = Array.isArray(buildings) ? buildings.filter(b => b && Number.isFinite(b.x) && Number.isFinite(b.z) && Number.isFinite(b.sx) && Number.isFinite(b.sz) && Number.isFinite(b.h)) : [];
  const gY = Number.isFinite(groundY) ? groundY : 0;
  return (p, r, v) => {
    if (!p || !v || !Number.isFinite(r)) return null;
    for (const b of list) {
      const rot = (typeof b.rot === 'number' && Number.isFinite(b.rot)) ? b.rot : 0;
      const c = Math.cos(rot), s = Math.sin(rot);
      const dx = p.x - b.x, dz = p.z - b.z;
      const lx = dx * c + dz * s, lz = -dx * s + dz * c, ly = p.y - gY;
      const qx = clamp(lx, -b.sx / 2, b.sx / 2), qz = clamp(lz, -b.sz / 2, b.sz / 2), qy = clamp(ly, 0, b.h);
      const ex = lx - qx, ey = ly - qy, ez = lz - qz, d = Math.hypot(ex, ey, ez);
      if (d < r) {
        let nx, ny, nz;
        if (d > 1e-9) { nx = ex / d; ny = ey / d; nz = ez / d; }
        else { // centre inside the box: push out through the nearest face
          const fx = b.sx / 2 - Math.abs(lx), fz = b.sz / 2 - Math.abs(lz), fy = b.h - ly;
          if (fy < fx && fy < fz) { nx = 0; ny = 1; nz = 0; } else if (fx < fz) { nx = Math.sign(lx) || 1; ny = 0; nz = 0; } else { nx = 0; ny = 0; nz = Math.sign(lz) || 1; }
        }
        const pen = r - d;
        const wx = nx * c - nz * s, wz = nx * s + nz * c;
        const np = v3(p.x + wx * pen, p.y + ny * pen, p.z + wz * pen);
        const vn = v.x * wx + v.y * ny + v.z * wz;
        const nv = vn < 0 ? v3(v.x - 1.3 * vn * wx, v.y - 1.3 * vn * ny, v.z - 1.3 * vn * wz) : v;
        return { p: np, v: nv, impact: vn < 0 ? -vn : 0 };
      }
    }
    return null;
  };
}
return { qMul, qRotate, qFromAxisAngle, createDrone, createStepper, boxCollider, PRESETS };
})();

const __api = Object.freeze(Object.assign({ VERSION: '0.1.0' }, __m.sun, __m.shadow, __m.wind, __m.drone));
try { if (G && typeof G === "object") G.ESH27Physics = __api; } catch (_) {}
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
})(typeof window !== 'undefined' ? window : globalThis);
