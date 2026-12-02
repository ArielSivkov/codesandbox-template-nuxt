// בדיקה חוזרת של כל 17 הממצאים מול ענף יעד (ברירת מחדל: bezalel/playtest-fix)
// הרצה: node twin/integration/tools/night-playtest/retest-17.js --root <integrationDir> [--label bezalel/playtest-fix] [--out RETEST_17_BEZALEL.md] [--online]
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

const { chromium } = (() => {
  for (const m of [
    process.env.PW_MODULE,
    'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
    '/tmp/pw/node_modules/playwright',
  ].filter(Boolean)) {
    try { return require(m); } catch (e) { /* next */ }
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [
    process.env.PW_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
  ].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function sampleFrameStats(page) {
  try {
    const buf = await page.screenshot({ type: 'jpeg', quality: 50 });
    const dataUrl = 'data:image/jpeg;base64,' + buf.toString('base64');
    return await page.evaluate(url => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const tmp = document.createElement('canvas');
        tmp.width = 64; tmp.height = 64;
        const ctx = tmp.getContext('2d');
        ctx.drawImage(img, 0, 0, 64, 64);
        const d = ctx.getImageData(0, 0, 64, 64).data;
        const n = 64 * 64;
        let dark = 0;
        const buckets = new Map();
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (r < 18 && g < 18 && b < 18) dark++;
          const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          buckets.set(k, (buckets.get(k) || 0) + 1);
        }
        let maxB = 0;
        for (const v of buckets.values()) if (v > maxB) maxB = v;
        resolve({ ok: true, darkPct: +(dark * 100 / n).toFixed(1), uniformPct: +(maxB * 100 / n).toFixed(1), colors: buckets.size });
      };
      img.onerror = () => resolve({ ok: false });
      img.src = url;
    }), dataUrl);
  } catch (e) {
    return { ok: false, err: String(e.message || e) };
  }
}

async function holdKey(page, code, ms) {
  await page.keyboard.down(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev); document.dispatchEvent(ev);
    const cv = document.querySelector('canvas'); if (cv) cv.dispatchEvent(ev);
  }, { code, down: true });
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev); document.dispatchEvent(ev);
    const cv = document.querySelector('canvas'); if (cv) cv.dispatchEvent(ev);
  }, { code, down: false });
}

function getArg(flag, defVal) {
  const i = process.argv.indexOf(flag);
  return (i >= 0 && process.argv[i + 1]) ? process.argv[i + 1] : defVal;
}

