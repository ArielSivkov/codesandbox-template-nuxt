// עיבוד נסיעת לילה – שלב 1: העולם מכל נקודה במסלול, בכמה כיוונים (מניפה), באותה שעה.
//   node twin/nightscan/render.js <poses.json> <outdir> [url]
// poses.json = [{name, lat, lon, h (כיוון משוער), time ISO}] · פלט: <outdir>/<name>_h<deg>.jpg + render.json
// הכיוון של מצלמת הטלפון ברכב לא ידוע (הסורק שומר את כיוון הנסיעה מה-GPS, והטלפון ביד), ולכן מציירים מניפה: h±90° כל 15°.
// מסגרות: GPS (WGS84) → ITM אמיתי (itm.js) → מסגרת הדגימה (פחות ההיסט) → סצנה. גובה עין 1.3 מ' מעל הכביש (משוער: טלפון ברכב).
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/opt/node-tools/node_modules/playwright'); } })();
const ITM = require('../integration/world/js/itm.js');
(async () => {
  const [posesF, out, url0] = process.argv.slice(2), url = url0 || 'http://localhost:8940/world/index.html?nat=0&auto&nointro&clean=1&tier=medium';
  const poses = JSON.parse(fs.readFileSync(posesF, 'utf8')); fs.mkdirSync(out, { recursive: true });
  const FAN = (process.env.FAN || '-90,-75,-60,-45,-30,-15,0,15,30,45,60,75,90').split(',').map(Number), W = +(process.env.W || 270), H = +(process.env.H || 480), VFOV = +(process.env.VFOV || 59), EYE = +(process.env.EYE || 1.3);
  const exe = fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {};
  const b = await chromium.launch(Object.assign({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }, exe));
  const p = await (await b.newContext({ viewport: { width: W, height: H } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { timeout: 180000 }); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 180000 }); await p.waitForTimeout(3000);
  // משתלטים על המצלמה: מצב שקט בלי דמות, המשחק לא מזיז את המצלמה (מציירים בעצמנו)
  await p.evaluate(() => { const W = YZW.world, pl = W.scene.getObjectByName('player'); if (pl) pl.visible = false; window.__ns = { cam: W.camera }; });
  const meta = [];
  for (const [k, q] of poses.entries()) {
    const r = ITM.wgs84ToItm(q.lat, q.lon), s = ITM.itmToSample(r.E, r.N);
    const res = await p.evaluate(async ({ s, q, FAN, VFOV, EYE }) => {
      const W = YZW.world, G = W.G27, sc = G.W.toScene(s.E, s.N); YZW.setTime({ date: new Date(q.time) });
      G.S.p.set(sc.x, Math.max(G.W.H(sc.x, sc.z), 0), sc.z); G.W.update(sc.x, sc.z, 40);
      const t0 = performance.now(); while (G.W.pending() > 0 && performance.now() - t0 < 15000) await new Promise(r => setTimeout(r, 100));
      const gy = Math.max(G.W.H(sc.x, sc.z), 0), cam = W.camera, R = W.renderer, shots = [];
      for (const d of FAN) { const h = ((q.h + d) % 360 + 360) % 360;
        // המארח מריץ את התוספים לפני הציור (תוסף המצלמה מזיז אותה) – לכן קובעים את המצלמה ב-onBeforeRender, אחרי כולם
        const set = c => { c.position.set(sc.x, gy + EYE, sc.z); c.rotation.set(0, -h * Math.PI / 180, 0, 'YXZ'); c.fov = VFOV; c.aspect = R.domElement.width / R.domElement.height; c.near = 0.2; c.updateProjectionMatrix(); c.updateMatrixWorld(); if (W.sky) W.sky.position.copy(c.position); };
        const ob = W.scene.onBeforeRender; W.scene.onBeforeRender = function (r, s, c) { set(c); };
        set(cam); R.render(W.scene, cam); R.render(W.scene, cam); W.scene.onBeforeRender = ob; shots.push({ d, h, url: R.domElement.toDataURL('image/jpeg', 0.85) }); }
      const b = G.W.buildingAt(sc.x, sc.z); return { x: sc.x, z: sc.z, gy, inBuilding: b ? b.id : null, sun: W.sun.elevation, shots };
    }, { s, q, FAN, VFOV, EYE });
    for (const sh of res.shots) fs.writeFileSync(path.join(out, `${q.name.replace(/\.jpg$/, '')}_h${String(Math.round(sh.h)).padStart(3, '0')}.jpg`), Buffer.from(sh.url.split(',')[1], 'base64'));
    meta.push({ name: q.name, x: res.x, z: res.z, ground: res.gy, inBuilding: res.inBuilding, sun: res.sun, headings: res.shots.map(x => Math.round(x.h)) });
    if (k % 10 === 0) console.log(`${k + 1}/${poses.length} ${q.name}`);
  }
  fs.writeFileSync(path.join(out, 'render.json'), JSON.stringify({ url, W, H, VFOV, EYE, FAN, errs, frames: meta }, null, 1));
  console.log(`נגמר: ${meta.length} נקודות × ${FAN.length} כיוונים · שגיאות JS: ${errs.length}`); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
