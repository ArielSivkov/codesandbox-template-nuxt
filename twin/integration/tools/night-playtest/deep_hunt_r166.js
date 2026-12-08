'use strict';
/**
 * Deep Hunt Round 166 (l029):
 *  F699: mods/chess/engine.js — frozen root guard, WORKER_MAIN null ev / non-array d.moves guard, san() double-unmake board-corruption fix on pinned illegal move
 *  F700: mods/chess/mentor.js — frozen root guard, ANALYSE() try/finally E.unmake() on think/status throw, explainEngineMove() try/finally X.unmake() & Symbol-safe loss in summary()
 *  F701: mods/chess/lessons.js — frozen root guard, check() catches throwing E.think() & isolates E.unmake(), check() catches throwing E.setFen()/uciToMove()
 *  F702: procgen/js/procgen.js (synced 3x) — frozen root guard, pick() Symbol-safe weights via safeNum(), generateTile()/occupancy() non-array tile.rd / tile.b guard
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R166_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh166_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F699: mods/chess/engine.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'mods/chess/engine.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F699a: frozen root does not throw at script load
    try {
      const frozen = Object.freeze({});
      vm.runInNewContext(src, { window: frozen, self: frozen, Object, Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint32Array, Float64Array, Math, Number, String, Date, console });
      aOk = true;
    } catch (_) {}

    // F699b: WORKER_MAIN handles null ev & non-array d.moves without uncaught throw
    try {
      const m = { exports: {} };
      const msgs = [];
      const selfObj = { postMessage(x) { msgs.push(x); }, onmessage: null };
      vm.runInNewContext(src, { module: m, exports: m.exports, self: selfObj, Object, Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint32Array, Float64Array, Math, Number, String, Date, console });
      const E = m.exports.ENGINE({ ttBits: 8 });
      m.exports.WORKER_MAIN(E, () => ({}));
      selfObj.onmessage(null);
      selfObj.onmessage({ data: { id: 7, moves: 12345, opt: { maxDepth: 1, time: 50 } } });
      bOk = msgs.length >= 2 && msgs[1].id === 7 && !msgs[1].error && typeof msgs[1].move === 'string';
    } catch (_) {}

    // F699c: san(m) on a pseudo-legal move that leaves king in check does NOT pop the previous real move (double-unmake bug!)
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint32Array, Float64Array, Math, Number, String, Date, console });
      const E = m.exports.ENGINE({ ttBits: 8 });
      // Position: white king e1, white rook e2 pinned by black rook e8, black king h8
      E.setFen('4r2k/8/8/8/8/8/4R3/4K3 w - - 0 1');
      // Play a legal move first so sp === 1: Kh1? No, Kf1 (e1f1) -> then Black plays something? Better: start from a pos where White moves a2a3 first (sp === 1), then Black has a pinned rook on e7!
      E.setFen('4k3/4r3/8/8/8/8/P3R3/4K3 w - - 0 1');
      const m1 = E.uciToMove('a2a3');
      E.make(m1); // now sp === 1, Black to move, Black rook on e7 is pinned by White rook on e2!
      const fenBefore = E.getFen();
      const pinnedMove = E.sqOf('e7') | (E.sqOf('d7') << 7); // illegal move leaving Black king on e8 in check
      E.san(pinnedMove);
      const fenAfter = E.getFen();
      cOk = fenBefore === fenAfter;
    } catch (_) {}

    check('F699a_chess_engine_frozen_root', aOk, aOk ? 'frozen root guarded' : 'threw on frozen root');
    check('F699b_chess_engine_worker_null_ev', bOk, bOk ? 'WORKER_MAIN handles null ev & non-array moves' : 'threw');
    check('F699c_chess_engine_san_no_double_unmake', cOk, cOk ? 'san() preserves board on pinned illegal move' : 'corrupted board via double unmake');
  }

  // ---- F700: mods/chess/mentor.js ----
  {
    const engSrc = fs.readFileSync(path.join(WORLD, 'mods/chess/engine.js'), 'utf8');
    const menSrc = fs.readFileSync(path.join(WORLD, 'mods/chess/mentor.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F700a: frozen root does not throw at script load
    try {
      const frozen = Object.freeze({});
      vm.runInNewContext(menSrc, { window: frozen, self: frozen, Object, Array, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    // F700b: ANALYSE() calls E.unmake() in finally when E.status()/E.think() throws after E.make()
    try {
      const m = { exports: {} };
      vm.runInNewContext(menSrc, { module: m, exports: m.exports, Object, Array, Math, Number, String, console });
      let unmade = false, thinkCalls = 0;
      const fakeE = {
        MATE: 31000,
        think() { thinkCalls++; if (thinkCalls === 1) return { move: 1, score: 10, pv: [1], nodes: 5 }; throw new Error('think2-boom'); },
        moveToUci: () => 'e2e4',
        uciToMove: () => 2, // different from best.move (1) so it enters make -> think2
        make() { return true; },
        status: () => 'play',
        unmake() { unmade = true; },
      };
      try { m.exports.ANALYSE(fakeE, 'd2d4', 2); } catch (_) {}
      bOk = unmade;
    } catch (_) {}

    // F700c: explainEngineMove() unmakes in finally on status throw & summary() survives Symbol loss
    try {
      const me = { exports: {} }, mm = { exports: {} };
      vm.runInNewContext(engSrc, { module: me, exports: me.exports, Object, Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint32Array, Float64Array, Math, Number, String, Date, console });
      vm.runInNewContext(menSrc, { module: mm, exports: mm.exports, Object, Array, Math, Number, String, console });
      const X = me.exports.ENGINE({ ttBits: 8 });
      const origUnmake = X.unmake.bind(X);
      let unmadeCount = 0;
      const wrappedX = Object.assign({}, X, {
        status() { throw new Error('status-boom'); },
        unmake() { unmadeCount++; origUnmake(); },
      });
      try { mm.exports.explainEngineMove(wrappedX, X.START, 'e2e4', 10); } catch (_) {}
      const sum = mm.exports.summary([{ cat: 'blunder', loss: Symbol('l'), principle: 'hanging' }, { cat: 'mistake', loss: 200, principle: 'hanging' }]);
      cOk = unmadeCount >= 1 && sum && sum.total === 2 && sum.worst.length === 2;
    } catch (_) {}

    check('F700a_chess_mentor_frozen_root', aOk, aOk ? 'frozen root guarded' : 'threw on frozen root');
    check('F700b_chess_mentor_analyse_finally', bOk, bOk ? 'ANALYSE calls unmake() in finally on throw' : 'leaked move on stack');
    check('F700c_chess_mentor_explain_finally_symbol', cOk, cOk ? 'explainEngineMove unmakes & summary survives Symbol loss' : 'failed');
  }

  // ---- F701: mods/chess/lessons.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'mods/chess/lessons.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F701a: frozen root does not throw at script load
    try {
      const frozen = Object.freeze({});
      vm.runInNewContext(src, { window: frozen, self: frozen, Object, Array, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    // F701b: check() catches throwing E.think() & throwing E.unmake(), returning { ok: false, legal: true }
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Math, Number, String, console });
      let unmade = false;
      const fakeE = {
        setFen() {},
        uciToMove: () => 1,
        make: () => true,
        status: () => 'play',
        think() { throw new Error('think-boom'); },
        unmake() { unmade = true; throw new Error('unmake-boom'); },
      };
      const res = m.exports.check(fakeE, { type: 'mate', n: 2, fen: '8/8/8/8/8/8/8/4K2k w - - 0 1', solutions: ['e1e2'] }, 'e1f1', true);
      bOk = unmade && res && res.ok === false && res.legal === true;
    } catch (_) {}

    // F701c: check() catches throwing E.setFen() cleanly, returning { ok: false, legal: false }
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Math, Number, String, console });
      const fakeE = {
        setFen() { throw new Error('bad-fen-boom'); },
        uciToMove: () => 1, make: () => true, status: () => 'play', unmake() {},
      };
      const res = m.exports.check(fakeE, { type: 'best', fen: 'bad', solutions: ['e2e4'] }, 'e2e4');
      cOk = res && res.ok === false && res.legal === false;
    } catch (_) {}

    check('F701a_chess_lessons_frozen_root', aOk, aOk ? 'frozen root guarded' : 'threw on frozen root');
    check('F701b_chess_lessons_check_think_unmake_throw', bOk, bOk ? 'check survives think/unmake throw' : 'threw');
    check('F701c_chess_lessons_check_setFen_throw', cOk, cOk ? 'check survives setFen throw' : 'threw');
  }

  // ---- F702: procgen/js/procgen.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'procgen/js/procgen.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F702a: frozen root does not throw at script load
    try {
      const frozen = Object.freeze({});
      vm.runInNewContext(src, { self: frozen, Object, Array, Map, Set, Math, Number, String, Float32Array, Float64Array, Uint8Array, Date, console });
      aOk = true;
    } catch (_) {}

    // F702b: generateTile() with Symbol probability weights does not crash pick()
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Set, Math, Number, String, Float32Array, Float64Array, Uint8Array, Date, console });
      const tile = { k: 't1', o: [0, 0], rd: [{ n: 'Main', c: 2, r: [100, 100, 500, 0] }], b: [] };
      const rules = {
        p_style_given_road_class: { v: { '2': { s1: Symbol('w'), s2: 1 } } },
        params: { s1: {}, s2: {} },
      };
      const res = m.exports.generateTile(tile, rules);
      bOk = !!res && Array.isArray(res.roads) && res.roads.length === 1;
    } catch (_) {}

    // F702c: generateTile() survives non-array tile.rd and tile.b
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Set, Math, Number, String, Float32Array, Float64Array, Uint8Array, Date, console });
      const res = m.exports.generateTile({ k: 't2', o: [0, 0], rd: 123, b: { bad: true } }, { params: {} });
      cOk = !!res && res.total === 0 && Array.isArray(res.roads);
    } catch (_) {}

    check('F702a_procgen_frozen_root', aOk, aOk ? 'frozen root guarded' : 'threw on frozen root');
    check('F702b_procgen_pick_symbol_weight', bOk, bOk ? 'Symbol weight in dist guarded via safeNum' : 'threw on Symbol');
    check('F702c_procgen_nonarray_rd_b', cOk, cOk ? 'non-array tile.rd & tile.b guarded' : 'threw');
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 166, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  console.log(`DEEP_HUNT_R166_${PHASE.toUpperCase()}: ${passed}/${checks.length} PASS (failed=${failed})`);
  if (PHASE === 'after' && failed > 0) process.exit(1);
})();
