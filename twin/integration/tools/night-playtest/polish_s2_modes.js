'use strict';
// Stage 2 (POLISH): בדיקת כל 8 מצבי התנועה (walk, car, drone, heli, jetpack, jet, boat, spaceship):
// כניסה/יציאה ×3, מקשי שליטה, התנגשויות, מצלמה לעולם לא בתוך מבנה/קרקע, 0 תקלות.
const fs = require('fs');
const path = require('path');
const { launchBrowser, startStaticServer } = require('./_pw');

const WORLD_DIR = path.resolve(__dirname, '..', '..', 'world');
const OUT_JSON = path.join(__dirname, 'POLISH_S2_MODES.json');
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const MODES = ['walk', 'car', 'drone', 'heli', 'jetpack', 'jet', 'boat', 'spaceship'];

async function darkFraction(page) {
  // Capture real rendered frame via PNG screenshot bytes & decode in-page canvas (preserveDrawingBuffer:false safe)
  const buf = await page.screenshot({ type: 'png' });
  const b64 = buf.toString('base64');
  return page.evaluate(src => new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const c2 = document.createElement('canvas'); c2.width = 48; c2.height = 48;
      const ctx = c2.getContext('2d'); ctx.drawImage(img, 0, 0, 48, 48);
      const d = ctx.getImageData(0, 0, 48, 48).data;
      let dark = 0, n = 48 * 48;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 12 && d[i + 1] < 12 && d[i + 2] < 12) dark++;
      res(+(dark / n).toFixed(3));
    };
    img.onerror = () => res(-1);
    img.src = 'data:image/png;base64,' + src;
  }), b64);
}

