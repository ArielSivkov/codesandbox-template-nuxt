/* סורק אש 27 · service worker v3.2.0 — העלאה ברקע (Background Sync).
 * הדף שומר כל צילום ב-IndexedDB (esh27_scan_queue_v3/frames). כשהדף מוסתר או נסגר,
 * הדפדפן מעיר את ה-SW הזה כשיש רשת, והוא מעלה את התור ל-/api/upload ומוחק כל צילום שעלה.
 * כשהדף פתוח ונראה – הדף מעלה בעצמו וה-SW לא נוגע (אין כפילויות).
 * v3.2.0: צילומים גדולים – קוראים מהמסד צילום אחד בכל פעם (לא את כל התור לזיכרון), ו-413 (גדול מדי) נשאר בתור לדף שיקטין אותו.
 * אין כאן fetch handler: שום דבר לא נשמר במטמון, הדף תמיד מגיע מהשרת. */
'use strict';
var SW_VERSION = '3.2.0';
var QUEUE_DB = 'esh27_scan_queue_v3';
var KV_DB = 'esh27_scan_kv';
var SYNC_TAG = 'esh27-upload';
var BUDGET_MS = 150000; // Chrome עוצר אירוע sync אחרי ~3 דקות; ממשיכים באירוע חדש

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function') {
  self.addEventListener('install', function () { self.skipWaiting(); });
  self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

  self.addEventListener('sync', function (e) {
    if (e.tag === SYNC_TAG) e.waitUntil(flushQueue());
  });
}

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
  var db = null;
  try {
    db = await idbOpen(KV_DB, function (d) { if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); });
    var v = await reqP(db.transaction('kv').objectStore('kv').get('upload_key'));
    return typeof v === 'string' ? v : '';
  } catch (_) { return ''; }
  finally { if (db) db.close(); }
}

async function pageIsVisible() {
  var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return list.some(function (c) { return c.visibilityState === 'visible'; });
}

function itemSession(item) {
  if (!item || typeof item !== 'object') return 'bg_' + new Date().toISOString().slice(0, 10);
  if (typeof item.session === 'string' && item.session.trim()) return item.session.trim();
  if (item.meta && typeof item.meta === 'object' && typeof item.meta.session === 'string' && item.meta.session.trim()) return item.meta.session.trim();
  var m = /^(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})_\d{5}$/.exec(String(item.id || ''));
  return m ? m[1] : 'bg_' + new Date().toISOString().slice(0, 10);
}
function dataUrlToBytes(dataUrl) {
  if (typeof dataUrl !== 'string' || dataUrl.length > 36000000 || dataUrl.slice(0, 5).toLowerCase() !== 'data:') return new Uint8Array(0);
  var idx = dataUrl.indexOf(',');
  if (idx < 0) return new Uint8Array(0);
  try {
    var bin = atob(dataUrl.slice(idx + 1));
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  } catch (_) {
    return new Uint8Array(0);
  }
}
function metaB64Url(obj) {
  try {
    var json = JSON.stringify(obj && typeof obj === 'object' ? obj : {});
    if (typeof json !== 'string') json = '{}';
    var utf8 = encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
    return btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (_) {
    return btoa('{}').replace(/=+$/, '');
  }
}

async function uploadOne(item, key, left) {
  if (!item || typeof item !== 'object' || typeof item.dataUrl !== 'string') return null;
  var body = dataUrlToBytes(item.dataUrl);
  if (!body.byteLength) return null;
  var origin = (typeof self !== 'undefined' && self.location && self.location.origin) ? self.location.origin : 'https://scan.esh27.com';
  var u = new URL('/api/upload', origin);
  u.searchParams.set('session', itemSession(item));
  u.searchParams.set('name', String((item && (item.name || item.id)) || 'frame.jpg'));
  var rawMeta = item && item.meta && typeof item.meta === 'object' && !Array.isArray(item.meta) ? item.meta : {};
  var meta = Object.assign({}, rawMeta, { uploadedBy: 'sw-' + SW_VERSION });
  var headers = { 'Content-Type': 'image/jpeg', 'X-Meta': metaB64Url(meta), 'X-Queue-Depth': String(left) };
  if (key) headers['X-Key'] = key;
  return fetch(u.href, { method: 'POST', headers: headers, body: body });
}

async function flushQueue() {
  if (await pageIsVisible()) return; // הדף פתוח – הוא מעלה
  var key = await readKey();
  var db = await openQueue();
  try {
    var ids = await reqP(db.transaction('frames').objectStore('frames').getAllKeys());
    if (!Array.isArray(ids)) return;
    ids.sort(function (a, b) { var sa = String(a), sb = String(b); return sa < sb ? -1 : sa > sb ? 1 : 0; });
    var t0 = Date.now(), failures = 0, ranOut = false;
    for (var i = 0; i < ids.length; i++) {
      if (Date.now() - t0 > BUDGET_MS) { ranOut = true; break; }
      if (await pageIsVisible()) return; // המשתמש חזר לדף – הדף ממשיך
      var item = await reqP(db.transaction('frames').objectStore('frames').get(ids[i]));
      if (!item || typeof item.dataUrl !== 'string') continue;
      var res = null;
      try { res = await uploadOne(item, key, ids.length - i - 1); } catch (_) { res = null; }
      if (res && res.ok) {
        var tx = db.transaction('frames', 'readwrite');
        tx.objectStore('frames').delete(ids[i]);
        await new Promise(function (r) { tx.oncomplete = r; tx.onerror = r; });
        continue;
      }
      if (res && (res.status === 401 || res.status === 403)) return; // חסר מפתח – הדף יבקש
      if (res && res.status === 413) continue; // גדול מדי לשרת: נשאר בתור, הדף יקטין אותו כשייפתח. לא נמחק ולא נספר ככשל
      if (++failures >= 3) break;
    }
    if (failures > 0) throw new Error('upload failed, browser will retry later'); // הדפדפן ינסה שוב עם המתנה
    if (ranOut && self.registration && self.registration.sync && typeof self.registration.sync.register === 'function') await self.registration.sync.register(SYNC_TAG); // נגמר הזמן – ממשיכים באירוע חדש
  } finally {
    db.close();
  }
}
