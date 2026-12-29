/* ESH27 twin — maritime / grid.js  (pure, no THREE)
 *
 * The "maritime grid": one regular grid (default 25 m, aligned to the pipeline terrain lattice) holding
 *   depth  (m, positive below mean sea level; land nodes = −ground height)
 *   shelter (0..1, 1 = open sea, <1 inside breakwaters)
 * It feeds: wave attenuation (GPU + CPU, identical bilinear), water colour, shore foam, beach placement,
 * coastline polylines (marching squares on depth = 0).
 *
 * Bathymetry: the free sources (GEBCO 2025 grid — public domain; EMODnet DTM — CC BY 4.0) are not reachable
 * from this sandbox, so depth offshore = ESTIMATED profile over distance-from-shore (BATHY_PROFILE below,
 * labelled). The pipeline patch (yazam/bathy.py) bakes real GEBCO/EMODnet depth into tiles/b/*.bin.gz;
 * when such a grid is passed in (opts.depthFn) it replaces the profile.
 */

// Inner shelf off Ashdod — ESTIMATE (order of magnitude from general knowledge of the SE Levant shelf,
// NOT measured): [distance from shoreline m, depth m]
export const BATHY_PROFILE = Object.freeze([[0, 0], [60, 1.2], [150, 2.8], [300, 4.5], [600, 7], [1000, 10], [2000, 16],
  [3500, 24], [6000, 35], [9000, 55], [14000, 100], [20000, 250]].map(p => Object.freeze(p)));
export const BATHY_LABEL = 'עומק משוער (פרופיל לפי מרחק מהחוף) – לא נתוני מדידה; להחליף ב-GEBCO/EMODnet דרך הצינור';

export function profileDepth(d, P = BATHY_PROFILE) {
  if (!Number.isFinite(d) || d <= 0 || !Array.isArray(P) || !P.length) return 0;
  const pts = (P === BATHY_PROFILE || P.every(isPt)) ? P : P.filter(isPt);
  if (!pts.length) return 0;
  if (pts.length === 1) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (d <= pts[i][0]) { const [d0, h0] = pts[i - 1], [d1, h1] = pts[i]; return d1 === d0 ? h1 : h0 + (h1 - h0) * (d - d0) / (d1 - d0); }
  return pts[pts.length - 1][1];
}

// ------------------------------------------------------------------ tile terrain (pipeline contract)
const SEA = -32768, OUT = -32767;
/** decode tiles/t/<k>.bin.gz (already gunzipped) → {tx,ty,nt,step,z:Int16Array} — layout from pipeline/yazam/tiles.py */
export function decodeTerrainBin(buf) {
  if (!buf || (!(buf instanceof ArrayBuffer) && !ArrayBuffer.isView(buf)) || buf.byteLength < 20) throw new Error('invalid or short YZT1 terrain tile');
  const dv = new DataView(ArrayBuffer.isView(buf) ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'YZT1') throw new Error('not a YZT1 terrain tile');
  const tx = dv.getInt32(6, true), ty = dv.getInt32(10, true), nt = dv.getUint16(14, true), step = dv.getUint16(18, true);
  if (nt < 1 || nt > 4096 || step < 1) throw new Error('invalid YZT1 terrain tile dimensions');
  if (20 + nt * nt * 2 > dv.byteLength) throw new Error('truncated YZT1 terrain tile');
  const z = new Int16Array(nt * nt); for (let i = 0; i < nt * nt; i++) z[i] = dv.getInt16(20 + i * 2, true);
  return { tx, ty, nt, step, z };
}

/**
 * ITM sampler over decoded tiles. Returns f(E,N) → {state: 'land'|'sea'|'unknown', h}
 * Nearest node (tiles are on the 25 m lattice, so on-lattice queries are exact).
 * Unknown (no tile / outside study area) → coast line fit E = A + B·N (same as world.js fallbackH).
 */
