// Deep interactive bug hunt Round 32 (lane l029 — Continuous Base Packet 029)
// Targets untouched runtime modules across r1-r31 + live release-gate blocker:
// 1. F163 (integration/world/adapters/15-sea-lod-governor.js + 67-globe.js release-gate blocker):
//    - 67-globe.js uses forbidden CSS `backdrop-filter:blur(8px)` which LIVE-FAILS studio-release-gate.js!
//    - 15-sea-lod-governor.js: prototype lookup `TIER_PROFILES['toString']` throws TypeError;
//      null options/stats (`buildSingleRingGeometry(r,null,null)`, `buildSeaLodMeshSet('low',null)`,
//      `governSceneBudget(null,null)`, `controller.update(null,null)`) throw TypeError;
//      invalid ringSpec (`null`, `cells<=0`, `halfExtentM<=0`, `innerHoleCells>=cells`) crashes/NaN;
//      negative nonSeaTriangles/nonSeaDrawCalls accepted; createHostDescriptor double-init leaks
//      previous instance & never unsubscribes `quality:tier` listener on dispose().
// 2. F164 (tools/studio-release-gate.js + tools/wire_adapters_into_index.mjs):
//    - studio-release-gate.js: uncaught throws on missing/corrupt/null JSON in auditVersionManifest &
//      auditHaerezPilotGroundTruth; missing/NaN history `build` silently passes AND poisons `prevBuild=NaN`
//      bypassing all subsequent out-of-order builds; 6 silent-pass NaN/undefined bypasses in
//      auditHaerezPilotGroundTruth (n_independent_sources, sigma_floors, sigma_pos_m, sigma_ground_m,
//      roof_asl_m, bare_earth_dtm_effective_sigma_m).
//    - wire_adapters_into_index.mjs: Windows CLI entry-point broken (`'file://' + process.argv[1]`);
//      wireHtmlString(null) crashes; HTML comments false-match adapters; fails to keep
//      14-drawcall-coalescer-120gate.js LAST when it already exists and another adapter is missing.
// 3. F165 (adapters/lab/{84-haerez-bins,93-haerez-electric-cabinet,19-sean-heights,71,72,75,76,78,80,81}.js
//          + adapters/90-pending.js):
//    - 84-haerez-bins.js leaks 3/3 InstancedMesh GPU instance buffers in dispose() and crashes on null world.
//    - 93-haerez-electric-cabinet.js & 71/72/75/76/78/80/81 crash on null world when YZW_placeITM is absent.
//    - 19-sean-heights.js crashes if `location` is undefined and uses prototype-unsafe `cur[id]`.
//    - 90-pending.js crashes with ReferenceError if `YZW` is undefined.
// 4. F166 (scan/walk-src.html + scan/scan-site.html — untouched mobile field scanner apps):
//    - Live crash: pressing #go before GPS lock with level phone triggers autoShoot -> shoot() ->
//      TypeError on S.pos.lat!
//    - Live crash: advance(np) when S.track is empty throws TypeError on last.lon!
//    - Live leak: when camera permission is denied in #begin, sensors() is called TWICE (duplicate
//      watchPosition, duplicate orientation/motion listeners, duplicate 120ms frame intervals)!
//    - Duplicate `track` key in `S` object literal; moveLL(lat=90) produces Infinity; dirName(NaN) returns undefined;
//      drawHud/drawMap/still lack null 2d-ctx & zero-dimension guards; demo double-click leaks interval;
//      scan-site.html embeds stale unfixed measure-site.js (apply w=0 Infinity, stats([5]) NaN,
//      draw() div-by-0 when hidden, ImageBitmap GPU leak on reload).
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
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
  // 1. F163 — 15-sea-lod-governor.js + 67-globe.js release-gate blocker
  // =========================================================================
  {
    const gateMod = require(path.join(twinDir, 'tools/studio-release-gate.js'));
    const uRes = gateMod.auditUnifiedAdaptersAndIpSafety(twinDir);
    if (!uRes.ok) findings.push(`F163: studio-release-gate adapter audit failed: ${uRes.errors.join('; ')}`);

    const gov = require(path.join(twinDir, 'integration/world/adapters/15-sea-lod-governor.js'));
    let protoSafe = false;
    try {
      const m = gov.buildSeaLodMeshSet('toString');
      const g = gov.governSceneBudget({ tier: 'constructor' });
      protoSafe = m && m.tier === 'low' && g && g.appliedSeaTier === 'low';
    } catch (_) { protoSafe = false; }
    if (!protoSafe) findings.push('F163: 15-sea-lod-governor prototype lookup (toString/constructor) throws');

    let nullOptsSafe = false;
    try {
      const r0 = gov.buildSingleRingGeometry(gov.TIER_PROFILES.low.rings[0], null, null);
      const m0 = gov.buildSeaLodMeshSet('low', null);
      const g0 = gov.governSceneBudget(null, null);
      const w0 = {};
      const c0 = gov.attachGovernorToWorld(w0);
      const u0 = c0.update(null, null);
      c0.dispose();
      nullOptsSafe = !!(r0 && m0 && g0 && u0 && !r0.boundingSphere.hasNaN);
    } catch (_) { nullOptsSafe = false; }
    if (!nullOptsSafe) findings.push('F163: 15-sea-lod-governor throws on null options/stats/center');

    let badRingSafe = false;
    try {
      const b1 = gov.buildSingleRingGeometry(null);
      const b2 = gov.buildSingleRingGeometry({ id: 'z', cells: 0, halfExtentM: 100 });
      const b3 = gov.buildSingleRingGeometry({ id: 'neg', cells: -4, halfExtentM: -50 });
      const b4 = gov.buildSingleRingGeometry({ id: 'hole', cells: 8, innerHoleCells: 16, halfExtentM: 100 });
      badRingSafe = [b1, b2, b3, b4].every(r => r && Number.isFinite(r.cellSizeM) && r.cellSizeM > 0 && !r.boundingSphere.hasNaN && Number.isFinite(r.triangleCount) && r.triangleCount >= 0);
    } catch (_) { badRingSafe = false; }
    if (!badRingSafe) findings.push('F163: 15-sea-lod-governor buildSingleRingGeometry crashes or emits NaN/Infinity on bad ringSpec');

    let negStatsClamped = false;
    try {
      const gNeg = gov.governSceneBudget({ nonSeaTriangles: -50000, nonSeaDrawCalls: -10 });
      negStatsClamped = gNeg.nonSeaTriangles >= 0 && gNeg.drawCallsAfter >= gNeg.seaMeshSet.drawCalls;
    } catch (_) { negStatsClamped = false; }
    if (!negStatsClamped) findings.push('F163: 15-sea-lod-governor governSceneBudget accepts negative nonSeaTriangles/nonSeaDrawCalls');

    let lifecycleClean = false;
    try {
      const desc = gov.createHostDescriptor();
      const listeners = new Set();
      const hostApi = {
        on(ev, fn) { listeners.add(fn); return () => listeners.delete(fn); },
        off(ev, fn) { listeners.delete(fn); },
        emit() {},
      };
      const w1 = {}, w2 = {};
      desc.init(w1, hostApi);
      desc.init(w2, hostApi);
      const afterDouble = listeners.size;
      const w1Cleaned = !('seaLodGovernor' in w1);
      desc.dispose();
      const afterDispose = listeners.size;
      lifecycleClean = afterDouble === 1 && w1Cleaned && afterDispose === 0 && !('seaLodGovernor' in w2);
    } catch (_) { lifecycleClean = false; }
    if (!lifecycleClean) findings.push('F163: 15-sea-lod-governor createHostDescriptor leaks previous instance or quality:tier listener on double-init/dispose');

    report.seaLodAndGlobe = { releaseGateOk: uRes.ok, protoSafe, nullOptsSafe, badRingSafe, negStatsClamped, lifecycleClean };
  }

  // =========================================================================
  // 2. F164 — tools/studio-release-gate.js + tools/wire_adapters_into_index.mjs
  // =========================================================================
  {
    const gateMod = require(path.join(twinDir, 'tools/studio-release-gate.js'));
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh32-gate-'));

    // 2a. Missing / null JSON handling
    let missingSafe = false;
    try {
      const r1 = gateMod.auditVersionManifest(path.join(tmpDir, 'nope.json'));
      const nullPath = path.join(tmpDir, 'null.json');
      fs.writeFileSync(nullPath, 'null', 'utf8');
      const r2 = gateMod.auditVersionManifest(nullPath);
      const r3 = gateMod.auditHaerezPilotGroundTruth(nullPath, nullPath);
      missingSafe = r1 && r1.ok === false && r2 && r2.ok === false && r3 && r3.ok === false;
    } catch (_) { missingSafe = false; }
    if (!missingSafe) findings.push('F164: studio-release-gate throws uncaught error on missing/null JSON');

    // 2b. History NaN build bypass
    let historyNanRejected = false;
    try {
      const vPath = path.join(tmpDir, 'ver.json');
      fs.writeFileSync(vPath, JSON.stringify({
        semver: '0.5.0', build_number: 32, commit: 'abcdef1',
        history: [
          { version: '0.5.0', build: 32 },
          { version: '0.4.9' }, // missing build -> prevBuild becomes NaN!
          { version: '0.4.8', build: 99 }, // out-of-order build silently passes if prevBuild is NaN!
        ],
      }), 'utf8');
      const rv = gateMod.auditVersionManifest(vPath);
      historyNanRejected = rv && rv.ok === false && rv.errors.length >= 2;
    } catch (_) { historyNanRejected = false; }
    if (!historyNanRejected) findings.push('F164: studio-release-gate auditVersionManifest allows missing/NaN history build and poisons monotonicity check');

    // 2c. Silent-pass undefined/NaN bypasses in auditHaerezPilotGroundTruth
    let pilotNanRejected = false;
    try {
      const pPath = path.join(tmpDir, 'pilot.json');
      const dPath = path.join(tmpDir, 'dtm.json');
      const baseRec = {
        pilot_id: 'ASH-PLT-01', extrusion_datum: 'AGL', height_agl_m: 12,
        sigma_height_m: 0.5, ground_dtm_asl_m: 10,
        // roof_asl_m omitted (undefined!), n_independent_sources omitted, sigma_floors omitted, sigma_pos_m omitted, sigma_ground_m omitted!
        primary_source_url: 'https://example.com/1', secondary_source_url: 'https://example.com/2',
        approved_for_tile_injection: true, truth_tier: 1, floors_canonical: 4,
      };
      fs.writeFileSync(pPath, JSON.stringify({ buildings: [baseRec] }), 'utf8');
      fs.writeFileSync(dPath, JSON.stringify({ uncertainty: {} }), 'utf8'); // bare_earth_dtm_effective_sigma_m omitted!
      const rp = gateMod.auditHaerezPilotGroundTruth(pPath, dPath);
      const errText = (rp.errors || []).join(' | ');
      pilotNanRejected = rp && rp.ok === false
        && /roof_asl_m/.test(errText)
        && /n_independent_sources|n>=2/.test(errText)
        && /sigma_floors/.test(errText)
        && /sigma_pos_m/.test(errText)
        && /sigma_ground_m/.test(errText)
        && /DTM sigma/i.test(errText);
    } catch (_) { pilotNanRejected = false; }
    if (!pilotNanRejected) findings.push('F164: studio-release-gate auditHaerezPilotGroundTruth silently passes undefined/NaN roof_asl_m, n_independent_sources, sigmas, and DTM sigma');

    fs.rmSync(tmpDir, { recursive: true, force: true });

    // 2d. tools/wire_adapters_into_index.mjs
    const wirePath = path.join(twinDir, 'tools/wire_adapters_into_index.mjs');
    const wireSrc = fs.readFileSync(wirePath, 'utf8');
    const wireMod = await import(pathToFileURL(wirePath).href);
    const wireWinCliOk = /pathToFileURL/.test(wireSrc);
    if (!wireWinCliOk) findings.push('F164: wire_adapters_into_index.mjs CLI entry point broken on Windows (missing pathToFileURL)');

    let wireNullSafe = false, wireCommentSafe = false, wireCoalescerLast = false;
    try {
      const rNull = wireMod.wireHtmlString(null);
      wireNullSafe = rNull && typeof rNull.html === 'string' && Array.isArray(rNull.added);
    } catch (_) { wireNullSafe = false; }
    if (!wireNullSafe) findings.push('F164: wireHtmlString(null) throws TypeError');

    try {
      const commented = '<body><!-- <script src="adapters/15-sea-lod-governor.js"></script> --></body>';
      const rC = wireMod.wireHtmlString(commented);
      wireCommentSafe = rC.added.includes('adapters/15-sea-lod-governor.js');
    } catch (_) { wireCommentSafe = false; }
    if (!wireCommentSafe) findings.push('F164: wireHtmlString skips adapters mentioned only inside HTML comments');

    try {
      const preCoalescer = '<body>\n  <script src="adapters/14-drawcall-coalescer-120gate.js"></script>\n</body>';
      const rL = wireMod.wireHtmlString(preCoalescer);
      const coalIdx = rL.html.lastIndexOf('adapters/14-drawcall-coalescer-120gate.js');
      const otherIdx = rL.html.lastIndexOf('adapters/81-lido-railing-itm-fix.js');
      wireCoalescerLast = coalIdx > otherIdx && otherIdx >= 0;
    } catch (_) { wireCoalescerLast = false; }
    if (!wireCoalescerLast) findings.push('F164: wireHtmlString fails to keep 14-drawcall-coalescer-120gate.js LAST when already present');

    report.tools = { missingSafe, historyNanRejected, pilotNanRejected, wireWinCliOk, wireNullSafe, wireCommentSafe, wireCoalescerLast };
  }

  // =========================================================================
  // 3. F165 — adapters/lab/{84,93-electric,19-sean-heights,71,72,75,76,78,80,81} + 90-pending.js
  // =========================================================================
  {
    function makeTrackedThree() {
      const stats = { imTotal: 0, imDisposed: 0 };
      class Obj {
        constructor() { this.children = []; this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }; this.rotation = { x: 0, y: 0, z: 0 }; this.parent = null; }
        add(...xs) { for (const x of xs) { if (x) { x.parent = this; this.children.push(x); } } return this; }
        remove(x) { const i = this.children.indexOf(x); if (i >= 0) { this.children.splice(i, 1); x.parent = null; } }
        traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
      }
      class Group extends Obj {}
      class Geo { translate() { return this; } rotateZ() { return this; } dispose() {} }
      class Mat { dispose() {} }
      class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
      class InstancedMesh extends Mesh {
        constructor(g, m, n) { super(g, m); this.isInstancedMesh = true; this.count = n; stats.imTotal++; }
        setMatrixAt() {}
        dispose() { if (!this._imDisp) { this._imDisp = true; stats.imDisposed++; } }
      }
      class Matrix4 { makeTranslation() { return this; } makeScale() { return this; } setPosition() { return this; } }
      return {
        stats,
        THREE: { Group, BoxGeometry: Geo, CylinderGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo, MeshStandardMaterial: Mat, Mesh, InstancedMesh, Matrix4 },
      };
    }

    // 3a. 84-haerez-bins.js InstancedMesh dispose + null-world guard
    const { THREE: T84, stats: s84 } = makeTrackedThree();
    let reg84 = null, binsNullSafe = false;
    {
      const ctx = { THREE: T84, window: {}, YZW: { register(d) { reg84 = d; } } };
      vm.runInNewContext(fs.readFileSync(path.join(twinDir, 'integration/world/adapters/lab/84-haerez-bins.js'), 'utf8'), ctx);
      const scene = new T84.Group();
      reg84.init({ scene });
      reg84.dispose();
      try { reg84.init(null); reg84.dispose(); binsNullSafe = true; } catch (_) { binsNullSafe = false; }
    }
    if (s84.imDisposed < s84.imTotal) findings.push(`F165: 84-haerez-bins.js leaks InstancedMesh buffers (${s84.imDisposed}/${s84.imTotal} disposed)`);
    if (!binsNullSafe) findings.push('F165: 84-haerez-bins.js crashes on init(null) without YZW_placeITM');

    // 3b. Remaining lab adapters null-world guard (71, 72, 75, 76, 78, 80, 81, 93-haerez-electric-cabinet)
    const labFiles = [
      '71-givat-yona-pergola.js', '72-givat-yona-water-towers.js', '75-promenade-bollards.js',
      '76-givat-yona-benches.js', '78-street-gate.js', '80-home-playground.js',
      '81-lido-railing.js', '93-haerez-electric-cabinet.js',
    ];
    const nullFails = [];
    for (const lf of labFiles) {
      const { THREE: TL } = makeTrackedThree();
      let reg = null;
      const ctx = { THREE: TL, window: {}, YZW: { register(d) { reg = d; } } };
      vm.runInNewContext(fs.readFileSync(path.join(twinDir, 'integration/world/adapters/lab', lf), 'utf8'), ctx);
      try { reg.init(null); reg.dispose(); } catch (_) { nullFails.push(lf); }
    }
    if (nullFails.length) findings.push(`F165: lab adapters crash on init(null) without YZW_placeITM: ${nullFails.join(', ')}`);

    // 3c. 19-sean-heights.js without `location` global & prototype-safe cur lookup
    let seanNoLocSafe = false;
    try {
      const wObj = { YZ_BOVR: {} };
      const ctx = { window: wObj, URLSearchParams };
      vm.runInNewContext(fs.readFileSync(path.join(twinDir, 'integration/world/adapters/lab/19-sean-heights.js'), 'utf8'), ctx);
      seanNoLocSafe = !!(wObj.YZ_SEAN_HEIGHTS && wObj.YZ_SEAN_HEIGHTS.count > 4000);
    } catch (_) { seanNoLocSafe = false; }
    if (!seanNoLocSafe) findings.push('F165: 19-sean-heights.js crashes when global location is undefined');

    // 3d. 90-pending.js without YZW global
    let pendingNoYzwSafe = false;
    try {
      vm.runInNewContext(fs.readFileSync(path.join(twinDir, 'integration/world/adapters/90-pending.js'), 'utf8'), {});
      pendingNoYzwSafe = true;
    } catch (_) { pendingNoYzwSafe = false; }
    if (!pendingNoYzwSafe) findings.push('F165: 90-pending.js throws ReferenceError when YZW is undefined');

    report.labAdapters = { binsImTotal: s84.imTotal, binsImDisposed: s84.imDisposed, binsNullSafe, nullFails, seanNoLocSafe, pendingNoYzwSafe };
  }

  // =========================================================================
  // 4. F166 — scan/walk-src.html & scan/scan-site.html (live Chromium!)
  // =========================================================================
  const { server, port } = await startStaticServer(twinDir);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    // 4a. Live scan-site.html test (camera denied + press #go before GPS + edge inputs)
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const scanErrs = [];
      page.on('pageerror', e => scanErrs.push(e.message));
      await page.addInitScript(() => {
        window.__watchCount = 0;
        window.__frameIvCount = 0;
        const origSI = window.setInterval.bind(window);
        window.setInterval = function (fn, ms) {
          if (ms === 120) window.__frameIvCount++;
          return origSI(fn, ms);
        };
        Object.defineProperty(navigator, 'geolocation', {
          configurable: true,
          value: {
            watchPosition() { window.__watchCount++; return window.__watchCount; },
            clearWatch() {},
          },
        });
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: {
            getUserMedia() { return Promise.reject(new Error('Permission denied')); },
          },
        });
      });
      await page.route('**/api/**', r => r.fulfill({ json: { ok: true, key_ok: true } }));
      await page.goto(`http://127.0.0.1:${port}/scan/scan-site.html?k=test`, { waitUntil: 'domcontentloaded' });

      // Click #begin with camera denied -> check duplicate sensors() call!
      await page.click('#begin');
      await page.waitForTimeout(400);
      const sensorCounts = await page.evaluate(() => ({ watchCount: window.__watchCount, frameIvCount: window.__frameIvCount }));
      if (sensorCounts.watchCount > 1 || sensorCounts.frameIvCount > 1) {
        findings.push(`F166: scan-site.html calls sensors() twice on camera deny (watch=${sensorCounts.watchCount}, frameIv=${sensorCounts.frameIvCount})`);
      }

      // Click #go BEFORE GPS lock with level gravity -> triggers autoShoot -> shoot()!
      await page.evaluate(() => {
        const T = window.__esh27test;
        T.S.pos = null;
        T.S.lastShotPos = null;
        T.S.grav = { x: 0, y: 9.8, z: 0 };
        T.S.gyro = 0;
        document.getElementById('go').click();
      });
      await page.waitForTimeout(450);

      // Edge-case probes in live page
      const probes = await page.evaluate(() => {
        const T = window.__esh27test;
        const M = window.__esh27measure;
        let advanceEmptySafe = false;
        try {
          T.S.pos = { lat: 31.8, lon: 34.64, acc: 5 };
          T.S.head = 0;
          T.S.track = [];
          T.onStep();
          advanceEmptySafe = T.S.track.length >= 1;
        } catch (_) { advanceEmptySafe = false; }

        const applyZeroW = (() => {
          try {
            const out = M.apply([1, 0, 0, 0, 1, 0, -1, 0, 1], [1, 0]);
            return out === null || (Array.isArray(out) && Number.isFinite(out[0]) && Number.isFinite(out[1]));
          } catch (_) { return false; }
        })();

        const drawHiddenSafe = (() => {
          try {
            M.M.img = { width: 100, height: 100 };
            M.M.iw = 100; M.M.ih = 100;
            M.redraw(); // #tools is display:none -> clientWidth === 0!
            const cv = document.getElementById('mCv');
            M.M.img = null;
            return Number.isFinite(cv.width) && cv.width >= 0 && !String(cv.style.height).includes('NaN');
          } catch (_) { return false; }
        })();

        return { advanceEmptySafe, applyZeroW, drawHiddenSafe };
      });

      const walkSrc = fs.readFileSync(path.join(twinDir, 'scan/walk-src.html'), 'utf8');
      const siteSrc = fs.readFileSync(path.join(twinDir, 'scan/scan-site.html'), 'utf8');
      const dupTrackKey = /track:null,[\s\S]{0,120}track:\[\]/.test(walkSrc) || /track:null,[\s\S]{0,120}track:\[\]/.test(siteSrc);
      const siteHasCloseBitmap = /M\.img\.close/.test(siteSrc);
      const walkSynced = walkSrc.split('/*MEASURE*/')[0] === siteSrc.slice(0, walkSrc.split('/*MEASURE*/')[0].length);

      if (scanErrs.length) findings.push(`F166: scan-site.html pageerror before GPS lock: ${scanErrs.join(' | ')}`);
      if (!probes.advanceEmptySafe) findings.push('F166: scan-site.html advance() crashes when S.track is empty');
      if (!probes.applyZeroW) findings.push('F166: scan-site.html embedded measure apply() divides by zero when w=0');
      if (!probes.drawHiddenSafe) findings.push('F166: scan-site.html embedded measure draw() divides by zero when #tools hidden');
      if (dupTrackKey) findings.push('F166: walk-src.html / scan-site.html has duplicate `track` property key in S literal');
      if (!siteHasCloseBitmap) findings.push('F166: scan-site.html embedded measure leaks ImageBitmap on reload (missing M.img.close)');
      if (!walkSynced) findings.push('F166: walk-src.html and scan-site.html header/scanner script out of sync');

      report.scan = { sensorCounts, scanErrs, probes, dupTrackKey, siteHasCloseBitmap, walkSynced };
      await ctx.close();
    }

    // 4b. Live integration/world/index.html verification + screenshot
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const consoleErrs = [];
      await page.route('**/*', route => {
        const u = route.request().url();
        if (u.startsWith(`http://127.0.0.1:${port}/`) || u.startsWith('data:') || u.startsWith('blob:')) route.continue();
        else route.abort('internetdisconnected');
      });
      page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));
      page.on('console', m => {
        if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
          consoleErrs.push('CONSOLE: ' + m.text());
        }
      });

      await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nointro&nat=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.THREE, null, { timeout: 60000 });
      await page.waitForTimeout(1500);

      const worldRes = await page.evaluate(() => {
        const d = window.YZW.diag();
        const globeStyle = Array.from(document.querySelectorAll('style')).map(s => s.textContent || '').join('\n');
        const globeHasBackdrop = /#yzGlobeInfo[^}]*backdrop-filter/i.test(globeStyle);
        const govLoaded = !!window.ESHSeaLodGovernor;
        return { faults: window.YZW.faults || [], globeHasBackdrop, govLoaded, fps: d.fps };
      });
      await page.screenshot({ path: path.join(SHOTS, `dh32_world_${tag}.jpg`), type: 'jpeg', quality: 65 });

      if (worldRes.globeHasBackdrop) findings.push('F163: live #yzGlobeInfo style still has backdrop-filter');
      if (!worldRes.govLoaded) findings.push('F163: ESHSeaLodGovernor not loaded on live world');
      if (worldRes.faults.length) findings.push(`world faults: ${JSON.stringify(worldRes.faults)}`);
      if (consoleErrs.length) findings.push(`world consoleErrs: ${consoleErrs.join(' | ')}`);

      report.world = { ...worldRes, consoleErrs };
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R32_RESULTS.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(`=== DEEP HUNT R32 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  if (tag === 'after' && findings.length > 0) process.exit(1);
})();
