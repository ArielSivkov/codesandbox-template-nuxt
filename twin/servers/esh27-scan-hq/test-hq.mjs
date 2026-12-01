import w from './worker.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const KEY = 'h'.repeat(64), chunks = new Map(), photos = new Map();
const DB = { prepare(sql) { let a = []; const st = { bind(...x) { a = x; return st; },
  async run() { if (/INSERT OR REPLACE INTO hq_chunks/.test(sql)) chunks.set(a.slice(0, 3).join('|'), new Uint8Array(a[3])); else if (/INSERT OR REPLACE INTO hq_photos/.test(sql)) photos.set(a[0] + '|' + a[1], { bytes: a[2], w: a[3], h: a[4], n: a[5], meta: a[7] }); return {}; },
  async first() { if (/FROM hq_chunks/.test(sql)) { const v = [...chunks.entries()].filter(([k]) => k.startsWith(a[0] + '|' + a[1] + '|') && +k.split('|')[2] < a[2]); return { n: v.length, bytes: v.reduce((s, [, d]) => s + d.length, 0) }; }
    const v = [...photos.entries()].filter(([k]) => k.startsWith(a[0] + '|')); return { n: v.length, bytes: v.reduce((s, [, d]) => s + d.bytes, 0) }; } }; return st; } };
const env = { HQ_KEY: KEY, DB }, call = (path, o = {}) => w.fetch(new Request('https://x' + path, o), env), H = { 'X-Key': KEY };
const page = await call('/'); ok(page.status === 200 && /capture="environment"/.test(await page.text()) && /default-src 'none'/.test(page.headers.get('Content-Security-Policy')), 'הדף נטען, עם מדיניות תוכן סגורה');
ok((await call('/api/chunk?session=s&name=a.jpg&idx=0&total=1', { method: 'POST', body: new Uint8Array(5) })).status === 401, 'בלי מפתח: 401');
ok((await call('/api/chunk?session=s&name=a.jpg&idx=0&total=1', { method: 'POST', headers: { 'X-Key': 'h'.repeat(63) + 'x' }, body: new Uint8Array(5) })).status === 401, 'מפתח שגוי: 401');
const A = new Uint8Array(1500000).map((_, i) => i % 251), parts = [A.slice(0, 900000), A.slice(900000)];
const r0 = await (await call('/api/chunk?session=s1&name=a.jpg&idx=0&total=2&w=3200&h=2400', { method: 'POST', headers: H, body: parts[0] })).json(); ok(r0.ok && !r0.done, 'חתיכה ראשונה נשמרת, התמונה עוד לא שלמה');
const r1 = await (await call('/api/chunk?session=s1&name=a.jpg&idx=1&total=2&w=3200&h=2400', { method: 'POST', headers: { ...H, 'X-Meta': encodeURIComponent('{"src":"canvas3200q90"}') }, body: parts[1] })).json();
ok(r1.ok && r1.done && r1.bytes === 1500000 && photos.get('s1|a.jpg').w === 3200, 'חתיכה אחרונה: התמונה נרשמת עם גודל ומידות');
const back = new Uint8Array(1500000); back.set(chunks.get('s1|a.jpg|0'), 0); back.set(chunks.get('s1|a.jpg|1'), 900000); ok(back.every((v, i) => v === A[i]), 'החתיכות מרכיבות בחזרה את אותם בתים בדיוק');
ok((await call('/api/chunk?session=s1&name=b.jpg&idx=1&total=2', { method: 'POST', headers: H, body: new Uint8Array(10) })).status === 409 && !photos.has('s1|b.jpg'), 'חתיכה אחרונה כשחסרה הראשונה: 409, התמונה לא נרשמת');
ok((await call('/api/chunk?session=s1&name=c.jpg&idx=0&total=1', { method: 'POST', headers: H, body: new Uint8Array(1000001) })).status === 413, 'חתיכה מעל 1MB נדחית');
ok((await call('/api/chunk?session=s1&name=..%2Fx&idx=0&total=1', { method: 'POST', headers: H, body: new Uint8Array(5) })).status === 400 && (await call('/api/chunk?session=s1&name=a.jpg&idx=5&total=2', { method: 'POST', headers: H, body: new Uint8Array(5) })).status === 400, 'שם חשוד או אינדקס מחוץ לטווח: 400');
const s = await (await call('/api/status?session=s1', { headers: H })).json(); ok(s.photos === 1 && s.bytes === 1500000, 'סטטוס: תמונה אחת שלמה');
ok((await call('/api/status?session=s1', { method: 'DELETE', headers: H })).status === 404, 'אין מחיקה ואין נתיבים אחרים');
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