export function terrainSampler(tiles, opts) {
  const { tile = 1000, A = -125006.9, B = 0.45566 } = (opts && typeof opts === 'object') ? opts : {};
  const map = new Map();
  if (Array.isArray(tiles)) for (const t of tiles) if (t && t.z && Number.isInteger(t.nt) && t.nt > 0 && t.nt <= 4096 && t.z.length >= t.nt * t.nt && Number.isFinite(t.step) && t.step > 0) map.set(t.tx + '_' + t.ty, t);
  return function (E, N) {
    if (!Number.isFinite(E) || !Number.isFinite(N) || !(tile > 0)) return { state: 'unknown-sea', h: 0 };
    const tx = Math.floor(E / tile), ty = Math.floor(N / tile), t = map.get(tx + '_' + ty);
    if (t) {
      const k = Math.round((E - tx * tile) / t.step), r = Math.round(((ty + 1) * tile - N) / t.step);
      const v = t.z[Math.min(t.nt - 1, Math.max(0, r)) * t.nt + Math.min(t.nt - 1, Math.max(0, k))];
      if (v === SEA) return { state: 'sea', h: 0 };
      if (v !== OUT) return { state: 'land', h: Math.max(0.6, v / 10) };
    }
    return E > A + B * N + 300 ? { state: 'unknown-land', h: 1 } : { state: 'unknown-sea', h: 0 };
  };
}

/**
 * Fast fill of land/height arrays straight from decoded tiles (no per-node lookups).
 * Grid node (i, j) ↔ ITM (E0 + i·cs, N1 − j·cs) in the TILE frame; cs must equal the tile step (25 m).
 * Nodes without a tile, or OUTSIDE: the fitted coast line E > A + B·N + 300 → land (as world.js).
 */
const MAX_GRID_CELLS = 4000000;
const MAX_LUT_LEN = 100000;

export function fillFromTiles(tiles, opts) {
  if (!opts || typeof opts !== 'object') return null;
  const { E0, N1, nx, nz, cs = 25, tile = 1000 } = opts;
  const A = (typeof opts.A === 'number' && Number.isFinite(opts.A)) ? opts.A : -125006.9;
  const B = (typeof opts.B === 'number' && Number.isFinite(opts.B)) ? opts.B : 0.45566;
  if (!Number.isInteger(nx) || !Number.isInteger(nz) || nx <= 0 || nz <= 0 || nx * nz > MAX_GRID_CELLS
    || !Number.isFinite(E0) || !Number.isFinite(N1) || !Number.isFinite(cs) || !(cs > 0) || !Number.isFinite(tile) || !(tile > 0)) return null;
  const N = nx * nz, land = new Uint8Array(N), hgt = new Float32Array(N), known = new Uint8Array(N);
  if (Array.isArray(tiles)) for (const t of tiles) {
    if (!t || !t.z || !Number.isInteger(t.nt) || t.nt <= 0 || t.z.length < t.nt * t.nt || !Number.isFinite(t.tx) || !Number.isFinite(t.ty)) continue;
    if (t.step !== cs) throw new Error('grid cs must equal tile step');
    for (let r = 0; r < t.nt; r++) {
      const j = Math.round((N1 - ((t.ty + 1) * tile - r * t.step)) / cs); if (j < 0 || j >= nz) continue;
      for (let c = 0; c < t.nt; c++) {
        const i = Math.round((t.tx * tile + c * t.step - E0) / cs); if (i < 0 || i >= nx) continue;
        const v = t.z[r * t.nt + c], k = j * nx + i;
        if (v === SEA) { land[k] = 0; hgt[k] = 0; known[k] = 1; }
        else if (v !== OUT) { land[k] = 1; hgt[k] = Math.max(0.6, v / 10); known[k] = 1; }
      }
    }
  }
  for (let j = 0; j < nz; j++) { const Nn = N1 - j * cs; for (let i = 0; i < nx; i++) { const k = j * nx + i; if (known[k]) continue; const l = E0 + i * cs > A + B * Nn + 300; land[k] = l ? 1 : 0; hgt[k] = l ? 1 : 0; } }
  return { land, hgt, known };
}

