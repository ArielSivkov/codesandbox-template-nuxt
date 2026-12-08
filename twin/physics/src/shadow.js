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
import { sunPosition, D2R } from './sun.js';

/** Shadow of height h (m) for a given sun {elevation, azimuth} (deg). Returns null when sun ≤ 0°. */
export function shadowFromSun(h, sun, gammaDeg = 0) {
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
export function shadowAt(h, date, lat, lon, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const sun = sunPosition(date, lat, lon, o);
  return { sun, shadow: shadowFromSun(h, sun, o.gammaDeg || 0) };
}

/** Width of the penumbra at the shadow tip (m) [S2]: object-top-to-tip distance × sun angular diameter. */
export function penumbraWidth(L, elevationDeg, sunDiamDeg = 0.533) {
  if (!Number.isFinite(L) || !Number.isFinite(elevationDeg)) return 0;
  const sd = Number.isFinite(sunDiamDeg) ? sunDiamDeg : 0.533;
  const c = Math.max(1e-4, Math.cos(Math.max(-89.9, Math.min(89.9, elevationDeg)) * D2R));
  const slant = L / c;
  const out = slant * sd * D2R;
  return Number.isFinite(out) ? out : 0;
}

/** Inverse: height from a measured shadow length (mirrors shadow.py height_from_shadow). */
export function heightFromShadow(L, date, lat, lon, lenSigma = 0.5, elevSigmaDeg = 0.1, opts = { refraction: false }) {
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
export function projectToGround(p, sunDir, groundY = 0) {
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
export function shadowPolygon(footprint, h, sunDir) {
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
export function pointInPolygon(x, z, poly) {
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
export function convexHull(points) {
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

