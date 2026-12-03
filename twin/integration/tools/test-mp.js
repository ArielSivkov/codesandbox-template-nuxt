// בדיקות לוגיקה: מרובה משתתפים (החלקה, המתנה גדלה, ניקוי), מבוקש (כוכבים, דעיכה, שרשרת), ושרת esh27-mp עם שקעים מדומים.
// node twin/integration/tools/test-mp.js   (קוד יציאה 1 בכישלון)
const path = require('path');
const W = path.join(__dirname, '..', 'world', 'adapters');
const MP = require(path.join(W, '65-multiplayer.js')), WN = require(path.join(W, '66-wanted.js'));
let fail = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// ---------------------------------------------------------------- זוויות
ok(near(MP.wrap(3 * Math.PI), -Math.PI) || near(MP.wrap(3 * Math.PI), Math.PI), 'wrap 3π → ±π');
ok(near(MP.lerpAngle(3.0, -3.0, 0.5), Math.PI, 0.01) || near(Math.abs(MP.lerpAngle(3.0, -3.0, 0.5)), Math.PI, 0.01), 'זווית: 3.0→−3.0 עוברת דרך π (הדרך הקצרה), לא דרך 0');
ok(near(MP.lerpAngle(0.2, 0.6, 0.25), 0.3), 'זווית: אינטרפולציה רגילה');

// ---------------------------------------------------------------- ניקוי
const base = { E: 164751, N: 634164, y: 3, h: 1, m: 'car', v: 8, nm: 'שון' };
ok(MP.clean(base) && MP.clean(base).m === 'car', 'מצב תקין עובר');
ok(MP.clean(Object.assign({}, base, { E: NaN })) === null && MP.clean(Object.assign({}, base, { N: 1e9 })) === null && MP.clean(null) === null, 'NaN / מחוץ לתחום / null נדחים');
ok(MP.clean(Object.assign({}, base, { m: 'tank' })).m === 'walk' && MP.clean(Object.assign({}, base, { w: 9 })).w === 0, 'מצב לא מוכר → רגלי; כוכבים מחוץ לתחום → 0');
ok(MP.clean(Object.assign({}, base, { nm: 'x'.repeat(99) })).nm.length === 24, 'שם נחתך ל-24');

