// Live re-test of all 17 items from playtest-2026-12-02.md against raw.githack.com twin-world
// Ensures raw.githack.com CDN cache matches GitHub twin-world HEAD before testing.
// Usage: node twin/integration/tools/night-playtest/retest-17-live.js
'use strict';

const fs = require('fs');
const path = require('path');

const GH_BASE = 'https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/integration/world/';
const RK_BASE = 'https://raw.githack.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/integration/world/';
const LIVE_URL = RK_BASE + 'index.html';
const SHOTS_DIR = path.join(__dirname, 'shots', 'retest17-live');
const JSON_OUT = path.join(__dirname, 'RETEST_17_LIVE_DATA.json');

const KEY_FILES = [
  'index.html',
  'host/host.js',
  'js/world.js',
  'js/game.js',
  'js/comparepose.js',
  'mods/chess/ui.js',
  'mods/chess/mentor.js',
  'adapters/69-gates.js',
  'adapters/10-physics.js',
  'adapters/55-aviation.js',
  'adapters/67-globe.js',
  'adapters/63-hud-clean.js',
  'adapters/01-version-hud.js',
];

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

async function ensureCacheParity() {
  let lastStatus = [];
  for (let attempt = 1; attempt <= 4; attempt++) {
    lastStatus = await Promise.all(KEY_FILES.map(async p => {
      const [a, b] = await Promise.all([fetch(GH_BASE + p), fetch(RK_BASE + p)]);
      const [ta, tb] = await Promise.all([a.text(), b.text()]);
      return {
        file: p,
        ghLen: ta.length,
        rkLen: tb.length,
        match: a.status === 200 && b.status === 200 && ta === tb,
        age: b.headers.get('age'),
        cf: b.headers.get('cf-cache-status'),
      };
    }));
    const mism = lastStatus.filter(x => !x.match);
    console.log(`Cache parity attempt ${attempt}: ${lastStatus.length - mism.length}/${lastStatus.length} matched` +
      (mism.length ? ' | mismatched: ' + mism.map(m => `${m.file}(gh=${m.ghLen},rk=${m.rkLen},cf=${m.cf})`).join(', ') : ''));
    if (mism.length === 0) break;
    await new Promise(r => setTimeout(r, 6000));
  }
  return lastStatus;
}

