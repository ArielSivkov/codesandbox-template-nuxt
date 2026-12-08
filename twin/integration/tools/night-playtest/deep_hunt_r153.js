'use strict';
/**
 * Deep Hunt Round 153 (l029):
 *  F647: adapters/01-version-hud.js — frozen window on YZW_VersionHUD, Symbol commit in renderPanelHtml, null document.body in createDomHud
 *  F648: adapters/02-security-and-unhang-fixes.js — poison toString() in escHtml/formatBuildingPopupSafe, throwing pageLoc.hostname/pathname/href in getIsolatedAccountStorageKey & isLocalTargetUrl
 *  F649: adapters/60-audio.js (x2 synced) — isolated stray.remove() in cleanup(), isolated setListenerFromCamera/onRoad/setEnvironment/update in update(), frozen world.audio in dispose()
 *  F650: adapters/20-weather.js (x2 synced) — root.YZW.register, throwing location.search in init(), frozen fog/world.weather in restoreFog/syncFog/dispose
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R153_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh153_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F647: adapters/01-version-hud.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/01-version-hud.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({ YZW: { register(d) { defs.push(d); } }, addEventListener() {}, removeEventListener() {} });
      const fakeDoc = { body: null, getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {} }) };
      vm.runInNewContext(src, { window: win, document: fakeDoc, Object, Array, Number, String, Math });
      defs[0].init({}, { on() {} }); // frozen window + null document.body must not throw!
      defs[0].dispose();
      aOk = defs.length === 1 && defs[0].id === 'studio-version-hud';
    } catch (_) {}
    check('F647a_version_hud_frozen_window_and_null_body_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let panelHtml = '';
      const mkEl = () => {
        let _ih = '';
        return {
          id: '', textContent: '', style: {}, _l: {},
          set innerHTML(v) { _ih = v; panelHtml = v; },
          get innerHTML() { return _ih; },
          setAttribute() {},
          addEventListener(k, fn) { this._l[k] = fn; },
        };
      };
      const els = [];
      const fakeDoc = { body: { appendChild(e) { els.push(e); } }, getElementById: () => null, createElement: () => mkEl() };
      const win = { YZW: { register(d) { defs.push(d); } }, YZW_VERSION: { commit: Symbol('symCommit') }, addEventListener() {}, removeEventListener() {} };
      vm.runInNewContext(src, { window: win, document: fakeDoc, Object, Array, Number, String, Math, Symbol });
      defs[0].init({}, { on() {} });
      els[0]._l.click(); // clicking badge calls renderPanelHtml with Symbol commit!
      bOk = panelHtml.length > 0;
    } catch (_) {}
    check('F647b_version_hud_symbol_commit_safe_in_renderPanelHtml', bOk, `bOk=${bOk}`);

    try {
      cOk = /if\s*\(\s*typeof document === 'undefined'\s*\|\|\s*!document\.body\s*\)/.test(src);
    } catch (_) {}
    check('F647c_version_hud_guards_null_body_explicitly', cOk, `cOk=${cOk}`);
  }

  // ---- F648: adapters/02-security-and-unhang-fixes.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/02-security-and-unhang-fixes.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;
    const loadMod = () => {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, URL, URLSearchParams, Object, Array, Number, String, Math });
      return m.exports;
    };

    try {
      const api = loadMod();
      const poison = { toString() { throw new Error('poison toString'); } };
      const e1 = api.escHtml(poison);
      const p1 = api.formatBuildingPopupSafe({ f: poison, id: poison, fl: 4, fh: 12 });
      aOk = e1 === '' && typeof p1 === 'string' && p1.includes('4 קומות');
    } catch (_) {}
    check('F648a_sec_unhang_poison_toString_safe_in_escHtml_and_popup', aOk, `aOk=${aOk}`);

    try {
      const api = loadMod();
      const badLoc = {};
      Object.defineProperty(badLoc, 'hostname', { get() { throw new Error('host boom'); } });
      Object.defineProperty(badLoc, 'pathname', { get() { throw new Error('path boom'); } });
      const k = api.getIsolatedAccountStorageKey(badLoc);
      bOk = k === 'w27.acct.isolated';
    } catch (_) {}
    check('F648b_sec_unhang_throwing_location_safe_in_storage_key', bOk, `bOk=${bOk}`);

    try {
      const api = loadMod();
      const badLoc = { hostname: 'localhost' };
      Object.defineProperty(badLoc, 'href', { get() { throw new Error('href boom'); } });
      const ok1 = api.isLocalTargetUrl('http://localhost:8788/api', badLoc);
      const ok2 = api.isLocalTargetUrl({ toString() { throw new Error('url poison'); } }, badLoc);
      cOk = ok1 === true && ok2 === false;
    } catch (_) {}
    check('F648c_sec_unhang_throwing_href_and_poison_url_safe', cOk, `cOk=${cOk}`);
  }

  // ---- F649: adapters/60-audio.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/60-audio.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/60-audio.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const fakeDoc = { getElementById: () => ({ remove() { throw new Error('stray rm boom'); } }) };
      vm.runInNewContext(src, { document: fakeDoc, YZW: { register(d) { defs.push(d); } }, Math, Number, String, Object, Array });
      defs[0].dispose(Object.freeze({ audio: {} })); // throwing stray.remove + frozen world.audio must not throw!
      aOk = defs.length === 1 && defs[0].id === 'audio';
    } catch (_) {}
    check('F649a_audio_dispose_isolates_stray_remove_and_frozen_world', aOk, `aOk=${aOk}`);

    try {
      cOk = src === prevSrc &&
        /try\s*\{\s*stray\.remove\(\)/.test(src) &&
        /try\s*\{\s*A\.au\.setListenerFromCamera\(/.test(src) &&
        /try\s*\{\s*A\.au\.update\(/.test(src);
      bOk = /try\s*\{\s*road\s*=\s*world\.data\.onRoad\(/.test(src) &&
        /try\s*\{\s*if\s*\(\s*w\s*&&\s*w\.audio\s*\)\s*w\.audio\s*=\s*null/.test(src);
    } catch (_) {}
    check('F649b_audio_update_guards_onRoad_and_frozen_world_audio', bOk, `bOk=${bOk}`);
    check('F649c_audio_update_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F650: adapters/20-weather.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/20-weather.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/20-weather.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      // Register through root.YZW even when global YZW is absent!
      const win = { YZW: { register(d) { defs.push(d); } } };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array });
      aOk = defs.length === 1 && defs[0].id === 'weather';
    } catch (_) {}
    check('F650a_weather_registers_via_root_YZW_without_global_YZW', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const win = { YZW: { register(d) { defs.push(d); } } };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array });
      const frozenWorld = {
        scene: { fog: Object.freeze({ near: 200, far: 1500 }) },
        weather: Object.freeze({ visibility: 500, attribution: 'x', _baseFog: null }),
        player: { mode: 'walk' },
      };
      defs[0].update(0.016, frozenWorld); // frozen fog & weather must not crash!
      defs[0].dispose(frozenWorld);
      bOk = true;
    } catch (_) {}
    check('F650b_weather_syncFog_and_dispose_survive_frozen_fog_and_weather', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc && /try\s*\{\s*rawSearch\s*=/.test(src);
    } catch (_) {}
    check('F650c_weather_guards_location_search_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 153, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R153 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
