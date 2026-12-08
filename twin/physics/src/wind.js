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
export const CHARNOCK_ALPHA = 0.011, NU_AIR = 1.5e-5, G0 = 9.81;

const D2R = Math.PI / 180;
const KAPPA = 0.4;
const FT = 0.3048;

/** Deterministic PRNG (mulberry32) + Box–Muller normal. */
export function makeRng(seed = 1) {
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
export function logLaw(z, uStar, z0, d = 0) {
  if (!Number.isFinite(z) || !Number.isFinite(uStar) || !Number.isFinite(z0) || !Number.isFinite(d) || !(z0 > 0)) return 0;
  const zz = z - d;
  if (zz <= z0) return 0;
  return (uStar / KAPPA) * Math.log(zz / z0);
}

/** Sea roughness length (m) for friction velocity uStar (Charnock + smooth flow). [W7] */
export function seaZ0(uStar) {
  const u = Number.isFinite(uStar) ? Math.max(uStar, 1e-3) : 1e-3;
  return CHARNOCK_ALPHA * u * u / G0 + 0.11 * NU_AIR / u;
}

/** Friction velocity over the sea such that the log law gives speed U at height z (fixed point, |Δ| < 1e-12). */
export function seaUstar(U, z) {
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
export function drydenParams(hMeters, W20) {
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
export function ashraeR(h, w) {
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
export function createWind(o = {}) {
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
