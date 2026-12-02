// בדיקת דפדפן לעמדת השחמט (360×800, מגע): מגיעים לשולחן, יושבים, משחקים מהלך חוקי, מקבלים תשובת מנוע ומשוב מנטור, רמז בשני שלבים,
// החזרת מהלך, תרגיל ממסלול האימון, מצב הוראה, קמים – ומוודאים שהעולם ממשיך לצייר ושהמצב, המצלמה, הקלט וההשהיה חזרו בדיוק.
//   node tools/test-chess-browser.js [url]      (קוד יציאה 1 בכישלון)
// המדידות בסוף (קריאות ציור, משולשים, זמן המנטור בחוט הראשי) מודפסות בלבד – אין סף על מהירות (SwiftShader איטי).
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
(async () => {
  const url = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })).newPage();
  const errs = [], reqs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL_CONNECTION_FAILED|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  p.on('request', r => { if (/mods\/chess/i.test(r.url())) reqs.push(r.url()); });
  const T0 = Date.now(); let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (process.env.CHESS_T ? ` [${((Date.now() - T0) / 1000).toFixed(0)} ש']` : '')); if (!c) fail++; };
  const origin = new URL(url).origin;
  // לחיצה מהירה: מוודאים שהאלמנט הוא באמת העליון בנקודת המרכז שלו (לא מכוסה), ואז click()
  const hit = sel => p.evaluate(sel => { const el = document.querySelector(sel); if (!el) throw new Error('אין אלמנט ' + sel); el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!(top === el || el.contains(top))) throw new Error(sel + ' מכוסה ע"י ' + (top ? (top.id || top.className || top.tagName) : 'כלום')); el.click(); }, sel);
  await p.goto(url); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 120000 });
  await p.waitForFunction(() => { const x = YZW.plugins().find(q => q.id === 'lab-chess-station'); return x && x.state === 'on' && window.YZChess; }, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  // פונקציות עזר בדף: ספירת ציורי הסצנה למסך לאורך N פריימים (כמו ב-smoke.js), וצילום מצב העולם
  await p.evaluate(() => {
    const W = YZW.world, sleep = ms => new Promise(r => setTimeout(r, ms));
    window.__t = { sleep,
      async draws(N) { const R = W.renderer, sc = W.scene, own = Object.prototype.hasOwnProperty.call(sc, 'onAfterRender'), oa = sc.onAfterRender; let drawn = 0, ticks = 0, at = -1; const t0 = performance.now();
        sc.onAfterRender = function () { if (R.getRenderTarget() === null) drawn++; return oa.apply(this, arguments); };
        requestAnimationFrame(function tick() { if (++ticks >= N) { at = drawn; return; } requestAnimationFrame(tick); });
        while (at < 0 && performance.now() - t0 < 60000) await sleep(50);
        if (own) sc.onAfterRender = oa; else delete sc.onAfterRender; return at; },
      snap() { const G = W.G27, S = G.S, c = W.camera, pl = W.scene.getObjectByName('player');
        return { mode: YZW.mode(), gmode: S.mode, paused: YZW.paused, override: G.input.override === null ? 'null' : JSON.stringify(G.input.override), yaw: S.cam.yaw, pitch: S.cam.pitch, dist: S.cam.dist, p: [S.p.x, S.p.y, S.p.z], heading: S.heading,
          cam: [c.position.x, c.position.y, c.position.z], q: [c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w], fov: c.fov, plVis: pl ? pl.visible : null, cls: document.body.className, faults: YZW.faults.length }; },
      // מצלמה 'נחה' = זזה פחות מ-2 מ"מ לאורך 3 ציורי סצנה למסך, פעמיים ברצף. עד 02.12: חלון זמן של 250 מ"ש – ב-CI (SwiftShader, ~200 מ"ש לפריים)
      // החלון נפל לפעמים בלי אף פריים, הבדיקה 'נחה' באמצע הדעיכה של המצלמה ונכשלה ב-0.073 מ' (ריצה 69fee8d).
      async settle() { const c = W.camera, R = W.renderer, sc = W.scene, t0 = performance.now(); let drawn = 0, stable = 0;
        const own = Object.prototype.hasOwnProperty.call(sc, 'onAfterRender'), oa = sc.onAfterRender; sc.onAfterRender = function () { if (R.getRenderTarget() === null) drawn++; return oa.apply(this, arguments); };
        try { while (performance.now() - t0 < 60000) { const a = c.position.clone(), d0 = drawn; while (drawn - d0 < 3 && performance.now() - t0 < 60000) await sleep(30);
            if (a.distanceTo(c.position) < 0.002) { if (++stable >= 2) return true; } else stable = 0; } return false; }
        finally { if (own) sc.onAfterRender = oa; else delete sc.onAfterRender; } } };
  });
  const lazy0 = await p.evaluate(() => ({ mod: !!window.ESH27Chess, ov: !!document.getElementById('yzChess'), near: YZChess.near, dist: Math.hypot(YZW.world.G27.S.p.x - YZChess.group.position.x, YZW.world.G27.S.p.z - YZChess.group.position.z) }));
  ok(!lazy0.mod && !lazy0.ov && !lazy0.near && reqs.filter(u => /mods\/chess/.test(u)).length === 0, `בנקודת הפתיחה (${lazy0.dist.toFixed(0)} מ' מהשולחן) מודול השחמט לא נטען ואין הצעה לשבת`);
  // --- הולכים (קפיצה) אל השולחן
  await p.evaluate(async () => { const S = YZW.world.G27.S, g = YZChess.group; if (YZW.mode() !== 'walk') YZW.setMode('walk'); if (window.YZCam) while (YZCam.view !== 1) YZCam.cycle();   /* מבט מאחור: הדמות נראית, כך ש'הדמות חזרה להיראות' נבדק באמת */
    S.p.set(g.position.x + 1.1, g.position.y, g.position.z + 2.2); S.vy = 0; S.heading = 3.6; S.cam.yaw = 3.6; });
  await p.waitForFunction(() => YZChess.near && YZChess.ui && document.getElementById('yzChessSit') && document.getElementById('yzChessSit').style.display === 'block', null, { timeout: 60000 });
  ok(true, 'ליד השולחן: מופיע הכפתור "לשבת לשחק שחמט" והמודול נטען');
  ok(reqs.length === 4 && reqs.every(u => u.startsWith(origin + '/world/mods/chess/')), `נטענו רק 4 קבצי המודול, מאותו שרת (${reqs.length})`);
  await p.evaluate(() => __t.settle());
  const before = await p.evaluate(() => __t.snap());
  // --- יושבים (מגע)
  await hit('#yzChessSit');   // לא p.tap: המגע האמיתי הראשון בדף מפעיל את פתיחת השמע של העולם, שתוקעת את הדף ~30–45 ש' ברינדור תוכנה (נמדד כאן); hit() עדיין בודק שהכפתור לא מכוסה
  await p.waitForFunction(() => YZChess.seated && YZChess.ui.isOpen(), null, { timeout: 30000 });
  await p.waitForTimeout(800);
  const seat = await p.evaluate(async () => { const W = YZW.world, c = W.camera, g = YZChess.group, el = document.getElementById('yzChess'), r = el.getBoundingClientRect(), x = document.getElementById('yzChessClose').getBoundingClientRect();
    const top = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2);
    return { camD: Math.hypot(c.position.x - g.position.x, c.position.z - g.position.z), camY: c.position.y - g.position.y, override: JSON.stringify(W.G27.input.override), dir: getComputedStyle(el).direction, w: r.width, left: r.left, right: r.right, sw: document.documentElement.scrollWidth,
      squares: el.querySelectorAll('.bd .sq').length, sqW: el.querySelector('.bd .sq').getBoundingClientRect().width, closeOnTop: top && (top.id === 'yzChessClose'), draws: await __t.draws(6), prompt: document.getElementById('yzChessSit').style.display, mode: YZW.mode(), paused: YZW.paused, plVis: (W.scene.getObjectByName('player') || {}).visible }; });
  ok(seat.camD < 1.6 && seat.camD > 0.8 && Math.abs(seat.camY - 1.3) < 0.05, `המצלמה במושב: ${seat.camD.toFixed(2)} מ' ממרכז השולחן, גובה ${seat.camY.toFixed(2)} מ'`);
  ok(seat.dir === 'rtl' && seat.w <= 360 && seat.left >= 0 && seat.right <= 360 && seat.sw <= 360 && seat.squares === 64 && seat.sqW >= 36, `הלוח בטלפון: RTL, רוחב ${seat.w}, 64 משבצות של ${seat.sqW.toFixed(0)} פיקסלים, בלי גלילה אופקית`);
  ok(seat.closeOnTop, 'כפתור "לקום" גלוי ולא מכוסה');
  ok(seat.override === '{"x":0,"y":0,"up":false,"down":false,"sprint":false}' && seat.prompt === 'none' && seat.plVis === false && seat.mode === 'walk' && !seat.paused, 'בישיבה: קלט התנועה מנוטרל, הדמות מוסתרת, המצב נשאר "רגלי", העולם לא מושהה');
  ok(seat.draws >= 5, `העולם ממשיך לצייר מאחורי הלוח (${seat.draws}/6 פריימים)`);
  // מקשי העולם לא פעילים בזמן המשחק: "2" (רכב) ו-W לא משנים כלום
  const keys = await p.evaluate(async () => { const S = YZW.world.G27.S, p0 = [S.p.x, S.p.z]; for (const code of ['Digit2', 'KeyF', 'KeyW']) document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); await __t.sleep(1200); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
    return { mode: YZW.mode(), gmode: S.mode, seated: YZChess.seated, moved: Math.hypot(S.p.x - p0[0], S.p.z - p0[1]) }; });
  ok(keys.mode === 'walk' && keys.gmode === 'foot' && keys.seated && keys.moved < 0.01, 'מקשי העולם (2, F, W) לא משנים מצב ולא מזיזים את הדמות בזמן המשחק ' + JSON.stringify(keys));
  // --- מהלך חוקי, תשובת מנוע, משוב מנטור
  const men0 = await p.evaluate(() => YZChess.ui.pieces().length);
  await hit('#yzChess [data-sq="e2"]');
  ok(await p.evaluate(() => [...document.querySelectorAll('#yzChess .sq.tg')].map(e => e.dataset.sq).sort().join()) === 'e3,e4', 'נגיעה ברגלי e2 מסמנת בדיוק את היעדים החוקיים e3, e4');
  await hit('#yzChess [data-sq="e4"]');
  await p.waitForFunction(() => YZChess.ui.state.moves.length >= 2 && YZChess.ui.stats.feedbacks >= 1 && !YZChess.ui.view.thinking, null, { timeout: 90000 });
  const g1 = await p.evaluate(() => { const u = YZChess.ui, E2 = ESH27Chess.ENGINE({ ttBits: 8 }); let legal = true; for (const m of u.state.moves) { const mv = E2.uciToMove(m); if (!mv) { legal = false; break; } E2.make(mv); }
    return { moves: u.state.moves, legal, fenOk: E2.getFen() === u.fen(), stats: u.stats, fb: document.getElementById('yzChessMentor').innerText, rec: u.state.records, all: document.getElementById('yzChess').innerText, status: document.getElementById('yzChessStatus').innerText }; });
  ok(g1.moves[0] === 'e2e4' && g1.moves.length === 2 && g1.legal && g1.fenOk, `שוחק e2e4 והמנוע ענה במהלך חוקי (${g1.moves[1]})`);
  ok(g1.stats.worker === true, 'החיפוש והניתוח רצו ב-Web Worker (לא בחוט הראשי)');
  ok(/(הכי טוב|מצוין|טוב|אי-דיוק|טעות)/.test(g1.fb) && g1.rec.length === 1 && g1.rec[0].played === 'e2e4' && Number.isFinite(g1.rec[0].loss) && !!g1.rec[0].bestSan, 'משוב מנטור: קטגוריה + מה המנוע העדיף · ' + g1.fb.replace(/\s+/g, ' ').replace(/[⁦⁩]/g, '').slice(0, 90));
  ok(/התור שלך/.test(g1.status), 'אחרי תשובת המנוע התור חוזר לשחקן');
  ok(/לא נמדד מול שחקנים מדורגים/.test(g1.all) && !/\belo\b|דירוג\s*\d/i.test(g1.all), 'הממשק כן: "לא נמדד מול שחקנים מדורגים", בלי מספר דירוג');
  // --- רמז: עיקרון קודם, מהלך רק בבקשה שנייה
  await hit('#yzChessHint'); await p.waitForFunction(() => /רמז/.test(document.getElementById('yzChessMentor').innerText) && !/חושב/.test(document.getElementById('yzChessMentor').innerText), null, { timeout: 60000 });
  const h1 = await p.evaluate(() => ({ t: document.getElementById('yzChessMentor').innerText, hl: document.querySelectorAll('#yzChess .sq.hint').length }));
  await hit('#yzChessHint'); await p.waitForTimeout(400);
  const h2 = await p.evaluate(() => ({ t: document.getElementById('yzChessMentor').innerText, hl: document.querySelectorAll('#yzChess .sq.hint').length }));
  ok(!/המנוע מציע/.test(h1.t) && h1.hl === 0 && /המנוע מציע/.test(h2.t) && h2.hl === 2, 'רמז: בלחיצה ראשונה עיקרון בלבד, בשנייה המהלך ושתי משבצות מסומנות');
  // --- "למה היריב שיחק כך" + סיכום
  await hit('#yzChessWhy'); await p.waitForTimeout(300);
  ok(await p.evaluate(m => document.getElementById('yzChessMentor').innerText.includes('המהלך של היריב'), null), 'הסבר למהלך האחרון של המנוע מוצג');
  await hit('#yzChessSum'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => /סיכום המשחק/.test(document.getElementById('yzChessMentor').innerText) && /טעות גסה: 0/.test(document.getElementById('yzChessMentor').innerText)), 'סיכום: ספירה לפי קטגוריה');
  // --- החזרת מהלך
  await hit('#yzChessUndo'); await p.waitForTimeout(400);
  const u1 = await p.evaluate(() => ({ n: YZChess.ui.state.moves.length, rec: YZChess.ui.state.records.length, fen: YZChess.ui.fen() }));
  ok(u1.n === 0 && u1.rec === 0 && u1.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'), 'החזרת מהלך: הלוח חזר לעמדה שלפני המהלך של השחקן');
  // --- מסלול אימון: תשובה שגויה נדחית, נכונה מתקבלת ונשמרת
  await hit('#yzChess [data-tab="train"]'); await p.waitForTimeout(300);
  const lv = await p.evaluate(() => ({ levels: document.querySelectorAll('#yzChess .lv').length, ex: document.querySelectorAll('#yzChess [data-ex]').length }));
  await hit('#yzChess [data-ex="c2"]'); await p.waitForTimeout(300);
  await hit('#yzChess [data-sq="b3"]'); await hit('#yzChess [data-sq="b7"]'); await p.waitForTimeout(300);
  const wrong = await p.evaluate(() => document.getElementById('yzChessMentor').innerText);
  await hit('#yzChess [data-sq="b3"]'); await hit('#yzChess [data-sq="g8"]'); await p.waitForTimeout(300);
  const right = await p.evaluate(() => ({ t: document.getElementById('yzChessMentor').innerText, done: JSON.parse(localStorage.getItem('yzw.lab-chess-station.done') || '[]') }));
  ok(lv.levels === 5 && lv.ex >= 20 && /לא זה/.test(wrong) && /נכון/.test(right.t) && right.done.includes('c2'), `מסלול אימון: ${lv.levels} רמות, ${lv.ex} תרגילים; תשובה שגויה נדחית, נכונה מתקבלת ונשמרת במכשיר`);
  await hit('#yzChess [data-tab="teach"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const t = document.getElementById('yzChessTeach'); return !!t && /קבוע/.test(t.innerText) && t.querySelectorAll('li').length >= 15 && document.querySelector('#yzChess .bd').style.display === 'none'; }), 'מצב הוראה: תוכן כתוב, מסומן "קבוע"');
  await hit('#yzChess [data-tab="game"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => YZChess.ui.fen().startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')), 'חזרה ללשונית המשחק מחזירה את עמדת המשחק (לא את התרגיל)');
  // --- מדידה: טביעת הרגל של השולחן (ספירה ישירה מהגאומטריה) – לפני שקמים
  const foot = await p.evaluate(() => { let calls = 0, tris = 0; YZChess.group.traverse(m => { if (!m.isMesh) return; calls++; const g = m.geometry, c = g.index ? g.index.count : g.attributes.position.count; tris += c / 3 * (m.isInstancedMesh ? m.count : 1); }); return { calls, tris, men: YZChess.ui.pieces().length }; });
  ok(foot.calls === 3 && foot.tris <= 2500 && men0 === 32, `טביעת רגל: ${foot.calls} קריאות ציור, ${foot.tris} משולשים (תקרה 2500)`);
  // --- קמים: הכול חוזר
  await hit('#yzChessClose');
  await p.waitForFunction(() => !YZChess.seated, null, { timeout: 10000 });
  await p.evaluate(() => __t.settle());
  const after = await p.evaluate(async () => Object.assign(__t.snap(), { open: YZChess.ui.isOpen(), draws: await __t.draws(6), near: YZChess.near, prompt: document.getElementById('yzChessSit').style.display }));
  const d3 = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), dq = 1 - Math.abs(before.q[0] * after.q[0] + before.q[1] * after.q[1] + before.q[2] * after.q[2] + before.q[3] * after.q[3]);
  ok(after.mode === before.mode && after.gmode === before.gmode && after.paused === before.paused && after.paused === false, `אחרי שקמים: מצב "${after.mode}", לא מושהה – כמו לפני`);
  ok(after.override === before.override && after.override === 'null', 'אחרי שקמים: קלט התנועה חזר (override = null)');
  ok(Math.abs(after.yaw - before.yaw) < 1e-9 && Math.abs(after.pitch - before.pitch) < 1e-9 && Math.abs(after.dist - before.dist) < 1e-9 && Math.abs(after.heading - before.heading) < 1e-9 && after.fov === before.fov, 'אחרי שקמים: זווית, גובה ומרחק המצלמה, כיוון הדמות ושדה הראייה זהים');
  ok(d3(before.p, after.p) < 0.02 && d3(before.cam, after.cam) < 0.05 && dq < 1e-4, `אחרי שקמים: הדמות (${d3(before.p, after.p).toFixed(3)} מ') והמצלמה (${d3(before.cam, after.cam).toFixed(3)} מ') באותו מקום`);
  ok(before.plVis === true && after.plVis === before.plVis && !after.open && !/yz-chess/.test(after.cls) && after.near && after.prompt === 'block', 'אחרי שקמים: הדמות נראית כמו קודם, הלוח סגור, ושוב מוצע לשבת');
  ok(after.draws >= 5 && after.faults === before.faults, `העולם ממשיך לצייר אחרי שקמים (${after.draws}/6), בלי כשלי תוספים חדשים`);
  // --- הולכים: התנועה באמת עובדת שוב
  const walk = await p.evaluate(async () => { const G = YZW.world.G27, S = G.S, p0 = [S.p.x, S.p.z]; G.input.y = 1; for (let i = 0; i < 40 && Math.hypot(S.p.x - p0[0], S.p.z - p0[1]) < 0.5; i++) await __t.sleep(150); G.input.y = 0; return Math.hypot(S.p.x - p0[0], S.p.z - p0[1]); });
  ok(walk >= 0.5, `אחרי שקמים אפשר ללכת (${walk.toFixed(2)} מ')`);
  // --- כיבוי התוסף משחרר הכול; מודדים קריאות ציור/משולשים של הפריים עם ובלי השולחן
  const disp = await p.evaluate(async () => { const W = YZW.world, S = W.G27.S, g = YZChess.group; S.p.set(g.position.x + 1.1, g.position.y, g.position.z + 2.2); S.cam.yaw = 3.6; S.heading = 3.6; await __t.settle(); await __t.sleep(600);
    const w1 = { calls: W.stats.calls, tris: W.stats.tris }, inScene = !!W.scene.getObjectByName('lab-chess-station');
    YZW.enable('lab-chess-station', false, true); await __t.sleep(1200);
    return { w1, w0: { calls: W.stats.calls, tris: W.stats.tris }, inScene, gone: !W.scene.getObjectByName('lab-chess-station'), dom: !!document.getElementById('yzChess') || !!document.getElementById('yzChessSit') || !!document.getElementById('yzChessCss'), api: !!window.YZChess, state: YZW.plugins().find(q => q.id === 'lab-chess-station').state, draws: await __t.draws(6) }; });
  ok(disp.inScene && disp.gone && !disp.dom && !disp.api && disp.state === 'off' && disp.draws >= 5, 'כיבוי התוסף: השולחן, הלוח, הכפתור וה-CSS הוסרו, והעולם ממשיך לצייר');
  ok(errs.length === 0, 'אין שגיאות JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`מדידה (לא סף): ניסוח המנטור בחוט הראשי ${g1.stats.mentorMainMs.toFixed(1)} מ"ש · ניתוח ב-Worker ${g1.stats.mentorWorkerMs} מ"ש (עומק קבוע; Chrome+SwiftShader במכונת הבדיקה, לא טלפון)`);
  console.log(`מדידה (לא סף): פריים מול השולחן ${disp.w1.calls} קריאות / ${disp.w1.tris} משולשים; אחרי כיבוי ${disp.w0.calls} / ${disp.w0.tris} → הפרש ${disp.w1.calls - disp.w0.calls} קריאות, ${disp.w1.tris - disp.w0.tris} משולשים (הסצנה חיה, ההפרש כולל רעש)`);
  await b.close();
  console.log(fail ? `נכשלו ${fail}` : 'עמדת השחמט: הכול עבר');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL חריגה בבדיקה: ' + (e && e.message || e).toString().split('\n').filter(l => !/^\s+at /.test(l)).slice(0, 14).join('\n  ').replace(/\u001b\[\d+m/g, '')); process.exit(1); });
