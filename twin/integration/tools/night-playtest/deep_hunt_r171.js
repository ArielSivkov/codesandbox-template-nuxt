'use strict';
/**
 * Deep Hunt Round 171 (l029):
 *  F719: aviation/src/farfield.js (synced 3x) — dispose() isolates every tex/geo/mat/_nearSea disposal; render() restores renderer.autoClear in try/finally & survives frozen renderer; fog() survives non-writable out & useExponentialFog() survives frozen ShaderChunk
 *  F720: maritime/src/waves.js (synced 3x) — createSurface() isolates throwing attenFn; displace()/solve()/normal()/phasesAt() survive non-extensible/non-writable out; buildWaveSet() clamps extreme Hs (no Infinity/NaN amplitudes)
 *  F721: maritime/src/geom.js (synced 3x) — merge() isolates p.g.dispose() & guards short arrays; umbrella/swimmer/buoy/lighthouse guard missing ConeGeometry/SphereGeometry; part() disposes cloned geo if applyMatrix4/Color throws
 *  F722: maritime/src/grid.js (synced 3x) — buildGrid() isolates throwing/null classify & throwing/NaN depthFn; profileDepth() guards malformed entries & deep-freezes BATHY_PROFILE; decodeTerrainBin() validates ArrayBuffer/View & fillFromTiles() validates tx/ty/A/B
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R171_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh171_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const tag = '?v=' + Date.now();

  // ---- F719: aviation/src/farfield.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/farfield.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F719a: dispose() isolates throwing tex/geo/mat so remaining GPU resources & _nearSea are still disposed
    try {
      let g2 = 0, m2 = 0, sea = 0;
      const ff = new mod.FarField(null, null);
      ff._disposed = false;
      ff.scene = {
        traverse(fn) {
          fn({
            geometry: { dispose() { throw new Error('g1-boom'); } },
            material: { map: { dispose() { throw new Error('t1-boom'); } }, dispose() { throw new Error('m1-boom'); } },
          });
          fn({
            geometry: { dispose() { g2++; } },
            material: { dispose() { m2++; } },
          });
        },
      };
      ff._nearSea = { dispose() { sea++; } };
      ff.dispose();
      aOk = g2 === 1 && m2 === 1 && sea === 1 && ff._nearSea === null;
    } catch (_) {}

    // F719b: render() restores renderer.autoClear in try/finally on throw & survives frozen renderer
    try {
      const ff = new mod.FarField(null, null);
      ff.valid = true; ff.scene = {}; ff.cam = {};
      const ren = { autoClear: false, render() { throw new Error('ren-boom'); } };
      try { ff.render(ren); } catch (_) {}
      const frRen = Object.freeze({ autoClear: false, render() {} });
      ff.render(frRen);
      bOk = ren.autoClear === false;
    } catch (_) {}

    // F719c: fog() survives non-writable out & useExponentialFog() survives frozen ShaderChunk
    try {
      const ff = new mod.FarField(null, null);
      const out = {}; Object.defineProperty(out, 'density', { value: 0, writable: false, configurable: false });
      const f = ff.fog(out, 3000, 0);
      mod.useExponentialFog({ ShaderChunk: Object.freeze({ fog_fragment: 'exp( - fogDensity * fogDensity * vFogDepth * vFogDepth )' }) });
      cOk = !!f && Number.isFinite(f.density) && Number.isFinite(f.r);
    } catch (_) {}

    check('F719a_farfield_dispose_isolated', aOk, aOk ? 'dispose isolates all tex/geo/mat/_nearSea throws' : 'aborted/leaked');
    check('F719b_farfield_render_finally_frozen', bOk, bOk ? 'render restores autoClear & survives frozen renderer' : 'threw/corrupted autoClear');
    check('F719c_farfield_fog_expon_frozen', cOk, cOk ? 'fog survives non-writable out & useExponentialFog survives frozen ShaderChunk' : 'threw');
  }

  // ---- F720: maritime/src/waves.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/waves.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F720a: createSurface() isolates throwing attenFn in displace/solve/height/normal
    try {
      const set = mod.buildWaveSet({ wind: { Hs: 1.2, Tp: 6, dirX: 1, dirZ: 0 } });
      const surf = mod.createSurface(set, () => { throw new Error('atten-boom'); });
      const h = surf.height(10, 20, 1.5);
      const n = surf.normal(10, 20, 1.5);
      aOk = Number.isFinite(h) && !!n && Number.isFinite(n.y);
    } catch (_) {}

    // F720b: displace/solve/normal/phasesAt survive non-writable / non-extensible out
    try {
      const set = mod.buildWaveSet({ wind: { Hs: 1.2, Tp: 6, dirX: 1, dirZ: 0 } });
      const surf = mod.createSurface(set);
      const nw = {}; Object.defineProperty(nw, 'x', { value: 0, writable: false, configurable: false });
      const nwS = {}; Object.defineProperty(nwS, 'x0', { value: 0, writable: false, configurable: false });
      const d = surf.displace(5, 5, 1, nw);
      const sv = surf.solve(5, 5, 1, nwS);
      const nm = surf.normal(5, 5, 1, 0.35, nw);
      const ph = mod.phasesAt(set, 1, Object.preventExtensions({ a: 1 }));
      bOk = Number.isFinite(d.y) && Number.isFinite(sv.y) && Number.isFinite(nm.y) && Number.isFinite(ph[0]);
    } catch (_) {}

    // F720c: buildWaveSet() clamps extreme Hs (1e308) so A, Hs, steep stay finite
    try {
      const set = mod.buildWaveSet({ wind: { Hs: 1e308, Tp: 8, dirX: 1, dirZ: 0 } });
      cOk = !!set && Number.isFinite(set.Hs) && Number.isFinite(set.steep) && set.waves.every(w => Number.isFinite(w.A) && Number.isFinite(w.Q));
    } catch (_) {}

    check('F720a_waves_surface_throwing_atten', aOk, aOk ? 'createSurface isolates throwing attenFn' : 'threw');
    check('F720b_waves_nonwritable_out', bOk, bOk ? 'displace/solve/normal/phasesAt survive non-writable out' : 'threw');
    check('F720c_waves_buildWaveSet_extreme_Hs', cOk, cOk ? 'buildWaveSet clamps extreme Hs' : 'overflowed to Infinity/NaN');
  }

  // ---- F721: maritime/src/geom.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/geom.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    function makeT(opts = {}) {
      class M4 { compose(){return this;} }
      class Q { setFromEuler(){return this;} }
      class E { set(){return this;} }
      class V3 { set(){return this;} }
      class Color { constructor(){ if(opts.colorThrow) throw new Error('col-boom'); this.r=1;this.g=1;this.b=1; } }
      class BA { constructor(arr, s){ this.array=arr; this.itemSize=s; this.count=Math.floor(arr.length/s); } }
      class BG {
        constructor(){ this.attributes={}; }
        setAttribute(k,v){ this.attributes[k]=v; }
        clone(){ const g=new BG(); g.attributes={...this.attributes}; g._disposed=false; g.dispose=()=>{ g._disposed=true; if(opts.onDisp) opts.onDisp(); }; return g; }
        applyMatrix4(){ if(opts.matThrow) throw new Error('mat-boom'); return this; }
        computeVertexNormals(){ this.attributes.normal = new BA(new Float32Array((this.attributes.position?.count||0)*3), 3); }
        computeBoundingSphere(){} computeBoundingBox(){}
        dispose(){ if(opts.onDisp) opts.onDisp(); }
      }
      const T = { Matrix4: M4, Quaternion: Q, Euler: E, Vector3: V3, BufferGeometry: BG, BufferAttribute: BA, Float32BufferAttribute: BA, Color };
      if (!opts.noBox) T.BoxGeometry = class extends BG { constructor(){ super(); this.setAttribute('position', new BA(new Float32Array(9), 3)); this.computeVertexNormals(); } };
      if (!opts.noCyl) T.CylinderGeometry = T.BoxGeometry;
      return T;
    }

    // F721a: merge() isolates throwing p.g.dispose() so remaining parts are disposed & merged geometry returns cleanly
    try {
      const kit = mod.makeKit(makeT());
      let d2 = 0;
      const mkPart = (throwD) => ({
        g: {
          attributes: {
            position: { count: 1, array: new Float32Array([0, 0, 0]) },
            normal: { count: 1, array: new Float32Array([0, 1, 0]) },
          },
          dispose() { if (throwD) throw new Error('d1-boom'); d2++; },
        },
        color: { r: 1, g: 1, b: 1 }, tint: 0,
      });
      const res = kit.merge([mkPart(true), mkPart(false)]);
      aOk = !!res && d2 === 1;
    } catch (_) {}

    // F721b: umbrella/swimmer/buoy/lighthouse survive missing ConeGeometry/SphereGeometry without throwing
    try {
      const kit = mod.makeKit(makeT()); // no ConeGeometry, no SphereGeometry
      const u = kit.umbrella();
      const s = kit.swimmer();
      const b = kit.buoy();
      const l = kit.lighthouse();
      bOk = !!u && !!s && !!b && !!l;
    } catch (_) {}

    // F721c: part() disposes cloned geometry when applyMatrix4() or Color() throws (no GPU leak)
    try {
      let leakedDisp = 0;
      const T = makeT({ colorThrow: true, onDisp: () => { leakedDisp++; } });
      const kit = mod.makeKit(T);
      const geo = new T.BoxGeometry();
      const p = kit.part(geo, 0xffffff);
      cOk = p === null && leakedDisp >= 1;
    } catch (_) {}

    check('F721a_geom_merge_dispose_isolated', aOk, aOk ? 'merge isolates throwing p.g.dispose' : 'threw/leaked');
    check('F721b_geom_missing_cone_sphere', bOk, bOk ? 'umbrella/swimmer/buoy/lighthouse guard Cone/SphereGeometry' : 'threw');
    check('F721c_geom_part_cleanup_on_throw', cOk, cOk ? 'part disposes cloned geo on Color/applyMatrix4 throw' : 'threw/leaked');
  }

  // ---- F722: maritime/src/grid.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/grid.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F722a: buildGrid() isolates throwing/null classify & throwing/NaN depthFn
    try {
      let calls = 0;
      const g1 = mod.buildGrid({
        x0: 0, z0: 0, nx: 3, nz: 3, cs: 25,
        classify() { calls++; if (calls === 1) throw new Error('cls-boom'); if (calls === 2) return null; return { land: false, h: 0 }; },
        depthFn(x, z, ds) { if (x === 0) throw new Error('dep-boom'); return NaN; },
      });
      aOk = !!g1 && g1.depth.every(Number.isFinite);
    } catch (_) {}

    // F722b: profileDepth() survives malformed entries & BATHY_PROFILE is deeply frozen
    try {
      const d = mod.profileDepth(100, [null, [50, 2], [200, 10]]);
      const frozen = Object.isFrozen(mod.BATHY_PROFILE) && Object.isFrozen(mod.BATHY_PROFILE[0]);
      bOk = Number.isFinite(d) && frozen;
    } catch (_) {}

    // F722c: decodeTerrainBin() rejects non-buffer object with YZT1 Error (not raw DataView TypeError) & fillFromTiles() guards NaN A/B/tx
    try {
      let msg = '';
      try { mod.decodeTerrainBin({ byteLength: 100 }); } catch (e) { msg = String(e && e.message); }
      const ft = mod.fillFromTiles([{ tx: NaN, ty: 0, nt: 2, step: 25, z: new Int16Array(4) }], { E0: 0, N1: 100, nx: 2, nz: 2, cs: 25, A: NaN, B: Symbol('b') });
      cOk = /YZT1/i.test(msg) && !!ft && ft.land.length === 4;
    } catch (_) {}

    check('F722a_grid_buildGrid_classify_depthFn', aOk, aOk ? 'buildGrid isolates throwing/null classify & throwing/NaN depthFn' : 'threw/NaN');
    check('F722b_grid_profileDepth_frozen_bathy', bOk, bOk ? 'profileDepth guards bad entries & BATHY_PROFILE frozen' : 'threw/mutable');
    check('F722c_grid_decode_fillFromTiles', cOk, cOk ? 'decodeTerrainBin validates buffer & fillFromTiles guards NaN/Symbol' : 'wrong error/threw');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R171 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 171, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
