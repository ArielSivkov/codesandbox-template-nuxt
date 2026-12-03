// בדיקת קצה-לקצה בלי דפדפן: לקוחות WebSocket אמיתיים (ה-WebSocket המובנה של node) מול הממסר המקומי
// twin/servers/esh27-mp/local-relay.mjs, שמריץ את worker.js האמיתי (ניתוב, בדיקת מקור, ניקוי, מגבלות, Room).
// test-mp.js בודק את אותה לוגיקה עם שקעים מדומים; כאן עוברים בייטים אמיתיים על TCP (לחיצת יד, מסגרות, סגירות).
// node twin/integration/tools/test-mp-relay.js   (קוד יציאה 1 בכישלון). פורט: אקראי פנוי (0) – לא מתנגש בריצות אחרות.
const path = require('path');
const { pathToFileURL } = require('url');
const MP = require(path.join(__dirname, '..', 'world', 'adapters', '65-multiplayer.js'));
let fail = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ORIGIN = 'http://localhost:8940', base = { t: 's', E: 164751.2, N: 634164, y: 3, h: 1, m: 'car', v: 8 };

(async () => {
  const { createRelay } = await import(pathToFileURL(path.join(__dirname, '..', '..', 'servers', 'esh27-mp', 'local-relay.mjs')).href);
  const { LIMITS } = await import(pathToFileURL(path.join(__dirname, '..', '..', 'servers', 'esh27-mp', 'worker.js')).href);
  const relay = await createRelay({ port: 0 });
  // לקוח בדיקה: אוסף הודעות, זוכר קוד סגירה
  const bot = (room, name, origin = ORIGIN, rawPath, maxMs = 3000) => new Promise(res => {
    const ws = new WebSocket(relay.url + (rawPath || '/room/' + encodeURIComponent(room) + (name == null ? '' : '?n=' + encodeURIComponent(name))), origin ? { headers: { origin } } : undefined);
    const c = { ws, in: [], open: false, closed: null, of: t => c.in.filter(o => o.t === t), send: o => ws.send(typeof o === 'string' ? o : JSON.stringify(o)),
      wait: async (f, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await sleep(10); } return !!f(); } };
    ws.onmessage = e => { try { c.in.push(JSON.parse(e.data)); } catch (x) { c.in.push({ t: '?', raw: e.data }); } };
    ws.onopen = () => { c.open = true; }; ws.onerror = () => { }; ws.onclose = e => { c.closed = e.code || 1006; res(c); };
    const t0 = Date.now(); (function poll() { if (c.of('hi').length || c.of('full').length || c.closed || Date.now() - t0 > maxMs) return res(c); setTimeout(poll, 5); })();
  });
  try {
    // ---- HTTP ולחיצת יד: אותה טבלה שהיינו מצפים לה מהפריסה
    const h = await fetch(relay.url.replace('ws:', 'http:') + '/health').then(r => r.json());
    ok(h.ok === true && h.rate === LIMITS.RATE_HZ && h.max === LIMITS.MAX_PLAYERS, `HTTP /health → rate ${h.rate}, max ${h.max}`);
    ok((await fetch(relay.url.replace('ws:', 'http:') + '/room/a')).status === 426 && (await fetch(relay.url.replace('ws:', 'http:') + '/x')).status === 404, 'HTTP: חדר בלי שדרוג → 426, נתיב אחר → 404');
    const HS = [['מקור שלנו (localhost) + חדר בעברית', 'שון', ORIGIN, null, true], ['מקור githack', 'a', 'https://raw.githack.com', null, true], ['מקור esh27.com', 'a', 'https://world.esh27.com', null, true],
      ['מקור זר', 'a', 'https://evil.example', null, false], ['מקור מתחזה (esh27.com.evil)', 'a', 'https://esh27.com.evil.example', null, false], ['http במקום https', 'a', 'http://esh27.com', null, false], ['בלי מקור', 'a', '', null, false],
      ['שם חדר עם רווח', 'a b', ORIGIN, null, false], ['שם חדר ארוך מ-32', 'a'.repeat(33), ORIGIN, null, false], ['קידוד שבור בנתיב', null, ORIGIN, '/room/%E0%A4%A', false], ['נתיב עמוק', null, ORIGIN, '/room/a/b', false]];
    let good = 0; const bad = [];
    for (const [what, room, origin, raw, want] of HS) { const c = await bot(room, 'x', origin, raw, want ? 3000 : 700); const got = c.of('hi').length === 1; if (got === want) good++; else bad.push(what); if (c.open) c.ws.close(); }
    ok(good === HS.length, `לחיצת יד: ${good}/${HS.length} מקרים (מקור, שם חדר, נתיב)` + (bad.length ? ' – נכשלו: ' + bad.join(', ') : ''));
    ok(relay.stats.rejected === HS.filter(x => !x[4]).length, `הממסר דחה ${relay.stats.rejected} ניסיונות לפני שדרוג (לא נוצר חדר בשבילם)`);
    await sleep(100); ok(relay.rooms.size === 0, 'אחרי שכולם יצאו לא נשאר אף חדר בזיכרון');

    // ---- שני שחקנים
    const A = await bot('חדר', 'אריאל'), B = await bot('חדר', '  <b>שון\u202E</b>  ');
    const hiA = A.of('hi')[0], hiB = B.of('hi')[0];
    ok(hiA && hiB && /^[0-9a-f]{8}$/.test(hiA.id) && hiA.id !== hiB.id && hiA.room === 'חדר' && hiA.peers.length === 0 && hiB.peers.length === 0, 'הצטרפות: לכל אחד מזהה משלו מהשרת, החדר בעברית עובר שלם');
    ok(hiB.nm === 'bשון/b', `כינוי מנוקה בשרת: "${hiB.nm}"`);
    A.send(Object.assign({}, base, { evil: '<script>', id: hiB.id, nm: 'מתחזה' }));
    ok(await B.wait(() => B.of('s').length === 1), 'עדכון של A מגיע ל-B');
    const m = B.of('s')[0]; ok(m && m.id === hiA.id && m.nm === 'אריאל' && m.E === 164751.2 && m.m === 'car' && !('evil' in m), 'ההודעה שהופצה: מזהה ושם מהשרת (לא מה שהלקוח טען), בלי שדות זרים');
    ok(A.of('s').length === 0, 'השולח לא מקבל את עצמו');
    // קצב: 5 הודעות ברצף → רק הראשונה מופצת (120 מ"ש בין הודעות)
    await sleep(LIMITS.MIN_GAP_MS + 30); const s0 = B.of('s').length; for (let i = 0; i < 5; i++) A.send(Object.assign({}, base, { E: base.E + i })); await sleep(150);
    ok(B.of('s').length === s0 + 1 && B.of('s').slice(-1)[0].E === base.E, `5 הודעות ברצף → הופצה 1 (מגבלת ${LIMITS.MIN_GAP_MS} מ"ש); A לא נותק: ${!A.closed}`);
    // קצב תקין: 5 בשנייה במשך שנייה → כולן עוברות
    const s1 = B.of('s').length; for (let i = 0; i < 5; i++) { await sleep(200); A.send(Object.assign({}, base, { E: base.E + 10 + i })); } await sleep(100);
    ok(B.of('s').length >= s1 + 4, `5 הודעות במרווח 200 מ"ש (הקצב של הלקוח) → הופצו ${B.of('s').length - s1}/5 (מותר לאבד אחת כשהמחשב עמוס והמרווח מתכווץ)`);
    // הודעות פגומות: לא מופצות, לא מנתקות
    const s2 = B.of('s').length; await sleep(LIMITS.MIN_GAP_MS + 30);
    for (const x of ['{bad', 'null', '[]', JSON.stringify({ t: 's', E: 'x' }), JSON.stringify(Object.assign({}, base, { N: 1e9 })), JSON.stringify(Object.assign({}, base, { y: null })), JSON.stringify({ t: 'chat', text: 'שלום' })]) A.send(x);
    A.send('{"t":"ping"}'); ok(await A.wait(() => A.of('pong').length === 1) && B.of('s').length === s2 && !A.closed, 'JSON שבור / ערכים מחוץ לתחום / סוג לא מוכר: לא מופץ, החיבור נשאר (ping עדיין נענה)');
    // מצטרף שלישי מקבל את המצב האחרון של A; גם אחרי "שינה" של החדר
    relay.hibernate('חדר'); const C = await bot('חדר', 'ג');
    ok(C.of('hi')[0].peers.length === 1 && C.of('hi')[0].peers[0].id === hiA.id && C.of('hi')[0].peers[0].nm === 'אריאל', 'אחרי "שינה" של החדר: מצטרף חדש רואה את A שעומד במקום (ו-B, שלא שלח מיקום, לא מופיע)');
    C.ws.close(); ok(await A.wait(() => A.of('bye').some(b => b.id === C.of('hi')[0].id)), 'יציאה רגילה → bye לשאר');
    // הודעה גדולה מדי → ניתוק 1009
    const D = await bot('חדר', 'ד'); D.send(Object.assign({}, base)); await B.wait(() => B.of('s').some(x => x.id === D.of('hi')[0].id));
    D.send('x'.repeat(LIMITS.MAX_MSG + 1)); ok(await D.wait(() => D.closed) && D.closed === 1009 && await B.wait(() => B.of('bye').some(b => b.id === D.of('hi')[0].id)), `הודעה של ${LIMITS.MAX_MSG + 1} תווים → השרת סוגר (קוד ${D.closed}) ושולח bye`);
    const D2 = await bot('חדר', 'ד2'); D2.send('x'.repeat(200000)); ok(await D2.wait(() => D2.closed) && D2.closed === 1009, `הודעה של 200,000 תווים → נסגר (קוד ${D2.closed})`);
    const D3 = await bot('חדר', 'ד3'); D3.ws.send(new Uint8Array([1, 2, 3])); ok(await D3.wait(() => D3.closed) && D3.closed === 1009, `הודעה בינארית → נסגר (קוד ${D3.closed})`);
    // הצפה → ניתוק 4008, והאחרים לא קיבלו ממנה כלום
    const F = await bot('חדר', 'מציף'); const s3 = B.of('s').length; for (let i = 0; i < 200; i++) { try { F.send(Object.assign({}, base, { E: 100000 + i * 1000 })); } catch (e) { break; } }
    ok(await F.wait(() => F.closed) && F.closed === 4008, `200 הודעות ברצף → השרת סוגר (קוד ${F.closed})`);
    await sleep(100); ok(B.of('s').length - s3 <= 1, `מתוך 200 הודעות "קפיצה" של המציף הגיעו ל-B ${B.of('s').length - s3} (לכל היותר 1)`);
    // ניתוק פתאומי (בלי מסגרת סגירה) → bye
    const G = await bot('חדר', 'נעלם'); G.send(Object.assign({}, base)); await sleep(50); relay.freeze('חדר', G.of('hi')[0].id);   // לא עובר – אז סוגרים את הצינור מהצד שלנו
    relay.rooms.get('חדר').ctx.getWebSockets().find(s => s.att && s.att.id === G.of('hi')[0].id).sock.destroy();
    ok(await B.wait(() => B.of('bye').some(b => b.id === G.of('hi')[0].id)), 'חיבור שנקרע בלי סגירה מסודרת → bye לשאר');
    // השרת מנתק שחקן (כמו פריסה מחדש) → הלקוח רואה סגירה, יכול להתחבר שוב ומקבל מזהה חדש
    relay.kick('חדר', hiB.id); ok(await B.wait(() => B.closed), `ניתוק מצד השרת מגיע ללקוח (קוד ${B.closed})`);
    const B2 = await bot('חדר', 'שון'); ok(B2.of('hi')[0].id !== hiB.id && B2.of('hi')[0].peers.some(p => p.id === hiA.id), 'התחברות מחדש: מזהה חדש, ורואה מיד את A');
    // חדר מלא
    const room2 = []; for (let i = 0; i < LIMITS.MAX_PLAYERS; i++) room2.push(await bot('מלא', 'p' + i));
    ok(room2.every(c => c.of('hi').length === 1), `${LIMITS.MAX_PLAYERS} שחקנים נכנסו לחדר`);
    const X = await bot('מלא', 'עודף'); await X.wait(() => X.closed);
    ok(X.of('full').length === 1 && X.of('full')[0].max === LIMITS.MAX_PLAYERS && X.closed === 4001 && X.of('hi').length === 0, `שחקן מס' ${LIMITS.MAX_PLAYERS + 1}: הודעת full וסגירה ${X.closed}`);
    ok(room2.every(c => !c.closed && c.of('bye').length === 0), 'הניסיון העודף לא הפריע למי שבחדר (אף bye, אף ניתוק)');
    room2[0].ws.close(); await sleep(150); const Y = await bot('מלא', 'נכנס'); ok(Y.of('hi').length === 1, 'אחד יצא → יש מקום למצטרף חדש');
    ok((await bot('אחר', 'z')).of('hi')[0].peers.length === 0, 'חדרים מבודדים: חדר אחר לא רואה אף אחד');
    // ---- תנועה דרך הממסר: שולח עם קצב השליחה של הלקוח (shouldSend), מקבל עם קוד ההחלקה של הלקוח (push/prune/sample) ב-~60 דגימות בשנייה.
    // זו המדידה של "כמה רחוק הרוח מהאמת" בלי תלות ברינדור: בדפדפן של הבדיקות (רינדור תוכנה) יש פחות מ-5 פריימים בשנייה.
    const motion = async (name, speed, R, secs) => {
      const room = 'תנועה-' + Math.round(speed * 10), Sx = await bot(room, 'שולח'), Rx = await bot(room, 'מקבל');
      const t0 = performance.now(), T = () => (performance.now() - t0) / 1000, w = speed / R, truth = t => ({ E: 164700 + R * Math.cos(w * t), N: 634100 + R * Math.sin(w * t), h: w * t });
      const buf = [], arr = [], sentAt = [], live = [], comp = []; let last = null, lastT = -9;
      Rx.ws.onmessage = e => { const o = JSON.parse(e.data); if (o.t !== 's') return; const st = MP.clean(o); if (st) { MP.push(buf, T(), st); arr.push(T()); } };
      const tick = setInterval(() => { const t = T(), p = truth(t), st = { t: 's', E: Math.round(p.E * 10) / 10, N: Math.round(p.N * 10) / 10, y: 0, h: Math.round(MP.wrap(p.h) * 1000) / 1000, m: speed > 3 ? 'car' : 'walk', v: speed, w: 0 };
        if (MP.shouldSend(last, st, t - lastT)) { Sx.send(st); last = st; lastT = t; sentAt.push(t); }
        if (t < 1.5) return; const rt = t - MP.DELAY; MP.prune(buf, rt); const q = MP.sample(buf, rt); if (!q) return; const a = truth(t), c = truth(rt);
        live.push(Math.hypot(q.E - a.E, q.N - a.N)); comp.push(Math.hypot(q.E - c.E, q.N - c.N)); }, 16);
      await sleep(secs * 1000); clearInterval(tick); await sleep(150); Sx.ws.close(); Rx.ws.close();
      const srt = a => a.slice().sort((x, y) => x - y), md = a => srt(a)[a.length >> 1], mx = a => Math.max(...a), lat = arr.map((t, i) => (t - sentAt[i]) * 1000).filter(x => x === x), iv = arr.slice(1).map((t, i) => t - arr[i]);
      const r = { sent: sentAt.length, recv: arr.length, hz: arr.length / secs, live: [md(live), mx(live)], comp: [md(comp), mx(comp)], lat: [md(lat), mx(lat)], iv: [md(iv), mx(iv)], n: live.length };
      console.log(`  מדידה: ${name} (${speed} מ'/ש', מעגל ${R} מ', ${secs} ש', ${r.n} דגימות): הרוח מול המיקום של השולח באותו רגע – חציון ${r.live[0].toFixed(2)} מ', הגרוע ${r.live[1].toFixed(2)} מ'; מול המיקום שלו לפני ${MP.DELAY} ש' (האיחור המתוכנן) – חציון ${r.comp[0].toFixed(2)} מ', הגרוע ${r.comp[1].toFixed(2)} מ'`);
      console.log(`  מדידה: ${name}: ${r.recv}/${r.sent} עדכונים הגיעו, ${r.hz.toFixed(2)} לשנייה, מרווח חציון ${(r.iv[0] * 1000).toFixed(0)} מ"ש (הארוך ${(r.iv[1] * 1000).toFixed(0)}); זמן מעבר שולח→ממסר→מקבל חציון ${r.lat[0].toFixed(1)} מ"ש, הארוך ${r.lat[1].toFixed(1)} מ"ש (אותו מחשב, בלי רשת)`);
      return r; };
    const walk = await motion('הליכה', 1.4, 30, 8), car = await motion('נסיעה', 15, 40, 8);
    for (const [name, r, v] of [['הליכה', walk, 1.4], ['נסיעה', car, 15]]) {
      ok(r.recv >= 0.9 * r.sent && r.hz <= LIMITS.RATE_HZ * 1.1 && r.hz >= 0.6 * LIMITS.RATE_HZ, `${name} דרך הממסר: ${r.recv}/${r.sent} עדכונים הגיעו, ${r.hz.toFixed(2)} לשנייה (הלקוח שולח עד ${LIMITS.RATE_HZ}; השרת לא זרק אותם כ"מהר מדי")`);
      ok(r.comp[0] < Math.max(0.15, v * 0.05) && r.live[0] > v * MP.DELAY * 0.5 && r.live[0] < v * MP.DELAY * 2, `${name}: הרוח מציגה את השולח כפי שהיה לפני ~${MP.DELAY} ש' – חציון ${r.comp[0].toFixed(2)} מ' מהמיקום ההוא (סף ${Math.max(0.15, v * 0.05).toFixed(2)}), ${r.live[0].toFixed(2)} מ' מאחורי המיקום העכשווי (≈ מהירות × איחור = ${(v * MP.DELAY).toFixed(2)})`); }
    const before = relay.rooms.size; await relay.stop();
    const down = await bot('חדר', 'x', ORIGIN, null, 700); ok(!down.open && down.of('hi').length === 0, `הממסר נעצר (${before} חדרים נסגרו) → ניסיון חיבור נכשל בשקט`);
  } catch (e) { console.error('FAIL exception', e); fail++; try { await relay.stop(); } catch (x) { /* */ } }
  console.log(`\n${n - fail}/${n} עברו`); process.exit(fail ? 1 : 0);
})();