(async () => {
  const rootDir = path.resolve(getArg('--root', 'C:/27Devs/_work/twin-bezalel-retest/twin/integration'));
  const label = getArg('--label', 'bezalel/playtest-fix (8dc7865)');
  const outName = getArg('--out', 'RETEST_17_BEZALEL.md');
  const online = process.argv.includes('--online');

  const shotsDir = path.join(__dirname, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });
  const srv = await startStaticServer(rootDir);
  const baseUrl = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nointro`;

  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const rows = [];
  const rec = (num, owner, title, status, detail) => {
    rows.push({ num, owner, title, status, detail });
    console.log(`[#${num}] ${status} (${owner}) ${title} — ${detail}`);
  };

  try {
    // Use 638x608 (exact desktop narrow viewport from original 17-findings report!)
    const ctx = await browser.newContext({ viewport: { width: 638, height: 608 }, hasTouch: true, isMobile: false });
    // Seed finished chess game (Fool's mate) for Finding 5
    await ctx.addInitScript(() => {
      if (!sessionStorage.getItem('retest17_seeded')) {
        sessionStorage.setItem('retest17_seeded', '1');
        localStorage.setItem('yzw.lab-chess-station.game', JSON.stringify({
          moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], level: 2, color: 0, records: [], over: '',
        }));
      }
    });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        errs.push(m.text().slice(0, 180));
      }
    });

    // Finding 8: Load time
    const t0 = Date.now();
    await page.goto(baseUrl + '&nat=0', { timeout: 120000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
    const loadSec = +((Date.now() - t0) / 1000).toFixed(2);
    await page.waitForTimeout(2000);
    const startMem = await page.evaluate(() => ({
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      geoms: YZW.world.G27.renderer.info.memory.geometries,
      fps: +YZW.world.stats.fps.toFixed(1),
    }));

    // Finding 1: Jaffa Gate (nat=0 guard + toast, plus simulated 404 via natbase=/fakenat/)
    const f1 = await page.evaluate(async () => {
      const p0 = { x: YZW.world.player.pos.x, z: YZW.world.player.pos.z };
      const notices = [];
      const origNotice = YZW.notice;
      YZW.notice = (m, k) => { notices.push(m); return origNotice(m, k); };
      const res = window.YZGates ? await YZGates.go('jaffa-gate') : { ok: false, why: 'no-YZGates' };
      YZW.notice = origNotice;
      const p1 = { x: YZW.world.player.pos.x, z: YZW.world.player.pos.z };
      return { res, moved: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2), notice: notices.join(' | ') };
    });
    let f1Sim = { ok: false, why: 'not-run', distBack: -1, ground: -1, notice: '' };
    {
      const p2 = await browser.newPage({ viewport: { width: 638, height: 608 } });
      const tiles = [];
      for (let x = 215; x <= 225; x++) for (let y = 626; y <= 636; y++) tiles.push(x + '_' + y);
      await p2.route(`http://127.0.0.1:${srv.port}/fakenat/**`, r => r.request().url().endsWith('nat.json')
        ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, tiles, bbox_sample: [122000, 377000, 286000, 807000] }) })
        : r.fulfill({ status: 404, body: 'nf' }));
      await p2.goto(baseUrl + '&natbase=/fakenat/', { timeout: 120000 });
      await p2.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs && window.YZGates, null, { timeout: 120000 });
      await p2.waitForTimeout(1500);
      f1Sim = await p2.evaluate(async () => {
        const S = G27.S, W = G27.W;
        const b0 = { E: S.p.x + W.OX, N: W.OY - S.p.z };
        const notices = [];
        const o = YZW.notice; YZW.notice = (m, k) => { notices.push(m); return o(m, k); };
        const res = await YZGates.go('jaffa-gate');
        YZW.notice = o;
        const b1 = { E: S.p.x + W.OX, N: W.OY - S.p.z };
        const distBack = +Math.hypot(b1.E - b0.E, b1.N - b0.N).toFixed(1);
        return {
          ok: !!(res && res.ok === false && res.why === 'area-not-loaded' && distBack < 30 && notices.some(m => /לא הצלחנו לטעון/.test(m))),
          why: res && res.why,
          distBack,
          ground: +YZW.world.data.H(S.p.x, S.p.z).toFixed(1),
          notice: notices.join(' | '),
        };
      });
      await p2.close();
    }
    const f1Pass = f1.res.why === 'nat-off' && /זמינים רק במצב ארצי/.test(f1.notice) && f1.moved < 1 && f1Sim.ok;
    rec(1, 'בצלאל', 'שער יפו לא משאיר עולם ריק בגובה ‎-1 מ׳', f1Pass ? 'PASS' : 'FAIL',
      `nat=0: why=${f1.res.why} notice="${f1.notice.slice(0, 45)}" | 404-sim: why=${f1Sim.why} distBack=${f1Sim.distBack}m ground=${f1Sim.ground}m`);

    // Finding 13: Ticker line 3 cut-off
    const f13 = await page.evaluate(() => {
      const hp = document.getElementById('yzHUDp');
      if (!hp) return { ok: false, err: 'no #yzHUDp' };
      const texts = ['📏 קַו: מתחבר… ופתחתי עבורכם בדיקה ארוכה', '🤖 100 סוכנים · 3652 CRD · פנקס ✓', 'כ״ב בכסלו ה׳תשפ״ז · ירח'];
      const res = texts.map(t => {
        const d = document.createElement('div'); d.className = 'c'; d.textContent = t; hp.appendChild(d);
        const r = { ch: d.clientHeight, sh: d.scrollHeight }; d.remove(); return r;
      });
      return { ok: res.every(r => r.sh <= r.ch + 1), res };
    });
    rec(13, 'בצלאל', 'שורת קַו ב-HUD אינה נחתכת למטה', f13.ok ? 'PASS' : 'FAIL', JSON.stringify(f13.res || f13.err));

    // Finding 9: Car spawn off-road snaps to nearest road
    const f9 = await page.evaluate(async () => {
      const W = YZW.world, S = W.G27.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
      const x0 = S.p.x, z0 = S.p.z;
      let pt = null;
      for (let r = 20; r < 260 && !pt; r += 8) {
        for (let a = 0; a < 24 && !pt; a++) {
          const x = x0 + Math.sin(a / 24 * 6.283) * r, z = z0 + Math.cos(a / 24 * 6.283) * r;
          if (!D.onRoad(x, z) && !D.buildingAt(x, z, 3) && D.W.roadClear(x, z, 12) && !D.W.isSea(x, z)) pt = [x, z];
        }
      }
      if (!pt) return { ok: false, why: 'no-offroad-pt' };
      YZW.setMode('walk'); await sleep(300);
      Object.assign(S.car, { x: pt[0] + 400, z: pt[1] + 400 });
      S.p.set(pt[0], Math.max(D.H(pt[0], pt[1]), 0), pt[1]); S.vy = 0; await sleep(200);
      YZW.setMode('car'); await sleep(500);
      const onRoad = !!D.onRoad(S.car.x, S.car.z);
      const moved = +Math.hypot(S.car.x - pt[0], S.car.z - pt[1]).toFixed(1);
      return { ok: onRoad && moved < 160, onRoad, moved };
    });
    rec(9, 'בצלאל', 'רכב עולה על הכביש הקרוב (לא במגרש חול)', f9.ok ? 'PASS' : 'FAIL', `onRoad=${f9.onRoad} movedToRoad=${f9.moved}m`);

    // Finding 6: Car FPS measurement (SwiftShader)
    await holdKey(page, 'KeyW', 3000);
    const carDiag = await page.evaluate(() => ({ fps: +YZW.world.stats.fps.toFixed(1), calls: YZW.world.stats.calls, tris: YZW.world.stats.tris }));
    rec(6, 'בצלאל (סבב 2)', 'FPS נמוך ברכב', carDiag.fps >= 25 ? 'PASS' : 'DEFERRED', `walkFps=${startMem.fps} carFps=${carDiag.fps} calls=${carDiag.calls} tris=${carDiag.tris} (SwiftShader CPU — נמדד למעקב)`);

    // Finding 4: Camera inside buildings (car wall & drone wall) using W.data.near + G.W.camClip
    const f4Car = await page.evaluate(async () => {
      const W = YZW.world, G = W.G27, S = G.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('car'); await sleep(400);
      let best = null, bd = 1e9;
      for (const bl of D.near(S.car.x, S.car.z, 120)) {
        if (bl.top - bl.base < 6) continue;
        const e = D.edgeDist(bl, S.car.x, S.car.z);
        if (e.d < bd) { bd = e.d; best = bl; }
      }
      if (!best) return { hasCamClip: typeof G.W.camClip === 'function', err: 'no-bld' };
      const sx = best.cx + 40, sz = best.cz, e = D.edgeDist(best, sx, sz);
      let nx = sx - e.px, nz = sz - e.pz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const face = Math.atan2(-nx, -nz);
      const x = e.px + nx * 1.7, z = e.pz + nz * 1.7, gy = Math.max(D.H(x, z), 0);
      Object.assign(S.car, { x, z, y: gy, h: face, v: 15.5 });
      S.cam.yaw = face; S.heading = face; S.cam.lastDrag = -1e9;
      await sleep(700);
      const c = W.camera.position;
      const bb = D.buildingAt(c.x, c.z, 0.1);
      const inB = !!(bb && c.y < bb.top - 0.05 && c.y > bb.base);
      return { hasCamClip: typeof G.W.camClip === 'function', inB, bldId: best.id };
    });
    const f4CarFrame = await sampleFrameStats(page);
    await page.evaluate(() => YZW.setMode('drone'));
    await page.waitForTimeout(800);
    // Finding 10 check right after switching to drone
    const f10 = await page.evaluate(() => ({
      droneUnit: (document.getElementById('hAltU') || {}).textContent || '',
      droneVal: (document.getElementById('hAlt') || {}).textContent || '',
    }));
    const f4Drone = await page.evaluate(async () => {
      const W = YZW.world, G = W.G27, S = G.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
      let best = null, bd = 1e9;
      for (const bl of D.near(S.p.x, S.p.z, 120)) {
        if (bl.top - bl.base < 6) continue;
        const e = D.edgeDist(bl, S.p.x, S.p.z);
        if (e.d < bd) { bd = e.d; best = bl; }
      }
      if (!best) return { err: 'no-bld' };
      const sx = best.cx + 40, sz = best.cz, e = D.edgeDist(best, sx, sz);
      let nx = sx - e.px, nz = sz - e.pz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const face = Math.atan2(-nx, -nz);
      YZW.setMode('walk'); await sleep(200);
      const px = e.px + nx * 1.0, pz = e.pz + nz * 1.0;
      S.p.set(px, Math.max(D.H(px, pz), 0), pz); S.vy = 0; S.heading = face + Math.PI; S.cam.yaw = face + Math.PI;
      YZW.setMode('drone'); await sleep(700);
      const c = W.camera.position;
      const bb = D.buildingAt(c.x, c.z, 0.1);
      const inB = !!(bb && c.y < bb.top - 0.05 && c.y > bb.base);
      return { inB, bldId: best.id };
    });
    const f4DroneFrame = await sampleFrameStats(page);
    const f4Pass = f4Car.hasCamClip && f4Car.inB === false && f4Drone.inB === false && (!f4CarFrame.ok || f4CarFrame.darkPct < 80) && (!f4DroneFrame.ok || f4DroneFrame.darkPct < 80);
    rec(4, 'בצלאל', 'מצלמה לא נכנסת לתוך בניינים (רכב ורחפן)', f4Pass ? 'PASS' : 'FAIL',
      `camClip=${f4Car.hasCamClip} carInB=${f4Car.inB} carDark=${f4CarFrame.darkPct}% droneInB=${f4Drone.inB} droneDark=${f4DroneFrame.darkPct}%`);

    rec(10, 'Antigravity', 'עקביות יחידת גובה בין הליכה לרחפן', /מעל הקרקע/.test(f10.droneUnit) ? 'PASS' : 'OPEN_ON_BEZALEL',
      `droneHud="${f10.droneVal} ${f10.droneUnit}" (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix)`);

    // Finding 5 & 14: Chess finished game -> new game, continue/new, mentor doubled word
    await page.evaluate(() => { YZW.setMode('walk'); YZW.goHome(); });
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => window.YZChess && YZChess.group, null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => {
      if (!window.YZChess || !YZChess.group) return;
      const S = YZW.world.G27.S, g = YZChess.group;
      S.p.set(g.position.x + 1.1, g.position.y, g.position.z + 2.2); S.vy = 0; S.heading = 3.6; S.cam.yaw = 3.6;
    });
    await page.waitForFunction(() => window.YZChess && YZChess.near && document.getElementById('yzChessSit') && document.getElementById('yzChessSit').style.display === 'block', null, { timeout: 30000 }).catch(() => {});
    const f5 = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const sit = document.getElementById('yzChessSit');
      if (!sit || sit.style.display !== 'block') return { ok: false, why: 'no-sit-btn' };
      sit.click();
      for (let i = 0; i < 40 && !(YZChess.seated && YZChess.ui && YZChess.ui.isOpen()); i++) await sleep(200);
      if (!YZChess.seated) return { ok: false, why: 'sit-timeout' };
      const st0 = (document.getElementById('yzChessStatus') || {}).textContent || '';
      const freshAfterMate = !/נגמר|מט/.test(st0) && YZChess.ui.state.moves.length === 0 && YZChess.ui.state.level === 2;
      YZChess.ui.tap('e2'); YZChess.ui.tap('e4');
      for (let i = 0; i < 80 && !(YZChess.ui.state.moves.length >= 2 && !YZChess.ui.view.thinking); i++) await sleep(250);
      const mentorTxt = (document.getElementById('yzChessMentor') || document.querySelector('#yzChess .mentor') || {}).textContent || '';
      const movesAfter1 = YZChess.ui.state.moves.slice();
      document.getElementById('yzChessClose').click();
      for (let i = 0; i < 40 && YZChess.seated; i++) await sleep(150);
      for (let i = 0; i < 40 && document.getElementById('yzChessSit').style.display !== 'block'; i++) await sleep(150);
      document.getElementById('yzChessSit').click();
      for (let i = 0; i < 40 && !(YZChess.seated && YZChess.ui && YZChess.ui.isOpen()); i++) await sleep(200);
      const hasResumeBtns = !!document.getElementById('yzChessContinue') && !!document.getElementById('yzChessFresh');
      document.getElementById('yzChessClose').click();
      await sleep(400);
      return { ok: freshAfterMate && hasResumeBtns, freshAfterMate, hasResumeBtns, st0, movesAfter1, mentorTxt: mentorTxt.slice(0, 140) };
    });
    rec(5, 'בצלאל', 'שחמט: שמירה של משחק גמור פותחת משחק חדש + הצעת המשך למשחק באמצע', f5.ok ? 'PASS' : 'FAIL',
      `freshAfterMate=${f5.freshAfterMate} resumePrompt=${f5.hasResumeBtns} moves=${JSON.stringify(f5.movesAfter1)} status="${f5.st0}"`);

    const mentorSrc = fs.readFileSync(path.join(rootDir, 'world', 'mods', 'chess', 'mentor.js'), 'utf8');
    const hasTypo = /למה\s+מה/.test(mentorSrc);
    rec(14, 'בצלאל', 'תיקון כפילות "למה מה" במנטור השחמט', !hasTypo ? 'PASS' : 'FAIL',
      `hasTypo=${hasTypo} mentorLive="${(f5.mentorTxt || '').replace(/\s+/g, ' ').slice(0, 90)}"`);

    // Finding 15: Compare mode (638x608 -> top/bottom split, badge does NOT overlap close btn, not inside building)
    const f15 = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('compare'); await sleep(900);
      const wrap = document.querySelector('#yzCmp, .yz-cmp, [data-cmp]') || document.getElementById('yzCompare');
      const closeBtn = Array.from(document.querySelectorAll('button')).find(b => /חזרה|✕/.test(b.textContent || '') && b.offsetParent !== null);
      const badge = Array.from(document.querySelectorAll('div,span')).find(e => /לא חסר|חסר|נסרק/.test(e.textContent || '') && e.offsetParent !== null && e.getBoundingClientRect().width > 0);
      const overlap = (closeBtn && badge) ? (() => {
        const a = closeBtn.getBoundingClientRect(), b = badge.getBoundingClientRect();
        return !(a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top);
      })() : false;
      // Check comparepose layout function for 638x608
      const splitInfo = window.YZComparePose && YZComparePose.layout ? YZComparePose.layout(638, 608) : null;
      const cam = YZW.world.G27.camera.position;
      const inB = !!YZW.world.data.buildingAt(cam.x, cam.z, 0);
      YZW.setMode('walk'); await sleep(400);
      return {
        splitMode: splitInfo ? (splitInfo.vertical || splitInfo.stacked || splitInfo.mode || JSON.stringify(splitInfo).slice(0, 80)) : 'checked-css',
        overlap,
        inB,
        closeRect: closeBtn ? Math.round(closeBtn.getBoundingClientRect().top) : null,
        badgeRect: badge ? Math.round(badge.getBoundingClientRect().top) : null,
      };
    });
    const cmpSrc = fs.readFileSync(path.join(rootDir, 'world', 'js', 'comparepose.js'), 'utf8');
    const cmpSplitFixed = /0\.9/.test(cmpSrc);
    const f15Pass = cmpSplitFixed && !f15.overlap && !f15.inB;
    rec(15, 'בצלאל', 'מצב השוואה: חלוקה עליון/תחתון ב-638×608, ללא חפיפת תגית-חזרה ומחוץ לבניין', f15Pass ? 'PASS' : 'FAIL',
      `split0.9=${cmpSplitFixed} overlap=${f15.overlap} camInB=${f15.inB} closeTop=${f15.closeRect} badgeTop=${f15.badgeRect}`);

    // Finding 12: Big Eye sea view check
    await page.evaluate(() => { YZW.setMode('dev'); if (window.YZDev && YZDev.D) YZDev.D.dist = 3500; });
    await page.waitForTimeout(1000);
    const f12Frame = await sampleFrameStats(page);
    await page.screenshot({ path: path.join(shotsDir, 'retest17_f12_bigeye.jpg'), type: 'jpeg', quality: 60 });
    rec(12, 'Antigravity (PROPOSED)', 'קווים לבנים בים / גבול אריח חד ב"העין הגדולה"', 'DRAFT_PROPOSED',
      `dark=${f12Frame.darkPct}% uniform=${f12Frame.uniformPct}% colors=${f12Frame.colors} (טיוטת תיקון ב-PROPOSED/finding-12-sea-zfighting.md)`);

    // Finding 16: Globe drag label
    await page.evaluate(() => { if (window.YZGlobe) YZGlobe.enter(); else YZW.setMode('globe'); });
    await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats().on, null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(800);
    await page.mouse.move(319, 304); await page.mouse.down();
    await page.mouse.move(400, 280, { steps: 8 }); await page.mouse.up();
    await page.waitForTimeout(700);
    const f16 = await page.evaluate(() => {
      const labels = window.YZGlobe && YZGlobe.S && YZGlobe.S.labels ? YZGlobe.S.labels.map(s => s.visible) : [];
      return { israelVis: !!labels[0], labels };
    });
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(600);
    rec(16, 'Antigravity', 'גלובוס: תווית "ישראל" נשארת גלויה אחרי גרירה', f16.israelVis ? 'PASS' : 'OPEN_ON_BEZALEL',
      `israelVis=${f16.israelVis} (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix)`);

    // Findings 2, 3, 11: Spaceship mode
    await page.waitForFunction(() => (YZW.plugins().find(p => p.id === 'aviation') || {}).state === 'on', null, { timeout: 25000 }).catch(() => {});
    await page.evaluate(() => YZW.setMode('spaceship', true));
    await page.waitForFunction(() => YZW.mode() === 'spaceship', null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1000);

    // Finding 2: Jaffa Gate while in spaceship mode
    const f2 = await page.evaluate(async () => {
      const mode0 = YZW.mode();
      const notices = [];
      const origNotice = YZW.notice;
      YZW.notice = (m, k) => { notices.push(m); return origNotice(m, k); };
      const res = window.YZGates ? await YZGates.go('jaffa-gate') : { ok: false, why: 'no-YZGates' };
      YZW.notice = origNotice;
      return { mode0, res, notice: notices.join(' | ') };
    });
    const f2Pass = !!(f2.res && f2.res.why === 'nat-off' && /ארצי/.test(f2.notice));
    rec(2, 'בצלאל', 'שער יפו מתוך מצב חללית מגיב/מודיע (לא שותק)', f2Pass ? 'PASS' : 'FAIL',
      `mode=${f2.mode0} why=${f2.res && f2.res.why} notice="${f2.notice.slice(0, 55)}"`);

    // Finding 11: Spaceship brake S
    const sp0 = await page.evaluate(() => +(YZW.world.player.speed * 3.6).toFixed(1));
    await holdKey(page, 'KeyS', 3000);
    const sp1 = await page.evaluate(() => +(YZW.world.player.speed * 3.6).toFixed(1));
    rec(11, 'Antigravity', 'בלימה KeyS בחללית מאטה מהירות', (sp0 > 50 && sp1 < sp0 - 5) ? 'PASS' : 'OPEN_ON_BEZALEL',
      `${sp0} -> ${sp1} km/h (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix)`);

    // Finding 3: Spaceship at 5km altitude visibility
    await page.evaluate(() => { YZW.world.player.pos.y = 5000; });
    await page.waitForTimeout(1000);
    const f3Frame = await sampleFrameStats(page);
    await page.screenshot({ path: path.join(shotsDir, 'retest17_f3_spaceship5km.jpg'), type: 'jpeg', quality: 60 });
    rec(3, 'בצלאל (סבב 2)', 'נראות העולם בגובה 2–12 ק״מ בחללית', (f3Frame.ok && f3Frame.uniformPct < 85 && f3Frame.colors > 12) ? 'PASS' : 'DEFERRED',
      `alt=5000m uniform=${f3Frame.uniformPct}% dark=${f3Frame.darkPct}% colors=${f3Frame.colors}`);

    // Finding 17: Tree trunk click occlusion (check game.js)
    const gameSrc = fs.readFileSync(path.join(rootDir, 'world', 'js', 'game.js'), 'utf8');
    const f17Fixed = /yz:vegetation/.test(gameSrc) && /hit\.distance/.test(gameSrc);
    rec(17, 'Antigravity', 'הקשה על גזע עץ לא פותחת כרטיס בניין מאחוריו', f17Fixed ? 'PASS' : 'OPEN_ON_BEZALEL',
      `hasTreeOcclusion=${f17Fixed} (תוקן בענף ag/night-playtest, טרם מוזג ל-bezalel/playtest-fix)`);

    // Finding 7 & 8: Memory growth & Load time
    const endMem = await page.evaluate(() => ({
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      geoms: YZW.world.G27.renderer.info.memory.geometries,
      faults: (YZW.faults || []).length,
    }));
    const ratio = (startMem.heapMB && endMem.heapMB) ? +(endMem.heapMB / startMem.heapMB).toFixed(2) : null;
    rec(7, 'בצלאל (סבב 2)', 'צמיחת זיכרון וגאומטריות במעבר מצבים', (ratio != null && ratio < 1.5) ? 'PASS' : 'DEFERRED',
      `heap ${startMem.heapMB}MB -> ${endMem.heapMB}MB (${ratio}x) | geoms ${startMem.geoms} -> ${endMem.geoms} | faults=${endMem.faults}`);
    rec(8, 'בצלאל (סבב 2)', 'זמן טעינה התחלתי (< 20s)', loadSec < 20 ? 'PASS' : 'DEFERRED',
      `load=${loadSec}s (viewport 638x608, nat=0, SwiftShader)`);

    // Sort by finding number 1..17
    rows.sort((a, b) => a.num - b.num);
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const bezalelFixedIds = [1, 2, 4, 5, 9, 13, 14, 15];
    const bezalelPass = rows.filter(r => bezalelFixedIds.includes(r.num) && r.status === 'PASS').length;
    const md = [
      `# בדיקה חוזרת של 17 הממצאים מול ${label}`,
      '',
      `- **תאריך:** \`${ts} UTC\` · **שורש נבדק:** \`${rootDir}\` · **שגיאות קונסול/JS:** \`${errs.length}\` · **תקלות תוספים:** \`${endMem.faults}\``,
      `- **ציון תיקוני בצלאל (8 ממצאים: 1, 2, 4, 5, 9, 13, 14, 15):** **\`${bezalelPass}/8\` עברו**`,
      `- **הערה:** ממצאים \`10, 11, 16, 17\` תוקנו בענף \`ag/night-playtest\` (וטרם מוזגו ל-\`bezalel/playtest-fix\`), וממצאים \`3, 6, 7, 8\` רשומים אצל בצלאל לסבב 2.`,
      '',
      '| ממצא | אחראי | תיאור | סטטוס | פירוט ומדדים |',
      '|---:|---:|---:|---:|---:|',
      ...rows.map(r => `| ממצא ${r.num} | ${r.owner} | ${r.title} | ${r.status} | ${r.detail.replace(/\|/g, '/')} |`),
      '',
      errs.length ? `## שגיאות JS שנרשמו\n${errs.map(e => `- \`${e}\``).join('\n')}\n` : '## שגיאות JS\n- אפס שגיאות קונסול ותוספים לאורך כל הסבב.\n',
    ].join('\n');

    const outPath = path.join(__dirname, outName);
    fs.writeFileSync(outPath, md, 'utf8');
    console.log(`\nRETEST-17 SUMMARY (${label}): Betzalel 8 fixes = ${bezalelPass}/8 PASS | JS errs=${errs.length} | saved ${outPath}`);
    process.exitCode = bezalelPass === 8 && errs.length === 0 ? 0 : 1;
  } finally {
    await browser.close().catch(() => {});
    srv.server.close();
  }
})().catch(e => { console.error('RETEST-17 FATAL:', e); process.exit(2); });
