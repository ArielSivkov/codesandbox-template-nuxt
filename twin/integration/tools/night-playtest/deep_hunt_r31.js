// Deep interactive bug hunt Round 31 (lane l029 — Continuous Base Packet 029)
// Targets 15+ untouched runtime modules across r1-r30:
// 1. F159 (Cloudflare Workers: servers/esh27-mp/worker.js, servers/esh27-scan-export/worker.js,
//          servers/esh27-scan-hq/worker.js, scan/worker.js, pipeline/worker/worker.js):
//    - esh27-mp/worker.js: missing !env.ROOMS 503 guard; Room.fetch malformed % URIError;
//      Room.webSocketClose invalid close code (NaN/0/99999); unguarded ws.send & unclean accept() name.
//    - esh27-scan-export/worker.js: SESSION_RE allows '.' & '..' traversal; sessionOfToken accepts expired
//      tokens when nowS=NaN and crashes on empty secret; /frame allows image/svg+xml (XSS), unbounded
//      chunk loop, and unvalidated ph.bytes/nchunks; missing !env 503 guard.
//    - esh27-scan-hq/worker.js: module-level singleton `let ready = false` skips CREATE TABLE on 2nd D1
//      instance; NAME_RE allows '.' & '..'; X-Meta accepts arrays/primitives; negative w/h stored;
//      embedded PAGE prep() divides by 0 on 0x0 image & crashes on null 2d context.
//    - scan/worker.js: non-constant-time key compare & !env crash; clean() allows '.'/'..'; /api/img
//      doesn't reject empty session/name (400); X-Meta accepts non-object JSON/no size limit;
//      /api/list allows Infinity/negative since; missing nosniff/no-store on /api/img.
//    - pipeline/worker/worker.js: saveCorrection crashes (500) on JSON null/array/primitive; accepts
//      boolean `true` as floors=1; safeEqual('','') === true; unvalidated `since` & corrupt R2 JSON
//      crash in exportCorrections; tile key regex allows mismatched v/.bin.gz & huge digit runs.
// 2. F160 (webgpu-lab/js/tileworker.js — unfixed module fork of engine/map/js/tileworker.js):
//    - Empty building rings crash decodeB5; truncated/bad terrain buffer crashes; pitched(kind=3, L=0)
//      produces NaN; buildGround(stride<=0) infinite loop/crash; terrH(NaN, NaN) returns NaN;
//      buildRoads with 0-pt road throws RangeError (negative TypedArray length); handle(null) & geom OOB crash.
// 3. F161 (engine/map/js/app.js — 677-line standalone 3D map engine):
//    - GPU material leaks in showShell(), drawPlot() (up to 6 mats per pointermove), clearStreet(), dropTile();
//      incomplete dispose() (leaks shell/hiLine/plotGroup/seaFar/base mats/loupe/timers/window listeners);
//      div-by-zero on clientHeight=0/innerHeight=0/r.width=0 & null 2d ctx in paintLoupe();
//      null document.activeElement crash in keydown; NaN cam.dist on ?at=..,-5 / flyTo dist<=0;
//      NaN sun on Invalid Date in setTime(); H(NaN,NaN) returns NaN; infinite setTimeout poll in goResult.
// 4. F162 (adapters/lab/{59-agents,70-lighthouse,93-chess-station,98-haerez-water-meters,60-kav,69-place-itm,93-iriya-scan-cloud}.js
//          + assets/pack/LOADER-snippet.js):
//    - InstancedMesh.dispose() missing in 59-agents, 93-chess-station (3 InstancedMeshes), 98-haerez-water-meters;
//      double-init leaks in 59-agents, 93-chess-station, 60-kav; 70-lighthouse crashes on null 2d ctx;
//      59-agents & 60-kav crash on malformed track/log/NaN; 69-place-itm crashes on null obj/NaN coords;
//      93-iriya-scan-cloud throws uncaught RangeError/InvalidCharacterError on short/bad base64 payload;
//      LOADER-snippet.js lacks ESH_ASSETS guard, trailing-slash normalization, and PMREM rt cleanup.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const { chromium } = (() => {
  for (const m of [process.env.PW_MODULE, 'playwright', 'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(m); } catch (e) {}
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [process.env.PW_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/msedge.exe'].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

(async () => {
  const twinDir = path.resolve(__dirname, '../../..'); // twin/
  const findings = [];
  const report = { tag };

  // =========================================================================
  // 1. F159 — 5 Cloudflare Workers (Node live)
  // =========================================================================
  {
    const wRes = {};

    // 1a. servers/esh27-mp/worker.js
    const mpMod = await import(pathToFileURL(path.join(twinDir, 'servers/esh27-mp/worker.js')).href);
    const mpW = mpMod.default;
    let mpNoEnv503 = false;
    try {
      const r = await mpW.fetch(new Request('https://mp.esh27.com/room/ashdod', {
        headers: { upgrade: 'websocket', origin: 'https://esh27.com' }
      }), {});
      mpNoEnv503 = r.status === 503;
    } catch (_) { mpNoEnv503 = false; }

    // Room.webSocketClose with bad code (99999 / NaN) and accept() with control-char name
    let mpCloseCodeSafe = false, mpAcceptNameClean = false, mpSendThrowSafe = false;
    {
      const closedCodes = [];
      const sent = [];
      const sockets = [];
      const ctx = { getWebSockets: () => sockets, acceptWebSocket: ws => { sockets.push(ws); } };
      const room = new mpMod.Room(ctx, {});
      let att = null;
      const ws = {
        serializeAttachment: x => { att = x; },
        deserializeAttachment: () => att,
        send: s => { sent.push(s); },
        close: (code) => { closedCodes.push(code); }
      };
      room.accept(ws, '\u202e<b>bad</b>', 'ashdod');
      mpAcceptNameClean = att && att.nm === 'bbad/b';
      room.webSocketClose(ws, 99999);
      room.webSocketClose(ws, NaN);
      mpCloseCodeSafe = closedCodes.length === 2 && closedCodes.every(c => Number.isInteger(c) && c >= 1000 && c <= 4999 && c !== 1005 && c !== 1006 && c !== 1015);

      const wsThrow = {
        serializeAttachment: x => { wsThrow._a = x; },
        deserializeAttachment: () => wsThrow._a,
        send: () => { throw new Error('closed'); },
        close: () => {}
      };
      try {
        room.accept(wsThrow, 'ok', 'ashdod');
        room.webSocketMessage(wsThrow, '{"t":"ping"}');
        mpSendThrowSafe = true;
      } catch (_) { mpSendThrowSafe = false; }
    }
    wRes.mp = { mpNoEnv503, mpAcceptNameClean, mpCloseCodeSafe, mpSendThrowSafe };
    if (!mpNoEnv503) findings.push('F159a: esh27-mp/worker.js crashes instead of 503 when env.ROOMS is missing');
    if (!mpAcceptNameClean) findings.push('F159a: esh27-mp/worker.js Room.accept() does not sanitize name via cleanName()');
    if (!mpCloseCodeSafe) findings.push('F159a: esh27-mp/worker.js Room.webSocketClose() passes invalid close codes (99999/NaN)');
    if (!mpSendThrowSafe) findings.push('F159a: esh27-mp/worker.js ws.send() throws uncaught error on closed socket');

    // 1b. servers/esh27-scan-export/worker.js
    const expMod = await import(pathToFileURL(path.join(twinDir, 'servers/esh27-scan-export/worker.js')).href);
    const expW = expMod.default;
    const KEY = 'e'.repeat(40);
    const nowS = Math.floor(Date.now() / 1000);
    const expiredTok = await expMod.tokenFor(KEY, 's1', nowS - 100);
    const expNanNowSafe = (await expMod.sessionOfToken(KEY, expiredTok, NaN)) === null;
    let expEmptySecretSafe = false;
    try { expEmptySecretSafe = (await expMod.sessionOfToken('', expiredTok, nowS)) === null; } catch (_) { expEmptySecretSafe = false; }

    const mockExpDB = {
      prepare(sql) {
        let a = [];
        const st = {
          bind(...x) { a = x; return st; },
          async all() { return { results: [] }; },
          async first() {
            if (/FROM scan_frames/.test(sql)) {
              if (a[0] === 's1:xss.svg') return { content_type: 'image/svg+xml', byte_size: 5, image_blob: new Uint8Array([60,115,118,103,62]).buffer };
              if (a[0] === 's1:inf.jpg') return { content_type: 'image/jpeg', byte_size: 1000000000, image_blob: null };
            }
            if (/FROM hq_photos/.test(sql)) return { nchunks: 5000, bytes: 9999999999 };
            return null;
          }
        };
        return st;
      }
    };
    const rDotExp = await expW.fetch(new Request('https://x/frames?session=..', { headers: { 'X-Key': KEY } }), { EXPORT_KEY: KEY, DB: mockExpDB });
    const rDotNameExp = await expW.fetch(new Request('https://x/frame?session=s1&name=..', { headers: { 'X-Key': KEY } }), { EXPORT_KEY: KEY, DB: mockExpDB });
    const expDotBlocked = rDotExp.status === 400 && rDotNameExp.status === 400;
    const rSvgExp = await expW.fetch(new Request('https://x/frame?session=s1&name=xss.svg', { headers: { 'X-Key': KEY } }), { EXPORT_KEY: KEY, DB: mockExpDB });
    const expSvgBlocked = rSvgExp.headers.get('Content-Type') !== 'image/svg+xml';
    const rHugeHq = await expW.fetch(new Request('https://x/frame?session=hq_a&name=big.jpg', { headers: { 'X-Key': KEY } }), { EXPORT_KEY: KEY, DB: mockExpDB });
    const expHugeHqSafe = rHugeHq.status === 500 && !(await rHugeHq.clone().text()).includes('guarded');
    const rNullEnvExp = await expW.fetch(new Request('https://x/sessions'), null);
    const expNullEnv503 = rNullEnvExp.status === 503;

    wRes.scanExport = { expNanNowSafe, expEmptySecretSafe, expDotBlocked, expSvgBlocked, expHugeHqSafe, expNullEnv503 };
    if (!expNanNowSafe) findings.push('F159b: esh27-scan-export sessionOfToken accepts expired token when nowS is NaN');
    if (!expEmptySecretSafe) findings.push('F159b: esh27-scan-export sessionOfToken throws on empty secret');
    if (!expDotBlocked) findings.push('F159b: esh27-scan-export allows "." or ".." session/name traversal');
    if (!expSvgBlocked) findings.push('F159b: esh27-scan-export serves image/svg+xml (XSS vector)');
    if (!expHugeHqSafe) findings.push('F159b: esh27-scan-export attempts huge Uint8Array allocation without bounds check');
    if (!expNullEnv503) findings.push('F159b: esh27-scan-export returns 500 instead of 503 when env is null');

    // 1c. servers/esh27-scan-hq/worker.js
    const hqMod = await import(pathToFileURL(path.join(twinDir, 'servers/esh27-scan-hq/worker.js')).href);
    const hqW = hqMod.default;
    const HQ_KEY = 'h'.repeat(64);
    const makeHqDb = () => {
      let created = false;
      const saved = [];
      return {
        saved,
        prepare(sql) {
          let a = [];
          const st = {
            bind(...x) { a = x; return st; },
            async run() {
              if (/CREATE TABLE/i.test(sql)) { created = true; return {}; }
              if (!created) throw new Error('no such table: hq_photos');
              if (/INSERT OR REPLACE INTO hq_photos/i.test(sql)) saved.push(a);
              return {};
            },
            async first() {
              if (!created) throw new Error('no such table: hq_photos');
              if (/FROM hq_chunks/i.test(sql)) return { n: 1, bytes: 5 };
              return { n: 0, bytes: 0 };
            }
          };
          return st;
        }
      };
    };
    const hqDb1 = makeHqDb(), hqDb2 = makeHqDb();
    const rHq1 = await hqW.fetch(new Request('https://x/api/status?session=s1', { headers: { 'X-Key': HQ_KEY } }), { HQ_KEY, DB: hqDb1 });
    const rHq2 = await hqW.fetch(new Request('https://x/api/status?session=s1', { headers: { 'X-Key': HQ_KEY } }), { HQ_KEY, DB: hqDb2 });
    const hqSecondDbOk = rHq1.status === 200 && rHq2.status === 200;
    const rHqDot = await hqW.fetch(new Request('https://x/api/status?session=..', { headers: { 'X-Key': HQ_KEY } }), { HQ_KEY, DB: hqDb1 });
    const hqDotBlocked = rHqDot.status === 400;
    const rHqMeta = await hqW.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0&total=1&w=-50&h=-10', {
      method: 'POST',
      headers: { 'X-Key': HQ_KEY, 'X-Meta': encodeURIComponent('[1,2,3]') },
      body: new Uint8Array(5)
    }), { HQ_KEY, DB: hqDb1 });
    const lastPhoto = hqDb1.saved[hqDb1.saved.length - 1] || [];
    const hqMetaObjAndDimsOk = rHqMeta.status === 200 && lastPhoto[7] === '{}' && lastPhoto[3] === null && lastPhoto[4] === null;
    const hqSrc = fs.readFileSync(path.join(twinDir, 'servers/esh27-scan-hq/worker.js'), 'utf8');
    const hqPageSafe = /naturalWidth\s*>\s*0|maxDim\s*>\s*0|Math\.max\([^)]+,\s*1\)/.test(hqSrc) && /getContext\('2d'\)[\s\S]{0,60}if\s*\(\s*!/.test(hqSrc);

    wRes.scanHq = { hqSecondDbOk, hqDotBlocked, hqMetaObjAndDimsOk, hqPageSafe };
    if (!hqSecondDbOk) findings.push('F159c: esh27-scan-hq module-level `ready` skips CREATE TABLE on 2nd D1 instance');
    if (!hqDotBlocked) findings.push('F159c: esh27-scan-hq allows "."/".." session/name traversal');
    if (!hqMetaObjAndDimsOk) findings.push('F159c: esh27-scan-hq stores non-object X-Meta array or negative w/h dimensions');
    if (!hqPageSafe) findings.push('F159c: esh27-scan-hq embedded PAGE lacks 0x0 image & null 2d context guards');

    // 1d. scan/worker.js
    const scanMod = await import(pathToFileURL(path.join(twinDir, 'scan/worker.js')).href);
    const scanW = scanMod.default;
    let scanNullEnvSafe = false;
    try {
      const r = await scanW.fetch(new Request('https://x/api/ping'), null, {});
      scanNullEnvSafe = r.status === 200;
    } catch (_) { scanNullEnvSafe = false; }
    const scanMockDB = {
      lastSince: null,
      prepare(sql) {
        let a = [];
        const st = {
          bind(...x) { a = x; return st; },
          async all() { if (/at>\?/.test(sql)) scanMockDB.lastSince = a[0]; return { results: [{ data: new Uint8Array([1, 2, 3]) }] }; },
          run() {}
        };
        return st;
      },
      async batch() {}
    };
    const rScanDot = await scanW.fetch(new Request('https://x/api/upload?session=..&name=.', {
      method: 'POST', headers: { 'X-Key': 'k' }, body: new Uint8Array(1500)
    }), { DB: scanMockDB, SCAN_KEY: 'k' }, {});
    const scanDotBlocked = rScanDot.status === 400;
    const rScanImgEmpty = await scanW.fetch(new Request('https://x/api/img?session=&name=', {
      headers: { 'X-Key': 'k' }
    }), { DB: scanMockDB, SCAN_KEY: 'k' }, {});
    const scanImgEmpty400 = rScanImgEmpty.status === 400;
    const rScanImgOk = await scanW.fetch(new Request('https://x/api/img?session=s1&name=a.jpg', {
      headers: { 'X-Key': 'k' }
    }), { DB: scanMockDB, SCAN_KEY: 'k' }, {});
    const scanImgHeadersOk = rScanImgOk.headers.get('X-Content-Type-Options') === 'nosniff';
    await scanW.fetch(new Request('https://x/api/list?since=-999', { headers: { 'X-Key': 'k' } }), { DB: scanMockDB, SCAN_KEY: 'k' }, {});
    const scanSinceClamped = scanMockDB.lastSince === 0;
    const scanSrc = fs.readFileSync(path.join(twinDir, 'scan/worker.js'), 'utf8');
    const scanConstTime = !/k === env\.SCAN_KEY/.test(scanSrc);

    wRes.scanLegacy = { scanNullEnvSafe, scanDotBlocked, scanImgEmpty400, scanImgHeadersOk, scanSinceClamped, scanConstTime };
    if (!scanNullEnvSafe) findings.push('F159d: scan/worker.js crashes when env is null');
    if (!scanDotBlocked) findings.push('F159d: scan/worker.js clean() allows "." and ".." traversal');
    if (!scanImgEmpty400) findings.push('F159d: scan/worker.js /api/img does not reject empty session/name with 400');
    if (!scanImgHeadersOk) findings.push('F159d: scan/worker.js /api/img missing X-Content-Type-Options: nosniff');
    if (!scanSinceClamped) findings.push('F159d: scan/worker.js /api/list allows negative/non-finite since');
    if (!scanConstTime) findings.push('F159d: scan/worker.js uses non-constant-time key comparison');

    // 1e. pipeline/worker/worker.js
    const pipeMod = await import(pathToFileURL(path.join(twinDir, 'pipeline/worker/worker.js')).href);
    const pipeW = pipeMod.default;
    const mockBucket = {
      puts: [],
      async put(k, v) { this.puts.push([k, v]); },
      async list() { return { objects: [{ key: 'corrections/2026-12-01/bad.json' }, { key: 'corrections/2026-12-02/good.json' }], truncated: false }; },
      async get(k) {
        if (k.includes('bad.json')) return { async json() { throw new SyntaxError('corrupt'); } };
        if (k.includes('good.json')) return { async json() { return { osm_id: 'w1', floors: 4 }; } };
        return null;
      }
    };
    const pipeEnv = { BUCKET: mockBucket, CONTRACTOR_KEYS: ' k1 , k2 ', EXPORT_TOKEN: 'tok123456' };
    let pipeNullJson400 = false;
    try {
      const r = await pipeW.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections', {
        method: 'POST', body: 'null', headers: { 'content-type': 'application/json' }
      }), pipeEnv, {});
      pipeNullJson400 = r.status === 400;
    } catch (_) { pipeNullJson400 = false; }
    let pipeBoolFloors400 = false;
    try {
      const r = await pipeW.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections', {
        method: 'POST', body: JSON.stringify({ osm_id: 'w123', floors: true }), headers: { 'content-type': 'application/json', 'x-contractor-key': 'k2' }
      }), pipeEnv, {});
      pipeBoolFloors400 = r.status === 400;
    } catch (_) { pipeBoolFloors400 = false; }
    let pipeExportCorruptSafe = false;
    try {
      const r = await pipeW.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections/export?since=2026-01-01', {
        headers: { authorization: 'Bearer tok123456' }
      }), pipeEnv, {});
      const arr = await r.json();
      pipeExportCorruptSafe = r.status === 200 && Array.isArray(arr) && arr.length === 1 && arr[0].osm_id === 'w1';
    } catch (_) { pipeExportCorruptSafe = false; }
    let pipeTileMismatch400 = false;
    try {
      const rPipeBadTile = await pipeW.fetch(new Request('https://yazam.esh27.com/map-data/tiles/v/165_632.bin.gz'), pipeEnv, {});
      pipeTileMismatch400 = rPipeBadTile.status === 400;
    } catch (_) { pipeTileMismatch400 = false; }

    wRes.pipeline = { pipeNullJson400, pipeBoolFloors400, pipeExportCorruptSafe, pipeTileMismatch400 };
    if (!pipeNullJson400) findings.push('F159e: pipeline/worker/worker.js crashes on JSON null body in saveCorrection');
    if (!pipeBoolFloors400) findings.push('F159e: pipeline/worker/worker.js accepts boolean true as floors=1');
    if (!pipeExportCorruptSafe) findings.push('F159e: pipeline/worker/worker.js exportCorrections crashes on single corrupt R2 object');
    if (!pipeTileMismatch400) findings.push('F159e: pipeline/worker/worker.js allows mismatched tiles/v/*.bin.gz key');

    report.workers = wRes;
  }

  // =========================================================================
  // 2. F160 — webgpu-lab/js/tileworker.js (Node VM/ESM test)
  // =========================================================================
  {
    const src = fs.readFileSync(path.join(twinDir, 'webgpu-lab/js/tileworker.js'), 'utf8');
    // Strip the ESM import line so we can test the IIFE logic cleanly in Node with a real earcut stub
    const stripped = src.replace(/^import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];\s*$/m,
      'const ShapeUtils = { triangulateShape: (c) => c.length >= 3 ? [[0,1,2]] : [] }; class Vector2 { constructor(x,y){this.x=x;this.y=y;} }');
    const mockSelf = {
      document: undefined,
      performance: { now: () => Date.now() },
      TextDecoder,
      fetch: async (url) => {
        if (url.endsWith('.json.gz')) {
          // Malformed tile: 1 building with empty/degenerate ring + 1 convex quad with degenerate kind=3 + 1 road with 0 pts
          const v = {
            b: [
              { i: 'w1', a: 10, z: 100, h: 100, s: 10, f: 3, fl: 2, fh: 4, c: 1, r: [[0, 0, 0, 0]] }, // empty after dedupe!
              { i: 'w2', a: 50, z: 100, h: 100, s: 10, f: 3, fl: 3, fh: 3, c: 1, rs: 'hipped', r: [[0,0, 100,0, 0,100, -100,0]] }
            ],
            rd: [{ c: 3, n: 'emptyRoad', r: [] }],
            sea: []
          };
          const buf = Buffer.from(JSON.stringify(v));
          return { ok: true, headers: new Headers(), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
        }
        // Valid small 3x3 terrain buffer (YZT1)
        const N = 3, ab = new ArrayBuffer(20 + N * N * 2), dv = new DataView(ab);
        dv.setUint16(14, N, true); dv.setUint16(18, 25, true);
        for (let i = 0; i < N * N; i++) dv.setInt16(20 + i * 2, 100, true);
        return { ok: true, headers: new Headers(), arrayBuffer: async () => ab };
      }
    };
    const ctx = vm.createContext({ self: mockSelf, console, performance: mockSelf.performance, fetch: mockSelf.fetch, TextDecoder, Headers, Blob, Response, Map, Set, Math, Number, Array, Object, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, DataView, ArrayBuffer });
    vm.runInContext(stripped, ctx);
    const api = mockSelf.__YZapi;

    let nullMsgSafe = false, emptyRingBuildOk = false, geomOobSafe = false, hasTerrHNaNGuard = false, hasPitchedLGuard = false;
    try {
      await api.handle(null);
      nullMsgSafe = true;
    } catch (_) { nullMsgSafe = false; }
    try {
      const r = await api.handle({ type: 'build', key: '165_632', lod: 2, wantMeta: true });
      const res = Array.isArray(r) ? r[0] : r;
      const noNaNPos = !res.m || !Array.from(res.m.pos).some(v => !Number.isFinite(v));
      emptyRingBuildOk = !!res && noNaNPos;
    } catch (_) { emptyRingBuildOk = false; }
    try {
      const g = await api.handle({ type: 'geom', key: '165_632', k: 9999 });
      geomOobSafe = !!g && Array.isArray(g.rings) && g.rings.length === 0;
    } catch (_) { geomOobSafe = false; }
    hasTerrHNaNGuard = /function terrH[\s\S]{0,220}Number\.isFinite|isFinite/.test(src);
    hasPitchedLGuard = /if\s*\(\s*kind\s*===\s*3\s*\)\s*\{[\s\S]{0,120}L\s*>\s*1e-/.test(src);

    report.webgpuTileworker = { nullMsgSafe, emptyRingBuildOk, geomOobSafe, hasTerrHNaNGuard, hasPitchedLGuard };
    if (!nullMsgSafe) findings.push('F160: webgpu-lab/js/tileworker.js crashes on handle(null)');
    if (!emptyRingBuildOk) findings.push('F160: webgpu-lab/js/tileworker.js crashes on empty building ring or 0-pt road');
    if (!geomOobSafe) findings.push('F160: webgpu-lab/js/tileworker.js geom OOB k throws TypeError');
    if (!hasTerrHNaNGuard) findings.push('F160: webgpu-lab/js/tileworker.js terrH(NaN, NaN) lacks finite guard');
    if (!hasPitchedLGuard) findings.push('F160: webgpu-lab/js/tileworker.js pitched(kind=3) lacks L > 1e-6 division-by-zero guard');
  }

  // =========================================================================
  // 3. F161 — engine/map/js/app.js (static + live behavior checks)
  // =========================================================================
  {
    const appSrc = fs.readFileSync(path.join(twinDir, 'engine/map/js/app.js'), 'utf8');
    const shellDisposesMat = /function showShell[\s\S]{0,300}shell\.material[\s\S]{0,40}dispose/.test(appSrc);
    const plotDisposesMat = /function drawPlot[\s\S]{0,300}o\.material[\s\S]{0,60}dispose/.test(appSrc);
    const streetDisposesMat = /function clearStreet[\s\S]{0,250}hiLine\.material[\s\S]{0,40}dispose/.test(appSrc);
    const dropTileDisposesHeat = /function dropTile[\s\S]{0,350}heatTex[\s\S]{0,60}dispose/.test(appSrc);
    const disposeFull = /function dispose\(\)[\s\S]{0,600}seaFar/.test(appSrc) && /function dispose\(\)[\s\S]{0,600}loupe/.test(appSrc);
    const activeElSafe = /document\.activeElement\s*&&\s*\/INPUT/.test(appSrc);
    const panZeroSafe = /function pan\(dx, dy\)[\s\S]{0,200}clientHeight\s*\|\|\s*1|Math\.max\(1,\s*canvas\.clientHeight/.test(appSrc);
    const resizeZeroSafe = /function resize\(\)[\s\S]{0,200}Math\.max\(1,\s*window\.innerHeight\)|!\s*w\s*\|\|\s*!\s*h/.test(appSrc);
    const loupeCtxSafe = /function paintLoupe[\s\S]{0,200}if\s*\(\s*!c\b|!\s*c\s*\|\|/.test(appSrc);
    const flyDistGuard = /function flyTo[\s\S]{0,250}Math\.max\(60|isFinite\(dist\)/.test(appSrc);
    const setTimeDateGuard = /function setTime[\s\S]{0,200}Number\.isFinite\(ms\)|isFinite\(d\)/.test(appSrc);
    const goResultBounded = /function goResult[\s\S]{0,550}tries\s*<\s*60/.test(appSrc);
    const hFiniteGuard = /function H\(x, n\)[\s\S]{0,160}Number\.isFinite\(x\)/.test(appSrc);

    report.engineMapApp = {
      shellDisposesMat, plotDisposesMat, streetDisposesMat, dropTileDisposesHeat,
      disposeFull, activeElSafe, panZeroSafe, resizeZeroSafe, loupeCtxSafe,
      flyDistGuard, setTimeDateGuard, goResultBounded, hFiniteGuard
    };
    if (!shellDisposesMat) findings.push('F161: engine/map/js/app.js showShell() leaks MeshBasicMaterial on every building click');
    if (!plotDisposesMat) findings.push('F161: engine/map/js/app.js drawPlot() leaks up to 6 Materials on every pointermove');
    if (!streetDisposesMat) findings.push('F161: engine/map/js/app.js clearStreet() leaks MeshBasicMaterial');
    if (!dropTileDisposesHeat) findings.push('F161: engine/map/js/app.js dropTile() leaks heatTex & heatMat');
    if (!disposeFull) findings.push('F161: engine/map/js/app.js dispose() leaks seaFar/base materials/loupe/listeners');
    if (!activeElSafe) findings.push('F161: engine/map/js/app.js keydown crashes when document.activeElement is null');
    if (!panZeroSafe || !resizeZeroSafe || !loupeCtxSafe) findings.push('F161: engine/map/js/app.js div-by-0 in pan/resize or null 2d ctx in paintLoupe');
    if (!flyDistGuard || !setTimeDateGuard || !hFiniteGuard) findings.push('F161: engine/map/js/app.js NaN poisoning in flyTo(dist<=0), setTime(InvalidDate), or H(NaN)');
    if (!goResultBounded) findings.push('F161: engine/map/js/app.js goResult() polls setTimeout forever if tile missing/failed');
  }

  // =========================================================================
  // 4. F162 — 7 Lab Adapters + assets/pack/LOADER-snippet.js (live headless browser + Node)
  // =========================================================================
  {
    const srv = await startStaticServer(twinDir);
    const browser = await chromium.launch({
      headless: true,
      executablePath: findChrome(),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    });
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const page = await ctx.newPage();
    const consoleErrs = [];
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith(`http://127.0.0.1:${srv.port}/`) || u.startsWith('data:') || u.startsWith('blob:')) route.continue();
      else route.abort('internetdisconnected');
    });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        consoleErrs.push('CONSOLE: ' + m.text());
      }
    });

    await page.goto(`http://127.0.0.1:${srv.port}/integration/world/index.html?auto&tier=medium&nointro&nat=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.THREE && window.W27, null, { timeout: 60000 });
    await page.waitForTimeout(1500);

    const labRes = await page.evaluate(async () => {
      const T = window.THREE;
      const out = {};

      // Instrument InstancedMesh.prototype.dispose to count GPU buffer frees
      const origImDisp = T.InstancedMesh.prototype.dispose;
      const imDisposed = new Set();
      T.InstancedMesh.prototype.dispose = function () { imDisposed.add(this); return origImDisp.call(this); };

      async function evalAdapter(relPath, transform) {
        const resp = await fetch(relPath);
        let code = await resp.text();
        if (transform) code = transform(code);
        let reg = null;
        const origReg = window.YZW.register;
        window.YZW.register = (p) => { reg = p; };
        try { (0, eval)(code); } finally { window.YZW.register = origReg; }
        return reg;
      }

      const tmpScene = new T.Scene();
      const fakeWorld = { scene: tmpScene, camera: window.YZW.world.camera, clock: { date: new Date('invalid') }, player: { mode: 'walk' }, G27: window.YZW.world.G27 };
      const fakeApi = { group: () => { const g = new T.Group(); tmpScene.add(g); return g; } };

      // 4a. 98-haerez-water-meters.js — InstancedMesh.dispose()
      {
        const reg = await evalAdapter('adapters/lab/98-haerez-water-meters.js');
        const origPlace = window.YZW_placeITM;
        window.YZW_placeITM = (o) => tmpScene.add(o);
        try {
          reg.init(fakeWorld);
          const ims = []; tmpScene.traverse(o => { if (o.isInstancedMesh) ims.push(o); });
          reg.dispose();
          out.waterMeters = { imTotal: ims.length, imDisposed: ims.filter(x => imDisposed.has(x)).length };
        } finally { window.YZW_placeITM = origPlace; }
      }

      // 4b. 93-chess-station.js — 3 InstancedMeshes disposed + double-init safe
      {
        const reg = await evalAdapter('adapters/lab/93-chess-station.js');
        const origPlace = window.YZW_placeITM;
        window.YZW_placeITM = (o) => tmpScene.add(o);
        try {
          reg.init(fakeWorld, fakeApi);
          reg.init(fakeWorld, fakeApi); // double init!
          const ims = []; tmpScene.traverse(o => { if (o.isInstancedMesh) ims.push(o); });
          const sceneKidsAfterDouble = tmpScene.children.length;
          reg.dispose();
          out.chessStation = { imTotal: ims.length, imDisposed: ims.filter(x => imDisposed.has(x)).length, sceneKidsAfterDouble, sceneKidsAfterDispose: tmpScene.children.length };
        } finally { window.YZW_placeITM = origPlace; }
      }

      // 4c. 59-agents.js — InstancedMesh.dispose() + invalid date / missing track resilience
      {
        const reg = await evalAdapter('adapters/lab/59-agents.js');
        const origFetch = window.fetch;
        window.fetch = async (u, opts) => {
          if (String(u).includes('mods/agents/run.json')) {
            return { ok: true, json: async () => ({ ticks: 10, tick_s: 10, o: [165000, 632000], agents_tracks: [{ crd: 5, t: [[0, 1, 2]] }, { crd: 0, t: null }] }) };
          }
          return origFetch.call(window, u, opts);
        };
        let updateSafe = false;
        try {
          await reg.init(fakeWorld, fakeApi);
          const ims = []; tmpScene.traverse(o => { if (o.isInstancedMesh) ims.push(o); });
          try { reg.update(0.016, fakeWorld); updateSafe = true; } catch (_) { updateSafe = false; }
          reg.dispose();
          out.agents = { imTotal: ims.length, imDisposed: ims.filter(x => imDisposed.has(x)).length, updateSafe };
        } finally { window.fetch = origFetch; }
      }

      // 4d. 70-lighthouse.js — null getContext('2d') safety
      {
        const reg = await evalAdapter('adapters/lab/70-lighthouse.js');
        const origGetCtx = HTMLCanvasElement.prototype.getContext;
        const origPlace = window.YZW_placeITM;
        window.YZW_placeITM = (o) => tmpScene.add(o);
        HTMLCanvasElement.prototype.getContext = function () { return null; };
        let ctxNullOk = false;
        try {
          reg.init(fakeWorld);
          ctxNullOk = tmpScene.children.length > 0;
          reg.dispose();
        } catch (_) { ctxNullOk = false; }
        finally { HTMLCanvasElement.prototype.getContext = origGetCtx; window.YZW_placeITM = origPlace; }
        out.lighthouseCtxNullOk = ctxNullOk;
      }

      // 4e. 60-kav.js — hudPanel missing log.msg + double-init + NaN dt
      {
        const reg = await evalAdapter('adapters/lab/60-kav.js', c => c.replace("QS.has('auto')", 'false'));
        const origFetch = window.fetch;
        window.fetch = async (u, opts) => {
          if (String(u).includes('esh27-kav-agent')) {
            return { ok: true, json: async () => ({ ok: true, kav: { x: 10, y: 20 }, home: { x: 0, y: 0 }, children: [{ x: 1, y: 2 }], log: [{}] }) };
          }
          return origFetch.call(window, u, opts);
        };
        let hudSafe = false, doubleInitClean = false;
        const beforeKids = tmpScene.children.length;
        try {
          await reg.init(fakeWorld, fakeApi);
          await reg.init(fakeWorld, fakeApi);
          const el = document.createElement('div');
          try { reg.hudPanels[0].render(el); hudSafe = true; } catch (_) { hudSafe = false; }
          reg.update(NaN, fakeWorld);
          reg.dispose(fakeWorld);
          doubleInitClean = tmpScene.children.length === beforeKids;
        } catch (_) { hudSafe = false; }
        finally { window.fetch = origFetch; }
        out.kav = { hudSafe, doubleInitClean };
      }

      // 4f. 69-place-itm.js — null obj / NaN coords safety
      {
        let placeSafe = false;
        try {
          window.YZW_placeITM(null, 165000, 632000);
          window.YZW_placeITM(new T.Group(), NaN, 632000);
          placeSafe = true;
        } catch (_) { placeSafe = false; }
        out.placeItmSafe = placeSafe;
      }

      // 4g. 93-iriya-scan-cloud.js — short/bad base64 payload resilience
      {
        const reg = await evalAdapter('adapters/lab/93-iriya-scan-cloud.js');
        const origFetch = window.fetch;
        const origPlace = window.YZW_placeITM;
        window.YZW_placeITM = (o) => tmpScene.add(o);
        let uncaughtBadPayload = false;
        const onRej = () => { uncaughtBadPayload = true; };
        window.addEventListener('unhandledrejection', onRej);
        window.fetch = async (u, opts) => {
          if (String(u).includes('iriya-2026')) return { ok: true, json: async () => ({ n: 500, xyz: 'AAAA', rgb: 'AAAA' }) };
          return origFetch.call(window, u, opts);
        };
        try {
          reg.init(fakeWorld);
          await new Promise(r => setTimeout(r, 150));
          reg.dispose();
        } finally {
          window.fetch = origFetch;
          window.YZW_placeITM = origPlace;
          window.removeEventListener('unhandledrejection', onRej);
        }
        // Also check source for explicit length validation before Int16Array
        const src93 = await (await fetch('adapters/lab/93-iriya-scan-cloud.js')).text();
        out.iriyaScanSafe = !uncaughtBadPayload && /byteLength\s*<\s*n\s*\*\s*6|xyzBytes\.byteLength/.test(src93);
      }

      T.InstancedMesh.prototype.dispose = origImDisp;
      out.tmpSceneLeft = tmpScene.children.length;
      out.faults = (window.YZW.faults || []).slice();
      return out;
    });

    // Screenshot of live world after tests
    await page.screenshot({ path: path.join(SHOTS, `dh31_world_${tag}.jpg`), type: 'jpeg', quality: 62 });
    await ctx.close();
    await browser.close();
    srv.server.close();

    // 4h. assets/pack/LOADER-snippet.js static/behavior checks
    const loaderSrc = fs.readFileSync(path.join(twinDir, 'assets/pack/LOADER-snippet.js'), 'utf8');
    const loaderGuarded = /if\s*\(\s*!A\b/.test(loaderSrc) && /endsWith\('\/'\)/.test(loaderSrc) && /rt\.dispose\(\)|pmremRT/.test(loaderSrc);

    labRes.loaderGuarded = loaderGuarded;
    report.labAndLoader = labRes;
    report.faults = labRes.faults;
    report.consoleErrs = consoleErrs;

    if (!labRes.waterMeters || labRes.waterMeters.imDisposed < labRes.waterMeters.imTotal) findings.push('F162: 98-haerez-water-meters.js leaks InstancedMesh GPU buffers on dispose()');
    if (!labRes.chessStation || labRes.chessStation.imDisposed < labRes.chessStation.imTotal || labRes.chessStation.sceneKidsAfterDouble > 1 || labRes.chessStation.sceneKidsAfterDispose > 0) findings.push('F162: 93-chess-station.js leaks InstancedMeshes or duplicates group on double-init');
    if (!labRes.agents || labRes.agents.imDisposed < labRes.agents.imTotal || !labRes.agents.updateSafe) findings.push('F162: 59-agents.js leaks InstancedMesh or crashes on null track/Invalid Date');
    if (!labRes.lighthouseCtxNullOk) findings.push('F162: 70-lighthouse.js crashes when canvas getContext("2d") returns null');
    if (!labRes.kav || !labRes.kav.hudSafe || !labRes.kav.doubleInitClean) findings.push('F162: 60-kav.js crashes on missing log.msg or leaks meshes on double-init');
    if (!labRes.placeItmSafe) findings.push('F162: 69-place-itm.js crashes on null obj or NaN E/N coordinates');
    if (!labRes.iriyaScanSafe) findings.push('F162: 93-iriya-scan-cloud.js lacks byteLength guard before Int16Array/rgb subarray');
    if (!loaderGuarded) findings.push('F162: assets/pack/LOADER-snippet.js lacks ESH_ASSETS guard, slash normalization, and PMREM rt cleanup');
    if (consoleErrs.length) findings.push('Runtime console/page errors: ' + consoleErrs.join('; '));
    if (labRes.faults.length) findings.push('Plugin faults: ' + JSON.stringify(labRes.faults));
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R31_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R31 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  for (const f of findings) console.log('  - ' + f);
  console.log(JSON.stringify(report, null, 2));
  if (tag === 'after' && findings.length > 0) process.exit(1);
})();
