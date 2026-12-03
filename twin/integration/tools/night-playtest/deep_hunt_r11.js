// Deep interactive bug hunt Round 11 (lane l029 — base packet 029 continuation)
// Targets areas r1-r10 did not cover:
// 1. SpaceX/A27 drawer (80-spacex-a27-world-orchestrator.js + 76-mission-control-hud.js):
//    blank Vector HUD canvas (wrong arg signature), crushed 116px/168px portrait width,
//    landscape 844x390 bottom overflow, panel exclusivity & Escape _yzHandled leak
// 2. Version HUD (01-version-hud.js) + Compare Mode (host.css body.yz-cmp) HUD bleed:
//    blank panel on immediate click, panel exclusivity, landscape clip, Escape _yzHandled,
//    #yzw-version-badge / #yzw-spacex-a27-pill / #yzBadge / #yzHUDp bleeding into Compare Mode
// 3. host.js loadScript deduplication & plugin disable -> re-enable lifecycles:
//    duplicate <script> injection on re-enable (procgen/sky/physics), GPU geometry/state leaks
//    in 52-procgen.js / 50-life-lite.js / 15-sky.js / 56-assets.js, and assets.dispose() unhiding
//    original car parts while ariel-car is active
// 4. 65-bina-bonah-assets.js (unused matD leak on site spawn, dispose guard) +
//    68-step-ecosystem-bridge.js (ecosystemRegistry cleanup) + 05-safety.js (S.cam.pitch NaN guard)
// 5. 10-physics.js drone mode enter/disable/re-enable lifecycle + host.js setMode() closing #yzMap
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
  const rootDir = path.resolve(__dirname, '../..');
  const { server, port } = await startStaticServer(rootDir);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const findings = [];
  const report = { tag };

  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const consoleErrs = [];
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        consoleErrs.push(m.text().slice(0, 220));
      }
    });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZDev && window.YZMap && window.YZCompare && window.ESH27UnifiedSuite && window.YZW_VersionHUD, null, { timeout: 60000 });
    await page.waitForFunction(() => {
      const p = YZW.plugins();
      const pr = p.find(x => x.id === 'procgen');
      const sk = p.find(x => x.id === 'sky');
      const ph = p.find(x => x.id === 'physics');
      const as = p.find(x => x.id === 'assets');
      return (!pr || pr.state === 'on') && (!sk || sk.state === 'on') && (!ph || ph.state === 'on') && (!as || as.state === 'on');
    }, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1000);

    // -------------------------------------------------------------------------
    // 1. SpaceX/A27 Drawer + Vector Mission Control HUD
    // -------------------------------------------------------------------------
    const spacexRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      // Open sheet first to test panel exclusivity when clicking SpaceX pill
      YZW.openSheet('modes');
      await wait(100);
      const pill = document.getElementById('yzw-spacex-a27-pill');
      const drawer = document.getElementById('yzw-spacex-a27-drawer');
      if (pill) pill.click();
      await wait(150);

      const sheetStillOpen = vis('yzSheet');
      const drawerRect412 = drawer ? drawer.getBoundingClientRect() : null;

      // Check Vector HUD canvas painted pixels (non-zero alpha pixels)
      const cv = drawer ? drawer.querySelector('canvas') : null;
      let nonZeroPx = 0, totalPx = 0, uniqueColors = 0;
      if (cv) {
        const c2 = cv.getContext('2d');
        const img = c2.getImageData(0, 0, cv.width, cv.height).data;
        totalPx = cv.width * cv.height;
        const cols = new Set();
        for (let i = 0; i < img.length; i += 4) {
          if (img[i + 3] > 0) {
            nonZeroPx++;
            if (cols.size < 64) cols.add(((img[i] >> 4) << 8) | ((img[i + 1] >> 4) << 4) | (img[i + 2] >> 4));
          }
        }
        uniqueColors = cols.size;
      }

      // Test Escape _yzHandled in dev draw mode (Escape should close SpaceX drawer without deleting draw points)
      if (drawer && vis('yzw-spacex-a27-drawer')) pill.click();
      await wait(80);
      YZW.setMode('dev', true);
      await wait(250);
      const drawBtn = document.getElementById('yzDraw');
      if (drawBtn) drawBtn.click();
      await wait(100);
      if (window.YZDev && YZDev.pts) { YZDev.pts.push({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }); }
      const ptsBefore = window.YZDev && YZDev.pts ? YZDev.pts.length : 0;
      if (pill) pill.click();
      await wait(100);
      const openBeforeEsc = vis('yzw-spacex-a27-drawer');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(100);
      const openAfterEsc = vis('yzw-spacex-a27-drawer');
      const ptsAfter = window.YZDev && YZDev.pts ? YZDev.pts.length : 0;
      if (drawBtn && window.YZDev && YZDev.drawing) drawBtn.click();
      YZW.setMode('walk', true);
      await wait(150);

      // Re-open SpaceX drawer for screenshot on 412x915
      if (pill && !vis('yzw-spacex-a27-drawer')) pill.click();
      await wait(150);

      return {
        sheetStillOpen,
        width412: drawerRect412 ? Math.round(drawerRect412.width) : 0,
        nonZeroPx,
        totalPx,
        uniqueColors,
        ptsBefore,
        openBeforeEsc,
        openAfterEsc,
        ptsAfter,
      };
    });
    await page.screenshot({ path: path.join(SHOTS, `dh11_spacex_412_${tag}.jpg`), type: 'jpeg', quality: 82 });

    // Check 360x800 portrait width and 844x390 landscape height/scroll for SpaceX & Version HUD
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(200);
    const spacex360 = await page.evaluate(() => {
      const d = document.getElementById('yzw-spacex-a27-drawer');
      const r = d ? d.getBoundingClientRect() : null;
      return r ? { w: Math.round(r.width), l: Math.round(r.left), r: Math.round(r.right), b: Math.round(r.bottom) } : null;
    });

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(250);
    const landHud = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const d = document.getElementById('yzw-spacex-a27-drawer');
      const csD = d ? getComputedStyle(d) : null;
      const rD = d ? d.getBoundingClientRect() : null;

      // Now test Version HUD immediate render, exclusivity, landscape clip, Escape _yzHandled
      const vb = document.getElementById('yzw-version-badge');
      const vp = document.getElementById('yzw-version-panel');
      if (vb) vb.click();
      // Read IMMEDIATELY (before 500ms update tick)
      const immediateHtmlLen = vp ? vp.innerHTML.trim().length : 0;
      const spacexClosedByVer = d ? getComputedStyle(d).display === 'none' : true;
      await wait(600);
      const rV = vp ? vp.getBoundingClientRect() : null;
      const csV = vp ? getComputedStyle(vp) : null;

      // Test Escape _yzHandled on Version HUD
      if (vb && getComputedStyle(vp).display !== 'none') vb.click();
      await wait(80);
      YZW.setMode('dev', true);
      await wait(250);
      const drawBtn = document.getElementById('yzDraw');
      if (drawBtn) drawBtn.click();
      await wait(80);
      if (window.YZDev && YZDev.pts) { YZDev.pts.push({ x: 0, z: 0 }, { x: 8, z: 0 }, { x: 8, z: 8 }); }
      const vPtsBefore = window.YZDev && YZDev.pts ? YZDev.pts.length : 0;
      if (vb) vb.click();
      await wait(80);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(80);
      const vOpenAfterEsc = vp ? getComputedStyle(vp).display !== 'none' : false;
      const vPtsAfter = window.YZDev && YZDev.pts ? YZDev.pts.length : 0;
      if (drawBtn && window.YZDev && YZDev.drawing) drawBtn.click();
      YZW.setMode('walk', true);
      await wait(150);

      return {
        spacexBottomLand: rD ? Math.round(rD.bottom) : 0,
        spacexOverflowY: csD ? csD.overflowY : '',
        immediateHtmlLen,
        spacexClosedByVer,
        verBottomLand: rV ? Math.round(rV.bottom) : 0,
        verOverflowY: csV ? csV.overflowY : '',
        vPtsBefore,
        vPtsAfter,
        vOpenAfterEsc,
      };
    });
    await page.setViewportSize({ width: 412, height: 915 });
    await page.waitForTimeout(200);

    report.spacexRes = spacexRes;
    report.spacex360 = spacex360;
    report.landHud = landHud;

    if (spacexRes.nonZeroPx < 500 || spacexRes.uniqueColors < 3) findings.push(`F70a SpaceX Vector HUD canvas blank/unpainted: nonZeroPx=${spacexRes.nonZeroPx}, uniqueColors=${spacexRes.uniqueColors}`);
    if (spacexRes.width412 < 240) findings.push(`F70b SpaceX drawer crushed on 412x915 portrait: width=${spacexRes.width412}px (<240)`);
    if (spacex360 && spacex360.w < 240) findings.push(`F70c SpaceX drawer crushed on 360x800 portrait: width=${spacex360.w}px (<240)`);
    if (spacexRes.sheetStillOpen) findings.push('F70d SpaceX pill click did not close open #yzSheet');
    if (spacexRes.ptsBefore > 0 && spacexRes.ptsAfter < spacexRes.ptsBefore) findings.push(`F70e Escape closing SpaceX drawer leaked to dev drawing (pts ${spacexRes.ptsBefore}->${spacexRes.ptsAfter})`);
    if (landHud.spacexBottomLand > 390) findings.push(`F70f SpaceX drawer overflows landscape 844x390 bottom: ${landHud.spacexBottomLand}px > 390`);

    if (landHud.immediateHtmlLen < 40) findings.push(`F71a Version HUD panel empty on immediate click: htmlLen=${landHud.immediateHtmlLen}`);
    if (!landHud.spacexClosedByVer) findings.push('F71b Version badge click did not close open SpaceX drawer');
    if (landHud.verBottomLand > 390) findings.push(`F71c Version HUD panel overflows landscape 844x390 bottom: ${landHud.verBottomLand}px > 390`);
    if (landHud.vPtsBefore > 0 && landHud.vPtsAfter < landHud.vPtsBefore) findings.push(`F71d Escape closing Version HUD leaked to dev drawing (pts ${landHud.vPtsBefore}->${landHud.vPtsAfter})`);

    // -------------------------------------------------------------------------
    // 2. Compare Mode (body.yz-cmp) HUD Bleed
    // -------------------------------------------------------------------------
    const cmpBleed = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      // Open version & spacex before entering compare
      const vb = document.getElementById('yzw-version-badge');
      if (vb) vb.click();
      await wait(80);
      YZW.setMode('compare', true);
      await wait(400);
      const out = {
        cmpClass: document.body.classList.contains('yz-cmp'),
        verBadgeVis: vis('yzw-version-badge'),
        verPanelVis: vis('yzw-version-panel'),
        spacexPillVis: vis('yzw-spacex-a27-pill'),
        spacexDrawerVis: vis('yzw-spacex-a27-drawer'),
        yzBadgeVis: vis('yzBadge'),
        yzHUDpVis: vis('yzHUDp'),
      };
      return out;
    });
    await page.screenshot({ path: path.join(SHOTS, `dh11_cmp_hud_${tag}.jpg`), type: 'jpeg', quality: 82 });
    await page.evaluate(async () => {
      if (window.YZCompare && YZCompare.leave) YZCompare.leave(); else YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 250));
    });
    report.cmpBleed = cmpBleed;
    if (cmpBleed.verBadgeVis || cmpBleed.verPanelVis || cmpBleed.spacexPillVis || cmpBleed.spacexDrawerVis || cmpBleed.yzBadgeVis || cmpBleed.yzHUDpVis) {
      findings.push(`F71e Compare mode HUD bleed: ${JSON.stringify(cmpBleed)}`);
    }

    // -------------------------------------------------------------------------
    // 3. host.js loadScript dedupe & plugin disable -> re-enable lifecycles
    // -------------------------------------------------------------------------
    const lifecycle = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const faultsBefore = YZW.faults.length;
      const scriptsBefore = document.querySelectorAll('head script[src]').length;

      // Cycle procgen, sky, life-lite off -> on twice
      const geoms0 = YZW.world.renderer.info.memory.geometries;
      for (const id of ['procgen', 'sky', 'life-lite']) {
        YZW.enable(id, false, true);
      }
      await wait(250);
      const procgenHudAfterOff = document.getElementById('yzHUDp') ? document.getElementById('yzHUDp').textContent : '';
      for (const id of ['procgen', 'sky', 'life-lite']) {
        YZW.enable(id, true, true);
      }
      await wait(900);
      const geoms1 = YZW.world.renderer.info.memory.geometries;
      for (const id of ['procgen', 'sky', 'life-lite']) {
        YZW.enable(id, false, true);
      }
      await wait(250);
      for (const id of ['procgen', 'sky', 'life-lite']) {
        YZW.enable(id, true, true);
      }
      await wait(900);
      const geoms2 = YZW.world.renderer.info.memory.geometries;
      const scriptsAfter = document.querySelectorAll('head script[src]').length;

      // Test assets disable while ariel-car is active: should NOT unhide red-box car parts
      let carVisAfterAssetsOff = -1;
      let carGroup = null;
      YZW.world.scene.traverse(o => { if (!carGroup && o.userData && o.userData.wheels && o.isGroup) carGroup = o; });
      const assetsStateBefore = (YZW.plugins().find(p => p.id === 'assets') || {}).state;
      const arielStateBefore = (YZW.plugins().find(p => p.id === 'ariel-car') || {}).state;
      if (carGroup && assetsStateBefore === 'on' && arielStateBefore === 'on') {
        YZW.enable('assets', false, true);
        // Check immediately on the same tick (before ariel-car's next update hides them again)
        carVisAfterAssetsOff = carGroup.children.filter(c => c.visible).length;
        await wait(250);
        YZW.enable('assets', true, true);
        await wait(400);
      }

      const statesAfter = {};
      for (const id of ['procgen', 'sky', 'life-lite', 'assets']) {
        statesAfter[id] = (YZW.plugins().find(p => p.id === id) || {}).state;
      }

      return {
        faultsDelta: YZW.faults.length - faultsBefore,
        scriptsBefore,
        scriptsAfter,
        scriptsAdded: scriptsAfter - scriptsBefore,
        geoms0, geoms1, geoms2,
        geomsLeakPerCycle: geoms2 - geoms1,
        carVisAfterAssetsOff,
        statesAfter,
        procgenHudAfterOff: procgenHudAfterOff.slice(0, 80),
      };
    });
    report.lifecycle = lifecycle;

    if (lifecycle.scriptsAdded > 0) findings.push(`F72a host.js loadScript injected ${lifecycle.scriptsAdded} duplicate <script> tags on plugin re-enable`);
    if (lifecycle.geomsLeakPerCycle > 3) findings.push(`F72b GPU geometry leak across procgen/sky/life-lite disable->re-enable cycle: +${lifecycle.geomsLeakPerCycle} geoms (${lifecycle.geoms1}->${lifecycle.geoms2})`);
    if (lifecycle.carVisAfterAssetsOff > 2) findings.push(`F72c 56-assets.js dispose() unhid ${lifecycle.carVisAfterAssetsOff} car children while ariel-car is active`);
    if (lifecycle.faultsDelta > 0) findings.push(`F72d Plugin lifecycle triggered ${lifecycle.faultsDelta} faults`);

    // -------------------------------------------------------------------------
    // 4. Bina Bonah + Step Ecosystem Bridge + Safety NaN pitch guard
    // -------------------------------------------------------------------------
    const ecoSafety = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const faultsBefore = YZW.faults.length;

      // Bina Bonah site spawn & dispose
      const bbRes = { spawned: false, siteChildMats: 0, okAfterDispose: true };
      if (window.ESHBinaBonah && ESHBinaBonah.spawnInScene) {
        const siteMesh = ESHBinaBonah.spawnInScene('SITE-08', 5, 0, 5);
        bbRes.spawned = !!siteMesh;
        YZW.enable('bina-bonah-assets', false, true);
        await wait(150);
        // After disable, calling spawnInScene should NOT add orphaned meshes to scene
        const beforeSceneChildren = YZW.world.scene.children.length;
        let orphanAdded = false;
        try {
          if (window.ESHBinaBonah && ESHBinaBonah.spawnInScene) {
            ESHBinaBonah.spawnInScene('BL-01', 1, 0, 1);
            orphanAdded = YZW.world.scene.children.length > beforeSceneChildren;
          }
        } catch (e) {}
        bbRes.orphanAddedWhileDisabled = orphanAdded;
        YZW.enable('bina-bonah-assets', true, true);
        await wait(150);
      }

      // Step ecosystem bridge disable clears world.ecosystemRegistry
      YZW.enable('step-ecosystem-bridge', false, true);
      await wait(120);
      const regAfterDisable = YZW.world.ecosystemRegistry;
      YZW.enable('step-ecosystem-bridge', true, true);
      await wait(120);
      const regAfterReenable = Array.isArray(YZW.world.ecosystemRegistry) ? YZW.world.ecosystemRegistry.length : 0;

      // 05-safety.js NaN guard on S.cam.pitch
      const prevPitch = YZW.world.G27.S.cam.pitch;
      YZW.world.G27.S.cam.pitch = NaN;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      const pitchAfterNaN = YZW.world.G27.S.cam.pitch;
      const pitchRecovered = Number.isFinite(pitchAfterNaN);
      if (!pitchRecovered) YZW.world.G27.S.cam.pitch = Number.isFinite(prevPitch) ? prevPitch : 0.25;

      return {
        faultsDelta: YZW.faults.length - faultsBefore,
        bbRes,
        regClearedOnDisable: regAfterDisable == null,
        regAfterReenable,
        pitchRecovered,
      };
    });
    report.ecoSafety = ecoSafety;

    if (ecoSafety.bbRes && ecoSafety.bbRes.orphanAddedWhileDisabled) findings.push('F73a bina-bonah-assets spawnInScene() still adds orphaned meshes to scene while plugin is disabled');
    if (!ecoSafety.regClearedOnDisable) findings.push('F73b step-ecosystem-bridge dispose() did not clear world.ecosystemRegistry');
    if (!ecoSafety.pitchRecovered) findings.push('F73c 05-safety.js does not recover S.cam.pitch from NaN');

    // -------------------------------------------------------------------------
    // 5. Physics drone mode lifecycle + host.js setMode() closing open #yzMap
    // -------------------------------------------------------------------------
    const droneMap = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const faultsBefore = YZW.faults.length;

      // Enter drone mode -> check immediate world.player.pos sync, then disable physics mid-flight
      YZW.setMode('walk', true);
      await wait(150);
      YZW.setMode('drone', true);
      const droneMesh = YZW.world.G27 && YZW.world.G27.drone;
      const enterPosDist = droneMesh ? Math.hypot(
        YZW.world.player.pos.x - droneMesh.position.x,
        YZW.world.player.pos.z - droneMesh.position.z
      ) : -1;
      await wait(300);

      // Disable physics while in drone mode -> should cleanly fall back to walk and hide drone mesh
      YZW.enable('physics', false, true);
      await wait(250);
      const modeAfterPhysOff = YZW.mode();
      const droneVisAfterOff = droneMesh ? droneMesh.visible : false;
      YZW.enable('physics', true, true);
      await wait(350);
      const physStateReenabled = (YZW.plugins().find(p => p.id === 'physics') || {}).state;

      // Open 2D map, then call YZW.setMode('car') -> #yzMap should close cleanly
      if (window.YZMap && YZMap.openMap) YZMap.openMap();
      await wait(250);
      const mapOpenBefore = !!(window.YZMap && YZMap.open);
      YZW.setMode('car', true);
      await wait(250);
      const mapOpenAfterSetMode = !!(window.YZMap && YZMap.open);
      const mapClassAfterSetMode = document.body.classList.contains('yz-map-open');
      if (window.YZMap && YZMap.open && YZMap.close) YZMap.close();
      YZW.setMode('walk', true);
      await wait(150);

      return {
        faultsDelta: YZW.faults.length - faultsBefore,
        enterPosDist: Math.round(enterPosDist * 100) / 100,
        modeAfterPhysOff,
        droneVisAfterOff,
        physStateReenabled,
        mapOpenBefore,
        mapOpenAfterSetMode,
        mapClassAfterSetMode,
      };
    });
    report.droneMap = droneMap;

    if (droneMap.enterPosDist > 1) findings.push(`F74e Drone mesh & player.pos desynced on frame 0 of drone.enter(): ${droneMap.enterPosDist}m`);
    if (droneMap.modeAfterPhysOff !== 'walk' || droneMap.droneVisAfterOff) {
      findings.push(`F74a Disabling physics mid-drone did not recover cleanly: mode=${droneMap.modeAfterPhysOff}, droneVis=${droneMap.droneVisAfterOff}`);
    }
    if (droneMap.physStateReenabled !== 'on') findings.push(`F74b physics plugin failed to re-enable cleanly: state=${droneMap.physStateReenabled}`);
    if (droneMap.mapOpenBefore && (droneMap.mapOpenAfterSetMode || droneMap.mapClassAfterSetMode)) {
      findings.push(`F74c YZW.setMode('car') left #yzMap stuck open (open=${droneMap.mapOpenAfterSetMode}, bodyClass=${droneMap.mapClassAfterSetMode})`);
    }
    if (droneMap.faultsDelta > 0) findings.push(`F74d Drone/Map transitions triggered ${droneMap.faultsDelta} faults`);

    report.consoleErrs = consoleErrs;
    report.faults = await page.evaluate(() => (window.YZW && YZW.faults ? YZW.faults.slice() : []));
    if (consoleErrs.length) findings.push(`CONSOLE_ERRORS: ${consoleErrs.join(' | ')}`);
    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R11_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