// ---------------------------------------------------------------- החלקה (5 פעמים בשנייה)
const buf = []; for (let i = 0; i <= 5; i++) MP.push(buf, i * 0.2, MP.clean({ E: 164700 + i * 2, N: 634100, y: 0, h: 0, m: 'walk', v: 10 }));   // 10 מ'/ש' מזרחה
let s = MP.sample(buf, 0.5); ok(near(s.E, 164705, 1e-6) && s.ext === 0, `באמצע בין דגימות: E=${s.E} (מצופה 164705)`);
s = MP.sample(buf, -1); ok(s.E === 164700, 'לפני הדגימה הראשונה: נשאר בראשונה');
s = MP.sample(buf, 1.2); ok(near(s.E, 164712, 1e-6) && near(s.ext, 0.2), `המשך קצר אחרי האחרונה (0.2 ש'): E=${s.E.toFixed(2)} (מצופה 164712)`);
s = MP.sample(buf, 5); ok(near(s.E, 164710 + 10 * MP.EXTRAP, 1e-6), `המשך מוגבל ל-${MP.EXTRAP} ש' ואז עצירה: E=${s.E.toFixed(2)}`);
// הגעה לא סדירה (רעד רשת): זמנים לא עולים מתוקנים
const jb = []; MP.push(jb, 1, MP.clean(base)); MP.push(jb, 1, MP.clean(Object.assign({}, base, { E: base.E + 1 }))); ok(jb[1].t > jb[0].t, 'זמן הגעה כפול מתוקן (עולה ממש)');
// קפיצה במפה (מעבר מקום) – לא "עפים" באמצע
const kb = []; MP.push(kb, 0, MP.clean(base)); MP.push(kb, 0.2, MP.clean(Object.assign({}, base, { E: base.E + 5000 })));
s = MP.sample(kb, 0.05); ok(s.E === base.E, 'קפיצה של 5 ק"מ: אין מיקום ביניים'); s = MP.sample(kb, 0.5); ok(s.E === base.E + 5000, 'קפיצה: אין המשך תנועה אחרי');
// כיוון בהחלקה
const hb = []; MP.push(hb, 0, MP.clean(Object.assign({}, base, { h: 3.0 }))); MP.push(hb, 0.2, MP.clean(Object.assign({}, base, { h: -3.0 })));
s = MP.sample(hb, 0.1); ok(Math.abs(Math.abs(s.h) - Math.PI) < 0.01, `כיוון באמצע 3.0→−3.0: ${s.h.toFixed(3)} (±π)`);
// גיזום
const pb = buf.slice(); MP.prune(pb, 0.75); ok(pb.length >= 2 && pb[0].t <= 0.75 && pb[1].t > 0.75, `גיזום משאיר את הדגימה שלפני זמן ההצגה (${pb.length} נשארו)`);
ok(MP.sample(pb, 0.7).E === MP.sample(buf, 0.7).E, 'גיזום לא משנה את התוצאה');
// תקרת חוצץ
const big = []; for (let i = 0; i < 100; i++) MP.push(big, i, MP.clean(base)); ok(big.length === MP.MAXBUF, 'חוצץ מוגבל ל-' + MP.MAXBUF);
// סימולציה: רוח שנעה במעגל, חבילות 5 בשנייה עם רעד ±40 מ"ש ואיבוד 10% → שגיאת מיקום מול האמת בזמן ההצגה
function circ(JIT) { const R = 30, w = 0.5, truth = t => ({ E: 164700 + R * Math.cos(w * t), N: 634100 + R * Math.sin(w * t) }); const b = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pk = []; for (let t = 0; t < 20; t += 0.2) { if (rnd() < 0.1) continue; const p = truth(t); pk.push({ at: t + 0.05 + (rnd() - 0.5) * 2 * JIT, s: MP.clean({ E: p.E, N: p.N, y: 0, h: 0, m: 'walk', v: R * w }) }); }
  // כמו בלקוח: בכל פריים (60 לשנייה) מכניסים את מה שהגיע, גוזמים, ודוגמים בזמן ההצגה = עכשיו − DELAY
  let mx = 0, sum = 0, k = 0, j = 0; for (let t = 0; t < 19; t += 1 / 60) { while (j < pk.length && pk[j].at <= t) { MP.push(b, pk[j].at, pk[j].s); j++; } if (t < 2) continue;
    const rt = t - MP.DELAY; MP.prune(b, rt); const q = MP.sample(b, rt), p = truth(rt - 0.05); const e = Math.hypot(q.E - p.E, q.N - p.N); mx = Math.max(mx, e); sum += e; k++; }
  return { mx, avg: sum / k }; }
{ const a = circ(0), b2 = circ(0.04);
  ok(a.mx < 0.2, `החלקה במעגל (15 מ'/ש', 10% חבילות אבדו, בלי רעד): ממוצע ${a.avg.toFixed(3)} מ', מרבי ${a.mx.toFixed(3)} מ' (< 0.2 = קשת של חבילה שאבדה)`);
  ok(b2.mx < 0.8, `אותו דבר עם רעד ±40 מ"ש בזמן ההגעה: ממוצע ${b2.avg.toFixed(3)} מ', מרבי ${b2.mx.toFixed(3)} מ' (< 0.8 ≈ רעד×מהירות 0.6 + קשת)`); }

