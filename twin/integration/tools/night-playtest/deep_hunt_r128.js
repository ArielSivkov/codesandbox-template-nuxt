#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const WORLD = path.join(ROOT, 'twin/integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R128_RESULTS.json');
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
      hasPhys2: !!window.ESHPhys2CoreFixes,
      hasCoal: !!window.YZW_DrawCallCoalescer,
      hasSeaLod: !!window.ESHSeaLodGovernor,
      hasSkirts: !!window.TwinCarmelJudeaSkirts,
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh128_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0 && ok.hasPhys2 && ok.hasCoal && ok.hasSeaLod && ok.hasSkirts,
      JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F547: adapters/12-phys2-core-fixes.js ----
  {
    const p = path.join(WORLD, 'adapters/12-phys2-core-fixes.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    check('F547a_phys2_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F547b: applyAllFixesToWorld & restore survive frozen world/game
    let frzWorldOk = false;
    try {
      const frzW = Object.freeze({ game: Object.freeze({}) });
      const h = mod.applyAllFixesToWorld(frzW);
      if (h && typeof h.restore === 'function') h.restore();
      frzWorldOk = true;
    } catch (_) { frzWorldOk = false; }
    check('F547b_phys2_frozen_world_safe', frzWorldOk, `frzWorldOk=${frzWorldOk}`);

    // F547c: isWaterLocation / ensureAboveSeaFloor / stepFootVerticalSubstep isolate throwing env callbacks
    let envThrowOk = false;
    try {
      const badEnv = {
        isWaterAt() { throw new Error('water_boom'); },
        getGroundY() { throw new Error('ground_boom'); }
      };
      const w = mod.isWaterLocation(0, 0, -3, badEnv);
      const st = mod.ensureAboveSeaFloor({ x: 0, y: -5, z: 0, vy: -2 }, badEnv);
      mod.stepFootVerticalSubstep(st, 0.016, badEnv);
      envThrowOk = w === true && Number.isFinite(st.y) && st.y >= 0;
    } catch (_) { envThrowOk = false; }
    check('F547c_phys2_env_callbacks_isolated', envThrowOk, `envThrowOk=${envThrowOk}`);
  }

  // ---- F548: adapters/14-drawcall-coalescer-120gate.js ----
  {
    const p = path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src14 = fs.readFileSync(p, 'utf8');

    const frozen = Object.isFrozen(mod) && Object.isFrozen(mod.ADAPTER_SPEC)
      && /DYNAMIC_OR_SHADER_PATTERNS\s*=\s*Object\.freeze\(/.test(src14);
    check('F548a_coalescer_exports_frozen', frozen, `frozen=${frozen}`);

    // F548b: canUseVertexColorBucket & getMaterialSignature survive Symbol opacity/type/side
    let symMatOk = false;
    try {
      const badMat = { transparent: true, opacity: Symbol('op'), type: Symbol('t'), side: Symbol('s'), color: { r: 1, g: 1, b: 1 } };
      const b = mod.canUseVertexColorBucket(badMat);
      const s = mod.getMaterialSignature(badMat);
      symMatOk = typeof b === 'boolean' && typeof s === 'string' && s.length > 0;
    } catch (_) { symMatOk = false; }
    check('F548b_coalescer_material_symbol_safe', symMatOk, `symMatOk=${symMatOk}`);

    // F548c: installRendererAutoCoalesceHook & dispose survive frozen prototype
    let frzProtoOk = false;
    try {
      const fakeTHREE = { WebGLRenderer: { prototype: Object.freeze({ render() {} }) } };
      mod.installRendererAutoCoalesceHook(fakeTHREE);
      mod.ADAPTER_SPEC.dispose();
      frzProtoOk = true;
    } catch (_) { frzProtoOk = false; }
    check('F548c_coalescer_frozen_prototype_safe', frzProtoOk, `frzProtoOk=${frzProtoOk}`);
  }

  // ---- F549: adapters/15-sea-lod-governor.js ----
  {
    const p = path.join(WORLD, 'adapters/15-sea-lod-governor.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    check('F549a_sea_lod_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F549b: attachGovernorToWorld & dispose survive frozen world
    let frzWorldOk = false;
    try {
      const frzW = Object.freeze({ qualityTier: 'low' });
      const ctrl = mod.attachGovernorToWorld(frzW);
      ctrl.dispose();
      frzWorldOk = true;
    } catch (_) { frzWorldOk = false; }
    check('F549b_sea_lod_frozen_world_safe', frzWorldOk, `frzWorldOk=${frzWorldOk}`);

    // F549c: computeBoundingSphereSafe survives Symbol length without TypeError
    let symLenOk = false;
    try {
      const bs = mod.computeBoundingSphereSafe({ length: Symbol('len') });
      symLenOk = bs && bs.radius === 0 && bs.hasNaN === false;
    } catch (_) { symLenOk = false; }
    check('F549c_sea_lod_bounding_sphere_symbol_safe', symLenOk, `symLenOk=${symLenOk}`);
  }

  // ---- F550: adapters/18-carmel-judea-terrain-skirts.js ----
  {
    const p = path.join(WORLD, 'adapters/18-carmel-judea-terrain-skirts.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src18 = fs.readFileSync(p, 'utf8');

    check('F550a_skirts_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F550b: assertFinite formats Symbol cleanly (throws TypeError with 'Invalid non-finite', NOT 'Cannot convert a Symbol')
    let symAssertOk = false;
    try {
      mod.normalizeFootprintCCW([[Symbol('e'), 0], [10, 0], [0, 10]]);
    } catch (e) {
      symAssertOk = e instanceof TypeError && /Invalid non-finite/.test(String(e.message));
    }
    check('F550b_skirts_assert_finite_symbol_message', symAssertOk, `symAssertOk=${symAssertOk}`);

    // F550c: browser UMD register init/dispose survive frozen root & frozen world
    let frzUmdOk = false;
    try {
      let regSpec = null;
      const frzRoot = Object.freeze({ YZW: { register(s) { regSpec = s; } } });
      vm.runInNewContext(src18, { globalThis: frzRoot, Object, Number, Math, Array, Float32Array, Float64Array, Uint16Array, Uint32Array, Error, TypeError, RangeError });
      const frzW = Object.freeze({});
      if (regSpec) { regSpec.init(frzW); regSpec.dispose(frzW); }
      frzUmdOk = !!regSpec;
    } catch (_) { frzUmdOk = false; }
    check('F550c_skirts_umd_frozen_root_and_world_safe', frzUmdOk, `frzUmdOk=${frzUmdOk}`);
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R128 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
