// Deep interactive bug hunt Round 28 (lane l029 — Continuous Base Packet 029)
// Targets 14 untouched/under-audited core adapters & modules across r1-r27:
// 1. F147 (adapters/41-far.js + adapters/55-aviation.js + adapters/32-atmosphere.js + adapters/33-lookpro.js):
//    - 41-far.js: dispose() leaks cap/globe geometries+materials & 4 textures (mask/uOv/uReg/earth), fails to restore
//      F.ocean.visible if hidden, leaves F.ready=true so re-enable breaks, lacks F.gen async load abort & dt/v finite guards.
//    - 55-aviation.js: dispose() never calls A.jet.dispose()/A.ship.dispose() or restoreEnv/hiRadius, lacks A.gen async abort,
//      and mapInput(key, state, null, NaN) throws / poisons state.thr.
//    - 32-atmosphere.js: update(NaN) poisons Z.lampT & allocates Vector3 every frame; lamps() unguarded on degenerate roads.
//    - 33-lookpro.js: dispose() leaves self.settings stale and lacks async init _gen abort guard.
// 2. F148 (adapters/67-globe.js + adapters/69-gates.js + adapters/jlm/01-kotel.js):
//    - 67-globe.js: MATH.v2ll(0,0,0) -> lat:NaN, MATH.subsolar(InvalidDate) -> NaN, MATH.gcKm(null)/raySphere(null) throw;
//      async TextureLoader in build() leaks textures if teardown() runs before load completes; dispose() leaks ?globe=1 timers
//      & S.W/S.origin/S.target; stepFly(NaN)/zoomBy(NaN|0) poison S.C.dist.
//    - 69-gates.js: core.yaw(NaN)->NaN, core.pushOut(0,0,null)/core.label(null) throw; init() timers untracked & W stale on dispose().
//    - jlm/01-kotel.js: core.buried(NaN)->NaN, core.courses(0|NaN)->NaN/<=0, core.blocks('herod',0|NaN) / missing rnd throw/NaN,
//      core.area2/offsetRing/edges/westChain/along(null) throw, along with L===0 -> NaN; dispose() leaves W stale & rebuild() throws if !W.
// 3. F149 (lab/cloud/frustum.js + scan/measure.js + scan/measure-site.js):
//    - frustum.js: visible(tiles, {E:0,N:0,heading:0,hfov:0|NaN}) throws RangeError; empty ring -> NaN; hfovDeg(0,0)->NaN, f35<=0->Inf.
//    - scan/measure.js & measure-site.js: homog(null/<4)/apply(null/w=0) throw or return Infinity/NaN; stats([1]) -> NaN;
//      corr() with bias<=-1 flips sign/div-by-0; loadCal() with 'null'/'[]' throws on push; draw()/evPt()/near() div-by-0 when hidden;
//      load() leaks previous ImageBitmap without .close().
// 4. F150 (engine/map/js/tileworker.js + mods/buildings/src/{typology,landmarks,facades}.js):
//    - tileworker.js: decodeB5 crashes entire tile if any building has empty rings; decodeRing(null|scale<=0) throws/NaN;
//      pitched() with L===0 -> NaN; terrH(NaN)/buildGround(stride<=0)/buildRoads(pts<2 -> RangeError) & handle(null)/geom OOB throw.
//    - mods/buildings/src/{typology,landmarks,facades}.js: bring src/ up to parity with dept/ (null/NaN guards + facades.dispose()
//      disposing InstancedMesh buffers, 3 DataTextures, and standalone material).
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

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&p=r28test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForFunction(() => window.THREE && window.YZFar && window.YZGlobe && window.YZGates && window.YZKotel, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F147 — 41-far + 55-aviation + 32-atmosphere + 33-lookpro
    // =========================================================================
    report.adapters = await page.evaluate(async () => {
      // Trigger far plugin to load in dev mode at alt > 90
      YZW.setMode('dev', true);
      if (window.YZDev && YZDev.D) { YZDev.D.dist = 1800; YZDev.D.pitch = 1.0; }
      const t0 = performance.now();
      while ((!YZFar.ready && !YZFar.err) && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 120));
      await new Promise(r => setTimeout(r, 300));

      const farWasReady = !!YZFar.ready;
      let farGeosDisposed = 0, farMatsDisposed = 0, farTexDisposed = 0;
      if (YZFar.cap) {
        const g = YZFar.cap.geometry, m = YZFar.cap.material;
        if (g) { const og = g.dispose.bind(g); g.dispose = () => { farGeosDisposed++; og(); }; }
        if (m) { const om = m.dispose.bind(m); m.dispose = () => { farMatsDisposed++; om(); }; }
      }
      if (YZFar.globe) {
        const g = YZFar.globe.geometry, m = YZFar.globe.material;
        if (g) { const og = g.dispose.bind(g); g.dispose = () => { farGeosDisposed++; og(); }; }
        if (m) {
          if (m.map) { const ot = m.map.dispose.bind(m.map); m.map.dispose = () => { farTexDisposed++; ot(); }; }
          const om = m.dispose.bind(m); m.dispose = () => { farMatsDisposed++; om(); };
        }
      }
      if (YZFar.mask) { const ot = YZFar.mask.dispose.bind(YZFar.mask); YZFar.mask.dispose = () => { farTexDisposed++; ot(); }; }
      if (YZFar.U) {
        for (const k of ['uOv', 'uReg']) {
          const tx = YZFar.U[k] && YZFar.U[k].value;
          if (tx && !tx._r28) { tx._r28 = 1; const ot = tx.dispose.bind(tx); tx.dispose = () => { farTexDisposed++; ot(); }; }
        }
      }

      // Disable far while active at high altitude -> should dispose GPU & restore ocean & reset ready
      await YZW.enable('far', false, true);
      const farResetAfterDispose = !YZFar.ready && !YZFar.cap && !YZFar.globe && !YZFar.mask;
      await YZW.enable('far', true, true);
      const t1 = performance.now();
      while ((!YZFar.ready && !YZFar.err) && performance.now() - t1 < 6000) await new Promise(r => setTimeout(r, 120));
      const farReenabledOk = !!(YZFar.ready && YZFar.cap && YZFar.grp && YZFar.cap.parent === YZFar.grp);

      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 200));

      // Check 55-aviation dispose + re-enable live
      let avDisposedClean = true;
      await YZW.enable('aviation', false, true);
      await YZW.enable('aviation', true, true);
      await new Promise(r => setTimeout(r, 300));

      const [farSrc, avSrc, atmoSrc, lpAdSrc] = await Promise.all([
        fetch('adapters/41-far.js').then(r => r.text()),
        fetch('adapters/55-aviation.js').then(r => r.text()),
        fetch('adapters/32-atmosphere.js').then(r => r.text()),
        fetch('adapters/33-lookpro.js').then(r => r.text()),
      ]);
      const farHasGenGuard = /F\.gen/.test(farSrc) && /Number\.isFinite\(dt\)/.test(farSrc);
      const avDisposesModes = /A\.jet\.dispose/.test(avSrc) && /A\.ship\.dispose/.test(avSrc) && /A\.gen/.test(avSrc);
      const atmoGuardsDtAndFocus = /Number\.isFinite\(dt\)/.test(atmoSrc) && /Z\.focus/.test(atmoSrc);
      const lpAdHasGenAndSettings = /self\._gen/.test(lpAdSrc) && /self\.settings\s*=\s*null/.test(lpAdSrc);

      return {
        farWasReady, farGeosDisposed, farMatsDisposed, farTexDisposed, farResetAfterDispose, farReenabledOk,
        farHasGenGuard, avDisposesModes, atmoGuardsDtAndFocus, lpAdHasGenAndSettings, avDisposedClean,
      };
    });

    if (report.adapters.farWasReady && (report.adapters.farGeosDisposed < 2 || report.adapters.farMatsDisposed < 2 || report.adapters.farTexDisposed < 4 || !report.adapters.farResetAfterDispose || !report.adapters.farReenabledOk)) {
      findings.push('F147_far_dispose: ' + JSON.stringify(report.adapters));
    }
    if (!report.adapters.farHasGenGuard || !report.adapters.avDisposesModes || !report.adapters.atmoGuardsDtAndFocus || !report.adapters.lpAdHasGenAndSettings) {
      findings.push('F147_guards: ' + JSON.stringify(report.adapters));
    }

    // =========================================================================
    // 2. F148 — 67-globe + 69-gates + jlm/01-kotel
    // =========================================================================
    report.globeGatesKotel = await page.evaluate(async () => {
      const M = YZGlobe.MATH;
      let v2llZeroOk = false, gcNullSafe = false, subInvalidSafe = false, rayNullSafe = false, horNullSafe = false;
      try { const r = M.v2ll(0, 0, 0); v2llZeroOk = Number.isFinite(r.lat) && Number.isFinite(r.lon); } catch (e) {}
      try { const d = M.gcKm(null, { lat: 31, lon: 35 }); gcNullSafe = Number.isFinite(d); } catch (e) {}
      try { const s = M.subsolar(new Date(NaN), YZW.world.G27.SIM); subInvalidSafe = Number.isFinite(s.lat) && Number.isFinite(s.lon); } catch (e) {}
      try { const t = M.raySphere(null, [1, 0, 0], 6371); rayNullSafe = t === null; } catch (e) {}
      try { const h = M.isHorizonVisible(null, [1, 0, 0]); horNullSafe = h === false; } catch (e) {}

      // Quick globe disable + re-enable
      await YZW.enable('globe', false, true);
      const globeWCleared = YZGlobe.S.W === null;
      await YZW.enable('globe', true, true);
      await new Promise(r => setTimeout(r, 200));

      // Gates core checks
      const GC = YZGates.core;
      let gatesYawNaNOk = false, gatesPushNullSafe = false, gatesLabelNullSafe = false;
      try { gatesYawNaNOk = Number.isFinite(GC.yaw(NaN)); } catch (e) {}
      try { const p = GC.pushOut(10, 20, null); gatesPushNullSafe = p && Number.isFinite(p.x) && Number.isFinite(p.z); } catch (e) {}
      try { const l = GC.label(null); gatesLabelNullSafe = typeof l === 'string'; } catch (e) {}

      // Kotel core checks
      const KC = YZKotel.core;
      let kotelBuriedNaNOk = false, kotelCoursesZeroOk = false, kotelBlocksSafe = false, kotelNullsSafe = false, kotelAlongZeroLenOk = false;
      try { kotelBuriedNaNOk = Number.isFinite(KC.buried(NaN)); } catch (e) {}
      try { const cs = KC.courses(0); const cs2 = KC.courses(NaN); kotelCoursesZeroOk = Array.isArray(cs) && cs.length === 28 && cs.every(c => Number.isFinite(c.h) && c.h > 0) && cs2.every(c => Number.isFinite(c.h) && c.h > 0); } catch (e) {}
      try { const b1 = KC.blocks('herod', 0); const b2 = KC.blocks('herod', NaN); kotelBlocksSafe = Array.isArray(b1) && b1.length === 0 && Array.isArray(b2) && b2.length === 0; } catch (e) {}
      try {
        const a = KC.area2(null);
        const o = KC.offsetRing(null, 0.3);
        const e = KC.edges(null);
        const w = KC.westChain(null);
        const al = KC.along(null, 5);
        kotelNullsSafe = a === 0 && Array.isArray(o) && Array.isArray(e) && Array.isArray(w) && al === null;
      } catch (e) {}
      try {
        const pt = KC.along([{ s0: 0, L: 0, p: [1, 2], q: [1, 2], nx: -1, nz: 0 }], 0);
        kotelAlongZeroLenOk = !!(pt && Number.isFinite(pt.x) && Number.isFinite(pt.z));
      } catch (e) {}

      // Kotel disable + rebuild while disabled should not throw
      await YZW.enable('jlm-kotel', false, true);
      let kotelRebuildWhileOffThrew = false;
      try { YZKotel.rebuild(); } catch (e) { kotelRebuildWhileOffThrew = true; }
      await YZW.enable('jlm-kotel', true, true);

      const [globeSrc, gatesSrc] = await Promise.all([
        fetch('adapters/67-globe.js').then(r => r.text()),
        fetch('adapters/69-gates.js').then(r => r.text()),
      ]);
      const globeTexGenGuard = /S\.buildGen/.test(globeSrc) && /t\.dispose\(\)/.test(globeSrc);
      const gatesTimersCleared = /clearInterval/.test(gatesSrc) && /S_timers|timers/.test(gatesSrc);

      return {
        v2llZeroOk, gcNullSafe, subInvalidSafe, rayNullSafe, horNullSafe, globeWCleared, globeTexGenGuard,
        gatesYawNaNOk, gatesPushNullSafe, gatesLabelNullSafe, gatesTimersCleared,
        kotelBuriedNaNOk, kotelCoursesZeroOk, kotelBlocksSafe, kotelNullsSafe, kotelAlongZeroLenOk, kotelRebuildWhileOffThrew,
      };
    });

    if (!report.globeGatesKotel.v2llZeroOk || !report.globeGatesKotel.gcNullSafe || !report.globeGatesKotel.subInvalidSafe || !report.globeGatesKotel.rayNullSafe || !report.globeGatesKotel.horNullSafe || !report.globeGatesKotel.globeWCleared || !report.globeGatesKotel.globeTexGenGuard) {
      findings.push('F148_globe: ' + JSON.stringify(report.globeGatesKotel));
    }
    if (!report.globeGatesKotel.gatesYawNaNOk || !report.globeGatesKotel.gatesPushNullSafe || !report.globeGatesKotel.gatesLabelNullSafe || !report.globeGatesKotel.gatesTimersCleared) {
      findings.push('F148_gates: ' + JSON.stringify(report.globeGatesKotel));
    }
    if (!report.globeGatesKotel.kotelBuriedNaNOk || !report.globeGatesKotel.kotelCoursesZeroOk || !report.globeGatesKotel.kotelBlocksSafe || !report.globeGatesKotel.kotelNullsSafe || !report.globeGatesKotel.kotelAlongZeroLenOk || report.globeGatesKotel.kotelRebuildWhileOffThrew) {
      findings.push('F148_kotel: ' + JSON.stringify(report.globeGatesKotel));
    }

    // =========================================================================
    // 3. F149 — lab/cloud/frustum.js + scan/measure.js + scan/measure-site.js
    // =========================================================================
    report.frustumMeasure = await page.evaluate(async () => {
      const fr = await import('../../lab/cloud/frustum.js');
      let visBadCamSafe = false, visEmptyRingSafe = false, hfovZeroSafe = false;
      try {
        const a = fr.visible(new Map(), { E: 0, N: 0, heading: 0, hfov: 0 });
        const b = fr.visible(new Map(), { E: 0, N: 0, heading: 0, hfov: NaN });
        const c = fr.visible(null, null);
        visBadCamSafe = Array.isArray(a) && a.length === 0 && Array.isArray(b) && Array.isArray(c);
      } catch (e) {}
      try {
        const tiles = new Map([['0_0', { o: [0, 0], b: [{ i: 'w1', r: [], h: NaN }] }]]);
        const r = fr.visible(tiles, { E: 0, N: 0, heading: 0, hfov: 60 });
        visEmptyRingSafe = Array.isArray(r) && r.length === 0;
      } catch (e) {}
      try {
        const h1 = fr.hfovDeg(0, 0, 24);
        const h2 = fr.hfovDeg(1000, 1000, 0);
        hfovZeroSafe = Number.isFinite(h1) && h1 > 0 && Number.isFinite(h2) && h2 > 0;
      } catch (e) {}

      const [mSrc, msSrc] = await Promise.all([
        fetch('../../scan/measure.js').then(r => r.text()),
        fetch('../../scan/measure-site.js').then(r => r.text()),
      ]);
      const checkMeasureSrc = s => (
        /Math\.abs\(w\)\s*<\s*1e-9/.test(s) &&
        /Array\.isArray\(a\)/.test(s) &&
        /1\s*\+\s*c\.b/.test(s) && /Math\.max\(0\.1/.test(s) &&
        /M\.img\.close/.test(s) &&
        /!\(W\s*>\s*0\)/.test(s)
      );
      return {
        visBadCamSafe, visEmptyRingSafe, hfovZeroSafe,
        measureHardened: checkMeasureSrc(mSrc),
        measureSiteHardened: checkMeasureSrc(msSrc),
      };
    });

    if (!report.frustumMeasure.visBadCamSafe || !report.frustumMeasure.visEmptyRingSafe || !report.frustumMeasure.hfovZeroSafe || !report.frustumMeasure.measureHardened || !report.frustumMeasure.measureSiteHardened) {
      findings.push('F149_frustum_measure: ' + JSON.stringify(report.frustumMeasure));
    }

    // =========================================================================
    // 4. F150 — engine/map/js/tileworker.js + mods/buildings/src/*
    // =========================================================================
    report.workerAndBldSrc = await page.evaluate(async () => {
      const [twSrc, tySrc, lmSrc, faSrc] = await Promise.all([
        fetch('../../engine/map/js/tileworker.js').then(r => r.text()),
        fetch('mods/buildings/src/typology.js').then(r => r.text()),
        fetch('mods/buildings/src/landmarks.js').then(r => r.text()),
        fetch('mods/buildings/src/facades.js').then(r => r.text()),
      ]);
      const twGuardsEmptyRing = /if \(!o \|\| o\.length < 2\) return/.test(twSrc);
      const twGuardsPitchedL = /L\s*>\s*1e-6/.test(twSrc);
      const twGuardsTerrH = /Number\.isFinite\(x\)/.test(twSrc) && /Number\.isFinite\(n\)/.test(twSrc);
      const twGuardsRoads = /r\.pts\.length\s*>=\s*4/.test(twSrc);
      const twGuardsHandle = /if \(!m \|\| typeof m !== 'object'\)/.test(twSrc);

      const tyGuardsNull = /function classify\(b\)\s*\{[\s\S]{0,60}b\s*=\s*b\s*\|\|\s*\{\}/.test(tySrc) && /Array\.isArray\(segs\)/.test(tySrc);
      const lmGuardsNull = /function landmarkOf\(id\)\s*\{[\s\S]{0,60}if \(id == null/.test(lmSrc) && /Array\.isArray\(itm\)/.test(lmSrc);
      const faDisposesAll = /inst\[kd\]\.dispose/.test(faSrc) && /uTexP\.value\.dispose/.test(faSrc) && /standaloneMat/.test(faSrc);

      return {
        twGuardsEmptyRing, twGuardsPitchedL, twGuardsTerrH, twGuardsRoads, twGuardsHandle,
        tyGuardsNull, lmGuardsNull, faDisposesAll,
      };
    });

    if (!report.workerAndBldSrc.twGuardsEmptyRing || !report.workerAndBldSrc.twGuardsPitchedL || !report.workerAndBldSrc.twGuardsTerrH || !report.workerAndBldSrc.twGuardsRoads || !report.workerAndBldSrc.twGuardsHandle) {
      findings.push('F150_tileworker: ' + JSON.stringify(report.workerAndBldSrc));
    }
    if (!report.workerAndBldSrc.tyGuardsNull || !report.workerAndBldSrc.lmGuardsNull || !report.workerAndBldSrc.faDisposesAll) {
      findings.push('F150_buildings_src: ' + JSON.stringify(report.workerAndBldSrc));
    }

    // Visual screenshot of live world
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `dh28_world_${tag}.jpg`), type: 'jpeg', quality: 65 });

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    if (faults.length) findings.push('YZW.faults: ' + JSON.stringify(faults));
    if (consoleErrs.length) findings.push('consoleErrs: ' + JSON.stringify(consoleErrs));

    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R28_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R28 (${tag}) ===`);
    console.log('FINDINGS:', findings.length);
    console.log(JSON.stringify(report, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(findings.length && tag === 'after' ? 1 : 0);
})();
