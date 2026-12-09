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
  self.addEventListener('install', function () { try { if (typeof self.skipWaiting === 'function') self.skipWaiting(); } catch (_) {} });
  self.addEventListener('activate', function (e) {
    try {
      if (e && typeof e.waitUntil === 'function' && self.clients && typeof self.clients.claim === 'function') e.waitUntil(self.clients.claim());
    } catch (_) {}
  });

  self.addEventListener('sync', function (e) {
    try {
      if (e && e.tag === SYNC_TAG && typeof e.waitUntil === 'function') e.waitUntil(flushQueue());
    } catch (_) {}
  });
}

function safeStr(v, fb) {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return fb || '';
}

function idbOpen(name, upgrade) {
  return new Promise(function (resolve, reject) {
    try {
      if (typeof indexedDB === 'undefined' || !indexedDB || typeof indexedDB.open !== 'function') {
        reject(new Error('indexedDB unavailable'));
        return;
      }
      var r = indexedDB.open(name, 1);
      r.onupgradeneeded = function (ev) { upgrade(ev.target.result); };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    } catch (err) { reject(err); }
  });
}
function openQueue() {
  // אותה גרסה ואותו מבנה כמו בדף – כדי לא לשבור אותו לעולם
  return idbOpen(QUEUE_DB, function (db) {
    if (!db.objectStoreNames.contains('frames')) db.createObjectStore('frames', { keyPath: 'id' });
  });
}
function safeProp(o, k) {
  if (!o || typeof o !== 'object') return undefined;
  try { return o[k]; } catch (_) { return undefined; }
}
function reqP(req) {
  return new Promise(function (resolve, reject) {
    if (!req || typeof req !== 'object') { reject(new Error('bad idb request')); return; }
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
  finally { if (db) try { db.close(); } catch (_) {} }
}

async function pageIsVisible() {
  try {
    if (typeof self === 'undefined' || !self.clients || typeof self.clients.matchAll !== 'function') return false;
    var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    return Array.isArray(list) && list.some(function (c) { return c && c.visibilityState === 'visible'; });
  } catch (_) { return false; }
}

function itemSession(item) {
  if (!item || typeof item !== 'object') return 'bg_' + new Date().toISOString().slice(0, 10);
  var s = safeProp(item, 'session');
  if (typeof s === 'string' && s.trim()) return s.trim();
  var mt = safeProp(item, 'meta');
  var ms = mt && typeof mt === 'object' ? safeProp(mt, 'session') : undefined;
  if (typeof ms === 'string' && ms.trim()) return ms.trim();
  var m = /^(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})_\d{5}$/.exec(safeStr(safeProp(item, 'id'), ''));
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
  var rawOrigin = (typeof self !== 'undefined' && self.location && typeof self.location.origin === 'string') ? self.location.origin : '';
  var origin = /^https?:\/\//i.test(rawOrigin) ? rawOrigin : 'https://scan.esh27.com';
  var u;
  try { u = new URL('/api/upload', origin); } catch (_) { u = new URL('/api/upload', 'https://scan.esh27.com'); }
  u.searchParams.set('session', itemSession(item));
  var nm = safeStr(item.name, '') || safeStr(item.id, '') || 'frame.jpg';
  u.searchParams.set('name', nm);
  var rawMeta = item && item.meta && typeof item.meta === 'object' && !Array.isArray(item.meta) ? item.meta : {};
  var meta = Object.assign({}, rawMeta, { uploadedBy: 'sw-' + SW_VERSION });
  var qDepth = (typeof left === 'number' && Number.isFinite(left) && left >= 0) ? String(Math.floor(left)) : '0';
  var headers = { 'Content-Type': 'image/jpeg', 'X-Meta': metaB64Url(meta), 'X-Queue-Depth': qDepth };
  if (typeof key === 'string' && key) headers['X-Key'] = key;
  return fetch(u.href, { method: 'POST', headers: headers, body: body });
}

async function flushQueue() {
  if (await pageIsVisible()) return; // הדף פתוח – הוא מעלה
  var key = await readKey();
  var db = await openQueue();
  try {
    var ids = await reqP(db.transaction('frames').objectStore('frames').getAllKeys());
    if (!Array.isArray(ids)) return;
    ids.sort(function (a, b) { var sa = safeStr(a, ''), sb = safeStr(b, ''); return sa < sb ? -1 : sa > sb ? 1 : 0; });
    var t0 = Date.now(), failures = 0, ranOut = false;
    for (var i = 0; i < ids.length; i++) {
      if (Date.now() - t0 > BUDGET_MS) { ranOut = true; break; }
      if (await pageIsVisible()) return; // המשתמש חזר לדף – הדף ממשיך
      var item = null;
      try { item = await reqP(db.transaction('frames').objectStore('frames').get(ids[i])); } catch (_) { continue; }
      if (!item || typeof item.dataUrl !== 'string') continue;
      var res = null;
      try { res = await uploadOne(item, key, ids.length - i - 1); } catch (_) { res = null; }
      if (res && res.ok) {
        try {
          var tx = db.transaction('frames', 'readwrite');
          tx.objectStore('frames').delete(ids[i]);
          await new Promise(function (r) { tx.oncomplete = r; tx.onerror = r; });
        } catch (_) {}
        continue;
      }
      if (res && (res.status === 401 || res.status === 403)) return; // חסר מפתח – הדף יבקש
      if (res && res.status === 413) continue; // גדול מדי לשרת: נשאר בתור, הדף יקטין אותו כשייפתח. לא נמחק ולא נספר ככשל
      if (++failures >= 3) break;
    }
    if (failures > 0) throw new Error('upload failed, browser will retry later'); // הדפדפן ינסה שוב עם המתנה
    if (ranOut && self.registration && self.registration.sync && typeof self.registration.sync.register === 'function') {
      try { await self.registration.sync.register(SYNC_TAG); } catch (_) {} // נגמר הזמן – ממשיכים באירוע חדש
    }
  } finally {
    try { db.close(); } catch (_) {}
  }
}