async function sampleFrameStats(page, savePath) {
  try {
    const buf = await page.screenshot({ type: 'jpeg', quality: 65 });
    if (savePath) fs.writeFileSync(savePath, buf);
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

async function takeShot(page, filename) {
  const full = path.join(SHOTS_DIR, filename);
  await page.screenshot({ path: full, type: 'jpeg', quality: 65 });
  return full;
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

async function openLivePage(page, url) {
  await page.goto(url, { timeout: 120000, waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const noticeBtn = await page.$('button.url-action-button');
  const tStart = Date.now();
  if (noticeBtn) {
    await Promise.all([
      page.waitForNavigation({ timeout: 120000, waitUntil: 'domcontentloaded' }).catch(() => {}),
      noticeBtn.click(),
    ]);
  }
  await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
  return +((Date.now() - tStart) / 1000).toFixed(2);
}

async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  // 1. Check GitHub twin-world HEAD
  let ghHead = 'unknown';
  try {
    const r = await fetch('https://api.github.com/repos/ArielSivkov/codesandbox-template-nuxt/commits/twin-world');
    const j = await r.json();
    ghHead = (j.sha || '').slice(0, 8) + ' (' + (j.commit && j.commit.committer ? j.commit.committer.date : '') + ')';
  } catch (e) { /* ignore */ }
  console.log('GitHub twin-world HEAD:', ghHead);

  // 2. Ensure raw.githack.com CDN cache matches GitHub twin-world HEAD
  const cacheParity = await ensureCacheParity();

  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const results = {};
  const consoleErrs = [];
  const pageErrs = [];

  try {
    // Main test context (638x608 — exact viewport from playtest-2026-12-02.md)
    const ctx = await browser.newContext({ viewport: { width: 638, height: 608 }, hasTouch: true, isMobile: false });
    await ctx.addInitScript(() => {
      if (!sessionStorage.getItem('retest17_live_seeded')) {
        sessionStorage.setItem('retest17_live_seeded', '1');
        // Seed finished checkmate game (Fool's mate) for Finding 5
        localStorage.setItem('yzw.lab-chess-station.game', JSON.stringify({
          moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], level: 2, color: 0, records: [], over: '',
        }));
      }
    });

    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrs.push(String(e.message || e).slice(0, 200)));
    page.on('console', m => {
      if (m.type() === 'error') consoleErrs.push(m.text().slice(0, 200));
    });

    // === FINDING 8: Load time ===
    console.log('--- Testing #8 (Load time) ---');
    const load1Sec = await openLivePage(page, LIVE_URL + '?auto&nointro');
    await page.waitForTimeout(2500);

    const versionOnScreen = await page.evaluate(() => {
      const el = document.getElementById('yzw-version-badge');
      return el ? el.textContent.trim() : 'not-found';
    });
    const diagStart = await page.evaluate(() => ({
      diag: window.YZW && YZW.diag ? YZW.diag() : null,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      geoms: YZW.world.G27.renderer.info.memory.geometries,
      fps: +YZW.world.stats.fps.toFixed(1),
      calls: YZW.world.stats.calls,
      tris: YZW.world.stats.tris,
      faults: (YZW.faults || []).map(f => ({ where: f.where || f.id, msg: String(f.err || f.msg || f).slice(0, 120) })),
      url: location.href,
    }));
    const shot08 = await takeShot(page, 'shot_08_load_start.jpg');

    let load2Sec = null;
    {
      const p2 = await ctx.newPage();
      load2Sec = await openLivePage(p2, LIVE_URL + '?auto&nointro');
      await p2.close();
    }
    results[8] = { load1Sec, load2Sec, versionOnScreen, diagStart, shot: shot08 };
    console.log('#8:', JSON.stringify({ load1Sec, load2Sec, versionOnScreen, heapMB: diagStart.heapMB, geoms: diagStart.geoms, faults: diagStart.faults.length }));

    // === FINDING 13: Third ticker line (קַו) at top right cut off ===
    console.log('--- Testing #13 (Ticker line cut-off) ---');
    const f13 = await page.evaluate(() => {
      const hp = document.getElementById('yzHUDp');
      if (!hp) return { ok: false, err: 'no #yzHUDp' };
      const existing = Array.from(hp.children).map(c => ({
        txt: (c.textContent || '').trim().slice(0, 60),
        ch: c.clientHeight, sh: c.scrollHeight,
        cw: c.clientWidth, sw: c.scrollWidth,
        ovY: getComputedStyle(c).overflowY,
        clipped: c.scrollHeight > c.clientHeight + 1,
      }));
      const d = document.createElement('div');
      d.className = 'c';
      d.textContent = '📏 קַו: פעיל · ופתחתי עבורכם שורה שלישית ארוכה לבדיקה';
      hp.appendChild(d);
      const synth = { ch: d.clientHeight, sh: d.scrollHeight, clipped: d.scrollHeight > d.clientHeight + 1 };
      return {
        ok: existing.every(r => !r.clipped) && !synth.clipped,
        hpRect: hp.getBoundingClientRect().toJSON(),
        existing,
        synth,
      };
    });
    const shot13 = await takeShot(page, 'shot_13_ticker_hud.jpg');
    await page.evaluate(() => {
      const hp = document.getElementById('yzHUDp');
      if (hp && hp.lastElementChild && /בדיקה/.test(hp.lastElementChild.textContent)) hp.lastElementChild.remove();
    });
    results[13] = { ...f13, shot: shot13 };
    console.log('#13:', JSON.stringify({ ok: f13.ok, synth: f13.synth, existing: f13.existing.map(e => ({ ch: e.ch, sh: e.sh, clipped: e.clipped })) }));

    // === FINDING 1: Jaffa Gate (on foot, default live URL, starting from ?at=164772,639773) ===
    console.log('--- Testing #1 (Jaffa Gate on foot) ---');
    await page.evaluate(async () => {
      if (YZW.placeAt) YZW.placeAt(164772, 639773);
      await new Promise(r => setTimeout(r, 800));
    });
    const f1 = await page.evaluate(async () => {
      const W = YZW.world, S = W.G27.S;
      const before = { E: +(S.p.x + W.G27.W.OX).toFixed(1), N: +(W.G27.W.OY - S.p.z).toFixed(1), y: +S.p.y.toFixed(1) };
      const notices = [];
      const origNotice = YZW.notice;
      YZW.notice = (m, k) => { notices.push(String(m)); return origNotice(m, k); };
      const res = window.YZGates ? await YZGates.go('jaffa-gate') : { ok: false, why: 'no-YZGates' };
      YZW.notice = origNotice;
      await new Promise(r => setTimeout(r, 2000));
      const after = { E: +(S.p.x + W.G27.W.OX).toFixed(1), N: +(W.G27.W.OY - S.p.z).toFixed(1), y: +S.p.y.toFixed(1) };
      const ground = +W.data.H(S.p.x, S.p.z).toFixed(1);
      const nearBlds = W.data.near ? W.data.near(S.p.x, S.p.z, 200).length : -1;
      const altHud = ((document.getElementById('hAlt') || {}).textContent || '') + ' ' + ((document.getElementById('hAltU') || {}).textContent || '');
      return { before, after, res, notices, ground, nearBlds, altHud: altHud.trim() };
    });
    const shot01 = await takeShot(page, 'shot_01_jaffa_gate.jpg');
    results[1] = { ...f1, shot: shot01 };
    console.log('#1:', JSON.stringify({ ok: f1.res && f1.res.ok, ground: f1.ground, nearBlds: f1.nearBlds, altHud: f1.altHud, notices: f1.notices }));

    // Return home for local Ashdod tests
    await page.evaluate(() => { YZW.setMode('walk'); if (YZW.goHome) YZW.goHome(); });
    await page.waitForTimeout(2000);

    // === FINDING 9: Car spawn off the road (exact sandy lot ?at=164740,634115) ===
    console.log('--- Testing #9 (Car spawn off-road -> nearest road) ---');
    const f9 = await page.evaluate(async () => {
      const W = YZW.world, S = W.G27.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
      // Use exact sandy lot coordinate 164740, 634115 (or nearest verified off-road lot if that's outside loaded bounds)
      let tx = 164740 - W.G27.W.OX, tz = W.G27.W.OY - 634115;
      if (D.onRoad(tx, tz) || D.W.isSea(tx, tz)) {
        const x0 = S.p.x, z0 = S.p.z;
        for (let r = 20; r < 260; r += 8) {
          let found = false;
          for (let a = 0; a < 24; a++) {
            const x = x0 + Math.sin(a / 24 * 6.283) * r, z = z0 + Math.cos(a / 24 * 6.283) * r;
            if (!D.onRoad(x, z) && !D.buildingAt(x, z, 3) && D.W.roadClear(x, z, 12) && !D.W.isSea(x, z)) { tx = x; tz = z; found = true; break; }
          }
          if (found) break;
        }
      }
      YZW.setMode('walk'); await sleep(300);
      Object.assign(S.car, { x: tx + 500, z: tz + 500 });
      S.p.set(tx, Math.max(D.H(tx, tz), 0), tz); S.vy = 0;
      await sleep(400);
      const startOnRoad = !!D.onRoad(tx, tz);
      YZW.setMode('car'); await sleep(800);
      const carOnRoad = !!D.onRoad(S.car.x, S.car.z);
      const movedToRoad = +Math.hypot(S.car.x - tx, S.car.z - tz).toFixed(1);
      return { startOnRoad, carOnRoad, movedToRoad, startAt: [+tx.toFixed(1), +tz.toFixed(1)], carPos: [+S.car.x.toFixed(1), +S.car.z.toFixed(1)] };
    });
    const shot09 = await takeShot(page, 'shot_09_car_spawn_road.jpg');
    results[9] = { ...f9, shot: shot09 };
    console.log('#9:', JSON.stringify(f9));

    // === FINDING 6: Car FPS & quality toast ===
    console.log('--- Testing #6 (Car FPS & quality toast) ---');
    await page.evaluate(() => {
      window._retestNotices = [];
      const o = YZW.notice;
      window._origNotice6 = o;
      YZW.notice = (m, k) => { window._retestNotices.push(String(m)); return o(m, k); };
    });
    await holdKey(page, 'KeyW', 4000);
    const f6 = await page.evaluate(() => {
      if (window._origNotice6) { YZW.notice = window._origNotice6; delete window._origNotice6; }
      return {
        walkFpsStart: null,
        carFps: +YZW.world.stats.fps.toFixed(1),
        calls: YZW.world.stats.calls,
        tris: YZW.world.stats.tris,
        speedKmh: +(YZW.world.player.speed * 3.6).toFixed(1),
        notices: window._retestNotices || [],
        qualityToast: (window._retestNotices || []).some(n => /איכות/.test(n)),
      };
    });
    f6.walkFpsStart = diagStart.fps;
    const shot06 = await takeShot(page, 'shot_06_car_fps.jpg');
    results[6] = { ...f6, shot: shot06 };
    console.log('#6:', JSON.stringify(f6));

    // === FINDING 4: Camera into buildings (car wall + drone wall) ===
    console.log('--- Testing #4 (Camera into buildings: car + drone) ---');
    const f4Car = await page.evaluate(async () => {
      const W = YZW.world, G = W.G27, S = G.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('car'); await sleep(400);
      let best = null, bd = 1e9;
      for (const bl of D.near(S.car.x, S.car.z, 150)) {
        if (bl.top - bl.base < 6) continue;
        const e = D.edgeDist(bl, S.car.x, S.car.z);
        if (e.d < bd) { bd = e.d; best = bl; }
      }
      if (!best) return { hasCamClip: typeof G.W.camClip === 'function', err: 'no-bld' };
      const sx = best.cx + 40, sz = best.cz, e = D.edgeDist(best, sx, sz);
      let nx = sx - e.px, nz = sz - e.pz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const face = Math.atan2(-nx, -nz);
      const x = e.px + nx * 1.6, z = e.pz + nz * 1.6, gy = Math.max(D.H(x, z), 0);
      Object.assign(S.car, { x, z, y: gy, h: face, v: 15.5 });
      S.cam.yaw = face; S.heading = face; S.cam.lastDrag = -1e9;
      await sleep(800);
      const c = W.camera.position;
      const bb = D.buildingAt(c.x, c.z, 0.1);
      const inB = !!(bb && c.y < bb.top - 0.05 && c.y > bb.base);
      return { hasCamClip: typeof G.W.camClip === 'function', inB, bldId: best.id };
    });
    const shot04Car = path.join(SHOTS_DIR, 'shot_04_car_wall.jpg');
    const f4CarFrame = await sampleFrameStats(page, shot04Car);

    // Switch to walk at elevated ground (home, ~30m ASL) -> then drone for Finding 10
    await page.evaluate(() => { YZW.setMode('walk'); if (YZW.goHome) YZW.goHome(); });
    await page.waitForTimeout(1000);
    const f10Walk = await page.evaluate(() => ({
      val: (document.getElementById('hAlt') || {}).textContent || '',
      unit: (document.getElementById('hAltU') || {}).textContent || '',
      ground: +YZW.world.data.H(YZW.world.G27.S.p.x, YZW.world.G27.S.p.z).toFixed(1),
    }));
    await page.evaluate(() => { YZW.setMode('drone'); });
    await page.waitForTimeout(300);
    const f10DroneImmediate = await page.evaluate(() => ({
      val: (document.getElementById('hAlt') || {}).textContent || '',
      unit: (document.getElementById('hAltU') || {}).textContent || '',
    }));
    await page.waitForTimeout(1000);
    const f10DroneAfter1s = await page.evaluate(() => ({
      val: (document.getElementById('hAlt') || {}).textContent || '',
      unit: (document.getElementById('hAltU') || {}).textContent || '',
    }));
    const shot10 = await takeShot(page, 'shot_10_alt_consistency.jpg');
    results[10] = { f10Walk, f10DroneImmediate, f10DroneAfter1s, shot: shot10 };
    console.log('#10:', JSON.stringify({ f10Walk, f10DroneImmediate, f10DroneAfter1s }));

    const f4Drone = await page.evaluate(async () => {
      const W = YZW.world, G = W.G27, S = G.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
      let best = null, bd = 1e9;
      for (const bl of D.near(S.p.x, S.p.z, 150)) {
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
      YZW.setMode('drone'); await sleep(800);
      const c = W.camera.position;
      const bb = D.buildingAt(c.x, c.z, 0.1);
      const inB = !!(bb && c.y < bb.top - 0.05 && c.y > bb.base);
      return { inB, bldId: best.id };
    });
    const shot04Drone = path.join(SHOTS_DIR, 'shot_04_drone_wall.jpg');
    const f4DroneFrame = await sampleFrameStats(page, shot04Drone);
    results[4] = { f4Car, f4CarFrame, f4Drone, f4DroneFrame, shotCar: shot04Car, shotDrone: shot04Drone };
    console.log('#4:', JSON.stringify({ f4Car, f4CarDark: f4CarFrame.darkPct, f4Drone, f4DroneDark: f4DroneFrame.darkPct }));

    // === FINDING 5 & 14: Chess finished game -> fresh game + resume prompt + mentor typo ===
    console.log('--- Testing #5 & #14 (Chess & Mentor) ---');
    await page.evaluate(() => { YZW.setMode('walk'); if (YZW.goHome) YZW.goHome(); });
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => window.YZChess && YZChess.group, null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => {
      if (!window.YZChess || !YZChess.group) return;
      const S = YZW.world.G27.S, g = YZChess.group;
      S.p.set(g.position.x + 1.1, g.position.y, g.position.z + 2.2); S.vy = 0; S.heading = 3.6; S.cam.yaw = 3.6;
    });
    await page.waitForFunction(() => window.YZChess && YZChess.near && document.getElementById('yzChessSit') && document.getElementById('yzChessSit').style.display === 'block', null, { timeout: 30000 }).catch(() => {});

    let f5 = { ok: false };
    let shot05 = null;
    let shot14 = null;
    const sitVisible = await page.evaluate(() => {
      const sit = document.getElementById('yzChessSit');
      return !!(sit && sit.style.display === 'block');
    });
    if (sitVisible) {
      await page.evaluate(() => document.getElementById('yzChessSit').click());
      await page.waitForFunction(() => window.YZChess && YZChess.seated && YZChess.ui && YZChess.ui.isOpen(), null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(500);
      const initialChess = await page.evaluate(() => ({
        status: (document.getElementById('yzChessStatus') || {}).textContent || '',
        movesLen: YZChess.ui ? YZChess.ui.state.moves.length : -1,
        level: YZChess.ui ? YZChess.ui.state.level : -1,
        mentorIntro: (document.getElementById('yzChessMentor') || document.querySelector('#yzChess .mentor') || {}).textContent || '',
      }));
      shot05 = await takeShot(page, 'shot_05_chess_sit.jpg');

      // Play 1.e4 and wait for engine reply + mentor text
      await page.evaluate(() => { YZChess.ui.tap('e2'); YZChess.ui.tap('e4'); });
      await page.waitForFunction(() => YZChess.ui.state.moves.length >= 2 && !YZChess.ui.view.thinking, null, { timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(500);
      const afterMove = await page.evaluate(() => ({
        moves: YZChess.ui.state.moves.slice(),
        mentorTxt: (document.getElementById('yzChessMentor') || document.querySelector('#yzChess .mentor') || {}).textContent || '',
      }));
      shot14 = await takeShot(page, 'shot_14_chess_mentor.jpg');

      // Stand up and sit again to verify continue/new prompt
      await page.evaluate(() => document.getElementById('yzChessClose').click());
      await page.waitForFunction(() => !YZChess.seated, null, { timeout: 10000 }).catch(() => {});
      await page.waitForFunction(() => document.getElementById('yzChessSit') && document.getElementById('yzChessSit').style.display === 'block', null, { timeout: 10000 }).catch(() => {});
      await page.evaluate(() => document.getElementById('yzChessSit').click());
      await page.waitForFunction(() => YZChess.seated && YZChess.ui && YZChess.ui.isOpen(), null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(400);
      const hasResumeBtns = await page.evaluate(() => ({
        cont: !!document.getElementById('yzChessContinue'),
        fresh: !!document.getElementById('yzChessFresh'),
      }));
      await page.evaluate(() => document.getElementById('yzChessClose').click());
      await page.waitForTimeout(500);

      f5 = {
        freshAfterMate: !/נגמר|מט/.test(initialChess.status) && initialChess.movesLen === 0,
        initialChess,
        afterMove,
        hasResumeBtns,
      };
    } else {
      shot05 = await takeShot(page, 'shot_05_chess_sit.jpg');
      shot14 = shot05;
      f5 = { err: 'sit-btn-not-visible' };
    }
    const uiHasLamaMa = /למה\s+מה/.test((f5.initialChess && f5.initialChess.mentorIntro) || '');
    results[5] = { ...f5, shot: shot05 };
    results[14] = {
      uiHasLamaMa,
      mentorIntro: f5.initialChess ? f5.initialChess.mentorIntro.slice(0, 160) : '',
      mentorAfter1e4: f5.afterMove ? f5.afterMove.mentorTxt.slice(0, 200) : '',
      moves: f5.afterMove ? f5.afterMove.moves : [],
      shot: shot14,
    };
    console.log('#5:', JSON.stringify({ freshAfterMate: f5.freshAfterMate, hasResumeBtns: f5.hasResumeBtns, status: f5.initialChess && f5.initialChess.status }));
    console.log('#14:', JSON.stringify({ uiHasLamaMa, mentorIntro: results[14].mentorIntro.slice(0, 80), mentorAfter1e4: results[14].mentorAfter1e4.slice(0, 90) }));

    // === FINDING 15: Comparison mode ===
    console.log('--- Testing #15 (Comparison mode) ---');
    const f15 = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('compare'); await sleep(1200);
      const closeBtn = Array.from(document.querySelectorAll('button')).find(b => /חזרה|✕/.test(b.textContent || '') && b.offsetParent !== null);
      const badge = Array.from(document.querySelectorAll('div,span')).find(e => /לא חסר|חסר|נסרק/.test(e.textContent || '') && e.offsetParent !== null && e.getBoundingClientRect().width > 0);
      const closeRect = closeBtn ? closeBtn.getBoundingClientRect().toJSON() : null;
      const badgeRect = badge ? badge.getBoundingClientRect().toJSON() : null;
      const overlap = (closeRect && badgeRect) ? !(closeRect.right < badgeRect.left || badgeRect.right < closeRect.left || closeRect.bottom < badgeRect.top || badgeRect.bottom < closeRect.top) : false;
      const cmpEl = document.getElementById('yzCompare') || document.querySelector('[id*="cmp" i], [class*="cmp" i]');
      const flexDir = cmpEl ? getComputedStyle(cmpEl).flexDirection : null;
      const cam = YZW.world.G27.camera.position;
      const bb = YZW.world.data.buildingAt(cam.x, cam.z, 0);
      const camInB = !!(bb && cam.y < bb.top && cam.y > bb.base);
      return { overlap, closeRect, badgeRect, flexDir, camInB };
    });
    const shot15 = await takeShot(page, 'shot_15_compare_mode.jpg');
    await page.evaluate(() => YZW.setMode('walk'));
    await page.waitForTimeout(500);
    results[15] = { ...f15, shot: shot15 };
    console.log('#15:', JSON.stringify({ overlap: f15.overlap, camInB: f15.camInB, flexDir: f15.flexDir }));

    // === FINDING 17: Tree trunk click occlusion ===
    console.log('--- Testing #17 (Tree trunk click vs building card) ---');
    let gameHasTreeOcc = null;
    try {
      const gr = await fetch(RK_BASE + 'js/game.js');
      const gt = await gr.text();
      gameHasTreeOcc = /yz:vegetation/.test(gt) && /hit\.distance/.test(gt);
    } catch (e) { /* ignore */ }
    const f17Live = await page.evaluate(async () => {
      const W = YZW.world, G = W.G27, S = G.S, D = W.data;
      let treePts = 0;
      G.scene.traverse(o => {
        if (o.isMesh && (o.userData && o.userData.yz === 'vegetation' || /tree|flora|trunk/i.test(o.name || ''))) treePts++;
      });
      return { treeMeshCount: treePts };
    });
    const shot17 = await takeShot(page, 'shot_17_tree_click.jpg');
    results[17] = { gameHasTreeOcc, ...f17Live, shot: shot17 };
    console.log('#17:', JSON.stringify({ gameHasTreeOcc, treeMeshCount: f17Live.treeMeshCount }));

    // === FINDING 12: Big Eye sea view ===
    console.log('--- Testing #12 (Big Eye sea lines & tile edge) ---');
    await page.evaluate(() => {
      YZW.setMode('dev');
      if (window.YZDev && YZDev.D) { YZDev.D.dist = 3500; }
    });
    await page.waitForTimeout(1500);
    const shot12 = path.join(SHOTS_DIR, 'shot_12_big_eye_sea.jpg');
    const f12Frame = await sampleFrameStats(page, shot12);
    results[12] = { f12Frame, shot: shot12 };
    console.log('#12:', JSON.stringify(f12Frame));

    // === FINDING 16: Globe drag -> Israel label & bright vertical arc ===
    console.log('--- Testing #16 (Globe drag label & vertical arc) ---');
    await page.evaluate(() => { if (window.YZGlobe) YZGlobe.enter(); else YZW.setMode('globe'); });
    await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats && YZGlobe.stats().on, null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1000);
    const f16Before = await page.evaluate(() => {
      const labels = window.YZGlobe && YZGlobe.S && YZGlobe.S.labels ? YZGlobe.S.labels.map(s => s.visible) : [];
      return { israelVis: !!labels[0], totalLabels: labels.length };
    });
    await page.mouse.move(319, 304); await page.mouse.down();
    await page.mouse.move(430, 260, { steps: 10 }); await page.mouse.up();
    await page.waitForTimeout(900);
    const f16After = await page.evaluate(() => {
      const labels = window.YZGlobe && YZGlobe.S && YZGlobe.S.labels ? YZGlobe.S.labels.map(s => s.visible) : [];
      return { israelVis: !!labels[0], labels };
    });
    const shot16 = await takeShot(page, 'shot_16_globe_drag.jpg');
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(800);
    results[16] = { f16Before, f16After, shot: shot16 };
    console.log('#16:', JSON.stringify({ before: f16Before.israelVis, after: f16After.israelVis }));

    // === FINDINGS 2, 3, 11: Spaceship mode ===
    console.log('--- Testing #2, #3, #11 (Spaceship mode) ---');
    await page.waitForFunction(() => (YZW.plugins().find(p => p.id === 'aviation') || {}).state === 'on', null, { timeout: 25000 }).catch(() => {});
    await page.evaluate(() => YZW.setMode('spaceship', true));
    await page.waitForFunction(() => YZW.mode() === 'spaceship', null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);

    // Finding 11: Brake / S + ArrowDown in spaceship
    const spBefore = await page.evaluate(() => +(YZW.world.player.speed * 3.6).toFixed(1));
    await holdKey(page, 'KeyS', 3000);
    const spAfterS = await page.evaluate(() => +(YZW.world.player.speed * 3.6).toFixed(1));
    await holdKey(page, 'ArrowDown', 3000);
    const spAfterDown = await page.evaluate(() => +(YZW.world.player.speed * 3.6).toFixed(1));
    const shot11 = await takeShot(page, 'shot_11_spaceship_brake.jpg');
    results[11] = { spBefore, spAfterS, spAfterDown, shot: shot11 };
    console.log('#11:', JSON.stringify({ spBefore, spAfterS, spAfterDown }));

    // Finding 3: Climb to high altitude (drag virtual joystick down to pitch UP + hold Space for throttle)
    await page.keyboard.down('Space');
    const joyRect = await page.evaluate(() => {
      const el = document.querySelector('#joy, #jbase, .joy, [id*="joy" i]');
      return el ? el.getBoundingClientRect().toJSON() : null;
    });
    if (joyRect) {
      const cx = joyRect.left + joyRect.width / 2, cy = joyRect.top + joyRect.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx, cy + Math.min(45, joyRect.height * 0.45), { steps: 5 });
      await page.waitForTimeout(6000);
      await page.mouse.up();
    } else {
      await page.waitForTimeout(4000);
    }
    await page.keyboard.up('Space');
    await page.waitForTimeout(800);
    const f3Diag = await page.evaluate(() => ({
      alt: +YZW.world.player.pos.y.toFixed(1),
      altHud: ((document.getElementById('hAlt') || {}).textContent || '') + ' ' + ((document.getElementById('hAltU') || {}).textContent || ''),
      diag: YZW.diag ? YZW.diag() : null,
      calls: YZW.world.stats.calls,
      tris: YZW.world.stats.tris,
    }));
    const shot03 = path.join(SHOTS_DIR, 'shot_03_spaceship_altitude.jpg');
    const f3Frame = await sampleFrameStats(page, shot03);
    results[3] = { ...f3Diag, f3Frame, shot: shot03 };
    console.log('#3:', JSON.stringify({ alt: f3Diag.alt, altHud: f3Diag.altHud.trim(), uniform: f3Frame.uniformPct, dark: f3Frame.darkPct, colors: f3Frame.colors }));

    // Finding 2: Jaffa Gate while in spaceship mode
    const f2 = await page.evaluate(async () => {
      const mode0 = YZW.mode();
      const alt0 = +YZW.world.player.pos.y.toFixed(1);
      const url0 = location.href;
      const notices = [];
      const origNotice = YZW.notice;
      YZW.notice = (m, k) => { notices.push(String(m)); return origNotice(m, k); };
      const res = window.YZGates ? await YZGates.go('jaffa-gate') : { ok: false, why: 'no-YZGates' };
      YZW.notice = origNotice;
      await new Promise(r => setTimeout(r, 1500));
      return {
        mode0, mode1: YZW.mode(), alt0,
        urlChanged: location.href !== url0,
        res, notices,
      };
    });
    const shot02 = await takeShot(page, 'shot_02_spaceship_jaffa_gate.jpg');
    results[2] = { ...f2, shot: shot02 };
    console.log('#2:', JSON.stringify({ mode0: f2.mode0, mode1: f2.mode1, alt0: f2.alt0, urlChanged: f2.urlChanged, ok: f2.res && f2.res.ok, notices: f2.notices }));

    // === FINDING 7: Memory & geometries after full cycle ===
    console.log('--- Testing #7 (Memory & geometries growth) ---');
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(2000);
    const diagEnd = await page.evaluate(() => ({
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      geoms: YZW.world.G27.renderer.info.memory.geometries,
      faults: (YZW.faults || []).map(f => ({ where: f.where || f.id, msg: String(f.err || f.msg || f).slice(0, 150) })),
      fps: +YZW.world.stats.fps.toFixed(1),
      calls: YZW.world.stats.calls,
      tris: YZW.world.stats.tris,
    }));
    const shot07 = await takeShot(page, 'shot_07_memory_diag.jpg');
    const ratio = (diagStart.heapMB && diagEnd.heapMB) ? +(diagEnd.heapMB / diagStart.heapMB).toFixed(2) : null;
    results[7] = {
      startHeapMB: diagStart.heapMB, endHeapMB: diagEnd.heapMB, ratio,
      startGeoms: diagStart.geoms, endGeoms: diagEnd.geoms,
      faultsCount: diagEnd.faults.length,
      faults: diagEnd.faults,
      shot: shot07,
    };
    console.log('#7:', JSON.stringify({ heap: `${diagStart.heapMB} -> ${diagEnd.heapMB} (${ratio}x)`, geoms: `${diagStart.geoms} -> ${diagEnd.geoms}`, faults: diagEnd.faults }));

    const summary = {
      testedAt: new Date().toISOString(),
      liveUrl: LIVE_URL,
      ghHead,
      versionOnScreen,
      cacheParity,
      consoleErrs,
      pageErrs,
      results,
    };
    fs.writeFileSync(JSON_OUT, JSON.stringify(summary, null, 2), 'utf8');
    console.log('\nSaved full JSON results to:', JSON_OUT);
    console.log('Console errors:', consoleErrs.length, '| Page errors:', pageErrs.length);
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch(e => { console.error('FATAL:', e); process.exit(2); });
