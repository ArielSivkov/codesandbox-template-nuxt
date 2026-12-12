// מרובה משתתפים בלי שרת (adapters/64-mp-p2p.js): הלוגיקה הטהורה + הממסר המקומי (servers/esh27-mp/local-tracker.mjs).
//   node twin/integration/tools/test-mp-p2p.js      (קוד יציאה 1 בכישלון)
// מה נבדק: בחירת מארח (ותיק, שוויון, קלט פגום) · ממסר מותר · גזירת מפתח והצפנה (הלוך-חזור, חדר אחר נכשל, זיוף נכשל, IV שונה)
// · "האש" החדר (קבוע, שונה בין חדרים, לא מכיל את שם החדר) · הממסר המקומי מעביר הצעה ותשובה רק בתוך אותו חדר.
// WebRTC עצמו לא קיים ב-node: שני דפדפנים אמיתיים נבדקו ידנית בדף lab/mp-p2p.html ובעולם (ראו MULTIPLAYER-DECISION.md).
const path = require('path');
const C = require(path.join(__dirname, '..', 'world', 'adapters', '64-mp-p2p.js'));
let fail = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

(async () => {
  // בחירת מארח
  ok(C.pickHost([{ id: 'b', j: 5 }, { id: 'a', j: 9 }]) === 'b', 'מארח = הוותיק');
  ok(C.pickHost([{ id: 'b', j: 5 }, { id: 'a', j: 5 }]) === 'a', 'שוויון בזמן → המזהה הקטן');
  ok(C.pickHost([{ id: 'x', j: NaN }, null, { id: 3, j: 1 }, { id: 'y', j: 7 }]) === 'y', 'קלט פגום מדולג');
  ok(C.pickHost([]) === null && C.pickHost('x') === null, 'רשימה ריקה / לא רשימה → null');
  const room = [{ id: 'h', j: 1 }, { id: 'g1', j: 2 }, { id: 'g2', j: 3 }];
  ok(C.pickHost(room.slice(1)) === 'g1', 'המארח יצא → הוותיק הבא');
  // ממסר מותר
  ok(C.trkOk('wss://tracker.openwebtorrent.com') && C.trkOk('ws://127.0.0.1:8612/trk') && C.trkOk('ws://localhost:1'), 'ממסרים מותרים');
  ok(!C.trkOk('wss://evil.example') && !C.trkOk('ws://10.0.0.1:8612') && !C.trkOk(null), 'ממסר זר נדחה');
  // הצפנה
  const k1 = await C.key('שון'), k1b = await C.key('שון'), k2 = await C.key('שון2');
  const sdp = 'v=0\r\no=- 1 2 IN IP4 192.168.1.7\r\na=candidate:1 1 udp 2122260223 192.168.1.7 55000 typ host';
  const sealed = await C.seal(k1, sdp);
  ok(await C.open(k1b, sealed) === sdp, 'הלוך-חזור עם אותו שם חדר');
  ok(!sealed.includes('192.168'), 'הכתובת לא גלויה בהודעה המוצפנת');
  ok(await C.open(k2, sealed) === null, 'חדר אחר לא מפענח');
  const bad = sealed.slice(0, -4) + (sealed.slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA');
  ok(await C.open(k1, bad) === null && await C.open(k1, 'זבל') === null && await C.open(k1, null) === null, 'זיוף / זבל → null');
  ok((await C.seal(k1, 'x')) !== (await C.seal(k1, 'x')), 'IV חדש בכל הצפנה');
  ok(await C.open(await C.key('שון'.normalize('NFD')), sealed) === sdp, 'אותו שם בנרמול אחר (NFC/NFD) = אותו חדר');
  // האש
  const h1 = await C.infoHash('שון'), h1b = await C.infoHash('שון'), h2 = await C.infoHash('שון2');
  ok(/^[0-9a-f]{20}$/.test(h1) && h1 === h1b && h1 !== h2, 'האש: 20 תווי hex, קבוע, שונה בין חדרים');

  // הממסר המקומי
  if (typeof WebSocket === 'undefined') { ok(false, 'אין WebSocket מובנה ב-node (צריך node 22+)'); return done(); }
  const { createTracker } = await import(require('url').pathToFileURL(path.join(__dirname, '..', '..', 'servers', 'esh27-mp', 'local-tracker.mjs')).href);
  const T = await createTracker({ port: 0 });
  const client = () => new Promise((res, rej) => { const w = new WebSocket(T.url); w.got = []; w.onmessage = e => w.got.push(JSON.parse(e.data)); w.onopen = () => res(w); w.onerror = rej; });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const A = await client(), B = await client(), X = await client();
  A.send(JSON.stringify({ action: 'announce', info_hash: h1, peer_id: 'A'.repeat(20), offers: [] }));
  X.send(JSON.stringify({ action: 'announce', info_hash: h2, peer_id: 'X'.repeat(20), offers: [] }));
  await wait(150);
  B.send(JSON.stringify({ action: 'announce', info_hash: h1, peer_id: 'B'.repeat(20), offers: [{ offer_id: 'o1', offer: { type: 'offer', sdp: sealed } }, { offer_id: 'o2', offer: { type: 'offer', sdp: sealed } }] }));
  await wait(200);
  const toA = A.got.filter(m => m.offer);
  ok(toA.length === 1 && toA[0].peer_id === 'B'.repeat(20) && toA[0].offer_id === 'o1' && toA[0].offer.sdp === sealed, 'הצעה הועברה לשחקן באותו חדר (אחת לכל שחקן)');
  ok(!X.got.some(m => m.offer), 'שחקן בחדר אחר לא קיבל הצעה');
  A.send(JSON.stringify({ action: 'announce', info_hash: h1, peer_id: 'A'.repeat(20), to_peer_id: 'B'.repeat(20), offer_id: 'o1', answer: { type: 'answer', sdp: 'ENC' } }));
  await wait(200);
  const ans = B.got.filter(m => m.answer);
  ok(ans.length === 1 && ans[0].peer_id === 'A'.repeat(20) && ans[0].offer_id === 'o1' && ans[0].answer.sdp === 'ENC', 'תשובה חזרה למציע');
  A.close(); await wait(150);
  ok(!T.swarms.get(h1) || !T.swarms.get(h1).has('A'.repeat(20)), 'שחקן שהתנתק יוצא מהחדר בממסר');
  B.close(); X.close(); await T.stop();
  done();
})().catch(e => { console.error(e); process.exit(1); });
function done() { console.log(`\n${n - fail}/${n} עברו`); process.exit(fail ? 1 : 0); }
