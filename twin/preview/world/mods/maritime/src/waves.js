/* ESH27 twin — maritime / waves.js  (pure math, no THREE, runs in browser and Node)
 *
 * Frame of the twin: x = east, y = up, z = south (metres). Same as twin/game/js/world.js.
 *
 * Surface model: sum of Gerstner (trochoidal) waves — GPU Gems 1, ch.1 (Finch 2004, "Effective Water
 * Simulation from Physical Models"). A grid point p0 = (x0, z0) is moved to
 *   P = ( x0 + Σ Qi·Ai·a(p0)·Dix·cos θi ,  Σ Ai·a(p0)·sin θi ,  z0 + Σ Qi·Ai·a(p0)·Diz·cos θi )
 *   θi = ki·(Di·p0) + ψi(t),    ψi(t) = φi − ωi·t   (wrapped to [0,2π) in double precision on the CPU)
 * a(p0) = attenuation (shoaling / shelter / distance fade) from the maritime grid — the SAME bilinear
 * function is evaluated in GLSL (ocean.js) and here, so the boat sits on the rendered surface.
 *
 * Dispersion (linear wave theory, Airy):  ω² = g·k·tanh(k·h).  Deep water (h → ∞): ω² = g·k.
 * The rendered waves use the deep-water ω (a wave keeps one frequency everywhere; depth only scales the
 * amplitude — APPROXIMATION, no refraction / no wavelength shortening near the shore).
 */

export const G = 9.80665;
export const TAU = Math.PI * 2;

/** angular frequency for wavenumber k (rad/m) at depth h (m); h = Infinity → deep water */
export function omegaFromK(k, h = Infinity) {
  if (!Number.isFinite(k) || k <= 0) return 0;
  if (Number.isFinite(h) && h <= 0) return 0;
  const t = Number.isFinite(h) ? Math.tanh(k * h) : 1;
  return Math.sqrt(Math.max(0, G * k * t));
}

/** wavenumber for angular frequency ω at depth h — Newton iteration on ω² = g k tanh(kh) */
export function kFromOmega(w, h = Infinity) {
  if (!Number.isFinite(w) || w <= 0) return 0;
  if (Number.isFinite(h) && h <= 0) return 0;
  const k0 = w * w / G;                       // deep-water solution
  if (!Number.isFinite(h)) return k0;
  const th0 = Math.tanh(k0 * h);
  let k = th0 > 1e-12 ? k0 / Math.sqrt(th0) : w / Math.sqrt(G * h);   // Eckart-like start
  for (let i = 0; i < 30; i++) {
    const th = Math.tanh(k * h), f = G * k * th - w * w;
    const df = G * th + G * k * h * (1 - th * th);
    if (!(df > 1e-12)) break;
    const dk = f / df; k -= dk;
    if (Math.abs(dk) < 1e-12 * k) break;
  }
  return Number.isFinite(k) && k > 0 ? k : 0;
}

export const wavelengthFromPeriod = (T, h = Infinity) => {
  if (!Number.isFinite(T) || T <= 0) return 0;
  const k = kFromOmega(TAU / T, h);
  return k > 0 ? TAU / k : 0;
};
export const phaseSpeed = (k, h = Infinity) => (Number.isFinite(k) && k > 0) ? omegaFromK(k, h) / k : 0;
/** group speed cg = dω/dk = c/2·(1 + 2kh/sinh 2kh) */
export function groupSpeed(k, h = Infinity) {
  if (!Number.isFinite(k) || k <= 0) return 0;
  if (Number.isFinite(h) && h <= 0) return 0;
  const c = phaseSpeed(k, h);
  if (!Number.isFinite(h) || k * h > 20) return c / 2;
  const sh = Math.sinh(2 * k * h);
  return sh > 1e-12 ? c / 2 * (1 + 2 * k * h / sh) : c;
}

