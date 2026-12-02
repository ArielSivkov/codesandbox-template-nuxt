// באג משחק 02.12: ישיבה בשולחן השחמט פתחה עמדת מט גמורה מהשמירה ("המשחק נגמר: מט – הפסדת").
// ① שמירה של משחק שנגמר (מט השוטה) → בישיבה מתחיל משחק חדש באותה רמה/צבע   ② משחק באמצע → מוצע "להמשיך" / "משחק חדש", ושניהם עובדים
//   node integration/tools/test-chess-resume-browser.js [url]
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
(async () => {
  const url = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  // מט השוטה: לבן (השחקן) מפסיד. רמה 2 כדי לוודא שהרמה נשמרת
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('yzw.lab-chess-station.game', JSON.stringify({ moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], level: 2, color: 0, records: [], over: '' })); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const click = sel => p.evaluate(sel => document.querySelector(sel).click(), sel);
  await p.goto(url); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 120000 });
  await p.waitForFunction(() => { const x = YZW.plugins().find(q => q.id === 'lab-chess-station'); return x && x.state === 'on' && window.YZChess; }, null, { timeout: 60000 });
  await p.evaluate(() => { const S = YZW.world.G27.S, g = YZChess.group; if (YZW.mode() !== 'walk') YZW.setMode('walk'); S.p.set(g.position.x + 1.1, g.position.y, g.position.z + 2.2); S.vy = 0; });
  await p.waitForFunction(() => YZChess.near && document.getElementById('yzChessSit') && document.getElementById('yzChessSit').style.display === 'block', null, { timeout: 60000 });
  const sit = async () => { await click('#yzChessSit'); await p.waitForFunction(() => YZChess.seated && YZChess.ui.isOpen(), null, { timeout: 30000 }); await p.waitForTimeout(500); };
  const stand = async () => { await click('#yzChessClose'); await p.waitForFunction(() => !YZChess.seated, null, { timeout: 10000 }); await p.waitForFunction(() => document.getElementById('yzChessSit').style.display === 'block', null, { timeout: 30000 }); };
  const st = () => p.evaluate(() => ({ status: (document.getElementById('yzChessStatus') || {}).textContent || '', moves: YZChess.ui.state.moves.length, over: YZChess.ui.state.over, level: YZChess.ui.state.level, color: YZChess.ui.state.color, cont: !!document.getElementById('yzChessContinue'), fresh: !!document.getElementById('yzChessFresh') }));

  // ①
  await sit(); let s = await st();
  ok(!/נגמר/.test(s.status) && !s.over && s.moves === 0, `שמירה של משחק גמור (מט) → משחק חדש בישיבה: "${s.status}", ${s.moves} מהלכים`);
  ok(s.level === 2 && s.color === 0, 'הרמה והצבע מהשמירה נשמרו');
  // משחקים מהלך אחד ומחכים לתשובת המנוע
  await p.evaluate(() => { YZChess.ui.tap('e2'); YZChess.ui.tap('e4'); });
  await p.waitForFunction(() => YZChess.ui.state.moves.length >= 2 && !YZChess.ui.view.thinking, null, { timeout: 60000 });
  await stand();
  // ② משחק באמצע: הצעה להמשיך
  await sit(); s = await st();
  ok(s.cont && s.fresh && s.moves >= 2, `משחק באמצע → מוצע "להמשיך" / "משחק חדש" (${s.moves} מהלכים)`);
  await click('#yzChessContinue'); await p.waitForTimeout(300); s = await st();
  ok(!s.cont && s.moves >= 2, 'להמשיך → אותו משחק');
  await stand(); await sit(); await click('#yzChessFresh'); await p.waitForTimeout(500); s = await st();
  ok(!s.cont && s.moves === 0 && s.level === 2, 'משחק חדש → לוח מההתחלה, באותה רמה');
  ok(errs.length === 0, 'אין שגיאות JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nחזרה לשולחן השחמט – עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
