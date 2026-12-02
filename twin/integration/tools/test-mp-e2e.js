// מרובה משתתפים – קצה לקצה בדפדפן: שני דפים אמיתיים (360×800) באותו חדר, דרך WebSocket אמיתי אל הממסר המקומי
// (twin/servers/esh27-mp/local-relay.mjs = worker.js האמיתי מאחורי שרת node). בלי קלאודפלייר, בלי רשת חיצונית.
//   node twin/integration/tools/test-mp-e2e.js [http://localhost:8940/world/index.html]     (קוד יציאה 1 בכישלון)
// מה נבדק: כל אחד רואה את הרוח של השני · תג וחלונית (כינוי, קישור שיתוף, התנתקות) · הליכה ונסיעה – שגיאת המיקום של הרוח
// מול המיקום האמיתי של השולח (ITM) · קצב העדכונים · הודעות פגומות / גדולות · ניתוק וחיבור מחדש · חיבור "מת" · שרת כבוי
// (שקט, העולם ממשיך) · חדר מלא · GPS (המיקום האמיתי לא משודר) · קישור לא תקין.
// המספרים שמודפסים כ"מדידה" נמדדו כאן, במחשב הזה, ברינדור תוכנה (SwiftShader) ועם שרת על אותו מחשב (0 מ"ש רשת).
// הם לא נבדקים מול סף מהירות – רק מודפסים. בטלפון אמיתי ועם שרת רחוק המספרים יהיו אחרים: לא אומת.
const path = require('path');
const { chromium } = (() => { try { return require(process.env.PW || 'playwright'); } catch (e) { return require('/opt/node-tools/node_modules/playwright'); } })();
const BASE = process.argv[2] || 'http://localhost:8940/world/index.html';
const Q = '?auto&nat=0&nointro', ROOM = 'בדיקה-' + (Date.now() % 100000), LONG = 300000;
// MP_ONLY=ui,move,hostile,reconn,down,full,gps,bad,end – להריץ רק חלק (לבדיקת שבירה מכוונת). בלי המשתנה: הכול.
const ONLY = (process.env.MP_ONLY || '').split(',').filter(Boolean), want = k => !ONLY.length || ONLY.includes(k);
let fail = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; return !!c; };
const info = m => console.log('  מדידה: ' + m);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
const f2 = v => (typeof v === 'number' && isFinite(v) ? v.toFixed(2) : '—');

