// Deep interactive bug hunt Round 16 (lane l029 — continuous base packet 029)
// Targets areas r1-r15 did not cover:
// 1. Corrupt localStorage (yzw.off=123, yzw.on={}, yzw.tier="bogus", yzw.mode=999) + malformed URL (?tier=bogus&t=99:99)
// 2. Host API input validation: setTime({min:NaN, rate:NaN}), setWeather({windSpeed:NaN, rain:-3, cloud:9, visibility:-5}), setTier('bogus')
// 3. Async initPlugin() race condition when plugin is disabled while 'loading' (orphaned rec.group & bus listeners)
// 4. Maritime (45-maritime.js): cam.far stuck at 4500 after dispose(), disable while in boat mode -> re-enable -> re-enter boat
// 5. Aviation (55-aviation.js): jet -> spaceship -> disable while in spaceship -> restore cam.far/fog/hiRadius -> re-enable
// 6. Physics (10-physics.js): drone spawn facing building wall (must not spawn inside building), disable while in drone -> re-enable
// 7. Vegetation (48), Procgen (52), Life-lite (50), Assets (56) disable -> re-enable lifecycles & ariel-car double-car guard
// 8. #yzSheet (settings/modules/perf tabs) layout & controls in 360x800 portrait & 844x390 landscape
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
    // CONTEXT A: Main functional, lifecycle & UI deep hunt (360x800 + 844x390)
    // =========================================================================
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&t=12:30`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const need = ['physics', 'maritime', 'aviation', 'vegetation', 'procgen', 'life-lite', 'assets', 'ariel-car'];
      return need.every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'off' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await page.waitForTimeout(800);

    // --- 1. Host API input validation (setTime, setWeather, setTier) ---
    report.hostApi = await page.evaluate(() => {
      let tierErr = null;
      const tierBefore = YZW.world.quality.tier;
      try { YZW.setTier('bogus', true); } catch (e) { tierErr = e.message; }
      const tierAfter = YZW.world.quality.tier;
      const budgetAfter = !!YZW.world.quality.budget;
      if (tierAfter !== tierBefore) { try { YZW.setTier(tierBefore, true); } catch (e) {} }

      const dateBefore = +YZW.world.clock.date;
      let timeErr = null;
      try { YZW.setTime({ min: NaN, rate: NaN }); } catch (e) { timeErr = e.message; }
      const dateFinite = Number.isFinite(+YZW.world.clock.date);
      const rateFinite = Number.isFinite(YZW.world.clock.rate);
      const sunFinite = Number.isFinite(YZW.world.sun.elevation);
      // restore valid date if broken
      if (!dateFinite) YZW.setTime({ date: new Date(dateBefore), rate: 1 });

      let weatherErr = null;
      try { YZW.setWeather({ windSpeed: NaN, windFrom: NaN, cloud: 9, rain: -5, aqi: NaN, visibility: -10 }); } catch (e) { weatherErr = e.message; }
      const w = YZW.world.weather;
      const wSnap = { windSpeed: w.windSpeed, windFrom: w.windFrom, cloud: w.cloud, rain: w.rain, aqi: w.aqi, visibility: w.visibility };
      // restore clean weather
      YZW.setWeather({ windSpeed: 4.5, windFrom: 285, cloud: 0.22, rain: 0, aqi: 45, visibility: 20000 });
      return { tierErr, tierBefore, tierAfter, budgetAfter, timeErr, dateFinite, rateFinite, sunFinite, weatherErr, wSnap };
    });
    if (report.hostApi.tierErr || !report.hostApi.budgetAfter || !['low', 'medium', 'high'].includes(report.hostApi.tierAfter)) {
      findings.push('R16-A1: YZW.setTier("bogus") throws or corrupts quality (' + JSON.stringify({ err: report.hostApi.tierErr, tier: report.hostApi.tierAfter, budget: report.hostApi.budgetAfter }) + ')');
    }
    if (report.hostApi.timeErr || !report.hostApi.dateFinite || !report.hostApi.rateFinite || !report.hostApi.sunFinite) {
      findings.push('R16-A2: YZW.setTime({min:NaN,rate:NaN}) corrupts clock/sun (' + JSON.stringify({ err: report.hostApi.timeErr, dateFinite: report.hostApi.dateFinite, rateFinite: report.hostApi.rateFinite, sunFinite: report.hostApi.sunFinite }) + ')');
    }
    {
      const ws = report.hostApi.wSnap;
      const badW = !Number.isFinite(ws.windSpeed) || !Number.isFinite(ws.windFrom) || !Number.isFinite(ws.aqi) || ws.cloud > 1 || ws.cloud < 0 || ws.rain < 0 || ws.visibility <= 0;
      if (report.hostApi.weatherErr || badW) {
        findings.push('R16-A3: YZW.setWeather accepts NaN/out-of-range values (' + JSON.stringify(ws) + ')');
      }
    }

    // --- 2. Async initPlugin() race when disabled mid-loading ---
    report.asyncRace = await page.evaluate(async () => {
      let disposed = 0, envHits = 0;
      const id = 'r16-race-test';
      YZW.register({
        id, name: 'R16 Race Test', dept: 'test', order: 99,
        async init(world, api) {
          await new Promise(r => setTimeout(r, 120));
          const g = api.group('inner');
          g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
          api.on('env', () => { envHits++; });
        },
        dispose() { disposed++; },
      });
      await new Promise(r => setTimeout(r, 20));
      const midState = (YZW.plugins().find(p => p.id === id) || {}).state;
      YZW.enable(id, false);
      await new Promise(r => setTimeout(r, 220));
      const finalState = (YZW.plugins().find(p => p.id === id) || {}).state;
      const orphanGroup = !!YZW.world.scene.getObjectByName('yz:' + id);
      const beforeEnv = envHits;
      YZW.setWeather({ windSpeed: 5 });
      const envLeaked = envHits > beforeEnv;
      // cleanup localStorage off list for test id
      try { const off = JSON.parse(localStorage.getItem('yzw.off') || '[]').filter(x => x !== id); localStorage.setItem('yzw.off', JSON.stringify(off)); } catch (e) {}
      return { midState, finalState, orphanGroup, envLeaked, disposed };
    });
    if (report.asyncRace.orphanGroup || report.asyncRace.envLeaked || report.asyncRace.finalState !== 'off') {
      findings.push('R16-B1: async initPlugin() disabled mid-loading leaks group/listeners (' + JSON.stringify(report.asyncRace) + ')');
    }

    // --- 3. Maritime (45-maritime.js): cam.far restore on dispose + disable while in boat + re-enable ---
    report.maritime = await page.evaluate(async () => {
      const camFarBefore = YZW.world.camera.far;
      const entered = YZW.setMode('boat', true);
      await new Promise(r => setTimeout(r, 250));
      const modeInBoat = YZW.mode();
      const seaVisInBoat = !!(YZW.world.data.W.sea && YZW.world.data.W.sea.visible);
      const camFarInBoat = YZW.world.camera.far;
      // Disable maritime while in boat mode
      YZW.enable('maritime', false);
      await new Promise(r => setTimeout(r, 200));
      const modeAfterOff = YZW.mode();
      const camFarAfterOff = YZW.world.camera.far;
      const seaVisAfterOff = !!(YZW.world.data.W.sea && YZW.world.data.W.sea.visible);
      // Re-enable maritime & wait until on
      YZW.enable('maritime', true);
      const t0 = performance.now();
      while (performance.now() - t0 < 8000) {
        const p = YZW.plugins().find(x => x.id === 'maritime');
        if (p && (p.state === 'on' || p.state === 'error')) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const stateAfterOn = (YZW.plugins().find(x => x.id === 'maritime') || {}).state;
      const reEntered = YZW.setMode('boat', true);
      await new Promise(r => setTimeout(r, 200));
      const exited = YZW.setMode('walk', true);
      return { camFarBefore, entered, modeInBoat, seaVisInBoat, camFarInBoat, modeAfterOff, camFarAfterOff, seaVisAfterOff, stateAfterOn, reEntered, exited };
    });
    if (report.maritime.modeAfterOff !== 'walk' || report.maritime.stateAfterOn !== 'on' || !report.maritime.reEntered) {
      findings.push('R16-C1: maritime disable/re-enable while in boat failed (' + JSON.stringify(report.maritime) + ')');
    }
    if (report.maritime.camFarAfterOff >= 4000) {
      findings.push('R16-C2: maritime dispose() leaves camera.far stuck at ' + report.maritime.camFarAfterOff + ' (was ' + report.maritime.camFarBefore + ')');
    }

    // --- 4. Aviation (55-aviation.js): jet -> spaceship -> disable while active -> restore env/hiRadius -> re-enable ---
    report.aviation = await page.evaluate(async () => {
      const hi0 = YZW.world.data.W.hiRadius;
      const fog0 = YZW.world.scene.fog ? YZW.world.scene.fog.far : null;
      YZW.setMode('jet', true);
      await new Promise(r => setTimeout(r, 200));
      YZW.setMode('spaceship', true);
      await new Promise(r => setTimeout(r, 250));
      const camFarShip = YZW.world.camera.far;
      const fogShip = YZW.world.scene.fog ? YZW.world.scene.fog.far : null;
      YZW.enable('aviation', false);
      await new Promise(r => setTimeout(r, 200));
      const modeAfterOff = YZW.mode();
      const camFarOff = YZW.world.camera.far;
      const fogOff = YZW.world.scene.fog ? YZW.world.scene.fog.far : null;
      const hiOff = YZW.world.data.W.hiRadius;
      YZW.enable('aviation', true);
      const t0 = performance.now();
      while (performance.now() - t0 < 8000) {
        const p = YZW.plugins().find(x => x.id === 'aviation');
        if (p && (p.state === 'on' || p.state === 'error')) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const stateAfterOn = (YZW.plugins().find(x => x.id === 'aviation') || {}).state;
      const reJet = YZW.setMode('jet', true);
      await new Promise(r => setTimeout(r, 150));
      YZW.setMode('walk', true);
      return { hi0, fog0, camFarShip, fogShip, modeAfterOff, camFarOff, fogOff, hiOff, stateAfterOn, reJet };
    });
    if (report.aviation.modeAfterOff !== 'walk' || report.aviation.stateAfterOn !== 'on' || !report.aviation.reJet || report.aviation.camFarOff >= 7000 || (report.aviation.fogOff && report.aviation.fogOff >= 5500) || report.aviation.hiOff !== report.aviation.hi0) {
      findings.push('R16-D1: aviation disable/re-enable leak (' + JSON.stringify(report.aviation) + ')');
    }

    // --- 5. Physics (10-physics.js): drone spawn facing building wall + disable while in drone + re-enable ---
    report.physics = await page.evaluate(async () => {
      // Return home (Ha'Erez St) so real buildings are nearby, then stand 0.9m outside one facing into it
      YZW.goHome();
      YZW.intro.on = false;
      await new Promise(r => setTimeout(r, 150));
      const W = YZW.world.data.W, S = YZW.world.G27.S;
      const p0 = YZW.world.player.pos;
      const near = (YZW.world.data.near(p0.x, p0.z, 120) || []).filter(b => b && b.top > 5 && b.maxx - b.minx > 4);
      let spawnInside = false, probeInfo = null;
      if (near.length) {
        const b = near[0];
        // Stand 0.9m west of b.minx facing east (+x, yaw = Math.PI/2)
        const sx = b.minx - 0.9, sz = (b.minz + b.maxz) / 2;
        const gy = Math.max(0, W.H(sx, sz));
        S.p.set(sx, gy, sz); S.heading = Math.PI / 2; S.cam.yaw = Math.PI / 2;
        YZW.world.player.pos = { x: sx, y: gy, z: sz };
        YZW.setMode('drone', true);
        await new Promise(r => setTimeout(r, 180));
        const dp = YZW.world.player.pos;
        const hitB = W.buildingAt(dp.x, dp.z, 0);
        spawnInside = !!(hitB && dp.y < hitB.top - 0.1);
        probeInfo = { stand: { x: +sx.toFixed(2), z: +sz.toFixed(2) }, drone: { x: +dp.x.toFixed(2), y: +dp.y.toFixed(2), z: +dp.z.toFixed(2) }, hitTop: hitB ? hitB.top : null };
      } else {
        YZW.setMode('drone', true);
        await new Promise(r => setTimeout(r, 180));
      }
      // Disable physics while in drone
      YZW.enable('physics', false);
      await new Promise(r => setTimeout(r, 200));
      const modeAfterOff = YZW.mode();
      const droneVisAfterOff = !!(YZW.world.G27.drone && YZW.world.G27.drone.visible);
      const sunProvAfterOff = YZW.world.providers.sun;
      const sunElevAfterOff = YZW.world.sun.elevation;
      // Re-enable physics
      YZW.enable('physics', true);
      const t0 = performance.now();
      while (performance.now() - t0 < 8000) {
        const p = YZW.plugins().find(x => x.id === 'physics');
        if (p && (p.state === 'on' || p.state === 'error')) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const stateAfterOn = (YZW.plugins().find(x => x.id === 'physics') || {}).state;
      YZW.goHome();
      await new Promise(r => setTimeout(r, 150));
      YZW.intro.on = false;
      return { spawnInside, probeInfo, modeAfterOff, droneVisAfterOff, sunProvAfterOff: !!sunProvAfterOff, sunElevFinite: Number.isFinite(sunElevAfterOff), stateAfterOn };
    });
    if (report.physics.spawnInside) {
      findings.push('R16-E1: drone enter() spawns drone INSIDE adjacent building (' + JSON.stringify(report.physics.probeInfo) + ')');
    }
    if (report.physics.modeAfterOff !== 'walk' || report.physics.droneVisAfterOff || report.physics.sunProvAfterOff || !report.physics.sunElevFinite || report.physics.stateAfterOn !== 'on') {
      findings.push('R16-E2: physics disable/re-enable while in drone failed (' + JSON.stringify(report.physics) + ')');
    }

    // --- 6. Vegetation, Procgen, Life-lite, Assets disable -> re-enable ---
    report.lifecycles = await page.evaluate(async () => {
      const waitOn = async id => {
        const t0 = performance.now();
        while (performance.now() - t0 < 8000) {
          const p = YZW.plugins().find(x => x.id === id);
          if (p && (p.state === 'on' || p.state === 'error')) return p.state;
          await new Promise(r => setTimeout(r, 60));
        }
        return 'timeout';
      };

      // Vegetation
      YZW.enable('vegetation', false);
      await new Promise(r => setTimeout(r, 120));
      const vegOff = { keys: window.YZVeg ? YZVeg.keys.size : -1, pending: window.YZVeg ? YZVeg.pending.size : -1, slots: window.YZVeg ? YZVeg.slots : -1, ext: !!YZW.world.data.W.treesExternal };
      YZW.enable('vegetation', true);
      const vegStateOn = await waitOn('vegetation');

      // Procgen
      let lampsEvents = 0;
      const unsubL = YZW.bus.on('lamps', () => { lampsEvents++; });
      YZW.enable('procgen', false);
      await new Promise(r => setTimeout(r, 120));
      const pgOff = { provLamps: YZW.world.providers.lamps, lampsEventOnDispose: lampsEvents > 0 };
      unsubL();
      YZW.enable('procgen', true);
      const pgStateOn = await waitOn('procgen');

      // Life-lite
      YZW.enable('life-lite', false);
      await new Promise(r => setTimeout(r, 120));
      const llOff = { cars: window.YZTraffic ? YZTraffic.cars.length : -1, carMesh: !!(window.YZTraffic && YZTraffic.carMesh) };
      YZW.enable('life-lite', true);
      const llStateOn = await waitOn('life-lite');

      // Assets disable while ariel-car is active (must not un-hide game box car on top of ariel-car)
      let carGroup = null;
      YZW.world.scene.traverse(o => { if (!carGroup && o.userData && o.userData.wheels && o.isGroup) carGroup = o; });
      const visBeforeAssetsOff = carGroup ? carGroup.children.filter(c => c.visible).map(c => c.name || 'unnamed') : [];
      YZW.enable('assets', false);
      await new Promise(r => setTimeout(r, 120));
      const visImmediatelyAfterAssetsOff = carGroup ? carGroup.children.filter(c => c.visible).map(c => c.name || 'unnamed') : [];
      YZW.enable('assets', true);
      const assetsStateOn = await waitOn('assets');
      await new Promise(r => setTimeout(r, 120));
      const visAfterAssetsOn = carGroup ? carGroup.children.filter(c => c.visible).map(c => c.name || 'unnamed') : [];

      return { vegOff, vegStateOn, pgOff, pgStateOn, llOff, llStateOn, visBeforeAssetsOff, visImmediatelyAfterAssetsOff, assetsStateOn, visAfterAssetsOn };
    });
    if (report.lifecycles.vegOff.slots > 0 || report.lifecycles.vegOff.keys > 0 || report.lifecycles.vegOff.ext || report.lifecycles.vegStateOn !== 'on') {
      findings.push('R16-F1: vegetation dispose/re-enable issue (' + JSON.stringify({ vegOff: report.lifecycles.vegOff, vegStateOn: report.lifecycles.vegStateOn }) + ')');
    }
    if (report.lifecycles.pgOff.provLamps !== null || !report.lifecycles.pgOff.lampsEventOnDispose || report.lifecycles.pgStateOn !== 'on') {
      findings.push('R16-F2: procgen dispose/re-enable did not notify lamps clear (' + JSON.stringify({ pgOff: report.lifecycles.pgOff, pgStateOn: report.lifecycles.pgStateOn }) + ')');
    }
    if (report.lifecycles.llOff.cars !== 0 || report.lifecycles.llStateOn !== 'on') {
      findings.push('R16-F3: life-lite dispose/re-enable issue (' + JSON.stringify({ llOff: report.lifecycles.llOff, llStateOn: report.lifecycles.llStateOn }) + ')');
    }
    if (report.lifecycles.assetsStateOn !== 'on') {
      findings.push('R16-F4: assets re-enable failed (' + report.lifecycles.assetsStateOn + ')');
    }
    if (report.lifecycles.visBeforeAssetsOff.includes('ariel-a1') && !report.lifecycles.visAfterAssetsOn.includes('ariel-a1')) {
      findings.push('R16-F5: re-enabling assets clobbered ariel-a1 (' + JSON.stringify(report.lifecycles.visAfterAssetsOn) + ')');
    }

    // --- 7. #yzSheet layout & buttons on 360x800 portrait & 844x390 landscape ---
    const checkSheet = async (w, h, shotName) => {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(250);
      const res = await page.evaluate(async () => {
        const out = {};
        for (const tab of ['modes', 'settings', 'modules', 'perf']) {
          YZW.openSheet(tab);
          await new Promise(r => setTimeout(r, 80));
          const sh = document.getElementById('yzSheet');
          const x = document.getElementById('yzX');
          const sr = sh.getBoundingClientRect();
          const xr = x ? x.getBoundingClientRect() : null;
          let countText = null;
          if (tab === 'perf') {
            const cnt = document.getElementById('yzCount');
            if (cnt) cnt.click();
            await new Promise(r => setTimeout(r, 40));
            countText = (document.getElementById('yzCnt') || {}).textContent || '';
          }
          out[tab] = {
            scrollW: sh.scrollWidth, clientW: sh.clientWidth,
            overflowX: sh.scrollWidth - sh.clientWidth,
            sheetTop: Math.round(sr.top), sheetBottom: Math.round(sr.bottom),
            xVisible: !!(xr && xr.width > 0 && xr.top >= 0 && xr.right <= innerWidth + 1 && xr.left >= -1),
            countTextLen: countText ? countText.length : null,
          };
        }
        YZW.openSheet('settings');
        return out;
      });
      await page.waitForTimeout(120);
      await page.screenshot({ path: path.join(SHOTS, shotName), type: 'jpeg', quality: 65 });
      await page.evaluate(() => YZW.closeSheet());
      return res;
    };
    report.sheet360 = await checkSheet(360, 800, `dh16_sheet_360_${tag}.jpg`);
    report.sheet844 = await checkSheet(844, 390, `dh16_sheet_844_${tag}.jpg`);
    for (const [vp, data] of [['360x800', report.sheet360], ['844x390', report.sheet844]]) {
      for (const [tab, s] of Object.entries(data)) {
        if (s.overflowX > 4) findings.push(`R16-G1: #yzSheet tab=${tab} horizontal overflow ${s.overflowX}px on ${vp}`);
        if (!s.xVisible) findings.push(`R16-G2: #yzSheet close #yzX clipped/offscreen on tab=${tab} ${vp}`);
        if (tab === 'perf' && (!s.countTextLen || s.countTextLen < 5)) findings.push(`R16-G3: #yzCount produced empty text on ${vp}`);
      }
    }

    report.ctxAFaults = await page.evaluate(() => YZW.faults.slice());
    report.ctxAErrs = consoleErrs;
    if (report.ctxAFaults.length) findings.push('ctxA faults: ' + JSON.stringify(report.ctxAFaults));
    if (consoleErrs.length) findings.push('ctxA console errors: ' + JSON.stringify(consoleErrs));
    await ctx.close();

    // =========================================================================
    // CONTEXT B: Corrupt yzw.* localStorage + malformed ?tier=bogus&t=99:99
    // =========================================================================
    const ctxB = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const pageB = await ctxB.newPage();
    const errsB = [];
    pageB.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        errsB.push(m.text().slice(0, 220));
      }
    });
    pageB.on('pageerror', e => errsB.push('PAGEERROR: ' + e.message));
    await pageB.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('internetdisconnected');
    });
    await pageB.addInitScript(() => {
      try {
        localStorage.setItem('yzw.off', '123');
        localStorage.setItem('yzw.on', '{"bad":1}');
        localStorage.setItem('yzw.tier', '"bogus"');
        localStorage.setItem('yzw.mode', '999');
      } catch (e) {}
    });

    await pageB.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=bogus&t=99:99&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let bootedB = true;
    try {
      await pageB.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 20000 });
    } catch (e) {
      bootedB = false;
    }
    const corruptB = await pageB.evaluate(() => {
      const hasYZW = !!window.YZW;
      const w = hasYZW ? YZW.world : null;
      return {
        hasYZW,
        tier: w && w.quality ? w.quality.tier : null,
        mode: hasYZW ? YZW.mode() : null,
        dateValid: !!(w && w.clock && w.clock.date && Number.isFinite(+w.clock.date)),
        sunFinite: !!(w && w.sun && Number.isFinite(w.sun.elevation)),
        faults: hasYZW ? YZW.faults.slice() : [],
      };
    });
    report.corruptHostBoot = { bootedB, ...corruptB, errsB };
    if (!bootedB || !corruptB.hasYZW || errsB.length || corruptB.faults.length) {
      findings.push('R16-H1: corrupt yzw.* localStorage or ?tier=bogus crashes host.js boot (' + JSON.stringify(report.corruptHostBoot) + ')');
    } else if (!['low', 'medium', 'high'].includes(corruptB.tier) || !corruptB.dateValid || !corruptB.sunFinite) {
      findings.push('R16-H2: malformed ?tier=bogus&t=99:99 left invalid state (' + JSON.stringify(corruptB) + ')');
    }
    await ctxB.close();
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R16_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log('=== DEEP HUNT R16 (' + tag + ') ===');
  console.log('FINDINGS:', findings.length);
  for (const f of findings) console.log(' -', f);
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