// ------------------------------------------------------------------ deterministic RNG
export function rng(seed) { let s = (typeof seed === 'number' && Number.isFinite(seed)) ? (seed >>> 0) : 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }

/**
 * Build a small wave set (phone-cheap: ≤ 8 components) from a sea state.
 * wind: {Hs, Tp, dirX, dirZ}   (dir = direction the waves TRAVEL, unit, twin frame)
 * swell: optional {Hs, Tp, dirX, dirZ}
 * Energy split is a fixed, labelled approximation of a JONSWAP-like spectrum (not a fit):
 *   wind sea: wavelength ratios 1, .72, .52, .37, .26 of the peak; energy .42 .26 .16 .10 .06; spread 0 +18 −24 +36 −42 deg
 *   swell:    ratios 1, .82; energy .7 .3; spread 0, +7 deg
 * Hs = 4·σ, σ² = Σ Ai²/2 (sum of independent sinusoids) → Ai = sqrt(2·m0·wi), m0 = (Hs/4)².
 */
export function buildWaveSet(opts) {
  const { wind, swell = null, seed = 27, choppy = 0.62, maxWaves = 8, minLambda = 8 } = (opts && typeof opts === 'object') ? opts : {};
  const maxW = (Number.isFinite(maxWaves) && maxWaves > 0) ? Math.min(64, Math.floor(maxWaves)) : 8;
  const minL = (Number.isFinite(minLambda) && minLambda > 0.1) ? minLambda : 8;
  const chop = (Number.isFinite(choppy) && choppy >= 0) ? Math.min(0.99, choppy) : 0.62;
  const R = rng(seed), waves = [];
  const add = (hs, tp, dx, dz, ratios, energy, spreadDeg, kind) => {
    if (!(Number.isFinite(hs) && hs > 0.005) || !(Number.isFinite(tp) && tp > 0.3)) return;
    const hsSafe = Math.min(100, hs);
    const m0 = (hsSafe / 4) ** 2, kp = kFromOmega(TAU / tp);
    if (!(kp > 0)) return;
    const base = Math.atan2(Number.isFinite(dz) ? dz : 0, Number.isFinite(dx) ? dx : 1);
    for (let i = 0; i < ratios.length; i++) {
      // wavelength ≥ minLambda (8 m): resolvable by the 2.5 m mesh; shorter ripples live in the normal map
      const lam = Math.max(minL, TAU / kp * ratios[i]), k = TAU / lam, a = base + spreadDeg[i] * Math.PI / 180;
      waves.push({ kind, k, w: omegaFromK(k), A: Math.sqrt(2 * m0 * energy[i]), dx: Math.cos(a), dz: Math.sin(a), phi: R() * TAU, Q: 0 });
    }
  };
  if (swell) add(swell.Hs, swell.Tp, swell.dirX, swell.dirZ, [1, 0.82], [0.7, 0.3], [0, 7], 'swell');
  if (wind) add(wind.Hs, wind.Tp, wind.dirX, wind.dirZ, [1, 0.72, 0.52, 0.37, 0.26], [0.42, 0.26, 0.16, 0.10, 0.06], [0, 18, -24, 36, -42], 'wind');
  waves.splice(maxW);
  // steepness: Σ Qi·ki·Ai = choppy (< 1 keeps the surface free of loops; GPU Gems eq. 9 / Tessendorf)
  const n = waves.length || 1;
  for (const w of waves) w.Q = Math.min(1, chop / (w.k * w.A * n + 1e-9));
  let s = 0; for (const w of waves) s += w.Q * w.k * w.A;
  if (s > chop) for (const w of waves) w.Q *= chop / s;
  const m0 = waves.reduce((a, w) => a + w.A * w.A / 2, 0);
  return { waves, Hs: 4 * Math.sqrt(m0), steep: waves.reduce((a, w) => a + w.Q * w.k * w.A, 0) };
}