// ---------------------------------------------------------------- המתנה גדלה ושליחה
ok(MP.backoff(0, 0.5) === 1000 && MP.backoff(3, 0.5) === 8000 && MP.backoff(10, 0.5) === 30000, 'המתנה: 1, 8, ותקרה 30 ש\'');
ok(MP.backoff(0, 0) === 750 && MP.backoff(0, 1) === 1250, 'המתנה: פיזור ±25%');
const a0 = { E: 1, N: 2, y: 0, h: 0, m: 'walk', w: 0 };
ok(MP.shouldSend(null, a0, 0.2) && !MP.shouldSend(a0, Object.assign({}, a0, { E: 5 }), 0.1), 'שליחה: לא מהר מ-5 בשנייה');
ok(!MP.shouldSend(a0, a0, 0.5) && MP.shouldSend(a0, a0, 2), 'עומד במקום: רק סימן חיים כל 2 ש\'');
ok(MP.shouldSend(a0, Object.assign({}, a0, { m: 'car' }), 0.2) && MP.shouldSend(a0, Object.assign({}, a0, { h: 0.1 }), 0.2), 'שינוי מצב / כיוון נשלח');
// ---------------------------------------------------------------- קישור, שרת מותר, תג, שיתוף
ok(MP.srvOk(MP.DEFAULT_SRV) && MP.srvOk('wss://mp.esh27.com') && MP.srvOk('ws://127.0.0.1:8611') && MP.srvOk('ws://localhost:1/x'), 'שרת מותר: ברירת המחדל, esh27.com, המחשב הזה');
ok(!MP.srvOk('wss://evil.example') && !MP.srvOk('ws://esh27-mp.ariel-sivkov.workers.dev') && !MP.srvOk('wss://ariel-sivkov.workers.dev.evil.com') && !MP.srvOk('wss://esh27.com@evil.com') && !MP.srvOk('wss://127.0.0.1.evil.com') && !MP.srvOk('javascript:1') && !MP.srvOk(null),
  'שרת זר / לא מוצפן / כתובת מתחזה נדחים (קישור עם ?mpsrv= לא יכול לשלוח מיקום לשרת של מישהו אחר)');
ok(MP.label('open', 0) === 'לבד בחדר' && MP.label('open', 2) === '3 בחדר' && MP.label('down', 0) === 'מתחבר מחדש…' && MP.label('off', 0) === 'כבוי' && MP.label('full', 0) === 'החדר מלא' && MP.label('bad', 0) === 'קישור לא תקין' && MP.label('connecting', 0) === 'מתחבר…',
  'תג: מחובר (כמה בחדר) / לבד / מתחבר מחדש / כבוי / מלא / קישור לא תקין');
ok(/GPS/.test(MP.label('open', 1, true)) && !/GPS/.test(MP.label('open', 1, false)), 'תג: כשה-GPS פעיל כתוב שלא משדרים');
{ const u = new URL(MP.shareUrl('https://raw.githack.com/a/b/world/index.html?auto&mp=x&mpn=' + encodeURIComponent('אריאל') + '&at=164751,634164&gps=1#h', 'שון', MP.DEFAULT_SRV));
  ok(u.searchParams.get('mp') === 'שון' && [...u.searchParams.keys()].length === 1 && !u.hash && u.pathname === '/a/b/world/index.html', 'קישור שיתוף: רק החדר – בלי כינוי, בלי מיקום (at), בלי gps');
  ok(new URL(MP.shareUrl('http://localhost:1/w/?mp=x', 'x', 'ws://127.0.0.1:8611')).searchParams.get('mpsrv') === 'ws://127.0.0.1:8611', 'קישור שיתוף: שרת שהוחלף נשמר בקישור'); }
ok(!MP.linkDead(MP.DEAD_S - 0.1) && MP.linkDead(MP.DEAD_S) && MP.DEAD_S > 2 * MP.PING_S, 'חיבור מת: רק אחרי DEAD_S שניות שקט, ו-DEAD_S גדול משני ping');
ok(MP.clean(Object.assign({}, base, { nm: 'א\u202Eב<i>' })).nm === 'אבi', 'שם שהגיע משחקן אחר מנוקה גם בלקוח (תווי כיוון, HTML)');
ok(MP.kind('car') === 'car' && MP.kind('heli') === 'air' && MP.kind('drone') === 'air' && MP.kind('walk') === 'foot' && MP.kind('jetpack') === 'foot' && MP.kind('dev') === 'eye', 'סוגי רוחות');

