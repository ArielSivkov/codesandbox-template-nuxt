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
 *      Lr = LEE_LR·R with LEE_LR = 1.4 — CALIBRATED (03.12.2026) to a measurement, not ASHRAE's 1.0: mean
 *      reattachment 1.4h behind the rear face of a wall-mounted cube (R = h) in a turbulent boundary layer,
 *      h/δ ≈ 0.47, x_R/h = 1.87–1.90 from the cube centre in 4 cases, independent of free-stream turbulence
 *      (Hearst, Gomit & Ganapathisubramani 2016, J. Fluid Mech. 804, doi:10.1017/jfm.2016.565, table 2).
 *      One experiment (n = 1, cube only); other aspect ratios rely on the R scaling (approximation).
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
 * MOVING THROUGH THE CITY: W.setBuildings(boxes) recomputes Hm/z0/d/zb for the new place, gusts continue. [W8]
 *
 * COASTAL INTERNAL BOUNDARY LAYER (onshore wind, 07.12.2026): W.setCoast(fetch) = distance (m) from the coastline
 *   to the point, measured UPWIND over land (the wind arrives from the sea). Two-layer model of Elliott (1958):
 *   above the IBL top δ the air still has the upwind (sea) profile; below δ it has the local (land/city) shape,
 *   with its friction velocity set so both match at δ:  (u*1/κ)·ln(δ/z01) = (u*2/κ)·ln((δ−d)/z02)
 *   (matching condition as written in Li et al. 2022, J. Fluid Mech. 949 A7, eq. 2.4).
 *   δ = IBL_SLOPE·x with IBL_SLOPE = 0.1 — rule of thumb δi/x ≈ 1/10 (Rao et al. 1974, as quoted in
 *   the same paper; reported power-law exponents range 0.2–1, so δ is uncertain by a factor ~2). [W9]
 *   δ is kept ≥ the canopy top (the IBL cannot be thinner than the roughness elements) and ≤ zb: at and above
 *   the blending height zb the local profile is unchanged, so far inland (δ ≥ zb) the result equals the old model
 *   exactly and at the shoreline (x = 0) it equals the sea profile above the canopy.
 *   [W9] APPROXIMATIONS: sharp two-layer IBL (no inner equilibrium sub-layer, no smooth blending), δ ∝ x linear,
 *        neutral stability (a warm-land sea breeze grows a thicker, convective IBL), offshore wind (land→sea) is
 *        NOT modelled — setCoast(null) there.
 */
export const IBL_SLOPE = 0.1;
export const CHARNOCK_ALPHA = 0.011, NU_AIR = 1.5e-5, G0 = 9.81;

const D2R = Math.PI / 180;
const KAPPA = 0.4;
const FT = 0.3048;

/** Deterministic PRNG (mulberry32) + Box–Muller normal. */
export function makeRng(seed = 1) {
  let a = seed >>> 0;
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
  const zz = z - d;
  if (zz <= z0) return 0;
  return (uStar / KAPPA) * Math.log(zz / z0);
}

/** Sea roughness length (m) for friction velocity uStar (Charnock + smooth flow). [W7] */
export function seaZ0(uStar) {
  const u = Math.max(uStar, 1e-3);
  return CHARNOCK_ALPHA * u * u / G0 + 0.11 * NU_AIR / u;
}

/** Friction velocity over the sea such that the log law gives speed U at height z (fixed point, |Δ| < 1e-12). */
export function seaUstar(U, z) {
  if (!(U > 0)) return 0;
  let us = Math.max(0.04 * U, 1e-3);
  for (let i = 0; i < 100; i++) {
    const n = (KAPPA * U) / Math.log(z / seaZ0(us));
    if (Math.abs(n - us) < 1e-12) return n;
    us = n;
  }
  return us;
}

