/* ESH27 twin — sky & time — calib.js
 * "Camera calibration" from the sky: given a photo's timestamp + place and the pixel position of the Sun/Moon
 * (or a planet/star), solve the camera's true heading (and pitch; with ≥2 bodies also roll and focal length).
 * Pinhole camera, no lens distortion (phones: distortion < 1–2% at the edge → use bodies near the centre).
 * Pixel convention: u to the right, v DOWN, origin top-left; principal point = image centre.
 * Orientation: yaw = azimuth of the optical axis from TRUE north (clockwise), pitch = up positive,
 *   roll = rotation about the optical axis, positive = image content turns clockwise (camera tilted left).
 */
import { body, moon, star, observer, time } from './sky.js';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const mod = (a, n) => ((a % n) + n) % n;

export function focalPx(W, fovDeg) {
  if (!Number.isFinite(W) || W <= 0) return 0;
  const safeFov = (Number.isFinite(fovDeg) && fovDeg > 0 && fovDeg < 180) ? Math.max(0.1, Math.min(179.9, fovDeg)) : 66;
  return (W / 2) / Math.tan(safeFov * D2R / 2);
}
function basis(yaw, pitch, roll) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), sr = Math.sin(roll), cr = Math.cos(roll);
  const F = [sy * cp, cy * cp, sp], R0 = [cy, -sy, 0], U0 = [-sy * sp, -cy * sp, cp];
  const Rt = [0, 1, 2].map(i => R0[i] * cr - U0[i] * sr), Up = [0, 1, 2].map(i => R0[i] * sr + U0[i] * cr);
  return { F, R: Rt, U: Up };
}
const enu = (az, alt) => [Math.cos(alt * D2R) * Math.sin(az * D2R), Math.cos(alt * D2R) * Math.cos(az * D2R), Math.sin(alt * D2R)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Forward model: az/alt (deg) → pixel {u, v, front}. */
export function project(az, alt, cam) {
  if (!cam || !Number.isFinite(az) || !Number.isFinite(alt) ||
      !Number.isFinite(cam.yaw) || !Number.isFinite(cam.pitch) ||
      !Number.isFinite(cam.W) || !Number.isFinite(cam.H) || !Number.isFinite(cam.f)) {
    return { u: 0, v: 0, front: false };
  }
  const roll = Number.isFinite(cam.roll) ? cam.roll : 0;
  const w = enu(az, alt), B = basis(cam.yaw * D2R, cam.pitch * D2R, roll * D2R);
  const z = dot(w, B.F), x = dot(w, B.R), y = dot(w, B.U);
  if (Math.abs(z) < 1e-9) return { u: cam.W / 2, v: cam.H / 2, front: false };
  return { u: cam.W / 2 + cam.f * x / z, v: cam.H / 2 - cam.f * y / z, front: z > 0 };
}
/** Closed form, one body, known roll (default 0): returns {yaw, pitch} in degrees. */
export function solveOne(az, alt, u, v, W, H, f, rollDeg = 0) {
  if (!Number.isFinite(az) || !Number.isFinite(alt) || !Number.isFinite(u) || !Number.isFinite(v) || !Number.isFinite(W) || !Number.isFinite(H) || !Number.isFinite(f)) {
    return { yaw: Number.isFinite(az) ? mod(az, 360) : 0, pitch: Number.isFinite(alt) ? alt : 0 };
  }
  // undo roll in the image plane, then normalise the ray
  const r = (Number.isFinite(rollDeg) ? rollDeg : 0) * D2R, x0 = (u - W / 2), y0 = -(v - H / 2);
  const x = x0 * Math.cos(r) + y0 * Math.sin(r), y = -x0 * Math.sin(r) + y0 * Math.cos(r);
  const n = Math.hypot(x, y, f);
  if (n < 1e-9) return { yaw: mod(az, 360), pitch: alt };
  const a = x / n, b = y / n, c = f / n;
  const Uw = Math.sin(alt * D2R), Rr = Math.hypot(b, c);
  if (Rr < 1e-9) return { yaw: mod(az, 360), pitch: alt };
  const del = Math.atan2(c, b);
  const k = Math.acos(Math.max(-1, Math.min(1, Uw / Rr)));
  const cands = [del + k, del - k].map(t => mod(t + Math.PI, 2 * Math.PI) - Math.PI).filter(t => Math.abs(t) <= Math.PI / 2 + 1e-9);
  const th = cands.sort((p, q) => Math.abs(p) - Math.abs(q))[0] ?? 0;
  const yaw = az * D2R - Math.atan2(a, c * Math.cos(th) - b * Math.sin(th));
  return { yaw: mod(yaw * R2D, 360), pitch: th * R2D };
}
/**
 * Least squares (Levenberg–Marquardt) over yaw, pitch [, roll] [, f] from ≥1 observations {az, alt, u, v}.
 * @returns {{yaw, pitch, roll, f, rmsPx, iterations}}
 */
export function solveCamera(obs, o) {
  if (!Array.isArray(obs) || !obs.length || !o) return null;
  const validObs = obs.filter(b => b && Number.isFinite(b.az) && Number.isFinite(b.alt) && Number.isFinite(b.u) && Number.isFinite(b.v)).slice(0, 500);
  if (!validObs.length) return null;
  const W = Number.isFinite(o.W) ? o.W : 0, H = Number.isFinite(o.H) ? o.H : 0;
  const fRaw = (Number.isFinite(o.f) && o.f > 0) ? o.f : focalPx(W, o.fovDeg || 66);
  if (!(Number.isFinite(fRaw) && fRaw > 0)) return null;
  let f = fRaw;
  const roll0 = Number.isFinite(o.roll) ? o.roll : 0;
  const first = solveOne(validObs[0].az, validObs[0].alt, validObs[0].u, validObs[0].v, W, H, f, roll0);
  let p = [first.yaw, first.pitch, roll0, f];
  const free = [true, true, !!o.solveRoll && validObs.length >= 2, !!o.solveFocal && validObs.length >= 2];
  const resid = q => { const out = []; for (const b of validObs) { const pr = project(b.az, b.alt, { yaw: q[0], pitch: q[1], roll: q[2], f: q[3], W, H }); out.push(pr.u - b.u, pr.v - b.v); } return out; };
  let lam = 1e-3, r = resid(p), cost = r.reduce((s, x) => s + x * x, 0), it = 0;
  for (; it < 60; it++) {
    const idx = [0, 1, 2, 3].filter(i => free[i]), J = [];
    for (const i of idx) { const h = i === 3 ? Math.max(1e-5, 1e-3 * Math.abs(p[3])) : 1e-5, q = p.slice(); q[i] += h; const rq = resid(q); J.push(rq.map((x, k) => (x - r[k]) / h)); }
    const n = idx.length, A = Array.from({ length: n }, () => new Array(n).fill(0)), g = new Array(n).fill(0);
    for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) for (let k = 0; k < r.length; k++) A[a][b] += J[a][k] * J[b][k]; for (let k = 0; k < r.length; k++) g[a] += J[a][k] * r[k]; }
    for (let a = 0; a < n; a++) A[a][a] *= 1 + lam;
    const dx = solveLin(A, g.map(x => -x)); if (!dx) break;
    const q = p.slice(); idx.forEach((i, k) => { q[i] += dx[k]; });
    const rq = resid(q), cq = rq.reduce((s, x) => s + x * x, 0);
    if (cq < cost) { p = q; r = rq; const done = cost - cq < 1e-10 * (1 + cost); cost = cq; lam *= 0.3; if (done) break; } else lam *= 10;
  }
  return { yaw: mod(p[0], 360), pitch: p[1], roll: p[2], f: p[3], rmsPx: Math.sqrt(cost / (2 * validObs.length)), iterations: it };
}
function solveLin(A, b) {   // Gaussian elimination, small n
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) { let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-15) return null; [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; } }
  return M.map((row, i) => row[n] / row[i]);
}
/**
 * High-level helper for the demo / field photos.
 * @param {object} a {date (Date|ms UT), lat, lon, elev, W, H, fovDeg | f, roll?, marks:[{body:'Sun'|'Moon'|planet|star name, u, v}], pixelSigma=3, gammaDeg}
 * @returns {{heading, headingGrid, pitch, roll, f, rmsPx, sigmaHeading, bodies:[{body, az, alt}]}}
 */
