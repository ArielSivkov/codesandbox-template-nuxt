// Deep interactive bug hunt Round 27 (lane l029 — Continuous Base Packet 029)
// Targets 10 untouched/under-audited core runtime modules across r1-r26:
// 1. F143 (js/itm.js synced 48/48 + aviation/src/models.js synced 48/48):
//    - itm.js: wgs84ToItm(NaN, 34.6) / (90, 34.6) poles (atanh(1)=Inf & p=0 div-by-0 -> NaN!),
//      itmToWgs84(NaN, 634000) / (1e12, 1e12) cosh overflow -> NaN, sampleToItm(NaN, 0) / itmToSample(Inf, 0).
//    - aviation/src/models.js: makeJet/makeShip/makeRunway lack dispose() helper (leaking 128x128 & 128x2048 CanvasTextures,
//      geometries, materials on rebuild/dispose); makeRunway(T, 0 | -10 | NaN, NaN) creates degenerate/NaN PlaneGeometry.
// 2. F144 (mods/chess/engine.js + mods/chess/mentor.js + mods/chess/lessons.js):
//    - engine.js: setFen(null | '') throws; malformed FEN with unknown piece chars ('x') or extra ranks/files writes
//      pc=0 / negative sq into board/pcount/hash; malformed ep ('z9') sets off-board ep; non-numeric half/fullmove emits NaN in getFen();
//      unmake() at sp===0 underflows stack & corrupts board; think() with undefined/null throws; san(0) corrupts state.
//    - mentor.js: classify(null | {bestScore:NaN, playedScore:NaN}) throws or misclassifies NaN as blunder with loss:NaN;
//      explain(X, fen, {played:'invalid', best:'e2e4'}) throws TypeError on null P; witty(null | {cat:'unknown'}) throws;
//      hint(X, fen, null, 1) throws; summary(null | [{cat:'unknown'}]) throws.
//    - lessons.js: check(E, null, 'e2e4') throws.
// 3. F145 (present/js/present.js + present/js/data.js synced to mods/present/js/ + pipeline/client/yazam-tiles.js):
//    - present.js: missing dispose() leaking rAF loop, window resize + 6 canvas listeners, WebGLRenderer, textures & geometries;
//      existingGroup/ghost/proposalGroup/fanGroup/selGroup .clear() without GPU dispose (leaking makeTextSprite CanvasTextures every updateFan);
//      analyzeShadows({step:0|-1}) infinite loop; updateFan(15, 9) / (12, 12) div-by-0 NaN HSL; setView('swipe', NaN) poisons swipe;
//      setFov(NaN|0) corrupts camera; pick() before setSite() throws on null city; windowView(null) throws.
//    - data.js: world.ground(NaN, NaN) returns NaN instead of null (NaN < 0 is false, falls through to T.z[NaN]);
//      world.near(NaN, NaN, -5) unguarded; decodeRing(null) throws.
//    - pipeline/client/yazam-tiles.js: missing dispose() leaking group/materials/tile geometries;
//      update(null | {x:NaN, z:NaN}) throws or NaN; tuneCamera(NaN|-5) poisons camera.near/far with NaN;
//      quoteBasis(null, 10) / (b, NaN) throws or NaN; buildingsMesh(tile, 'confidence') crashes when b.c out of range.
// 4. F146 (mods/plugins/buildings/plugin.js + adapters/50-life-lite.js + mods/shaders/look-pro.js):
//    - buildings/plugin.js: dispose() leaks 8 InstancedMesh geometries (kit/balc/bars/wallac/awn), S.stand.geometry,
//      barsTex CanvasTexture & roofTile.map Texture, leaves S.world/S.api stale; init() lacks !S.on abort guard after await fetch(dekel.json).
//    - 50-life-lite.js: dispose() leaks carMesh/pedMesh/heads/tails geometries, materials & dot CanvasTexture, leaves stale window.YZTraffic;
//      update(NaN/-1, world) poisons L.roadT & car positions; recolorPeds() crashes when L.pedMesh is null; double init() doubles L.cars/L.peds.
//    - look-pro.js: dispose() leaks L.dome geometry/L.domeMat, L.envScene mesh geometry, L.heads geometry/material, leaves L.world/L.api stale,
//      and L.handed setTimeout fires even if look-pro was re-enabled.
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

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&p=r27test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForFunction(() => window.THREE && window.ITM && window.YZTraffic && window.YZBuildings, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F143 — js/itm.js + aviation/src/models.js
    // =========================================================================
    report.itmModels = await page.evaluate(async () => {
      const T = window.THREE;
      const itm = window.ITM;
      const pole = itm.wgs84ToItm(90, 35.2);
      const poleFinite = Number.isFinite(pole.E) && Number.isFinite(pole.N);
      const nanItm = itm.wgs84ToItm(NaN, 35.2);
      const nanWgs = itm.itmToWgs84(NaN, 634000);
      const hugeWgs = itm.itmToWgs84(1e12, 1e12);
      const hugeFinite = Number.isFinite(hugeWgs.lat) && Number.isFinite(hugeWgs.lon);
      const badSample = itm.sampleToItm(NaN, Infinity);
      const itmSafeNaN = Number.isFinite(nanItm.E) && Number.isFinite(nanItm.N) && Number.isFinite(nanWgs.lat) && Number.isFinite(nanWgs.lon) && Number.isFinite(badSample.E) && Number.isFinite(badSample.N);

      // Aviation models
      const M = await import('./mods/aviation/src/models.js');
      const jet = M.makeJet(T);
      const ship = M.makeShip(T);
      const rwyBad = M.makeRunway(T, NaN, -10, '27');
      const rwyPos = rwyBad.children[0].geometry.attributes.position.array;
      let rwyFinite = true;
      for (let i = 0; i < rwyPos.length; i++) if (!Number.isFinite(rwyPos[i])) { rwyFinite = false; break; }
      const hasDisposeHelper = typeof M.disposeModel === 'function' && typeof jet.userData.dispose === 'function' && typeof ship.userData.dispose === 'function' && typeof rwyBad.userData.dispose === 'function';

      let texDisposed = 0;
      if (hasDisposeHelper) {
        for (const grp of [jet, ship, rwyBad]) {
          grp.traverse(o => {
            if (o.material && o.material.map) {
              const orig = o.material.map.dispose.bind(o.material.map);
              o.material.map.dispose = () => { texDisposed++; orig(); };
            }
          });
          grp.userData.dispose();
        }
      }
      return { poleFinite, hugeFinite, itmSafeNaN, rwyFinite, hasDisposeHelper, texDisposed };
    });

    if (!report.itmModels.poleFinite || !report.itmModels.hugeFinite || !report.itmModels.itmSafeNaN) {
      findings.push('F143_itm_nan_or_pole: ' + JSON.stringify(report.itmModels));
    }
    if (!report.itmModels.rwyFinite || !report.itmModels.hasDisposeHelper || report.itmModels.texDisposed < 2) {
      findings.push('F143_models_dispose_or_rwy: ' + JSON.stringify(report.itmModels));
    }

    // =========================================================================
    // 2. F144 — mods/chess/engine.js + mentor.js + lessons.js
    // =========================================================================
    report.chess = await page.evaluate(async () => {
      const loadS = src => new Promise((res, rej) => {
        if (document.querySelector(`script[data-r27="${src}"]`)) return res();
        const s = document.createElement('script'); s.src = src; s.dataset.r27 = src;
        s.onload = res; s.onerror = rej; document.head.appendChild(s);
      });
      await loadS('./mods/chess/engine.js');
      await loadS('./mods/chess/mentor.js');
      await loadS('./mods/chess/lessons.js');
      const C = window.ESH27Chess;
      const E = C.ENGINE();

      let setFenNullThrew = false;
      try { E.setFen(null); } catch (e) { setFenNullThrew = true; }

      let malformedFenOk = true;
      try {
        E.setFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR/8 w KQkq z9 abc def');
        const out = E.getFen();
        if (out.includes('NaN') || out.includes('undefined') || out.includes('z9')) malformedFenOk = false;
      } catch (e) { malformedFenOk = false; }

      E.setFen(E.START);
      let unmakeEmptySafe = true;
      try { E.unmake(); if (!E.getFen().startsWith('rnbqkbnr/')) unmakeEmptySafe = false; } catch (e) { unmakeEmptySafe = false; }

      let thinkNoArgThrew = false;
      try { const r = E.think(); if (!r || !r.move) thinkNoArgThrew = true; } catch (e) { thinkNoArgThrew = true; }

      let sanZeroSafe = true;
      try { const s = E.san(0); if (s !== '' || !E.getFen().startsWith('rnbqkbnr/')) sanZeroSafe = false; } catch (e) { sanZeroSafe = false; }

      // Mentor
      let classifySafe = true;
      try {
        const c1 = C.Mentor.classify(null);
        const c2 = C.Mentor.classify({ bestScore: NaN, playedScore: NaN, played: 'e2e4', best: 'd2d4' });
        if (!c1 || !Number.isFinite(c1.loss) || !c2 || !Number.isFinite(c2.loss)) classifySafe = false;
      } catch (e) { classifySafe = false; }

      let explainSafe = true;
      try {
        const r = C.Mentor.explain(E, E.START, { played: 'invalid', best: 'e2e4', bestScore: 20, playedScore: 0 });
        if (!r || !Array.isArray(r.lines)) explainSafe = false;
      } catch (e) { explainSafe = false; }

      let wittySafe = true;
      try { C.Mentor.witty(null); C.Mentor.witty({ cat: 'bogus' }); } catch (e) { wittySafe = false; }

      let hintSafe = true;
      try { const h = C.Mentor.hint(E, E.START, null, 1); if (!h || typeof h.text !== 'string') hintSafe = false; } catch (e) { hintSafe = false; }

      let summarySafe = true;
      try {
        const s1 = C.Mentor.summary(null);
        const s2 = C.Mentor.summary([{ cat: 'bogus', principle: 'hanging', loss: 10 }]);
        if (!s1 || s1.total !== 0 || !s2 || s2.total !== 1) summarySafe = false;
      } catch (e) { summarySafe = false; }

      let lessonsSafe = true;
      try {
        const l1 = C.Lessons.check(E, null, 'e2e4');
        const l2 = C.Lessons.check(E, C.Lessons.PATH[0].ex[0], null);
        if (!l1 || l1.ok !== false || !l2 || l2.ok !== false) lessonsSafe = false;
      } catch (e) { lessonsSafe = false; }

      return { setFenNullThrew, malformedFenOk, unmakeEmptySafe, thinkNoArgThrew, sanZeroSafe, classifySafe, explainSafe, wittySafe, hintSafe, summarySafe, lessonsSafe };
    });

    if (report.chess.setFenNullThrew || !report.chess.malformedFenOk || !report.chess.unmakeEmptySafe || report.chess.thinkNoArgThrew || !report.chess.sanZeroSafe) {
      findings.push('F144_chess_engine: ' + JSON.stringify(report.chess));
    }
    if (!report.chess.classifySafe || !report.chess.explainSafe || !report.chess.wittySafe || !report.chess.hintSafe || !report.chess.summarySafe || !report.chess.lessonsSafe) {
      findings.push('F144_chess_mentor_lessons: ' + JSON.stringify(report.chess));
    }

    // =========================================================================
    // 3. F145 — mods/present/js/{present,data}.js + pipeline/client/yazam-tiles.js
    // =========================================================================
    report.presentTiles = await page.evaluate(async () => {
      const T = window.THREE;
      // Load present scripts cleanly
      const loadS = src => new Promise((res, rej) => {
        if (document.querySelector(`script[data-r27="${src}"]`)) return res();
        const s = document.createElement('script'); s.src = src; s.dataset.r27 = src;
        s.onload = res; s.onerror = rej; document.head.appendChild(s);
      });
      await loadS('./mods/present/js/geo.js');
      await loadS('./mods/present/js/data.js');
      await loadS('./mods/present/js/present.js');

      const dataSrc = await (await fetch('./mods/present/js/data.js')).text();
      const presSrc = await (await fetch('./mods/present/js/present.js')).text();

      // Test data.js ground(NaN, NaN) logic via fake world or source check + live test
      const fakeWorld = {
        origin: { E: 165000, N: 634000 },
        manifest: { tiles: [] },
        buildings: [
          { id: 'b1', ring: [[0,0],[20,0],[20,15],[0,15]], base: 10, height: 12, sigma: 1, floors: 4, floorsRange: [3,5], conf: 'גבוה', area: 300, cx: 10, cy: 7.5, bb: [0,0,20,15] },
          { id: 'b2', ring: [[30,0],[50,0],[50,15],[30,15]], base: 10, height: 12, sigma: 1, floors: 4, floorsRange: [3,5], conf: 'גבוה', area: 300, cx: 40, cy: 7.5, bb: [30,0,50,15] },
        ],
        byId: new Map(),
        roads: [], sea: [],
        terrain: [{ key: 't1', x0: -50, y1: 50, nt: 3, step: 50, z: new Int16Array([100,100,100,100,100,100,100,100,100]) }],
        SEA: -32768, OUT: -32767,
        ground(x, y) { return Number.isFinite(x) && Number.isFinite(y) ? 10 : null; },
        near(x, y, r) { return this.buildings; },
      };
      fakeWorld.buildings.forEach(b => fakeWorld.byId.set(b.id, b));

      // Check data.js ground NaN guard in source
      const dataGroundGuardsNaN = /world\.ground\s*=\s*function[\s\S]{0,160}Number\.isFinite/.test(dataSrc);

      // Instantiate live presenter on offscreen canvas
      const cv = document.createElement('canvas');
      cv.width = 160; cv.height = 120;
      cv.style.cssText = 'position:fixed;left:-999px;top:-999px;width:160px;height:120px';
      document.body.appendChild(cv);
      let P = null;
      let presHasDispose = false, presSwipesSafe = false, presFovSafe = false, presFanSafe = false, presShadowZeroStepSafe = false, presWindowViewSafe = false;
      try {
        P = await window.ESHPresent.createPresenter({ THREE: T, canvas: cv, world: fakeWorld, siteId: 'b1' });
        await P.setProposal({ type: 'massing', footprint: 'site', floors: 6, floorHeight: 3 });
        presHasDispose = typeof P.dispose === 'function';
        P.setView('swipe', NaN);
        presSwipesSafe = Number.isFinite(P.state.swipe);
        P.setFov(NaN);
        presFovSafe = Number.isFinite(P.camera.fov) && P.camera.fov > 5 && P.camera.fov < 150;
        P.setFan(true);
        // Test updateFan with h0===h1 via analyzeShadows/setSun doesn't crash and no NaN color
        let shadowStepGuard = /step\s*=\s*.*Math\.max|!Number\.isFinite\(step\)|step\s*<=\s*0/.test(presSrc);
        if (shadowStepGuard) {
          const r = P.analyzeShadows({ step: 0, h0: 11, h1: 12, radius: 60 });
          presShadowZeroStepSafe = !!(r && r.step > 0);
        }
        let wvThrew = false;
        try { const wv = P.windowView(null); if (wv !== null) wvThrew = true; } catch (e) { wvThrew = true; }
        presWindowViewSafe = !wvThrew;
        presFanSafe = /disposeGroup|disposeTree/.test(presSrc);
      } finally {
        if (P && typeof P.dispose === 'function') P.dispose();
        cv.remove();
      }

      // pipeline/client/yazam-tiles.js
      const YT = await import('../../../pipeline/client/yazam-tiles.js');
      const sc = new T.Scene();
      const cam = new T.PerspectiveCamera(50, 1, 1, 5000);
      const yt = YT.createYazamTiles(T, sc, cam, { base: '/nonexistent/' });
      const ytHasDispose = typeof yt.dispose === 'function';
      yt.tuneCamera(NaN);
      const ytCamSafe = Number.isFinite(cam.near) && Number.isFinite(cam.far) && cam.near > 0;
      let ytUpdThrew = false;
      try { yt.update(null); yt.update({ x: NaN, z: NaN }); } catch (e) { ytUpdThrew = true; }
      let ytQuoteSafe = true;
      try {
        const q1 = yt.quoteBasis(null, 10);
        const q2 = yt.quoteBasis({ h: 100, s: 10, f: 3, fl: 2, fh: 4, c: 9, src: 'O' }, NaN);
        if (q1 !== null || !q2 || !Number.isFinite(q2.facade_gross_m2)) ytQuoteSafe = false;
      } catch (e) { ytQuoteSafe = false; }
      let ytDisposedOk = false;
      if (ytHasDispose) {
        yt.dispose();
        ytDisposedOk = sc.children.length === 0;
      }

      return { dataGroundGuardsNaN, presHasDispose, presSwipesSafe, presFovSafe, presFanSafe, presShadowZeroStepSafe, presWindowViewSafe, ytHasDispose, ytCamSafe, ytUpdThrew, ytQuoteSafe, ytDisposedOk };
    });

    if (!report.presentTiles.dataGroundGuardsNaN || !report.presentTiles.presHasDispose || !report.presentTiles.presSwipesSafe || !report.presentTiles.presFovSafe || !report.presentTiles.presFanSafe || !report.presentTiles.presShadowZeroStepSafe || !report.presentTiles.presWindowViewSafe) {
      findings.push('F145_present: ' + JSON.stringify(report.presentTiles));
    }
    if (!report.presentTiles.ytHasDispose || !report.presentTiles.ytCamSafe || report.presentTiles.ytUpdThrew || !report.presentTiles.ytQuoteSafe || !report.presentTiles.ytDisposedOk) {
      findings.push('F145_yazam_tiles: ' + JSON.stringify(report.presentTiles));
    }

    // =========================================================================
    // 4. F146 — buildings/plugin.js + 50-life-lite.js + look-pro.js
    // =========================================================================
    report.plugins = await page.evaluate(async () => {
      const bldSrc = await (await fetch('./mods/plugins/buildings/plugin.js')).text();
      const lifeSrc = await (await fetch('./adapters/50-life-lite.js')).text();
      const lpSrc = await (await fetch('./mods/shaders/look-pro.js')).text();

      // Test live 50-life-lite disable -> re-enable: GPU dispose & YZTraffic cleanup & dt=NaN guard
      const lifeBefore = window.YZTraffic;
      let lifeGeosDisposed = 0, lifeMatsDisposed = 0, lifeTexDisposed = 0;
      if (lifeBefore && lifeBefore.carMesh) {
        for (const m of [lifeBefore.carMesh, lifeBefore.pedMesh, lifeBefore.heads, lifeBefore.tails]) {
          if (!m) continue;
          const g = m.geometry; if (g && !g._r27) { g._r27 = 1; const og = g.dispose.bind(g); g.dispose = () => { lifeGeosDisposed++; og(); }; }
          const mt = m.material; if (mt && !mt._r27) { mt._r27 = 1; const om = mt.dispose.bind(mt); mt.dispose = () => { lifeMatsDisposed++; om(); }; }
          if (mt && mt.map && !mt.map._r27) { mt.map._r27 = 1; const ot = mt.map.dispose.bind(mt.map); mt.map.dispose = () => { lifeTexDisposed++; ot(); }; }
        }
      }
      await YZW.enable('life-lite', false, true);
      const lifeGlobalCleared = !window.YZTraffic;
      await YZW.enable('life-lite', true, true);
      await new Promise(r => setTimeout(r, 150));
      const lifeReenabled = !!(window.YZTraffic && window.YZTraffic.carMesh && window.YZTraffic.cars.length === 80);

      // Test live buildings disable -> re-enable: InstancedMesh geometries + textures disposed
      let bldGeosDisposed = 0, bldTexDisposed = 0;
      const bldGrp = YZW.world.scene.getObjectByName('kit');
      if (bldGrp) {
        bldGrp.traverse(o => {
          if (o.isInstancedMesh && o.geometry && !o.geometry._r27) {
            o.geometry._r27 = 1;
            const og = o.geometry.dispose.bind(o.geometry);
            o.geometry.dispose = () => { bldGeosDisposed++; og(); };
          }
          if (o.material && o.material.map && !o.material.map._r27) {
            o.material.map._r27 = 1;
            const ot = o.material.map.dispose.bind(o.material.map);
            o.material.map.dispose = () => { bldTexDisposed++; ot(); };
          }
        });
      }
      await YZW.enable('buildings', false, true);
      const bldGlobalCleared = !window.YZBuildings;
      await YZW.enable('buildings', true, true);
      await new Promise(r => setTimeout(r, 300));
      const bldReenabled = !!window.YZBuildings;

      // Static/structural checks for guards in buildings/life-lite/look-pro
      const bldHasAsyncAbort = /fetch\(BASE \+ 'dekel\.json'\)\)[\s\S]{0,120}if \(!S\.on\) return/.test(bldSrc);
      const lifeGuardsDt = /update\(dt,\s*world\)\s*\{[\s\S]{0,120}Number\.isFinite\(dt\)/.test(lifeSrc);
      const lifeGuardsRecolor = /function recolorPeds[\s\S]{0,80}!L\.pedMesh/.test(lifeSrc);
      const lpDisposesDomeAndHeads = /L\.dome\.geometry\.dispose/.test(lpSrc) && /L\.heads\.geometry\.dispose/.test(lpSrc) && /L\.world\s*=\s*null/.test(lpSrc);

      return {
        lifeGeosDisposed, lifeMatsDisposed, lifeTexDisposed, lifeGlobalCleared, lifeReenabled, lifeGuardsDt, lifeGuardsRecolor,
        bldGeosDisposed, bldTexDisposed, bldGlobalCleared, bldReenabled, bldHasAsyncAbort,
        lpDisposesDomeAndHeads
      };
    });

    if (report.plugins.lifeGeosDisposed < 4 || report.plugins.lifeMatsDisposed < 4 || report.plugins.lifeTexDisposed < 1 || !report.plugins.lifeGlobalCleared || !report.plugins.lifeReenabled || !report.plugins.lifeGuardsDt || !report.plugins.lifeGuardsRecolor) {
      findings.push('F146_life_lite: ' + JSON.stringify(report.plugins));
    }
    if (report.plugins.bldGeosDisposed < 7 || report.plugins.bldTexDisposed < 1 || !report.plugins.bldGlobalCleared || !report.plugins.bldReenabled || !report.plugins.bldHasAsyncAbort) {
      findings.push('F146_buildings: ' + JSON.stringify(report.plugins));
    }
    if (!report.plugins.lpDisposesDomeAndHeads) {
      findings.push('F146_look_pro: ' + JSON.stringify(report.plugins));
    }

    // Visual screenshot of live world after plugin enable/disable roundtrip
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, `dh27_world_${tag}.jpg`), type: 'jpeg', quality: 65 });

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    if (faults.length) findings.push('YZW.faults: ' + JSON.stringify(faults));
    if (consoleErrs.length) findings.push('consoleErrs: ' + JSON.stringify(consoleErrs));

    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R27_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R27 (${tag}) ===`);
    console.log('FINDINGS:', findings.length);
    console.log(JSON.stringify(report, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(findings.length && tag === 'after' ? 1 : 0);
})();
