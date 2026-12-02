// באג משחק 02.12: "שער יפו" כשאריחי היעד לא נטענים → עולם אפור ריק בגובה ~0. node integration/tools/test-gates-fail-browser.js [url]
// מגישים כיסוי ארצי מדומה (nat.json שמכסה את ירושלים) שכל אריחיו מחזירים 404 → השער חייב לחזור למקום ולהודיע, לא לנחות בעולם ריק.
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?auto';
  const u = new URL(base), origin = u.origin;
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const tiles = []; for (let x = 215; x <= 225; x++) for (let y = 626; y <= 636; y++) tiles.push(x + '_' + y);
  await ctx.route(origin + '/fakenat/**', r => r.request().url().endsWith('nat.json')
    ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, tiles, bbox_sample: [122000, 377000, 286000, 807000] }) })
    : r.fulfill({ status: 404, body: 'nf' }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const q = base.replace(/[?&]nat=0/, ''); await p.goto(q + (q.includes('?') ? '&' : '?') + 'nointro&natbase=/fakenat/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && window.YZGates, null, { timeout: 180000 });
  await p.waitForTimeout(1500);
  const before = await p.evaluate(() => { const S = G27.S, W = G27.W; return { E: S.p.x + W.OX, N: W.OY - S.p.z }; });
  const r = await p.evaluate(() => { const n = []; const o = YZW.notice; YZW.notice = (m, k) => { n.push(m); return o(m, k); }; return YZGates.go('jaffa-gate').then(x => ({ x, n })); });
  const after = await p.evaluate(() => { const S = G27.S, W = G27.W; return { E: S.p.x + W.OX, N: W.OY - S.p.z, y: S.p.y }; });
  ok(r.x && r.x.ok === false && r.x.why === 'area-not-loaded', 'אריחי היעד נכשלו → השער מדווח area-not-loaded: ' + JSON.stringify(r.x));
  ok(Math.hypot(after.E - before.E, after.N - before.N) < 30, `לא נשארים בעולם ריק: חזרה למקום (${Math.hypot(after.E - before.E, after.N - before.N).toFixed(1)} מ')`);
  ok(r.n.some(m => /לא הצלחנו לטעון/.test(m)), 'הודעה ברורה למשתמש');
  // ?nat=0: השער לא עושה "כלום" בשקט – הודעה ברורה ואין תזוזה
  const p2 = await ctx.newPage(); await p2.goto(base.replace(/[?&]nat=0/, '') + (base.replace(/[?&]nat=0/, '').includes('?') ? '&' : '?') + 'nointro&nat=0', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p2.waitForFunction(() => window.YZW && YZW.world.stats.startMs && window.YZGates, null, { timeout: 180000 });
  const r2 = await p2.evaluate(() => { const n = []; const o = YZW.notice; YZW.notice = (m, k) => { n.push(m); return o(m, k); }; return YZGates.go('jaffa-gate').then(x => ({ x, n })); });
  ok(r2.x && r2.x.why === 'nat-off' && r2.n.some(m => /זמינים רק במצב ארצי/.test(m)), 'nat=0: השער מציג "שערי הערים זמינים רק במצב ארצי": ' + JSON.stringify(r2));
  const badge = await p2.evaluate(() => (document.getElementById('yzw-version-badge') || {}).textContent || '');
  ok(!/c0dec4f/.test(badge), 'תג הגרסה לא מציג גיבוב ישן: ' + badge);
  ok(errs.length === 0, 'בלי שגיאות דף' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nשער שנכשל בטעינה – עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
