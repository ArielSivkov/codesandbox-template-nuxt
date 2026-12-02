// עיבוד נסיעות לילה – שלב 3: מה העולם "חושב" שיש בכל מבט: בניינים בשדה הראייה (שמאל/מרכז/ימין), גובה, קומות, מרחק, רחוב.
//   node twin/nightscan/probe.js <views.json> <out.json> [url]   views = [{name, lat, lon, h, hfov}]
// הסתרה: קרן לכל עמודת פיקסלים (64) – הבניין הראשון שהיא פוגעת בו (דו־ממד, לפי טביעות). מסגרות כמו ב-render.js.
'use strict';
const fs = require('fs');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/opt/node-tools/node_modules/playwright'); } })();
const ITM = require('../integration/world/js/itm.js');
(async () => {
  const [vf, out, url0] = process.argv.slice(2), url = url0 || 'http://localhost:8940/world/index.html?nat=0&auto&nointro&clean=1&tier=low';
  const views = JSON.parse(fs.readFileSync(vf, 'utf8')).map(v => { const r = ITM.wgs84ToItm(v.lat, v.lon); return Object.assign({}, v, ITM.itmToSample(r.E, r.N)); });
  const exe = fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {};
  const b = await chromium.launch(Object.assign({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }, exe));
  const p = await (await b.newContext({ viewport: { width: 200, height: 300 } })).newPage();
  await p.goto(url, { timeout: 180000 }); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 180000 });
  const res = [];
  for (const [k, v] of views.entries()) { if (k % 20 === 0) console.log(k + '/' + views.length); res.push(await p.evaluate(async v => {
    const G = YZW.world.G27, W = G.W, sc = W.toScene(v.E, v.N); W.update(sc.x, sc.z, 40);
    // מחכים לאריחים רק כשאין עדיין בניינים סביב הנקודה (המעבר בין פריימים סמוכים לא דורש טעינה)
    const t0 = performance.now(); while (W.near(sc.x, sc.z, 120).length === 0 && W.pending() > 0 && performance.now() - t0 < 15000) await new Promise(r => setTimeout(r, 100));
    const N = 64, half = v.hfov / 2, hits = new Map(), D2R = Math.PI / 180;
    for (let i = 0; i < N; i++) { const a = (v.h - half + (i + 0.5) * v.hfov / N) * D2R, fx = Math.sin(a), fz = -Math.cos(a);
      // לאורך כל קרן: הבניין הראשון (נראה) וגם הבניינים שמאחוריו (מגדל מאחורי בניין נמוך יכול להיראות מעליו)
      let first = true, seen = new Set();
      for (let d = 2; d <= 250; d += 1.5) { const x = sc.x + fx * d, z = sc.z + fz * d, bl = W.buildingAt(x, z);
        if (bl && !seen.has(bl.id)) { seen.add(bl.id); const k = bl.id; const o = hits.get(k) || { b: bl, cols: [], bcols: [], d: 1e9 }; (first ? o.cols : o.bcols).push(i); o.d = Math.min(o.d, d); hits.set(k, o); first = false; } } }
    const third = c => c < N / 3 ? 'left' : c < 2 * N / 3 ? 'center' : 'right';
    const blds = [...hits.values()].map(o => { const cs = o.cols.length ? o.cols : o.bcols, m = cs.reduce((s, c) => s + c, 0) / cs.length;
      return { behind: !o.cols.length, id: o.b.id, name: o.b.name || '', type: o.b.type || '', h: +o.b.h.toFixed(1), sigma: +(o.b.sigma || 0).toFixed(1), floors: o.b.floors, fl: o.b.fl, fh: o.b.fh, src: o.b.src || '', d: Math.round(o.d), side: third(m), widthFrac: +(cs.length / N).toFixed(2) }; })
      .sort((a, b) => b.widthFrac - a.widthFrac);
    let street = null; try { street = W.nearestStreet(sc.x, sc.z, 40) || null; } catch (e) { /* */ }
    return { name: v.name, h: v.h, street, x: +sc.x.toFixed(1), z: +sc.z.toFixed(1), buildings: blds };
  }, v)); }
  fs.writeFileSync(out, JSON.stringify(res, null, 1)); console.log('views', res.length, 'with buildings', res.filter(r => r.buildings.length).length); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
