// Deep interactive bug hunt Round 42 (lane l029 — Continuous Base Packet 029)
// Targets weather engine + active world adapters + cloud helpers/relay + scan worker/SW:
// 1. F203 (weather/weather.js synced 3x + integration/world/adapters/20-weather.js):
//    - weather.js: speedToMs(10, 'toString') & presetWeather('toString') prototype lookup guards;
//      null opts in presetWeather/buildForecastUrl/buildHistoricalUrl/createCache/getWeather/getHistoricalDay;
//      cacheKey(kind, null/NaN, null/NaN), sampleAt(nonArray / [null], t), parseTime(NaN/null),
//      buildForecastUrl({ hours: NaN/-5 }), isDayApprox(NaN, NaN, NaN), 3-way byte sync;
//    - 20-weather.js: syncFog negative/NaN visibility must restore fog (not create 120m fog wall),
//      pull HE prototype guard, apply/init null guards.
// 2. F204 (active adapters: 60-audio.js, 30-atmo-lite.js, 32-atmosphere.js, 56-assets.js, 69-gates.js):
//    - 60-audio.js: dispose() must call A.au.dispose() (fixes AudioContext/listener/timer leak!),
//      MAP prototype guard ('toString'), update(NaN) must not poison A.envT permanently, double-init cleanup;
//    - 30-atmo-lite.js: dispose() disposes pools/lamps/stars GPU geo+mat+InstancedMesh & handles null world,
//      tier prototype guard ('toString'), update(NaN) guard, null lamp entries guard;
//    - 32-atmosphere.js: TIER prototype guard ('toString'), null lamp entries guard, dispose(null) guard;
//    - 56-assets.js: async init/dispose generation guard, div-by-0 scale guard, texture disposal;
//    - 69-gates.js: core.find('toString') ALIAS prototype guard, inBounds finite check, tick timer tracked in timers.tos.
// 3. F205 (lab/cloud/{frustum,fusion-addon,radar}.js + servers/esh27-mp/local-relay.mjs):
//    - frustum.js: visible(tiles, cam, null), wall-sampling k<=500 DoS cap on huge coords, non-finite ring/origin guard;
//    - radar.js: null items inside hf/gh response arrays don't discard valid items, rep.date format guard;
//    - fusion-addon.js: viewPrompt({ buildings: null }) & missing env.KV guards;
//    - local-relay.mjs: createRelay(null), Sock.serializeAttachment(undefined), malformed Host / //evil.com toReq guard,
//      Windows path.resolve CLI check.
// 4. F206 (scan/worker_v3.js + scan/scan_sw.js):
//    - worker_v3.js: fetch(req, null) must not crash into 503 WORKER_GUARDED_EXCEPTION,
//      /api/frame sanitizes non-image Content-Type (blocks text/html & image/svg+xml XSS), parseMeta size cap;
//    - scan_sw.js: metaB64Url(circular) safe fallback, itemSession non-string guard, uploadOne non-plain meta guard.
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
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.hdr': 'application/octet-stream',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let rel;
      try { rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, ''); }
      catch (_) { res.writeHead(400); res.end('Bad URL'); return; }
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

const TWIN = path.resolve(__dirname, '../../..');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

