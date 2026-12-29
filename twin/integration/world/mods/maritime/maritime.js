/* ESH27 twin — maritime department ("המחלקה הימית") — integration entry point (ES module).
 *
 *   import { createMaritime } from './maritime.js';
 *   const M = createMaritime(THREE, { scene, toScene, classify | tiles+tileFrame, bboxITM, features, ... });
 *   M.setWind(wind_vec);  M.setSun(sunVec);  M.setSky({ top, hor, fogColor, fogNear, fogFar });
 *   each frame: M.update(dt, camera);           // advances its own clock M.time
 *   M.seaHeight(x, z) / M.isWater(x, z) / M.depthAt(x, z) / M.solid(x, z)
 *   const boat = M.createBoat(x, z, heading);   boat.step(dt, { throttle, steer, boost })
 *
 * Frame: x = east, y = up, z = south (metres), as twin/game/js/world.js (x = E − OX, z = −(N − OY)).
 * Nothing here pretends to be live or measured: see M.labels (Hebrew) and README.txt.
 */
import { buildWaveSet, createSurface } from './src/waves.js';
import { seaStateFromWind, beaufort, coastFrame } from './src/seastate.js';
import { buildGrid, sampleGrid, attenuation, breakDepth, terrainSampler, decodeTerrainBin, fillFromTiles, BATHY_LABEL, smoothstep } from './src/grid.js';
import { createOcean } from './src/ocean.js';
import { createPort } from './src/port.js';
import { createTraffic } from './src/traffic.js';
import { createBeach } from './src/beach.js';
import { createBoat as createBoatPhysics, knots } from './src/boat.js';
import { makeKit } from './src/geom.js';
import { FixtureAIS, ServerProxyAIS, AIS_STATUS_HE } from './src/ais.js';

export { decodeTerrainBin, terrainSampler, FixtureAIS, ServerProxyAIS, AIS_STATUS_HE, knots, beaufort };
export const VERSION = '0.1.0';

/** pipeline 'mar' layer of a vector tile (see pipeline_patch) → features in ITM (same shape as the fixture) */
export const MAR_KINDS = Object.freeze(['breakwater', 'groyne', 'pier', 'quay_line', 'port_area', 'basin', 'marina', 'crane', 'buoy', 'beacon', 'light', 'lighthouse', 'river', 'beach', 'anchorage', 'fairway']);
export function decodeMarLayer(vt) {
  const out = [];
  if (!vt || !Array.isArray(vt.mar) || !Array.isArray(vt.o) || vt.o.length < 2 || !Number.isFinite(vt.o[0]) || !Number.isFinite(vt.o[1])) return out;
  for (const r of vt.mar) {
    if (!r || typeof r !== 'object') continue;
    let x = vt.o[0], y = vt.o[1]; const pts = [];
    const ring = r.g === 'p' ? r.p : r.r;
    if (!Array.isArray(ring) || ring.length < 2) continue;
    let bad = false;
    for (let i = 0; i + 1 < ring.length; i += 2) {
      const dx = ring[i], dy = ring[i + 1];
      if (typeof dx !== 'number' || !Number.isFinite(dx) || typeof dy !== 'number' || !Number.isFinite(dy)) { bad = true; break; }
      x += dx / 10; y += dy / 10; pts.push([x, y]);
    }
    if (bad || !pts.length) continue;
    const kind = (Number.isInteger(r.k) && r.k >= 0 && r.k < MAR_KINDS.length) ? MAR_KINDS[r.k] : 'other';
    out.push({ id: r.i, kind, geom: r.g === 'a' ? 'area' : r.g === 'l' ? 'line' : 'point', coords: r.g === 'p' ? pts[0] : pts, tags: (r.t && typeof r.t === 'object') ? r.t : {}, src: 'osm', ...(Number.isFinite(r.w) && r.w > 0 ? { width: r.w } : {}) });
  }
  return out;
}

