/* Deep Hunt Round 110 (F475-F478):
 *   F475: twin/present/js/data.js (x3) — strict UMD root, fetch/Symbol guards, malformed manifest/building/terrain nt OOM guards
 *   F476: twin/present/js/story.js (x3) — strict UMD root, null road pts & throwing ground in nearestStreet/walkPath, createStory(null) & Symbol-safe fmt/f1
 *   F477: twin/npc/js/bridge-game.js (x3) — headless window/document guards, missing NPC/domElement/rejection guards, null pointer event guards
 *   F478: twin/npc/js/crowd.js (x3) — freeze CLIPS/RG/PT, Symbol-safe & headless randomLook, partial THREE bake guard & post-dispose cr.end/setLight no-op
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const TWIN = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'),
    'playwright',
  ]) { try { return require(p); } catch (_e) {} }
  throw new Error('playwright not found');
}

function serveDir(dir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    let fp = path.join(dir, u === '/' ? 'index.html' : u);
    if (!fp.startsWith(dir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const h = { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    if (ext === '.gz') h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h);
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, port: srv.address().port })));
}

(async () => {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

  // ---------- F475: present/js/data.js ----------
  {
    const src = fs.readFileSync(path.join(TWIN, 'present', 'js', 'data.js'), 'utf8');
    let aOk = false;
    try {
      new Function("'use strict';\n" + src).call(undefined);
      aOk = true;
    } catch (_e) { aOk = false; }
    check('F475a_present_data_strict_umd', aOk, { aOk });

    let bOk = false;
    try {
      const sb = { self: null, TextDecoder, console, Uint8Array, DataView, Int16Array, Map, Promise };
      sb.self = sb;
      vm.runInNewContext(src, sb);
      let threwClean = false;
      try { await sb.PDATA.fetchBuf(Symbol('u')); } catch (e) { threwClean = e && /invalid|fetch/i.test(String(e.message)); }
      let lwErr = false;
      try { await sb.PDATA.loadWorld({ base: Symbol('b'), city: Symbol('c') }); } catch (e) { lwErr = e && /PGEO|fetch/i.test(String(e.message)); }
      bOk = threwClean && lwErr;
    } catch (_e) { bOk = false; }
    check('F475b_present_data_fetch_symbol_and_missing_pgeo', bOk, { bOk });

    let cOk = false;
    try {
      const geoSrc = fs.readFileSync(path.join(TWIN, 'present', 'js', 'geo.js'), 'utf8');
      const te = new TextEncoder();
      const mockFetch = async (url) => {
        if (url.endsWith('manifest.json')) {
          return { ok: true, arrayBuffer: async () => te.encode(JSON.stringify({ tiles: ['164_634'], bbox_itm: [164000, 634000, 165000, 635000] })).buffer };
        }
        if (url.endsWith('.json.gz')) {
          // Malformed building with missing r[0] and missing v.o
          return { ok: true, arrayBuffer: async () => te.encode(JSON.stringify({ b: [{ i: 'bad1' }, null] })).buffer };
        }
        // Malformed terrain with nt = 10000 (OOM cap check!)
        const ab = new ArrayBuffer(24);
        const dv = new DataView(ab);
        dv.setInt32(6, 164, true); dv.setInt32(10, 634, true); dv.setUint16(14, 10000, true); dv.setUint16(18, 10, true);
        return { ok: true, arrayBuffer: async () => ab };
      };
      const sb = { self: null, TextDecoder, console, Uint8Array, DataView, Int16Array, Map, Promise, fetch: mockFetch };
      sb.self = sb;
      vm.runInNewContext(geoSrc, sb);
      vm.runInNewContext(src, sb);
      const w = await sb.PDATA.loadWorld({ city: 'ashdod' });
      cOk = !!w && Array.isArray(w.buildings) && w.buildings.length === 0 && w.terrain.length === 0;
    } catch (_e) { cOk = false; }
    check('F475c_present_data_malformed_tile_and_nt_cap', cOk, { cOk });
  }

  // ---------- F476: present/js/story.js ----------
  {
    const src = fs.readFileSync(path.join(TWIN, 'present', 'js', 'story.js'), 'utf8');
    let aOk = false;
    try {
      new Function("'use strict';\n" + src).call(undefined);
      aOk = true;
    } catch (_e) { aOk = false; }
    check('F476a_present_story_strict_umd', aOk, { aOk });

    let bOk = false;
    try {
      const sb = { self: null, console, setTimeout, clearTimeout };
      sb.self = sb;
      vm.runInNewContext(src, sb);
      const P = {
        world: {
          roads: [{ name: 'הארז', cls: 3, pts: [null, [0, 0], [100, 0], undefined] }],
          ground: () => { throw new Error('g-fail'); },
        },
      };
      const ns = sb.ESHStory.nearestStreet(P, [50, 5]);
      const wp = sb.ESHStory.walkPath(P, [50, 5], 80);
      bOk = !!ns && ns.road.name === 'הארז' && !!wp && wp.pts.length > 0 && wp.pts.every(p => Number.isFinite(p[2]));
    } catch (_e) { bOk = false; }
    check('F476b_present_story_null_pts_and_ground', bOk, { bOk });

    let cOk = false;
    try {
      const sb = { self: null, console, setTimeout, clearTimeout };
      sb.self = sb;
      vm.runInNewContext(src, sb);
      const stNull = sb.ESHStory.createStory(null);
      const symSafe = /typeof n === 'symbol'/.test(src);
      cOk = stNull === null && symSafe;
    } catch (_e) { cOk = false; }
    check('F476c_present_story_null_P_and_symbol_fmt', cOk, { cOk });
  }

  // ---------- F477: npc/js/bridge-game.js ----------
  {
    const src = fs.readFileSync(path.join(TWIN, 'npc', 'js', 'bridge-game.js'), 'utf8');
    let aOk = false;
    try {
      const sb = { console, setTimeout, clearTimeout };
      vm.runInNewContext(src, sb);
      aOk = true;
    } catch (_e) { aOk = false; }
    check('F477a_bridge_game_headless', aOk, { aOk });

    let bOk = false;
    let bRej = false;
    const onRej = () => { bRej = true; };
    process.on('unhandledRejection', onRej);
    try {
      const listeners = {};
      const timers = [];
      const sb = {
        window: null, console,
        document: { currentScript: null, body: null },
        performance: { now: () => 0 },
        requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
        setTimeout: (fn) => { timers.push(fn); return timers.length; },
        clearTimeout: () => {},
        addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
        G27: { S: { started: true, mode: 'foot', p: { x: 0, z: 0 } }, scene: {}, camera: {}, renderer: {} }, // missing domElement AND NPC!
        W27: { ready: true, pending: () => 0 },
      };
      sb.window = sb;
      vm.runInNewContext(src, sb);
      await new Promise(r => setTimeout(r, 20));
      bOk = !bRej;
    } catch (_e) { bOk = false; }
    process.off('unhandledRejection', onRej);
    check('F477b_bridge_game_missing_npc_and_dom', bOk, { bOk, bRej });

    let cOk = false;
    try {
      const cvHandlers = {};
      const winHandlers = {};
      const sb = {
        window: null, console,
        document: { currentScript: null, body: null },
        performance: { now: () => 0 },
        requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
        setTimeout: () => 1, clearTimeout: () => {},
        addEventListener: (ev, fn) => { (winHandlers[ev] = winHandlers[ev] || []).push(fn); },
        G27: {
          S: { started: true, mode: 'foot', p: { x: 0, z: 0 } },
          scene: {}, camera: {},
          renderer: { domElement: { addEventListener: (ev, fn) => { cvHandlers[ev] = fn; }, removeEventListener: () => {} } },
        },
        W27: { ready: true, pending: () => 0 },
        NPC: {
          create: async () => ({ spawnAround() {}, warmup() {}, tap: () => true, update() {}, dispose() {} }),
        },
      };
      sb.window = sb;
      vm.runInNewContext(src, sb);
      await new Promise(r => setTimeout(r, 30));
      if (cvHandlers.pointerdown) {
        cvHandlers.pointerdown(null);
        cvHandlers.pointerdown({ clientX: 10, clientY: 10 });
        cvHandlers.pointerup(null);
        cvHandlers.pointerdown({ clientX: 10, clientY: 10 });
        cvHandlers.pointerup({ clientX: 10, clientY: 10 }); // missing stopImmediatePropagation & document.body!
        cOk = true;
      }
      if (winHandlers.pagehide) winHandlers.pagehide.forEach(fn => fn());
    } catch (_e) { cOk = false; }
    check('F477c_bridge_game_null_events_and_body', cOk, { cOk });
  }

  // ---------- F478: npc/js/crowd.js ----------
  {
    const src = fs.readFileSync(path.join(TWIN, 'npc', 'js', 'crowd.js'), 'utf8');
    let aOk = false;
    try {
      const sb = { globalThis: null, THREE: {}, console };
      sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      const C = sb.NPCCrowd;
      aOk = !!C && Object.isFrozen(C.CLIPS) && Object.isFrozen(C.RG) && Object.isFrozen(C.PT);
    } catch (_e) { aOk = false; }
    check('F478a_crowd_freeze_constants', aOk, { aOk });

    let bOk = false;
    try {
      const sb = { globalThis: null, THREE: {}, console };
      sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      const r1 = sb.NPCCrowd.randomLook(Symbol('s')); // missing NPCLife AND Symbol seed!
      // Also test with NPCLife present + Symbol seed
      const lifeSrc = fs.readFileSync(path.join(TWIN, 'npc', 'js', 'life.js'), 'utf8');
      vm.runInNewContext(lifeSrc, sb);
      const r2 = sb.NPCCrowd.randomLook(Symbol('s'));
      bOk = r1 === null && !!r2 && typeof r2.body === 'number';
    } catch (_e) { bOk = false; }
    check('F478b_crowd_randomLook_symbol_and_headless', bOk, { bOk });

    let cOk = false;
    try {
      const sb = { globalThis: null, THREE: {}, console };
      sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      const b0 = sb.NPCCrowd.bake({ position: { set() {} }, rotation: { set() {} }, scale: { set() {} }, updateMatrixWorld() {}, traverse(fn) { fn({ isSkinnedMesh: true, skeleton: { bones: [] } }); } }, [{ name: 'Idle_Loop', duration: 1 }]);
      const postDispGuard = /cr\.end\s*=\s*function[\s\S]{0,80}if\s*\(\s*disposed/.test(src) &&
        /cr\.setLight\s*=[\s\S]{0,40}if\s*\(\s*!disposed\b/.test(src);
      cOk = b0 === null && postDispGuard;
    } catch (_e) { cOk = false; }
    check('F478c_crowd_partial_three_and_post_dispose', cOk, { cOk });
  }

  // ---------- LIVE PLAYWRIGHT CHECK (after mode only) ----------
  let errs = [];
  if (MODE === 'after') {
    const { chromium } = findPW();
    const { srv, port } = await serveDir(TWIN);
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      page.on('pageerror', e => errs.push(String(e)));
      page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.data && YZW.world.data.W, null, { timeout: 35000 });
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent && x.textContent.includes('הדמות')); if (b) b.click(); });
      await page.waitForTimeout(3000);
      const liveOk = await page.evaluate(() => ({
        hasWorld: !!(window.YZW && YZW.world && YZW.world.player),
        crowdFrozen: !window.NPCCrowd || Object.isFrozen(window.NPCCrowd.RG),
      }));
      await page.screenshot({ path: path.join(SHOTS, 'dh110_world_after.jpg'), type: 'jpeg', quality: 65 });
      check('LIVE_world_clean', liveOk.hasWorld && liveOk.crowdFrozen && errs.length === 0, { ...liveOk, errs });
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const findings = results.length - passed;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R110_RESULTS.json'), JSON.stringify({ mode: MODE, passed, total: results.length, findings, errs, results }, null, 2));
  console.log(`DEEP_HUNT_R110 (${MODE}): PASS=${passed}/${results.length} FINDINGS=${findings} ERRS=${errs.length}`);
  if (findings > 0 && MODE === 'after') {
    for (const r of results.filter(x => !x.pass)) console.log('  FAIL:', r.id, JSON.stringify(r.detail));
    process.exit(1);
  }
})();