async function testF203() {
  const fails = [];
  const wx = await import(pathToFileURL(path.join(TWIN, 'weather/weather.js')).href + '?r42=' + Date.now());
  try {
    let threw = false;
    try { wx.speedToMs(10, 'constructor'); } catch (_) { threw = true; }
    if (!threw) fails.push('weather:speedToMs(10,constructor) accepted prototype property instead of throwing');
  } catch (e) { fails.push('weather:speedToMs err: ' + e.message); }
  try {
    const pw = wx.presetWeather('toString');
    if (!pw || pw.source !== 'preset:calm-clear' || !Number.isFinite(pw.current.temp_c)) {
      fails.push('weather:presetWeather(toString) polluted by Object.prototype (source=' + (pw && pw.source) + ', temp=' + (pw && pw.current && pw.current.temp_c) + ')');
    }
  } catch (e) { fails.push('weather:presetWeather(toString) throws: ' + e.message); }
  try {
    const pw2 = wx.presetWeather('calm-clear', null);
    if (!pw2 || !pw2.current) fails.push('weather:presetWeather(null opts) invalid');
  } catch (e) { fails.push('weather:presetWeather(null opts) throws: ' + e.message); }
  try {
    const ck = wx.cacheKey('fc', null, NaN);
    if (typeof ck !== 'string' || /NaN/.test(ck)) fails.push('weather:cacheKey(null,NaN) invalid: ' + ck);
  } catch (e) { fails.push('weather:cacheKey(null,NaN) throws: ' + e.message); }
  try {
    const s1 = wx.sampleAt('not-an-array', 1000);
    const s2 = wx.sampleAt([null, undefined], 1000);
    if (s1 !== null || s2 !== null) fails.push('weather:sampleAt(bad) non-null');
  } catch (e) { fails.push('weather:sampleAt(bad) throws: ' + e.message); }
  try {
    const u = wx.buildForecastUrl({ lat: 31.8, lon: 34.65, hours: NaN });
    if (/forecast_hours=(NaN|-)/.test(u)) fails.push('weather:buildForecastUrl(hours=NaN) emitted bad param: ' + u);
  } catch (e) { fails.push('weather:buildForecastUrl(hours=NaN) throws: ' + e.message); }
  try {
    const c = wx.createCache(null);
    if (!c || c.get('x', 1000) !== null) fails.push('weather:createCache(null) invalid');
  } catch (e) { fails.push('weather:createCache(null) throws: ' + e.message); }
  try {
    let threw = false;
    try { wx.normalizeOpenMeteo({ current: { time: NaN, temperature_2m: 20 } }); } catch (_) { threw = true; }
    if (!threw) fails.push('weather:normalizeOpenMeteo(time=NaN) accepted NaN timestamp');
  } catch (e) { fails.push('weather:normalizeOpenMeteo err: ' + e.message); }
  try {
    const w0 = fs.readFileSync(path.join(TWIN, 'weather/weather.js'));
    for (const rel of ['integration/world/mods/weather/weather.js', 'preview/world/mods/weather/weather.js']) {
      if (Buffer.compare(fs.readFileSync(path.join(TWIN, rel)), w0) !== 0) fails.push('weather:sync drift ' + rel);
    }
  } catch (e) { fails.push('weather:sync check err: ' + e.message); }
  // 20-weather.js syncFog negative/NaN visibility
  try {
    delete require.cache[require.resolve(path.join(TWIN, 'integration/world/adapters/20-weather.js'))];
    const w20 = require(path.join(TWIN, 'integration/world/adapters/20-weather.js'));
    const world = { weather: { visibility: -50 }, scene: { fog: { near: 300, far: 1500 } }, player: { mode: 'walk' } };
    w20.syncFog(world);
    if (world.scene.fog.far !== 1500) fails.push('20-weather:syncFog(visibility=-50) shrunk fog.far to ' + world.scene.fog.far);
    w20.restoreFog(world);
  } catch (e) { fails.push('20-weather:syncFog err: ' + e.message); }
  return { fails };
}

