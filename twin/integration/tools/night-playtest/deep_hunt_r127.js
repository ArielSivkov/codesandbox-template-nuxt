#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const WORLD = path.join(ROOT, 'twin/integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R127_RESULTS.json');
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
      hasOrch: !!window.TwinSpacexA27Orchestrator,
      hasLido: !!window.YZW_LidoFix,
      hasVer: !!window.YZW_VersionHUD,
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh127_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0 && ok.hasOrch && ok.hasLido && ok.hasVer,
      JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F543: adapters/80-spacex-a27-world-orchestrator.js ----
  {
    const p = path.join(WORLD, 'adapters/80-spacex-a27-world-orchestrator.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src80 = fs.readFileSync(p, 'utf8');

    // F543a: exports & ADAPTER_SPEC & scenario maps frozen
    const frozen = Object.isFrozen(mod) && Object.isFrozen(mod.ADAPTER_SPEC)
      && /VALID_SCENARIOS\s*=\s*Object\.freeze\(/.test(src80)
      && /SCENARIO_TO_MESH\s*=\s*Object\.freeze\(/.test(src80);
    check('F543a_orchestrator_exports_and_maps_frozen', frozen, `frozen=${frozen}`);

    // F543b: computeLiveSnapshot survives Symbol in globalThis.ESHBinaBonah fields
    let symSnapOk = false;
    const prevBina = globalThis.ESHBinaBonah;
    try {
      globalThis.ESHBinaBonah = { serialBomIls: Symbol('bom'), hour: Symbol('hr'), stepGlbAssemblies: Symbol('step') };
      const snap = mod.computeLiveSnapshot(Symbol('t'));
      symSnapOk = snap && Number.isFinite(snap.a27SerialBomIls) && Number.isFinite(snap.a27Hour) && Number.isFinite(snap.a27StepGlbCount);
    } catch (_) { symSnapOk = false; }
    finally {
      if (prevBina === undefined) delete globalThis.ESHBinaBonah; else globalThis.ESHBinaBonah = prevBina;
    }
    check('F543b_orchestrator_snapshot_symbol_safe', symSnapOk, `symSnapOk=${symSnapOk}`);

    // F543c: dispose() isolates throwing scene.remove and resets state cleanly
    let dispOk = false;
    const prevTHREE = globalThis.THREE;
    try {
      globalThis.THREE = { Group: class { constructor() { this.children = []; } add(c) { this.children.push(c); } } };
      const w = { scene: { add() {}, remove() { throw new Error('scene_rm_boom'); } } };
      mod.ADAPTER_SPEC.init(w, null);
      mod.ADAPTER_SPEC.dispose(w);
      dispOk = globalThis.ESH27UnifiedSuite == null;
    } catch (_) { dispOk = false; }
    finally {
      if (prevTHREE === undefined) delete globalThis.THREE; else globalThis.THREE = prevTHREE;
    }
    check('F543c_orchestrator_dispose_isolates_throw', dispOk, `dispOk=${dispOk}`);
  }

  // ---- F544: adapters/81-lido-railing-itm-fix.js ----
  {
    const p = path.join(WORLD, 'adapters/81-lido-railing-itm-fix.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src81 = fs.readFileSync(p, 'utf8');

    // F544a: exports & ADAPTER_SPEC frozen
    const frozen = Object.isFrozen(mod) && Object.isFrozen(mod.ADAPTER_SPEC);
    check('F544a_lido_fix_exports_frozen', frozen, `frozen=${frozen}`);

    // F544b: init(world) isolates throwing world.scene.traverse & throwing lidoRailing getter
    let initSafe = false;
    try {
      const w = {
        placeITM() {},
        scene: { traverse() { throw new Error('traverse_boom'); } },
        get lidoRailing() { throw new Error('getter_boom'); }
      };
      mod.ADAPTER_SPEC.init(w);
      mod.ADAPTER_SPEC.dispose(w);
      initSafe = true;
    } catch (_) { initSafe = false; }
    check('F544b_lido_fix_init_isolates_traverse_and_getter', initSafe, `initSafe=${initSafe}`);

    // F544c: UMD boot survives frozen root / frozen root.YZW
    let frzRootOk = false;
    try {
      const frozenYzw = Object.freeze({ register() {} });
      const frozenWin = Object.freeze({ YZW: frozenYzw });
      vm.runInNewContext(src81, { window: frozenWin, globalThis: frozenWin, Object, WeakMap, RegExp });
      frzRootOk = true;
    } catch (_) { frzRootOk = false; }
    check('F544c_lido_fix_frozen_root_umd_safe', frzRootOk, `frzRootOk=${frzRootOk}`);
  }

  // ---- F545: adapters/00-pres.js ----
  {
    const p = path.join(WORLD, 'adapters/00-pres.js');
    const src00 = fs.readFileSync(p, 'utf8');

    // F545a: survives frozen window when ?pres=1
    let frzWinOk = false;
    try {
      const frzWin = Object.freeze({ addEventListener() {} });
      const doc = {
        readyState: 'complete',
        head: null,
        getElementById() { return null; },
        createElement() { return { style: {} }; },
        addEventListener() {}
      };
      const loc = { search: '?pres=1', pathname: '/world/', hash: '' };
      vm.runInNewContext(src00, {
        window: frzWin, document: doc, location: loc,
        URLSearchParams, history: { replaceState() {} },
        setInterval: () => 1, clearInterval: () => {}, Object
      });
      frzWinOk = true;
    } catch (_) { frzWinOk = false; }
    check('F545a_pres_survives_frozen_window', frzWinOk, `frzWinOk=${frzWinOk}`);

    // F545b: survives Symbol location.pathname/hash without TypeError in history.replaceState
    let symLocOk = false;
    try {
      const win = { addEventListener() {} };
      const doc = { readyState: 'complete', head: null, getElementById() { return null; }, createElement() { return {}; } };
      const loc = { search: '?pres=1', pathname: Symbol('p'), hash: Symbol('h') };
      vm.runInNewContext(src00, {
        window: win, document: doc, location: loc,
        URLSearchParams, history: { replaceState() {} },
        setInterval: () => 1, clearInterval: () => {}, Object
      });
      symLocOk = true;
    } catch (_) { symLocOk = false; }
    check('F545b_pres_symbol_location_safe', symLocOk, `symLocOk=${symLocOk}`);

    // F545c: pagehide listener uses { once: true } and YZW.bus.on wrapped in try/catch
    const hasOnce = /addEventListener\(['"]pagehide['"][\s\S]{0,120}\{\s*once:\s*true\s*\}/.test(src00);
    const hasBusTry = /try\s*\{\s*YZW\.bus\.on/.test(src00);
    check('F545c_pres_pagehide_once_and_bus_guard', hasOnce && hasBusTry, `hasOnce=${hasOnce} hasBusTry=${hasBusTry}`);
  }

  // ---- F546: adapters/01-version-hud.js ----
  {
    const p = path.join(WORLD, 'adapters/01-version-hud.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    // F546a: exports & ADAPTER_SPEC frozen
    const frozen = Object.isFrozen(mod) && Object.isFrozen(mod.ADAPTER_SPEC);
    check('F546a_version_hud_exports_frozen', frozen, `frozen=${frozen}`);

    // F546b: evaluateTelemetryHealth survives Symbol values in metrics & budgets
    let symHealthOk = false;
    try {
      const h = mod.evaluateTelemetryHealth(
        { triangles: Symbol('t'), drawCalls: Symbol('c'), fps: Symbol('f') },
        { scene_max_triangles: Symbol('mt'), scene_max_draw_calls: Symbol('mc') }
      );
      symHealthOk = h && h.status === 'green' && Array.isArray(h.warnings) && h.warnings.length === 0;
    } catch (_) { symHealthOk = false; }
    check('F546b_version_hud_health_symbol_safe', symHealthOk, `symHealthOk=${symHealthOk}`);

    // F546c: update(Symbol('dt')) & dispose() with throwing removeChild do not throw
    let updDispOk = false;
    try {
      mod.ADAPTER_SPEC.init(null, null);
      mod.ADAPTER_SPEC.update(Symbol('dt'), null);
      mod.ADAPTER_SPEC.dispose();
      updDispOk = true;
    } catch (_) { updDispOk = false; }
    check('F546c_version_hud_update_symbol_and_dispose_safe', updDispOk, `updDispOk=${updDispOk}`);
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R127 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