/**
 * URBAN ROUGHNESS FROM BUILDING MORPHOMETRY (07.12.2026, evening) [W10]
 *   Macdonald, Griffiths & Hall (1998), "An improved method for the estimation of surface roughness of obstacle
 *   arrays", Atmos. Environ. 32(11):1857–1864, doi:10.1016/S1352-2310(97)00403-2 — one of the morphometric
 *   methods reviewed by Grimmond & Oke (1999):
 *     d/H  = 1 + A^(−λp)·(λp − 1)                                       A = 4.43 (staggered arrays)
 *     z0/H = (1 − d/H)·exp{ −[0.5·β·(CD/κ²)·(1 − d/H)·λf]^(−1/2) }      β = 1.0, CD = 1.2, κ = 0.4
 *   λp = building plan area / lot area, λf = frontal (wind-facing) area / lot area — so d and z0 depend on how
 *   DENSE the neighbourhood is and on the wind DIRECTION, not only on the mean height (0.7H / 0.1H rule of thumb).
 *   [W10] APPROXIMATIONS: derived for arrays of equal-height cubes (height variability ignored — mixed heights
 *   raise d and z0); lot = disk of radius R around the point, a building counts wholly if its vertex-mean centre
 *   is inside; frontal width = silhouette width of the footprint across the wind (gaps of concave shapes ignored).
 *   TRIED AND REJECTED (08.12.2026): the height-variability form of Kanda et al. 2013 (BLM 148:357, Eq. 10/12:
 *   d/Hmax = c0X² + (a0λp^b0 − c0)X, X = (σH+Have)/Hmax; z0 = (b1Y² + c1Y + a1)·z0mac, Y = λp·σH/Have; a0 1.29,
 *   b0 0.36, c0 −0.17, a1 0.71, b1 20.21, c1 −0.77; also quoted by Kent et al. 2017, JWEIA 169:168, Eq. 4–5).
 *   In the HaErez disk (R 160 m: n 41, Have 16.3, σH 19.5, Hmax 96 m, λp 0.19) it gives d 6.4→29 m, z0 2.8→4.5 m,
 *   and with the [W2] exponential canopy below Hc = d + 1.5·z0 the 6 m/s case drops at 20 m from 4.2 to 0.5 m/s —
 *   above most roofs. Kanda's d is a district (1 km²) average valid for the log law above Hmax + 0.2·Have only, and
 *   one tower in a 160 m disk dominates Hmax. Needs first: a canopy profile for mixed heights (e.g. a two-layer
 *   low-roof / tower model) and a measurement to compare with; until then Macdonald stays.
 */
export const MACDONALD = { A: 4.43, beta: 1.0, CD: 1.2 };

/** Macdonald et al. (1998) displacement d and roughness z0 (m) for plan/frontal area densities and height H. [W10] */
export function macdonaldRoughness(lambdaP, lambdaF, H) {
  if (!(H > 0)) return { d: 0, z0: 0.03 };
  const lp = Math.min(Math.max(lambdaP || 0, 0), 0.99), lf = Math.max(lambdaF || 0, 0);
  const dH = 1 + Math.pow(MACDONALD.A, -lp) * (lp - 1);
  const k = 0.5 * MACDONALD.beta * (MACDONALD.CD / (KAPPA * KAPPA)) * (1 - dH) * lf;
  const z0H = k > 0 ? (1 - dH) * Math.exp(-1 / Math.sqrt(k)) : 0;
  return { d: dH * H, z0: Math.max(z0H * H, 0.03) };   // never smoother than open terrain (z0open)
}

/**
 * λp, λf and mean height H in a disk of radius R around (cx, cz). footprints: [{p:[x0,z0,x1,z1,…], n?, h}]
 * (twin frame, h = height above ground); flowX/flowZ = unit vector the wind blows TOWARD. [W10]
 */
export function urbanMorphometry(footprints, cx, cz, R, flowX, flowZ) {
  const lot = Math.PI * R * R, px = -flowZ, pz = flowX;   // axis across the wind
  let ap = 0, af = 0, hs = 0, n = 0;
  for (const b of footprints || []) {
    const p = b.p, m = b.n ?? (p ? p.length / 2 : 0);
    if (!(m >= 3) || !(b.h > 0)) continue;
    let a = 0, mx = 0, mz = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const xi = p[i * 2], zi = p[i * 2 + 1];
      a += p[j * 2] * zi - xi * p[j * 2 + 1]; mx += xi; mz += zi;
      const s = xi * px + zi * pz; if (s < lo) lo = s; if (s > hi) hi = s;
    }
    if (Math.hypot(mx / m - cx, mz / m - cz) > R) continue;
    ap += Math.abs(a) / 2; af += (hi - lo) * b.h; hs += b.h; n++;
  }
  return { lambdaP: ap / lot, lambdaF: af / lot, H: n ? hs / n : 0, n, R };
}