(async () => {
  const { server, port } = await startStaticServer(WORLD_DIR);
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = [], netFailed = [];
  page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
  page.on('requestfailed', req => netFailed.push(req.url()));
  page.on('console', m => {
    if (m.type() === 'error') {
      const t = m.text();
      if (/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(t)) return; // offline sandbox external URLs tracked in netFailed
      errs.push('CONSOLE: ' + t);
    }
  });

  const findings = [];
  const report = {};
  try {
    await page.goto(`http://127.0.0.1:${port}/?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 35000 });
    // Wait for deferred aviation & maritime modes to become available
    await page.waitForFunction(() => {
      const ms = YZW.modes();
      const avail = id => (ms.find(m => m.id === id) || {}).available;
      return avail('jet') && avail('boat') && avail('spaceship');
    }, null, { timeout: 35000 }).catch(() => {});
    // Switch to 3rd-person camera (view=1) so avatar visibility & behind-camera wall collision are fully exercised
    await page.evaluate(() => { if (window.YZCam) YZCam.view = 1; });
    await page.waitForTimeout(800);

    for (const id of MODES) {
      const mInfo = await page.evaluate(mId => (YZW.modes().find(m => m.id === mId) || null), id);
      if (!mInfo || !mInfo.available) {
        findings.push({ mode: id, issue: 'MODE_UNAVAILABLE', detail: mInfo });
        report[id] = { ok: false, available: false };
        continue;
      }

      const cycleLog = [];
      let camInsideHits = 0;
      let camUnderGroundHits = 0;
      let nonFiniteHits = 0;

      for (let cyc = 1; cyc <= 3; cyc++) {
        const entered = await page.evaluate(mId => YZW.setMode(mId, true), id);
        await page.waitForTimeout(350);
        const curAfterEnter = await page.evaluate(() => YZW.mode());
        if (!entered || curAfterEnter !== id) {
          findings.push({ mode: id, issue: 'ENTER_FAILED', cyc, entered, curAfterEnter });
        }

        if (cyc === 3) {
          const p0 = await page.evaluate(() => {
            const p = YZW.world.player.pos, c = YZW.world.camera.position;
            return { px: p.x, py: p.y, pz: p.z, cx: c.x, cy: c.y, cz: c.z };
          });
          // Hold forward + up (for flying modes) long enough for SwiftShader frames
          await page.keyboard.down('KeyW');
          if (['drone', 'heli', 'jetpack', 'jet', 'spaceship'].includes(id)) await page.keyboard.down('Space');
          for (let step = 0; step < 5; step++) {
            await page.waitForTimeout(340);
            const probe = await page.evaluate(() => {
              const W = YZW.world.data.W, p = YZW.world.player.pos, c = YZW.world.camera.position;
              const finite = [p.x, p.y, p.z, c.x, c.y, c.z].every(Number.isFinite);
              const bCam = W.buildingAt ? W.buildingAt(c.x, c.z) : null;
              const camInBld = !!(bCam && c.y < bCam.top - 0.35 && c.y > (bCam.base || 0) - 0.5);
              const gCam = W.H ? W.H(c.x, c.z) : 0;
              const camBelowGnd = Number.isFinite(gCam) && c.y < Math.max(gCam, -3) - 0.6;
              return { finite, camInBld, camBelowGnd, bTop: bCam ? bCam.top : null, bId: bCam ? bCam.id : null, cy: +c.y.toFixed(2), gCam: +gCam.toFixed(2) };
            });
            if (!probe.finite) nonFiniteHits++;
            if (probe.camInBld) { camInsideHits++; findings.push({ mode: id, issue: 'CAMERA_INSIDE_BUILDING', step, probe }); }
            if (probe.camBelowGnd) { camUnderGroundHits++; findings.push({ mode: id, issue: 'CAMERA_BELOW_GROUND', step, probe }); }
          }
          await page.keyboard.up('KeyW');
          if (['drone', 'heli', 'jetpack', 'jet', 'spaceship'].includes(id)) await page.keyboard.up('Space');

          // Turn + reverse briefly
          await page.keyboard.down('KeyD');
          await page.waitForTimeout(250);
          await page.keyboard.up('KeyD');

          const after = await page.evaluate(() => {
            const p = YZW.world.player.pos, c = YZW.world.camera.position;
            const alt = document.getElementById('hAlt')?.textContent || '';
            const altU = document.getElementById('hAltU')?.textContent || '';
            const spd = document.getElementById('hSpd')?.textContent || '';
            const W = YZW.world.data.W;
            const bP = W.buildingAt ? W.buildingAt(p.x, p.z) : null;
            const playerInBld = !!(bP && p.y < bP.top - 0.5);
            return {
              px: +p.x.toFixed(2), py: +p.y.toFixed(2), pz: +p.z.toFixed(2),
              cx: +c.x.toFixed(2), cy: +c.y.toFixed(2), cz: +c.z.toFixed(2),
              alt, altU, spd, playerInBld, bId: bP ? bP.id : null,
            };
          });
          const moved = +Math.hypot(after.px - p0.px, after.py - p0.py, after.pz - p0.pz).toFixed(2);
          const dark = await darkFraction(page);
          if (moved < 0.15 && Number(after.spd) < 1) findings.push({ mode: id, issue: 'NO_MOVEMENT', moved, p0, after });
          if (dark > 0.90) findings.push({ mode: id, issue: 'BLACK_FRAME', dark });
          if ((id === 'walk' || id === 'car') && after.playerInBld) {
            findings.push({ mode: id, issue: 'PLAYER_INSIDE_BUILDING', after });
          }

          // Save 2 representative shots (jet + boat) or any failing mode
          if (id === 'jet' || id === 'boat' || id === 'spaceship' || camInsideHits > 0) {
            await page.screenshot({ path: path.join(SHOTS_DIR, `s2_${id}.jpg`), type: 'jpeg', quality: 65 });
          }
          cycleLog.push({ cyc, moved, dark, alt: after.alt, altU: after.altU, spd: after.spd, camInsideHits, camUnderGroundHits, nonFiniteHits });
        }

        // Exit back to walk
        if (id !== 'walk') {
          await page.evaluate(() => YZW.setMode('walk', true));
          await page.waitForTimeout(260);
          const backMode = await page.evaluate(() => ({
            mode: YZW.mode(),
            plVis: !!(YZW.world.scene.getObjectByName('player') || {}).visible,
          }));
          if (backMode.mode !== 'walk') findings.push({ mode: id, issue: 'EXIT_FAILED', cyc, backMode });
          if (!backMode.plVis) findings.push({ mode: id, issue: 'PLAYER_HIDDEN_AFTER_EXIT', cyc, backMode });
        }
      }

      // Dedicated wall collision + wall-adjacent camera-never-inside-geometry check for walk & car
      if (id === 'walk' || id === 'car') {
        const colTest = await page.evaluate(async mId => {
          YZW.setMode(mId, true);
          const W = YZW.world.data.W, p = YZW.world.player.pos;
          let nearest = null, bestD = 1e9;
          for (const t of W.tiles.values()) for (const b of t.blds || []) {
            if (!b.cx) continue;
            const d = Math.hypot(b.cx - p.x, b.cz - p.z);
            if (d < bestD && d > 5) { bestD = d; nearest = b; }
          }
          if (!nearest) return { skipped: true };
          const g = Math.max(W.H(nearest.cx, nearest.cz), 0);
          const res = W.collide(nearest.cx, nearest.cz, mId === 'car' ? 1.6 : 0.45, g + 0.2, g + 1.8);
          const stillIn = W.buildingAt(res.x, res.z);
          // Place player 0.8m from building wall, aim camera back into the building in view=1 and view=2
          let camInWall = false;
          if (mId === 'walk' && W.edgeDist) {
            const e = W.edgeDist(nearest, nearest.cx, nearest.cz);
            const dx = e.px - nearest.cx, dz = e.pz - nearest.cz, l = Math.hypot(dx, dz) || 1;
            const wx = e.px + (dx / l) * 0.8, wz = e.pz + (dz / l) * 0.8;
            const it = W.toITM(wx, wz);
            YZW.placeAt(it.E, it.N, Math.atan2(dx, dz), false);
            for (const v of [1, 2]) {
              if (window.YZCam) YZCam.view = v;
              await new Promise(r => setTimeout(r, 300));
              const c = YZW.world.camera.position;
              const b = W.buildingAt(c.x, c.z);
              if (b && c.y < b.top - 0.35 && c.y > (b.base || 0) - 0.5) camInWall = true;
            }
            if (window.YZCam) YZCam.view = 1;
          }
          return { bId: nearest.id, pushed: Math.hypot(res.x - nearest.cx, res.z - nearest.cz) > 0.1, stillIn: !!(stillIn && stillIn.id === nearest.id), camInWall };
        }, id);
        if (colTest && !colTest.skipped && !colTest.pushed) findings.push({ mode: id, issue: 'COLLIDE_NO_PUSH', colTest });
        if (colTest && colTest.camInWall) findings.push({ mode: id, issue: 'CAM_INSIDE_WALL_ADJACENT', colTest });
      }

      report[id] = { ok: true, cycles: 3, camInsideHits, camUnderGroundHits, nonFiniteHits, last: cycleLog[0] || null };
    }

    const faults = await page.evaluate(() => YZW.faults.slice());
    if (faults.length) findings.push({ mode: 'global', issue: 'FAULTS', faults });
    if (errs.length) findings.push({ mode: 'global', issue: 'JS_ERRORS', errs });

    const out = { ts: new Date().toISOString(), modesTested: MODES.length, findingsCount: findings.length, faults: faults.length, errs: errs.length, netFailed, report, findings };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ modesTested: MODES.length, findingsCount: findings.length, faults: faults.length, errs: errs.length, findings }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
