'use strict';
/**
 * Deep Hunt Round 163 (l029):
 *  F687: audio/audio.js (synced 3x) — isolated dispose() across voice/amb teardown & visibilitychange, eng.buf(Symbol) safe error, post-dispose guards on playUI/playVoice/footstep & isolated detach()
 *  F688: vegetation/vegetation.js (synced via sync-copies) — idempotent & isolated dispose() across near/far/farGeo/atlas/gtex/root.parent, update() post-dispose no-op, scene.add(root) throw disposes GPU cleanly
 *  F689: aviation/src/modes.js (synced via sync-copies) — isolated disposeObject() across scene.remove/texs/geos/mats, GPU cleanup when createJetMode/createShipMode scene.add throws
 *  F690: aviation/src/ui.js (synced via sync-copies) — Symbol-safe warp/crashed in sync() & hud.update(), isolated createControls().destroy() across remEv/cv/ui.remove, balanced lc.save()/try..finally lc.restore() & optional setLineDash in drawLadder()
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R163_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh163_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const threePath = path.join(WORLD, 'vendor', 'three.min.js');
  const sb = { document: { createElementNS: () => ({}), createElement: () => ({}) }, performance: { now: () => 0 }, console };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  vm.runInNewContext(fs.readFileSync(threePath, 'utf8'), sb);
  const THREE = sb.THREE;

  // ---- F687: audio/audio.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'audio/audio.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    const mkParam = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} });
    const mkCtx = () => {
      let closed = false;
      return {
        state: 'running', currentTime: 0, sampleRate: 44100, destination: {},
        createGain: () => ({ gain: mkParam(), connect() {}, disconnect() {} }),
        createDynamicsCompressor: () => ({ threshold: mkParam(), knee: mkParam(), ratio: mkParam(), attack: mkParam(), release: mkParam(), reduction: 0, connect() {}, disconnect() {} }),
        createWaveShaper: () => ({ curve: null, connect() {}, disconnect() {} }),
        createBuffer: (ch, len, sr) => ({ duration: len / sr, getChannelData: () => new Float32Array(len) }),
        createBufferSource: () => ({ buffer: null, connect() {}, start() {}, stop() {}, disconnect() {} }),
        resume: async () => {}, suspend: async () => {},
        close: () => { closed = true; },
        isClosed: () => closed,
      };
    };

    // F687a: dispose() survives throwing voice.teardown() and throwing amb.wind.teardown(), still tearing down amb.rain & clearing entries/unlocked
    try {
      const ctx = mkCtx();
      const a = mod.createAudio({ ctx, autoVisibility: false });
      a.attachToVehicle('car', () => ({ x: 0, y: 0, z: 0 }));
      a._eng.entries[0].voice.teardown = () => { throw new Error('v-tear-boom'); };
      a._eng.amb.wind.teardown = () => { throw new Error('amb-tear-boom'); };
      let rainTorn = false;
      a._eng.amb.rain.teardown = () => { rainTorn = true; };
      a.dispose();
      aOk = rainTorn && a._eng.entries.length === 0 && a._eng.unlocked === false;
    } catch (_) {}

    // F687b: eng.buf(Symbol('x')) throws clean Error (not TypeError from string concat)
    try {
      const a = mod.createAudio({ ctx: mkCtx(), autoVisibility: false });
      try { a._eng.buf(Symbol('x')); }
      catch (e) { bOk = e && e.name === 'Error' && /unknown buffer/.test(e.message); }
      a.dispose();
    } catch (_) {}

    // F687c: detach() removes entry even if teardown throws, and playUI/playVoice/footstep return false after dispose()
    try {
      const a = mod.createAudio({ ctx: mkCtx(), autoVisibility: false, prewarm: false });
      await a.unlock();
      const h = a.attachToVehicle('car', () => ({ x: 0, y: 0, z: 0 }));
      a._eng.entries[0].voice.teardown = () => { throw new Error('detach-boom'); };
      h.detach();
      const removed = a._eng.entries.length === 0;
      a.dispose();
      a._eng.unlocked = true; // simulate stale unlock flag against injected ctx
      const uiAfter = a.playUI('click');
      const footAfter = a.footstep('asphalt', 1);
      const voiceAfter = a.playVoice(null);
      cOk = removed && uiAfter === false && footAfter === false && voiceAfter === false;
    } catch (_) {}

    check('F687a_audio_dispose_isolated', aOk, aOk ? 'dispose survives teardown throws & clears entries' : 'failed');
    check('F687b_audio_buf_symbol_safe', bOk, bOk ? 'eng.buf(Symbol) throws clean Error' : 'threw TypeError');
    check('F687c_audio_detach_and_post_dispose', cOk, cOk ? 'detach isolated & play* return false after dispose' : 'failed');
  }

  // ---- F688: vegetation/vegetation.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'vegetation/vegetation.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    // F688a: dispose() is idempotent and still disposes farGeo & removes root from parent when a nearMesh.dispose throws
    try {
      const scene = new THREE.Scene();
      const v = mod.createVegetation(THREE, { scene, budget: 'phone' });
      const near0 = v.root.children.find(c => c.name && c.name.startsWith('veg-near-'));
      near0.dispose = () => { throw new Error('near-disp-boom'); };
      v.dispose();
      const removedOnce = v.root.parent === null;
      v.dispose(); // second call must be a safe no-op
      aOk = removedOnce;
    } catch (_) {}

    // F688b: update() is a safe no-op after dispose()
    try {
      const scene = new THREE.Scene();
      const v = mod.createVegetation(THREE, { scene, budget: 'phone' });
      v.dispose();
      let dirCalled = false;
      const cam = {
        position: new THREE.Vector3(0, 2, 0),
        getWorldDirection: () => { dirCalled = true; },
      };
      v.update(cam, 0.016);
      bOk = !dirCalled;
    } catch (_) {}

    // F688c: createVegetation disposes GPU & returns null when scene.add(root) throws
    try {
      let meshDisp = 0;
      const WrappedT = Object.create(THREE);
      WrappedT.PlaneGeometry = function (...args) {
        const g = new THREE.PlaneGeometry(...args);
        const orig = g.dispose.bind(g);
        g.dispose = () => { meshDisp++; orig(); };
        return g;
      };
      const badScene = { add() { throw new Error('scene-add-boom'); } };
      const v = mod.createVegetation(WrappedT, { scene: badScene, budget: 'phone' });
      cOk = v === null && meshDisp > 0;
    } catch (_) {}

    check('F688a_veg_dispose_isolated_idempotent', aOk, aOk ? 'dispose isolated & idempotent' : 'failed');
    check('F688b_veg_update_post_dispose', bOk, bOk ? 'update no-ops after dispose' : 'still ran after dispose');
    check('F688c_veg_scene_add_throw_cleanup', cOk, cOk ? 'cleans up GPU & returns null on scene.add throw' : 'leaked/threw');
  }

  // ---- F689: aviation/src/modes.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/modes.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;
    const world = mod.makeWorld({});

    // F689a: disposeObject() still disposes geos & mats when scene.remove throws
    try {
      const scene = new THREE.Scene();
      const jet = mod.createJetMode({ THREE, scene, world });
      let geoDisp = 0, matDisp = 0;
      jet.object.traverse(o => {
        if (o.geometry && !o.geometry._w) {
          o.geometry._w = 1;
          const orig = o.geometry.dispose.bind(o.geometry);
          o.geometry.dispose = () => { geoDisp++; orig(); };
        }
        if (o.material && !Array.isArray(o.material) && !o.material._w) {
          o.material._w = 1;
          const orig = o.material.dispose.bind(o.material);
          o.material.dispose = () => { matDisp++; orig(); };
        }
      });
      scene.remove = () => { throw new Error('scene-remove-boom'); };
      jet.dispose();
      aOk = geoDisp > 0 && matDisp > 0;
    } catch (_) {}

    // F689b: createJetMode() disposes GPU & returns null when scene.add throws
    try {
      let geoDisp = 0;
      const WrappedT = Object.create(THREE);
      WrappedT.BufferGeometry = function () {
        const g = new THREE.BufferGeometry();
        const orig = g.dispose.bind(g);
        g.dispose = () => { geoDisp++; orig(); };
        return g;
      };
      WrappedT.ConeGeometry = function (...args) {
        const g = new THREE.ConeGeometry(...args);
        const orig = g.dispose.bind(g);
        g.dispose = () => { geoDisp++; orig(); };
        return g;
      };
      const badScene = { add() { throw new Error('jet-add-boom'); } };
      const j = mod.createJetMode({ THREE: WrappedT, scene: badScene, world });
      bOk = j === null && geoDisp > 0;
    } catch (_) {}

    // F689c: createShipMode() disposes GPU & returns null when scene.add throws
    try {
      let geoDisp = 0;
      const WrappedT = Object.create(THREE);
      WrappedT.CylinderGeometry = function (...args) {
        const g = new THREE.CylinderGeometry(...args);
        const orig = g.dispose.bind(g);
        g.dispose = () => { geoDisp++; orig(); };
        return g;
      };
      const badScene = { add() { throw new Error('ship-add-boom'); } };
      const s = mod.createShipMode({ THREE: WrappedT, scene: badScene, world });
      cOk = s === null && geoDisp > 0;
    } catch (_) {}

    check('F689a_av_modes_dispose_isolated', aOk, aOk ? 'geos & mats disposed despite scene.remove throw' : 'failed');
    check('F689b_av_jet_add_throw_cleanup', bOk, bOk ? 'jet cleans GPU & returns null on scene.add throw' : 'leaked/threw');
    check('F689c_av_ship_add_throw_cleanup', cOk, cOk ? 'ship cleans GPU & returns null on scene.add throw' : 'leaked/threw');
  }

  // ---- F690: aviation/src/ui.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/ui.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    const mkDom = (ctxFactory) => {
      const removed = [];
      const mkEl = (tag) => ({
        tagName: tag.toUpperCase(), id: '', className: '', innerHTML: '', textContent: '', title: '', dir: '',
        style: {}, width: 100, height: 100, clientHeight: 170, children: [],
        classList: { toggle() {}, add() {}, remove() {} },
        appendChild(c) { this.children.push(c); return c; },
        addEventListener() {}, removeEventListener() {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 170 }),
        getContext: ctxFactory ? ctxFactory : () => null,
        remove() { removed.push(this.className || this.tagName); },
      });
      const head = mkEl('head'), body = mkEl('body');
      return {
        removed,
        doc: { head, body, getElementById: () => null, createElement: mkEl },
      };
    };

    const origDoc = globalThis.document;
    const origAdd = globalThis.addEventListener;
    const origRem = globalThis.removeEventListener;
    const origIW = globalThis.innerWidth;
    const origIH = globalThis.innerHeight;
    try {
      // F690a: Symbol warp & Symbol crashed do not crash controls.sync() or hud.update()
      {
        const { doc } = mkDom();
        globalThis.document = doc;
        globalThis.addEventListener = () => {};
        globalThis.removeEventListener = () => {};
        const ctl = mod.createControls(doc.body, {});
        ctl.setMode('ship');
        ctl.sync({ warp: Symbol('w'), gear: true });
        const hud = mod.createHUD(doc.body);
        hud.update({ mode: 'ship', warp: Symbol('w'), crashed: Symbol('c'), sunText: Symbol('s'), heading: 0, speed: 100, alt: 1000 });
        hud.update({ mode: 'jet', crashed: Symbol('j'), heading: 0, kt: 200, kmh: 370, alt: 500, altFt: 1640 });
        ctl.destroy();
        hud.destroy();
        aOk = true;
      }

      // F690b: createControls().destroy() still removes ui & cv listeners when remEv throws
      {
        const { doc, removed } = mkDom();
        globalThis.document = doc;
        globalThis.addEventListener = () => {};
        globalThis.removeEventListener = () => { throw new Error('remEv-boom'); };
        let cvRem = 0;
        const cv = {
          addEventListener() {},
          removeEventListener() { cvRem++; if (cvRem === 1) throw new Error('cv-rem-boom'); },
        };
        const ctl = mod.createControls(doc.body, { canvas: cv });
        ctl.destroy();
        bOk = cvRem === 4 && removed.includes('av-ui');
      }

      // F690c: drawLadder() balances lc.save()/lc.restore() in try/finally even when setLineDash is missing or stroke throws
      {
        let saves = 0, restores = 0;
        const { doc } = mkDom(() => ({
          clearRect() {},
          save() { saves++; },
          restore() { restores++; },
          translate() {},
          rotate() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          stroke() { throw new Error('stroke-boom'); },
          fillText() {},
          fill() {},
          // intentionally omit setLineDash!
        }));
        globalThis.document = doc;
        globalThis.innerWidth = 800;
        globalThis.innerHeight = 600;
        const hud = mod.createHUD(doc.body);
        hud.update({ mode: 'jet', view: 'cockpit', pitch: 5, bank: 10, fov: 60, heading: 90, kt: 250, kmh: 460, alt: 1000, altFt: 3280 });
        hud.destroy();
        cOk = saves > 0 && saves === restores;
      }
    } catch (_) {}
    finally {
      globalThis.document = origDoc;
      globalThis.addEventListener = origAdd;
      globalThis.removeEventListener = origRem;
      globalThis.innerWidth = origIW;
      globalThis.innerHeight = origIH;
    }

    check('F690a_av_ui_symbol_safe', aOk, aOk ? 'Symbol warp/crashed/sunText guarded in sync & hud.update' : 'threw on Symbol');
    check('F690b_av_ui_destroy_isolated', bOk, bOk ? 'destroy removes all cv listeners & ui despite remEv throw' : 'leaked on throw');
    check('F690c_av_ui_ladder_save_restore', cOk, cOk ? 'drawLadder balances save/restore & guards optional setLineDash' : 'unbalanced/threw');
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 163, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  console.log(`DEEP_HUNT_R163_${PHASE.toUpperCase()}: ${passed}/${checks.length} PASS (failed=${failed})`);
  if (PHASE === 'after' && failed > 0) process.exit(1);
})();
