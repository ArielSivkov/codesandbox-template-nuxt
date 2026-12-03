#!/usr/bin/env node
// מדידה: עלות windAt וחלק הנקודות בצל רוח בשכונת הארז (360×800, ‎?nat=0). שימוש: node wind-lee-probe.js URL
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2]; const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 360, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.YZW && YZW.ready && window.G27 && G27.W && G27.W.near, null, { timeout: 120000 });
  await p.waitForTimeout(4000);
  const r = await p.evaluate(() => {
    const { SIM, W, S } = G27, w = { H: (x, z) => W.H(x, z), isSea: (x, z) => W.isSea(x, z), near: (x, z, r) => W.near(x, z, r), edge: (b, x, z) => W.edgeDist(b, x, z) };
    const sv = Object.assign({}, SIM.weather); Object.assign(SIM.weather, { windSpeed: 6, windFrom: 290, gust: 1.5 });
    const x0 = S.player ? S.player.x : 0, z0 = S.player ? S.player.z : 0; let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pts = []; for (let i = 0; i < 3000; i++) { const x = x0 + (rnd() - 0.5) * 400, z = z0 + (rnd() - 0.5) * 400; pts.push([x, W.H(x, z) + 1.5 + rnd() * 20, z]); }
    const run = (lr) => { SIM.LEE_R = lr; const o = {}; let lee = 0, sum = 0; const t0 = performance.now();
      for (let k = 0; k < 3; k++) for (const q of pts) { SIM.windAt(q[0], q[1], q[2], 0, w, o); if (k === 0) { if (o.lee < 0.999) lee++; sum += o.mean; } }
      return { us: (performance.now() - t0) * 1000 / (3 * pts.length), leeFrac: lee / pts.length, meanU: sum / pts.length }; };
    const off = run(0), on = run(150); SIM.LEE_R = 150; Object.assign(SIM.weather, sv);
    return { off, on, mem: performance.memory ? performance.memory.usedJSHeapSize / 1e6 : null, fps: G27.fps ? G27.fps() : null, nb: W.near(x0, z0, 200).length };
  });
  console.log(JSON.stringify(r)); console.log('errors', errs.length); await b.close();
})();
