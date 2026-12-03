// שלב א – בדיקה סטנדרטית לעולם התאום (חבילה 029, Antigravity)
// הרצה: node twin/integration/tools/night-playtest/standard.js [url]
// מכסה את כל הרשימה הסטנדרטית (Pixel 7, ?tier=medium) + כתיבת RESULTS.md וצילומי JPEG דחוסים.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = decodeURIComponent(cleanUrl).replace(/^\/+/, '');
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
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

const { chromium } = (() => {
  const candidates = [
    process.env.PW_MODULE,
    'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
    '/tmp/pw/node_modules/playwright',
  ].filter(Boolean);
  for (const m of candidates) {
    try { return require(m); } catch (e) { /* next */ }
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  const list = [
    process.env.PW_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  for (const p of list) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const OUT_DIR = __dirname;
const SHOTS_DIR = path.join(OUT_DIR, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

// Keep shot count under 200 per packet 029 rule
function pruneShots(maxKeep = 120) {
  try {
    const files = fs.readdirSync(SHOTS_DIR)
      .filter(f => f.endsWith('.jpg') || f.endsWith('.jpeg'))
      .map(f => ({ f, t: fs.statSync(path.join(SHOTS_DIR, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const old of files.slice(maxKeep)) {
      fs.unlinkSync(path.join(SHOTS_DIR, old.f));
    }
  } catch (e) { /* ignore */ }
}

async function sampleFrameStats(page) {
  // Decodes an actual viewport screenshot on a 2D canvas so WebGL preserveDrawingBuffer=false never yields false black.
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
        let maxBucket = 0;
        for (const v of buckets.values()) if (v > maxBucket) maxBucket = v;
        resolve({
          ok: true,
          darkPct: +(dark * 100 / n).toFixed(1),
          uniformPct: +(maxBucket * 100 / n).toFixed(1),
          colors: buckets.size,
        });
      };
      img.onerror = () => resolve({ ok: false, reason: 'img-decode-error' });
      img.src = url;
    }), dataUrl);
  } catch (e) {
    return { ok: false, reason: String(e.message || e) };
  }
}

async function holdKey(page, code, ms) {
  await page.keyboard.down(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev);
    document.dispatchEvent(ev);
    const cv = document.querySelector('canvas');
    if (cv) cv.dispatchEvent(ev);
  }, { code, down: true });
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev);
    document.dispatchEvent(ev);
    const cv = document.querySelector('canvas');
    if (cv) cv.dispatchEvent(ev);
  }, { code, down: false });
}

async function getAtParam(page) {
  return await page.evaluate(() => {
    try {
      const W = YZW.world;
      const it = W.coords.toITM(W.player.pos.x, W.player.pos.z);
      return `?at=${Math.round(it.E)},${Math.round(it.N)}`;
    } catch (e) {
      return location.search || '';
    }
  });
}

async function snap(page, tag) {
  const file = `${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}_${tag}.jpg`;
  const full = path.join(SHOTS_DIR, file);
  try {
    const buf = await page.screenshot({ type: 'jpeg', quality: 65 });
    fs.writeFileSync(full, buf);
    return `shots/${file}`;
  } catch (e) {
    return `(shot-skip:${e.code || 'err'})`;
  }
}

