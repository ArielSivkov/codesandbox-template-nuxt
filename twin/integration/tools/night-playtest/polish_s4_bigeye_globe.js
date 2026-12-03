'use strict';
// Stage 4 (POLISH): בדיקת העין הגדולה + כדור הארץ + מעברי זום — ללא פריימים שחורים, ללא חלל ריק בגובה, תוויות יציבות, ללא דליפת WebGL.
const fs = require('fs');
const path = require('path');
const { launchBrowser, startStaticServer } = require('./_pw');

const WORLD_DIR = path.resolve(__dirname, '..', '..', 'world');
const OUT_JSON = path.join(__dirname, 'POLISH_S4_BIGEYE_GLOBE.json');
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

async function sampleCanvas(page, selector) {
  return page.evaluate(sel => {
    const cv = document.querySelector(sel);
    if (!cv) return { missing: true, darkPct: 100, uniformPct: 100 };
    try {
      // Force one fresh draw on the target WebGL renderer so preserveDrawingBuffer:false reads live pixels!
      if (sel === '#yzGlobeCv' && window.YZGlobe && YZGlobe.S && YZGlobe.S.R && YZGlobe.S.scene && YZGlobe.S.cam) {
        YZGlobe.S.R.render(YZGlobe.S.scene, YZGlobe.S.cam);
      } else if (sel === '#cv' && window.YZW && YZW.world && YZW.world.renderer) {
        YZW.world.renderer.render(YZW.world.scene, YZW.world.camera);
      }
      const gl = cv.getContext('webgl2') || cv.getContext('webgl');
      if (!gl) return { missing: false, darkPct: -1, uniformPct: -1 };
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const buf = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      const stepX = Math.max(1, Math.floor(w / 32)), stepY = Math.max(1, Math.floor(h / 32));
      let dark = 0, n = 0;
      const buckets = new Map();
      for (let y = Math.floor(stepY / 2); y < h; y += stepY) {
        for (let x = Math.floor(stepX / 2); x < w; x += stepX) {
          const i = (y * w + x) * 4;
          n++;
          if (buf[i] < 10 && buf[i + 1] < 10 && buf[i + 2] < 10) dark++;
          const k = (buf[i] >> 4) + ',' + (buf[i + 1] >> 4) + ',' + (buf[i + 2] >> 4);
          buckets.set(k, (buckets.get(k) || 0) + 1);
        }
      }
      let maxB = 0; for (const v of buckets.values()) if (v > maxB) maxB = v;
      return { missing: false, darkPct: +(dark * 100 / Math.max(1, n)).toFixed(1), uniformPct: +(maxB * 100 / Math.max(1, n)).toFixed(1), samples: n };
    } catch (e) { return { err: e.message, darkPct: -1, uniformPct: -1 }; }
  }, selector);
}