(async () => {
  const { createRelay } = await import(path.join(__dirname, '..', '..', 'servers', 'esh27-mp', 'local-relay.mjs'));
  const { LIMITS } = await import(path.join(__dirname, '..', '..', 'servers', 'esh27-mp', 'worker.js'));
  let relay = await createRelay({ port: 0 }); const PORT = relay.port, SRV = relay.url, ORIGIN = new URL(BASE).origin;
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const done = async code => { try { await b.close(); } catch (e) { /* */ } try { await relay.stop(); } catch (e) { /* */ } console.log(`\n${n - fail}/${n} עברו`); process.exit(code); };
  const newPage = async ctxOpt => { const p = await (await b.newContext(Object.assign({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true }, ctxOpt || {}))).newPage();
    p.setDefaultTimeout(LONG); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /multiplayer|YZMP|yzMp/i.test(m.text())) p.errs.push(m.text().slice(0, 200)); }); return p; };
  const load = async (p, q) => { const t0 = Date.now(); await p.goto(BASE + Q + q); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: LONG }); p.loadS = (Date.now() - t0) / 1000; return p; };
  const mpq = (nick, room) => '&mp=' + encodeURIComponent(room || ROOM) + '&mpsrv=' + encodeURIComponent(SRV) + (nick ? '&mpn=' + encodeURIComponent(nick) : '');
  // תקלות של המודול הזה בלבד. כשהמחשב עמוס מודולים אחרים (מזג אוויר, צמחייה…) חורגים מ-25 ש' באתחול – זה לא עניין הבדיקה הזו; הם מודפסים כמידע בסוף.
  const faults = p => p.evaluate(() => YZW.faults.filter(f => f.id === 'multiplayer').map(f => f.id + '/' + f.phase + ': ' + f.msg));
  const others = p => p.evaluate(() => [...new Set(YZW.faults.filter(f => f.id !== 'multiplayer').map(f => f.id + '/' + f.phase))]);
  const st = p => p.evaluate(() => ({ st: YZMP.status, id: YZMP.id, n: YZMP.peers.size, chip: (document.getElementById('yzMp') || {}).textContent || '', frame: YZW.world.clock.frame, ghosts: YZW.world.scene.getObjectByName('mp-ghosts').children.length, tries: YZMP.tries, fps: YZW.world.stats.fps }));
  const until = (p, fn, arg, ms = LONG) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
  // נגיעה אמיתית (אירועי מגע) במרכז האלמנט, אחרי שבדקנו שהוא באמת זה שנמצא שם (לא מכוסה). בלי ההמתנות של Playwright ליציבות – ברינדור תוכנה הן נמשכות דקות.
  const tap = async (p, sel) => { const q = await p.evaluate(sel => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, hit: !!top && (top === el || el.contains(top)) }; }, sel);
    if (!q || !q.hit) { ok(false, 'נגיעה ב-' + sel + ': האלמנט חסר או מכוסה'); return false; } await p.touchscreen.tap(q.x, q.y); return true; };
  const seesGhost = (p, id, ms) => until(p, id => { const g = YZMP.peers.get(id); return !!(g && g.obj && g.label); }, id, ms);
  const myITM = p => p.evaluate(() => { const c = YZW.world.coords, q = YZW.world.player.pos, it = c.toRealITM(q.x, q.z); return { E: it.E, N: it.N, id: YZMP.id, mode: YZW.world.player.mode }; });
  const ghostITM = (p, id) => p.evaluate(id => { const g = YZMP.peers.get(id); if (!g || !g.obj) return null; const it = YZW.world.coords.toRealITM(g.obj.position.x, g.obj.position.z); return { E: it.E, N: it.N, kind: g.kind, label: g.label, vis: g.obj.visible }; }, id);
  const gap = async (pa, pb) => { const a = await myITM(pa), g = await ghostITM(pb, a.id); return g ? Math.hypot(g.E - a.E, g.N - a.N) : NaN; };
  // לקוח בדיקה מתוך node (למילוי חדר)
  const bot = (room, name) => new Promise(res => { const ws = new WebSocket(SRV + '/room/' + encodeURIComponent(room) + '?n=' + encodeURIComponent(name), { headers: { origin: ORIGIN } }); const c = { ws, hi: null, full: false };
    ws.onmessage = e => { const o = JSON.parse(e.data); if (o.t === 'hi') { c.hi = o; res(c); } if (o.t === 'full') { c.full = true; res(c); } }; ws.onerror = () => { }; ws.onclose = () => res(c); });

  try {
    // ------------------------------------------------------------ 1) שני דפים באותו חדר
    const A = await newPage(), B = await newPage();
    await Promise.all([load(A, mpq('אריאל')), load(B, mpq('שון'))]);
    ok(await until(A, () => YZMP.status === 'open' && YZMP.id) && await until(B, () => YZMP.status === 'open' && YZMP.id), `שני דפים התחברו לממסר האמיתי (טעינה ${A.loadS.toFixed(0)} / ${B.loadS.toFixed(0)} ש')`);
    let idA = (await st(A)).id, idB = (await st(B)).id;
    ok(await seesGhost(B, idA) && await seesGhost(A, idB), 'כל אחד רואה את הרוח של השני');
    { const gA = await ghostITM(B, idA), gB = await ghostITM(A, idB), sA = await st(A), sB = await st(B);
      ok(gA && gB && gA.label.startsWith('אריאל') && gB.label.startsWith('שון') && gA.kind === 'foot', `שמות על הרוחות: "${gA && gA.label}" / "${gB && gB.label}"`);
      ok(/2 בחדר/.test(sA.chip) && /2 בחדר/.test(sB.chip) && sA.chip.includes(ROOM), `תג: "${sA.chip}"`);
      await sleep(1500); const d1 = await gap(A, B), d2 = await gap(B, A);
      ok(d1 < 0.5 && d2 < 0.5, `עומדים במקום: הרוח ${f2(d1)} מ' / ${f2(d2)} מ' מהמיקום האמיתי (ITM) של השולח`); }

    // ------------------------------------------------------------ 2) תג וחלונית בטלפון (אצל B)
    if (want('ui')) { const box = await B.evaluate(() => { const r = document.getElementById('yzMp').getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height, hit: !!top && top.id === 'yzMp', pHidden: document.getElementById('yzMpP').hidden }; });
      ok(box.l >= 0 && box.r <= 360 && box.h >= 24 && box.hit && box.pHidden, `התג על המסך, לא מכוסה, ${box.h.toFixed(0)} פיקסלים גובה; החלונית סגורה עד שנוגעים`);
      await tap(B, '#yzMp'); await until(B, () => !document.getElementById('yzMpP').hidden, null, 20000);
      const pn = await B.evaluate(() => { const el = document.getElementById('yzMpP'), r = el.getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, st: el.querySelector('#yzMpSt').textContent, nick: el.querySelector('#yzMpN').value, sw: document.documentElement.scrollWidth, btnH: Math.min(...[...el.querySelectorAll('button,input:not([hidden])')].map(x => x.getBoundingClientRect().height)), dir: getComputedStyle(el).direction, text: el.textContent }; });
      ok(pn.l >= 0 && pn.r <= 360 && pn.b <= 800 && pn.sw <= 360 && pn.dir === 'rtl' && pn.btnH >= 40, `חלונית נפתחת בתוך המסך (עד x=${pn.r.toFixed(0)}, y=${pn.b.toFixed(0)}), מימין לשמאל, כפתורים ≥ ${pn.btnH.toFixed(0)} פיקסלים`);
      ok(/2 בחדר/.test(pn.st) && pn.nick === 'שון' && /בלי חשבון ובלי צ'אט/.test(pn.text), `בחלונית: מצב "${pn.st}", הכינוי "${pn.nick}", ושורת "מה נשלח"`);
      if (process.env.MP_SHOT) await B.screenshot({ path: process.env.MP_SHOT });
      // כינוי חדש → נשמר במכשיר, מתחבר מחדש, A רואה את השם החדש
      await tap(B, '#yzMpN'); await B.evaluate(() => { document.getElementById('yzMpN').value = ''; }); await B.keyboard.type('  דנה\u202E<b>  '); await tap(B, '#yzMpNS');
      ok(await until(B, id0 => YZMP.status === 'open' && YZMP.id && YZMP.id !== id0, idB), 'שמירת כינוי → התחברות מחדש (השם נקבע בחיבור)');
      idB = (await st(B)).id; await seesGhost(A, idB);
      const lbl = (await ghostITM(A, idB) || {}).label, ls = await B.evaluate(() => localStorage.getItem('yzMpNick'));
      ok(lbl === 'דנהb' && ls === 'דנהb', `הכינוי נוקה ונשמר במכשיר ("${ls}") ומופיע אצל A ("${lbl}")`);
      ok((await st(A)).n === 1, 'אחרי החלפת כינוי A רואה רוח אחת (הישנה נמחקה)');
      // קישור שיתוף
      await B.evaluate(() => { window.__clip = null; try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) { /* */ } try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__clip = t; } }, configurable: true }); } catch (e) { /* */ } });
      await tap(B, '#yzMpSh'); await until(B, () => !document.getElementById('yzMpU').hidden && document.getElementById('yzMpMsg').textContent, null, 60000);
      const sh = await B.evaluate(() => ({ u: document.getElementById('yzMpU').value, msg: document.getElementById('yzMpMsg').textContent, clip: window.__clip })); const su = new URL(sh.u);
      ok(su.origin + su.pathname === BASE && su.searchParams.get('mp') === ROOM && su.searchParams.get('mpsrv') === SRV && [...su.searchParams.keys()].length === 2 && sh.clip === sh.u && sh.msg === 'הקישור הועתק', `קישור שיתוף: רק חדר ושרת (בלי כינוי, בלי מיקום), הועתק ללוח וגם מוצג · "${sh.msg}"`);
      // התנתקות והתחברות
      await tap(B, '#yzMpT'); ok(await until(B, () => YZMP.status === 'off' && !YZMP.ws && /כבוי/.test(document.getElementById('yzMp').textContent), null, 20000) && await until(A, () => YZMP.peers.size === 0), 'התנתק: התג "כבוי", אצל A הרוח נעלמה');
      await sleep(2500); ok((await st(B)).st === 'off' && relay.rooms.get(ROOM).ctx.getWebSockets().length === 1, 'כבוי נשאר כבוי (אין ניסיון חיבור)');
      await tap(B, '#yzMpT'); ok(await until(B, () => YZMP.status === 'open' && YZMP.id && YZMP.peers.size === 1), 'התחבר: חזר לחדר ורואה את A');
      idB = (await st(B)).id; await seesGhost(A, idB); await tap(B, '#yzMpX'); ok(await B.evaluate(() => document.getElementById('yzMpP').hidden), 'החלונית נסגרת ב-✕'); }

    // ------------------------------------------------------------ 3) תנועה: שגיאת מיקום הרוח מול האמת, קצב עדכון
    const startRec = (p, id) => p.evaluate(id => { const W = window; W.__rec = []; W.__arr = []; W.__sentS = 0; W.__on = true; const c = YZW.world.coords;
      if (id) { const o = W.__push0 = W.__push0 || YZMP.core.push; YZMP.core.push = function () { if (W.__on) W.__arr.push(Date.now()); return o.apply(this, arguments); }; }
      else { const ws = YZMP.ws; if (!ws.__wrapped) { const o = ws.send.bind(ws); ws.__wrapped = true; ws.send = s => { if (W.__on && /"t":"s"/.test(s)) W.__sentS++; return o(s); }; } }
      const f = () => { if (!W.__on) return; let x, z; if (id) { const g = YZMP.peers.get(id); if (g && g.obj) { x = g.obj.position.x; z = g.obj.position.z; } } else { x = YZW.world.player.pos.x; z = YZW.world.player.pos.z; }
        if (x != null) { const it = c.toRealITM(x, z); W.__rec.push([Date.now(), it.E, it.N]); } requestAnimationFrame(f); }; f(); W.__t0 = Date.now(); W.__f0 = YZW.world.clock.frame; }, id || null);
    const stopRec = p => p.evaluate(() => { const W = window; W.__on = false; return { rec: W.__rec, arr: W.__arr, sent: W.__sentS, dt: (Date.now() - W.__t0) / 1000, frames: YZW.world.clock.frame - W.__f0 }; });
    const measure = async (name, drive, wantKind) => {
      await startRec(A, null); await startRec(B, idA); await A.evaluate(drive);
      // נוסעים עד שעברו 12 ש' וגם לפחות 12 פריימים אצל A (המחשב עמוס → מעט פריימים)
      const t0 = Date.now(); while (Date.now() - t0 < 12000 || (await A.evaluate(() => YZW.world.clock.frame - window.__f0)) < 12) { await sleep(500); if (Date.now() - t0 > 120000) break; }
      const moveS = (Date.now() - t0) / 1000; const kind = (await ghostITM(B, idA) || {}).kind;
      await A.evaluate(() => { const G = YZW.world.G27; G.input.y = 0; G.input.x = 0; if (G.S.car) G.S.car.v = 0; });
      // עצירה: מחכים שהרוח תתיישב
      let fin = NaN; for (let i = 0; i < 60; i++) { await sleep(500); fin = await gap(A, B); if (fin < 0.3) break; }
      const a = await stopRec(A), g = await stopRec(B);
      const tr = t => { const r = a.rec; if (!r.length) return [t, NaN, NaN]; if (t <= r[0][0]) return r[0]; for (let i = 1; i < r.length; i++) if (r[i][0] >= t) { const k = (t - r[i - 1][0]) / Math.max(1, r[i][0] - r[i - 1][0]); return [t, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k, r[i - 1][2] + (r[i][2] - r[i - 1][2]) * k]; } return r[r.length - 1]; };
      const mv = g.rec.filter(s => s[0] - a.rec[0][0] < moveS * 1000);   // רק בזמן התנועה
      const errs = d => mv.map(s => { const q = tr(s[0] - d * 1000); return Math.hypot(s[1] - q[1], s[2] - q[2]); });
      let best = { d: 0, med: Infinity, max: Infinity }; for (let d = 0; d <= 4; d += 0.05) { const e = errs(d), m = med(e); if (m < best.med) best = { d, med: m, max: Math.max(...e) }; }
      const live = errs(0), dist = a.rec.length ? Math.hypot(a.rec[a.rec.length - 1][1] - a.rec[0][1], a.rec[a.rec.length - 1][2] - a.rec[0][2]) : 0;
      const gdist = g.rec.length ? Math.hypot(g.rec[g.rec.length - 1][1] - g.rec[0][1], g.rec[g.rec.length - 1][2] - g.rec[0][2]) : 0;
      const iv = []; for (let i = 1; i < g.arr.length; i++) iv.push((g.arr[i] - g.arr[i - 1]) / 1000);
      const fpsA = a.frames / a.dt, fpsB = g.frames / g.dt, hz = a.sent / a.dt, mvHz = g.arr.filter(t => t - g.arr[0] < moveS * 1000).length / moveS;
      ok(dist > 2 && gdist > 0.5 * dist && kind === wantKind, `${name}: A עבר ${dist.toFixed(1)} מ', הרוח אצל B עברה ${gdist.toFixed(1)} מ' (רוח מסוג ${kind})`);
      ok(fin < 0.3, `${name}: אחרי עצירה הרוח מתיישבת ${f2(fin)} מ' מהמיקום האמיתי`);
      ok(g.arr.length >= 0.9 * a.sent - 1 && g.arr.length <= a.sent + 1, `${name}: B קיבל ${g.arr.length} מתוך ${a.sent} עדכונים ש-A שלח`);
      // קצב: לא יותר מ-5 בשנייה, ובזמן תנועה לפחות עדכון כמעט בכל פריים כשהמכשיר איטי מ-5 פריימים בשנייה (שעון אמיתי, לא dt חתוך)
      ok(mvHz <= LIMITS.RATE_HZ * 1.15 && mvHz >= 0.7 * Math.min(LIMITS.RATE_HZ, fpsA), `${name}: קצב עדכון בזמן תנועה ${f2(mvHz)} לשנייה (A מצייר ${f2(fpsA)} פריימים בשנייה; מצופה ≈ ${f2(Math.min(LIMITS.RATE_HZ, fpsA))}, לא יותר מ-${LIMITS.RATE_HZ})`);
      info(`${name}: שגיאת מיקום הרוח מול המיקום של A באותו רגע – חציון ${f2(med(live))} מ', הגרוע ${f2(Math.max(...live))} מ' (${mv.length} דגימות, מהירות ממוצעת ${f2(dist / moveS)} מ'/ש')`);
      info(`${name}: האיחור שמתאים הכי טוב ${best.d.toFixed(2)} ש' (מתוכנן ${0.3} ש' + זמן פריים); מול המיקום של A לפני האיחור הזה – חציון ${f2(best.med)} מ', הגרוע ${f2(best.max)} מ'`);
      info(`${name}: מרווח בין עדכונים אצל B – חציון ${f2(med(iv))} ש', הארוך ${f2(Math.max(...iv))} ש'; B מצייר ${f2(fpsB)} פריימים בשנייה`);
      return { live, best, fpsA, fpsB };
    };
    if (want('move')) {
    await measure('הליכה', () => { YZW.world.G27.input.y = 1; }, 'foot');
    await A.evaluate(() => YZW.setMode('car')); await until(B, id => { const g = YZMP.peers.get(id); return !!(g && g.kind === 'car'); }, idA);
    { let d = NaN; for (let i = 0; i < 40; i++) { await sleep(500); d = await gap(A, B); if (d < 0.3) break; } ok(d < 0.3, `מעבר לרכב: הרוח אצל B הפכה לרכב ומתיישבת ${f2(d)} מ' מהמיקום האמיתי`); }
    await measure('נסיעה', () => { const G = YZW.world.G27; G.S.car.v = 10; G.input.y = 1; }, 'car');
    }

    // ------------------------------------------------------------ 4) לקוח עוין / שבור
    if (want('hostile')) { const before = await ghostITM(B, idA), r0 = await B.evaluate(() => YZMP.recv);
      await A.evaluate(() => { const w = YZMP.ws; for (const x of ['{bad', 'null', '{"t":"s","E":"x"}', '{"t":"s","E":164751,"N":9e9,"y":0}', '{"t":"s","E":164751,"N":634164,"y":null}', '{"t":"chat","text":"hi"}', '{"t":"bye","id":"' + YZMP.id + '"}']) w.send(x); });
      await sleep(1500); const after = await ghostITM(B, idA);
      ok(after && Math.hypot(after.E - before.E, after.N - before.N) < 0.5 && (await st(A)).st === 'open' && (await st(A)).id === idA, 'הודעות פגומות מ-A: הרוח אצל B לא זזה, A נשאר מחובר');
      // הודעה גדולה → השרת מנתק את A; A מתחבר מחדש לבד
      const t0 = Date.now(); await A.evaluate(n => YZMP.ws.send('x'.repeat(n)), LIMITS.MAX_MSG + 1);
      ok(await until(A, id0 => YZMP.status === 'open' && YZMP.id && YZMP.id !== id0, idA), `הודעה גדולה מדי: השרת ניתק את A, והוא התחבר מחדש לבד תוך ${((Date.now() - t0) / 1000).toFixed(1)} ש'`);
      const old = idA; idA = (await st(A)).id; ok(await seesGhost(B, idA) && await until(B, o => !YZMP.peers.has(o), old), 'אצל B: הרוח הישנה נמחקה והחדשה הופיעה (רוח אחת)');
      // הצפה
      const t1 = Date.now(); await A.evaluate(() => { for (let i = 0; i < 300; i++) { try { YZMP.ws.send('{"t":"s","E":' + (100000 + i * 500) + ',"N":634164,"y":0,"h":0,"m":"walk","v":0}'); } catch (e) { break; } } });
      ok(await until(A, id0 => YZMP.status === 'open' && YZMP.id && YZMP.id !== id0, idA), `הצפה (300 הודעות קפיצה): השרת ניתק, A חזר תוך ${((Date.now() - t1) / 1000).toFixed(1)} ש'`);
      idA = (await st(A)).id; await seesGhost(B, idA); await sleep(1500); const d = await gap(A, B);
      ok(d < 0.5 && (await st(B)).n === 1, `אחרי ההצפה הרוח של A אצל B במקום הנכון (${f2(d)} מ')`); }

    // ------------------------------------------------------------ 5) ניתוק מצד השרת, חיבור "מת"
    if (want('reconn')) { const t0 = Date.now(); relay.kick(ROOM, idB, 1012);
      ok(await until(B, id0 => YZMP.status === 'open' && YZMP.id && YZMP.id !== id0 && YZMP.peers.size === 1, idB), `השרת סגר את החיבור של B → חיבור מחדש תוך ${((Date.now() - t0) / 1000).toFixed(1)} ש', רואה את A`);
      idB = (await st(B)).id; await seesGhost(A, idB);
      // חור שחור: החיבור פתוח אבל שום דבר לא עובר. הלקוח צריך לשים לב לבד (ping בלי תשובה) ולהתחבר מחדש
      await B.evaluate(() => { YZMP.core.PING_S = 1; YZMP.core.DEAD_S = 4; }); const t1 = Date.now(); relay.freeze(ROOM, idB);
      ok(await until(B, id0 => YZMP.status === 'open' && YZMP.id && YZMP.id !== id0, idB), `חיבור "מת" (פתוח אבל שקט): B זיהה והתחבר מחדש תוך ${((Date.now() - t1) / 1000).toFixed(1)} ש' (בבדיקה הסף קוצר ל-4 ש'; בפועל 25 ש')`);
      await B.evaluate(() => { YZMP.core.PING_S = 10; YZMP.core.DEAD_S = 25; }); const old = idB; idB = (await st(B)).id;
      ok(await seesGhost(A, idB) && await until(A, o => !YZMP.peers.has(o), old, 40000), 'אצל A: הרוח ה"מתה" נעלמה (אחרי 12 ש\' בלי עדכון) והחדשה מופיעה'); }

    // ------------------------------------------------------------ 6) השרת נופל: שקט, העולם ממשיך; חוזר → מתחברים לבד
    if (want('down')) { const f0 = [(await st(A)).frame, (await st(B)).frame], nA = await A.evaluate(() => document.querySelectorAll('#yzNotices .yzN').length); const t0 = Date.now(); await relay.stop();
      ok(await until(A, () => YZMP.status === 'down') && await until(B, () => YZMP.status === 'down'), 'השרת נפל: שני הדפים במצב "מתחבר מחדש"');
      await until(A, f => YZW.world.clock.frame >= f + 3, f0[0]); await until(B, f => YZW.world.clock.frame >= f + 3, f0[1]); await sleep(4000);
      const sA = await st(A), sB = await st(B), fa = await faults(A), fb = await faults(B), nA2 = await A.evaluate(() => ({ n: document.querySelectorAll('#yzNotices .yzN').length, toast: getComputedStyle(document.getElementById('toast')).display !== 'none' ? document.getElementById('toast').textContent : '' }));
      ok(sA.frame > f0[0] + 2 && sB.frame > f0[1] + 2 && sA.ghosts === 0 && sB.ghosts === 0 && sA.n === 0, `בלי שרת: העולם ממשיך לרוץ (${sA.frame - f0[0]} / ${sB.frame - f0[1]} פריימים), הרוחות נמחקו`);
      ok(/מתחבר מחדש/.test(sA.chip) && sA.tries >= 1 && !fa.length && !fb.length && !A.errs.length && !B.errs.length && nA2.n === nA && !/חיבור|שרת|מחובר/.test(nA2.toast),
        `בלי שרת: שקט – רק התג ("${sA.chip}"), ${sA.tries} ניסיונות, 0 תקלות מודולים, 0 שגיאות JS, אין הודעה קופצת (${[...fa, ...fb, ...A.errs, ...B.errs].join(' | ') || '0'})`);
      relay = await createRelay({ port: PORT }); const t1 = Date.now();
      ok(await until(A, () => YZMP.status === 'open' && YZMP.peers.size === 1) && await until(B, () => YZMP.status === 'open' && YZMP.peers.size === 1), `השרת חזר אחרי ${((t1 - t0) / 1000).toFixed(0)} ש' → שניהם התחברו לבד ורואים זה את זה תוך ${((Date.now() - t1) / 1000).toFixed(1)} ש' (המתנה גדלה 1→30 ש')`);
      idA = (await st(A)).id; idB = (await st(B)).id; }

    // ------------------------------------------------------------ 7) חדר מלא (B יוצא, החדר מתמלא, B מנסה לחזור)
    if (want('full')) { await B.evaluate(() => YZMP.setOn(false)); await until(A, () => YZMP.peers.size === 0);
      const bots = []; for (let i = 0; i < LIMITS.MAX_PLAYERS - 1; i++) bots.push(await bot(ROOM, 'בוט' + i));
      ok(bots.every(c => c.hi) && relay.rooms.get(ROOM).ctx.getWebSockets().length === LIMITS.MAX_PLAYERS, `החדר מולא ל-${LIMITS.MAX_PLAYERS} (דף אחד + ${bots.length} לקוחות בדיקה)`);
      const c0 = relay.stats.conns; await B.evaluate(() => { window.__sts = []; window.__stT = setInterval(() => { const s = YZMP.status; if (window.__sts[window.__sts.length - 1] !== s) window.__sts.push(s); }, 30); YZMP.setOn(true); });
      ok(await until(B, () => YZMP.status === 'full' && /החדר מלא/.test(document.getElementById('yzMp').textContent)), 'דף שמנסה להיכנס לחדר מלא: התג "החדר מלא"');
      const f0 = (await st(B)).frame; await until(B, f => YZW.world.clock.frame >= f + 3, f0); const sB = await st(B), fb = await faults(B), next = await B.evaluate(() => YZMP.nextMs);
      ok(sB.st === 'full' && sB.frame >= f0 + 3 && !fb.length && sB.n === 0 && next === 60000, `חדר מלא: העולם ממשיך לרוץ, בלי תקלות, ניסיון חוזר בעוד ${next / 1000} ש' (${fb.join(' | ') || '0'})`);
      ok((await st(A)).st === 'open' && (await st(A)).id === idA && bots.every(c => c.ws.readyState === 1), 'הניסיון העודף לא הפריע למי שכבר בחדר');
      // הניסיון החוזר (אחרי דקה) קורה באמת, והתג נשאר "מלא" – לא מהבהב ל"מתחבר…"
      const t0 = Date.now(); while (relay.stats.conns < c0 + 2 && Date.now() - t0 < 100000) await sleep(1000); await sleep(1500);
      const seq = await B.evaluate(() => { clearInterval(window.__stT); return window.__sts; });
      ok(relay.stats.conns >= c0 + 2 && seq.includes('full') && seq.slice(seq.indexOf('full')).every(x => x === 'full'), `חדר מלא: ניסיון חוזר לבד אחרי ${((Date.now() - t0) / 1000).toFixed(0)} ש', והתג נשאר "מלא" (רצף מצבים: ${seq.join(' → ')})`);
      for (const c of bots) c.ws.close(); await sleep(300); await B.evaluate(() => { YZMP.setOn(false); YZMP.setOn(true); });
      ok(await until(B, () => YZMP.status === 'open' && YZMP.id && YZMP.peers.size === 1), 'התפנה מקום → B נכנס ורואה את A'); idB = (await st(B)).id; await seesGhost(A, idB); }

    // ------------------------------------------------------------ 8) GPS: המיקום האמיתי לא משודר
    const X = await newPage({ geolocation: { latitude: 31.79472, longitude: 34.64083, accuracy: 8 }, permissions: ['geolocation'] });
    if (want('gps')) { await load(X, mpq('ג׳י־פי־אס') + '&gps=1'); await until(X, () => YZMP.status === 'open' && YZMP.id);
      const placed = await until(X, () => /התחלת במיקום|מחוץ לאזור|לא קיבלתי|אין GPS/.test((document.getElementById('toast') || {}).textContent || ''), null, 90000);
      const g0 = await X.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
      // כשהמחשב עמוס ה-GPS המדומה של הדפדפן לא עונה תוך 15 ש' ("לא קיבלתי מיקום"). אז קוראים ישירות לאותה פונקציה שה-GPS קורא לה.
      if (!/התחלת במיקום/.test(g0)) { info(`ה-GPS המדומה של הדפדפן לא ענה ("${g0}") – מציבים ישירות עם G27.spawnAtLatLon (אותה פונקציה)`); await X.evaluate(() => YZW.world.G27.spawnAtLatLon(31.79472, 34.64083, 8)); await until(X, f => YZW.world.clock.frame >= f + 2, (await st(X)).frame); }
      const g = await X.evaluate(() => { const it = YZW.world.coords.toRealITM(YZW.world.player.pos.x, YZW.world.player.pos.z), w = ITM.wgs84ToItm(31.79472, 34.64083); return { d: Math.hypot(it.E - w.E, it.N - w.N), toast: document.getElementById('toast').textContent, muted: YZMP.muted, id: YZMP.id, chip: document.getElementById('yzMp').textContent }; });
      info(`GPS מדומה (31.79472, 34.64083): השחקן הוצב ${g.d.toFixed(0)} מ' מהנקודה · "${g.toast}"`);
      ok(placed && g.d < 60, `GPS: השחקן באמת הוצב במיקום ה"אמיתי" (${g.d.toFixed(0)} מ' ממנו) – כלומר יש מה להדליף`);
      await sleep(6000); await until(X, f => YZW.world.clock.frame >= f + 5, (await st(X)).frame);
      const sock = relay.rooms.get(ROOM).ctx.getWebSockets().find(s => s.att && s.att.id === g.id), peersA = await A.evaluate(() => [...YZMP.peers.values()].map(p => p.label));
      ok(sock && !sock.att.s && g.muted, 'GPS פעיל: השרת לא קיבל מהדף הזה אף מיקום');
      ok(peersA.length === 1 && (await st(X)).n === 2 && /לא משדר \(GPS\)/.test(g.chip), `GPS פעיל: אצל A אין רוח חדשה (רואה ${peersA.length}); הדף עצמו רואה ${(await st(X)).n}; התג: "${g.chip}"`);
      await tap(X, '#yzMp'); ok(await X.evaluate(() => /המיקום שלך לא נשלח לחדר/.test(document.getElementById('yzMpP').textContent)), 'GPS פעיל: החלונית מסבירה שהמיקום לא נשלח'); }

    // ------------------------------------------------------------ 9) קישור לא תקין: לא מנסים להתחבר בכלל
    if (want('bad')) { const c0 = relay.stats.conns + relay.stats.rejected; await load(X, '&mp=' + encodeURIComponent('שם עם רווח') + '&mpsrv=' + encodeURIComponent(SRV)); await sleep(2500); const s1 = await st(X);
      ok(s1.st === 'bad' && /קישור לא תקין/.test(s1.chip) && relay.stats.conns + relay.stats.rejected === c0, `שם חדר לא תקין: התג "${s1.chip}", 0 ניסיונות חיבור`); }

    // ------------------------------------------------------------ 10) סיום: A סוגר את הדף, B נשאר לבד; אין תקלות
    if (want('end')) { const fa = await faults(A), ea = A.errs.slice(); await A.context().close();
      ok(await until(B, () => YZMP.peers.size === 0 && /לבד בחדר/.test(document.getElementById('yzMp').textContent)), 'A סגר את הדף → אצל B הרוח נמחקה והתג "לבד בחדר"');
      const fb = await faults(B), ob = await others(B); ok(!fa.length && !fb.length && !ea.length && !B.errs.length, `כל הריצה: 0 תקלות של המודול, 0 שגיאות JS (${[...fa, ...fb, ...ea, ...B.errs].join(' | ') || '0'})`);
      if (ob.length) console.log('  מידע: תקלות של מודולים אחרים בדף B (לא נספרות כאן; בדרך כלל חריגת זמן באתחול כשהמחשב עמוס): ' + ob.join(', '));
      await B.evaluate(() => YZW.enable('multiplayer', false, true)); await sleep(800);
      ok(await B.evaluate(() => YZMP.status === 'off' && !YZMP.ws && !document.getElementById('yzMp') && !document.getElementById('yzMpP') && !document.getElementById('yzMpCss')), 'כיבוי המודול: החיבור נסגר, התג, החלונית והעיצוב הוסרו'); }
  } catch (e) { console.error('FAIL exception', e); fail++; }
  await done(fail ? 1 : 0);
})();
