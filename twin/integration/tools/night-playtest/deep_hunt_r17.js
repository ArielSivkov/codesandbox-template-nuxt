// Deep interactive bug hunt Round 17 (lane l029 — continuous base packet 029)
// Targets areas r1-r16 did not cover:
// 1. 63-hud-clean.js (#yzMore):
//    - Escape on open #yzMore leaks through to 40-dev.js and deletes active plot drawing (missing capture + _yzHandled)
//    - #yzMore not hidden by CSS when body.yz-chess is active
// 2. mods/chess/ui.js (corrupt localStorage resilience):
//    - corrupt localStorage['yzw.chess-station.done'] = '123' crashes renderTrain() ("number 123 is not iterable")
// 3. mods/plugins/buildings/plugin.js (#yzBldLbl Dekel Towers labels & disable/re-enable):
//    - #yzBldLbl DOM labels bleed over fullscreen map2d, compare, globe, interior (body.inside), and chess (body.yz-chess)
//    - disable -> re-enable buildings lifecycle with 0 faults and clean #yzBldLbl cleanup
// 4. adapters/69-gates.js:
//    - YZGates.go({ lat: NaN / 999 }) should reject cleanly with why='bad-coords'
//    - disable -> re-enable gates on a ?gate=... URL must NOT re-trigger auto-teleport a second time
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
    // CONTEXT A: #yzMore Escape leak & chess hide, Chess corrupt done, #yzBldLbl overlays, YZGates bad-coords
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
    await page.addInitScript(() => {
      try {
        localStorage.setItem('yzw.lab-chess-station.done', '123');
      } catch (e) {}
    });

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&t=12:30`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const need = ['buildings', 'lab-chess-station', 'gates', 'map', 'compare', 'globe'];
      return need.every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await page.waitForTimeout(800);

    // --- 1. 63-hud-clean.js: Escape on #yzMore must NOT wipe 40-dev.js plot drawing ---
    report.moreEsc = await page.evaluate(async () => {
      YZW.setMode('dev', true);
      await new Promise(r => setTimeout(r, 200));
      const drawBtn = document.getElementById('yzDevDraw');
      if (drawBtn && !drawBtn.classList.contains('on')) drawBtn.click();
      await new Promise(r => setTimeout(r, 100));
      const cv = document.querySelector('canvas');
      // Place 3 plot points by clicking on canvas
      for (const [cx, cy] of [[140, 360], [220, 360], [180, 440]]) {
        cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, pointerId: 1, bubbles: true }));
        cv.dispatchEvent(new PointerEvent('pointerup', { clientX: cx, clientY: cy, pointerId: 1, bubbles: true }));
      }
      await new Promise(r => setTimeout(r, 100));
      const ptsBefore = window.YZDev ? (YZDev.pts ? YZDev.pts.length : -1) : -1;
      const moreB = document.getElementById('yzMoreB');
      if (moreB) moreB.click();
      await new Promise(r => setTimeout(r, 60));
      const moreOpenBefore = document.getElementById('yzMore').classList.contains('open');
      const ev = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
      document.body.dispatchEvent(ev);
      await new Promise(r => setTimeout(r, 80));
      const moreOpenAfter = document.getElementById('yzMore').classList.contains('open');
      const handledFlag = !!ev._yzHandled;
      const ptsAfter = window.YZDev ? (YZDev.pts ? YZDev.pts.length : -1) : -1;
      // Clean up draw mode and return to walk
      if (drawBtn && drawBtn.classList.contains('on')) drawBtn.click();
      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 120));
      return { ptsBefore, moreOpenBefore, moreOpenAfter, handledFlag, ptsAfter };
    });
    if (!report.moreEsc.handledFlag || (report.moreEsc.ptsBefore >= 3 && report.moreEsc.ptsAfter < report.moreEsc.ptsBefore)) {
      findings.push('R17-A1: Escape on open #yzMore leaked (handled=' + report.moreEsc.handledFlag + ', ' + JSON.stringify(report.moreEsc) + ')');
    }

    // --- 2. Chess corrupt done localStorage + #yzMore hidden in body.yz-chess ---
    report.chess = await page.evaluate(async () => {
      if (window.YZChess) YZChess.sit();
      const t0 = performance.now();
      while (!document.querySelector('#yzChess .tabs button[data-tab="train"]') && performance.now() - t0 < 4000) {
        await new Promise(r => setTimeout(r, 80));
      }
      const more = document.getElementById('yzMore');
      if (more) more.classList.add('open');
      const moreDispInChess = more ? getComputedStyle(more).display : 'none';
      if (more) more.classList.remove('open');

      let trainErr = null, trainBtns = 0;
      try {
        const tb = document.querySelector('#yzChess .tabs button[data-tab="train"]');
        if (tb) tb.click();
        await new Promise(r => setTimeout(r, 150));
        trainBtns = document.querySelectorAll('#yzChess [data-ex]').length;
      } catch (e) { trainErr = e.message; }
      return { moreDispInChess, trainErr, trainBtns };
    });
    await page.screenshot({ path: path.join(SHOTS, `dh17_chess_train_${tag}.jpg`), type: 'jpeg', quality: 65 });
    await page.evaluate(() => { if (window.YZChess) YZChess.leave(); });
    await page.waitForTimeout(150);

    if (report.chess.moreDispInChess !== 'none') {
      findings.push('R17-A2: #yzMore not hidden by CSS when body.yz-chess is active (display=' + report.chess.moreDispInChess + ')');
    }
    if (report.chess.trainErr || report.chess.trainBtns < 10) {
      findings.push('R17-B1: corrupt localStorage yzw.chess-station.done breaks chess train tab (' + JSON.stringify(report.chess) + ')');
    }

    // --- 3. Buildings plugin (#yzBldLbl overlay bleed + disable/re-enable) ---
    report.buildings = await page.evaluate(async () => {
      const box = document.getElementById('yzBldLbl');
      const hasBox = !!box;
      const boxDisp = () => {
        const el = document.getElementById('yzBldLbl');
        return el ? getComputedStyle(el).display : 'missing';
      };
      // Check in map2d
      if (window.YZMap && YZMap.openMap) YZMap.openMap();
      await new Promise(r => setTimeout(r, 200));
      const inMap = boxDisp();
      if (window.YZMap && YZMap.close) YZMap.close();
      await new Promise(r => setTimeout(r, 150));

      // Check in globe (body.yz-ovl)
      YZW.setMode('globe', true);
      await new Promise(r => setTimeout(r, 200));
      const inGlobe = boxDisp();
      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 150));

      // Check in compare (body.yz-cmp)
      YZW.setMode('compare', true);
      await new Promise(r => setTimeout(r, 200));
      const inCompare = boxDisp();
      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 150));

      // Check in chess (body.yz-chess)
      if (window.YZChess) YZChess.sit();
      await new Promise(r => setTimeout(r, 180));
      const inChess = boxDisp();
      if (window.YZChess) YZChess.leave();
      await new Promise(r => setTimeout(r, 150));

      // Check disable -> re-enable
      YZW.enable('buildings', false);
      await new Promise(r => setTimeout(r, 150));
      const offClean = { boxGone: !document.getElementById('yzBldLbl'), apiGone: !window.YZBuildings };
      YZW.enable('buildings', true);
      const t0 = performance.now();
      while (performance.now() - t0 < 10000) {
        const p = YZW.plugins().find(x => x.id === 'buildings');
        if (p && (p.state === 'on' || p.state === 'error')) break;
        await new Promise(r => setTimeout(r, 60));
      }
      const onState = (YZW.plugins().find(x => x.id === 'buildings') || {}).state;
      return { hasBox, inMap, inGlobe, inCompare, inChess, offClean, onState, apiBack: !!window.YZBuildings };
    });
    if (report.buildings.hasBox && (report.buildings.inMap !== 'none' || report.buildings.inGlobe !== 'none' || report.buildings.inCompare !== 'none' || report.buildings.inChess !== 'none')) {
      findings.push('R17-C1: #yzBldLbl Dekel Towers labels bleed over overlays (' + JSON.stringify({ inMap: report.buildings.inMap, inGlobe: report.buildings.inGlobe, inCompare: report.buildings.inCompare, inChess: report.buildings.inChess }) + ')');
    }
    if (!report.buildings.offClean.boxGone || !report.buildings.offClean.apiGone || report.buildings.onState !== 'on' || !report.buildings.apiBack) {
      findings.push('R17-C2: buildings disable/re-enable lifecycle issue (' + JSON.stringify(report.buildings) + ')');
    }

    // --- 4. 69-gates.js: invalid lat/lon object rejection ---
    report.gatesBad = await page.evaluate(async () => {
      const r1 = await YZGates.go({ id: 'bad1', name: 'Bad1', lat: NaN, lon: 34.8 });
      const r2 = await YZGates.go({ id: 'bad2', name: 'Bad2', lat: 999, lon: 34.8 });
      return { r1, r2 };
    });
    if (report.gatesBad.r1.why !== 'bad-coords' || report.gatesBad.r2.why !== 'bad-coords') {
      findings.push('R17-D1: YZGates.go() does not reject NaN/out-of-range lat/lon with bad-coords (' + JSON.stringify(report.gatesBad) + ')');
    }

    report.ctxAFaults = await page.evaluate(() => YZW.faults.slice());
    report.ctxAErrs = consoleErrs;
    if (report.ctxAFaults.length) findings.push('ctxA faults: ' + JSON.stringify(report.ctxAFaults));
    if (consoleErrs.length) findings.push('ctxA console errors: ' + JSON.stringify(consoleErrs));
    await ctx.close();

    // =========================================================================
    // CONTEXT B: 69-gates.js ?gate=jaffa-gate must NOT re-teleport on disable -> re-enable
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

    await pageB.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&gate=jaffa-gate`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await pageB.waitForFunction(() => window.YZGates && YZGates.last !== null, null, { timeout: 25000 });
    report.gateReenable = await pageB.evaluate(async () => {
      const firstLast = YZGates.last;
      YZGates.last = null;
      YZW.enable('gates', false);
      await new Promise(r => setTimeout(r, 150));
      YZW.enable('gates', true);
      await new Promise(r => setTimeout(r, 900));
      return { firstWhy: firstLast && firstLast.why, retriggered: YZGates.last !== null, secondLast: YZGates.last };
    });
    if (report.gateReenable.retriggered) {
      findings.push('R17-D2: re-enabling gates re-triggered ?gate= URL auto-teleport (' + JSON.stringify(report.gateReenable) + ')');
    }
    if (errsB.length) findings.push('ctxB console errors: ' + JSON.stringify(errsB));
    await ctxB.close();

    // =========================================================================
    // CONTEXT C: Block 11 expanded hunt
    //  - Combined bad URL params (?at=Infinity,NaN&t=99:99)
    //  - Corrupted localStorage for account (w27.acct) & chess (done + game)
    //  - Account panel open/save & Escape capture with corrupt guest.height & w27.acct='null'
    //  - Chess table + mentor open during tier (low->medium) & time (night->noon) change
    //  - #card & #npcDlg bounds/overflow across orientation change (360x800 -> 844x390 -> 360x800)
    // =========================================================================
    const ctxC = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const pageC = await ctxC.newPage();
    const errsC = [];
    pageC.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        errsC.push(m.text().slice(0, 220));
      }
    });
    pageC.on('pageerror', e => errsC.push('PAGEERROR: ' + e.message));
    await pageC.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('internetdisconnected');
    });
    await pageC.addInitScript(() => {
      try {
        localStorage.setItem('w27.acct', JSON.stringify({ guest: { height: 'bad', style: 'real' } }));
        localStorage.setItem('yzw.lab-chess-station.done', '123');
        localStorage.setItem('yzw.lab-chess-station.game', JSON.stringify({ moves: 'bad', level: null, records: 99 }));
      } catch (e) {}
    });

    await pageC.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&at=Infinity,NaN&t=99:99`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await pageC.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await pageC.waitForFunction(() => {
      const ps = YZW.plugins();
      return ['account', 'lab-chess-station', 'npc'].every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await pageC.waitForTimeout(700);

    // --- C1: Combined bad URL params ?at=Infinity,NaN&t=99:99 sanity ---
    report.badParams = await pageC.evaluate(() => {
      const p = YZW.world.player.pos;
      const dt = YZW.world.clock && YZW.world.clock.date;
      const ms = dt ? dt.getTime() : NaN;
      return {
        posFinite: Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z),
        hr: Number.isFinite(ms) ? dt.getHours() + dt.getMinutes() / 60 : NaN,
        hrValid: Number.isFinite(ms),
      };
    });
    if (!report.badParams.posFinite || !report.badParams.hrValid) {
      findings.push('R17-F0: combined ?at=Infinity,NaN&t=99:99 produced invalid state (' + JSON.stringify(report.badParams) + ')');
    }

    // --- C2: Account corrupt localStorage (guest.height='bad' + w27.acct='null') + Escape capture ---
    report.accountCorrupt = await pageC.evaluate(async () => {
      let openErr = null, saveNullErr = null, escHandled = false, closedAfterEsc = false, heightText = '';
      try {
        const b = document.getElementById('yzAcct');
        if (b) b.click();
        await new Promise(r => setTimeout(r, 120));
        const hEl = document.querySelector('#yzAcctP .ac-h b');
        heightText = hEl ? hEl.textContent : '';
      } catch (e) { openErr = e.message; }

      // Test Escape capture flag while #yzAcctP is open
      const ev = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
      document.body.dispatchEvent(ev);
      await new Promise(r => setTimeout(r, 80));
      escHandled = !!ev._yzHandled;
      const pEl = document.getElementById('yzAcctP');
      closedAfterEsc = !pEl || pEl.hidden;

      // Test corrupt w27.acct = 'null' when saving guest avatar
      try {
        localStorage.setItem('w27.acct', 'null');
        const b = document.getElementById('yzAcct');
        if (b) b.click();
        await new Promise(r => setTimeout(r, 80));
        const saveBtn = document.querySelector('#yzAcctP [data-a="save"]');
        if (saveBtn) saveBtn.click();
        await new Promise(r => setTimeout(r, 80));
        const raw = localStorage.getItem('w27.acct');
        if (raw === 'null') saveNullErr = 'w27.acct stayed null after save';
        if (window.YZAcct && YZAcct.close) YZAcct.close();
      } catch (e) { saveNullErr = e.message; }

      return { openErr, heightText, escHandled, closedAfterEsc, saveNullErr };
    });
    if (report.accountCorrupt.openErr || !report.accountCorrupt.heightText || !/\d+\.\d\d/.test(report.accountCorrupt.heightText)) {
      findings.push('R17-F1: 60-account.js crashed or failed to render on corrupt guest.height (' + JSON.stringify(report.accountCorrupt) + ')');
    }
    if (!report.accountCorrupt.escHandled || !report.accountCorrupt.closedAfterEsc) {
      findings.push('R17-F2: 60-account.js Escape listener missing capture/_yzHandled (' + JSON.stringify(report.accountCorrupt) + ')');
    }
    if (report.accountCorrupt.saveNullErr) {
      findings.push('R17-F3: 60-account.js failed when w27.acct is "null" (' + JSON.stringify(report.accountCorrupt) + ')');
    }

    // --- C3: Chess table + mentor open during tier (low->medium) & time (night->noon) change ---
    report.chessTierTime = await pageC.evaluate(async () => {
      if (window.YZChess) await YZChess.sit();
      const t0 = performance.now();
      while (!document.getElementById('yzChessMentor') && performance.now() - t0 < 5000) {
        await new Promise(r => setTimeout(r, 80));
      }
      // Make a move so mentor runs
      if (YZChess.ui && YZChess.ui.tap) { YZChess.ui.tap('e2'); YZChess.ui.tap('e4'); }
      await new Promise(r => setTimeout(r, 400));
      const openBefore = !!(YZChess.ui && YZChess.ui.isOpen());
      YZW.setTier('low', true);
      await new Promise(r => setTimeout(r, 200));
      YZW.setTime({ preset: 'night' });
      await new Promise(r => setTimeout(r, 200));
      const openMid = !!(YZChess.ui && YZChess.ui.isOpen()) && YZChess.seated;
      const tierMid = typeof YZW.tier === 'function' ? YZW.tier() : (YZW.world && YZW.world.tier);
      YZW.setTier('medium', true);
      YZW.setTime({ preset: 'noon' });
      await new Promise(r => setTimeout(r, 250));
      const openAfter = !!(YZChess.ui && YZChess.ui.isOpen()) && YZChess.seated;
      const mentorTxt = (document.getElementById('yzChessMentor') || {}).textContent || '';
      const npcTagVisible = Array.from(document.querySelectorAll('.npcTag')).some(el => getComputedStyle(el).display !== 'none');
      if (window.YZChess) YZChess.leave();
      await new Promise(r => setTimeout(r, 150));
      return { openBefore, openMid, openAfter, tierMid, mentorLen: mentorTxt.length, npcTagVisible };
    });
    if (!report.chessTierTime.openBefore || !report.chessTierTime.openMid || !report.chessTierTime.openAfter) {
      findings.push('R17-E1: chess table closed or broke during tier/time change (' + JSON.stringify(report.chessTierTime) + ')');
    }
    if (report.chessTierTime.npcTagVisible) {
      findings.push('R17-E1b: .npcTag labels bleed over chess table (body.yz-chess)');
    }

    // --- C4: #card and #npcDlg bounds & overflow across orientation change (360x800 -> 844x390 -> 360x800) ---
    async function measurePanel(id) {
      return pageC.evaluate(pid => {
        const el = document.getElementById(pid);
        if (!el || getComputedStyle(el).display === 'none') return { visible: false };
        const r = el.getBoundingClientRect();
        return {
          visible: true,
          vw: innerWidth, vh: innerHeight,
          left: Math.round(r.left), right: Math.round(r.right),
          top: Math.round(r.top), bottom: Math.round(r.bottom),
          w: Math.round(r.width), h: Math.round(r.height),
          overflowX: el.scrollWidth - el.clientWidth,
          inBounds: r.left >= -2 && r.right <= innerWidth + 2 && r.top >= -2 && r.bottom <= innerHeight + 2 && el.scrollWidth <= el.clientWidth + 4,
        };
      }, id);
    }

    // Open #card on first nearby building
    const cardOpened = await pageC.evaluate(() => {
      const G = YZW.world && YZW.world.G27;
      const W = YZW.world && YZW.world.data && YZW.world.data.W;
      if (!G || !W || !G.showCard) return false;
      const p = YZW.world.player.pos;
      const near = W.near ? W.near(p.x, p.z, 300) : [];
      if (!near.length) return false;
      G.showCard(near[0]);
      return true;
    });
    await pageC.waitForTimeout(150);
    const cardP1 = await measurePanel('card');
    await pageC.setViewportSize({ width: 844, height: 390 });
    await pageC.waitForTimeout(250);
    const cardL = await measurePanel('card');
    await pageC.setViewportSize({ width: 360, height: 800 });
    await pageC.waitForTimeout(200);
    const cardP2 = await measurePanel('card');
    await pageC.evaluate(() => { const c = document.getElementById('card'); if (c) c.style.display = 'none'; document.body.classList.remove('yz-card-open'); });

    // Open #npcDlg via first present named NPC (or force-present resident for layout test)
    const npcOpened = await pageC.evaluate(() => {
      const N = window.G27NPC;
      if (!N || !N.named) return false;
      const keys = Object.keys(N.named);
      if (!keys.length) return false;
      let k = keys.find(x => N.named[x] && N.named[x].present);
      if (!k) { k = keys[0]; N.named[k].present = true; }
      return !!N.talk(k);
    });
    await pageC.waitForTimeout(150);
    const npcP1 = await measurePanel('npcDlg');
    await pageC.setViewportSize({ width: 844, height: 390 });
    await pageC.waitForTimeout(250);
    const npcL = await measurePanel('npcDlg');
    await pageC.setViewportSize({ width: 360, height: 800 });
    await pageC.waitForTimeout(200);
    const npcP2 = await measurePanel('npcDlg');
    await pageC.evaluate(() => { if (window.G27NPC && G27NPC.ui) G27NPC.ui.close(); });

    report.orientation = { cardOpened, cardP1, cardL, cardP2, npcOpened, npcP1, npcL, npcP2 };
    for (const [lbl, m] of [['card-portrait', cardP1], ['card-landscape', cardL], ['card-return', cardP2], ['npcDlg-portrait', npcP1], ['npcDlg-landscape', npcL], ['npcDlg-return', npcP2]]) {
      if (m.visible && !m.inBounds) {
        findings.push('R17-E2: ' + lbl + ' out of viewport or horizontal overflow (' + JSON.stringify(m) + ')');
      }
    }

    report.ctxCFaults = await pageC.evaluate(() => YZW.faults.slice());
    report.ctxCErrs = errsC;
    if (report.ctxCFaults.length) findings.push('ctxC faults: ' + JSON.stringify(report.ctxCFaults));
    if (errsC.length) findings.push('ctxC console errors: ' + JSON.stringify(errsC));
    await ctxC.close();
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R17_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log('=== DEEP HUNT R17 (' + tag + ') ===');
  console.log('FINDINGS:', findings.length);
  for (const f of findings) console.log(' -', f);
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
