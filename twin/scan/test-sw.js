// בדיקת ה-service worker (העלאה ברקע): מעלה את התור ומוחק רק מה שעלה; לא נוגע כשהדף פתוח;
// עוצר על 401 בלי למחוק; כשל שרת → נשאר בתור והדפדפן ינסה שוב; 413 → נשאר בתור והשאר ממשיכים.
// מריצים: NODE_PATH=<תיקייה עם fake-indexeddb> node twin/scan/test-sw.js
'use strict';
require('fake-indexeddb/auto');
const fs = require('fs'), path = require('path'), vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, 'scan_sw.js'), 'utf8');
let fail = 0;
const check = (ok, msg) => { console.log((ok ? '✅ ' : '❌ ') + msg); if (!ok) fail++; };

function makeSw({ visible, status, statusFor }) {
  const listeners = {}, calls = [], syncRegs = [];
  const self = {
    location: { origin: 'https://scan.esh27.com' },
    addEventListener: (t, f) => { listeners[t] = f; },
    skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => (visible ? [{ visibilityState: 'visible' }] : [{ visibilityState: 'hidden' }]) },
    registration: { sync: { register: async (t) => { syncRegs.push(t); } } },
  };
  const ctx = vm.createContext({ self, indexedDB, IDBKeyRange, URL, atob, btoa, encodeURIComponent, Uint8Array, Promise, Date, String, JSON, Object, Math, Error, parseInt,
    fetch: async (u, opt) => { calls.push({ u: new URL(u), opt }); const st = statusFor ? statusFor(calls.length) : status; return { ok: st === 200, status: st }; } });
  vm.runInContext(code, ctx);
  const fire = async () => { let p; listeners.sync({ tag: 'esh27-upload', waitUntil: (x) => { p = x; } }); try { await p; return 'ok'; } catch (e) { return 'rejected'; } };
  return { fire, calls, syncRegs };
}
function seed(items, key) {
  return new Promise((res) => {
    const r = indexedDB.open('esh27_scan_queue_v3', 1);
    r.onupgradeneeded = (e) => e.target.result.createObjectStore('frames', { keyPath: 'id' });
    r.onsuccess = () => { const tx = r.result.transaction('frames', 'readwrite'); const st = tx.objectStore('frames'); st.clear(); items.forEach((i) => st.put(i)); tx.oncomplete = () => { r.result.close();
      const k = indexedDB.open('esh27_scan_kv', 1); k.onupgradeneeded = (e) => e.target.result.createObjectStore('kv');
      k.onsuccess = () => { const t2 = k.result.transaction('kv', 'readwrite'); if (key) t2.objectStore('kv').put(key, 'upload_key'); else t2.objectStore('kv').delete('upload_key'); t2.oncomplete = () => { k.result.close(); res(); }; }; }; };
  });
}
function count() {
  return new Promise((res) => { const r = indexedDB.open('esh27_scan_queue_v3', 1); r.onsuccess = () => { const q = r.result.transaction('frames').objectStore('frames').count(); q.onsuccess = () => { r.result.close(); res(q.result); }; }; });
}
const jpg = 'data:image/jpeg;base64,' + Buffer.from('fakejpeg').toString('base64');
const items = [
  { id: '2026-12-01T15-56-02_00001', name: 'frame_0001.jpg', dataUrl: jpg, meta: { session: '2026-12-01T15-56-02', gps: { lat: 32.04, lon: 34.78 } } },
  { id: '2026-12-01T16-10-00_00001', session: '2026-12-01T16-10-00', name: 'frame_0001.jpg', dataUrl: jpg, meta: {} },
  { id: 'legacy_x', name: '0044_walk.jpg', dataUrl: jpg },
];

(async () => {
  await seed(items, 'K12345678');
  let sw = makeSw({ visible: true, status: 200 });
  await sw.fire();
  check(sw.calls.length === 0 && (await count()) === 3, 'דף פתוח ונראה → ה-SW לא מעלה (הדף מעלה בעצמו)');

  sw = makeSw({ visible: false, status: 200 });
  const r = await sw.fire();
  const sess = sw.calls.map((c) => c.u.searchParams.get('session'));
  check(r === 'ok' && sw.calls.length === 3 && (await count()) === 0, 'דף ברקע → 3 צילומים עלו ונמחקו מהטלפון');
  check(sw.calls.every((c) => c.opt.headers['X-Key'] === 'K12345678'), 'המפתח נשלח מה-IndexedDB');
  check(sess[0] === '2026-12-01T15-56-02' && sess[1] === '2026-12-01T16-10-00', 'כל צילום תחת הסשן שלו (' + sess.join(', ') + ')');
  check(sw.calls[0].opt.body.length === 8, 'גוף התמונה נשלח כבייטים');

  await seed(items, '');
  sw = makeSw({ visible: false, status: 401 });
  await sw.fire();
  check(sw.calls.length === 1 && (await count()) === 3, '401 → עוצר מיד, שום צילום לא נמחק');

  await seed(items, 'K12345678');
  sw = makeSw({ visible: false, status: 503 });
  const r3 = await sw.fire();
  check(r3 === 'rejected' && (await count()) === 3 && sw.calls.length === 3, 'שגיאת שרת → נשאר בתור, הדפדפן ינסה שוב');

  // v3.2.0: 413 (גדול מדי לשרת) – הצילום נשאר בתור לדף שיקטין אותו, והבאים אחריו ממשיכים לעלות
  await seed(items, 'K12345678');
  sw = makeSw({ visible: false, statusFor: (n) => (n === 1 ? 413 : 200) });
  const r4 = await sw.fire();
  check(r4 === 'ok' && sw.calls.length === 3 && (await count()) === 1, '413 על הראשון → הוא נשאר בתור, שני האחרים עלו ונמחקו');
  check(sw.syncRegs.length === 0, '413 לא גורם ללולאת sync אינסופית');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
