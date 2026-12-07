#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const PREVIEW = path.join(TWIN, 'preview/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R131_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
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
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(p).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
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
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => ({
      faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0,
      hasPhys: !!window.ESH27Physics && Object.isFrozen(window.ESH27Physics),
      hasKotel: !!window.YZKotel && Object.isFrozen(window.YZKotel.core),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh131_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0 && ok.hasPhys && ok.hasKotel,
      JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F559: mods/atmosphere/esh27-atmosphere.mjs (x2 preview) ----
  {
    const p = path.join(WORLD, 'mods/atmosphere/esh27-atmosphere.mjs');
    const pp = path.join(PREVIEW, 'mods/atmosphere/esh27-atmosphere.mjs');
    const src = fs.readFileSync(p, 'utf8');
    const mod = await import(pathToFileURL(p).href + '?t=' + Date.now());

    // F559a: O(1) sunTimes (no while-loop DoS) & OOM caps on starField / buildLUT / buildCube
    let capsOk = false;
    try {
      const noWhile = !/while\s*\(\s*tn\s*-\s*t/.test(src);
      const t0 = Date.now();
      const st = noWhile ? mod.sunTimes(2026, 6, 21, 31.8, 1e12) : null;
      const dt = Date.now() - t0;
      const sf = mod.starField(25000);
      const lut = mod.buildLUT(70);
      const cube = mod.buildCube(70);
      capsOk = noWhile && dt < 200 && !!st && Array.isArray(sf) && sf.length <= 20100 && lut instanceof Uint8Array && lut.length <= 65 * 65 * 65 * 4 && typeof cube === 'string' && cube.includes('LUT_3D_SIZE 65');
    } catch (_) { capsOk = false; }
    check('F559a_atmo_o1_suntimes_and_oom_caps', capsOk, `capsOk=${capsOk}`);

    // F559b: null & Symbol input guards on computeLook, adaptationLux, openMeteoAQUrl, pregradeAlbedo, bvToRgb, buildingAlbedo, lampTypeForStreet, patchMaterial, createAtmosphere
    let symNullOk = false;
    try {
      const l = mod.computeLook(null);
      const a = mod.adaptationLux(null);
      const u = mod.openMeteoAQUrl(null);
      const pg = mod.pregradeAlbedo(null);
      const bv = mod.bvToRgb(Symbol('x'));
      const ba = mod.buildingAlbedo(Symbol('x'), Symbol('t'), Symbol('h'));
      const lt = mod.lampTypeForStreet(Symbol('s'));
      const pm = mod.patchMaterial(null, {});
      const ca = mod.createAtmosphere(null);
      symNullOk = !!l && Number.isFinite(a) && typeof u === 'string' && Array.isArray(pg) && Array.isArray(bv) && !!ba && (lt === 'led' || lt === 'sodium') && pm === null && ca === null;
    } catch (_) { symNullOk = false; }
    check('F559b_atmo_null_and_symbol_guards', symNullOk, `symNullOk=${symNullOk}`);

    // F559c: constants frozen + preview byte parity
    const frozen = Object.isFrozen(mod.ASHDOD) && Object.isFrozen(mod.AQ_PRESETS) && Object.isFrozen(mod.AQ_PRESETS.clean)
      && Object.isFrozen(mod.PALETTE) && Object.isFrozen(mod.FIELD_NIGHT) && Object.isFrozen(mod.LAMP_TYPES)
      && Object.isFrozen(mod.TIERS) && Object.isFrozen(mod.BRIGHT_STARS) && Object.isFrozen(mod.EXPOSURE);
    const parity = fs.existsSync(pp) && fs.readFileSync(pp, 'utf8') === src;
    check('F559c_atmo_constants_frozen_and_preview_parity', frozen && parity, `frozen=${frozen} parity=${parity}`);
  }

  // ---- F560: mods/physics/esh27-physics.js (x2 preview) ----
  {
    const p = path.join(WORLD, 'mods/physics/esh27-physics.js');
    const pp = path.join(PREVIEW, 'mods/physics/esh27-physics.js');
    const src = fs.readFileSync(p, 'utf8');

    // F560a: rebuilt with latest physics/src hardening (PRESETS frozen, createStepper DoS cap <=2000, sunTimes extreme year)
    let rebuiltOk = false;
    try {
      const ctx = { Object, Math, Number, Date, Intl, Array, Float32Array, Float64Array, String, Boolean, isFinite, isNaN, console };
      ctx.window = ctx; ctx.globalThis = ctx;
      vm.runInNewContext(src, ctx);
      const P = ctx.ESH27Physics;
      const dr = P.createDrone(null);
      const stp = P.createStepper(dr);
      stp.advance(1e9);
      const st = P.sunTimes(1e9, 6, 21, 31.8, 34.65);
      rebuiltOk = !!P && Object.isFrozen(P.PRESETS) && Object.isFrozen(P.PRESETS.quad450) && stp.steps <= 2000 && !!st && st.solarNoon instanceof Date;
    } catch (_) { rebuiltOk = false; }
    check('F560a_physics_bundle_rebuilt_with_src_hardening', rebuiltOk, `rebuiltOk=${rebuiltOk}`);

    // F560b: ESH27Physics export frozen & survives frozen global G
    let frzOk = false;
    try {
      const frzG = Object.freeze({});
      const modObj = { exports: {} };
      vm.runInNewContext(src, { window: frzG, globalThis: frzG, module: modObj, exports: modObj.exports, Object, Math, Number, Date, Intl, Array, Float32Array, Float64Array, String, Boolean, isFinite, isNaN, console });
      frzOk = !!modObj.exports && Object.isFrozen(modObj.exports) && typeof modObj.exports.sunPosition === 'function';
    } catch (_) { frzOk = false; }
    check('F560b_physics_bundle_frozen_export_and_global_safe', frzOk, `frzOk=${frzOk}`);

    // F560c: preview parity + Symbol/null safety
    let symParityOk = false;
    try {
      const modObj = { exports: {} };
      vm.runInNewContext(src, { window: {}, globalThis: {}, module: modObj, exports: modObj.exports, Object, Math, Number, Date, Intl, Array, Float32Array, Float64Array, String, Boolean, isFinite, isNaN, console });
      const P = modObj.exports;
      const sp = P.sunPosition(null, Symbol('x'), NaN);
      const dr = P.createDrone(null);
      const sh = P.shadowFromSun(null);
      const parity = fs.existsSync(pp) && fs.readFileSync(pp, 'utf8') === src;
      symParityOk = parity && !!sp && Number.isFinite(sp.elevation) && !!dr && (sh === null || typeof sh === 'object');
    } catch (_) { symParityOk = false; }
    check('F560c_physics_bundle_preview_parity_and_symbol_safe', symParityOk, `symParityOk=${symParityOk}`);
  }

  // ---- F561: adapters/jlm/01-kotel.js ----
  {
    const p = path.join(WORLD, 'adapters/jlm/01-kotel.js');
    const src = fs.readFileSync(p, 'utf8');
    delete require.cache[require.resolve(p)];
    const core = require(p);

    // F561a: core/FACTS/ANCHOR/SPLIT deep frozen + Symbol-safe math
    let coreOk = false;
    try {
      const frozen = Object.isFrozen(core) && Object.isFrozen(core.FACTS) && Object.isFrozen(core.FACTS[0])
        && Object.isFrozen(core.ANCHOR) && Object.isFrozen(core.SPLIT);
      const r = core.rng(Symbol('x'));
      const b = core.buried(Symbol('x'));
      const c = core.courses(Symbol('x'));
      const bl = core.blocks(Symbol('k'), Symbol('p'), null);
      const al = core.along([{ p: [0, 0], q: [0, -10], L: 10, s0: 0, nx: -1, nz: 0 }], Symbol('s'));
      coreOk = frozen && typeof r === 'function' && Number.isFinite(r()) && b === 0 && Array.isArray(c) && c.length === 28 && Array.isArray(bl) && !!al;
    } catch (_) { coreOk = false; }
    check('F561a_kotel_core_frozen_and_symbol_safe', coreOk, `coreOk=${coreOk}`);

    // F561b: browser boot survives frozen root & throwing location + descriptor frozen
    let bootOk = false;
    try {
      let reg = null;
      const badLoc = { get search() { throw new Error('loc_boom'); } };
      const frzRoot = Object.freeze({
        YZW: { register(d) { reg = d; } },
        document: {},
        THREE: {},
        location: badLoc
      });
      vm.runInNewContext(src, { window: frzRoot, globalThis: frzRoot, Object, Number, Math, Array, String, Set, console, isFinite });
      bootOk = !!reg && Object.isFrozen(reg);
    } catch (_) { bootOk = false; }
    check('F561b_kotel_frozen_root_and_location_safe', bootOk, `bootOk=${bootOk}`);

    // F561c: dispose isolates throwing geometry/material/parent.remove
    let dispOk = false;
    try {
      let reg = null, matDisposed = false;
      const root = {
        YZW: { register(d) { reg = d; } },
        document: { createElement() { return { getContext() { return null; } }; } },
        THREE: {
          Group: class { constructor() { this.children = []; } add(o) { this.children.push(o); } traverse(fn) { fn(this); for (const c of this.children) fn(c); } },
          DataTexture: class {},
          MeshStandardMaterial: class { dispose() { matDisposed = true; } },
          BufferGeometry: class { setAttribute() {} setIndex() {} addGroup() {} computeVertexNormals() {} dispose() { throw new Error('geo_boom'); } },
          Float32BufferAttribute: class {},
          Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } },
          Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
          ShapeUtils: { triangulateShape() { return [[0, 1, 2]]; } },
          DoubleSide: 2
        },
        location: { search: '' }
      };
      vm.runInNewContext(src, { window: root, globalThis: root, document: root.document, Object, Number, Math, Array, String, Set, Uint8Array, console, isFinite });
      const b = { id: 'w817206833', n: 4, p: [0, 0, 10, 0, 10, -20, 0, -20], base: 700, top: 718.6 };
      const world = {
        scene: { add(g) { g.parent = { remove() { throw new Error('rm_boom'); } }; }, remove() { throw new Error('sc_rm_boom'); } },
        coords: { wgs84ToItm() { return { E: 172000, N: 631000 }; } },
        G27: { W: { toScene() { return { x: 5, z: -10 }; }, buildingAt() { return b; }, H() { return 700; } } }
      };
      reg.init(world);
      const built = root.YZKotel.rebuild();
      reg.dispose();
      dispOk = built === true && matDisposed && root.YZKotel.state.group === null && root.YZKotel.state.built === false;
    } catch (_) { dispOk = false; }
    check('F561c_kotel_dispose_isolates_gpu_and_remove_throws', dispOk, `dispOk=${dispOk}`);
  }

  // ---- F562: scan/measure.js + scan/measure-site.js ----
  {
    const p1 = path.join(TWIN, 'scan/measure.js');
    const p2 = path.join(TWIN, 'scan/measure-site.js');
    const s1 = fs.readFileSync(p1, 'utf8');
    const s2 = fs.readFileSync(p2, 'utf8');

    // F562a: headless load & missing DOM elements + frozen window export safety
    let headOk = false;
    try {
      const w1 = {}, w2 = {};
      vm.runInNewContext(s1, { window: w1, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      vm.runInNewContext(s2, { window: w2, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      const frzW = Object.freeze({});
      vm.runInNewContext(s1, { window: frzW, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      vm.runInNewContext(s2, { window: frzW, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      headOk = !!w1.__esh27measure && Object.isFrozen(w1.__esh27measure) && !!w2.__esh27measure && Object.isFrozen(w2.__esh27measure);
    } catch (_) { headOk = false; }
    check('F562a_measure_headless_and_frozen_window_safe', headOk, `headOk=${headOk}`);

    // F562b: Symbol coordinates in homog/apply/computePlane/computeHeight
    let symOk = false;
    try {
      const w1 = {}, w2 = {};
      vm.runInNewContext(s1, { window: w1, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      vm.runInNewContext(s2, { window: w2, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      for (const api of [w1.__esh27measure, w2.__esh27measure]) {
        const h = api.homog([[Symbol('x'), 0], [1, 0], [1, 1], [0, 1]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        const a = api.apply([1, 0, 0, 0, 1, 0, 0, 0, 1], [Symbol('x'), 1]);
        api.M.pts = [[Symbol('x'), 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5], [0.2, 0.2]];
        const cp = api.computePlane();
        const ch = api.computeHeight();
        if (h !== null || a !== null || cp !== null || ch !== null) throw new Error('unexpected non-null');
      }
      symOk = true;
    } catch (_) { symOk = false; }
    check('F562b_measure_symbol_inputs_safe', symOk, `symOk=${symOk}`);

    // F562c: computePlane caps excessive measurement points (DoS guard)
    let capOk = false;
    try {
      const fakeDom = {
        getElementById(id) {
          if (id === 'mW' || id === 'mH') return { value: '30' };
          if (id === 'mWs' || id === 'mHs') return { value: '0.2' };
          if (id === 'mSigTap') return { value: '2' };
          if (id === 'mCv') return { clientWidth: 400 };
          return null;
        },
        createElement() { return { style: {}, addEventListener() {} }; },
        querySelector() { return null; },
        head: { appendChild() {} }
      };
      const w1 = {}, w2 = {};
      vm.runInNewContext(s1, { window: w1, document: fakeDom, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      vm.runInNewContext(s2, { window: w2, document: fakeDom, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
      const pts = [[0, 0], [100, 0], [100, 100], [0, 100]];
      for (let i = 0; i < 60; i++) pts.push([10 + i, 10 + i]);
      const t0 = Date.now();
      w1.__esh27measure.M.iw = 400; w1.__esh27measure.M.ih = 400; w1.__esh27measure.M.pts = pts.slice();
      const r1 = w1.__esh27measure.computePlane();
      w2.__esh27measure.M.iw = 400; w2.__esh27measure.M.ih = 400; w2.__esh27measure.M.pts = pts.slice();
      const r2 = w2.__esh27measure.computePlane();
      const dt = Date.now() - t0;
      capOk = !!r1 && !!r2 && r1.n <= 12 && r2.n <= 12 && dt < 20000;
    } catch (_) { capOk = false; }
    check('F562c_measure_computePlane_dos_cap', capOk, `capOk=${capOk}`);
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R131 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
