// Deep interactive UI, HUD, mode-switch (spaceship<->globe<->map2d) & orientation/resize bug hunt Round 4 (lane l029, Block 5)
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
  for (const p of [process.env.PW_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean)) {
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
    page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForTimeout(1500);

    // 1. Building card #yzBiz toggle (05-safety.js) + interior entry from Big Eye (game.js) + #mSpawn while inside
    const bizInteriorCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const W = YZW.world, G = W.G27;
      const blds = W.data.near(W.player.pos.x, W.player.pos.z, 250);
      const b = blds[0];
      if (!b) return { skipped: true };

      // 1a. #yzBiz double toggle on building card
      localStorage.removeItem('w27.bizId');
      G.showCard(b);
      await wait(120);
      const bizBtn = document.getElementById('yzBiz');
      const txt0 = bizBtn ? bizBtn.textContent : null;
      bizBtn && bizBtn.click();
      await wait(60);
      const ls1 = localStorage.getItem('w27.bizId');
      const txt1 = bizBtn ? bizBtn.textContent : null;
      bizBtn && bizBtn.click();
      await wait(60);
      const ls2 = localStorage.getItem('w27.bizId');
      const txt2 = bizBtn ? bizBtn.textContent : null;
      document.getElementById('cClose')?.click();
      localStorage.removeItem('w27.bizId');

      // 1b. Enter interior from Big Eye (dev mode) — as happens from 2D map "בתלת-ממד" -> card -> "היכנס לנכס"
      const wasMine = G.mine.has(b.id);
      if (!wasMine) G.toggleMine(b);
      YZW.setMode('dev', true);
      await wait(250);
      G.showCard(b);
      await wait(100);
      const cIn = document.getElementById('cIn');
      cIn && cIn.click();
      await wait(300);
      const modeInRoom = YZW.mode();
      const insideFlag = !!G.S.inside;
      const camPos = { x: +W.camera.position.x.toFixed(1), y: +W.camera.position.y.toFixed(1), z: +W.camera.position.z.toFixed(1) };
      const camInsideRoom = Math.abs(camPos.x) <= 7 && camPos.y >= 0 && camPos.y <= 5 && Math.abs(camPos.z) <= 6;

      // 1c. Click #mSpawn while inside -> should exit interior instead of trapping player in room
      if (insideFlag) {
        document.getElementById('bMenu')?.click();
        await wait(120);
        document.getElementById('mSpawn')?.click();
        await wait(200);
      }
      const insideAfterSpawn = !!G.S.inside;
      if (G.S.inside) G.exitInterior();
      if (YZW.mode() !== 'walk') YZW.setMode('walk', true);
      if (!wasMine && G.mine.has(b.id)) G.toggleMine(b);
      await wait(150);

      return {
        bizId: b.id, txt0, ls1, txt1, ls2, txt2,
        bizToggleOffWorks: ls1 === b.id && ls2 === null && txt2 === txt0,
        modeInRoom, insideFlag, camPos, camInsideRoom, insideAfterSpawn,
      };
    });
    report.bizInteriorCheck = bizInteriorCheck;
    if (!bizInteriorCheck.bizToggleOffWorks) {
      findings.push({ id: 'F35-SAFETY-BIZ-STALE-TOGGLE', detail: bizInteriorCheck });
    }
    if (bizInteriorCheck.modeInRoom !== 'walk' || !bizInteriorCheck.camInsideRoom || bizInteriorCheck.insideAfterSpawn) {
      findings.push({ id: 'F37-INTERIOR-FROM-DEV-AND-SPAWN', detail: bizInteriorCheck });
    }

    // 2. NPC HUD overlays (58-npc.js + mods/npc/js/npc.js): Escape close, mode switch hide, interior freeze
    const npcCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const npc = window.G27NPC;
      if (!npc || !npc.sim) return { skipped: true };
      const keys = Object.keys(npc.named || {});
      const key = keys.find(k => npc.named[k]) || keys[0];
      const n = key ? npc.named[key] : null;
      if (!n) return { skipped: true };
      const prevPresent = n.present;
      n.present = true;

      // Open dialog & test Escape
      npc.talk(key);
      await wait(120);
      const dlg = document.getElementById('npcDlg');
      const dlgOpened = !!(dlg && getComputedStyle(dlg).display !== 'none');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(120);
      const dlgClosedOnEsc = !!(dlg && getComputedStyle(dlg).display === 'none' && !npc.talking);

      // Open dialog again, then switch to dev mode -> dialog should close & tags should hide
      npc.talk(key);
      await wait(100);
      if (npc.ui && npc.sim.agents && npc.sim.agents[0]) npc.ui.bubble(npc.sim.agents[0], 'בדיקה');
      // Make sure a tag is visible first
      const anyTag = document.querySelector('.npcTag');
      if (anyTag) anyTag.style.display = 'block';
      YZW.setMode('dev', true);
      await wait(250);
      const dlgClosedOnDev = !!(dlg && getComputedStyle(dlg).display === 'none' && !npc.talking);
      const tagVisibleInDev = [...document.querySelectorAll('.npcTag')].some(el => getComputedStyle(el).display !== 'none');
      const bubVisibleInDev = [...document.querySelectorAll('.npcBub')].some(el => getComputedStyle(el).display !== 'none');

      // Return to walk, show tag/dialog, open 2D map -> tags/dialog hidden over map
      YZW.setMode('walk', true);
      await wait(150);
      npc.talk(key);
      await wait(80);
      if (anyTag) anyTag.style.display = 'block';
      window.YZMap && YZMap.openMap();
      await wait(200);
      const tagVisibleInMap = [...document.querySelectorAll('.npcTag')].some(el => getComputedStyle(el).display !== 'none');
      const dlgVisibleInMap = !!(dlg && getComputedStyle(dlg).display !== 'none');
      window.YZMap && YZMap.close();
      if (npc.ui) npc.ui.close();
      await wait(120);

      // Enter interior with a visible tag -> tag must NOT stay frozen visible inside room
      const W = YZW.world, G = W.G27;
      const b = W.data.near(W.player.pos.x, W.player.pos.z, 250)[0];
      let tagVisibleInside = false;
      if (b) {
        const wasMine = G.mine.has(b.id);
        if (!wasMine) G.toggleMine(b);
        if (anyTag) anyTag.style.display = 'block';
        G.showCard(b);
        await wait(60);
        document.getElementById('cIn')?.click();
        await wait(220);
        tagVisibleInside = [...document.querySelectorAll('.npcTag')].some(el => getComputedStyle(el).display !== 'none');
        if (G.S.inside) G.exitInterior();
        if (!wasMine && G.mine.has(b.id)) G.toggleMine(b);
      }

      n.present = prevPresent;
      if (npc.ui) npc.ui.close();
      await wait(100);
      return { dlgOpened, dlgClosedOnEsc, dlgClosedOnDev, tagVisibleInDev, bubVisibleInDev, tagVisibleInMap, dlgVisibleInMap, tagVisibleInside };
    });
    report.npcCheck = npcCheck;
    if (!npcCheck.skipped && (!npcCheck.dlgClosedOnEsc || !npcCheck.dlgClosedOnDev || npcCheck.tagVisibleInDev || npcCheck.tagVisibleInMap || npcCheck.dlgVisibleInMap || npcCheck.tagVisibleInside)) {
      findings.push({ id: 'F36-NPC-HUD-ESC-MODE-INSIDE', detail: npcCheck });
    }

    // 3. Mode switch chain: spaceship <-> globe <-> map2d <-> spaceship <-> walk
    const modeChainCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const W = YZW.world;
      const vis = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };

      // 3a. spaceship -> open map2d -> close map2d
      YZW.setMode('spaceship', true);
      await wait(350);
      const farInShip = W.camera.far;
      YZMap.openMap();
      await wait(200);
      const mapOpenInShip = YZMap.open && vis('yzMap');
      const badgesHiddenInShipMap = !vis('yzw-version-badge') && !vis('yzw-spacex-a27-pill');
      YZMap.close();
      await wait(150);

      // 3b. spaceship -> globe directly!
      YZGlobe.enter();
      const t0 = performance.now();
      while (!YZGlobe.stats().on && performance.now() - t0 < 12000) await wait(120);
      await wait(350);
      const globeFromShipOn = YZGlobe.stats().on;
      const modeInGlobe = YZW.mode();
      const fadeEl = document.getElementById('yzGlobeFade');
      const fadeOpInGlobe = fadeEl ? parseFloat(getComputedStyle(fadeEl).opacity) : 0;

      // 3c. globe -> open map2d -> close map2d -> spaceship
      YZMap.openMap();
      await wait(200);
      const mapOpenInGlobe = YZMap.open && vis('yzMap');
      YZMap.close();
      await wait(150);
      YZW.setMode('spaceship', true);
      await wait(350);
      const shipFromGlobeMode = YZW.mode();
      const globeOffAfterShip = !YZGlobe.stats().on;
      const fadeOpAfterShip = fadeEl ? parseFloat(getComputedStyle(fadeEl).opacity) : 0;

      // 3d. spaceship -> walk: verify cam.far / fog / cam.near restored cleanly
      YZW.setMode('walk', true);
      await wait(300);
      const endMode = YZW.mode();
      const endFar = W.camera.far;
      const endNear = W.camera.near;
      const endFogFar = W.scene.fog ? W.scene.fog.far : 0;
      const finite = Number.isFinite(W.player.pos.x) && Number.isFinite(W.player.pos.y) && Number.isFinite(W.player.pos.z);

      return {
        farInShip, mapOpenInShip, badgesHiddenInShipMap,
        globeFromShipOn, modeInGlobe, fadeOpInGlobe,
        mapOpenInGlobe, shipFromGlobeMode, globeOffAfterShip, fadeOpAfterShip,
        endMode, endFar, endNear, endFogFar, finite,
      };
    });
    report.modeChainCheck = modeChainCheck;
    if (!modeChainCheck.mapOpenInShip || !modeChainCheck.badgesHiddenInShipMap || !modeChainCheck.globeFromShipOn ||
        !modeChainCheck.mapOpenInGlobe || !modeChainCheck.globeOffAfterShip || modeChainCheck.fadeOpAfterShip > 0.05 ||
        modeChainCheck.endMode !== 'walk' || modeChainCheck.endFar > 5000 || modeChainCheck.endFogFar > 3500 || !modeChainCheck.finite) {
      findings.push({ id: 'F38-MODE-CHAIN-SHIP-GLOBE-MAP', detail: modeChainCheck });
    }

    // 4. Resize / orientation change sweep: 412x915 -> 844x390 landscape -> 360x800 narrow -> 768x1024 tablet
    const resizeResults = [];
    const viewports = [
      { name: 'land_844x390', width: 844, height: 390 },
      { name: 'narrow_360x800', width: 360, height: 800 },
      { name: 'tablet_768x1024', width: 768, height: 1024 },
      { name: 'phone_412x915', width: 412, height: 915 },
    ];
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.waitForTimeout(150);
      const r = await page.evaluate(async vpName => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const W = YZW.world, G = W.G27;
        const ov = (a, b) => {
          if (!a || !b) return false;
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return ra.width > 0 && rb.width > 0 && ra.left < rb.right - 1 && ra.right > rb.left + 1 && ra.top < rb.bottom - 1 && ra.bottom > rb.top + 1;
        };
        const aspect = W.camera.aspect;
        const expectedAspect = innerWidth / innerHeight;
        const aspectDiff = +Math.abs(aspect - expectedAspect).toFixed(3);

        // Open #yzMore and check overflow / clipping
        const moreB = document.getElementById('yzMoreB');
        const more = document.getElementById('yzMore');
        if (more && !more.classList.contains('open')) moreB?.click();
        await wait(120);
        const mr = more ? more.getBoundingClientRect() : { bottom: 0, right: 0, left: 0 };
        const moreOverflowsBottom = mr.bottom > innerHeight + 2;
        const moreOverflowsLeft = mr.left < -1;
        const moreClipped = [];
        if (more) {
          for (const btn of more.querySelectorAll('.btn')) {
            if (btn.scrollWidth > btn.clientWidth + 2) moreClipped.push(btn.id || btn.textContent.trim().slice(0, 12));
          }
        }
        const mm = document.getElementById('mm');
        const moreHitsMm = ov(more, mm);
        if (more && more.classList.contains('open')) moreB?.click();
        await wait(80);

        // Open #menu and #env and check viewport overflow
        document.getElementById('bMenu')?.click();
        await wait(100);
        const menuEl = document.getElementById('menu');
        const menuRect = menuEl ? menuEl.getBoundingClientRect() : { bottom: 0, height: 0 };
        const menuOverflows = menuRect.bottom > innerHeight + 2;
        if (menuEl) menuEl.style.display = 'none';

        // Open #card and check overlap with #joy and overflow
        const b = W.data.near(W.player.pos.x, W.player.pos.z, 250)[0];
        let cardHitsJoy = false, cardOverflows = false;
        if (b) {
          G.showCard(b);
          await wait(100);
          const cardEl = document.getElementById('card');
          const joyEl = document.getElementById('joy');
          cardHitsJoy = ov(cardEl, joyEl);
          const cr = cardEl.getBoundingClientRect();
          cardOverflows = cr.bottom > innerHeight + 2;
          document.getElementById('cClose')?.click();
        }

        // Check #hud vs #joy and #acts, and SpaceX pill vs version badge & #top
        const hud = document.getElementById('hud');
        const hudHitsJoy = ov(hud, document.getElementById('joy'));
        const hudHitsActs = ov(hud, document.getElementById('acts'));
        const spxPill = document.getElementById('yzw-spacex-a27-pill');
        const verBadge = document.getElementById('yzw-version-badge');
        const pillHitsVer = ov(spxPill, verBadge);
        const pillHitsTop = ov(spxPill, document.getElementById('top'));

        return {
          vpName, w: innerWidth, h: innerHeight, aspectDiff,
          moreRect: { l: Math.round(mr.left), r: Math.round(mr.right), t: Math.round(mr.top), b: Math.round(mr.bottom) },
          moreOverflowsBottom, moreOverflowsLeft, moreClipped, moreHitsMm,
          menuOverflows, cardHitsJoy, cardOverflows, hudHitsJoy, hudHitsActs, pillHitsVer, pillHitsTop,
        };
      }, vp.name);
      resizeResults.push(r);
      if (vp.name === 'land_844x390') {
        await page.evaluate(() => { const m = document.getElementById('yzMore'); if (m && !m.classList.contains('open')) document.getElementById('yzMoreB')?.click(); });
        await page.waitForTimeout(120);
        await page.screenshot({ path: path.join(SHOTS, `dh4_more_land_${tag}.jpg`), type: 'jpeg', quality: 75, animations: 'disabled', timeout: 30000 });
        await page.evaluate(() => { const m = document.getElementById('yzMore'); if (m && m.classList.contains('open')) document.getElementById('yzMoreB')?.click(); });
      }
      const isLand = vp.width > vp.height;
      if (r.aspectDiff > 0.08 || r.moreOverflowsBottom || r.moreOverflowsLeft || r.moreClipped.length || r.moreHitsMm || r.menuOverflows || (isLand && r.cardHitsJoy) || r.cardOverflows || r.hudHitsJoy || r.hudHitsActs || r.pillHitsVer || r.pillHitsTop) {
        findings.push({ id: `F39-RESIZE-${vp.name.toUpperCase()}`, detail: r });
      }
    }
    report.resizeResults = resizeResults;

    report.faults = await page.evaluate(() => YZW.faults);
    report.consoleErrs = consoleErrs.filter(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED/.test(e));
    report.findings = findings;

    console.log(JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R4_RESULTS.json'), JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
