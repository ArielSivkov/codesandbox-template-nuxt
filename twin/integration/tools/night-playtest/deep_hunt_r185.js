#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R185 (F775-F778):
 *  - F775: twin/integration/world/adapters/lab/59-agents.js — throwing YZW.register guard, update() isolates throwing W.toScene/W.H, init() disposes geo/mat on InstancedMesh throw & hudPanels isolates throwing run getters
 *  - F776: twin/integration/world/adapters/lab/60-kav.js — throwing YZW.register guard, update() frees leaked kid mesh on S.g.add throw, update()/hudPanels isolate throwing W.toScene/W.H & state getters
 *  - F777: twin/integration/world/adapters/lab/69-place-itm.js — throwing YZW.register guard, YZW_placeITM/place() isolates throwing obj.position getter, update() isolates throwing o.parent/o.position getters
 *  - F778: twin/integration/world/adapters/lab/70-lighthouse.js — throwing YZW.register guard, build() disposes partial GPU resources when mid-build throws, init() disposes checker CanvasTexture if build/add fails
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD_DIR = path.join(TWIN, 'integration/world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const { makeTHREE } = require(path.join(TWIN, 'integration/tools/lab-fake-three.js'));

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: String(detail || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${detail || ''}`);
}

function throwingObj(keys) {
  const o = {};
  for (const k of keys) {
    Object.defineProperty(o, k, {
      enumerable: true,
      get() { throw new Error('boom:' + k); }
    });
  }
  return o;
}

async function runTests() {
  const s59 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/59-agents.js'), 'utf8');
  const s60 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/60-kav.js'), 'utf8');
  const s69 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/69-place-itm.js'), 'utf8');
  const s70 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/70-lighthouse.js'), 'utf8');

  // --- F775: 59-agents.js ---
  // F775a: throwing YZW.register caught cleanly
  try {
    new Function('YZW', 'window', 'location', 'THREE', 'fetch', s59)(
      { register() { throw new Error('boom:reg59'); } }, {}, { search: '' }, makeTHREE([]), async () => ({ ok: false })
    );
    record('F775a_agents59_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F775a_agents59_throwing_register', false, 'threw: ' + e.message);
  }

  // F775b: update() isolates throwing W.toScene / W.H
  try {
    let def = null;
    const T = makeTHREE([]);
    T.Color.prototype.setRGB = function () { return this; };
    const W = { THREE: T, W27: { toScene() { throw new Error('boom:toScene'); }, H() { throw new Error('boom:H'); } } };
    const fakeFetch = async () => ({ ok: true, async json() { return { o: [162000, 630000], ticks: 10, tick_s: 10, agents_tracks: [{ crd: 5, t: [[0, 1, 2], [10, 3, 4]] }] }; } });
    new Function('YZW', 'window', 'location', 'THREE', 'fetch', s59)(
      { register(d) { def = d; } }, W, { search: '' }, T, fakeFetch
    );
    await def.init({ scene: new T.Group() });
    def.update(0.016, { clock: { date: new Date() }, camera: { position: { y: 10 } } });
    def.dispose();
    record('F775b_agents59_update_isolates_toScene_H', true, 'update survived throwing toScene/H');
  } catch (e) {
    record('F775b_agents59_update_isolates_toScene_H', false, 'threw: ' + e.message);
  }

  // F775c: init() disposes geo/mat if InstancedMesh throws & hudPanels isolates throwing S.run getters
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    T.InstancedMesh = function () { throw new Error('boom:IM'); };
    const W = { THREE: T };
    const fakeFetch = async () => ({ ok: true, async json() { return { o: [162000, 630000], ticks: 10, tick_s: 10, agents_tracks: [{ crd: 5, t: [[0, 1, 2]] }] }; } });
    new Function('YZW', 'window', 'location', 'THREE', 'fetch', s59)(
      { register(d) { def = d; } }, W, { search: '' }, T, fakeFetch
    );
    await def.init({ scene: new T.Group() }).catch(() => {});
    const leaked = created.filter(c => !c.obj.disposed).length;
    // Also check hudPanels with throwing S.run
    T.InstancedMesh = OrigIM;
    const W2 = { THREE: T };
    let def2 = null;
    const badRun = throwingObj(['crd_total', 'brain', 'ledger_ok']);
    badRun.agents_tracks = [];
    new Function('YZW', 'window', 'location', 'THREE', 'fetch', s59)(
      { register(d) { def2 = d; } }, W2, { search: '' }, T, async () => ({ ok: true, async json() { return badRun; } })
    );
    await def2.init({ scene: new T.Group() });
    const el = { textContent: '' };
    def2.hudPanels[0].render(el);
    const ok = leaked === 0 && typeof el.textContent === 'string' && el.textContent.length > 0;
    record('F775c_agents59_init_cleanup_and_hud_getters', ok, `leaked=${leaked} hud=${el.textContent}`);
  } catch (e) {
    record('F775c_agents59_init_cleanup_and_hud_getters', false, 'threw: ' + e.message);
  }

  // --- F776: 60-kav.js ---
  // F776a: throwing YZW.register caught cleanly
  try {
    new Function('YZW', 'window', 'location', 'THREE', 'fetch', s60)(
      { register() { throw new Error('boom:reg60'); } }, {}, { search: '' }, makeTHREE([]), async () => ({ ok: false })
    );
    record('F776a_kav60_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F776a_kav60_throwing_register', false, 'threw: ' + e.message);
  }

  // F776b: update() frees leaked kid mesh when S.g.add throws
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const W = { THREE: T, W27: { toScene: (e, n) => ({ x: e, z: n }), H: () => 5 } };
    const fakeFetch = async () => ({ ok: true, async json() { return { ok: true, kav: { x: 1, y: 2 }, home: { x: 0, y: 0 }, children: [{ x: 3, y: 4 }] }; } });
    new Function('YZW', 'window', 'location', 'THREE', 'fetch', s60)(
      { register(d) { def = d; } }, W, { search: '' }, T, fakeFetch
    );
    const grp = new T.Group();
    await def.init({ scene: grp });
    const beforeCount = created.length;
    grp.add = () => { throw new Error('boom:addKid'); };
    def.update(0.016, { camera: { position: { y: 10 } } });
    const newLeaked = created.slice(beforeCount).filter(c => !c.obj.disposed).length;
    def.dispose({ scene: grp });
    record('F776b_kav60_kid_add_throw_frees_gpu', newLeaked === 0, `newLeaked=${newLeaked}`);
  } catch (e) {
    record('F776b_kav60_kid_add_throw_frees_gpu', false, 'threw: ' + e.message);
  }

  // F776c: update() isolates throwing W.toScene/W.H & hudPanels isolates throwing state getters
  try {
    let def = null;
    const T = makeTHREE([]);
    T.Color.prototype.setRGB = function () { return this; };
    const W = { THREE: T, W27: { toScene() { throw new Error('boom:toScene'); }, H() { throw new Error('boom:H'); } } };
    const badSt = { ok: true, kav: { x: 1, y: 2 }, children: [] };
    Object.defineProperty(badSt, 'log', { get() { throw new Error('boom:log'); } });
    Object.defineProperty(badSt, 'open_jobs', { get() { throw new Error('boom:jobs'); } });
    new Function('YZW', 'window', 'location', 'THREE', 'fetch', s60)(
      { register(d) { def = d; } }, W, { search: '' }, T, async () => ({ ok: true, async json() { return badSt; } })
    );
    await def.init({ scene: new T.Group() });
    def.update(0.016, { camera: { position: { y: 10 } } });
    const el = { textContent: '' };
    def.hudPanels[0].render(el);
    def.dispose();
    const ok = typeof el.textContent === 'string' && el.textContent.includes('קַו');
    record('F776c_kav60_update_and_hud_throwing_isolated', ok, `hud=${el.textContent}`);
  } catch (e) {
    record('F776c_kav60_update_and_hud_throwing_isolated', false, 'threw: ' + e.message);
  }

  // --- F777: 69-place-itm.js ---
  // F777a: throwing YZW.register caught cleanly
  try {
    new Function('YZW', 'window', 'ITM', s69)(
      { register() { throw new Error('boom:reg69'); } }, {}, { itmToSample: (e, n) => ({ E: e, N: n }) }
    );
    record('F777a_place69_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F777a_place69_throwing_register', false, 'threw: ' + e.message);
  }

  // F777b: YZW_placeITM isolates throwing obj.position getter
  try {
    let def = null;
    const W = { W27: { toScene: (e, n) => ({ x: e, z: n }), H: () => 1, OX: 0, OY: 0, tiles: new Map() } };
    new Function('YZW', 'window', 'ITM', s69)(
      { register(d) { def = d; } }, W, { itmToSample: (e, n) => ({ E: e, N: n }) }
    );
    def.init({ scene: { add() {} } });
    W.YZW_placeITM(throwingObj(['position', 'userData']), 165000, 634000);
    record('F777b_place69_throwing_obj_position', true, 'YZW_placeITM survived throwing position getter');
  } catch (e) {
    record('F777b_place69_throwing_obj_position', false, 'threw: ' + e.message);
  }

  // F777c: update() isolates throwing o.parent / o.position getters in G queue
  try {
    let def = null;
    const W = { W27: { toScene: (e, n) => ({ x: e, z: n }), H: () => 5, OX: 0, OY: 0, tiles: new Map() } };
    new Function('YZW', 'window', 'ITM', s69)(
      { register(d) { def = d; } }, W, { itmToSample: (e, n) => ({ E: e, N: n }) }
    );
    def.init({ scene: { add() {} } });
    const obj = { position: { x: 1, y: 0, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, userData: {} };
    W.YZW_placeITM(obj, 165000, 634000);
    // Now turn parent into a throwing getter
    Object.defineProperty(obj, 'parent', { get() { throw new Error('boom:parent'); } });
    def.update();
    def.dispose();
    record('F777c_place69_update_throwing_parent', true, 'update survived throwing o.parent getter');
  } catch (e) {
    record('F777c_place69_update_throwing_parent', false, 'threw: ' + e.message);
  }

  // --- F778: 70-lighthouse.js ---
  // F778a: throwing YZW.register caught cleanly
  try {
    new Function('YZW', 'window', 'document', 'THREE', s70)(
      { register() { throw new Error('boom:reg70'); } }, {}, {}, makeTHREE([])
    );
    record('F778a_lighthouse70_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F778a_lighthouse70_throwing_register', false, 'threw: ' + e.message);
  }

  // F778b: build() disposes partial GPU resources when mid-build throws (e.g. SphereGeometry fails)
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    T.SphereGeometry = function () { throw new Error('boom:sphere'); };
    new Function('YZW', 'window', 'document', 'THREE', s70)(
      { register(d) { def = d; } }, {}, {}, T
    );
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F778b_lighthouse70_midbuild_throw_no_leak', created.length > 0 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F778b_lighthouse70_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }

  // F778c: checker CanvasTexture also disposed if build fails after paint material creation
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    T.TorusGeometry = function () { throw new Error('boom:torus'); };
    const doc = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillStyle: '', fillRect() {} }) }) };
    new Function('YZW', 'window', 'document', 'THREE', s70)(
      { register(d) { def = d; } }, {}, doc, T
    );
    def.init({ scene: new T.Group() });
    const texCreated = created.filter(c => c.name === 'CanvasTexture');
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F778c_lighthouse70_texture_disposed_on_fail', texCreated.length === 1 && leaked === 0, `tex=${texCreated.length} leaked=${leaked}`);
  } catch (e) {
    record('F778c_lighthouse70_texture_disposed_on_fail', false, 'threw: ' + e.message);
  }
}

async function runLiveCheck() {
  if (MODE !== 'after') return;
  const { chromium } = require('C:/27Devs/spectra-graph-core/frontend/node_modules/playwright');
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD_DIR, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const ct = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gz': 'application/octet-stream' }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const faults = [];
    page.on('pageerror', e => faults.push('pageerror:' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') {
        const t = m.text();
        if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) faults.push('console:' + t);
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(SHOTS, 'dh185_world_after.jpg'), type: 'jpeg', quality: 75 });
    record('LIVE_world_clean', faults.length === 0, JSON.stringify({ faults: faults.length, list: faults.slice(0, 3) }));
  } finally {
    await browser.close();
    srv.close();
  }
}

(async () => {
  await runTests();
  await runLiveCheck();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== DEEP HUNT R185 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R185_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
