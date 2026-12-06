/* ESH27 aviation — sun.js : the real sun for the far field, via the physics team's validated NOAA module
 * (/home/claude/swarm/physics/src/sun.js, tested vs USNO/NREL SPA). If that folder is not deployed next to this one,
 * copy physics/src/sun.js to ./vendor-physics-sun.js and change the import below — no other change needed. */
import { sunPosition, sunVector, solarCoordinates } from '../../physics/src/sun.js';
import { subsolarPoint } from './geo.js';
/** Sun direction in the local twin frame (unit vector, x east, y up, z south) seen from the frame origin.
 *  The sun is ~1.5e11 m away, so the same vector is valid for the whole globe (terminator from normal·sun). */
export function sunLocal(date, frame, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const fr = frame && typeof frame === 'object' ? frame : {};
  const lat0 = Number.isFinite(fr.lat0) ? Math.max(-90, Math.min(90, fr.lat0)) : 31.8;
  const lon0 = Number.isFinite(fr.lon0) ? (((fr.lon0 + 180) % 360 + 360) % 360 - 180) : 34.65;
  const gamma = Number.isFinite(fr.gamma) ? (((fr.gamma + 180) % 360 + 360) % 360 - 180) : 0;
  let ms0 = NaN;
  if (typeof date === 'number') ms0 = date;
  else if (date && typeof date.getTime === 'function') { try { ms0 = date.getTime(); } catch (_) { ms0 = NaN; } }
  const ms = (Number.isFinite(ms0) && Math.abs(ms0) <= 8.6e15) ? ms0 : Date.UTC(2026, 5, 21, 9, 0, 0);
  const sp = sunPosition(ms, lat0, lon0, { refraction: !!o.refraction });
  const v = sunVector(sp.elevation, sp.azimuth, gamma);
  const sc = solarCoordinates(ms), ss = subsolarPoint(ms, sc.declination, sc.eqTime);
  return { dir: v, elevation: sp.elevation, azimuth: sp.azimuth, subsolar: ss };
}
