// Deep interactive bug hunt Round 12 (lane l029 — base packet 029 continuation)
// Targets areas r1-r11 did not cover:
// 1. NPC UI & Dialogue (58-npc.js + mods/npc/js/npc.js + js/game.js):
//    .npcTag/.npcBub bleed into interior (body.inside) & overlays (globe/dev),
//    Escape _yzHandled leak while #npcDlg open, canTap() while yz-acct-open,
//    npc disable/re-enable <style> leak & stale window.G27NPC
// 2. Interior Entry/Exit & #bEnv Panel Exclusivity (js/game.js):
//    #bEnv stacking over #yzSheet / #yzAcctP / #yzw-spacex-a27-drawer,
//    enterInterior() leaving floating panels open & leaving chess seated & stale world.player.inside
// 3. 2D Map & Developer Map Layers (64-map.js + 68-map-layers.js):
//    openMap() leaving background panels open, map-layers dispose() leaving .yzPanel & stale S.drawSig,
//    #yzL3d not leaving chess, map dispose() leaving stale M.el/css
// 4. Compare Mode & Present Overlay (69-compare.js + 70-present.js):
//    compare enter() not closing panels (they pop back on exit!), #yzCmpSet overlapping #yzCmpTop on 360x800,
//    present Escape leaking to 40-dev.js and wiping drawn plot points
// 5. Lab & Mission Adapters Lifecycle (lab/59-agents.js + 60-missions-and-avatar-style.js):
//    lab-agents dispose() leaving stale S.mesh/S.run/YZW_AGENTS,
//    missions-and-avatar-style beacons buried at y=0 (M03 Givat Yona) & API mutating state while disabled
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
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZDev && window.YZMap && window.YZMapLayers && window.YZCompare && window.ESH27_MissionB, null, { timeout: 60000 });
    await page.waitForFunction(() => {
      const p = YZW.plugins();
      const np = p.find(x => x.id === 'npc');
      const ag = p.find(x => x.id === 'lab-agents');
      const ml = p.find(x => x.id === 'map-layers');
      return (!np || np.state === 'on') && (!ag || ag.state === 'on') && (!ml || ml.state === 'on');
    }, null, { timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(1000);

    // -------------------------------------------------------------------------
    // 1. NPC UI & Dialogue (58-npc.js + mods/npc/js/npc.js + game.js)
    // -------------------------------------------------------------------------
    const npcRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const visEl = el => {
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const npc = window.G27NPC;
      if (!npc || !npc.sim) return { available: false };
      const faultsBefore = YZW.faults.length;

      // Ensure at least one named NPC is near & present to test .npcTag & #npcDlg
      const firstKey = Object.keys(npc.named)[0];
      const named = firstKey ? npc.named[firstKey] : null;
      if (named) {
        named.present = true;
        const p = YZW.world.player.pos;
        const yaw = G27.S.cam.yaw;
        named.x = p.x + Math.sin(yaw) * 6;
        named.z = p.z + Math.cos(yaw) * 6;
        named.y = G27.W.H(named.x, named.z);
        named.d2 = 36;
      }
      await wait(250);
      const tagVisOutside = [...document.querySelectorAll('.npcTag')].some(visEl);

      // Spawn a speech bubble too
      if (named && npc.ui) npc.ui.bubble(named, 'שלום בדיקה');
      await wait(120);

      // First enter interior while .npcTag + .npcBub are visible (not talking yet) -> MUST hide via body.inside CSS!
      const b0 = G27.biz && G27.biz.b ? G27.biz.b : [...G27.W.tiles.values()].find(t => t.blds && t.blds.length).blds[0];
      G27.enterInterior('own', b0);
      await wait(150);
      const tagVisInside = [...document.querySelectorAll('.npcTag')].some(visEl);
      const bubVisInside = [...document.querySelectorAll('.npcBub')].some(visEl);
      const worldInsideSync = !!YZW.world.player.inside;
      G27.exitInterior();
      await wait(120);

      // Now open #npcDlg, then enter interior -> #npcDlg MUST close!
      if (firstKey) npc.talk(firstKey);
      await wait(100);
      const dlgVisBeforeIn = visEl(document.getElementById('npcDlg'));
      G27.enterInterior('own', b0);
      await wait(150);
      const dlgVisInside = visEl(document.getElementById('npcDlg'));
      G27.exitInterior();
      await wait(150);

      // Enter globe (body.yz-ovl) -> .npcTag must hide
      YZW.setMode('globe', true);
      await wait(200);
      const tagVisGlobe = [...document.querySelectorAll('.npcTag')].some(visEl);
      YZW.setMode('walk', true);
      await wait(150);

      // Test Escape while #npcDlg open in dev draw mode (must NOT wipe YZDev.D.pts!)
      YZW.setMode('dev', true);
      await wait(200);
      if (window.YZDev && YZDev.startDraw) {
        YZDev.startDraw();
        YZDev.addPoint(0, 0); YZDev.addPoint(12, 0); YZDev.addPoint(12, 12);
      }
      const ptsBeforeNpcEsc = window.YZDev && YZDev.D ? YZDev.D.pts.length : 0;
      if (firstKey) npc.talk(firstKey);
      await wait(100);
      const dlgOpenBeforeEsc = visEl(document.getElementById('npcDlg'));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(120);
      const dlgOpenAfterEsc = visEl(document.getElementById('npcDlg'));
      const ptsAfterNpcEsc = window.YZDev && YZDev.D ? YZDev.D.pts.length : 0;
      if (window.YZDev && YZDev.D && YZDev.D.draw) { YZDev.startDraw(); YZDev.D.draw = false; }
      YZW.setMode('walk', true);
      await wait(150);

      // Test npc disable -> re-enable lifecycle (style tag leak & stale window.G27NPC)
      const countNpcStyles = () => [...document.head.querySelectorAll('style')].filter(s => s.textContent.includes('#npcDlg')).length;
      const stylesBefore = countNpcStyles();
      YZW.enable('npc', false);
      await wait(200);
      const g27NpcAfterOff = !!window.G27NPC;
      const stylesAfterOff = countNpcStyles();
      YZW.enable('npc', true);
      await new Promise(res => {
        const t0 = performance.now();
        const chk = () => {
          const p = YZW.plugins().find(x => x.id === 'npc');
          if ((p && p.state === 'on') || performance.now() - t0 > 15000) res();
          else setTimeout(chk, 100);
        };
        chk();
      });
      await wait(150);
      const stylesAfterReenable = countNpcStyles();

      return {
        available: true,
        faultsDelta: YZW.faults.length - faultsBefore,
        tagVisOutside,
        dlgVisBeforeIn,
        tagVisInside,
        bubVisInside,
        dlgVisInside,
        worldInsideSync,
        tagVisGlobe,
        ptsBeforeNpcEsc,
        dlgOpenBeforeEsc,
        dlgOpenAfterEsc,
        ptsAfterNpcEsc,
        g27NpcAfterOff,
        stylesBefore,
        stylesAfterOff,
        stylesAfterReenable,
      };
    });
    report.npcRes = npcRes;
    if (npcRes.available) {
      if (npcRes.tagVisInside || npcRes.bubVisInside) findings.push('F75: .npcTag/.npcBub bleeds over interior (body.inside)');
      if (npcRes.dlgVisInside) findings.push('F75: #npcDlg stays open when entering interior');
      if (npcRes.tagVisGlobe) findings.push('F75: .npcTag bleeds over globe overlay (body.yz-ovl)');
      if (npcRes.dlgOpenBeforeEsc && (npcRes.dlgOpenAfterEsc || npcRes.ptsAfterNpcEsc < npcRes.ptsBeforeNpcEsc)) {
        findings.push(`F75: Escape in #npcDlg leaked (dlgAfter=${npcRes.dlgOpenAfterEsc}, pts=${npcRes.ptsBeforeNpcEsc}->${npcRes.ptsAfterNpcEsc})`);
      }
      if (npcRes.g27NpcAfterOff) findings.push('F75: window.G27NPC remains stale after npc dispose()');
      if (npcRes.stylesAfterReenable > npcRes.stylesBefore || npcRes.stylesAfterOff > 0) {
        findings.push(`F75: npc <style> leak (${npcRes.stylesBefore} -> off:${npcRes.stylesAfterOff} -> on:${npcRes.stylesAfterReenable})`);
      }
      if (npcRes.faultsDelta > 0) findings.push(`F75: npc lifecycle faultsDelta=${npcRes.faultsDelta}`);
    }

    // -------------------------------------------------------------------------
    // 2. #bEnv Panel Exclusivity + Interior Entry/Exit & Chess Conflict (game.js)
    // -------------------------------------------------------------------------
    // Take visual shot of #env opened via window.__yzGameEnv while #yzAcctP is open
    await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      if (window.YZAcct && YZAcct.open) YZAcct.open();
      await wait(120);
      if (window.__yzGameEnv) window.__yzGameEnv();
      await wait(150);
    });
    await page.screenshot({ path: path.join(SHOTS, `dh12_env_overlap_${tag}.jpg`), type: 'jpeg', quality: 80 });

    const envInteriorRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const sheetStillOpenAfterEnv = vis('yzSheet');
      const envOpenAfterClick = vis('env');
      const acctStillOpenAfterEnv = vis('yzAcctP');
      const envEl = document.getElementById('env');
      if (envEl) envEl.style.display = 'none';
      if (window.YZAcct && YZAcct.close) YZAcct.close();
      if (window.YZW && YZW.closeSheet) YZW.closeSheet();
      await wait(80);

      // Test enterInterior closing #yzSheet, #yzAcctP, #yzMore, and leaving chess
      const b0 = G27.biz && G27.biz.b ? G27.biz.b : [...G27.W.tiles.values()].find(t => t.blds && t.blds.length).blds[0];
      YZW.openSheet('modes');
      if (window.YZChess && YZChess.sit) {
        try { YZChess.sit(0); } catch (_) {}
      }
      await wait(120);
      const chessSeatedBeforeIn = !!(window.YZChess && YZChess.seated);
      G27.enterInterior('own', b0);
      const insideImmediate = !!YZW.world.player.inside;
      await wait(150);
      const sheetOpenInside = vis('yzSheet');
      const chessSeatedInside = !!(window.YZChess && YZChess.seated);
      G27.exitInterior();
      const insideAfterExitImmediate = !!YZW.world.player.inside;
      await wait(100);
      if (window.YZChess && YZChess.seated && YZChess.leave) YZChess.leave();
      if (window.YZW && YZW.closeSheet) YZW.closeSheet();

      return {
        sheetStillOpenAfterEnv,
        envOpenAfterClick,
        acctStillOpenAfterEnv,
        chessSeatedBeforeIn,
        insideImmediate,
        sheetOpenInside,
        chessSeatedInside,
        insideAfterExitImmediate,
      };
    });
    report.envInteriorRes = envInteriorRes;
    if (envInteriorRes.sheetStillOpenAfterEnv) findings.push('F76: #bEnv stacks over open #yzSheet');
    if (envInteriorRes.acctStillOpenAfterEnv) findings.push('F76: #bEnv stacks over open #yzAcctP');
    if (envInteriorRes.sheetOpenInside) findings.push('F76: enterInterior() leaves #yzSheet open inside room');
    if (envInteriorRes.chessSeatedBeforeIn && envInteriorRes.chessSeatedInside) findings.push('F76: enterInterior() leaves chess seated inside room');
    if (!envInteriorRes.insideImmediate || envInteriorRes.insideAfterExitImmediate) {
      findings.push(`F76: world.player.inside out of sync (in=${envInteriorRes.insideImmediate}, out=${envInteriorRes.insideAfterExitImmediate})`);
    }

    // -------------------------------------------------------------------------
    // 3. 2D Map & Map Layers (64-map.js + 68-map-layers.js)
    // -------------------------------------------------------------------------
    const mapRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const faultsBefore = YZW.faults.length;

      // Open #menu + #yzSheet, then open 2D map, then close 2D map -> panels must NOT still be open!
      const bMenu = document.getElementById('bMenu');
      if (bMenu) bMenu.click();
      await wait(80);
      YZMap.openMap();
      await wait(150);
      YZMap.close();
      await wait(100);
      const menuOpenAfterMapClose = vis('menu');
      if (menuOpenAfterMapClose && bMenu) bMenu.click();

      // Open map -> open "Mine" panel in map-layers -> disable map-layers -> check .yzPanel & S.panel cleanup
      YZMap.openMap();
      await wait(150);
      const mineBtn = document.querySelector('#yzMap .yzT [data-t="mine"]');
      if (mineBtn) mineBtn.click();
      await wait(100);
      const hadYzPanelBefore = document.getElementById('yzMap').classList.contains('yzPanel');
      YZW.enable('map-layers', false);
      await wait(150);
      const hasYzPanelAfterOff = document.getElementById('yzMap').classList.contains('yzPanel');
      const sPanelAfterOff = window.YZMapLayers && YZMapLayers.S ? YZMapLayers.S.panel : '';
      YZW.enable('map-layers', true);
      await wait(200);
      const mapLayersStateAfter = (YZW.plugins().find(x => x.id === 'map-layers') || {}).state;
      YZMap.close();
      await wait(100);

      // Test map-layers #yzL3d button while chess is seated (open building card via search or direct)
      let chessSeatedAfterL3d = null;
      if (window.YZChess && YZChess.sit) {
        try { YZChess.sit(0); } catch (_) {}
        await wait(100);
        if (YZChess.seated) {
          YZMap.openMap();
          await wait(120);
          // Tap a known building on the map by toggling mine on a building and opening mine list
          const b0 = [...G27.W.tiles.values()].find(t => t.blds && t.blds.length).blds[0];
          const wasMine = G27.mine.has(b0.id);
          if (!wasMine) G27.toggleMine(b0);
          const mb = document.querySelector('#yzMap .yzT [data-t="mine"]');
          if (mb) mb.click();
          await wait(100);
          const item = document.querySelector('#yzMap .yzL [data-id]');
          if (item) item.click();
          await wait(100);
          const l3d = document.getElementById('yzL3d');
          if (l3d) l3d.click();
          await wait(150);
          chessSeatedAfterL3d = !!YZChess.seated;
          if (!wasMine && G27.mine.has(b0.id)) G27.toggleMine(b0);
          if (YZChess.seated) YZChess.leave();
          YZW.setMode('walk', true);
          await wait(120);
        }
      }

      return {
        faultsDelta: YZW.faults.length - faultsBefore,
        menuOpenAfterMapClose,
        hadYzPanelBefore,
        hasYzPanelAfterOff,
        sPanelAfterOff,
        mapLayersStateAfter,
        chessSeatedAfterL3d,
      };
    });
    report.mapRes = mapRes;
    if (mapRes.menuOpenAfterMapClose) findings.push('F77: YZMap.openMap() leaves #menu open behind map (reappears on close)');
    if (mapRes.hadYzPanelBefore && (mapRes.hasYzPanelAfterOff || mapRes.sPanelAfterOff)) {
      findings.push(`F77: map-layers dispose() leaves .yzPanel=${mapRes.hasYzPanelAfterOff} / S.panel="${mapRes.sPanelAfterOff}"`);
    }
    if (mapRes.chessSeatedAfterL3d === true) findings.push('F77: #yzL3d ("בתלת־ממד") does not leave chess mode');
    if (mapRes.faultsDelta > 0) findings.push(`F77: map/map-layers faultsDelta=${mapRes.faultsDelta}`);

    // -------------------------------------------------------------------------
    // 4. Compare Mode (360x800 overlap + panel cleanup) & Present Escape Leak
    // -------------------------------------------------------------------------
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(200);
    const cmpPresentRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const faultsBefore = YZW.faults.length;

      // Open #menu before entering compare
      const bMenu = document.getElementById('bMenu');
      if (bMenu) bMenu.click();
      await wait(80);
      YZW.setMode('compare', true);
      await wait(250);
      // Dismiss note if present, open settings panel #yzCmpSet
      const noteX = document.getElementById('yzCmpNoteX');
      if (noteX) noteX.click();
      await wait(60);
      const setB = document.getElementById('yzCmpSetB');
      if (setB) setB.click();
      await wait(120);
      const topR = document.getElementById('yzCmpTop').getBoundingClientRect();
      const setR = document.getElementById('yzCmpSet').getBoundingClientRect();
      const cmpSetOverlapsTop360 = setR.top < topR.bottom - 1;
      return {
        faultsBefore,
        topBottom360: Math.round(topR.bottom),
        setTop360: Math.round(setR.top),
        cmpSetOverlapsTop360,
      };
    });
    await page.screenshot({ path: path.join(SHOTS, `dh12_cmp_set_360_${tag}.jpg`), type: 'jpeg', quality: 80 });

    const cmpAfterRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      YZCompare.leave();
      await wait(200);
      const menuPoppedBackAfterCompare = vis('menu');
      if (menuPoppedBackAfterCompare) document.getElementById('bMenu').click();
      await wait(80);

      // Test Present overlay Escape while dev draw has 3 points
      YZW.setMode('dev', true);
      await wait(200);
      if (window.YZDev && YZDev.startDraw) {
        YZDev.startDraw();
        YZDev.addPoint(0, 0); YZDev.addPoint(15, 0); YZDev.addPoint(15, 15);
      }
      const ptsBeforePresent = window.YZDev && YZDev.D ? YZDev.D.pts.length : 0;
      YZW.setMode('present', true);
      await wait(250);
      const inPresent = YZW.mode() === 'present';
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(200);
      const modeAfterPresentEsc = YZW.mode();
      const ptsAfterPresentEsc = window.YZDev && YZDev.D ? YZDev.D.pts.length : 0;
      if (window.YZDev && YZDev.D && YZDev.D.draw) { YZDev.startDraw(); YZDev.D.draw = false; }
      YZW.setMode('walk', true);
      await wait(120);

      return {
        menuPoppedBackAfterCompare,
        ptsBeforePresent,
        inPresent,
        modeAfterPresentEsc,
        ptsAfterPresentEsc,
      };
    });
    report.cmpPresentRes = Object.assign(cmpPresentRes, cmpAfterRes);
    if (cmpPresentRes.cmpSetOverlapsTop360) {
      findings.push(`F78: #yzCmpSet overlaps #yzCmpTop on 360x800 (setTop=${cmpPresentRes.setTop360} < topBottom=${cmpPresentRes.topBottom360})`);
    }
    if (cmpAfterRes.menuPoppedBackAfterCompare) findings.push('F78: #menu pops back open after leaving Compare Mode');
    if (cmpAfterRes.inPresent && (cmpAfterRes.modeAfterPresentEsc === 'present' || cmpAfterRes.ptsAfterPresentEsc < cmpAfterRes.ptsBeforePresent)) {
      findings.push(`F78: Escape in Present leaked to dev (mode=${cmpAfterRes.modeAfterPresentEsc}, pts=${cmpAfterRes.ptsBeforePresent}->${cmpAfterRes.ptsAfterPresentEsc})`);
    }

    // -------------------------------------------------------------------------
    // 5. Lab & Mission Adapters Lifecycle (lab/59-agents.js + 60-missions-and-avatar-style.js)
    // -------------------------------------------------------------------------
    await page.setViewportSize({ width: 412, height: 915 });
    const labMissionRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const faultsBefore = YZW.faults.length;

      // Check M03 (Givat Yona, ~53m hill) beacon elevation in 60-missions-and-avatar-style.js
      let m03BeaconY = null, m03GroundY = null, m03BuriedM = null;
      const hub = YZW.world.scene.getObjectByName('esh27-mission-b-hub');
      if (hub) {
        const inst = hub.children.find(c => c.isInstancedMesh);
        if (inst && inst.count >= 3) {
          const mat = new THREE.Matrix4();
          inst.getMatrixAt(2, mat); // M03 is index 2
          const localPos = new THREE.Vector3().setFromMatrixPosition(mat);
          const worldPos = localPos.clone().add(hub.position);
          m03BeaconY = Number(worldPos.y.toFixed(2));
          m03GroundY = Number(Math.max(0, G27.W.H(worldPos.x, worldPos.z)).toFixed(2));
          m03BuriedM = Number((m03GroundY - m03BeaconY).toFixed(2));
        }
      }

      // Disable missions-and-avatar-style -> setCharacterStyle must return false when disabled
      YZW.enable('missions-and-avatar-style', false);
      await wait(120);
      const missionSetStyleWhileOff = window.ESH27_MissionB ? window.ESH27_MissionB.setCharacterStyle('stylized') : false;
      YZW.enable('missions-and-avatar-style', true);
      await wait(150);

      // Disable lab-agents -> check stale YZW_AGENTS.mesh / S.run -> re-enable
      YZW.enable('lab-agents', false);
      await wait(120);
      const agentsMeshAfterOff = !!(window.YZW_AGENTS && window.YZW_AGENTS.mesh);
      const agentsRunAfterOff = !!(window.YZW_AGENTS && window.YZW_AGENTS.run);
      YZW.enable('lab-agents', true);
      await new Promise(res => {
        const t0 = performance.now();
        const chk = () => {
          const p = YZW.plugins().find(x => x.id === 'lab-agents');
          if ((p && p.state === 'on') || performance.now() - t0 > 10000) res();
          else setTimeout(chk, 80);
        };
        chk();
      });
      const agentsStateAfterReenable = (YZW.plugins().find(x => x.id === 'lab-agents') || {}).state;

      return {
        faultsDelta: YZW.faults.length - faultsBefore,
        m03BeaconY,
        m03GroundY,
        m03BuriedM,
        missionSetStyleWhileOff,
        agentsMeshAfterOff,
        agentsRunAfterOff,
        agentsStateAfterReenable,
      };
    });
    report.labMissionRes = labMissionRes;
    if (labMissionRes.m03BuriedM != null && Math.abs(labMissionRes.m03BuriedM) > 3) {
      findings.push(`F79: M03 Givat Yona mission beacon buried ${labMissionRes.m03BuriedM}m below ground (beaconY=${labMissionRes.m03BeaconY}, groundY=${labMissionRes.m03GroundY})`);
    }
    if (labMissionRes.missionSetStyleWhileOff) {
      findings.push('F79: ESH27_MissionB.setCharacterStyle() mutates state & returns true while plugin disabled');
    }
    if (labMissionRes.agentsMeshAfterOff || labMissionRes.agentsRunAfterOff) {
      findings.push(`F79: lab-agents dispose() leaves stale mesh=${labMissionRes.agentsMeshAfterOff}/run=${labMissionRes.agentsRunAfterOff}`);
    }
    if (labMissionRes.faultsDelta > 0) findings.push(`F79: lab/mission lifecycle faultsDelta=${labMissionRes.faultsDelta}`);

    report.consoleErrs = consoleErrs;
    report.faults = await page.evaluate(() => YZW.faults.slice());
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R12_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
