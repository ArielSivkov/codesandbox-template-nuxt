// באגי משחק 02.12 (דסקטופ): ① מעבר לרכב במגרש חול → הרכב חייב לעמוד על הכביש הקרוב
// ② שורות ה-HUD המקופלות (השלישית: "📏 קַו: מתחבר…") נחתכו למטה → כל שורה מקופלת נראית במלואה
//   node integration/tools/test-playtest-browser.js [url]
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
(async () => {
  const url = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  await p.goto(url + '&nointro', { timeout: 120000 });
  await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 180000 });
  await p.waitForTimeout(2000);

  // ① רכב על כביש: מחפשים נקודות פתוחות (לא כביש, לא בניין) 15–60 מ' מהכביש, רחוקות מהרכב החונה
  const car = await p.evaluate(async () => {
    const W = YZW.world, G = W.G27, S = G.S, D = W.data, sleep = ms => new Promise(r => setTimeout(r, ms));
    const pts = []; const x0 = S.p.x, z0 = S.p.z;
    for (let r = 20; r < 300 && pts.length < 4; r += 7) for (let a = 0; a < 24 && pts.length < 4; a++) { const x = x0 + Math.sin(a / 24 * 6.283) * r, z = z0 + Math.cos(a / 24 * 6.283) * r;
      if (D.onRoad(x, z) || D.buildingAt(x, z, 3) || !D.W.roadClear(x, z, 12) || D.W.isSea(x, z)) continue; pts.push([x, z]); }
    const out = [];
    for (const [x, z] of pts) {
      if (YZW.mode() !== 'walk') { YZW.setMode('walk'); await sleep(300); }
      Object.assign(S.car, { x: x + 400, z: z + 400 });   // הרכב החונה רחוק
      S.p.set(x, Math.max(D.H(x, z), 0), z); S.vy = 0; await sleep(200);
      YZW.setMode('car'); await sleep(300);
      out.push({ at: [Math.round(x), Math.round(z)], onRoad: !!D.onRoad(S.car.x, S.car.z), moved: +Math.hypot(S.car.x - x, S.car.z - z).toFixed(1) });
    }
    YZW.setMode('walk'); return out;
  });
  ok(car.length >= 2, `נמצאו ${car.length} נקודות פתוחות רחוק מכביש`);
  ok(car.length && car.every(c => c.onRoad && c.moved < 160), 'מעבר לרכב מחוץ לכביש → הרכב על הכביש הקרוב: ' + JSON.stringify(car));

  // ② שורות HUD מקופלות שלמות
  const hud = await p.evaluate(async () => {
    const hp = document.getElementById('yzHUDp'); if (!hp) return { err: 'אין #yzHUDp' };
    const texts = ['📏 קַו: מתחבר…', '🤖 100 סוכנים · 3652 CRD · פנקס ✓', 'כ״ב בכסלו ה׳תשפ״ז · ירח'];
    const res = []; for (const t of texts) { const d = document.createElement('div'); d.className = 'c'; d.textContent = t; hp.appendChild(d);
      res.push({ t, ch: d.clientHeight, sh: d.scrollHeight }); d.remove(); }
    // לוח אמיתי מרובה שורות שקופל: רק השורה הראשונה, והיא שלמה
    const m = document.createElement('div'); m.className = 'c'; m.innerHTML = '📏 שורה ראשונה<br>שורה שנייה<br>שורה שלישית'; hp.appendChild(m);
    const one = m.clientHeight, sh = m.scrollHeight; m.remove();
    return { res, one, sh };
  });
  ok(!hud.err && hud.res.every(r => r.sh <= r.ch + 1), 'שורת HUD מקופלת לא נחתכת (גובה תוכן ≤ גובה הקופסה): ' + JSON.stringify(hud.res || hud.err));
  ok(hud.one && hud.one < hud.sh / 2, `לוח מרובה שורות עדיין מקופל לשורה אחת (${hud.one}/${hud.sh} פיקסלים)`);
  ok(errs.length === 0, 'אין שגיאות JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nבאגי משחק (רכב, HUD) – עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