/** Dryden low-altitude intensities and scales (SI in, SI out). h in metres (clamped ≥ 3 m). */
export function drydenParams(hMeters, W20) {
  const hf = Math.max(10, Math.min(1000, hMeters / FT));            // MIL spec low-alt formulas, ft
  const sw = 0.1 * W20;
  const k = 0.177 + 0.000823 * hf;
  const su = sw / Math.pow(k, 0.4);
  const Lw = hf * FT, Lu = (hf / Math.pow(k, 1.2)) * FT;
  return { sigmaU: su, sigmaV: su, sigmaW: sw, Lu, Lv: Lu, Lw };
}

/** ASHRAE / Wilson scaling length R for an upwind face of height h and cross-wind width w. */
/** H2 cavity length in units of R — calibrated to the cube measurement (see H2 above); ASHRAE gives 1.0. */
export const LEE_LR = 1.4;

export function ashraeR(h, w) {
  const bs = Math.min(h, w), bl = Math.max(h, w);
  return Math.pow(bs, 0.67) * Math.pow(bl, 0.33);
}

/**
 * Create a wind field.
 * @param {object} o
 *   speed10   m/s at 10 m over open terrain (met-station / forecast value)
 *   fromDeg   meteorological direction the wind blows FROM, degrees from true north (270 = westerly)
 *   gammaDeg  ITM convergence (sun.itmConvergence) if the twin is laid out on the ITM grid
 *   z0, d     urban roughness length and displacement (default from buildings: 0.1H / 0.7H, else 1.0 / 0)
 *   morph     optional urbanMorphometry(...) result → d, z0 by Macdonald et al. 1998 instead of 0.1H / 0.7H [W10]
 *   buildings [{x, z, sx, sz, h, rot}]  boxes in the twin frame (x east, z south), rot (rad) about +y with
 *             local x axis = (cos rot, sin rot) in (x,z)  → three.js mesh.rotation.y = −rot
 *   gusts     true/false, seed, turbulenceScale (default 1)
 *   groundY   ground elevation (flat) [assumption: flat ground]
 */