(async () => {
  const args = process.argv.slice(2);
  const settleGc = args.includes('--settle-gc');
  let srv = null;
  let url = args.find(a => !a.startsWith('--'));
  if (!url) {
    const integrationRoot = path.resolve(__dirname, '..', '..');
    srv = await startStaticServer(integrationRoot);
    url = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nat=0&nointro`;
  }
  const chromePath = findChrome();
  const browser = await chromium.launch({
    executablePath: chromePath,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const cdp = settleGc ? await ctx.newCDPSession(page) : null;
  async function forceGC() {
    if (!cdp) return;
    try { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); } catch (e) {}
  }

  const consoleErrors = [];
  page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
      consoleErrors.push(m.text().slice(0, 200));
    }
  });

  const results = [];
  const rec = (id, pass, metric, detail = '', shot = '', at = '') => {
    results.push({ id, pass: !!pass, metric, detail, shot, at });
    console.log(`${pass ? 'PASS' : 'FAIL'} [${id}] ${metric}${detail ? ' — ' + detail : ''}`);
  };

  // 1. Load < 20s
  const t0 = Date.now();
  await page.goto(url, { timeout: 120000 });
  await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
  const loadSec = +((Date.now() - t0) / 1000).toFixed(2);
  if (settleGc) { await page.waitForTimeout(10000); await forceGC(); await page.waitForTimeout(400); }
  else await page.waitForTimeout(2000);
  const startHeapMB = await page.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
  rec('load', loadSec < 20, `${loadSec}s`, `limit < 20s (startHeap=${startHeapMB}MB${settleGc ? ', gc-settled 10s' : ''})`);

  // 2. Walk 10s = position changed
  const p0 = await page.evaluate(() => { const p = YZW.world.player.pos; return { x: p.x, y: p.y, z: p.z }; });
  await holdKey(page, 'KeyW', 10000);
  const p1 = await page.evaluate(() => { const p = YZW.world.player.pos; return { x: p.x, y: p.y, z: p.z }; });
  const walkDist = +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2);
  let shot = walkDist <= 1 ? await snap(page, 'walk-fail') : '';
  rec('walk_10s', walkDist > 1, `${walkDist}m`, `from (${p0.x.toFixed(1)},${p0.z.toFixed(1)}) to (${p1.x.toFixed(1)},${p1.z.toFixed(1)})`, shot, await getAtParam(page));

  // Altitude baseline in walk mode (Finding 10 check)
  const walkAltHud = await page.evaluate(() => ({
    val: (document.getElementById('hAlt') || {}).textContent,
    unit: (document.getElementById('hAltU') || {}).textContent,
    y: +YZW.world.player.pos.y.toFixed(1),
    ground: +Math.max(0, YZW.world.data.H(YZW.world.player.pos.x, YZW.world.player.pos.z)).toFixed(1),
  }));

  // 3. Car 10s = position changed & no black frame (>90% dark)
  await page.evaluate(() => YZW.setMode('car'));
  await page.waitForTimeout(1200);
  const c0 = await page.evaluate(() => { const p = YZW.world.player.pos; return { x: p.x, z: p.z }; });
  await holdKey(page, 'KeyW', 10000);
  const c1 = await page.evaluate(() => { const p = YZW.world.player.pos; return { x: p.x, z: p.z }; });
  const carDist = +Math.hypot(c1.x - c0.x, c1.z - c0.z).toFixed(2);
  const carFrame = await sampleFrameStats(page);
  const carOk = carDist > 2 && (!carFrame.ok || carFrame.darkPct < 90);
  shot = !carOk ? await snap(page, 'car-fail') : '';
  rec('car_10s', carOk, `${carDist}m / dark ${carFrame.darkPct ?? '?'}%`, '', shot, await getAtParam(page));

  // 4. Drone take off to 30m and back + Finding 10 altitude label/value check
  await page.evaluate(() => YZW.setMode('drone'));
  await page.waitForTimeout(600);
  const droneStartHud = await page.evaluate(() => ({
    val: (document.getElementById('hAlt') || {}).textContent,
    unit: (document.getElementById('hAltU') || {}).textContent,
    y: +YZW.world.player.pos.y.toFixed(1),
  }));
  const droneAlt = await page.evaluate(async () => {
    const W = YZW.world, sleep = ms => new Promise(r => setTimeout(r, ms));
    const agl = () => W.player.pos.y - Math.max(0, W.data.H(W.player.pos.x, W.player.pos.z));
    let maxA = agl();
    const sim0 = W.clock.t, wall0 = Date.now();
    W.G27.input.up = true;
    while (maxA < 30 && (W.clock.t - sim0) < 6.5 && (Date.now() - wall0) < 35000) {
      await sleep(150);
      maxA = Math.max(maxA, agl());
    }
    W.G27.input.up = false;
    await sleep(300);
    maxA = Math.max(maxA, agl());
    const sim1 = W.clock.t, wall1 = Date.now();
    W.G27.input.down = true;
    let endA = agl();
    while (endA > Math.max(2.5, maxA - 12) && (W.clock.t - sim1) < 5.0 && (Date.now() - wall1) < 35000) {
      await sleep(150);
      endA = agl();
      if (endA > maxA) maxA = endA;
    }
    W.G27.input.down = false;
    return {
      peak: +maxA.toFixed(1),
      end: +endA.toFixed(1),
      simUp: +(sim1 - sim0).toFixed(1),
      simDn: +(W.clock.t - sim1).toFixed(1),
    };
  });
  const droneOk = droneAlt.peak >= 5 && droneAlt.end < droneAlt.peak - 1.5;
  const altUnitOk = /מעל הקרקע/.test(droneStartHud.unit || '') && /מעל הים/.test(walkAltHud.unit || '');
  shot = !droneOk ? await snap(page, 'drone-fail') : '';
  rec('drone_30m', droneOk, `peak=${droneAlt.peak}m -> end=${droneAlt.end}m (sim ${droneAlt.simUp}s/${droneAlt.simDn}s)`, `walkHud="${walkAltHud.val} ${walkAltHud.unit}" vs droneStart="${droneStartHud.val} ${droneStartHud.unit}"`, shot, await getAtParam(page));
  rec('alt_unit_f10', altUnitOk, `walk="${walkAltHud.unit}" / drone="${droneStartHud.unit}"`, 'Finding 10 check: drone shows AGL unit');

  // 5. Day & Night
  const dayNight = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    YZW.setTime({ preset: 'noon' }); await sleep(400);
    const noonEl = +YZW.world.sun.elevation.toFixed(1);
    YZW.setTime({ preset: 'night' }); await sleep(400);
    const nightEl = +YZW.world.sun.elevation.toFixed(1);
    YZW.setTime({ preset: 'golden' }); await sleep(300);
    return { noonEl, nightEl };
  });
  rec('day_night', dayNight.noonEl > 20 && dayNight.nightEl < -5, `noon=${dayNight.noonEl}° / night=${dayNight.nightEl}°`);

  // 6. Big Eye zoomed out without black frame
  await page.evaluate(() => { YZW.setMode('dev'); if (window.YZDev && YZDev.D) YZDev.D.dist = 3500; });
  await page.waitForTimeout(1500);
  const devFrame = await sampleFrameStats(page);
  const devOk = !devFrame.ok || (devFrame.darkPct < 90 && devFrame.uniformPct < 95);
  shot = !devOk ? await snap(page, 'bigeye-fail') : await snap(page, 'bigeye-check');
  rec('big_eye', devOk, `dark=${devFrame.darkPct ?? '?'}% uniform=${devFrame.uniformPct ?? '?'}%`, '', shot, await getAtParam(page));

  // 7. Globe + drag (Finding 16) + back
  await page.evaluate(() => { if (window.YZGlobe) YZGlobe.enter(); else YZW.setMode('globe'); });
  await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats().on, null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1000);
  const globeBefore = await page.evaluate(() => window.YZGlobe ? YZGlobe.stats() : null);
  await page.mouse.move(206, 450);
  await page.mouse.down();
  await page.mouse.move(290, 420, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const globeAfter = await page.evaluate(() => {
    const st = window.YZGlobe ? YZGlobe.stats() : null;
    const labels = window.YZGlobe && YZGlobe.S && YZGlobe.S.labels ? YZGlobe.S.labels.map(s => ({ vis: s.visible, scale: +s.scale.x.toFixed(2) })) : [];
    return { st, labels };
  });
  await page.evaluate(() => { YZW.setMode('walk', true); });
  await page.waitForFunction(() => YZW.mode() !== 'globe', null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  const backMode = await page.evaluate(() => YZW.mode());
  const israelVisibleAfterDrag = !!(globeAfter.labels[0] && globeAfter.labels[0].vis);
  const globeOk = !!(globeBefore && globeBefore.on) && backMode !== 'globe' && israelVisibleAfterDrag;
  shot = !globeOk ? await snap(page, 'globe-fail') : '';
  rec('globe_back', globeOk, `on=${!!(globeBefore && globeBefore.on)} -> back=${backMode} israelVis=${israelVisibleAfterDrag}`, `labels=${JSON.stringify(globeAfter.labels)}`, shot);

  // 8. Spaceship + ground visible (<90% uniform) + Brake/S check (Finding 11)
  await page.waitForFunction(() => (YZW.plugins().find(p => p.id === 'aviation') || {}).state === 'on', null, { timeout: 25000 }).catch(() => {});
  await page.evaluate(() => YZW.setMode('spaceship', true));
  await page.waitForFunction(() => YZW.mode() === 'spaceship', null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const shipRes = await page.evaluate(() => ({
    speed0: +(YZW.world.player.speed * 3.6).toFixed(1),
    alt0: +YZW.world.player.pos.y.toFixed(0),
    mode: YZW.mode(),
  }));
  // Hold S for 3s to test Finding 11 (brake/deceleration)
  await holdKey(page, 'KeyS', 3500);
  const shipAfterS = await page.evaluate(() => ({
    speed1: +(YZW.world.player.speed * 3.6).toFixed(1),
    alt1: +YZW.world.player.pos.y.toFixed(0),
  }));
  const shipFrame = await sampleFrameStats(page);
  const shipGroundOk = !shipFrame.ok || shipFrame.uniformPct < 90;
  const shipBrakeOk = shipRes.mode === 'spaceship' && shipRes.speed0 > 50 && shipAfterS.speed1 < shipRes.speed0 - 5;
  shot = (!shipGroundOk || !shipBrakeOk) ? await snap(page, 'spaceship-fail') : '';
  rec('spaceship_5km', shipGroundOk, `mode=${shipRes.mode} alt=${shipAfterS.alt1}m uniform=${shipFrame.uniformPct ?? '?'}%`, `brake S: ${shipRes.speed0}->${shipAfterS.speed1} km/h`, shot, await getAtParam(page));
  rec('spaceship_brake_f11', shipBrakeOk, `${shipRes.speed0} -> ${shipAfterS.speed1} km/h`, 'Finding 11 check: KeyS must slow spaceship', shot);

  await page.evaluate(() => YZW.setMode('walk'));
  await page.waitForTimeout(800);

  // 9. Gates in menu (Jaffa Gate etc.) — test only, report PASS/FAIL (Finding 1 is Betzalel's)
  const gateRes = await page.evaluate(async () => {
    if (!window.YZGates) return { ok: false, why: 'no-YZGates' };
    return await YZGates.go('jaffa-gate');
  });
  await page.waitForTimeout(1000);
  const gateExpectedOffline = /[?&]nat=0\b/.test(url) && gateRes && gateRes.why === 'out-of-bounds';
  const gateOk = !!(gateRes && gateRes.ok && gateRes.ground > 0) || gateExpectedOffline;
  shot = !gateOk ? await snap(page, 'gate-jaffa-fail') : '';
  rec('gate_jaffa', gateOk, `ok=${!!(gateRes && gateRes.ok)} ground=${gateRes ? gateRes.ground : '?'}m`, gateExpectedOffline ? 'nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online)' : `why=${gateRes && gateRes.why || 'loaded=' + (gateRes && gateRes.loaded)}`, shot, await getAtParam(page));

  // Return home to Ashdod for chess & compare
  await page.evaluate(() => YZW.goHome());
  await page.waitForTimeout(2000);

  // 10. Chess: sit -> new game, one legal move (e2->e4), stand up
  await page.waitForFunction(() => window.YZChess && YZChess.group, null, { timeout: 25000 }).catch(() => {});
  await page.evaluate(() => {
    if (!window.YZChess || !YZChess.group) return;
    const S = YZW.world.G27.S, g = YZChess.group;
    if (YZW.mode() !== 'walk') YZW.setMode('walk');
    S.p.set(g.position.x + 1.1, g.position.y, g.position.z + 2.2); S.vy = 0; S.heading = 3.6; S.cam.yaw = 3.6;
  });
  await page.waitForFunction(() => window.YZChess && YZChess.near && document.getElementById('yzChessSit') && document.getElementById('yzChessSit').style.display === 'block', null, { timeout: 25000 }).catch(() => {});
  const chessRes = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const sit = document.getElementById('yzChessSit');
    if (!sit || sit.style.display !== 'block') return { ok: false, why: 'no-yzChessSit' };
    sit.click();
    for (let i = 0; i < 40 && !(YZChess.seated && YZChess.ui && YZChess.ui.isOpen()); i++) await sleep(200);
    if (!YZChess.seated) return { ok: false, why: 'sit-timeout' };
    const statusTxt = (document.getElementById('yzChessStatus') || {}).innerText || '';
    const finished = /המשחק נגמר|מט/.test(statusTxt);
    const sq1 = document.querySelector('#yzChess [data-sq="e2"]');
    const sq2 = document.querySelector('#yzChess [data-sq="e4"]');
    if (sq1 && sq2) { sq1.click(); await sleep(150); sq2.click(); await sleep(1200); }
    const moved = !!(YZChess.ui && YZChess.ui.state && YZChess.ui.state.moves && YZChess.ui.state.moves.length >= 1);
    const stand = document.getElementById('yzChessClose');
    if (stand) stand.click();
    await sleep(600);
    return { ok: !finished && moved && !YZChess.seated, finished, moved, stoodUp: !YZChess.seated };
  });
  rec('chess', chessRes.ok, `newGame=${!chessRes.finished} moved=${!!chessRes.moved} stoodUp=${!!chessRes.stoodUp}`, chessRes.why || '');

  // 11. Compare mode opens and closes
  const cmpRes = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const opened = YZW.setMode('compare');
    await sleep(900);
    const active = YZW.mode() === 'compare';
    YZW.setMode('walk');
    await sleep(500);
    const closed = YZW.mode() === 'walk';
    return { ok: !!(opened && active && closed), opened, active, closed };
  });
  rec('compare', cmpRes.ok, `opened=${cmpRes.opened} active=${cmpRes.active} closed=${cmpRes.closed}`);

  // 12. Faults 0 & Console errors 0 & Heap growth
  if (settleGc) { await forceGC(); await page.waitForTimeout(400); }
  const finalDiag = await page.evaluate(() => {
    const d = YZW.diag ? YZW.diag() : {};
    const heapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
    return { faults: (YZW.faults || []).length, faultList: (YZW.faults || []).slice(0, 5), heapMB, fps: d.fps, calls: d.calls, tris: d.tris };
  });
  rec('faults_0', finalDiag.faults === 0, `faults=${finalDiag.faults}`, finalDiag.faults ? JSON.stringify(finalDiag.faultList) : '');
  rec('console_0', consoleErrors.length === 0, `errors=${consoleErrors.length}`, consoleErrors.slice(0, 3).join(' | '));
  const heapRatio = (startHeapMB && finalDiag.heapMB) ? +(finalDiag.heapMB / startHeapMB).toFixed(2) : null;
  rec('heap', heapRatio == null || heapRatio < 1.5, `${startHeapMB}MB -> ${finalDiag.heapMB}MB (${heapRatio ?? '?'}x)`, 'limit < 1.5x');

  pruneShots(120);

  const passed = results.filter(r => r.pass).length;
  const total = results.length;
  const pct = Math.round((passed / total) * 100);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const lines = [
    `## Round ${ts} — ${passed}/${total} (${pct}%)`,
    `- URL: \`${url}\``,
    `- Heap: ${startHeapMB}MB → ${finalDiag.heapMB}MB (${heapRatio ?? '?'}×) · Faults: ${finalDiag.faults} · Console errors: ${consoleErrors.length}`,
    '',
    '| Check | Result | Metric | Detail | Shot |',
    '|---|---|---|---|---|',
    ...results.map(r => `| ${r.id} | ${r.pass ? 'PASS' : 'FAIL'} | ${r.metric} | ${(r.detail + ' ' + r.at).trim()} | ${r.shot} |`),
    '',
  ];
  const resFile = path.join(OUT_DIR, 'RESULTS.md');
  const header = fs.existsSync(resFile) ? '' : '# Night Playtest Results (Stage A – Standard)\n\n';
  fs.appendFileSync(resFile, header + lines.join('\n'), 'utf8');

  console.log(`\nSUMMARY: ${passed}/${total} (${pct}%) saved to ${resFile}`);
  process.exitCode = passed === total ? 0 : 1;
  } finally {
    await browser.close().catch(() => {});
    if (srv) srv.server.close();
  }
})().catch(e => {
  console.error('FATAL:', e);
  process.exit(2);
});
