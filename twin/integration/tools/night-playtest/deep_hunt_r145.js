#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R145_RESULTS.json');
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
    res.writeHead(200, { 'Content-Type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream' });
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
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh145_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F615: procgen/js/itm.js ----
  {
    const pItm = path.join(TWIN, 'procgen/js/itm.js');
    const src = fs.readFileSync(pItm, 'utf8');
    delete require.cache[require.resolve(pItm)];
    const api = require(pItm);
    let aOk = false, bOk = false, cOk = false;

    aOk = Object.isFrozen(api) && Object.isFrozen(api.ITM);
    check('F615a_procgen_itm_api_frozen', aOk, `aOk=${aOk}`);

    try {
      const frozenRoot = Object.freeze({});
      vm.runInNewContext(src, { self: frozenRoot, Math, Number, Object, Array });
      const frozenMod = Object.freeze({ exports: Object.freeze({}) });
      vm.runInNewContext(src, { module: frozenMod, Math, Number, Object, Array });
      bOk = true;
    } catch (_) {}
    check('F615b_procgen_itm_frozen_root_and_frozen_module_safe', bOk, `bOk=${bOk}`);

    try {
      const gt = {};
      vm.runInNewContext("'use strict';\n" + src, { globalThis: gt, Math, Number, Object, Array });
      cOk = !!gt.ESH_ITM && Object.isFrozen(gt.ESH_ITM) && typeof gt.ESH_ITM.wgs84ToITM === 'function';
    } catch (_) {}
    check('F615c_procgen_itm_globalThis_fallback_when_no_self_or_module', cOk, `cOk=${cOk}`);
  }

  // ---- F616: integration/world/adapters/63-livestreet.data.js ----
  {
    const pData = path.join(WORLD, 'adapters/63-livestreet.data.js');
    const src = fs.readFileSync(pData, 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      vm.runInNewContext(src, { window: Object.freeze({}), Object });
      aOk = true;
    } catch (_) {}
    check('F616a_livestreet_data_frozen_window_safe', aOk, `aOk=${aOk}`);

    try {
      vm.runInNewContext(src, { module: Object.freeze({ exports: Object.freeze({}) }), Object });
      bOk = true;
    } catch (_) {}
    check('F616b_livestreet_data_frozen_module_safe', bOk, `bOk=${bOk}`);

    try {
      const hasWeakSet = /new\s+WeakSet\s*\(\s*\)/.test(src);
      delete require.cache[require.resolve(pData)];
      const data = require(pData);
      cOk = hasWeakSet && Object.isFrozen(data.buildings.w543568902.replace[0]) && Object.isFrozen(data.trees[0]) && Object.isFrozen(data.typology.block);
    } catch (_) {}
    check('F616c_livestreet_data_weakset_deepFreeze_and_nested_frozen', cOk, `cOk=${cOk}`);
  }

  // ---- F617: maritime/demo.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'maritime/demo.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    aOk = !/\$\('labels'\)\.innerHTML\s*=/.test(src) && /textContent/.test(src.slice(src.indexOf('function hud('), src.indexOf('let last =')));
    check('F617a_maritime_demo_no_xss_innerHTML_in_hud_labels', aOk, `aOk=${aOk}`);

    const bIdxSlice = src.slice(src.indexOf('function buildingIndex('), src.indexOf('const camPos ='));
    const initSlice = src.slice(src.indexOf('async function init('), src.indexOf('function toggleAIS('));
    bOk = /lights\.length\s*>=\s*2/.test(initSlice) &&
      /Array\.isArray\s*\(\s*v\.b\s*\)/.test(bIdxSlice) &&
      /Array\.isArray\s*\(\s*b\.r\s*\)/.test(bIdxSlice);
    check('F617b_maritime_demo_guards_missing_lights_and_empty_building_rings', bOk, `bOk=${bOk}`);

    cOk = /window\.MAR\s*=/.test(src) && /cancelAnimationFrame/.test(src) && /removeEventListener\s*\(\s*'resize'/.test(src) && /typeof DecompressionStream/.test(src);
    check('F617c_maritime_demo_exposes_idempotent_MAR_dispose_and_decomp_guard', cOk, `cOk=${cOk}`);
  }

  // ---- F618: aviation/demo.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'aviation/demo.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    aOk = /Number\.isFinite\s*\(\s*_rawQ\s*\)/.test(src) && /Number\.isFinite\s*\(\s*_seaAlt\s*\)/.test(src);
    check('F618a_aviation_demo_finite_quality_and_seaAlt_query_params', aOk, `aOk=${aOk}`);

    bOk = !/\$\('scn'\)\.innerHTML\s*=/.test(src) && /createElement\s*\(\s*'button'\s*\)/.test(src) &&
      /const\s+loadEl\s*=\s*\$\('load'\)/.test(src);
    check('F618b_aviation_demo_no_raw_scn_innerHTML_and_null_dom_guards', bOk, `bOk=${bOk}`);

    const dispSlice = src.slice(src.indexOf('dispose()'));
    cOk = /Array\.isArray\s*\(\s*W\.manifest\s*&&\s*W\.manifest\.bbox_itm\s*\)/.test(src) &&
      /if\s*\(\s*disposed\s*\)\s*return/.test(dispSlice);
    check('F618c_aviation_demo_manifest_bbox_guard_and_idempotent_dispose', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 145, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R145 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
