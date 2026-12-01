/* סורק אש 27 · service worker v3.0.1 — העלאה ברקע (Background Sync).
 * הדף שומר כל צילום ב-IndexedDB (esh27_scan_queue_v3/frames). כשהדף מוסתר או נסגר,
 * הדפדפן מעיר את ה-SW הזה כשיש רשת, והוא מעלה את התור ל-/api/upload ומוחק כל צילום שעלה.
 * כשהדף פתוח ונראה – הדף מעלה בעצמו וה-SW לא נוגע (אין כפילויות).
 * אין כאן fetch handler: שום דבר לא נשמר במטמון, הדף תמיד מגיע מהשרת. */
'use strict';
var SW_VERSION = '3.0.1';
var QUEUE_DB = 'esh27_scan_queue_v3';
var KV_DB = 'esh27_scan_kv';
var SYNC_TAG = 'esh27-upload';
var BUDGET_MS = 150000; // Chrome עוצר אירוע sync אחרי ~3 דקות; ממשיכים באירוע חדש

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('sync', function (e) {
  if (e.tag === SYNC_TAG) e.waitUntil(flushQueue());
});

function idbOpen(name, upgrade) {
  return new Promise(function (resolve, reject) {
    var r = indexedDB.open(name, 1);
    r.onupgradeneeded = function (ev) { upgrade(ev.target.result); };
    r.onsuccess = function () { resolve(r.result); };
    r.onerror = function () { reject(r.error); };
  });
}
function openQueue() {
  // אותה גרסה ואותו מבנה כמו בדף – כדי לא לשבור אותו לעולם
  return idbOpen(QUEUE_DB, function (db) {
    if (!db.objectStoreNames.contains('frames')) db.createObjectStore('frames', { keyPath: 'id' });
  });
}
function reqP(req) {
  return new Promise(function (resolve, reject) {
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}
async function readKey() {
  try {
    var db = await idbOpen(KV_DB, function (d) { if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); });
    var v = await reqP(db.transaction('kv').objectStore('kv').get('upload_key'));
    db.close();
    return typeof v === 'string' ? v : '';
  } catch (_) { return ''; }
}

async function pageIsVisible() {
  var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return list.some(function (c) { return c.visibilityState === 'visible'; });
}

function itemSession(item) {
  if (item.session) return item.session;
  if (item.meta && item.meta.session) return item.meta.session;
  var m = /^(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})_\d{5}$/.exec(String(item.id || ''));
  return m ? m[1] : 'bg_' + new Date().toISOString().slice(0, 10);
}
function dataUrlToBytes(dataUrl) {
  var bin = atob(String(dataUrl).split(',')[1] || '');
  var u8 = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
function metaB64Url(obj) {
  var utf8 = encodeURIComponent(JSON.stringify(obj || {})).replace(/%([0-9A-F]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
  return btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function uploadOne(item, key, left) {
  var u = new URL('/api/upload', self.location.origin);
  u.searchParams.set('session', itemSession(item));
  u.searchParams.set('name', item.name);
  var meta = Object.assign({}, item.meta || {}, { uploadedBy: 'sw-' + SW_VERSION });
  var headers = { 'Content-Type': 'image/jpeg', 'X-Meta': metaB64Url(meta), 'X-Queue-Depth': String(left) };
  if (key) headers['X-Key'] = key;
  return fetch(u.href, { method: 'POST', headers: headers, body: dataUrlToBytes(item.dataUrl) });
}

async function flushQueue() {
  if (await pageIsVisible()) return; // הדף פתוח – הוא מעלה
  var key = await readKey();
  var db = await openQueue();
  try {
    var items = await reqP(db.transaction('frames').objectStore('frames').getAll());
    items.sort(function (a, b) { return String(a.id) < String(b.id) ? -1 : 1; });
    var t0 = Date.now(), failures = 0, done = 0;
    for (var i = 0; i < items.length; i++) {
      if (Date.now() - t0 > BUDGET_MS) break;
      if (await pageIsVisible()) return; // המשתמש חזר לדף – הדף ממשיך
      var res = null;
      try { res = await uploadOne(items[i], key, items.length - i - 1); } catch (_) { res = null; }
      if (res && res.ok) {
        var tx = db.transaction('frames', 'readwrite');
        tx.objectStore('frames').delete(items[i].id);
        await new Promise(function (r) { tx.oncomplete = r; tx.onerror = r; });
        done++;
        continue;
      }
      if (res && (res.status === 401 || res.status === 403)) return; // חסר מפתח – הדף יבקש
      if (++failures >= 3) break;
    }
    if (failures > 0) throw new Error('upload failed, browser will retry later'); // הדפדפן ינסה שוב עם המתנה
    if (done < items.length) await self.registration.sync.register(SYNC_TAG); // נגמר הזמן – ממשיכים באירוע חדש
  } finally {
    db.close();
  }
}