// ---------------------------------------------------------------- מבוקש
{ const w = WN.create(); ok(w.level === 0, 'מתחיל ב-0 כוכבים');
  let r = WN.add(w, WN.crashHeat(20), 'תאונה'); ok(r.from === 0 && r.to === 1, `תאונה ב-20 קמ"ש → כוכב 1 (חום ${w.heat})`);
  WN.tick(w, 10); r = WN.add(w, WN.crashHeat(20)); ok(near(w.heat, 76 + 76 * 1.5) && w.level === 2, `תאונה שנייה תוך 30 ש' – פי 1.5 (חום ${w.heat}) → 2 כוכבים`);
  const h0 = w.heat; WN.tick(w, 19.9); ok(w.heat === h0, 'אין דעיכה ב-20 השניות הראשונות');
  WN.tick(w, 0.2); WN.tick(w, 10); ok(near(w.heat, h0 - 2.5 * 10, 0.6), `אחרי ההמתנה: דעיכה 2.5 לשנייה (${w.heat.toFixed(1)})`);
  const h1 = w.heat; WN.tick(w, 4, true); ok(near(h1 - w.heat, 20, 1e-9), 'ברגל: דעיכה כפולה (20 ב-4 ש\')');
  let t = 0; while (w.level > 0 && t < 600) { WN.tick(w, 0.1); t += 0.1; } ok(w.level === 0 && w.heat === 0, `דועך לגמרי ל-0 (${t.toFixed(1)} ש' נוספות)`);
  const w2 = WN.create(); for (let i = 0; i < 20; i++) { WN.add(w2, 300); WN.tick(w2, 1); } ok(w2.level === 5 && w2.heat === 500, 'תקרה: 5 כוכבים, 500 חום');
  ok(WN.levelOf(0) === 0 && WN.levelOf(0.5) === 1 && WN.levelOf(100) === 1 && WN.levelOf(100.1) === 2 && WN.levelOf(1e6) === 5, 'כוכבים = עיגול למעלה של חום/100, 0–5');
  ok(WN.crashHeat(5) === WN.crashHeat(11) && WN.crashHeat(100) === 140 && WN.crashHeat(NaN) === WN.crashHeat(11) && WN.crashHeat(1e4) === 220, 'חום תאונה: 60+0.8×קמ"ש, 11–200 קמ"ש');
  const w3 = WN.create(); WN.add(w3, 50); WN.tick(w3, 31); WN.add(w3, 50); ok(near(w3.heat, 50 - 2.5 * 11 + 50), `עבירה אחרי 30 ש' – בלי מכפיל; דעיכה רק על 11 השניות שאחרי ההמתנה (${w3.heat})`);
  const w4 = WN.create(); const r4 = WN.add(w4, -5); ok(w4.heat === 0 && r4.to === 0, 'חום שלילי מתעלמים'); ok(WN.stars(2) === '★★☆☆☆', 'תצוגה ★★☆☆☆'); }