// ------------------------------------------------------------------ geometry helpers
const isPt = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
export function pointInPoly(poly, x, z) {   // poly: [[x,z],...]
  if (!Array.isArray(poly) || poly.length < 3 || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  const pts = poly.every(isPt) ? poly : poly.filter(isPt);
  if (pts.length < 3) return false;
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
export function polyBounds(p) {
  if (!Array.isArray(p) || !p.length) return [0, 0, 0, 0];
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, any = false;
  for (const pt of p) {
    if (!isPt(pt)) continue;
    any = true;
    const [x, z] = pt;
    if (x < a) a = x; if (z < b) b = z; if (x > c) c = x; if (z > d) d = z;
  }
  return any ? [a, b, c, d] : [0, 0, 0, 0];
}

/**
 * Build the grid in SCENE coordinates.
 * opts: { x0, z0, nx, nz, cs, classify(x,z) → {land:bool, h}, basins: [{poly:[[x,z]..], depth, shelter}],
 *         depthFn?(x,z,distFromShore) → depth (real bathymetry), profile? }
 */
export function buildGrid(opts) {
  if (!opts || typeof opts !== 'object') return null;
  const { x0, z0, nx, nz, cs = 25, classify, prefill = null, basins = [], depthFn = null, profile = BATHY_PROFILE } = opts;
  if (!Number.isInteger(nx) || !Number.isInteger(nz) || nx <= 0 || nz <= 0 || nx * nz > MAX_GRID_CELLS
    || !Number.isFinite(x0) || !Number.isFinite(z0) || !Number.isFinite(cs) || !(cs > 0)
    || (!prefill && typeof classify !== 'function')) return null;
  const safeProfile = (Array.isArray(profile) && profile.length && profile.every(isPt)) ? profile : BATHY_PROFILE;
  const safeBasins = Array.isArray(basins) ? basins.filter(b => b && Array.isArray(b.poly) && b.poly.length >= 3) : [];
  const N = nx * nz;
  if (prefill && (!prefill.land || !prefill.hgt || prefill.land.length < N || prefill.hgt.length < N)) return null;
  let land, hgt;
  if (prefill) ({ land, hgt } = prefill);
  else {
    land = new Uint8Array(N); hgt = new Float32Array(N);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let c = null;
      try { c = classify(x0 + i * cs, z0 + j * cs); } catch (_) { c = null; }
      const k = j * nx + i;
      const isLand = !!(c && typeof c === 'object' && c.land);
      const hVal = (isLand && typeof c.h === 'number' && Number.isFinite(c.h)) ? c.h : 0;
      land[k] = isLand ? 1 : 0; hgt[k] = hVal;
    }
  }
  // basins (port / marina water inside breakwaters) are water even if a coarse mask says otherwise
  for (const b of safeBasins) {
    const [bx0, bz0, bx1, bz1] = polyBounds(b.poly);
    for (let j = Math.max(0, Math.floor((bz0 - z0) / cs)); j <= Math.min(nz - 1, Math.ceil((bz1 - z0) / cs)); j++)
      for (let i = Math.max(0, Math.floor((bx0 - x0) / cs)); i <= Math.min(nx - 1, Math.ceil((bx1 - x0) / cs)); i++)
        if (b.forceWater && pointInPoly(b.poly, x0 + i * cs, z0 + j * cs)) { land[j * nx + i] = 0; hgt[j * nx + i] = 0; }
  }
  // distance to nearest land node (two-pass 3-4 chamfer, metres; error ≤ ~8 %)
  const INF = 1e9, dist = new Float32Array(N);
  for (let k = 0; k < N; k++) dist[k] = land[k] ? 0 : INF;
  const a = cs, d = cs * Math.SQRT2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let v = dist[k]; if (!v) continue;
    if (i > 0) v = Math.min(v, dist[k - 1] + a);
    if (j > 0) { v = Math.min(v, dist[k - nx] + a); if (i > 0) v = Math.min(v, dist[k - nx - 1] + d); if (i < nx - 1) v = Math.min(v, dist[k - nx + 1] + d); }
    dist[k] = v;
  }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; let v = dist[k]; if (!v) continue;
    if (i < nx - 1) v = Math.min(v, dist[k + 1] + a);
    if (j < nz - 1) { v = Math.min(v, dist[k + nx] + a); if (i < nx - 1) v = Math.min(v, dist[k + nx + 1] + d); if (i > 0) v = Math.min(v, dist[k + nx - 1] + d); }
    dist[k] = v;
  }
  const depth = new Float32Array(N), shelter = new Float32Array(N).fill(1);
  const rawLmax = safeProfile[safeProfile.length - 1][0];
  const LMAX = Number.isFinite(rawLmax) && rawLmax > 0 ? rawLmax : 20000;
  const useLut = LMAX <= MAX_LUT_LEN;
  const lut = useLut ? new Float32Array(Math.ceil(LMAX) + 1) : null;   // 1 m lookup table (capped against OOM)
  if (lut) for (let d = 0; d < lut.length; d++) lut[d] = profileDepth(d, safeProfile);
  const deepest = safeProfile[safeProfile.length - 1][1];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (land[k]) { depth[k] = -hgt[k]; continue; }
    // the coastline lies ~half a cell (plus the terrain ramp) seaward of the last land node
    const ds = Math.max(0, dist[k] - cs * 0.55);
    const fallbackDepth = !lut ? profileDepth(ds, safeProfile) : (ds >= LMAX ? deepest : lut[ds | 0] + (lut[Math.min(lut.length - 1, (ds | 0) + 1)] - lut[ds | 0]) * (ds - (ds | 0)));
    if (typeof depthFn === 'function') {
      let dv = NaN;
      try { dv = depthFn(x0 + i * cs, z0 + j * cs, ds); } catch (_) { dv = NaN; }
      depth[k] = (typeof dv === 'number' && Number.isFinite(dv)) ? dv : fallbackDepth;
    } else depth[k] = fallbackDepth;
    if (dist[k] >= INF / 2) depth[k] = deepest;
  }
  for (const b of safeBasins) {
    const [bx0, bz0, bx1, bz1] = polyBounds(b.poly);
    for (let j = Math.max(0, Math.floor((bz0 - z0) / cs)); j <= Math.min(nz - 1, Math.ceil((bz1 - z0) / cs)); j++)
      for (let i = Math.max(0, Math.floor((bx0 - x0) / cs)); i <= Math.min(nx - 1, Math.ceil((bx1 - x0) / cs)); i++) {
        const k = j * nx + i; if (land[k] || !pointInPoly(b.poly, x0 + i * cs, z0 + j * cs)) continue;
        if (b.depth != null) depth[k] = b.depth;          // dredged basin depth (fixture value, labelled)
        if (b.shelter != null) shelter[k] = Math.min(shelter[k], b.shelter);
      }
  }
  // soften shelter edges (1 box pass) so the waves fade instead of stepping
  const sh2 = shelter.slice();
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i; let s = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += shelter[k + dj * nx + di]; sh2[k] = s / 9;
  }
  const known = (prefill && prefill.known) || new Uint8Array(N).fill(1);
  const g = { x0, z0, nx, nz, cs, land, depth, shelter: sh2, dist, known };
  /** true if the nearest node (and its 8 neighbours) came from real tile data, not the coast-line fallback */
  g.knownAt = (x, z) => { const i = Math.round((x - x0) / cs), j = Math.round((z - z0) / cs); if (i < 1 || j < 1 || i > nx - 2 || j > nz - 2) return false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!known[(j + b) * nx + i + a]) return false; return true; };
  g.sample = (x, z) => sampleGrid(g, x, z);
  return g;
}