export function calibrateFromPhoto(a) {
  if (!a || !Array.isArray(a.marks) || !a.marks.length) return null;
  const validMarks = a.marks.filter(m => m && typeof m.body === 'string' && Number.isFinite(m.u) && Number.isFinite(m.v));
  if (!validMarks.length) return null;
  const c = time(a.date), ob = observer(a.lat, a.lon, a.elev || 0), opt = { refraction: true };
  const bodies = validMarks.map(m => {
    const b = m.body === 'Moon' ? moon(c, ob, opt) : ['Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(m.body) ? body(m.body, c, ob, opt) : star(m.body, c, ob, opt);
    if (!b) throw new Error('גוף לא מוכר: ' + m.body);
    return { body: m.body, az: b.az, alt: b.altApparent, u: m.u, v: m.v };
  });
  const f = (Number.isFinite(a.f) && a.f > 0) ? a.f : focalPx(a.W, a.fovDeg || 66);
  const s = solveCamera(bodies, { W: a.W, H: a.H, f, roll: Number.isFinite(a.roll) ? a.roll : 0, solveRoll: bodies.length >= 2, solveFocal: bodies.length >= 3 || (bodies.length >= 2 && a.solveFocal) });
  if (!s || !(s.f > 0)) return null;
  const pxSig = (Number.isFinite(a.pixelSigma) && a.pixelSigma >= 0) ? a.pixelSigma : 3;
  const gammaDeg = Number.isFinite(a.gammaDeg) ? a.gammaDeg : 0;
  const sig = pxSig / s.f * R2D;
  return { heading: s.yaw, headingGrid: mod(s.yaw - gammaDeg, 360), pitch: s.pitch, roll: s.roll, f: s.f, rmsPx: s.rmsPx,
    sigmaHeading: sig, bodies: bodies.map(b => ({ body: b.body, az: b.az, alt: b.alt })) };
}
