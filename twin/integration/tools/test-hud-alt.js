// תווית הגובה ב-HUD אומרת אמת (לולאת הבאגים, סבב 3, 02.12.2026): node integration/tools/test-hud-alt.js [url]
// בכל מצב תנועה: אם התווית אומרת "מעל הקרקע" – המספר הוא גובה מעל הקרקע (±4 מ'); אם "מעל הים" – המספר הוא הגובה המוחלט (±4 מ').
// נכשל על הקוד הישן: ברחפן ובסילון (מצבי תוסף) המספר היה גובה מעל הקרקע (13 / 404) והתווית נשארה "מעל הים (משוער)" מהמצב הקודם.
const { chromium } = (() => { for (const m of [process.env.PW_MODULE, 'playwright', '/tmp/pw/node_modules/playwright'].filter(Boolean)) { try { return require(m); } catch (e) {} } throw new Error('playwright לא נמצא'); })();
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: process.env.PW_CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '&nointro', { timeout: 120000 }); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 180000 }); await p.waitForTimeout(1500);
  const rows = await p.evaluate(async () => {
    const W = YZW.world, GW = W.G27.W, P = W.player, I = W.G27.input, sl = ms => new Promise(r => setTimeout(r, ms)), out = [], R = W.renderer.info.render;
    const frames = async n => { const f = R.frame, t = performance.now(); while (R.frame - f < n && performance.now() - t < 40000) await sl(100); };   // לפי פריימים, לא שניות: ברינדור תוכנה פריים אחד כל ~שנייה
    for (const m of ['walk', 'car', 'heli', 'jetpack', 'drone', 'jet']) {
      YZW.setMode('walk'); await frames(2); YZW.placeAt(164756, 634162, 0, false); await frames(3);
      YZW.setMode(m); I.up = ['drone', 'jet', 'heli', 'jetpack'].includes(m); I.y = m === 'jet' ? 1 : 0; I.joy = !!I.y; await frames(10); if (m === 'jet') { const t = performance.now(); while (P.pos.y - Math.max(0, GW.H(P.pos.x, P.pos.z)) < 20 && performance.now() - t < 60000) await sl(200); await frames(4); }   // המטוס מתחיל על הקרקע: מחכים שיעלה
      const g = Math.max(0, GW.H(P.pos.x, P.pos.z)), el = id => document.getElementById(id).textContent;
      out.push({ m, label: el('hAltU'), alt: +el('hAlt'), y: P.pos.y, agl: P.pos.y - g }); I.up = false; I.y = 0; I.joy = false; }
    return out; });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  for (const r of rows) {
    const agl = /הקרקע/.test(r.label), sea = /הים/.test(r.label), want = agl ? r.agl : r.y;
    ok((agl || sea) && Math.abs(r.alt - want) <= 4, `${r.m}: מוצג ${r.alt} "${r.label}"; בפועל ${agl ? 'מעל הקרקע' : 'מעל הים'} ${want.toFixed(0)}`);
  }
  ok(errs.length === 0, 'בלי שגיאות דף' + (errs.length ? ' – ' + errs[0] : ''));
  await b.close(); console.log(fail ? `נכשלו ${fail}` : 'הכול עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