/**
 * Bilinear sample of depth & shelter — node-centred, EXACTLY the formula used in ocean.js GLSL
 * (texelFetch of 4 nodes, clamp, mix). Outside the grid: open deep sea {depth:250, shelter:1}.
 */
export function sampleGrid(g, x, z, out = {}) {
  const o = (out && typeof out === 'object') ? out : {};
  if (!g || !Number.isFinite(x) || !Number.isFinite(z) || g.nx < 2 || g.nz < 2 || !(g.cs > 0)) { o.depth = 250; o.shelter = 1; return o; }
  const fx = (x - g.x0) / g.cs, fz = (z - g.z0) / g.cs;
  if (!(fx >= 0 && fz >= 0 && fx <= g.nx - 1 && fz <= g.nz - 1)) { o.depth = 250; o.shelter = 1; return o; }
  const i = Math.min(g.nx - 2, Math.floor(fx)), j = Math.min(g.nz - 2, Math.floor(fz));
  const u = fx - i, v = fz - j, k = j * g.nx + i;
  const D = g.depth, S = g.shelter;
  const d0 = D[k] + (D[k + 1] - D[k]) * u, d1 = D[k + g.nx] + (D[k + g.nx + 1] - D[k + g.nx]) * u;
  const s0 = S[k] + (S[k + 1] - S[k]) * u, s1 = S[k + g.nx] + (S[k + g.nx + 1] - S[k + g.nx]) * u;
  o.depth = d0 + (d1 - d0) * v; o.shelter = s0 + (s1 - s0) * v; return o;
}