export function createMaritime(T, o) {
  if (!T || !o || typeof o !== 'object') {
    throw new TypeError('createMaritime requires (THREE, options)');
  }
  if (!o.scene || typeof o.scene.add !== 'function' || !o.tileFrame || typeof o.tileFrame.toScene !== 'function' || typeof o.tileFrame.toITM !== 'function') {
    throw new TypeError('createMaritime requires (THREE, options with scene and tileFrame)');
  }
  const {
    scene, toScene, features: featuresITM = [], groundH = null, isBuilding = null, llToScene = null,
    cs: rawCs = 25, coastB = 0.45566, coastA = -125006.9, seaPadM = 6000, padNS = 1000, tileFrame = null,
  } = o;
  const cs = (Number.isFinite(rawCs) && rawCs >= 1) ? rawCs : 25;
  const t0 = performance.now();
  // ---------------------------------------------------------------- features → scene
  const features = (Array.isArray(featuresITM) ? featuresITM : []).filter(Boolean).map(f => {
    const rawP = f.geom === 'point' ? (f.coords ? [f.coords] : []) : (Array.isArray(f.coords) ? f.coords : []);
    const pts = [];
    for (const pair of rawP) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const p = toScene ? toScene(pair[0], pair[1]) : null;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) pts.push([p.x, p.z]);
    }
    return { ...f, pts };
  });
  // ---------------------------------------------------------------- maritime grid (scene coords, on the terrain lattice)
  let classify = o.classify;
  if (!classify && o.tiles) {
    const ts = terrainSampler(o.tiles, { A: coastA, B: coastB });
    classify = (x, z) => { const { E, N } = tileFrame.toITM(x, z); const c = ts(E, N); return { land: c.state === 'land' || c.state === 'unknown-land', h: c.h }; };
  }
  const bbox = (Array.isArray(o.bboxITM) && o.bboxITM.length >= 4 && o.bboxITM.every(Number.isFinite)) ? o.bboxITM : [160000, 628000, 170000, 640000];
  const [bE0, bN0, bE1, bN1] = bbox;                              // in the TILE frame (as the manifest)
  const E0 = Math.floor((bE0 - seaPadM) / cs) * cs, E1 = Math.ceil((bE1 + 200) / cs) * cs;
  const N0 = Math.floor((bN0 - padNS) / cs) * cs, N1 = Math.ceil((bN1 + padNS) / cs) * cs;
  const origin = tileFrame.toScene(E0, N1);                       // NW corner → (x0, z0)
  const basins = features.filter(f => f.kind === 'basin' || f.kind === 'marina').map(f => ({ poly: f.pts, depth: f.depth ?? (f.kind === 'marina' ? 4 : 14), shelter: f.shelter ?? (f.kind === 'marina' ? 0.08 : 0.15) }));
  const nx = Math.max(2, Math.min(2000, Math.round((E1 - E0) / cs) + 1));
  const nz = Math.max(2, Math.min(2000, Math.round((N1 - N0) / cs) + 1));
  const prefill = o.tiles && !o.classify ? fillFromTiles(o.tiles, { E0, N1, nx, nz, cs, A: coastA, B: coastB }) : null;
  const grid = buildGrid({ x0: origin.x, z0: origin.z, nx, nz, cs, classify, prefill, basins });
  // seabed in world.js is flat at −2.5 m; keep near-shore depth consistent with it (waterline = terrain crossing)
  for (let k = 0; k < grid.depth.length; k++) if (!grid.land[k]) grid.depth[k] = Math.max(grid.depth[k], 2.5);
  // outside the grid: the fitted coast line decides land/sea (same as world.js fallbackH)
  const cf = coastFrame(coastB);
  const outsideLand = (x, z) => { if (!Number.isFinite(x) || !Number.isFinite(z)) return true; const { E, N } = tileFrame.toITM(x, z); return E > coastA + coastB * N + 300; };
  const gridMs = performance.now() - t0;

  // ---------------------------------------------------------------- sea state + waves
  const st = { wind: { x: 4, y: 0, z: 0 }, sea: null, set: null, surf: null, hb: 1.6, time: 0 };
  const sGrid = {};
  const att0 = (x, z) => {
    const fx = (x - grid.x0) / grid.cs, fz = (z - grid.z0) / grid.cs;
    if (!Number.isFinite(fx) || !Number.isFinite(fz) || fx < 0 || fz < 0 || fx > grid.nx - 1 || fz > grid.nz - 1) return outsideLand(x, z) ? 0 : 1;
    sampleGrid(grid, x, z, sGrid); return sGrid.shelter * smoothstep(0, st.hb, sGrid.depth);
  };
  const ocean = createOcean(T, { grid, levels: Array.isArray(o.oceanLevels) ? o.oceanLevels : undefined });   // tier=low: רשת ים דלילה (0.7.6)
  { const c = tileFrame.toITM(0, 0); ocean.uniforms.uCoast.value.set(1, coastB, coastA + coastB * c.N - c.E + 300); }
  scene.add(ocean.mesh);

  let disposed = false;
  function setWind(windVec, opts) {
    if (disposed) return st.sea;
    const o2 = (opts && typeof opts === 'object') ? opts : {};
    const wv = windVec || {};
    st.wind = { x: Number.isFinite(wv.x) ? wv.x : 0, y: 0, z: Number.isFinite(wv.z) ? wv.z : 0 };
    st.sea = seaStateFromWind(st.wind, { coastB, ...o2 });
    st.set = buildWaveSet({ wind: st.sea.wind, swell: st.sea.swell, seed: o2.seed || 27 });
    st.hb = breakDepth(st.sea.HsTotal);
    st.surf = createSurface(st.set, att0);
    const u = ocean.uniforms; u.uHb.value = st.hb; u.uWhite.value = st.sea.whitecaps;
    const U = Math.hypot(st.wind.x, st.wind.z); u.uWind.value.set(U ? st.wind.x / U : 1, U ? st.wind.z / U : 0);
    u.uDetail.value = 0.18 + Math.min(0.35, U * 0.03);
    ocean.setWaves(st.set, st.time);
    return st.sea;
  }
  setWind(st.wind);
  const seaHeight = (x, z, t = st.time) => st.surf.height(x, z, t);
  const depthAt = (x, z) => { const fx = (x - grid.x0) / grid.cs, fz = (z - grid.z0) / grid.cs; if (!Number.isFinite(fx) || !Number.isFinite(fz) || fx < 0 || fz < 0 || fx > grid.nx - 1 || fz > grid.nz - 1) return outsideLand(x, z) ? -5 : 250; return sampleGrid(grid, x, z).depth; };

  // ---------------------------------------------------------------- port, traffic, beach
  const port = createPort(T, { features, grid, groundH, isBuilding, seaHeight, coastAlong: [cf.alongX, cf.alongZ] });
  scene.add(port.group);
  const traffic = createTraffic(T, { features, seaHeight, oceanUniforms: ocean.uniforms, llToScene });
  scene.add(traffic.group);
  const beach = createBeach(T, { grid, features, groundH, isBuilding, seaHeight });
  scene.add(beach.group);
  const solid = (x, z) => depthAt(x, z) < 0.25 || port.solid(x, z);
  const isWater = (x, z) => depthAt(x, z) > 0 && !port.solid(x, z);

  // ---------------------------------------------------------------- AIS
  let ais = null;
  function useAIS(adapter) {
    if (disposed) return null;
    if (ais && typeof ais.stop === 'function') { try { ais.stop(); } catch (_) {} }
    ais = (adapter && typeof adapter.on === 'function' && typeof adapter.start === 'function') ? adapter : null;
    if (!ais) return null;
    try {
      ais.on((list, status) => traffic.setAIS(list, status));
      ais.start();
    } catch (_) {
      try { if (typeof ais.stop === 'function') ais.stop(); } catch (_) {}
      ais = null;
      return null;
    }
    return ais;
  }

  // ---------------------------------------------------------------- boat (physics + mesh)
  const kit = makeKit(T);
  let boatGeo = null;
  const boats = new Set();
  function createBoat(x, z, h = 0) {
    if (disposed) return null;
    const bx = Number.isFinite(x) ? x : 0, bz = Number.isFinite(z) ? z : 0, bh = Number.isFinite(h) ? h : 0;
    const phys = createBoatPhysics({ heightAt: (X, Z, t) => st.surf.height(X, Z, t), solid, depthAt, x: bx, z: bz, h: bh, t: st.time });
    boatGeo = boatGeo || kit.speedboat();
    const mat = new T.MeshLambertMaterial({ vertexColors: true });
    const mesh = new T.Mesh(boatGeo, mat);
    mesh.castShadow = true; mesh.name = 'player-boat';
    try { scene.add(mesh); } catch (_) {
      try { if (mat && mat.dispose) mat.dispose(); } catch (_) {}
      return null;
    }
    const sync = () => { const s = phys.state; mesh.position.set(s.x, s.y, s.z); mesh.rotation.set(0, 0, 0); mesh.rotateY(s.h); mesh.rotateX(-s.pitch); mesh.rotateZ(s.roll); };
    sync();
    const disposeBoat = () => {
      boats.delete(rec);
      try { if (mesh.parent) mesh.parent.remove(mesh); } catch (_) {}
      try { if (mat && mat.dispose) mat.dispose(); } catch (_) {}
    };
    const rec = { ...phys, mesh, sync, dispose: disposeBoat, step(dt, input) { const r = phys.step(dt, input); sync(); return r; } };
    boats.add(rec);
    return rec;
  }

  // ---------------------------------------------------------------- environment
  function setSun(v, opts) {
    if (disposed || !v) return;
    const { color = null, visibility = null } = (opts && typeof opts === 'object') ? opts : {};
    const vx = Number.isFinite(v.x) ? v.x : 0, vy = Number.isFinite(v.y) ? v.y : 1, vz = Number.isFinite(v.z) ? v.z : 0;
    const u = ocean.uniforms;
    if (Math.hypot(vx, vy, vz) > 1e-6) u.uSun.value.set(vx, vy, vz).normalize();
    else u.uSun.value.set(0, 1, 0);
    if (color) u.uSunCol.value.set(color);
    u.uSunVis.value = (visibility != null && Number.isFinite(visibility)) ? visibility : Math.max(0, Math.min(1, (u.uSun.value.y + 0.02) * 12));
  }
  function setSky(opts) {
    if (disposed) return;
    const { top, hor, fogColor, fogNear, fogFar } = (opts && typeof opts === 'object') ? opts : {};
    const u = ocean.uniforms;
    if (top) u.uSkyTop.value.set(top); if (hor) u.uSkyHor.value.set(hor);
    if (fogColor) u.uFogCol.value.set(fogColor); if (fogNear != null && Number.isFinite(fogNear) && Number.isFinite(fogFar)) u.uFog.value.set(fogNear, fogFar);
  }

  const extra = [];
  function update(dt, camera, opts) {
    if (disposed) return;
    const { boats = [] } = (opts && typeof opts === 'object') ? opts : {};
    const d = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    st.time += d;
    const t = st.time, u = ocean.uniforms;
    if (camera && camera.position) u.uCam.value.copy(camera.position); u.uTime.value = t;
    ocean.setWaves(st.set, t);
    port.update(t);
    extra.length = 0; for (const b of Array.isArray(boats) ? boats : []) if (b && b.state && b.params) extra.push({ x: b.state.x, z: b.state.z, h: b.state.h, speed: Math.abs(b.state.u), len: b.params.L });
    traffic.update(t, st.wind, extra);
    beach.update(t, { swash: Math.min(1, 0.3 + st.sea.HsTotal * 0.5), lit: 0.35 + 0.65 * Math.max(0, Math.min(1, u.uSun.value.y * 3)) });
  }

  const labels = {
    waves: () => `גלים: גובה משמעותי ${st.sea.HsTotal.toFixed(2)} מ' (רוח ${st.sea.wind.Hs.toFixed(2)} + גל ים ${st.sea.swell ? st.sea.swell.Hs.toFixed(1) : 0}), מחזור ${st.sea.wind.Tp.toFixed(1)} ש' · רוח ${st.sea.U10.toFixed(1)} מ/ש (בופור ${beaufort(st.sea.U10)}) · משוער לפי CEM, גל ים מונח`,
    depth: BATHY_LABEL,
    port: 'נמל ומרינה: רציפים ונחל לכיש שורטטו מנתוני הגובה של הדגימה; שוברי גלים, אגן ומרינה – סכמטיים משוערים (לא OSM)',
    traffic: 'אוניות ויאכטות ברקע – תנועה פרוצדורלית, לא נתונים',
    ais: () => ais ? ais.label : AIS_STATUS_HE.offline,
    beach: 'שמשיות, סוכות מציל ושחיינים – מיקום פרוצדורלי',
  };
  function stats() {
    return { gridNodes: grid.nx * grid.nz, gridMs: Math.round(gridMs), oceanTris: ocean.triangles, oceanVerts: ocean.vertices, port: port.stats,
      ships: traffic.ships.length, yachts: traffic.yachts.length, towers: beach.towers.length, umbrellas: beach.umbrellas.length, swimmers: beach.swimmers.length,
      Hs: st.sea.HsTotal, Tp: st.sea.wind.Tp, waves: st.set.waves.length };
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (ais) { try { ais.stop(); } catch (_) {} ais = null; }
    for (const b of [...boats]) { try { b.dispose(); } catch (_) {} }
    boats.clear();
    const geos = new Set(), mats = new Set();
    const collect = obj => {
      if (!obj) return;
      try { if (obj.parent) obj.parent.remove(obj); } catch (_) {}
      if (typeof obj.traverse === 'function') {
        try {
          obj.traverse(o => {
            if (!o) return;
            if (o.geometry) geos.add(o.geometry);
            if (o.material) { if (Array.isArray(o.material)) o.material.forEach(m => m && mats.add(m)); else mats.add(o.material); }
            if (o.isInstancedMesh && typeof o.dispose === 'function') { try { o.dispose(); } catch (_) {} }
          });
        } catch (_) {}
      }
    };
    collect(ocean.mesh);
    collect(port.group);
    collect(traffic.group);
    collect(beach.group);
    for (const g of geos) { try { g.dispose(); } catch (_) {} }
    for (const m of mats) { try { m.dispose(); } catch (_) {} }
    if (ocean.uniforms && ocean.uniforms.uGrid && ocean.uniforms.uGrid.value) { try { ocean.uniforms.uGrid.value.dispose(); } catch (_) {} ocean.uniforms.uGrid.value = null; }
    if (ocean.uniforms && ocean.uniforms.uNorm && ocean.uniforms.uNorm.value) { try { ocean.uniforms.uNorm.value.dispose(); } catch (_) {} ocean.uniforms.uNorm.value = null; }
    if (boatGeo) { try { boatGeo.dispose(); } catch (_) {} boatGeo = null; }
  }
  return {
    grid, ocean, port, traffic, beach, features, setWind, setSun, setSky, update, seaHeight, depthAt, isWater, solid, createBoat, useAIS, labels, stats, dispose,
    get time() { return st.time; }, set time(v) { if (Number.isFinite(v)) st.time = v; }, get sea() { return st.sea; }, get surface() { return st.surf; },
  };
}