/** phases ψi(t) = φi − ωi·t wrapped to [0, 2π) — computed in double precision, uploaded as uniforms */
export function phasesAt(set, t, out) {
  const ws = (set && Array.isArray(set.waves)) ? set.waves : [];
  if (!out || typeof out !== 'object' || Object.isFrozen(out) || (!ArrayBuffer.isView(out) && !Object.isExtensible(out)) || (ArrayBuffer.isView(out) && out.length < ws.length)) out = new Float64Array(ws.length);
  const tt = Number.isFinite(t) ? t : 0;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    const phi = (w && Number.isFinite(w.phi)) ? w.phi : 0;
    const om = (w && Number.isFinite(w.w)) ? w.w : 0;
    let p = (phi - om * tt) % TAU; if (p < 0) p += TAU;
    const val = Number.isFinite(p) ? p : 0;
    try { out[i] = val; } catch (_) {
      const fb = new Float64Array(ws.length);
      for (let j = 0; j < i; j++) fb[j] = out[j];
      fb[i] = val;
      out = fb;
    }
  }
  return out;
}

/**
 * Surface sampler. atten(x0, z0) → [0..1] multiplies every amplitude (default 1).
 * All functions are deterministic given (x, z, t).
 */
export function createSurface(set, atten = null) {
  const safeSet = (set && Array.isArray(set.waves)) ? set : { waves: [] };
  const attenFn = typeof atten === 'function' ? atten : null;
  const safeAtten = (x, z) => {
    if (!attenFn) return 1;
    try { const v = attenFn(x, z); return Number.isFinite(v) ? v : 1; } catch (_) { return 1; }
  };
  const ws = safeSet.waves.filter(w => w && Number.isFinite(w.k) && Number.isFinite(w.A) && Number.isFinite(w.dx) && Number.isFinite(w.dz) && Number.isFinite(w.Q)), n = ws.length;
  const ph = new Float64Array(n);
  const cleanSet = { waves: ws };
  let tCached = NaN;
  const phases = t => { const tt = Number.isFinite(t) ? t : 0; if (tt !== tCached) { phasesAt(cleanSet, tt, ph); tCached = tt; } return ph; };

  const safeOut = o => (o && typeof o === 'object' && Object.isExtensible(o) && !Object.isFrozen(o)) ? o : {};

  /** forward map: grid point (x0,z0) → displaced point; out = {x,y,z, jac} */
  function displace(x0, z0, t, out = {}) {
    out = safeOut(out);
    const x = Number.isFinite(x0) ? x0 : 0, z = Number.isFinite(z0) ? z0 : 0;
    const p = phases(t), a = safeAtten(x, z);
    let dx = 0, dy = 0, dz = 0, j = 0;
    for (let i = 0; i < n; i++) {
      const w = ws[i], th = w.k * (w.dx * x + w.dz * z) + p[i];
      const c = Math.cos(th), s = Math.sin(th), A = w.A * a;
      dx += w.Q * A * w.dx * c; dz += w.Q * A * w.dz * c; dy += A * s; j += w.Q * w.k * A * s;
    }
    try { out.x = x + dx; out.y = dy; out.z = z + dz; out.jac = 1 - j; return out; }
    catch (_) { return { x: x + dx, y: dy, z: z + dz, jac: 1 - j }; }
  }

  /** inverse map by fixed-point iteration: find p0 with displace(p0).xz = (x,z); returns {x0,z0,y,err,iters} */
  const tmp = {};
  function solve(x, z, t, out = {}, maxIt = 12, tol = 1e-6) {
    out = safeOut(out);
    const tx = Number.isFinite(x) ? x : 0, tz = Number.isFinite(z) ? z : 0;
    const lim = Number.isFinite(maxIt) ? Math.max(1, Math.min(64, Math.floor(maxIt))) : 12;
    const eps = (Number.isFinite(tol) && tol > 1e-12) ? tol : 1e-12;
    let x0 = tx, z0 = tz, it = 0, err = Infinity;
    for (; it < lim; it++) {
      displace(x0, z0, t, tmp);
      const ex = tmp.x - tx, ez = tmp.z - tz; err = Math.hypot(ex, ez);
      if (err < eps) break;
      x0 -= ex; z0 -= ez;        // contraction while Σ Q k A < 1
    }
    displace(x0, z0, t, tmp);
    const fErr = Math.hypot(tmp.x - tx, tmp.z - tz);
    try { out.x0 = x0; out.z0 = z0; out.y = tmp.y; out.jac = tmp.jac; out.err = fErr; out.iters = it; return out; }
    catch (_) { return { x0, z0, y: tmp.y, jac: tmp.jac, err: fErr, iters: it }; }
  }

  const sv = {};
  /** surface height at world (x, z) — what the GPU draws there (up to mesh interpolation) */
  function height(x, z, t) { return solve(x, z, t, sv).y; }

  /** surface normal at world (x,z) by central differences of height() (robust, includes attenuation) */
  function normal(x, z, t, e = 0.35, out = {}) {
    out = safeOut(out);
    const tx = Number.isFinite(x) ? x : 0, tz = Number.isFinite(z) ? z : 0;
    const eps = (Number.isFinite(e) && e > 1e-6) ? e : 0.35;
    const hx = height(tx + eps, tz, t) - height(tx - eps, tz, t), hz = height(tx, tz + eps, t) - height(tx, tz - eps, t);
    const nx = -hx / (2 * eps), nz = -hz / (2 * eps), l = Math.hypot(nx, 1, nz);
    try { out.x = nx / l; out.y = 1 / l; out.z = nz / l; return out; }
    catch (_) { return { x: nx / l, y: 1 / l, z: nz / l }; }
  }

  /** orbital velocity of the water surface at (x,z) (for wakes / drift) — approx: time derivative of displacement */
  function surfaceVelocity(x, z, t, out = {}) {
    out = safeOut(out);
    const s0 = solve(x, z, t, {}), p = phases(t), a = safeAtten(s0.x0, s0.z0);
    let vx = 0, vy = 0, vz = 0;
    for (let i = 0; i < n; i++) {
      const w = ws[i], th = w.k * (w.dx * s0.x0 + w.dz * s0.z0) + p[i], A = w.A * a;
      // d/dt of cos θ = ω sin θ (θ decreases with t), d/dt sin θ = −ω cos θ
      vx += w.Q * A * w.dx * w.w * Math.sin(th); vz += w.Q * A * w.dz * w.w * Math.sin(th); vy += -A * w.w * Math.cos(th);
    }
    try { out.x = vx; out.y = vy; out.z = vz; return out; }
    catch (_) { return { x: vx, y: vy, z: vz }; }
  }

  return { set, displace, solve, height, normal, surfaceVelocity, phases };
}

/**
 * Pack a wave set for GPU uniforms (ocean.js): per wave vec4(dirX, dirZ, k, A) and vec2(Q, phase(t)).
 */
export function packUniforms(set, t, maxWaves = 8) {
  const mw = (Number.isFinite(maxWaves) && maxWaves > 0) ? Math.min(64, Math.floor(maxWaves)) : 8;
  const ws = (set && Array.isArray(set.waves)) ? set.waves : [], A = new Float32Array(mw * 4), B = new Float32Array(mw * 2);
  const p = phasesAt(set, t);
  for (let i = 0; i < Math.min(ws.length, mw); i++) {
    const w = ws[i];
    if (!w) continue;
    A.set([Number.isFinite(w.dx) ? w.dx : 0, Number.isFinite(w.dz) ? w.dz : 0, Number.isFinite(w.k) ? w.k : 0, Number.isFinite(w.A) ? w.A : 0], i * 4);
    B.set([Number.isFinite(w.Q) ? w.Q : 0, Number.isFinite(p[i]) ? p[i] : 0], i * 2);
  }
  return { A, B, n: Math.min(ws.length, mw) };
}