export const smoothstep = (a, b, x) => {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(x)) return 0;
  if (b === a) return x < a ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** wave amplitude factor — same formula in GLSL (ocean.js `atten`). hb = depth where breaking-limited damping ends */
export function attenuation(g, hb) {
  const s = {};
  return (x, z) => { sampleGrid(g, x, z, s); return s.shelter * smoothstep(0.0, hb, s.depth); };
}
export const breakDepth = HsTotal => Math.max(0.8, 1.6 * (Number.isFinite(HsTotal) ? HsTotal : 0));   // H/h ≈ 0.78 breaking criterion → h ≈ 1.3 H (labelled approx)

// ------------------------------------------------------------------ coastline (marching squares on depth = iso)
export function contour(g, iso = 0) {
  if (!g || !g.depth || !(g.nx >= 2) || !(g.nz >= 2) || !Number.isFinite(iso)) return [];
  const { nx, nz, x0, z0, cs, depth } = g, segs = [];
  const P = (i, j) => depth[j * nx + i] - iso;
  const lerp = (ax, az, av, bx, bz, bv) => { const t = av / (av - bv); return [ax + (bx - ax) * t, az + (bz - az) * t]; };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    const X = x0 + i * cs, Z = z0 + j * cs, pts = [];
    if ((a > 0) !== (b > 0)) pts.push(lerp(X, Z, a, X + cs, Z, b));
    if ((b > 0) !== (c > 0)) pts.push(lerp(X + cs, Z, b, X + cs, Z + cs, c));
    if ((c > 0) !== (d > 0)) pts.push(lerp(X + cs, Z + cs, c, X, Z + cs, d));
    if ((d > 0) !== (a > 0)) pts.push(lerp(X, Z + cs, d, X, Z, a));
    if (pts.length === 2) segs.push(pts);
    else if (pts.length === 4) { segs.push([pts[0], pts[1]]); segs.push([pts[2], pts[3]]); }
  }
  // chain segments into polylines
  const key = p => Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10);
  const ends = new Map();
  segs.forEach((s, idx) => { for (const e of [0, 1]) { const k = key(s[e]); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(idx); } });
  const used = new Uint8Array(segs.length), lines = [];
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue; used[s0] = 1;
    const line = [segs[s0][0], segs[s0][1]];
    for (const dir of [1, 0]) {
      for (;;) {
        const tip = dir ? line[line.length - 1] : line[0];
        const cand = (ends.get(key(tip)) || []).find(i => !used[i]);
        if (cand == null) break; used[cand] = 1;
        const s = segs[cand], nxt = key(s[0]) === key(tip) ? s[1] : s[0];
        if (dir) line.push(nxt); else line.unshift(nxt);
      }
    }
    lines.push(line);
  }
  return lines.filter(l => l.length > 3);
}

/** Chaikin smoothing + resampling every `step` m */
export function smoothLine(line, iters = 2) {
  if (!Array.isArray(line)) return [];
  const clean = line.every(isPt) ? line : line.filter(isPt);
  if (clean.length < 2) return clean.slice();
  let p = clean;
  const nIt = Math.max(0, Math.min(8, Math.floor(Number.isFinite(iters) ? iters : 2)));
  for (let k = 0; k < nIt; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1]; q.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]); }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
}
export function resample(line, step) {
  if (!Array.isArray(line) || !line.length) return [];
  const clean = line.every(isPt) ? line : line.filter(isPt);
  if (clean.length < 2 || !Number.isFinite(step) || step <= 0) return clean.slice();
  const MAX_PTS = 50000;
  const out = [clean[0]]; let carry = 0;
  for (let i = 0; i < clean.length - 1 && out.length < MAX_PTS; i++) {
    const [ax, az] = clean[i], [bx, bz] = clean[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (!(L > 1e-9)) continue;
    let s = step - carry;
    while (s <= L && out.length < MAX_PTS) { out.push([ax + (bx - ax) * s / L, az + (bz - az) * s / L]); s += step; }
    carry = L - (s - step);
  }
  return out;
}
export const lineLength = l => {
  if (!Array.isArray(l) || l.length < 2) return 0;
  const clean = l.every(isPt) ? l : l.filter(isPt);
  let s = 0;
  for (let i = 1; i < clean.length; i++) s += Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]);
  return s;
};
