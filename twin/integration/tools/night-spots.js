// שחזור כתמים לבנים בלילה ממבט על (משימה 8 ①): 3 נקודות × 4 מצבים (רגיל, בלי אור שיידר, בלי זוהר, בלי כתמים). שרת: python3 -m http.server 8960 בתיקיית integration. node tools/night-spots.js <outdir> [extraQuery]
const { chromium } = require('playwright');
const fs = require('fs');
const POSES = { a60: [-1470, 300, 60, 200, -40], a120: [-1440, 380, 120, 200, -55], a30: [-1490, 270, 30, 210, -30] };
(async () => {
  const [outdir, extra = ''] = process.argv.slice(2); fs.mkdirSync(outdir, { recursive: true });
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 })).newPage();
  p.setDefaultTimeout(240000); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const t = setInterval(() => { if (!window.YZW) return; clearInterval(t);
    YZW.register({ id: 'photo-cam', name: 'cam', dept: 'test', order: 99, init() {},
      modes: [{ id: 'photo', name: 'p', icon: '📷', enter() {}, update(dt, wd) { const P = window.__pose; if (!P) return null; const c = wd.camera; c.position.set(P.x, P.y, P.z);
        c.lookAt(P.x + Math.sin(P.h) * Math.cos(P.p) * 10, P.y + Math.sin(P.p) * 10, P.z - Math.cos(P.h) * Math.cos(P.p) * 10); c.fov = 70; c.near = 0.2; c.updateProjectionMatrix();
        if (wd.sky) wd.sky.position.copy(c.position); return { x: P.x, y: P.y - P.eh, z: P.z, speed: 0 }; } }] }); }, 5); });
  await p.goto(`http://localhost:8960/world/index.html?auto&nointro&clean=1&nat=0&tier=medium&d=2026-11-30&t=23:20${extra}`);
  await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 300000 });
  await p.waitForFunction(() => YZW.plugins().every(x => x.state !== 'loading' && x.state !== 'registered'), null, { timeout: 240000 }).catch(() => {});
  const frames = n => p.evaluate(async n => { const f = YZW.world.renderer.info.render.frame, t0 = Date.now(); while (YZW.world.renderer.info.render.frame - f < n && Date.now() - t0 < 150000) await new Promise(r => setTimeout(r, 60)); }, n);
  const VARS = { base: () => {}, nolampsh: () => { YZHd.params.lamps = false; }, nosprite: () => { YZAtmoLite.lamps.material.visible = false; }, nopool: () => { YZAtmoLite.pools.material.visible = false; } };
  const reset = () => p.evaluate(() => { if (window.YZHd) YZHd.params.lamps = true; if (window.YZAtmoLite && YZAtmoLite.lamps) { YZAtmoLite.lamps.material.visible = true; YZAtmoLite.pools.material.visible = true; } });
  for (const [k, [x, z, eh, hd, pt]] of Object.entries(POSES)) {
    await p.evaluate(({ x, z, eh, hd, pt }) => { const W = YZW.world, y = Math.max(0, W.data.H(x, z)) + eh; const it = W.coords.toITM(x, z); YZW.placeAt(it.E, it.N, 0);
      window.__pose = { x, y, z, eh, h: hd * Math.PI / 180, p: pt * Math.PI / 180 }; YZW.setMode('photo'); YZW.setWeather({ cloud: 0.2, rain: 0, aqi: 40 }); YZW.setTime({ ymd: '2026-11-30' }); YZW.setTime({ min: 23 * 60 + 20, rate: 0 }); }, { x, z, eh, hd, pt });
    await frames(20);
    for (const [vk, fn] of Object.entries(VARS)) {
      await reset(); await p.evaluate(`(${fn.toString()})()`); await frames(8);
      await p.screenshot({ path: `${outdir}/${k}-${vk}.png` }); console.log('shot', k, vk);
    }
    await reset();
  }
  const st = await p.evaluate(() => ({ tier: YZW.world.quality.tier, hd: !!window.YZHd, atmo: !!(window.YZAtmoLite && YZAtmoLite.lamps), cnt: window.YZAtmoLite && YZAtmoLite.cnt, faults: YZW.faults }));
  console.log(JSON.stringify(st), errs.slice(0, 3)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