// ---------------------------------------------------------------- שרת esh27-mp (Durable Object) עם שקעים מדומים
(async () => {
  const { pathToFileURL } = require('url');
  const srv = await import(pathToFileURL(path.join(__dirname, '..', '..', 'servers', 'esh27-mp', 'worker.js')).href);
  const { Room, cleanState, cleanName, LIMITS } = srv;
  ok(LIMITS.MAX_PLAYERS === 24 && LIMITS.MAX_MSG === 512 && LIMITS.MIN_GAP_MS === 120 && LIMITS.RATE_HZ === 5 && LIMITS.FLOOD_PER_S === 30 && LIMITS.RATE_HZ === MP.RATE_HZ && 1000 / MP.RATE_HZ > LIMITS.MIN_GAP_MS,
    'שרת: המגבלות כמו במסמך (24 שחקנים, 512 תווים, 120 מ"ש, 30 הודעות בשנייה) וקצב הלקוח (5 בשנייה) עובר אותן');
  ok(cleanState(base).E === 164751 && cleanState({ E: 'x' }) === null && cleanState(Object.assign({}, base, { extra: 1, m: 'x' })).m === 'walk' && !('extra' in cleanState(Object.assign({}, base, { extra: 1 }))), 'שרת: ניקוי מצב (שדות לא מוכרים נזרקים)');
  ok(cleanName('<b>שון</b>') === 'bשון/b' && cleanName('a'.repeat(50)).length === 24, 'שרת: ניקוי שם');
  // טבלה אחת לשרת וללקוח: שם חדר וכינוי חייבים לתת אותה תוצאה בשני הצדדים
  const ROOMS = [['שון', 1], ['room-1_a', 1], ['חדר1', 1], ['a'.repeat(32), 1], ['a'.repeat(33), 0], ['', 0], ['a b', 0], ['a/b', 0], ['<x>', 0], ['a.b', 0], ['😀', 0], ['a\u202Eb', 0], ['..', 0], ['%', 0]];
  ok(ROOMS.every(([r, good]) => srv.ROOM_RE.test(r) === !!good && MP.roomOk(r) === !!good) && !MP.roomOk(null), `שם חדר: ${ROOMS.length} מקרים – שרת ולקוח מסכימים`);
  const NAMES = ['שון', '  רווחים   כפולים  ', 'א\u202Eב', 'a\u200Bb\u200Fc', '<script>', '"\'&', 'x'.repeat(40), '😀'.repeat(30), 'שורה\nחדשה', '\u0000\u0007', 'אריאל\u2066\u2069', '', null, undefined, 123, 'a\u00adb'];
  ok(NAMES.every(x => cleanName(x) === MP.cleanNick(x)), `כינוי: ${NAMES.length} מקרים – שרת ולקוח מנקים אותו דבר`);
  ok(cleanName('א\u202Eב') === 'אב' && cleanName('a\u200Bb') === 'ab' && cleanName('  א   ב ') === 'א ב' && Array.from(cleanName('😀'.repeat(30))).length === 24 && !/[\ud800-\udbff]$/.test(cleanName('😀'.repeat(30))) && cleanName(null) === '',
    'שרת: שם בלי תווי כיוון / רוחב-אפס (התחזות), רווחים מצומצמים, חיתוך בתווים שלמים');
  class Sock { constructor() { this.out = []; this.att = null; this.closed = null; } send(s) { if (this.closed) throw new Error('closed'); this.out.push(JSON.parse(s)); } close(c) { this.closed = c || 1000; }
    serializeAttachment(a) { this.att = JSON.parse(JSON.stringify(a)); } deserializeAttachment() { return this.att; } last(t) { return this.out.filter(o => !t || o.t === t).slice(-1)[0]; } }
  const ctx = { socks: [], acceptWebSocket(ws) { this.socks.push(ws); }, getWebSockets() { return this.socks.filter(s => !s.closed); } };
  const room = new Room(ctx, {});
  const A = new Sock(), B = new Sock();
  const ida = room.accept(A, 'אריאל', 'בדיקה'); const hiA = A.last('hi'); ok(hiA && hiA.id === ida && hiA.peers.length === 0 && hiA.rate === 5, 'שרת: הצטרפות ראשונה – hi עם מזהה, בלי שחקנים');
  room.webSocketMessage(A, JSON.stringify(Object.assign({ t: 's' }, base)));
  const idb = room.accept(B, '', 'בדיקה'); const hiB = B.last('hi'); ok(hiB.peers.length === 1 && hiB.peers[0].id === ida && hiB.peers[0].nm === 'אריאל' && /^אורח-/.test(hiB.nm), 'שרת: מצטרף שני מקבל את מצב הראשון; בלי שם → אורח');
  const n0 = B.out.length; room.webSocketMessage(A, JSON.stringify(Object.assign({ t: 's' }, base, { E: base.E + 1 }))); ok(B.out.length === n0, 'שרת: הודעה מהר מ-120 מ"ש נזרקת');
  room.last.set(ida, 0); room.webSocketMessage(A, JSON.stringify(Object.assign({ t: 's' }, base, { E: base.E + 2, evil: '<script>' })));
  const m = B.last('s'); ok(m && m.id === ida && m.E === base.E + 2 && !('evil' in m) && m.nm === 'אריאל', 'שרת: הפצה לאחרים, עם מזהה ושם מהשרת, בלי שדות זרים');
  ok(!A.out.some(o => o.t === 's'), 'שרת: השולח לא מקבל את עצמו');
  room.last.set(ida, 0); const n1 = B.out.length;
  for (const bad of ['{bad json', JSON.stringify({ t: 's', E: NaN }), 'null', '[]', '"s"', JSON.stringify({ t: 's', E: 1e9, N: base.N, y: 0 }), JSON.stringify({ t: 'x' }), JSON.stringify(Object.assign({ t: 's' }, base, { y: '3' }))]) room.webSocketMessage(A, bad);
  ok(B.out.length === n1 && !A.closed, 'שרת: JSON שבור / NaN / null / מחוץ לתחום / סוג לא מוכר – לא מופץ, לא קורס, לא מנתק');
  // התחזות: שדות id / nm / t בתוך ההודעה לא משנים מי השולח
  room.last.set(ida, 0); room.webSocketMessage(A, JSON.stringify(Object.assign({ t: 's' }, base, { id: idb, nm: 'מנהל', peers: [1] })));
  { const m2 = B.last('s'); ok(m2.id === ida && m2.nm === 'אריאל' && !('peers' in m2), 'שרת: אי אפשר להתחזות – המזהה והשם תמיד מהשרת'); }
  room.webSocketMessage(B, '{"t":"ping"}'); ok(B.last().t === 'pong', 'שרת: ping → pong');
  // מצטרף שלישי אחרי "שינה" (האובייקט נבנה מחדש, הזיכרון נמחק) עדיין מקבל את מצב הראשון – המצב שמור על השקע
  { const room2 = new Room(ctx, {}); const C = new Sock(); const idc = room2.accept(C, 'ג', 'בדיקה'); const hi = C.last('hi');
    ok(hi.peers.length === 1 && hi.peers[0].id === ida && hi.peers[0].E === base.E, 'שרת: אחרי "שינה" מצטרף חדש רואה שחקן שעומד במקום (המצב על השקע, לא בזיכרון)');
    room2.webSocketClose(C, 1000); ok(B.last('bye').id === idc, 'שרת: אחרי "שינה" יציאה עדיין מפיצה bye'); }
  // הודעה ארוכה / בינארית / הצפה → ניתוק (לא משלמים על כל הודעה שנזרקת)
  { const K1 = new Sock(), K2 = new Sock(), K3 = new Sock(); const k1 = room.accept(K1, 'k1', 'x'), k2 = room.accept(K2, 'k2', 'x'), k3 = room.accept(K3, 'k3', 'x');
    room.webSocketMessage(K1, JSON.stringify(Object.assign({ t: 's' }, base))); const nb = B.out.filter(o => o.t === 'bye').length;
    room.webSocketMessage(K1, 'x'.repeat(LIMITS.MAX_MSG + 1)); ok(K1.closed === 1009 && B.last('bye').id === k1, `שרת: הודעה של ${LIMITS.MAX_MSG + 1} תווים → ניתוק 1009 ו-bye לשאר`);
    const ns = B.out.filter(o => o.t === 's').length; room.last.delete(k1); room.webSocketMessage(K1, JSON.stringify(Object.assign({ t: 's' }, base))); room.webSocketClose(K1, 1009);
    ok(B.out.filter(o => o.t === 'bye').length === nb + 1 && B.out.filter(o => o.t === 's').length === ns, 'שרת: שקע שנותק – הודעות נוספות ממנו לא מופצות, ו-bye נשלח פעם אחת בלבד');
    room.webSocketMessage(K2, 'x'.repeat(LIMITS.MAX_MSG)); ok(!K2.closed, `שרת: ${LIMITS.MAX_MSG} תווים בדיוק – עדיין מותר`);
    room.webSocketMessage(K2, new ArrayBuffer(8)); ok(K2.closed === 1009, 'שרת: הודעה בינארית → ניתוק 1009');
    for (let i = 0; i < LIMITS.FLOOD_PER_S; i++) room.webSocketMessage(K3, '{"t":"ping"}'); ok(!K3.closed, `שרת: ${LIMITS.FLOOD_PER_S} הודעות בשנייה – עדיין מותר`);
    room.webSocketMessage(K3, '{"t":"ping"}'); ok(K3.closed === 4008 && B.last('bye').id === k3, `שרת: הודעה מס' ${LIMITS.FLOOD_PER_S + 1} באותה שנייה → ניתוק 4008 (הצפה)`);
    const J2 = new Sock(); room.accept(J2, 'j', 'x'); ok(J2.last('hi').peers.every(p => ![k1, k2, k3].includes(p.id)), 'שרת: מי שנותק לא מופיע ברשימת השחקנים של מצטרף חדש'); room.webSocketClose(J2, 1000); }
  room.webSocketClose(A, 1001); ok(B.last('bye') && B.last('bye').id === ida && !room.last.has(ida) && !room.cnt.has(ida), 'שרת: יציאה → bye לשאר, מוני הקצב נמחקים (אין גידול זיכרון)');
  { const J3 = new Sock(); room.accept(J3, 'j3', 'x'); ok(!J3.last('hi').peers.some(p => p.id === ida), 'שרת: מי שיצא לא נשאר ברשימה'); room.webSocketClose(J3, 1000); }
  // חדר מלא
  const r2 = new Room({ socks: [], acceptWebSocket(ws) { this.socks.push(ws); }, getWebSockets() { return this.socks.filter(s => !s.closed); } }, {});
  for (let i = 0; i < LIMITS.MAX_PLAYERS; i++) r2.accept(new Sock(), 'p' + i, 'x'); const X = new Sock(); const idx = r2.accept(X, 'עודף', 'x');
  ok(idx === null && X.out[0].t === 'full' && X.closed === 4001, `שרת: שחקן מס' ${LIMITS.MAX_PLAYERS + 1} מקבל full ונסגר (4001)`);
  r2.webSocketClose(X, 4001); ok(true, 'שרת: סגירת שקע "מלא" (בלי מזהה) לא קורסת');
  // ניתוב ה-Worker
  const env = { ROOMS: { idFromName: n => n, get: () => ({ fetch: async () => ({ status: 101 }) }) } };
  const H = (p, h) => srv.default.fetch(new Request('https://esh27-mp.example' + p, { headers: h || {} }), env);
  ok((await H('/health')).status === 200, 'Worker: /health 200');
  ok((await H('/room/' + encodeURIComponent('שון'))).status === 426, 'Worker: בלי שדרוג WebSocket → 426');
  ok((await H('/room/a', { upgrade: 'websocket', origin: 'https://evil.example' })).status === 403, 'Worker: מקור זר → 403');
  ok((await H('/room/a', { upgrade: 'websocket' })).status === 403, 'Worker: בלי מקור → 403');
  ok((await H('/room/' + encodeURIComponent('a b<'), { upgrade: 'websocket', origin: 'https://raw.githack.com' })).status === 400, 'Worker: שם חדר לא תקין → 400');
  ok((await H('/room/' + encodeURIComponent('שון'), { upgrade: 'websocket', origin: 'https://raw.githack.com' })).status === 101, 'Worker: מקור שלנו + חדר תקין → מועבר לחדר');
  ok((await H('/nope')).status === 404, 'Worker: נתיב אחר → 404');
  console.log(`\n${n - fail}/${n} עברו`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL exception', e); process.exit(1); });
