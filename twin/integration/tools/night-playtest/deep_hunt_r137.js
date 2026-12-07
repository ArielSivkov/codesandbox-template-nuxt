#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const LAB = path.join(WORLD, 'adapters/lab');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R137_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');
const { makeTHREE } = require('../lab-fake-three');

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

function loadLab(file, THREE, win, doc) {
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');
  const defs = [];
  const YZW = { register(d) { defs.push(d); } };
  vm.runInNewContext(src, { THREE, YZW, window: win, document: doc, Uint8Array, console, Object, Math, Array, Set, Number, String, isFinite });
  return defs[0];
}

function testLabAdapter(tag, file, withDocThrow) {
  let aOk = false;
  try {
    const d1 = loadLab(file, {}, {}, undefined);
    d1.init({ scene: { add() {} } });
    const badWin = { get YZW_placeITM() { throw new Error('win_boom'); } };
    const created = [];
    const T = makeTHREE(created);
    const d2 = loadLab(file, T, badWin, withDocThrow ? { createElement() { throw new Error('dom_boom'); } } : undefined);
    const scene = new T.Group();
    const { init, dispose } = d2;
    init({ scene });
    init({ scene });
    dispose({ scene });
    // Also verify init(null) + dispose() never leaks GPU resources
    const cr3 = [];
    const T3 = makeTHREE(cr3);
    const d3 = loadLab(file, T3, {}, undefined);
    d3.init(null);
    d3.dispose();
    aOk = scene.children.length === 0 && created.length > 0 && created.every(c => c.obj.disposed) && cr3.every(c => c.obj.disposed);
  } catch (_) { aOk = false; }
  check(`${tag}a_partial_three_unbound_init_and_null_world`, aOk, `aOk=${aOk}`);

  let bOk = false;
  try {
    const created = [];
    const T = makeTHREE(created);
    const d = loadLab(file, T, { YZW_placeITM() { throw new Error('place_boom'); } }, undefined);
    const scene = new T.Group();
    d.init({ scene });
    d.dispose({ scene });
    bOk = created.length > 0 && created.every(c => c.obj.disposed) && scene.children.length === 0;
  } catch (_) { bOk = false; }
  check(`${tag}b_placement_throw_frees_gpu`, bOk, `bOk=${bOk}`);

  let cOk = false;
  try {
    const created = [];
    const T = makeTHREE(created);
    const d = loadLab(file, T, {}, undefined);
    const scene = new T.Group();
    d.init({ scene });
    const grp = scene.children[0];
    grp.userData = Object.freeze({});
    grp.parent = { remove() { throw new Error('rm_boom'); } };
    let geoHit = false;
    for (const c of created) {
      if (c.name.includes('Geometry') && !geoHit) {
        geoHit = true;
        c.obj.dispose = () => { throw new Error('geo_boom'); };
      }
    }
    d.dispose({ scene });
    d.dispose({ scene });
    const mats = created.filter(c => c.name.includes('Material'));
    cOk = mats.length > 0 && mats.every(c => c.obj.disposed);
  } catch (_) { cOk = false; }
  check(`${tag}c_dispose_isolated_against_throws_and_frozen_userdata`, cOk, `cOk=${cOk}`);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh137_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  testLabAdapter('F583_jonah_plaque', '79-jonah-plaque.js', true);
  testLabAdapter('F584_home_playground', '80-home-playground.js', false);
  testLabAdapter('F585_lido_railing', '81-lido-railing.js', false);
  testLabAdapter('F586_haerez_bins', '84-haerez-bins.js', false);
  await runLive();
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R137 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
