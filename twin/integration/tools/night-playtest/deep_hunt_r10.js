// Deep interactive bug hunt Round 10 (lane l029 — base packet 029 continuation)
// Targets areas r1-r9 did not cover:
// 1. Multiplayer (?mp=testroom) + Wanted (66-wanted.js): HUD/panel bleed into inside/compare/acct,
//    #yzMp vs #yzWanted overlap in dev & landscape 844x390, panel stacking & Escape e._yzHandled,
//    wanted disable/re-enable badge visibility & off-state add() guard
// 2. Module disable -> re-enable lifecycle (livestreet rebuild, atmo-lite road/walk/terrain night emissive
//    & AQI fog recovery, beautyday treeLift emissive restore, aviation dispose/exit env restore)
// 3. host.js openSheet() / #bMenu / #bMine exclusivity against #yzAcctP / #yzw-version-panel / #yzw-spacex-a27-drawer / #yzMpP
// 4. Presentation mode (?pres=1, 00-pres.js) + Telemetry (?p=tester, 62-telemetry.js) mode tracking & clean/map HUD bleed
// 5. Drone (10-physics.js) immediate pos sync & physics disable cleanup + Boat (45-maritime.js) repeated enter/exit geometry leak check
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
    // =========================================================================
    // SESSION A: Main world with ?mp=testroom&p=tester
    // =========================================================================
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const consoleErrs = [];
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        consoleErrs.push(m.text().slice(0, 220));
      }
    });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&mp=testroom&mpsrv=ws://127.0.0.1:1&p=tester&tel=http://127.0.0.1:1/e`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZMP && window.YZWanted && window.YZAcct && window.YZDev && window.YZMap, null, { timeout: 60000 });
    await page.waitForFunction(() => {
      const p = YZW.plugins();
      const mt = p.find(x => x.id === 'maritime');
      const av = p.find(x => x.id === 'aviation');
      return (!mt || mt.state === 'on') && (!av || av.state === 'on');
    }, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1000);

    // -------------------------------------------------------------------------
    // 1. Multiplayer + Wanted: HUD overlap, bleed into inside/compare/acct,
    //    panel stacking, Escape e._yzHandled, and wanted disable/re-enable
    // -------------------------------------------------------------------------
    const mpWanted = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const rect = id => {
        const el = document.getElementById(id);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
      };
      const hit = (a, b) => !!(a && b && a.w > 0 && b.w > 0 && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);

      // Trigger 2 wanted stars
      YZWanted.add(150, 'test');
      await wait(120);

      // Check overlap in dev mode on 412x915
      YZW.setMode('dev', true);
      await wait(150);
      const devWantedR = rect('yzWanted');
      const devMpR = rect('yzMp');
      const devOverlap = hit(devWantedR, devMpR);

      // Check #yzMpP Escape while drawing in dev
      YZDev.startDraw();
      YZDev.addPoint(0, 0);
      YZDev.addPoint(30, 0);
      YZDev.addPoint(30, 30);
      document.getElementById('yzMp').click();
      await wait(80);
      const mpOpenBeforeEsc = vis('yzMpP');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      await wait(80);
      const mpOpenAfterEsc = vis('yzMpP');
      const devPtsAfterMpEsc = YZDev.D.pts.length;
      const devDrawAfterMpEsc = YZDev.D.draw;
      YZDev.clearPlot && YZDev.clearPlot();
      YZW.setMode('walk', true);
      await wait(150);

      // Check #yzMp / #yzMpP bleed into inside, compare, acct
      document.getElementById('yzMp').click();
      await wait(60);
      const b0 = YZW.world.data.near(YZW.world.player.pos.x, YZW.world.player.pos.z, 200)[0];
      G27.enterInterior('own', b0);
      await wait(150);
      const inInterior = { mpChip: vis('yzMp'), mpPanel: vis('yzMpP'), telBadge: vis('w27tel') };
      G27.exitInterior();
      await wait(120);

      document.getElementById('yzMp').click();
      await wait(60);
      YZW.setMode('compare', true);
      await wait(180);
      const inCompare = { mpChip: vis('yzMp'), mpPanel: vis('yzMpP'), telBadge: vis('w27tel') };
      YZW.setMode('walk', true);
      await wait(150);

      // Open #yzMpP then open #yzSheet / #yzAcctP -> #yzMpP should close!
      if (!vis('yzMpP')) document.getElementById('yzMp').click();
      await wait(60);
      YZW.openSheet('modes');
      await wait(60);
      const mpPanelUnderSheet = vis('yzMpP');
      YZW.closeSheet();
      await wait(60);

      if (!vis('yzMpP')) document.getElementById('yzMp').click();
      await wait(60);
      const acctBtn = document.getElementById('yzAcct');
      if (acctBtn) acctBtn.click();
      await wait(80);
      const inAcct = { mpChip: vis('yzMp'), mpPanel: vis('yzMpP') };
      if (window.YZAcct && YZAcct.close) YZAcct.close();
      await wait(60);

      // Test goHome closes #yzMpP
      if (!vis('yzMpP')) document.getElementById('yzMp').click();
      await wait(60);
      YZW.goHome();
      await wait(100);
      YZW.intro.on = false;
      const mpPanelAfterGoHome = vis('yzMpP');

      // Test wanted disable -> add() while off -> re-enable badge visible
      const levelBeforeDisable = YZWanted.level();
      YZW.enable('wanted', false);
      await wait(80);
      const countBeforeOffAdd = YZWanted.st.count;
      YZWanted.add(100, 'while-off');
      const countAfterOffAdd = YZWanted.st.count;
      YZW.enable('wanted', true);
      await wait(120);
      const wantedVisAfterReenable = vis('yzWanted');
      const wantedLevelAfterReenable = YZWanted.level();

      return {
        devWantedR, devMpR, devOverlap,
        mpOpenBeforeEsc, mpOpenAfterEsc, devPtsAfterMpEsc, devDrawAfterMpEsc,
        inInterior, inCompare, inAcct,
        mpPanelUnderSheet, mpPanelAfterGoHome,
        levelBeforeDisable, countBeforeOffAdd, countAfterOffAdd,
        wantedVisAfterReenable, wantedLevelAfterReenable,
      };
    });
    report.mpWanted = mpWanted;

    // Also test landscape 844x390 overlap between #yzWanted and #yzMp
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `dh10_mp_wanted_land_${tag}.jpg`), type: 'jpeg', quality: 78 });
    const landOverlapRes = await page.evaluate(() => {
      const rect = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden || getComputedStyle(el).display === 'none') return null;
        const r = el.getBoundingClientRect();
        return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
      };
      const hit = (a, b) => !!(a && b && a.w > 0 && b.w > 0 && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
      const wR = rect('yzWanted'), mR = rect('yzMp');
      return { wR, mR, overlap: hit(wR, mR) };
    });
    report.mpWantedLand = landOverlapRes;
    await page.setViewportSize({ width: 412, height: 915 });
    await page.waitForTimeout(200);

    if (mpWanted.devOverlap) findings.push({ id: 'F65a-wanted-overlaps-mp-dev', detail: { devWantedR: mpWanted.devWantedR, devMpR: mpWanted.devMpR } });
    if (landOverlapRes.overlap) findings.push({ id: 'F65b-wanted-overlaps-mp-landscape', detail: landOverlapRes });
    if (mpWanted.devPtsAfterMpEsc < 3 || !mpWanted.devDrawAfterMpEsc) findings.push({ id: 'F65c-mp-esc-wipes-dev-plot', detail: { pts: mpWanted.devPtsAfterMpEsc, draw: mpWanted.devDrawAfterMpEsc } });
    if (mpWanted.inInterior.mpChip || mpWanted.inInterior.mpPanel) findings.push({ id: 'F65d-mp-bleeds-interior', detail: mpWanted.inInterior });
    if (mpWanted.inCompare.mpChip || mpWanted.inCompare.mpPanel) findings.push({ id: 'F65e-mp-bleeds-compare', detail: mpWanted.inCompare });
    if (mpWanted.inAcct.mpChip || mpWanted.inAcct.mpPanel) findings.push({ id: 'F65f-mp-bleeds-acct', detail: mpWanted.inAcct });
    if (mpWanted.mpPanelUnderSheet) findings.push({ id: 'F65g-mp-panel-stacks-under-sheet', detail: true });
    if (mpWanted.mpPanelAfterGoHome) findings.push({ id: 'F65h-mp-panel-open-after-goHome', detail: true });
    if (mpWanted.countAfterOffAdd > mpWanted.countBeforeOffAdd) findings.push({ id: 'F66a-wanted-accepts-offense-while-disabled', detail: { before: mpWanted.countBeforeOffAdd, after: mpWanted.countAfterOffAdd } });
    if (mpWanted.wantedLevelAfterReenable > 0 && !mpWanted.wantedVisAfterReenable) findings.push({ id: 'F66b-wanted-badge-hidden-after-reenable', detail: { level: mpWanted.wantedLevelAfterReenable, vis: mpWanted.wantedVisAfterReenable } });

    // -------------------------------------------------------------------------
    // 2. Module Disable -> Re-enable Lifecycle & Night Emissive / AQI Fog
    // -------------------------------------------------------------------------
    const lifecycleRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const emSum = m => m && m.emissive ? +(m.emissive.r + m.emissive.g + m.emissive.b).toFixed(4) : 0;

      // Wait briefly for livestreet to build (force tryBuild if needed)
      if (window.YZLiveStreet && !YZLiveStreet.built) {
        YZLiveStreet.t0 = performance.now() - 10000;
        if (YZLiveStreet.tryBuild) YZLiveStreet.tryBuild();
      }
      await wait(200);
      const lsBuiltBefore = !!(window.YZLiveStreet && YZLiveStreet.built);
      const lsChildrenBefore = (window.YZLiveStreet && YZLiveStreet.root) ? YZLiveStreet.root.children.length : 0;

      // Disable & re-enable livestreet
      YZW.enable('livestreet', false);
      await wait(120);
      const lsBuiltAfterDisable = !!(window.YZLiveStreet && YZLiveStreet.built);
      YZW.enable('livestreet', true);
      await wait(120);
      if (window.YZLiveStreet && YZLiveStreet.tryBuild) {
        YZLiveStreet.t0 = performance.now() - 10000;
        YZLiveStreet.tryBuild();
      }
      await wait(200);
      const lsBuiltAfterReenable = !!(window.YZLiveStreet && YZLiveStreet.built);
      const lsChildrenAfterReenable = (window.YZLiveStreet && YZLiveStreet.root) ? YZLiveStreet.root.children.length : 0;

      // Night time -> check atmo-lite & beautyday emissive cleanup on disable
      YZW.setTime({ preset: 'night' });
      await wait(250);
      const MAT = YZW.world.data.MAT;
      const roadEmNight = emSum(MAT && MAT.road);
      const walkEmNight = emSum(MAT && MAT.walk);
      const terrEmNight = emSum(MAT && MAT.terrain);

      YZW.enable('atmo-lite', false);
      await wait(120);
      const roadEmAfterAtmoOff = emSum(MAT && MAT.road);
      const walkEmAfterAtmoOff = emSum(MAT && MAT.walk);
      const terrEmAfterAtmoOff = emSum(MAT && MAT.terrain);
      YZW.enable('atmo-lite', true);
      await wait(150);

      // Beautyday treeLift emissive cleanup on disable
      const treeMat = window.YZMAT && YZMAT.get && YZMAT.get('ground.trees');
      const treeEmBefore = emSum(treeMat);
      YZW.enable('beautyday', false);
      await wait(100);
      const treeEmAfterDisable = emSum(treeMat);
      YZW.enable('beautyday', true);
      await wait(120);

      // AQI fog cap recovery: golden time, aqi 250 -> wait -> aqi 0 -> wait
      YZW.setTime({ preset: 'golden' });
      YZW.setWeather({ mode: 'manual', visibility: 20000, aqi: 250 });
      await wait(300);
      const fogHighAqi = Math.round(YZW.world.scene.fog ? YZW.world.scene.fog.far : -1);
      YZW.setWeather({ mode: 'manual', visibility: 20000, aqi: 0 });
      await wait(350);
      const fogAfterAqiClear = Math.round(YZW.world.scene.fog ? YZW.world.scene.fog.far : -1);
      YZW.setWeather({ mode: 'manual', aqi: 45 });

      return {
        lsBuiltBefore, lsChildrenBefore, lsBuiltAfterDisable, lsBuiltAfterReenable, lsChildrenAfterReenable,
        roadEmNight, walkEmNight, terrEmNight,
        roadEmAfterAtmoOff, walkEmAfterAtmoOff, terrEmAfterAtmoOff,
        treeEmBefore, treeEmAfterDisable,
        fogHighAqi, fogAfterAqiClear,
      };
    });
    report.lifecycle = lifecycleRes;

    if (lifecycleRes.lsBuiltBefore && lifecycleRes.lsChildrenAfterReenable === 0) {
      findings.push({ id: 'F67a-livestreet-never-rebuilds-after-reenable', detail: lifecycleRes });
    }
    if (lifecycleRes.roadEmNight > 0.05 && (lifecycleRes.roadEmAfterAtmoOff > 0.01 || lifecycleRes.walkEmAfterAtmoOff > 0.01 || lifecycleRes.terrEmAfterAtmoOff > 0.01)) {
      findings.push({ id: 'F67b-atmo-lite-dispose-leaves-ground-emissive', detail: { road: lifecycleRes.roadEmAfterAtmoOff, walk: lifecycleRes.walkEmAfterAtmoOff, terr: lifecycleRes.terrEmAfterAtmoOff } });
    }
    if (lifecycleRes.treeEmBefore > 0.01 && lifecycleRes.treeEmAfterDisable > 0.005) {
      findings.push({ id: 'F67c-beautyday-dispose-leaves-tree-emissive', detail: { before: lifecycleRes.treeEmBefore, after: lifecycleRes.treeEmAfterDisable } });
    }
    if (lifecycleRes.fogHighAqi < 700 && lifecycleRes.fogAfterAqiClear < 850) {
      findings.push({ id: 'F67d-atmo-lite-aqi-fog-stuck-low', detail: { high: lifecycleRes.fogHighAqi, cleared: lifecycleRes.fogAfterAqiClear } });
    }

    // -------------------------------------------------------------------------
    // 3. host.js openSheet() / #bMenu / #bMine exclusivity against floating panels
    // -------------------------------------------------------------------------
    const panelExcl = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 1;
      };

      // Open account panel -> openSheet('modes') -> account should close
      const acctBtn = document.getElementById('yzAcct');
      if (acctBtn) acctBtn.click();
      await wait(80);
      YZW.openSheet('modes');
      await wait(80);
      const acctUnderSheet = vis('yzAcctP');
      YZW.closeSheet();
      await wait(60);

      // Open version panel -> openSheet('settings') -> version panel should close
      const verBadge = document.getElementById('yzw-version-badge');
      if (verBadge) verBadge.click();
      await wait(60);
      YZW.openSheet('settings');
      await wait(60);
      const verUnderSheet = vis('yzw-version-panel');
      YZW.closeSheet();
      await wait(60);

      // Open SpaceX drawer -> openSheet('modules') -> SpaceX drawer should close
      const spxPill = document.getElementById('yzw-spacex-a27-pill');
      if (spxPill) spxPill.click();
      await wait(60);
      YZW.openSheet('modules');
      await wait(60);
      const spxUnderSheet = vis('yzw-spacex-a27-drawer');
      YZW.closeSheet();
      await wait(60);

      // Open account panel -> click #bMenu -> account should close
      if (acctBtn) acctBtn.click();
      await wait(80);
      document.getElementById('bMenu').click();
      await wait(60);
      const acctUnderMenu = vis('yzAcctP');
      document.getElementById('menu').style.display = 'none';
      if (window.YZAcct && YZAcct.close) YZAcct.close();
      await wait(60);

      return { acctUnderSheet, verUnderSheet, spxUnderSheet, acctUnderMenu };
    });
    report.panelExcl = panelExcl;
    if (panelExcl.acctUnderSheet || panelExcl.verUnderSheet || panelExcl.spxUnderSheet || panelExcl.acctUnderMenu) {
      findings.push({ id: 'F68-sheet-menu-stacking-with-floating-panels', detail: panelExcl });
    }

    // -------------------------------------------------------------------------
    // 4. Telemetry (62-telemetry.js) mode tracking & clean/map HUD bleed
    // -------------------------------------------------------------------------
    const telRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 1;
      };
      // Switch to drone & check what telemetry logs
      YZW.setMode('drone', true);
      await wait(2200);
      const evs = (window.__w27tel && window.__w27tel.ev) ? window.__w27tel.ev.slice(-5) : [];
      const lastSample = evs.slice().reverse().find(e => e.k === 's') || null;
      YZW.setMode('walk', true);
      await wait(120);

      // Check #w27tel visibility in map2d and yz-clean
      YZMap.mmClick();
      await wait(150);
      const telInMap = vis('w27tel');
      YZMap.close();
      await wait(100);
      document.body.classList.add('yz-clean');
      await wait(50);
      const telInClean = vis('w27tel');
      document.body.classList.remove('yz-clean');

      return { lastSample, telInMap, telInClean };
    });
    report.telemetry = telRes;
    if (telRes.lastSample && telRes.lastSample.m !== 'drone') {
      findings.push({ id: 'F69a-telemetry-logs-foot-for-plugin-modes', detail: telRes.lastSample });
    }
    if (telRes.telInMap || telRes.telInClean) {
      findings.push({ id: 'F69b-telemetry-badge-bleeds-map-clean', detail: { telInMap: telRes.telInMap, telInClean: telRes.telInClean } });
    }

    // -------------------------------------------------------------------------
    // 5. Drone (10-physics.js) immediate sync & Boat (45-maritime.js) repeated enter/exit
    // -------------------------------------------------------------------------
    const vehRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      // Boat repeated enter/exit geometry leak check
      YZW.setMode('walk', true);
      await wait(150);
      const geoms0 = YZW.world.renderer.info.memory.geometries;
      for (let i = 0; i < 4; i++) {
        YZW.setMode('boat', true);
        await wait(120);
        YZW.setMode('walk', true);
        await wait(120);
      }
      const geomsAfterBoats = YZW.world.renderer.info.memory.geometries;

      // Spaceship -> drone immediate spawn height & player.pos sync
      YZW.setMode('spaceship', true);
      await wait(250);
      const shipY = Math.round(YZW.world.player.pos.y);
      YZW.setMode('drone', true);
      const droneYImmediate = Math.round(YZW.world.player.pos.y);
      await wait(250);
      const droneYAfter = Math.round(YZW.world.player.pos.y);

      // Disable physics while in drone -> should exit cleanly and hide drone mesh
      YZW.enable('physics', false);
      await wait(150);
      const modeAfterPhysOff = YZW.mode();
      const droneMeshVisAfterOff = !!(G27.drone && G27.drone.visible);
      YZW.enable('physics', true);
      await wait(150);

      return {
        geoms0, geomsAfterBoats, geomsDelta: geomsAfterBoats - geoms0,
        shipY, droneYImmediate, droneYAfter,
        modeAfterPhysOff, droneMeshVisAfterOff,
      };
    });
    report.vehicles = vehRes;
    if (vehRes.shipY > 500 && vehRes.droneYImmediate > 500) {
      findings.push({ id: 'F70a-drone-enter-stale-player-pos-from-spaceship', detail: { shipY: vehRes.shipY, droneYImmediate: vehRes.droneYImmediate, droneYAfter: vehRes.droneYAfter } });
    }
    if (vehRes.droneMeshVisAfterOff || vehRes.modeAfterPhysOff !== 'walk') {
      findings.push({ id: 'F70b-physics-disable-drone-cleanup', detail: { mode: vehRes.modeAfterPhysOff, vis: vehRes.droneMeshVisAfterOff } });
    }

    // -------------------------------------------------------------------------
    // SESSION B: Presentation entry (?pres=1)
    // -------------------------------------------------------------------------
    const ctx2 = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page2 = await ctx2.newPage();
    page2.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        consoleErrs.push('PRES: ' + m.text().slice(0, 200));
      }
    });
    page2.on('pageerror', e => consoleErrs.push('PRES PAGEERROR: ' + e.message));

    await page2.goto(`http://127.0.0.1:${port}/world/index.html?pres=1&tier=medium&nat=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page2.waitForFunction(() => window.YZ_PRES === true && document.getElementById('yzGoDev') && !document.getElementById('yzEntr').classList.contains('hidden'), null, { timeout: 60000 });
    await page2.waitForTimeout(400);
    await page2.screenshot({ path: path.join(SHOTS, `dh10_pres_splash_${tag}.jpg`), type: 'jpeg', quality: 78 });

    const presRes = await page2.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 1;
      };
      const entr = document.getElementById('yzEntr');
      const firstBtnId = entr && entr.firstElementChild ? entr.firstElementChild.id : null;
      const splashH1 = (document.querySelector('#load h1') || {}).textContent || '';
      const hasPts = !!document.querySelector('#load ul.yzPresPts');
      // Click street button to enter
      document.getElementById('yzGoGame').click();
      await wait(600);
      const modeAfterStreet = YZW.mode();
      const labHidden = !vis('yzw-version-badge') && !vis('yzw-spacex-a27-pill') && !vis('fps');
      const presFaults = (YZW.faults || []).length;
      const presFaultList = (YZW.faults || []).slice();
      return { firstBtnId, splashH1, hasPts, modeAfterStreet, labHidden, presFaults, presFaultList };
    });
    report.pres = presRes;
    await ctx2.close();

    if (presRes.firstBtnId !== 'yzGoDev' || !presRes.hasPts || !presRes.labHidden || presRes.presFaults > 0) {
      findings.push({ id: 'F71-pres-mode-regression', detail: presRes });
    }

    report.faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.consoleErrs = consoleErrs;
    if (report.faults.length > 0) findings.push({ id: 'FAULTS', detail: report.faults });
    if (consoleErrs.length > 0) findings.push({ id: 'CONSOLE_ERRS', detail: consoleErrs });

    report.findings = findings;
    report.findingCount = findings.length;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R10_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ tag, findingCount: findings.length, findings: findings.map(f => f.id), faults: report.faults.length, consoleErrs: consoleErrs.length }, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(findings.length > 0 && tag === 'after' ? 1 : 0);
})();
