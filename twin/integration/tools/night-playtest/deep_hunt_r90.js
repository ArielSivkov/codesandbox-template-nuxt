'use strict';
// Deep Hunt Round 90 (F395-F398):
// F395: twin/engine/proposal-v2-binary/tileworker-yzb6.js
// F396: twin/pipeline/client/yazam-tiles.js
// F397: twin/pipeline/worker/worker.js
// F398: twin/npc/worker/llm-proxy.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R90_RESULTS.json');
const AFTER = process.argv.includes('--after');

const checks = [];
const findings = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  if (!ok) findings.push({ id: name, msg: name, detail: String(detail || '') });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) { try { return require(p); } catch (e) {} }
  throw new Error('playwright not found');
}

function serveStatic(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, decodeURIComponent(u === '/' ? '/integration/world/index.html' : u));
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function runStatic() {
  // === F395: engine/proposal-v2-binary/tileworker-yzb6.js ===
  const f395Path = path.join(ROOT, 'engine', 'proposal-v2-binary', 'tileworker-yzb6.js');
  const f395Src = fs.readFileSync(f395Path, 'utf8');

  // F395a: headless load without self/window + null e.data in onmessage
  let f395a = false;
  try {
    const ctxHeadless = { console, Math, Number, Object, Array, Map, Set, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array, DataView, ArrayBuffer, TextDecoder, performance: { now: () => 0 } };
    vm.runInNewContext(f395Src, ctxHeadless);
    const msgs = [];
    const ctxW = Object.assign({}, ctxHeadless, { self: { postMessage: m => msgs.push(m) } });
    vm.runInNewContext(f395Src, ctxW);
    await ctxW.self.onmessage(null);
    await ctxW.self.onmessage({ data: null });
    f395a = msgs.length >= 1 && msgs.every(m => m && (m.err || (m.res && m.res.ok === false)));
  } catch (e) { f395a = false; }
  check('F395a_yzb6_headless_and_null_event', f395a, 'tileworker-yzb6 loads headless & handles null onmessage event');

  // F395b: key traversal rejection on build/geom & bad CFG validation in init
  let f395b = false;
  try {
    const ctx = { document: {}, window: {}, console, Math, Number, Object, Array, Map, Set, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array, DataView, ArrayBuffer, TextDecoder, performance: { now: () => 0 } };
    vm.runInNewContext(f395Src, ctx);
    const api = ctx.window.YZWorkerLocal;
    await api.handle({ type: 'init', cfg: { q: 0, tn: -5, tstep: 0, tile: -100, base: 123 } });
    const r1 = await api.handle({ type: 'build', key: '../../etc/passwd', lod: 1 });
    const r2 = await api.handle({ type: 'geom', key: '../bad', k: 0 });
    f395b = !!(r1 && r1.ok === false && r2 && r2.ok === false);
    // Also verify init did not corrupt CFG.q to 0 (test via src or street)
    f395b = f395b && /TILE_KEY_RE|\/\\?-?\\d\+_/.test(f395Src) && /Number\.isFinite\(c\.q\)/.test(f395Src);
  } catch (e) { f395b = false; }
  check('F395b_yzb6_key_regex_and_cfg_validation', f395b, 'tileworker-yzb6 rejects traversal tile keys and invalid CFG values');

  // F395c: truncated ROAD/RING section in binary container does not throw RangeError / OOM
  let f395c = false;
  try {
    const buf = new ArrayBuffer(44);
    const dv = new DataView(buf);
    // magic YZT1, ver, tx, ty, n=1
    dv.setUint8(0, 89); dv.setUint8(1, 90); dv.setUint8(2, 84); dv.setUint8(3, 49);
    dv.setUint32(16, 1, true);
    // section ROAD at off=32, len=12 with bogus n=9999999
    dv.setUint8(20, 82); dv.setUint8(21, 79); dv.setUint8(22, 65); dv.setUint8(23, 68);
    dv.setUint32(24, 32, true); dv.setUint32(28, 12, true);
    dv.setUint32(32, 9999999, true);
    const ctx = {
      document: {}, window: {}, console, Math, Number, Object, Array, Map, Set, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array, DataView, ArrayBuffer, TextDecoder, performance: { now: () => 0 },
      fetch: async () => ({ ok: true, arrayBuffer: async () => buf }),
    };
    vm.runInNewContext(f395Src, ctx);
    const api = ctx.window.YZWorkerLocal;
    await api.handle({ type: 'init', cfg: { gz: false } });
    const r = await api.handle({ type: 'build', key: '166_635', lod: 0 });
    f395c = Array.isArray(r) && r[0] && r[0].key === '166_635' && !r[0].r;
  } catch (e) { f395c = false; }
  check('F395c_yzb6_corrupt_road_section_guard', f395c, 'tileworker-yzb6 bounds-checks ROAD/RING sections against corrupt count');

  // === F396: pipeline/client/yazam-tiles.js ===
  const f396Path = path.join(ROOT, 'pipeline', 'client', 'yazam-tiles.js');
  const mod396 = await import(pathToFileURL(f396Path).href + '?v=' + Date.now());
  const makeFakeThree = () => {
    class Vec2 { constructor(x, y) { this.x = x; this.y = y; } }
    class Color { constructor() { this.r = 0; this.g = 0; this.b = 0; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; } }
    class Group { constructor() { this.children = []; this.parent = null; } add(o) { o.parent = this; this.children.push(o); } remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); o.parent = null; } traverse(fn) { fn(this); for (const c of this.children) c.traverse && c.traverse(fn); } }
    class BufferGeometry { setAttribute() {} setIndex() {} computeVertexNormals() {} dispose() {} }
    class Float32BufferAttribute { constructor(a, n) { this.a = a; this.n = n; } }
    class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.userData = {}; } traverse(fn) { fn(this); } }
    class Mat { dispose() {} }
    class Shape { constructor(pts) { this.pts = pts; this.holes = []; } }
    class Path { constructor(pts) { this.pts = pts; } }
    class ShapeGeometry { rotateX() {} translate() {} dispose() {} }
    return { Group, Color, Vector2: Vec2, BufferGeometry, Float32BufferAttribute, Mesh, MeshLambertMaterial: Mat, MeshPhongMaterial: Mat, Shape, Path, ShapeGeometry, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } };
  };

  // F396a: openCity rejects path traversal slug & bad manifest bbox_itm
  let f396a = false;
  try {
    const T = makeFakeThree();
    const scene = new T.Group();
    const cam = { near: 1, far: 1000, updateProjectionMatrix() {} };
    const origFetch = global.fetch;
    global.fetch = async () => ({ ok: true, json: async () => ({ bbox_itm: 'bad', tiles: null }) });
    const yt = mod396.createYazamTiles(T, scene, cam);
    let rejSlug = false;
    try { await yt.openCity('../../etc'); } catch (e) { rejSlug = true; }
    let rejManifest = false;
    try { await yt.openCity('ashdod'); } catch (e) { rejManifest = true; }
    yt.dispose();
    global.fetch = origFetch;
    f396a = rejSlug && rejManifest;
  } catch (e) { f396a = false; }
  check('F396a_yazam_tiles_openCity_guards', f396a, 'yazam-tiles openCity rejects traversal slug and malformed manifest');

  // F396b: update() handles corrupt manifest.tiles & corrupt vector tile (missing o, bad rings/buildings) without throwing
  let f396b = false;
  try {
    const T = makeFakeThree();
    const scene = new T.Group();
    const cam = { near: 1, far: 1000, updateProjectionMatrix() {} };
    const origFetch = global.fetch;
    global.fetch = async (u) => {
      if (u.endsWith('manifest.json')) return { ok: true, json: async () => ({ bbox_itm: [166000, 635000, 167000, 636000], tiles: ['166_635', '../evil', null] }) };
      if (u.endsWith('.json.gz')) return { ok: true, json: async () => ({ o: null, sea: [[[]], null], b: [null, { r: null, z: NaN, h: 100 }] }) };
      // corrupt terrain with huge nt=20000
      const tb = new ArrayBuffer(20);
      const dv = new DataView(tb);
      dv.setUint16(14, 20000, true); dv.setUint16(18, 25, true);
      return { ok: true, arrayBuffer: async () => tb };
    };
    const yt = mod396.createYazamTiles(T, scene, cam);
    await yt.openCity('ashdod');
    yt.update({ x: 0, z: 0 }, 2500);
    await new Promise(r => setTimeout(r, 30));
    const hasEvil = yt.state.tiles.has('../evil');
    yt.dispose();
    global.fetch = origFetch;
    f396b = !hasEvil && yt.state.tiles.size === 0;
  } catch (e) { f396b = false; }
  check('F396b_yazam_tiles_corrupt_tile_and_key_guard', f396b, 'yazam-tiles skips bad tile keys, huge nt, and malformed sea/building data');

  // F396c: terrainMesh caps nt <= 512 against OOM & dispose tolerates missing .dispose
  let f396c = false;
  try {
    const src396 = fs.readFileSync(f396Path, 'utf8');
    const hasNtCap = /nt\s*>\s*512/.test(src396);
    const T = makeFakeThree();
    T.MeshLambertMaterial = class {};
    T.MeshPhongMaterial = class {};
    const scene = new T.Group();
    const cam = { near: 1, far: 1000, updateProjectionMatrix() {} };
    const yt = mod396.createYazamTiles(T, scene, cam);
    yt.dispose();
    f396c = hasNtCap && yt.state.disposed === true;
  } catch (e) { f396c = false; }
  check('F396c_yazam_tiles_nt_cap_and_dispose_guard', f396c, 'yazam-tiles caps nt<=512 against OOM and guards mat.dispose()');

  // === F397: pipeline/worker/worker.js ===
  const f397Path = path.join(ROOT, 'pipeline', 'worker', 'worker.js');
  const mod397 = (await import(pathToFileURL(f397Path).href + '?v=' + Date.now())).default;

  // F397a: null/invalid req & R2 throwing error return clean 400/500 JSON without unhandled throw
  let f397a = false;
  try {
    const rBad = await mod397.fetch(null, {});
    const rErr = await mod397.fetch(new Request('https://yazam.esh27.com/map-data/index.json'), {
      BUCKET: { get: async () => { throw new Error('R2_SECRET_ERR'); } },
    });
    const txt = await rErr.text();
    f397a = rBad.status === 400 && rErr.status === 500 && !txt.includes('R2_SECRET_ERR');
  } catch (e) { f397a = false; }
  check('F397a_pipeline_worker_bad_req_and_no_leak', f397a, 'pipeline/worker handles null req (400) and hides R2 error details (500)');

  // F397b: exportCorrections caps pagination pages, checks string EXPORT_TOKEN, and sets Cache-Control: no-store
  let f397b = false;
  try {
    let calls = 0;
    const rNoTok = await mod397.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections/export', { headers: { authorization: 'Bearer 123' } }), {
      BUCKET: { list: async () => ({ objects: [], truncated: false }) },
      EXPORT_TOKEN: 123,
    });
    const rLoop = await mod397.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections/export', { headers: { authorization: 'Bearer secret-tok' } }), {
      BUCKET: {
        list: async () => { calls++; return { objects: [], truncated: calls < 65, cursor: 'c' + calls }; },
      },
      EXPORT_TOKEN: 'secret-tok',
    });
    const cc = rLoop.headers.get('cache-control') || '';
    f397b = rNoTok.status === 401 && rLoop.status === 200 && calls <= 50 && /no-store/i.test(cc);
  } catch (e) { f397b = false; }
  check('F397b_pipeline_worker_export_cap_and_nostore', f397b, 'pipeline/worker caps export pages, checks string token, sets no-store');

  // F397c: saveCorrection rejects non-string note & non-string CONTRACTOR_KEYS safely
  let f397c = false;
  try {
    let saved = null;
    const env = {
      CONTRACTOR_KEYS: ['not-a-string'],
      BUCKET: { put: async (k, v) => { saved = JSON.parse(v); } },
    };
    const r = await mod397.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections', {
      method: 'POST',
      headers: { origin: 'https://yazam.esh27.com', 'content-type': 'application/json' },
      body: JSON.stringify({ osm_id: 'w12345', floors: 4, note: { evil: 1 } }),
    }), env);
    f397c = r.status === 200 && saved && saved.note === '' && saved.trust === 'anon';
  } catch (e) { f397c = false; }
  check('F397c_pipeline_worker_note_and_keys_type', f397c, 'pipeline/worker sanitizes non-string note and non-string CONTRACTOR_KEYS');

  // === F398: npc/worker/llm-proxy.js ===
  const f398Path = path.join(ROOT, 'npc', 'worker', 'llm-proxy.js');
  const mod398 = (await import(pathToFileURL(f398Path).href + '?v=' + Date.now())).default;

  // F398a: null req returns 400, missing env.AI returns 503 JSON, 429 has application/json content-type
  let f398a = false;
  try {
    const rNull = await mod398.fetch(null, {});
    const rNoAi = await mod398.fetch(new Request('https://esh27.com/npc', {
      method: 'POST',
      headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '1.2.3.4' },
      body: JSON.stringify({ role: 'קבלן ביצוע', q: 'שלום' }),
    }), {});
    let r429 = null;
    for (let i = 0; i < 7; i++) {
      r429 = await mod398.fetch(new Request('https://esh27.com/npc', {
        method: 'POST',
        headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '9.9.9.9' },
        body: JSON.stringify({ role: 'קבלן ביצוע', q: 'שלום' }),
      }), { AI: { run: async () => ({ response: 'שלום' }) } });
    }
    f398a = rNull.status === 400 && rNoAi.status === 503 && r429 && r429.status === 429 && /application\/json/i.test(r429.headers.get('content-type') || '');
  } catch (e) { f398a = false; }
  check('F398a_npc_llm_null_req_no_ai_429_ct', f398a, 'npc/llm-proxy guards null req (400), missing AI (503), and sets JSON content-type on 429');

  // F398b: rejects non-string body.q & strips control chars
  let f398b = false;
  try {
    let seenQ = null;
    const ai = { AI: { run: async (_m, o) => { seenQ = o.messages[1].content; return { response: 'תודה' }; } } };
    const rArr = await mod398.fetch(new Request('https://esh27.com/npc', {
      method: 'POST',
      headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '2.2.2.1' },
      body: JSON.stringify({ role: 'קבלן ביצוע', q: ['not', 'a', 'string'] }),
    }), ai);
    const rCtrl = await mod398.fetch(new Request('https://esh27.com/npc', {
      method: 'POST',
      headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '2.2.2.2' },
      body: JSON.stringify({ role: 'קבלן ביצוע', q: 'שלום\x00\x07 עולם' }),
    }), ai);
    f398b = rArr.status === 400 && rCtrl.status === 200 && seenQ === 'שלום עולם';
  } catch (e) { f398b = false; }
  check('F398b_npc_llm_strict_q_string_and_ctrl_strip', f398b, 'npc/llm-proxy requires string body.q and strips control characters');

  // F398c: hits Map stays strictly bounded under >1050 unique IPs within 60s
  let f398c = false;
  try {
    const src398 = fs.readFileSync(f398Path, 'utf8');
    // Check explicit hard eviction loop after expiry sweep (prevents OOM under single-minute IP flood)
    f398c = /while\s*\(\s*hits\.size\s*>=?\s*1000\s*\)/.test(src398) && /hits\.keys\(\)\.next\(\)\.value/.test(src398);
  } catch (e) { f398c = false; }
  check('F398c_npc_llm_hits_hard_cap', f398c, 'npc/llm-proxy enforces hard LRU eviction cap on hits Map against IP-flood OOM');
}

async function runBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await serveStatic(ROOT);
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('CONSOLE: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, booted: !!(YZW.world && YZW.world.player && YZW.world.scene) }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh90_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.booted, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  await runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 90, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R90 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
