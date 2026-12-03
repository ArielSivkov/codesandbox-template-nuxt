'use strict';
// Stage 8 (POLISH): מדידת ביצועים ודליפות זיכרון לאורך 20 דקות (FPS, draw calls, triangles, heap ratio < 1.3x).
const fs = require('fs');
const path = require('path');
const { launchBrowser, startStaticServer } = require('./_pw');

const WORLD_DIR = path.resolve(__dirname, '..', '..', 'world');
const OUT_JSON = path.join(__dirname, 'POLISH_S8_PERF.json');

const minsArg = process.argv.find(a => a.startsWith('--minutes='));
const TOTAL_MIN = minsArg ? Math.max(1, Number(minsArg.split('=')[1]) || 20) : 20;

(async () => {
  const { server, port } = await startStaticServer(WORLD_DIR);
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errs.push('CONSOLE: ' + m.text()); });

  const samples = [];
  try {
    await page.goto(`http://127.0.0.1:${port}/?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 35000 });
    // Let deferred plugins finish and settle GC before minute-0 baseline
    await page.waitForTimeout(12000);
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
    await page.waitForTimeout(500);

    const readSnap = async (minute, action) => {
      await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
      await page.waitForTimeout(300);
      const s = await page.evaluate(() => {
        const st = YZW.world.stats;
        const mem = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
        return {
          fps: +Number(st.fps || 0).toFixed(1),
          calls: st.calls || 0,
          tris: st.tris || 0,
          geoms: st.geoms || 0,
          texs: st.texs || 0,
          heapMB: mem,
          tiles: YZW.world.data ? YZW.world.data.tiles.size : 0,
          faults: YZW.faults.length,
          mode: YZW.mode(),
        };
      });
      const row = { minute, action, ...s, errs: errs.length };
      samples.push(row);
      console.log(`[s8 min ${minute}/${TOTAL_MIN}] mode=${row.mode} fps=${row.fps} calls=${row.calls} tris=${row.tris} geoms=${row.geoms} texs=${row.texs} heap=${row.heapMB}MB faults=${row.faults}`);
      return row;
    };

    const base = await readSnap(0, 'baseline');

    const cycleActions = ['walk', 'dev', 'car', 'walk'];
    for (let m = 1; m <= TOTAL_MIN; m++) {
      const act = cycleActions[(m - 1) % cycleActions.length];
      await page.evaluate(md => { if (YZW.modes().some(x => x.id === md && x.available)) YZW.setMode(md, true); }, act);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(4000);
      await page.keyboard.up('KeyW');
      // Return to walk before measuring so geometry/calls are comparable across the soak
      if (act !== 'walk') {
        await page.evaluate(() => YZW.setMode('walk', true));
        await page.waitForTimeout(1000);
      }
      // Wait remainder of minute (~54s)
      const waitMs = Math.max(2000, 54000);
      await page.waitForTimeout(waitMs);
      await readSnap(m, act);
    }

    const end = samples[samples.length - 1];
    const heapRatio = base.heapMB && end.heapMB ? +(end.heapMB / base.heapMB).toFixed(2) : null;
    const avgFps = +(samples.reduce((a, s) => a + s.fps, 0) / samples.length).toFixed(1);
    const maxCalls = Math.max(...samples.map(s => s.calls));
    const maxTris = Math.max(...samples.map(s => s.tris));
    const avgCalls = Math.round(samples.reduce((a, s) => a + s.calls, 0) / samples.length);
    const avgTris = Math.round(samples.reduce((a, s) => a + s.tris, 0) / samples.length);

    const pass = !!(heapRatio && heapRatio < 1.3 && end.faults === 0 && errs.length === 0);
    const out = {
      ts: new Date().toISOString(),
      totalMin: TOTAL_MIN,
      pass,
      heapStartMB: base.heapMB,
      heapEndMB: end.heapMB,
      heapRatio,
      avgFps,
      avgCalls, maxCalls,
      avgTris, maxTris,
      geomsStart: base.geoms, geomsEnd: end.geoms,
      texsStart: base.texs, texsEnd: end.texs,
      faults: end.faults,
      errs,
      samples,
    };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ pass, totalMin: TOTAL_MIN, heapStartMB: base.heapMB, heapEndMB: end.heapMB, heapRatio, avgFps, avgCalls, maxCalls, avgTris, maxTris, faults: end.faults, errs: errs.length }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
