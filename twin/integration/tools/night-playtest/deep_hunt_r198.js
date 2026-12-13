#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R198 (F827-F830):
 *  - F827: twin/integration/world/adapters/57-ariel-car.js (synced x2) — throwing YZW.register guard, mid-init throw rolls back ST.model/wheels/hidden (0 leaks), throwing world.sun/player/G27/data isolated in update()
 *  - F828: twin/integration/world/adapters/58-npc.js (synced x2) — throwing YZW.register guard, rejected NPC.create removes N.root from parent, throwing world.providers in dispose() still runs N.npc.dispose() & throwing world.player in update() isolated
 *  - F829: twin/integration/world/adapters/60-account.js (synced x2) — throwing YZW.register guard, throwing G27.applyAvatar & frozen .ac-in box isolated in apply()/render(), null document.head/body isolated in init()/ui()
 *  - F830: twin/integration/world/adapters/62-telemetry.js (synced x2) — throwing window.G27/YZW getter isolated in sample(), throwing document.hidden isolated in onVis(), null document.body / missing addEventListener isolated at load & tag()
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

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: String(detail || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${detail || ''}`);
}

async function runTests() {
  const s57 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/57-ariel-car.js'), 'utf8');
  const s57P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/57-ariel-car.js'), 'utf8');
  const s58 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/58-npc.js'), 'utf8');
  const s58P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/58-npc.js'), 'utf8');
  const s60 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/60-account.js'), 'utf8');
  const s60P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/60-account.js'), 'utf8');
  const s62 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/62-telemetry.js'), 'utf8');
  const s62P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/62-telemetry.js'), 'utf8');

  // --- F827: 57-ariel-car.js (x2) ---
  try {
    new Function('YZW', 'module', s57)({ register() { throw new Error('boom:reg57'); } }, undefined);
    record('F827a_arielcar57_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F827a_arielcar57_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, removed = 0, dispCount = 0;
    const origChild = { visible: true };
    const origWheels = ['w0'];
    const fakeCar = {
      isGroup: true,
      children: [origChild],
      userData: { wheels: origWheels },
      add(o) {
        if (this.children.length >= 2) throw new Error('boom:beamAdd57');
        this.children.push(o);
      },
      remove(o) { removed++; const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); },
    };
    const fakeModel = {
      userData: { ownWheels: ['w1'], mats: { paint: { dispose() { dispCount++; } } } },
      traverse(fn) { fn({ geometry: { dispose() { dispCount++; } }, material: { dispose() { dispCount++; } } }); },
      position: { y: 0 },
    };
    const inst = s57
      .replace('const m = build({ roofBlack: qp(\'ariel-roof\') === \'black\' });', 'const m = globalThis.__M57;')
      .replace('ST.beam = makeBeam();', 'ST.beam = { geometry: { dispose() { globalThis.__D57++; } }, material: { dispose() { globalThis.__D57++; } } };');
    globalThis.__M57 = fakeModel;
    globalThis.__D57 = 0;
    new Function('YZW', 'module', inst)({ register(d) { def = d; } }, undefined);
    try { def.init({ scene: { traverse(fn) { fn(fakeCar); } } }, {}); } catch (_) {}
    const rolledBack = removed >= 1 && dispCount >= 3 && globalThis.__D57 >= 2 && origChild.visible === true && fakeCar.userData.wheels === origWheels;
    delete globalThis.__M57; delete globalThis.__D57;
    record('F827b_arielcar57_midinit_throw_rollback_no_leak', rolledBack, `removed=${removed} disp=${dispCount} beamDisp=${rolledBack}`);
  } catch (e) {
    delete globalThis.__M57; delete globalThis.__D57;
    record('F827b_arielcar57_midinit_throw_rollback_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s57.replace('const ST = {', 'const ST = globalThis.__ST57 = {');
    new Function('YZW', 'module', inst)({ register(d) { def = d; } }, undefined);
    globalThis.__ST57.car = { children: [] };
    globalThis.__ST57.model = { visible: true, userData: {} };
    def.update(0.016, {
      get sun() { throw new Error('boom:sun57'); },
      get player() { throw new Error('boom:pl57'); },
      get G27() { throw new Error('boom:g27_57'); },
      get data() { throw new Error('boom:d57'); },
    });
    delete globalThis.__ST57;
    record('F827c_arielcar57_update_throwing_world_and_synced', s57 === s57P, `synced=${s57 === s57P}`);
  } catch (e) {
    delete globalThis.__ST57;
    record('F827c_arielcar57_update_throwing_world_and_synced', false, 'threw: ' + e.message);
  }

  // --- F828: 58-npc.js (x2) ---
  try {
    new Function('YZW', 'window', s58)({ register() { throw new Error('boom:reg58'); } }, {});
    record('F828a_npc58_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F828a_npc58_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, rootRemoved = 0;
    const fakeRoot = { parent: { remove() { rootRemoved++; } } };
    const fakeNPC = { create: async () => { throw new Error('boom:npcCreate58'); } };
    new Function('YZW', 'window', 'NPC', s58)({ register(d) { def = d; } }, { NPC: fakeNPC }, fakeNPC);
    try { await def.init({ G27: { S: {} } }, { group: () => fakeRoot, on() {} }); } catch (_) {}
    record('F828b_npc58_rejected_create_removes_root', rootRemoved === 1, `rootRemoved=${rootRemoved}`);
  } catch (e) {
    record('F828b_npc58_rejected_create_removes_root', false, 'threw: ' + e.message);
  }
  try {
    let def = null, npcDisposed = 0;
    const inst = s58.replace('const N = {', 'const N = globalThis.__N58 = {');
    new Function('YZW', 'window', inst)({ register(d) { def = d; } }, {});
    globalThis.__N58.npc = { dispose() { npcDisposed++; }, update() {} };
    def.update(0.016, { get player() { throw new Error('boom:pl58'); } });
    def.dispose({ get providers() { throw new Error('boom:prov58'); } });
    delete globalThis.__N58;
    record('F828c_npc58_throwing_world_update_dispose_and_synced', npcDisposed === 1 && s58 === s58P, `npcDisposed=${npcDisposed} synced=${s58 === s58P}`);
  } catch (e) {
    delete globalThis.__N58;
    record('F828c_npc58_throwing_world_update_dispose_and_synced', false, 'threw: ' + e.message);
  }

  // --- F829: 60-account.js (x2) ---
  try {
    new Function('YZW', 'window', 'document', 'location', s60)({ register() { throw new Error('boom:reg60'); } }, {}, {}, { search: '', hostname: 'localhost' });
    record('F829a_account60_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F829a_account60_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const doc = { head: null, body: null, getElementById: () => null, createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, querySelector: () => null, remove() {} }) };
    const win = {};
    new Function('YZW', 'window', 'document', 'location', 'localStorage', s60)({ register(d) { def = d; } }, win, doc, { search: '', hostname: 'localhost' }, { getItem: () => '{}', setItem() {} });
    def.init({}, {});
    def.dispose();
    record('F829b_account60_null_head_body_safe', true, 'survived null document.head/body');
  } catch (e) {
    record('F829b_account60_null_head_body_safe', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { get G27() { throw new Error('boom:g27_60'); } };
    const frozenBox = Object.freeze({ innerHTML: '' });
    const inst = s60.replace('const A = {', 'const A = globalThis.__A60 = {').replace('function gotMe(j) {', 'function gotMe(j) {');
    const doc = { head: null, body: null, getElementById: () => null, createElement: () => ({}) };
    new Function('YZW', 'window', 'document', 'location', 'localStorage', inst + '; globalThis.__A60_gotMe = null;')(
      { register(d) { def = d; } }, win, doc, { search: '', hostname: 'localhost' }, { getItem: () => '{}', setItem() {} }
    );
    // Test frozen el in render via apply/render exposed by slight hook:
    let gotFn = null;
    const inst2 = s60.replace('A.close = closePanel;', 'A.close = closePanel; A._apply = apply; A._render = render;');
    const win2 = { get G27() { throw new Error('boom:g27_60'); } };
    new Function('YZW', 'window', 'document', 'location', 'localStorage', inst2)(
      { register(d) { def = d; } }, win2, doc, { search: '', hostname: 'localhost' }, { getItem: () => '{}', setItem() {} }
    );
    win2.YZAcct.el = { hidden: false, querySelector: () => frozenBox };
    win2.YZAcct._apply();
    win2.YZAcct._render();
    delete globalThis.__A60;
    record('F829c_account60_throwing_g27_frozen_box_and_synced', s60 === s60P, `synced=${s60 === s60P}`);
  } catch (e) {
    delete globalThis.__A60;
    record('F829c_account60_throwing_g27_frozen_box_and_synced', false, 'threw: ' + e.message);
  }

  // --- F830: 62-telemetry.js (x2) ---
  try {
    const ivs = [];
    const win = {
      addEventListener() {}, removeEventListener() {},
      get G27() { throw new Error('boom:g27_62'); },
    };
    const doc = { hidden: false, body: { appendChild() {} }, addEventListener() {}, removeEventListener() {}, getElementById: () => null, createElement: () => ({ style: {} }) };
    new Function('window', 'document', 'location', 'setInterval', 'clearInterval', s62)(
      win, doc, { search: '?p=tester', hostname: 'localhost' },
      (fn) => { ivs.push(fn); return ivs.length; }, () => {}
    );
    ivs[0](); // sample()
    record('F830a_telemetry62_sample_throwing_g27_isolated', true, 'sample() survived throwing window.G27');
  } catch (e) {
    record('F830a_telemetry62_sample_throwing_g27_isolated', false, 'threw: ' + e.message);
  }
  try {
    let visHandler = null;
    const win = { addEventListener() {}, removeEventListener() {} };
    const doc = {
      body: { appendChild() {} },
      addEventListener(ev, fn) { if (ev === 'visibilitychange') visHandler = fn; },
      removeEventListener() {},
      getElementById: () => null,
      createElement: () => ({ style: {} }),
      get hidden() { throw new Error('boom:hid62'); },
    };
    new Function('window', 'document', 'location', 'setInterval', 'clearInterval', s62)(
      win, doc, { search: '?p=tester', hostname: 'localhost' }, () => 1, () => {}
    );
    visHandler();
    record('F830b_telemetry62_onvis_throwing_hidden_isolated', true, 'onVis() survived throwing document.hidden');
  } catch (e) {
    record('F830b_telemetry62_onvis_throwing_hidden_isolated', false, 'threw: ' + e.message);
  }
  try {
    const win = { addEventListener() {}, removeEventListener() {} };
    const doc = { hidden: false, body: null, addEventListener() {}, removeEventListener() {}, getElementById: () => null, createElement: () => ({ style: {} }) };
    // Run with no global addEventListener (e.g. strict worker/node env) and null body
    new Function('window', 'document', 'location', 'setInterval', 'clearInterval', 'addEventListener', s62)(
      win, doc, { search: '?p=tester', hostname: 'localhost' }, () => 1, () => {}, undefined
    );
    record('F830c_telemetry62_null_body_no_global_addevent_and_synced', s62 === s62P, `synced=${s62 === s62P}`);
  } catch (e) {
    record('F830c_telemetry62_null_body_no_global_addevent_and_synced', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh198_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R198 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R198_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
