// Deep interactive bug hunt Round 29 (lane l029 — Continuous Base Packet 029)
// Targets 10 completely untouched runtime modules across r1-r28:
// 1. F151 (lab/cloud/{radar,fusion-addon,esh27-vision.worker,esh27-accounts.worker,esh27-scan.worker}.js + npc/worker/llm-proxy.js):
//    - radar.js: KV expirationTtl uses 60 * 864e5 (milliseconds = 5.18B seconds!) instead of 60 * 86400;
//      unprotected hf()/gh() reject entire Promise.all; unguarded JSON.parse on KV keys & null AI output.
//    - fusion-addon.js & esh27-vision.worker.js: fuse() divides by sw=0 (NaN/Infinity) when conf=0 or negative dist_m;
//      +o.confidence || 0.5 silently turns explicit 0 into 0.5; esh27-vision lacks safe getJ/syncScan JSON.parse,
//      inView finite lat/lon/heading guard, hasOwnProperty(RUN, t.type), and /task /radar /img query validation.
//    - esh27-accounts.worker.js: body(req) returns null/array on JSON null/[] causing 500 TypeError; eq(null,str) throws;
//      me() unguarded JSON.parse; cleanAvatar col() doesn't check typeof string; no password length cap; PUT allows empty name.
//    - esh27-scan.worker.js: clean('..') allows '..'/'.' path traversal in KV keys; okKey lacks string/non-empty env guard;
//      X-Meta accepts non-object JSON & uses deprecated escape().
//    - npc/worker/llm-proxy.js: ROLES[body.role] matches Object.prototype keys ('toString'/'constructor'!) passing auth/validation;
//      body=null throws 500; unbounded hits Map; unguarded env.AI.run loses CORS headers on error.
// 2. F152 (engine/proposal-v2-binary/tileworker-yzb6.js):
//    - parseContainer() lacks bounds/size checks (RangeError on short/corrupt buffer); decodeLo() crashes without TERR
//      and underflows tt when ln[i]<3; pitched() divides by L=0 (NaN); terrH() returns NaN on non-finite x/n or missing terr;
//      buildGround() crashes on stride<=0; buildRoads() negative TypedArray length on np[i]=0; handle(null)/geom OOB/types=null throw.
// 3. F153 (procgen/js/viewer.js + procgen/js/capture.js):
//    - viewer.js: buildBuildings() doubles DATA.blds and leaks geometry/material on every #lTruth toggle;
//      buildInstances() leaks InstancedMesh GPU buffers, truth materials, and pools CanvasTexture/PlaneGeometry/Material;
//      updCam/pick/pan divide by 0 when canvas 0x0; pinch zoom divides by d=0; loadGLBs divides by H<=0;
//      __triBudget/genCard/bldCard throw on missing entries; pointercancel/end leaves pinch0 stale.
//    - capture.js: URL.createObjectURL(img/blob) never revoked (multi-MB memory leak per photo);
//      #perm click registers duplicate watchPosition + deviceorientation listeners; unguarded localStorage + NaN S.n/accConf/sky.
// 4. F154 (webgpu-lab/js/lab.js):
//    - summarize(null, null, 0, null) throws TypeError; controls() leaks 5 DOM listeners (never removed in stop()) and
//      pinch zoom divides by d=0 poisoning CAM.dist=NaN; stop() leaks scene geometries/materials;
//      W()/H() divides by 0 when hidden; cpuWalk() goes OOB on seg++/seg-- and poisons state on NaN/negative dt.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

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
  const { server, port } = await startStaticServer(twinDir);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const findings = [];
  const report = { tag };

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

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&p=r29test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForTimeout(700);

    // =========================================================================
    // 1. F151 — Cloud workers (radar, fusion-addon, vision, accounts, scan) + llm-proxy
    // =========================================================================
    report.cloudWorkers = await page.evaluate(async () => {
      // Live import & execute radar.js against mock KV
      const radarMod = await import('../../lab/cloud/radar.js');
      const kvStore = new Map([
        ['status', '{corrupt json'],
        ['radar:latest', JSON.stringify({ date: '2026-12-03', fresh: 1, items: [{ src: 'gh', id: 'a/b' }], summary: '' })],
      ]);
      let savedTtl = null;
      const mockKV = {
        async get(k) { return kvStore.has(k) ? kvStore.get(k) : null; },
        async put(k, v, opt) { kvStore.set(k, v); if (k.startsWith('radar:2026-')) savedTtl = opt && opt.expirationTtl; },
      };
      let radarSummaryCorruptOk = false;
      try {
        await radarMod.radarSummary({ KV: mockKV, AI: { async run() { return null; } } }, 'm');
        radarSummaryCorruptOk = (savedTtl === 60 * 86400);
      } catch (e) { radarSummaryCorruptOk = false; }

      // Live import & execute npc/worker/llm-proxy.js (use plain req shim because browser Request strips forbidden 'origin' header)
      const llmMod = (await import('../../npc/worker/llm-proxy.js')).default;
      const mkReq = (ip, obj) => ({
        method: 'POST',
        headers: { get: k => ({ origin: 'https://esh27.com', 'content-type': 'application/json', 'cf-connecting-ip': ip }[k.toLowerCase()] || null) },
        async json() { return obj; },
      });
      let llmProtoBlocked = false, llmNullBodySafe = false;
      try {
        const r1 = await llmMod.fetch(mkReq('1.2.3.4', { role: 'toString', q: 'שלום' }), { AI: { async run() { return { response: 'oops' }; } } });
        llmProtoBlocked = (r1.status === 400);
      } catch (e) { llmProtoBlocked = false; }
      try {
        const r2 = await llmMod.fetch(mkReq('1.2.3.5', null), { AI: { async run() { return { response: 'ok' }; } } });
        llmNullBodySafe = (r2.status === 400);
      } catch (e) { llmNullBodySafe = false; }

      // Live import & execute lab/cloud/esh27-scan.worker.js
      const scanMod = (await import('../../lab/cloud/esh27-scan.worker.js')).default;
      let scanDotDotBlocked = false;
      try {
        const kvPutKeys = [];
        const req = new Request('https://scan.esh27.com/api/upload?session=..&name=..', {
          method: 'POST',
          headers: { 'X-Key': 'secret123' },
          body: new Uint8Array(1500),
        });
        const res = await scanMod.fetch(req, {
          SCAN_KEY: 'secret123',
          SCAN: { async put(k) { kvPutKeys.push(k); } },
        });
        scanDotDotBlocked = (res.status === 400 && kvPutKeys.length === 0);
      } catch (e) { scanDotDotBlocked = false; }

      // Live import & execute lab/cloud/esh27-accounts.worker.js
      const accMod = (await import('../../lab/cloud/esh27-accounts.worker.js')).default;
      let accNullBodySafe = false, accHugePwBlocked = false;
      try {
        const fakeDB = {
          prepare() {
            return {
              bind() { return this; },
              async run() { return { success: true }; },
              async first() { return null; },
              async all() { return { results: [] }; },
            };
          },
        };
        const reqNull = new Request('https://acc.esh27.com/api/signup', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: 'null',
        });
        const rNull = await accMod.fetch(reqNull, { DB: fakeDB });
        accNullBodySafe = (rNull.status === 400);

        const reqHuge = new Request('https://acc.esh27.com/api/signup', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: 'ariel_test', password: 'a'.repeat(500) }),
        });
        const rHuge = await accMod.fetch(reqHuge, { DB: fakeDB });
        accHugePwBlocked = (rHuge.status === 400);
      } catch (e) { accNullBodySafe = false; }

      // Source checks for fusion-addon.js + esh27-vision.worker.js + radar.js
      const [radSrc, fusSrc, visSrc] = await Promise.all([
        fetch('../../lab/cloud/radar.js').then(r => r.text()),
        fetch('../../lab/cloud/fusion-addon.js').then(r => r.text()),
        fetch('../../lab/cloud/esh27-vision.worker.js').then(r => r.text()),
      ]);
      const radarTtlFixed = /60\s*\*\s*86400/.test(radSrc) && !/60\s*\*\s*864e5/.test(radSrc);
      const fusionSwGuard = /if\s*\(\s*!\(sw\s*>\s*0\)\s*\)/.test(fusSrc) && /Number\.isFinite/.test(fusSrc);
      const visionHardened = /if\s*\(\s*!\(sw\s*>\s*0\)\s*\)/.test(visSrc) &&
        /hasOwnProperty\.call\(RUN/.test(visSrc) &&
        /Number\.isFinite\(pos\.lat\)/.test(visSrc) &&
        /\^\(latest\|\\d\{4\}-\\d\{2\}-\\d\{2\}\)\$/.test(visSrc);

      return {
        radarSummaryCorruptOk, savedTtl, radarTtlFixed,
        llmProtoBlocked, llmNullBodySafe,
        scanDotDotBlocked, accNullBodySafe, accHugePwBlocked,
        fusionSwGuard, visionHardened,
      };
    });

    if (!report.cloudWorkers.radarSummaryCorruptOk || !report.cloudWorkers.radarTtlFixed ||
        !report.cloudWorkers.llmProtoBlocked || !report.cloudWorkers.llmNullBodySafe ||
        !report.cloudWorkers.scanDotDotBlocked || !report.cloudWorkers.accNullBodySafe ||
        !report.cloudWorkers.accHugePwBlocked || !report.cloudWorkers.fusionSwGuard ||
        !report.cloudWorkers.visionHardened) {
      findings.push('F151_cloud_workers: ' + JSON.stringify(report.cloudWorkers));
    }

    // =========================================================================
    // 2. F152 — engine/proposal-v2-binary/tileworker-yzb6.js
    // =========================================================================
    report.yzb6Worker = await page.evaluate(async () => {
      const src = await fetch('../../engine/proposal-v2-binary/tileworker-yzb6.js').then(r => r.text());
      // Execute in browser (attaches to window.YZWorkerLocal)
      const prev = window.YZWorkerLocal;
      let handleNullSafe = false, geomOobSafe = false;
      try {
        (0, eval)(src);
        const api = window.YZWorkerLocal;
        const rNull = await api.handle(null);
        handleNullSafe = !!(rNull && rNull.ok === false);
        const rBad = await api.handle({ type: 'unknown' });
        geomOobSafe = !!(rBad && rBad.ok === false);
      } catch (e) { handleNullSafe = false; }
      window.YZWorkerLocal = prev;

      const guardsContainer = /byteLength\s*<\s*20/.test(src) && /20\s*\+\s*12\s*\*\s*n\s*>\s*buf\.byteLength/.test(src);
      const guardsPitchedL = /L\s*>\s*1e-6/.test(src);
      const guardsTerrH = /Number\.isFinite\(x\)/.test(src) && /Number\.isFinite\(n\)/.test(src);
      const guardsRoadsNp = /Math\.max\(0,\s*R\.np\[i\]\s*-\s*1\)/.test(src);
      const guardsStride = /Number\.isFinite\(stride\)\s*&&\s*stride\s*>\s*0/.test(src);
      const guardsLod0Tri = /Math\.max\(0,\s*ln\[i\]\s*-\s*2\)/.test(src);
      const guardsGeomOob = /if\s*\(\s*!S\s*\)\s*return/.test(src);

      return {
        handleNullSafe, geomOobSafe, guardsContainer, guardsPitchedL,
        guardsTerrH, guardsRoadsNp, guardsStride, guardsLod0Tri, guardsGeomOob,
      };
    });

    if (!report.yzb6Worker.handleNullSafe || !report.yzb6Worker.geomOobSafe || !report.yzb6Worker.guardsContainer ||
        !report.yzb6Worker.guardsPitchedL || !report.yzb6Worker.guardsTerrH || !report.yzb6Worker.guardsRoadsNp ||
        !report.yzb6Worker.guardsStride || !report.yzb6Worker.guardsLod0Tri || !report.yzb6Worker.guardsGeomOob) {
      findings.push('F152_tileworker_yzb6: ' + JSON.stringify(report.yzb6Worker));
    }

    // =========================================================================
    // 3. F153 — procgen/js/viewer.js + procgen/js/capture.js
    // =========================================================================
    report.procgen = await page.evaluate(async () => {
      const [vSrc, cSrc] = await Promise.all([
        fetch('../../procgen/js/viewer.js').then(r => r.text()),
        fetch('../../procgen/js/capture.js').then(r => r.text()),
      ]);
      const viewerResetsBldsAndDisposes = /DATA\.blds\.length\s*=\s*0/.test(vSrc) &&
        /disposeGroup/.test(vSrc) &&
        /m\.dispose\(\)/.test(vSrc) &&
        /d\s*>\s*1e-3/.test(vSrc) &&
        /if\s*\(\s*!\(w\s*>\s*0\s*&&\s*h\s*>\s*0\)\s*\)/.test(vSrc) &&
        /!\(H\s*>\s*0\)/.test(vSrc) &&
        /if\s*\(\s*!B\s*\)\s*return/.test(vSrc);
      const captureRevokesAndGuards = /URL\.revokeObjectURL/.test(cSrc) &&
        /clearWatch/.test(cSrc) &&
        /removeEventListener/.test(cSrc) &&
        /Number\.isFinite\(S\.n\)/.test(cSrc);
      return { viewerResetsBldsAndDisposes, captureRevokesAndGuards };
    });

    if (!report.procgen.viewerResetsBldsAndDisposes || !report.procgen.captureRevokesAndGuards) {
      findings.push('F153_procgen_viewer_capture: ' + JSON.stringify(report.procgen));
    }

    // =========================================================================
    // 4. F154 — webgpu-lab/js/lab.js
    // =========================================================================
    report.webgpuLab = await page.evaluate(async () => {
      const labMod = await import('../../webgpu-lab/js/lab.js');
      let summarizeNullSafe = false, summarizeNaNSafe = false;
      try {
        const s1 = labMod.summarize(null, null, 0, null);
        summarizeNullSafe = s1 && s1.n === 0 && s1.fps === 0 && s1.calls === 0 && s1.tris === 0;
        const s2 = labMod.summarize([16, NaN, 20], [2, NaN], 2, { calls: 5, tris: 100 });
        summarizeNaNSafe = s2 && Number.isFinite(s2.fps) && Number.isFinite(s2.mean) && Number.isFinite(s2.cpu50);
      } catch (e) { summarizeNullSafe = false; }

      const labSrc = await fetch('../../webgpu-lab/js/lab.js').then(r => r.text());
      const controlsCleanupAndPinch = /removeEventListener\(\s*'pointerdown'/.test(labSrc) &&
        /d\s*>\s*1e-3/.test(labSrc) &&
        /Math\.max\(1,\s*H\(\)\)/.test(labSrc) &&
        /seg\s*\+\s*1\s*<\s*segs\.n/.test(labSrc) &&
        /Number\.isFinite\(dt\)/.test(labSrc) &&
        /scene\.traverse/.test(labSrc);

      return { summarizeNullSafe, summarizeNaNSafe, controlsCleanupAndPinch };
    });

    if (!report.webgpuLab.summarizeNullSafe || !report.webgpuLab.summarizeNaNSafe || !report.webgpuLab.controlsCleanupAndPinch) {
      findings.push('F154_webgpu_lab: ' + JSON.stringify(report.webgpuLab));
    }

    // Live world sanity + visual screenshot
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `dh29_world_${tag}.jpg`), type: 'jpeg', quality: 65 });

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    if (faults.length) findings.push('YZW.faults: ' + JSON.stringify(faults));
    if (consoleErrs.length) findings.push('consoleErrs: ' + JSON.stringify(consoleErrs));

    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R29_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R29 (${tag}) ===`);
    console.log('FINDINGS:', findings.length);
    console.log(JSON.stringify(report, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(findings.length && tag === 'after' ? 1 : 0);
})();
