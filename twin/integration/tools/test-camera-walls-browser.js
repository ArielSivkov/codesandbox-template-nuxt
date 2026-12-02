// באג משחק 02.12: המצלמה נכנסת לבניינים – רכב לתוך קיר ב-~56 קמ"ש (?at=164740,634115) → חצי מסך שחור; רחפן שנצמד לבניין → כל המסך שחור.
// מציבים רכב/רחפן צמוד לקיר של בניין אמיתי (פנים לקיר, גב לקיר, באלכסון) בכל שלושת מבטי המצלמה, ובודקים בכל פריים:
//   המצלמה לא בתוך טביעת בניין (כולל 0.1 מ' מהקיר), ובמבט מאחור/מלפנים – הקטע מהרכב למצלמה לא חוצה בניין.
//   node integration/tools/test-camera-walls-browser.js [url]
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
(async () => {
  const url = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  await p.goto(url + '&nointro&at=164740,634115', { timeout: 120000 });
  await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && window.YZCam, null, { timeout: 180000 });
  await p.waitForTimeout(2000);
  const run = (mode, view) => p.evaluate(async ({ mode, view }) => {
    const W = YZW.world, G = W.G27, S = G.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
    // מונה פריימים (rAF נרשם אחרי המשחק, לכן מתעדכן אחרי עדכון המצלמה): דוגמים רק פריימים שרצו אחרי הצבת הרכב/הרחפן, אחרת בדפדפן איטי נדגמת מצלמה ישנה
    if (!window.__fc) { window.__fc = 0; requestAnimationFrame(function tk() { window.__fc++; requestAnimationFrame(tk); }); }
    const frames = async k => { const f0 = window.__fc, t0 = performance.now(); while (window.__fc < f0 + k && performance.now() - t0 < 2500) await sleep(20); return window.__fc >= f0 + k; };
    YZW.setMode(mode); await sleep(400); YZCam.view = view;
    const o0 = mode === 'car' ? S.car : S.p;
    // הבניין הגבוה הקרוב (≥ 6 מ')
    let best = null, bd = 1e9; for (const bl of D.near(o0.x, o0.z, 80)) { if (bl.top - bl.base < 6) continue; const e = D.edgeDist(bl, o0.x, o0.z); if (e.d < bd) { bd = e.d; best = bl; } }
    if (!best) return { err: 'אין בניין' };
    const inside = (x, y, z, m) => { const bb = D.buildingAt(x, z, m || 0); return !!(bb && y < bb.top - 0.05 && y > bb.base); };
    const crosses = (a, c) => { const n = 40; for (let i = 3; i < n; i++) { const t = i / n; if (inside(a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t, a.z + (c.z - a.z) * t)) return true; } return false; };
    let bad = 0, cross = 0, n = 0; const worst = [], deadline = performance.now() + 60000;   // תקרה לתצוגה: דפדפן איטי לא תוקע את ה-CI
    for (let k = 0; k < 6; k++) {
      // נקודה על הקיר + נורמל החוצה
      const ang = k * Math.PI / 3, sx = best.cx + Math.sin(ang) * 40, sz = best.cz + Math.cos(ang) * 40, e = D.edgeDist(best, sx, sz);
      let nx = sx - e.px, nz = sz - e.pz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (D.buildingAt(e.px + nx * 2.5, e.pz + nz * 2.5, 0)) continue;   // צמוד לבניין אחר
      const face = Math.atan2(-nx, -nz);   // פנים לקיר
      for (const hd of [face, face + Math.PI, face + 0.6]) {
        const r = mode === 'car' ? 1.7 : 0.45, x = e.px + nx * r, z = e.pz + nz * r, gy = Math.max(D.H(x, z), 0);
        if (mode === 'car') Object.assign(S.car, { x, z, y: gy, h: hd, v: hd === face ? 15.5 : 0 });
        else {   // רחפן (תוסף הפיזיקה): הדמות עומדת 1 מ' מהקיר; הרחפן ממריא 2 מ' לפניה והמצלמה מאחוריו – לכיוון הקיר כשהגב לקיר
          if (YZW.mode() !== 'walk') { YZW.setMode('walk'); await sleep(200); }
          const px = e.px + nx * 1.0, pz = e.pz + nz * 1.0, h2 = hd === face ? face + Math.PI : hd === face + Math.PI ? face : hd;
          S.p.set(px, Math.max(D.H(px, pz), 0), pz); S.vy = 0; S.heading = h2; S.cam.yaw = h2; YZW.setMode('drone'); await sleep(200); }
        if (mode === 'car') { S.cam.yaw = hd; S.heading = hd; } S.cam.lastDrag = -1e9;
        G.input.y = mode === 'car' && hd === face ? 1 : 0;
        await frames(3);
        for (let i = 0; i < 12; i++) { if (performance.now() > deadline) break; if (!await frames(1)) continue; const c = W.camera.position, o = mode === 'car' ? S.car : G.drone.position, tg = { x: o.x, y: o.y + (mode === 'car' ? 1.3 : 0.25), z: o.z };
          n++; const bi = inside(c.x, c.y, c.z, 0.1), cr = view !== 0 && crosses(tg, c); if (bi) bad++; if (cr) cross++; if ((bi || cr) && worst.length < 3) worst.push({ k, hd: +hd.toFixed(2), cam: [c.x, c.y, c.z].map(v => +v.toFixed(2)), tg: [tg.x, tg.y, tg.z].map(v => +v.toFixed(2)), bi, cr }); }
        G.input.y = 0;
      }
    }
    return { b: best.id, n, bad, cross, worst };
  }, { mode, view });
  for (const mode of (process.env.CAMW_MODE || 'car,drone').split(',')) for (const view of (process.env.CAMW_VIEW || '0,1,2').split(',').map(Number)) {
    const r = await run(mode, view);
    ok(!r.err && r.n > 20 && r.bad === 0 && r.cross === 0, `${mode} מבט ${view}: ${r.n} פריימים צמוד לקיר – מצלמה בתוך בניין ${r.bad}, קיר בין הרכב למצלמה ${r.cross}` + (r.err ? ' · ' + r.err : '') + (r.worst && r.worst.length ? ' · ' + JSON.stringify(r.worst) : ''));
  }
  ok(errs.length === 0, 'אין שגיאות JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nמצלמה מול קירות – עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