export function createWind(o = {}) {
  const W = {
    speed10: o.speed10 ?? 5, fromDeg: o.fromDeg ?? 270, gammaDeg: o.gammaDeg ?? 0,
    buildings: o.buildings || [], gusts: o.gusts ?? true, turbulenceScale: o.turbulenceScale ?? 1,
    groundY: o.groundY ?? 0, zb: 60, z0open: 0.03, canopyA: 2, urbanEffects: o.urbanEffects ?? true,
    sea: !!o.sea,
  };
  /** Roughness from the building set: Hm = mean height, z0 = 0.1Hm, d = 0.7Hm, zb ≥ 2Hm (see header). */
  //   With morph = urbanMorphometry(...) ({lambdaP, lambdaF, H, n}) d and z0 come from Macdonald et al. 1998 [W10]
  //   and Hm = morph.H (all buildings in the disk, not only the boxes kept for the local effects).
  function geometry(buildings, meanHeight, morph) {
    const hs = buildings.map((b) => b.h);
    const useM = !!(morph && morph.n > 0 && morph.H > 0);
    const Hm = useM ? morph.H : (meanHeight ?? (hs.length ? hs.reduce((a, b) => a + b, 0) / hs.length : 0));
    W.buildings = buildings;
    W.Hm = Hm; W.zb = Math.max(60, 2 * Hm);   // blending height >= 2H (Grimmond & Oke 1999); with tall towers d > 60 m gave log(negative) = NaN
    const M = useM ? macdonaldRoughness(morph.lambdaP, morph.lambdaF, Hm) : null;
    W.roughness = useM ? 'macdonald1998' : 'thumb';
    W.morph = useM ? morph : null;
    W.z0 = o.z0 ?? (M ? M.z0 : Hm > 0 ? Math.max(0.1 * Hm, 0.03) : 1.0);
    W.d = o.d ?? (M ? M.d : Hm > 0 ? 0.7 * Hm : 0);
  }
  geometry(W.buildings, o.meanHeight, o.morph);
  /**
   * Replace the local building set while flying (07.12.2026). Hm, z0, d and zb are recomputed from the new set
   * exactly as createWind does, and the gust state is KEPT (same random process, no restart). Before this the
   * world swapped W.buildings only, so the roughness stayed the one of the take-off point.
   * [W8] APPROXIMATION: the roughness switches at once (no internal-boundary-layer adjustment downwind of a
   *      roughness change); Hm is the plain mean of the nearby boxes (no plan-area weighting, no upwind fetch).
   */
  W.setBuildings = (buildings, meanHeight, morph) => geometry(buildings || [], meanHeight, morph);
  const rng = makeRng(o.seed ?? 12345);
  const gs = { u: 0, v: 0, w: 0, t: 0 };

  const flow = () => { const a = ((W.fromDeg + 180) - W.gammaDeg) * D2R; return { x: Math.sin(a), z: -Math.cos(a) }; };

  /** Mean (no gust, no buildings) horizontal speed at height above ground z. */
  /** Open-sea profile carried from the land station through zb (Charnock, [W7]). */
  function seaSpeed(z) {
    const uStarOpen = (W.speed10 * KAPPA) / Math.log(10 / W.z0open);
    const ub = logLaw(W.zb, uStarOpen, W.z0open);
    const us = seaUstar(ub, W.zb), z0s = seaZ0(us);
    return logLaw(Math.max(z, z0s * 1.0001), us, z0s);
  }
  W.coastFetch = Number.isFinite(o.coastFetch) ? o.coastFetch : null;
  /** Onshore fetch (m) from the coastline, upwind; null = no coast upwind (or offshore wind). [W9] */
  W.setCoast = (fetch) => { W.coastFetch = Number.isFinite(fetch) && fetch >= 0 ? fetch : null; };
  /** IBL top actually used (m above ground), or null when no IBL applies. [W9] */
  W.iblTop = () => {
    if (W.coastFetch == null || (W.sea && !(W.Hm > 0))) return null;
    const Hc = Math.max(W.Hm, W.d + W.z0 * 1.5);
    return Math.min(Math.max(IBL_SLOPE * W.coastFetch, Hc), W.zb);
  };
  function meanSpeed(z) {
    const de = W.iblTop();
    if (de == null || z >= W.zb || de >= W.zb) return localSpeed(z);   // δ ≥ zb: fully adjusted, the old model exactly
    if (z >= de) return seaSpeed(z);                               // above the IBL: still marine air
    const ul = localSpeed(de);
    return ul > 0 ? localSpeed(z) * (seaSpeed(de) / ul) : localSpeed(z);   // inside: local shape, matched at δ
  }
  function localSpeed(z) {
    const uStarOpen = (W.speed10 * KAPPA) / Math.log(10 / W.z0open);
    const ub = logLaw(W.zb, uStarOpen, W.z0open);                   // [W1] speed at blending height
    if (W.sea && !(W.Hm > 0)) {                                     // [W7] open sea, Charnock roughness
      const us = seaUstar(ub, W.zb), z0s = seaZ0(us);
      return logLaw(Math.max(z, z0s * 1.0001), us, z0s);
    }
    const uStar = (ub * KAPPA) / Math.log((W.zb - W.d) / W.z0);
    const Hc = Math.max(W.Hm, W.d + W.z0 * 1.5);
    if (z >= Hc || W.d === 0) return logLaw(Math.max(z, W.d + W.z0 * 1.0001), uStar, W.z0, W.d);
    const uH = logLaw(Hc, uStar, W.z0, W.d);
    return uH * Math.exp(W.canopyA * (Math.max(z, 0) / Hc - 1)); // [W2]
  }
  W.meanSpeed = meanSpeed;
  W.localSpeed = localSpeed;
  W.W20 = () => {                                                  // 20 ft wind over open terrain
    const uStarOpen = (W.speed10 * KAPPA) / Math.log(10 / W.z0open);
    return logLaw(6.096, uStarOpen, W.z0open);
  };

  /** Advance turbulence by dt at reference height h (call once per physics step). [W3][W4][W5] */
  W.step = function (dt, h = 10) {
    gs.t += dt;
    if (!W.gusts || W.speed10 <= 0) { gs.u = gs.v = gs.w = 0; return; }
    const V = Math.max(1, meanSpeed(h));
    const p = drydenParams(Math.max(h, 3), W.W20());
    for (const [k, L] of [['u', p.Lu], ['v', p.Lv], ['w', p.Lw]]) {
      const a = Math.exp(-(V * dt) / L);
      gs[k] = a * gs[k] + Math.sqrt(1 - a * a) * rng.normal();      // unit-variance process
    }
  };
  W.gustState = () => ({ ...gs });

  /** Local building modification (H1–H5). Returns {fx, fz (direction), f (speed factor), vy (vertical, × U), zone}. */
  function urban(x, y, z, fl) {
    let f = 1, vy = 0, zone = 'free', dirX = fl.x, dirZ = fl.z;
    const yy = y - W.groundY;
    const px = -fl.z, pz = fl.x; // cross-wind unit vector
    for (const b of W.buildings) {
      const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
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
      const latFade = Math.max(0, Math.min(1, (hw + 0.25 * R - Math.abs(cross)) / (0.5 * R)));  // soft lateral edge
      if (inFoot) { // H4 roof. Lc = 0.9R checked (06.12.2026) vs cube roof attachment 0.85–0.98h from the leading edge (Hearst et al. 2016, JFM 804, table 2) – see physics/test/wind_cube_roof_attachment.json
        const dzRoof = yy - b.h, fromUpwind = along + hl;
        if (dzRoof < 0.22 * R && fromUpwind < 0.9 * R) { f = Math.min(f, 0.3); zone = 'roof-separation'; }
        else if (dzRoof < 3 * R) { const k = 1 + 0.25 * Math.exp(-dzRoof / (0.3 * R)); if (zone === 'free' || k > f) { f = Math.max(f, k); zone = 'roof-speedup'; } }
        continue;
      }
      if (latFade <= 0) continue;
      const sLee = along - hl;     // distance behind leeward face
      const sUp = -along - hl;     // distance in front of windward face
      if (sLee > 0 && yy < b.h) {  // H2
        const Lr = LEE_LR * R, Lrec = Lr + 4 * R;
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
        if (a > 0.7) {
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
    for (const b of W.buildings) {
      if (b.h <= yy) continue;
      const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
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
    const fl = flow();
    const zz = Math.max(0, y - W.groundY);
    let U = meanSpeed(zz);
    let u = W.urbanEffects && W.buildings.length ? urban(x, y, z, fl) : { f: 1, vy: 0, fx: fl.x, fz: fl.z, zone: 'free' };
    U *= u.f;
    let gx = 0, gy = 0, gz = 0;
    if (W.gusts && u.zone !== 'inside') {
      const p = drydenParams(Math.max(zz, 3), W.W20());
      const s = W.turbulenceScale;
      const gu = gs.u * p.sigmaU * s, gv = gs.v * p.sigmaV * s, gw = gs.w * p.sigmaW * s;
      const px = -u.fz, pz = u.fx;
      gx = u.fx * gu + px * gv; gz = u.fz * gu + pz * gv; gy = gw;
      // near the ground the vertical gust must vanish (no flow through the ground)
      gy *= Math.min(1, zz / 3);
    }
    out.x = u.fx * U + gx; out.z = u.fz * U + gz; out.y = u.vy * U + gy;
    out.speed = Math.hypot(out.x, out.y, out.z); out.mean = U; out.zone = u.zone;
    return out;
  };
  return W;
}