(async () => {
  const { server, port } = await startStaticServer(WORLD_DIR);
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errs.push('CONSOLE: ' + m.text()); });

  const findings = [];
  const log = { zoomSteps: [], globeCycles: [] };

  try {
    await page.goto(`http://127.0.0.1:${port}/?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZDev && window.YZGlobe, null, { timeout: 35000 });
    await page.waitForTimeout(700);
    console.log('[s4] loaded, entering big eye...');

    // 1. Enter Big Eye and test progressive zoom levels (200m -> 800m -> 2200m -> 5500m)
    await page.evaluate(() => YZW.setMode('dev', true));
    await page.waitForTimeout(600);
    for (const dist of [200, 800, 2200, 5500]) {
      await page.evaluate(d => {
        if (window.YZDev && YZDev.D) { YZDev.D.dist = d; YZDev.D.pitch = Math.max(YZDev.D.pitch || 0.7, 0.75); }
      }, dist);
      await page.waitForTimeout(550);
      const st = await sampleCanvas(page, '#cv');
      const camY = await page.evaluate(() => +YZW.world.camera.position.y.toFixed(1));
      console.log(`[s4] zoom ${dist}m camY=${camY} dark=${st.darkPct}% uni=${st.uniformPct}%`);
      log.zoomSteps.push({ dist, camY, ...st });
      if (st.darkPct > 85) findings.push({ step: 'bigeye_zoom', dist, issue: 'BLACK_FRAME', st });
      if (st.uniformPct > 90) findings.push({ step: 'bigeye_zoom', dist, issue: 'VOID_FRAME', st });
      if (dist === 5500) await page.screenshot({ path: path.join(SHOTS_DIR, 's4_bigeye_5500m.jpg'), type: 'jpeg', quality: 65, timeout: 8000 }).catch(() => {});
    }

    // 2. Two full cycles: cycle 1 = day globe, cycle 2 = night globe; dev -> globe -> dev -> walk
    for (let cyc = 1; cyc <= 2; cyc++) {
      if (cyc === 2) {
        console.log('[s4] cycle 2: switching to night before entering globe...');
        await page.evaluate(() => YZW.setTime({ preset: 'night' }));
        await page.waitForTimeout(300);
      }
      console.log(`[s4] cycle ${cyc}: dev -> globe`);
      await page.evaluate(() => YZW.setMode('dev', true));
      await page.waitForTimeout(350);
      await page.evaluate(() => YZGlobe.enter());
      await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats().on, null, { timeout: 20000 });
      await page.waitForTimeout(900);
      console.log(`[s4] cycle ${cyc}: globe on, checking labels & fade...`);

      // Check fade not stuck & canvas rendered
      const gSnap = await sampleCanvas(page, '#yzGlobeCv');
      const fadeOp = await page.evaluate(() => {
        const f = document.getElementById('yzGlobeFade');
        return f ? parseFloat(getComputedStyle(f).opacity || '0') : 0;
      });
      if (fadeOp > 0.1) findings.push({ step: 'globe', cyc, issue: 'FADE_STUCK', fadeOp });
      if (gSnap.missing || (cyc === 1 && gSnap.darkPct > 92) || (cyc === 2 && gSnap.uniformPct > 96)) {
        findings.push({ step: 'globe', cyc, issue: 'GLOBE_RENDER_BAD', gSnap });
      }

      // Label stability across 3 samples (read real Three.js sprites from YZGlobe.S.labels)
      const labelSnaps = [];
      for (let k = 0; k < 3; k++) {
        await page.waitForTimeout(300);
        const ls = await page.evaluate(() => {
          const st = YZGlobe.stats();
          const lbs = (YZGlobe.S && YZGlobe.S.labels || []).map(l => ({ vis: !!l.visible, scale: +(l.scale ? l.scale.y : 0).toFixed(4) }));
          return { on: st.on, labels: lbs, calls: st.calls, tris: st.tris };
        });
        labelSnaps.push(ls);
      }
      const allVis = labelSnaps.every(s => s.on && s.labels.length >= 2 && s.labels.every(l => l.vis && l.scale > 0.01));
      if (!allVis) findings.push({ step: 'globe', cyc, issue: 'LABELS_UNSTABLE', labelSnaps });

      // Return to city (dev) then walk
      console.log(`[s4] cycle ${cyc}: globe -> dev`);
      await page.evaluate(() => YZW.setMode('dev', true));
      await page.waitForTimeout(600);
      const afterDev = await page.evaluate(() => ({
        mode: YZW.mode(),
        globeCvExists: !!document.getElementById('yzGlobeCv'),
        globeOn: !!(window.YZGlobe && YZGlobe.stats().on),
        fadeOp: document.getElementById('yzGlobeFade') ? parseFloat(getComputedStyle(document.getElementById('yzGlobeFade')).opacity || '0') : 0,
      }));
      const devFrame = await sampleCanvas(page, '#cv');
      if (afterDev.mode !== 'dev' || afterDev.globeCvExists || afterDev.globeOn || afterDev.fadeOp > 0.1) {
        findings.push({ step: 'globe_to_dev', cyc, issue: 'CLEANUP_INCOMPLETE', afterDev });
      }
      if (devFrame.darkPct > 85 || devFrame.uniformPct > 90) findings.push({ step: 'globe_to_dev', cyc, issue: 'BAD_FRAME', devFrame });

      console.log(`[s4] cycle ${cyc}: dev -> walk`);
      await page.evaluate(() => YZW.setMode('walk', true));
      await page.waitForTimeout(650);
      const walkFrame = await sampleCanvas(page, '#cv');
      const backWalk = await page.evaluate(() => ({ mode: YZW.mode(), finite: Number.isFinite(YZW.world.camera.position.x) && Number.isFinite(YZW.world.camera.position.y) }));
      if (backWalk.mode !== 'walk' || !backWalk.finite || walkFrame.darkPct > 85) {
        findings.push({ step: 'dev_to_walk', cyc, issue: 'RETURN_WALK_BAD', backWalk, walkFrame });
      }
      log.globeCycles.push({ cyc, gSnap, allVis, afterDev, devFrame, walkFrame });
      console.log(`[s4] cycle ${cyc} DONE`);
    }
    await page.evaluate(() => YZW.setTime({ preset: 'golden' }));

    const faults = await page.evaluate(() => YZW.faults.slice());
    if (faults.length || errs.length) findings.push({ step: 'global', issue: 'ERRORS', faults, errs });

    const out = { ts: new Date().toISOString(), findingsCount: findings.length, log, findings };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ findingsCount: findings.length, zoomSteps: log.zoomSteps, findings }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