function testF204() {
  const fails = [];
  const a60 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/60-audio.js'), 'utf8');
  if (!/A\.au\.dispose\s*\(/.test(a60)) fails.push('60-audio:dispose() never calls A.au.dispose() (AudioContext/listener/timer leak)');
  if (!/hasOwnProperty\.call\s*\(\s*MAP/.test(a60)) fails.push('60-audio:MAP[mode] missing hasOwnProperty prototype guard');
  if (!/Number\.isFinite\s*\(\s*dt\s*\)/.test(a60)) fails.push('60-audio:update(dt) missing NaN guard (poisons A.envT permanently)');

  const a30 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/30-atmo-lite.js'), 'utf8');
  if (!/A\.pools\.geometry\.dispose/.test(a30) || !/A\.stars\.geometry\.dispose/.test(a30)) {
    fails.push('30-atmo-lite:dispose() leaks pools/lamps/stars GPU geometry & material');
  }
  if (!/hasOwnProperty\.call/.test(a30)) fails.push('30-atmo-lite:rebuildLamps tier lookup missing hasOwnProperty guard');
  if (!/Number\.isFinite\s*\(\s*dt\s*\)/.test(a30)) fails.push('30-atmo-lite:update(dt) missing NaN guard (poisons A.lampT)');

  const a32 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/32-atmosphere.js'), 'utf8');
  if (!/hasOwnProperty\.call\s*\(\s*TIER/.test(a32)) fails.push('32-atmosphere:TIER lookup missing hasOwnProperty guard');
  if (/if\s*\(world\.providers\.lamps\s*&&\s*world\.providers\.lamps\.length\)\s*return\s*world\.providers\.lamps\.slice\(0,\s*1500\)\.map\(l\s*=>\s*\(\{\s*x:\s*l\.x/.test(a32)) {
    fails.push('32-atmosphere:lamps() crashes on null entries in world.providers.lamps');
  }
  if (/dispose\s*\(world\)\s*\{[^}]*world\.scene\.traverse/.test(a32) && !/world\s*&&\s*world\.scene/.test(a32)) {
    fails.push('32-atmosphere:dispose(null) crashes accessing world.scene');
  }

  const a56 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/56-assets.js'), 'utf8');
  if (!/S\.gen/.test(a56)) fails.push('56-assets:async init() missing generation guard against dispose() race');
  if (/4\.3\s*\/\s*Math\.max\(\s*sz\.x\s*,\s*sz\.z\s*\)/.test(a56)) fails.push('56-assets:scale div-by-0 when sz.x===0 && sz.z===0');

  // 69-gates.js
  delete require.cache[require.resolve(path.join(TWIN, 'integration/world/adapters/69-gates.js'))];
  const g69 = require(path.join(TWIN, 'integration/world/adapters/69-gates.js'));
  const g69Src = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/69-gates.js'), 'utf8');
  if (!/hasOwnProperty\.call\s*\(\s*ALIAS/.test(g69Src)) fails.push('69-gates:ALIAS lookup missing hasOwnProperty prototype guard');
  if (g69.inBounds({ x: NaN, z: 0 }, { minx: -10, maxx: 10, minz: -10, maxz: 10 }) !== false) fails.push('69-gates:inBounds(NaN) != false');
  if (!/timers\.tos\.push\(setTimeout\(tick/.test(g69Src)) fails.push('69-gates:go() setTimeout(tick, 80) not tracked in timers.tos for dispose()');

  return { fails };
}

async function testF205() {
  const fails = [];
  // frustum.js
  const fr = await import(pathToFileURL(path.join(TWIN, 'lab/cloud/frustum.js')).href + '?r42=' + Date.now());
  const sampleTiles = new Map([['0_0', { o: [165000, 634000], b: [{ i: 'b1', h: 100, r: [0, 0, 100, 0, 0, 100, -100, 0] }] }]]);
  try {
    const r = fr.visible(sampleTiles, { E: 165000, N: 633980, heading: 0, hfov: 60 }, null);
    if (!Array.isArray(r)) fails.push('frustum:visible(opts=null) non-array');
  } catch (e) { fails.push('frustum:visible(opts=null) throws: ' + e.message); }
  const frSrc = fs.readFileSync(path.join(TWIN, 'lab/cloud/frustum.js'), 'utf8');
  if (!/Math\.min\s*\(\s*\d+\s*,\s*Math\.max\s*\(\s*1\s*,\s*Math\.ceil/.test(frSrc)) {
    fails.push('frustum:visible() wall sampling k uncapped (DoS on huge coord delta)');
  } else {
    const hugeTiles = new Map([['0_0', { o: [165000, 634000], b: [{ i: 'huge', h: 100, r: [0, 0, 1e9, 0, 0, 100, -1e9, 0] }] }]]);
    const t0 = Date.now();
    fr.visible(hugeTiles, { E: 165000, N: 633980, heading: 0, hfov: 60 }, { range: 1e10 });
    if (Date.now() - t0 > 1000) fails.push('frustum:visible() huge wall took >1s');
  }

  // radar.js
  const rad = await import(pathToFileURL(path.join(TWIN, 'lab/cloud/radar.js')).href + '?r42=' + Date.now());
  const origFetch = global.fetch;
  try {
    global.fetch = async (u) => {
      if (/huggingface/.test(u)) return new Response(JSON.stringify([null, { id: 'ok/model', likes: 5 }]), { status: 200 });
      return new Response(JSON.stringify({ items: [null, { full_name: 'ok/repo', stargazers_count: 50 }] }), { status: 200 });
    };
    const kvStore = new Map();
    const kv = { async get(k) { return kvStore.get(k) ?? null; }, async put(k, v) { kvStore.set(k, v); } };
    const rep = await rad.radar({ KV: kv }, 'm', true);
    if (!rep || rep.scanned === 0) fails.push('radar:null entry in HF/GH list wiped all valid items (scanned=' + (rep && rep.scanned) + ')');
  } catch (e) { fails.push('radar:null item test throws: ' + e.message); }
  finally { global.fetch = origFetch; }

  // fusion-addon.js
  const faSrc = fs.readFileSync(path.join(TWIN, 'lab/cloud/fusion-addon.js'), 'utf8');
  if (/if\s*\(\s*!v\s*\|\|\s*!v\.buildings\.length\s*\)/.test(faSrc)) {
    fails.push('fusion-addon:viewPrompt() crashes when v.buildings is null/missing');
  }
  if (!/!env\s*\|\|\s*!env\.KV/.test(faSrc)) {
    fails.push('fusion-addon:ashKeys/fuse missing env.KV guard');
  }

  // local-relay.mjs
  const lrSrc = fs.readFileSync(path.join(TWIN, 'servers/esh27-mp/local-relay.mjs'), 'utf8');
  const lrMod = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-mp/local-relay.mjs')).href + '?r42=' + Date.now());
  try {
    const rel = await lrMod.createRelay(null);
    await rel.stop();
  } catch (e) { fails.push('local-relay:createRelay(null) throws: ' + e.message); }
  if (/serializeAttachment\(a\)\s*\{\s*this\.att\s*=\s*JSON\.parse\(JSON\.stringify\(a\)\)/.test(lrSrc)) {
    fails.push('local-relay:Sock.serializeAttachment(undefined) throws SyntaxError');
  }
  if (/new Request\('http:\/\/'\s*\+\s*\(req\.headers\.host/.test(lrSrc)) {
    fails.push('local-relay:toReq() unguarded string concat with req.headers.host (malformed Host / //evil.com risk)');
  }

  return { fails };
}

async function testF206() {
  const fails = [];
  // scan/worker_v3.js
  const wv3Src = fs.readFileSync(path.join(TWIN, 'scan/worker_v3.js'), 'utf8');
  const wv3 = (await import('data:text/javascript;base64,' + Buffer.from(wv3Src).toString('base64'))).default;
  try {
    const r = await wv3.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', { method: 'POST', body: 'x' }), null);
    const j = await r.json();
    if (j && j.code === 'WORKER_GUARDED_EXCEPTION') fails.push('worker_v3:fetch(/api/upload,null) crashed into WORKER_GUARDED_EXCEPTION');
  } catch (e) { fails.push('worker_v3:fetch(/api/upload,null) throws: ' + e.message); }
  try {
    const { makeD1 } = await import(pathToFileURL(path.join(TWIN, 'scan/test-d1-shim.mjs')).href);
    const d1 = makeD1();
    const KEY = 'K12345678', ADMIN = 'ADMIN_secret_0123456789abcdef';
    const env = { SCAN_KEY: KEY, PROFILE_ADMIN_KEY: ADMIN, DB: d1.DB };
    await wv3.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=x.html', {
      method: 'POST', body: '<script>alert(1)</script>',
      headers: { 'X-Key': KEY, 'Content-Type': 'text/html' },
    }), env);
    const rF = await wv3.fetch(new Request('https://scan.esh27.com/api/frame?session=s1&name=x.html', {
      headers: { 'X-Admin-Key': ADMIN },
    }), env);
    const ct = rF.headers.get('content-type') || '';
    if (/text\/html|svg/i.test(ct)) fails.push('worker_v3:/api/frame served dangerous Content-Type: ' + ct);
  } catch (e) { fails.push('worker_v3:/api/frame MIME test err: ' + e.message); }

  // scan/scan_sw.js
  const swCode = fs.readFileSync(path.join(TWIN, 'scan/scan_sw.js'), 'utf8');
  try {
    const ctx = vm.createContext({
      self: { location: { origin: 'https://scan.esh27.com' }, addEventListener() {} },
      URL, atob, btoa, encodeURIComponent, Uint8Array, Promise, Date, String, JSON, Object, Math, Error, parseInt,
      fetch: async (u, opt) => ({ ok: true, status: 200, u, opt }),
    });
    vm.runInContext(swCode, ctx);
    const circ = {}; circ.self = circ;
    try {
      const enc = ctx.metaB64Url(circ);
      if (typeof enc !== 'string' || !enc.length) fails.push('scan_sw:metaB64Url(circular) empty');
    } catch (e) { fails.push('scan_sw:metaB64Url(circular) throws: ' + e.message); }
    const sess = ctx.itemSession({ session: { bad: 1 } });
    if (/\[object/.test(String(sess))) fails.push('scan_sw:itemSession(obj) returned ' + sess);
    let capturedOpt = null;
    ctx.fetch = async (u, opt) => { capturedOpt = opt; return { ok: true, status: 200 }; };
    await ctx.uploadOne({ id: '1', name: 'a.jpg', dataUrl: 'data:image/jpeg;base64,AA==', meta: 'badstring' }, '', 0);
    const decodedMeta = JSON.parse(Buffer.from(capturedOpt.headers['X-Meta'], 'base64url').toString('utf8'));
    if ('0' in decodedMeta) fails.push('scan_sw:uploadOne(meta=string) spread string chars into meta keys');
  } catch (e) { fails.push('scan_sw:vm test err: ' + e.message); }

  return { fails };
}

async function runLiveBrowser() {
  const { server, port } = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    headless: true, executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const live = { world: {} };
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        errs.push(m.text().slice(0, 180));
      }
    });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForTimeout(1000);
    const probe = await page.evaluate(async () => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : 0, gatesProtoOk: false, atmoDisposeOk: false, audioToggleOk: false, wxNegVisOk: false };
      if (window.YZGates && YZGates.core) {
        try { out.gatesProtoOk = YZGates.core.find('toString') === null && YZGates.core.inBounds({ x: NaN, z: 0 }, { minx: -10, maxx: 10, minz: -10, maxz: 10 }) === false; }
        catch (_) { out.gatesProtoOk = false; }
      }
      // Verify 20-weather negative visibility does not shrink fog.far
      try {
        const w = YZW.world;
        const origVis = w.weather.visibility, origFar = w.scene.fog ? w.scene.fog.far : 0;
        w.weather.visibility = -50;
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        out.wxNegVisOk = !w.scene.fog || w.scene.fog.far >= origFar - 1;
        w.weather.visibility = origVis;
      } catch (_) { out.wxNegVisOk = false; }
      // Verify audio disable + re-enable cleanly disposes and recreates without duplicate #yzSnd
      try {
        YZW.enable('audio', false, true);
        await new Promise(r => setTimeout(r, 80));
        const cntOff = document.querySelectorAll('#yzSnd').length;
        await YZW.enable('audio', true, true);
        await new Promise(r => setTimeout(r, 150));
        const cntOn = document.querySelectorAll('#yzSnd').length;
        out.audioToggleOk = cntOff === 0 && cntOn === 1;
      } catch (_) { out.audioToggleOk = false; }
      // Verify atmo-lite disable + re-enable clean
      try {
        YZW.enable('atmo-lite', false, true);
        await new Promise(r => setTimeout(r, 80));
        await YZW.enable('atmo-lite', true, true);
        await new Promise(r => setTimeout(r, 100));
        out.atmoDisposeOk = !!(window.YZAtmoLite && YZAtmoLite.pools && YZAtmoLite.lamps && YZAtmoLite.stars);
      } catch (_) { out.atmoDisposeOk = false; }
      return out;
    });
    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh42_world_after.jpg'), type: 'jpeg', quality: 60 });
    }
    live.world = { ...probe, errs };
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  return live;
}

(async () => {
  const f203 = await testF203();
  const f204 = testF204();
  const f205 = await testF205();
  const f206 = await testF206();
  const live = await runLiveBrowser();
  const findings = [
    ...f203.fails.map(x => 'F203: ' + x),
    ...f204.fails.map(x => 'F204: ' + x),
    ...f205.fails.map(x => 'F205: ' + x),
    ...f206.fails.map(x => 'F206: ' + x),
  ];
  if (live.world.faults > 0) findings.push('LIVE: world faults=' + live.world.faults);
  if (live.world.errs && live.world.errs.length) findings.push('LIVE: world errs=' + live.world.errs.join(' | '));
  if (!live.world.gatesProtoOk) findings.push('F204-LIVE: YZGates proto/inBounds check failed');
  if (!live.world.wxNegVisOk) findings.push('F203-LIVE: 20-weather negative visibility shrunk fog');
  if (!live.world.audioToggleOk) findings.push('F204-LIVE: 60-audio toggle failed');
  if (!live.world.atmoDisposeOk) findings.push('F204-LIVE: 30-atmo-lite toggle failed');

  const out = { tag, f203, f204, f205, f206, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R42_RESULTS.json'), JSON.stringify(out, null, 2));
  console.log(`=== DEEP HUNT R42 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(out, null, 2));
  process.exit(tag === 'after' && findings.length > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
