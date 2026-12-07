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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R140_RESULTS.json');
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
    await page.screenshot({ path: path.join(SHOTS, 'dh140_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F595: mods/plugins/buildings/dept/facades.js (x2 preview) ----
  {
    const p1 = path.join(WORLD, 'mods/plugins/buildings/dept/facades.js');
    const p2 = path.join(PREVIEW, 'mods/plugins/buildings/dept/facades.js');
    const ty = require(path.join(WORLD, 'mods/plugins/buildings/dept/typology.js'));
    const lm = require(path.join(WORLD, 'mods/plugins/buildings/dept/landmarks.js'));
    const s1 = fs.readFileSync(p1, 'utf8'), s2 = fs.readFileSync(p2, 'utf8');

    let aOk = false;
    try {
      const frz = Object.freeze({ ESHBuildings: Object.freeze({ typology: ty, landmarks: lm }) });
      vm.runInNewContext(s1, { self: frz, Object, Math, Array, Set, Map, Number, String, isFinite, JSON, Float32Array, Int16Array, Uint8Array, console });
      const r = { ESHBuildings: { typology: ty, landmarks: lm } };
      vm.runInNewContext(s1, { self: r, Object, Math, Array, Set, Map, Number, String, isFinite, JSON, Float32Array, Int16Array, Uint8Array, console });
      aOk = !!r.ESHBuildings.facades && Object.isFrozen(r.ESHBuildings.facades) && r.ESHBuildings.facades.attach(null, null) === null;
    } catch (_) {}
    check('F595a_dept_facades_frozen_root_export_and_null_attach', aOk, `aOk=${aOk}`);

    let bOk = false;
    try {
      const r = { ESHBuildings: { typology: ty, landmarks: lm } };
      vm.runInNewContext(s1, { self: r, Object, Math, Array, Set, Map, Number, String, isFinite, JSON, Float32Array, Int16Array, Uint8Array, console });
      const F = r.ESHBuildings.facades;
      const fh = F.fixHeight(null, 0, Symbol('h'));
      const dm = F.decorateMesh(null, null);
      const rp = F.roofProps(null, 0, null);
      const kg = F.kitGeometry(null, 'solar');
      bOk = fh === undefined && dm === null && rp === null && kg === null;
    } catch (_) {}
    check('F595b_dept_facades_null_and_symbol_guards', bOk, `bOk=${bOk}`);

    const hasHaerezMat = s1.includes('matId < 4.5') && s1.includes('matId < 5.5') && s1.includes('matId < 6.5');
    let cSafe = false;
    try {
      const r = { ESHBuildings: { typology: ty, landmarks: lm } };
      vm.runInNewContext(s1, { self: r, Object, Math, Array, Set, Map, Number, String, isFinite, JSON, Float32Array, Int16Array, Uint8Array, console });
      const F = r.ESHBuildings.facades;
      cSafe = F.createFacadeMaterial(null) === null && F.standaloneGeometry(null, null) === null;
    } catch (_) {}
    check('F595c_dept_facades_preview_parity_and_haerez_mats', s1 === s2 && hasHaerezMat && cSafe, `eq=${s1 === s2} haerez=${hasHaerezMat} cSafe=${cSafe}`);
  }

  // ---- F596: scan/worker.js ----
  {
    const mod = (await import(pathToFileURL(path.join(TWIN, 'scan/worker.js')).href + '?t=' + Date.now())).default;
    let aOk = false, bOk = false, cOk = false;
    try {
      let abCalled = false;
      const fakeReq = {
        url: 'https://scan.esh27.com/api/upload?session=s1&name=a.jpg',
        method: 'POST',
        headers: new Headers({ 'X-Key': 'K1234567890123456', 'Content-Length': '999999999' }),
        arrayBuffer: async () => { abCalled = true; return new ArrayBuffer(2000); }
      };
      const res = await mod.fetch(fakeReq, { SCAN_KEY: 'K1234567890123456' });
      aOk = res.status === 413 && !abCalled;
    } catch (_) {}
    check('F596a_scan_worker_prechecks_content_length', aOk, `aOk=${aOk}`);

    try {
      const r1 = await mod.fetch(new Request('https://scan.esh27.com/api/list', { method: 'POST', headers: { 'X-Key': 'K1234567890123456' } }), { SCAN_KEY: 'K1234567890123456' });
      const r2 = await mod.fetch(new Request('https://scan.esh27.com/api/ping', { method: 'DELETE' }), { SCAN_KEY: 'K1234567890123456' });
      bOk = r1.status === 405 && r2.status === 405;
    } catch (_) {}
    check('F596b_scan_worker_enforces_get_head_methods', bOk, `bOk=${bOk}`);

    try {
      const r = await mod.fetch(new Request('https://scan.esh27.com/api/ping', { method: 'GET' }), { SCAN_KEY: 'K1234567890123456' });
      cOk = r.status === 200 && (r.headers.get('cache-control') || '').includes('no-store') && r.headers.get('x-content-type-options') === 'nosniff';
    } catch (_) {}
    check('F596c_scan_worker_api_security_headers', cOk, `cOk=${cOk}`);
  }

  // ---- F597: scan/worker_v3.js ----
  {
    const mod = (await import(pathToFileURL(path.join(TWIN, 'scan/worker_v3.js')).href + '?t=' + Date.now())).default;
    let aOk = false, bOk = false, cOk = false;
    try {
      const r1 = await mod.fetch(null, {});
      const r2 = await mod.fetch({ url: 'not-a-url', method: 'GET', headers: new Headers() }, {});
      aOk = r1.status === 400 && r2.status === 400;
    } catch (_) {}
    check('F597a_scan_worker_v3_null_and_bad_req_400', aOk, `aOk=${aOk}`);

    try {
      const r1 = await mod.fetch(new Request('https://scan.esh27.com/api/health', { method: 'POST' }), {});
      const r2 = await mod.fetch(new Request('https://scan.esh27.com/api/health', { method: 'GET' }), {});
      const j = await r2.json();
      bOk = r1.status === 405 && r2.status === 200 && j.ok === true;
    } catch (_) {}
    check('F597b_scan_worker_v3_health_method_enforcement', bOk, `bOk=${bOk}`);

    try {
      const src = fs.readFileSync(path.join(TWIN, 'scan/worker_v3.js'), 'utf8');
      const noLeak = !/error:\s*String\(err\)/.test(src);
      const hasFrz = /Object\.freeze/.test(src);
      cOk = noLeak && hasFrz;
    } catch (_) {}
    check('F597c_scan_worker_v3_frozen_consts_and_no_err_leak', cOk, `cOk=${cOk}`);
  }

  // ---- F598: servers/esh27-scan-export/worker.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-scan-export/worker.js')).href + '?t=' + Date.now());
    let aOk = false, bOk = false, cOk = false;
    try {
      const r1 = await mod.default.fetch(null, {});
      const r2 = await mod.default.fetch(new Request('https://export.esh27.com/health', { method: 'POST' }), {});
      aOk = r1.status === 400 && r2.status === 405;
    } catch (_) {}
    check('F598a_scan_export_null_req_400_and_health_405', aOk, `aOk=${aOk}`);

    try {
      const s = await mod.sessionOfToken('a'.repeat(32), Symbol('tok'), 1700000000);
      bOk = s === null;
    } catch (_) {}
    check('F598b_scan_export_symbol_token_safe', bOk, `bOk=${bOk}`);

    try {
      const fakeDb = {
        prepare() {
          return {
            bind() { return this; },
            first: async () => ({ content_type: 'image/jpeg', byte_size: 60 * 1024 * 1024, image_blob: new Uint8Array(51 * 1024 * 1024) })
          };
        }
      };
      const key = 'E'.repeat(40);
      const r = await mod.default.fetch(new Request('https://export.esh27.com/frame?session=s1&name=a.jpg', { headers: { 'X-Key': key } }), { EXPORT_KEY: key, DB: fakeDb });
      cOk = r.status === 500;
    } catch (_) {}
    check('F598c_scan_export_image_blob_max_size_cap', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R140 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
