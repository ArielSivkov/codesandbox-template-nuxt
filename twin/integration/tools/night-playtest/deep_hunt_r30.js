// Deep interactive bug hunt Round 30 (lane l029 — Continuous Base Packet 029)
// Targets 20+ completely untouched runtime modules across r1-r29:
// 1. F155 (scan/worker_v3.js + scan/scan_sw.js + scan/test-d1-shim.mjs):
//    - worker_v3.js: auth bypass when USER_KEYS is set without SCAN_KEY; non-plain USER_KEYS/X-Meta JSON;
//      cleanSeg('.') allows single-dot traversal; module-level d1Ready singleton skips table creation on 2nd D1 instance;
//      loadPinned() aborts on first URL network error instead of falling back to mirror URL.
//    - scan_sw.js: readKey() leaks open IDB on error; itemSession(null) throws; dataUrlToBytes crashes on bad base64;
//      uploadOne sends name="undefined" when item.name missing; non-reflexive ids.sort comparator;
//      unguarded self.registration.sync.register when sync API absent.
//    - test-d1-shim.mjs: Node 22.17 node:sqlite rejects ?1/?2 numbered D1 placeholders with "column index out of range".
// 2. F156 (servers/esh27-mp/local-relay.mjs):
//    - Sock.close(badCode) throws RangeError on NaN/<1000/>4999; malformed %E0%A4%A in upgrade URL throws uncaught URIError;
//      interleaved op=1/2 while fragmented corrupts this.frag instead of failing 1002; 1-byte close frame not rejected;
//      stop() triggers post-clear close callbacks after rooms.clear(); unbounded this.buf growth guard.
// 3. F157 (integration/world/lab/ariel-car-{g4,v3,v2}/57-ariel-car-*.js):
//    - All 3 Audi A1 lab adapters leak geometries, materials, and textures (incl. cached plate/rim/env textures) on dispose(),
//      retain stale world/car/wheels references, lack double-init protection, and v3 signedVolume(null) crashes.
// 4. F158 (integration/world/adapters/lab/{77,79,85,86,87,88,89,92,94,95,96,97} + aviation/demo.js + maritime/demo.js):
//    - All 10 Ha'Erez InstancedMesh adapters (85..97) fail to call c.dispose() on InstancedMesh (leaking GPU instanceMatrix buffers);
//      77 & 79 crash if canvas getContext('2d') is null.
//    - aviation/demo.js: invalid ?t= throws RangeError every frame; unknown/proto ?scn= throws TypeError;
//      orbitalVel divides by 0 at poles; resize divides by h=0; missing AV.dispose().
//    - maritime/demo.js: invalid ?hour=/?wind= poisons NaN; joyMove R=0 gives NaN; resize divides by h=0;
//      setupView dist=0/missing basin/towers crashes; negative dt not clamped; mView click before boat ready throws.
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
  // 1. F155 — scan/worker_v3.js + scan/scan_sw.js + scan/test-d1-shim.mjs (Node live)
  // =========================================================================
  {
    const shim = await import(pathToFileURL(path.join(twinDir, 'scan/test-d1-shim.mjs')).href);
    const w = await shim.loadWorker();
    const d1A = shim.makeD1();
    const d1B = shim.makeD1();

    // Test 1a: USER_KEYS only (no SCAN_KEY) must reject unauthenticated upload (401)
    const envUserOnly = { USER_KEYS: JSON.stringify({ shaun: 'SHAUNKEY_abcdef12' }), DB: d1A.DB };
    const rUnauth = await w.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', { method: 'POST', body: 'x' }), envUserOnly);
    const userKeysBypassBlocked = rUnauth.status === 401;

    // Test 1b: D1 shim + 2nd D1 instance (d1Ready per-DB, not module singleton)
    const envA = { SCAN_KEY: 'K12345678', DB: d1A.DB };
    const envB = { SCAN_KEY: 'K12345678', DB: d1B.DB };
    const rA = await w.fetch(new Request('https://scan.esh27.com/api/upload?session=.&name=..', {
      method: 'POST', body: 'abc',
      headers: { 'X-Key': 'K12345678', 'X-Meta': Buffer.from(JSON.stringify(['arr', 'bad'])).toString('base64url') }
    }), envA);
    const jA = await rA.json().catch(() => ({}));
    const rB = await w.fetch(new Request('https://scan.esh27.com/api/upload?session=s2&name=b.jpg', {
      method: 'POST', body: 'def', headers: { 'X-Key': 'K12345678' }
    }), envB);
    const jB = await rB.json().catch(() => ({}));

    const dotSegSafe = rA.status === 200 && jA.session !== '.' && jA.name !== '..' && jA.name !== '.';
    let metaArrayIgnored = false;
    try {
      const rowA = d1A.raw.prepare('SELECT meta_json FROM scan_frames LIMIT 1').get();
      if (rowA) {
        const parsed = JSON.parse(rowA.meta_json);
        metaArrayIgnored = parsed['0'] === undefined && parsed.uploader === 'ariel';
      }
    } catch (_) {}
    const secondDbWorks = rB.status === 200 && jB.ok === true;

    // Test 1c: scan_sw.js edge cases in VM
    const swSrc = fs.readFileSync(path.join(twinDir, 'scan/scan_sw.js'), 'utf8');
    const swCtx = vm.createContext({
      self: { location: { origin: 'https://scan.esh27.com' }, addEventListener() {}, skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => [] }, registration: {} },
      URL, atob, btoa, encodeURIComponent, Uint8Array, Promise, Date, String, JSON, Object, Math, Error, parseInt,
      fetch: async (u) => ({ ok: true, status: 200, url: u }),
    });
    vm.runInContext(swSrc, swCtx);
    let swNullSessionSafe = false;
    try { swNullSessionSafe = typeof swCtx.itemSession(null) === 'string' && swCtx.itemSession(null).length > 0; } catch (_) {}
    let swBadDataUrlSafe = false;
    try {
      const bytes = swCtx.dataUrlToBytes('not-a-valid-data-url@@@');
      swBadDataUrlSafe = bytes instanceof Uint8Array && bytes.byteLength === 0;
    } catch (_) {}
    let swMissingNameSafe = false;
    try {
      let lastUrl = '';
      swCtx.fetch = async (u) => { lastUrl = u; return { ok: true, status: 200 }; };
      await swCtx.uploadOne({ id: 'f1', dataUrl: 'data:image/jpeg;base64,AA==' }, '', 0);
      swMissingNameSafe = !/[?&]name=undefined(&|$)/.test(lastUrl);
    } catch (_) {}
    const swSyncGuarded = /self\.registration\s*&&\s*self\.registration\.sync/.test(swSrc);
    const swReadKeyFinally = /finally\s*\{\s*(?:if\s*\(db\)\s*)?db\.close\(\)/.test(swSrc);

    report.scanStack = {
      userKeysBypassBlocked, dotSegSafe, metaArrayIgnored, secondDbWorks,
      swNullSessionSafe, swBadDataUrlSafe, swMissingNameSafe, swSyncGuarded, swReadKeyFinally,
      rAStatus: rA.status, rBStatus: rB.status,
    };
    if (!userKeysBypassBlocked) findings.push('F155: worker_v3.js bypasses auth when USER_KEYS set without SCAN_KEY');
    if (!dotSegSafe) findings.push('F155: worker_v3.js cleanSeg allows single-dot "." or D1 shim failed (' + rA.status + ')');
    if (!metaArrayIgnored) findings.push('F155: worker_v3.js parseMeta spreads non-plain JSON array/string into D1 meta_json');
    if (!secondDbWorks) findings.push('F155: worker_v3.js d1Ready singleton or test-d1-shim fails on 2nd D1 instance (' + rB.status + ')');
    if (!swNullSessionSafe) findings.push('F155: scan_sw.js itemSession(null) throws TypeError');
    if (!swBadDataUrlSafe) findings.push('F155: scan_sw.js dataUrlToBytes throws on corrupt/missing-comma dataUrl');
    if (!swMissingNameSafe) findings.push('F155: scan_sw.js uploadOne sends literal name=undefined when item.name missing');
    if (!swSyncGuarded) findings.push('F155: scan_sw.js unguarded self.registration.sync.register');
    if (!swReadKeyFinally) findings.push('F155: scan_sw.js readKey() lacks try/finally db.close()');
  }

  // =========================================================================
  // 2. F156 — servers/esh27-mp/local-relay.mjs (live local WebSocket relay)
  // =========================================================================
  {
    const relayMod = await import(pathToFileURL(path.join(twinDir, 'servers/esh27-mp/local-relay.mjs')).href);
    const relaySrc = fs.readFileSync(path.join(twinDir, 'servers/esh27-mp/local-relay.mjs'), 'utf8');
    const net = require('net');
    const relay = await relayMod.createRelay({ port: 0, host: '127.0.0.1' });
    let unhandled = [];
    const onUnh = (e) => unhandled.push(String(e && e.message || e));
    process.on('unhandledRejection', onUnh);
    try {
      // Connect with malformed percent-encoded room name (%E0%A4%A)
      const malformedSafe = await new Promise((resolve) => {
        const sock = net.createConnection({ port: relay.port, host: '127.0.0.1' }, () => {
          sock.write(
            'GET /room/%E0%A4%A?n=test HTTP/1.1\r\n' +
            'Host: 127.0.0.1:' + relay.port + '\r\n' +
            'Upgrade: websocket\r\n' +
            'Connection: Upgrade\r\n' +
            'Origin: http://127.0.0.1:8080\r\n' +
            'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n' +
            'Sec-WebSocket-Version: 13\r\n\r\n'
          );
        });
        let got = '';
        const t = setTimeout(() => { sock.destroy(); resolve(false); }, 1200);
        sock.on('data', (d) => {
          got += d.toString('utf8');
          if (got.includes('101') || got.includes('400')) { clearTimeout(t); sock.destroy(); resolve(true); }
        });
        sock.on('error', () => { clearTimeout(t); resolve(false); });
      });
      await new Promise(r => setTimeout(r, 120));

      // Connect valid client and test kick with invalid close code (NaN / 99999)
      let kickBadCodeSafe = false;
      const roomName = 'r30test';
      const cli = await new Promise((resolve) => {
        const sock = net.createConnection({ port: relay.port, host: '127.0.0.1' }, () => {
          sock.write(
            `GET /room/${roomName}?n=p1 HTTP/1.1\r\n` +
            'Host: 127.0.0.1:' + relay.port + '\r\n' +
            'Upgrade: websocket\r\nConnection: Upgrade\r\nOrigin: http://127.0.0.1:8080\r\n' +
            'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'
          );
        });
        sock.once('data', () => resolve(sock));
        sock.on('error', () => resolve(null));
      });
      await new Promise(r => setTimeout(r, 80));
      const roomObj = relay.rooms.get(roomName);
      const firstWs = roomObj && roomObj.ctx.getWebSockets()[0];
      if (firstWs && firstWs.att && firstWs.att.id) {
        try {
          relay.kick(roomName, firstWs.att.id, 99999);
          kickBadCodeSafe = true;
        } catch (_) { kickBadCodeSafe = false; }
      }
      if (cli) cli.destroy();

      const hasInterleavedGuard = /if\s*\(\s*this\.frag\s*\)\s*\{\s*this\.fail\(1002\)/.test(relaySrc);
      const hasStopClosedMark = /for\s*\(\s*const\s+s\s+of\s+all\s*\)\s*\{\s*s\.closed\s*=\s*true/.test(relaySrc);
      const hasBufLimitGuard = /this\.buf\.length\s*>\s*MAX_FRAME/.test(relaySrc);

      report.localRelay = {
        malformedSafe, unhandledCount: unhandled.length, kickBadCodeSafe,
        hasInterleavedGuard, hasStopClosedMark, hasBufLimitGuard,
      };
      if (!malformedSafe || unhandled.length > 0) findings.push('F156: local-relay.mjs malformed %E0%A4%A room triggers uncaught URIError');
      if (!kickBadCodeSafe) findings.push('F156: local-relay.mjs Sock.close(99999) throws RangeError');
      if (!hasInterleavedGuard) findings.push('F156: local-relay.mjs allows interleaved op=1/2 while fragmented');
      if (!hasStopClosedMark) findings.push('F156: local-relay.mjs stop() destroys sockets before setting closed=true');
      if (!hasBufLimitGuard) findings.push('F156: local-relay.mjs lacks this.buf max-size guard');
    } finally {
      process.off('unhandledRejection', onUnh);
      await relay.stop();
    }
  }

  // =========================================================================
  // 3 & 4. F157 (ariel-car-{g4,v3,v2}) + F158 (adapters/lab 77..97 + aviation/maritime demos)
  // =========================================================================
  const { server, port } = await startStaticServer(twinDir);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const consoleErrs = [];
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        consoleErrs.push(m.text().slice(0, 220));
      }
    });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('internetdisconnected');
    });

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&p=r30test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForTimeout(700);

    // F157: Live GPU disposal verification for ariel-car-g4, v3, v2 using live THREE in browser
    const carSources = {
      g4: fs.readFileSync(path.join(twinDir, 'integration/world/lab/ariel-car-g4/57-ariel-car-g4.js'), 'utf8'),
      v3: fs.readFileSync(path.join(twinDir, 'integration/world/lab/ariel-car-v3/57-ariel-car-v3.js'), 'utf8'),
      v2: fs.readFileSync(path.join(twinDir, 'integration/world/lab/ariel-car-v2/57-ariel-car-v2.js'), 'utf8'),
    };
    report.arielCarLab = await page.evaluate((srcs) => {
      const T = window.THREE;
      function testCarVariant(name, code) {
        let reg = null;
        const fakeYZW = { register(p) { reg = p; } };
        const fakeCar = new T.Group();
        const origChild = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial());
        fakeCar.add(origChild);
        fakeCar.userData.wheels = [new T.Group()];
        const fakeScene = new T.Scene();
        fakeScene.add(fakeCar);
        const fakeWorld = { scene: fakeScene, S: { car: fakeCar } };
        const origS = window.S;
        window.S = fakeWorld.S;
        try {
          new Function('YZW', 'THREE', code)(fakeYZW, T);
          reg.init(fakeWorld);
          if (reg.update) reg.update(0.016);
          const mounted = fakeCar.children.find(c => c !== origChild);
          let geoTotal = 0, geoDisposed = 0, matTotal = 0, matDisposed = 0, texTotal = 0, texDisposed = 0;
          const seenG = new Set(), seenM = new Set(), seenT = new Set();
          if (mounted) {
            mounted.traverse(o => {
              if (o.geometry && !seenG.has(o.geometry)) {
                seenG.add(o.geometry); geoTotal++;
                const origD = o.geometry.dispose.bind(o.geometry);
                o.geometry.dispose = () => { geoDisposed++; origD(); };
              }
              const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
              for (const m of ms) {
                if (m && !seenM.has(m)) {
                  seenM.add(m); matTotal++;
                  const origMd = m.dispose.bind(m);
                  m.dispose = () => { matDisposed++; origMd(); };
                  for (const k of ['map', 'roughnessMap', 'metalnessMap', 'normalMap', 'envMap']) {
                    if (m[k] && !seenT.has(m[k])) {
                      seenT.add(m[k]); texTotal++;
                      const origTd = m[k].dispose.bind(m[k]);
                      m[k].dispose = () => { texDisposed++; origTd(); };
                    }
                  }
                }
              }
            });
          }
          reg.dispose();
          const worldCleaned = !('arielCar' in fakeWorld);
          const signedVolNullSafe = name !== 'v3' ? true : (() => {
            try { return window.ESHArielCar57 && window.ESHArielCar57.signedVolume(null) === 0; } catch (_) { return false; }
          })();
          origChild.geometry.dispose(); origChild.material.dispose();
          return {
            geoTotal, geoDisposed, matTotal, matDisposed, texTotal, texDisposed,
            worldCleaned, signedVolNullSafe,
            allDisposed: geoTotal > 0 && geoDisposed === geoTotal && matDisposed === matTotal && texDisposed === texTotal,
          };
        } finally {
          window.S = origS;
        }
      }
      return {
        g4: testCarVariant('g4', srcs.g4),
        v3: testCarVariant('v3', srcs.v3),
        v2: testCarVariant('v2', srcs.v2),
      };
    }, carSources);

    for (const k of ['g4', 'v3', 'v2']) {
      const r = report.arielCarLab[k];
      if (!r.allDisposed) findings.push(`F157: ariel-car-${k} dispose() leaks GPU resources (geo ${r.geoDisposed}/${r.geoTotal}, mat ${r.matDisposed}/${r.matTotal}, tex ${r.texDisposed}/${r.texTotal})`);
      if (!r.worldCleaned) findings.push(`F157: ariel-car-${k} dispose() leaves stale world.arielCar`);
      if (!r.signedVolNullSafe) findings.push(`F157: ariel-car-v3 signedVolume(null) throws`);
    }

    // F158a: Live InstancedMesh disposal test across all 10 Ha'Erez lab adapters + 77/79 null 2d context
    const labNames = [
      '85-haerez-bollards.js', '86-haerez-blue-gate.js', '87-haerez-white-fence.js',
      '88-haerez-pergola-led.js', '89-haerez-planters.js', '92-haerez-gate-pillars.js',
      '94-haerez-mailboxes.js', '95-haerez-curb-paint.js', '96-haerez-bike-rack.js',
      '97-haerez-tree-guards.js',
    ];
    const labSources = {};
    for (const f of labNames) labSources[f] = fs.readFileSync(path.join(twinDir, 'integration/world/adapters/lab', f), 'utf8');
    const texLabSources = {
      '77-givat-yona-graffiti-wall.js': fs.readFileSync(path.join(twinDir, 'integration/world/adapters/lab/77-givat-yona-graffiti-wall.js'), 'utf8'),
      '79-jonah-plaque.js': fs.readFileSync(path.join(twinDir, 'integration/world/adapters/lab/79-jonah-plaque.js'), 'utf8'),
    };
    report.haerezLab = await page.evaluate(({ labSources, texLabSources }) => {
      const T = window.THREE;
      const instResults = {};
      const origPlace = window.YZW_placeITM;
      window.YZW_placeITM = null;
      try {
        for (const [name, code] of Object.entries(labSources)) {
          let reg = null;
          const fakeYZW = { register(p) { reg = p; } };
          const sc = new T.Scene();
          new Function('YZW', 'THREE', code)(fakeYZW, T);
          reg.init({ scene: sc });
          let instTotal = 0, instDisposed = 0;
          sc.traverse(o => {
            if (o.isInstancedMesh) {
              instTotal++;
              const origD = o.dispose.bind(o);
              o.dispose = () => { instDisposed++; origD(); };
            }
          });
          reg.dispose();
          instResults[name] = { instTotal, instDisposed, ok: instTotal > 0 && instDisposed === instTotal };
        }
        // Test 77 & 79 with null 2d context
        const origCreate = document.createElement.bind(document);
        document.createElement = (tag) => {
          const el = origCreate(tag);
          if (tag === 'canvas') el.getContext = () => null;
          return el;
        };
        const ctxNullOk = {};
        try {
          for (const [name, code] of Object.entries(texLabSources)) {
            let reg = null;
            const fakeYZW = { register(p) { reg = p; } };
            const sc = new T.Scene();
            try {
              new Function('YZW', 'THREE', code)(fakeYZW, T);
              reg.init({ scene: sc });
              reg.dispose();
              ctxNullOk[name] = true;
            } catch (_) {
              ctxNullOk[name] = false;
            }
          }
        } finally {
          document.createElement = origCreate;
        }
        return { instResults, ctxNullOk };
      } finally {
        window.YZW_placeITM = origPlace;
      }
    }, { labSources, texLabSources });

    const leakingLab = Object.entries(report.haerezLab.instResults).filter(([, v]) => !v.ok).map(([k]) => k);
    if (leakingLab.length) findings.push(`F158: ${leakingLab.length}/10 Ha'Erez lab adapters leak InstancedMesh GPU buffers on dispose(): ${leakingLab.join(', ')}`);
    for (const [k, ok] of Object.entries(report.haerezLab.ctxNullOk)) {
      if (!ok) findings.push(`F158: ${k} crashes when canvas.getContext('2d') returns null`);
    }

    // F158b: aviation/demo.js & maritime/demo.js static + structural audit of live crash vectors
    const avDemo = fs.readFileSync(path.join(twinDir, 'aviation/demo.js'), 'utf8');
    const marDemo = fs.readFileSync(path.join(twinDir, 'maritime/demo.js'), 'utf8');
    const demoChecks = {
      avDateGuard: /Number\.isFinite\s*\(\s*_rawDate\.getTime\(\)\s*\)/.test(avDemo),
      avScnGuard: /Object\.prototype\.hasOwnProperty\.call\s*\(\s*SCN/.test(avDemo),
      avPoleGuard: /if\s*\(\s*l\s*<\s*1e-6/.test(avDemo),
      avResizeGuard: /Math\.max\s*\(\s*1\s*,\s*h\s*\)/.test(avDemo),
      avDispose: /dispose\s*\(\s*\)\s*\{/.test(avDemo),
      marHourGuard: /Number\.isFinite\s*\(\s*_hr\s*\)/.test(marDemo),
      marJoyGuard: /if\s*\(\s*!(?:m|joyC)\s*\|\|\s*m\s*<=\s*0\s*\)/.test(marDemo),
      marResizeGuard: /Math\.max\s*\(\s*1\s*,\s*innerHeight\s*\)/.test(marDemo),
      marDtClamp: /Math\.max\s*\(\s*0\s*,\s*Math\.min\s*\(\s*0\.1/.test(marDemo),
      marBoatClickGuard: /if\s*\(\s*!boat\s*\)\s*return/.test(marDemo),
    };
    report.demoChecks = demoChecks;
    for (const [k, ok] of Object.entries(demoChecks)) {
      if (!ok) findings.push(`F158: demo.js missing guard ${k}`);
    }

    await page.screenshot({ path: path.join(SHOTS, `dh30_world_${tag}.jpg`), type: 'jpeg', quality: 65 });
    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    if (faults.length) findings.push('Live world YZW.faults: ' + faults.join('; '));
    if (consoleErrs.length) findings.push('Live world consoleErrs: ' + consoleErrs.join('; '));
    await ctx.close();
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R30_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R30 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = findings.length === 0 ? 0 : 1;
})().catch(e => { console.error('DEEP_HUNT_R30 FATAL:', e); process.exit(2); });
