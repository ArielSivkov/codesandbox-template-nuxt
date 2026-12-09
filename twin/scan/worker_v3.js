// esh27-scan · scan.esh27.com — מקור הוורקר החי (v3).
// הדף וה-service worker נמשכים מהריפו בקומיט נעוץ + בדיקת SHA256, כך ששינוי בענף לא משנה את האתר עד פריסה מכוונת.
// v3.0.2 (01.12.2026): מגיש גם /sw.js (העלאה ברקע), נעוץ לקומיט של סורק v3.0.2.
// v3.0.3: מפתחות אישיים (סוד USER_KEYS = JSON {"שם":"מפתח"}) – כל העלאה מסומנת בשם המעלה בצד השרת, וביטול = מחיקת השם.
// v3.2.0: צילום גדול נשמר ב-D1 בחתיכות (scan_frame_chunks), פרופיל צילום מרוחק (scan_profiles, סוד PROFILE_ADMIN_KEY נפרד), /api/frame למנהל.
//         הנעיצה (SCAN_COMMIT + SHA) לא שונתה כאן: הוורקר הזה עדיין מגיש את דף 3.1.1 עד שמחליפים אותה בכוונה (ראו README).
const WORKER_VERSION = '3.2.0+b39';
// גבולות D1 – developers.cloudflare.com/d1/platform/limits (נבדק 01.12.2026): "Maximum string, BLOB or table row size: 2,000,000 bytes (2 MB)",
// "Queries per Worker invocation: 1000 (Workers Paid) / 50 (Free)", "Maximum database size: 10 GB (Workers Paid) / 500 MB (Free)".
// שורה = התמונה + meta_json + שאר העמודות, לכן נשאר מרווח של 200,000 בייט מתחת לגבול.
const D1_ROW_LIMIT_BYTES = 2000000;
const INLINE_MAX_BYTES = 1800000; // עד כאן: שורה אחת ב-scan_frames, כמו תמיד
const CHUNK_BYTES = 1800000; // מעל זה: חתיכות בגודל הזה ב-scan_frame_chunks
const MAX_FRAME_BYTES = 24000000; // 14 חתיכות + 3 שאילתות ≤ 50 שאילתות לקריאה בתוכנית החינמית
const ADMIN_KEY_MIN_LEN = 24;
const SCAN_COMMIT = 'de9a6aec917e0d3eec0d99424e541010b4d0de3e';
const HTML_SHA256_16 = '76333383993a0956';
const SW_SHA256_16 = '762c897510327777';
const REPO = 'ArielSivkov/codesandbox-template-nuxt';
const PINS = Object.freeze({
  html: Object.freeze({ path: 'twin/scan/scan_esh27_v3.html', sha16: HTML_SHA256_16, test: '__TEST_HTML' }),
  sw: Object.freeze({ path: 'twin/scan/scan_sw.js', sha16: SW_SHA256_16, test: '__TEST_SW' })
});
const CORS = Object.freeze({
'Access-Control-Allow-Origin': '*',
'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
'Access-Control-Allow-Headers': 'Content-Type, X-Key, X-Meta, X-Session-Final, X-Queue-Depth',
'Access-Control-Expose-Headers': 'Retry-After',
'Access-Control-Max-Age': '86400'
});
const HTML_HEADERS = Object.freeze({
'Content-Type': 'text/html; charset=utf-8',
'Cache-Control': 'no-cache, must-revalidate',
'Content-Security-Policy': "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://cdn.jsdelivr.net; media-src 'self' blob:; connect-src 'self' https://scan.esh27.com; worker-src 'self'; frame-ancestors 'none'",
'Permissions-Policy': 'camera=(self), geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self), screen-wake-lock=(self)',
'X-Content-Type-Options': 'nosniff',
'Referrer-Policy': 'strict-origin-when-cross-origin'
});
const SW_HEADERS = Object.freeze({
'Content-Type': 'application/javascript; charset=utf-8',
'Cache-Control': 'no-cache, must-revalidate',
'Service-Worker-Allowed': '/',
'X-Content-Type-Options': 'nosniff'
});
const mem = {};
const d1Ready = new WeakSet();
async function ensureTables(db) {
if (d1Ready.has(db)) return;
await db.prepare('CREATE TABLE IF NOT EXISTS scan_frames (id TEXT PRIMARY KEY, session TEXT, name TEXT, created_at TEXT, content_type TEXT, byte_size INTEGER, lat REAL, lon REAL, heading_deg REAL, mode TEXT, meta_json TEXT, image_blob BLOB)').run();
await db.prepare('CREATE TABLE IF NOT EXISTS scan_frame_chunks (frame_id TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (frame_id, idx))').run();
await db.prepare('CREATE TABLE IF NOT EXISTS scan_profiles (version INTEGER PRIMARY KEY AUTOINCREMENT, profile_id TEXT NOT NULL, created_at TEXT NOT NULL, profile_json TEXT NOT NULL)').run();
d1Ready.add(db);
}
// שמירת צילום ב-D1. קטן: שורה אחת. גדול: חתיכות, ושורת scan_frames (image_blob=NULL, meta.storage) נכתבת אחרונה –
// כך צילום חלקי לא נראה לקוראים, וניסיון חוזר דורס את אותן חתיכות (INSERT OR REPLACE) בלי כפילויות.
async function saveFrameD1(db, f) {
await ensureTables(db);
const id = `${f.session}:${f.name}`;
const u8 = new Uint8Array(f.body);
const chunked = u8.byteLength > INLINE_MAX_BYTES;
const n = chunked ? Math.ceil(u8.byteLength / CHUNK_BYTES) : 0;
for (let i = 0; i < n; i++) {
await db.prepare('INSERT OR REPLACE INTO scan_frame_chunks (frame_id, idx, data) VALUES (?1,?2,?3)').bind(id, i, u8.slice(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES)).run();
}
// חתיכות ישנות מהעלאה קודמת של אותו שם (גדולה יותר, או שהפכה לשורה אחת)
await db.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ?1 AND idx >= ?2').bind(id, n).run();
const meta = { ...f.meta }; // meta.storage נקבע רק כאן, לא לפי מה שהטלפון טוען
delete meta.storage;
if (chunked) meta.storage = { chunked: true, chunks: n, chunkBytes: CHUNK_BYTES, table: 'scan_frame_chunks' };
await db.prepare('INSERT OR REPLACE INTO scan_frames VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)')
.bind(id, f.session, f.name, f.now, f.ct, u8.byteLength, meta.gps?.lat ?? null, meta.gps?.lon ?? null, meta.headingDeg ?? null, String(meta.mode || 'unknown'), JSON.stringify(meta), chunked ? null : f.body).run();
return { chunked, chunks: n };
}
const toU8 = (v) => (v instanceof Uint8Array ? v : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : (v instanceof ArrayBuffer || Array.isArray(v)) ? new Uint8Array(v) : null);
async function readFrameD1(db, session, name) {
await ensureTables(db);
const id = `${session}:${name}`;
const row = await db.prepare('SELECT content_type, byte_size, meta_json, image_blob FROM scan_frames WHERE id = ?1').bind(id).first();
if (!row) return null;
let bytes;
if (row.image_blob !== null && row.image_blob !== undefined) {
bytes = toU8(row.image_blob);
if (!bytes || bytes.byteLength > MAX_FRAME_BYTES) return { bytes: new Uint8Array(0), complete: false, contentType: row.content_type || 'image/jpeg', metaJson: row.meta_json };
} else {
const r = await db.prepare('SELECT idx, data FROM scan_frame_chunks WHERE frame_id = ?1 ORDER BY idx').bind(id).all();
const parts = [];
let totalLen = 0;
for (const x of (r && Array.isArray(r.results) ? r.results : [])) {
const p = toU8(x && x.data);
if (!p || totalLen + p.byteLength > MAX_FRAME_BYTES) return { bytes: new Uint8Array(0), complete: false, contentType: row.content_type || 'image/jpeg', metaJson: row.meta_json };
parts.push(p);
totalLen += p.byteLength;
}
bytes = new Uint8Array(totalLen);
let o = 0;
for (const p of parts) { bytes.set(p, o); o += p.byteLength; }
}
return { bytes, complete: bytes.byteLength === row.byte_size, contentType: row.content_type || 'image/jpeg', metaJson: row.meta_json };
}
const LIMITS = Object.freeze({ d1RowLimitBytes: D1_ROW_LIMIT_BYTES, inlineMaxBytes: INLINE_MAX_BYTES, chunkBytes: CHUNK_BYTES, maxFrameBytes: MAX_FRAME_BYTES });
// סוד מנהל לפרופילים: נפרד ממפתחות ההעלאה. קצר מדי או זהה למפתח העלאה = לא מוגדר (503), כדי שמפתח העלאה לעולם לא יוכל לשנות פרופיל.
function adminState(req, env, uploadKeys) {
const admin = typeof env.PROFILE_ADMIN_KEY === 'string' ? env.PROFILE_ADMIN_KEY : '';
if (admin.length < ADMIN_KEY_MIN_LEN || uploadKeys.some((k) => eqConst(k, admin))) return 'unconfigured';
return eqConst(req.headers.get('X-Admin-Key') || '', admin) ? 'ok' : 'denied';
}
const cleanSeg = (s, fb = 'default') => {
const v = typeof s === 'string' && s.trim() ? s.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '_').slice(0, 128) : '';
return (!v || v === '.' || v === '..') ? fb : v;
};
function eqConst(a, b) {
if (typeof a !== 'string' || typeof b !== 'string' || !a.length || a.length !== b.length) return false;
let d = 0;
for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
return d === 0;
}
function parseMeta(b64) {
if (typeof b64 !== 'string' || !b64 || b64.length > 32768) return {};
try {
const p = b64.replace(/-/g, '+').replace(/_/g, '/');
const raw = atob(p + '='.repeat((4 - (p.length % 4)) % 4));
const u8 = new Uint8Array(raw.length);
for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
const m = JSON.parse(new TextDecoder().decode(u8));
if (!m || typeof m !== 'object' || Array.isArray(m)) return {};
for (const k of ['ua', 'userAgent', 'email', 'phone', 'clientPhone', 'ipAddress']) delete m[k];
return m;
} catch (_) { return {}; }
}
function envVals(env) {
  if (!env || typeof env !== 'object') return [];
  const out = [];
  for (const k of Object.keys(env)) { try { out.push(env[k]); } catch (_) {} }
  return out;
}
const findR2 = (env) => envVals(env).find((v) => v && typeof v === 'object' && typeof v.put === 'function' && typeof v.head === 'function');
const findD1 = (env) => envVals(env).find((v) => v && typeof v === 'object' && typeof v.prepare === 'function');
const findKv = (env) => envVals(env).find((v) => v && typeof v === 'object' && typeof v.put === 'function' && typeof v.get === 'function' && typeof v.head !== 'function' && typeof v.prepare !== 'function');
// PROFILE-SANITIZER-BEGIN — אותו קוד בדיוק בדף (scan_esh27_v3.html) ובוורקר (worker_v3.js); test-profile.mjs בודק שהם זהים.
// פרופיל צילום יכול רק לכוון צילום: רשימה סגורה של שדות, טווחים מספריים, ושום טקסט חופשי. שדה לא מוכר נזרק; ערך לא תקין פוסל את הפרופיל.
var PROFILE_MAX_JSON = 4096;
var PROFILE_MAX_FRAMES_PER_MIN = 120; // תקרת קצב: פרופיל לא יכול להציף את הטלפון או את D1
var PROFILE_SPEC = {
  capture: {
    path: ['enum', ['photo', 'video', 'legacy']],
    width: ['int', 320, 8192],
    height: ['int', 240, 8192],
    photoMaxEdge: ['int', 640, 8192],
    jpegQuality: ['num', 0.5, 0.98],
    oversize: ['enum', ['chunk', 'reencode']]
  },
  trigger: {
    type: ['enum', ['auto', 'distance', 'angle', 'time', 'burst']],
    meters: ['num', 0.5, 200],
    degrees: ['num', 5, 180],
    ms: ['int', 500, 600000],
    burstSeconds: ['num', 1, 3],
    burstFps: ['int', 1, 10],
    burstEveryMs: ['int', 1000, 600000]
  },
  camera: {
    focusMode: ['enum', ['manual', 'single-shot', 'continuous']],
    focusDistance: ['num', 0, 100],
    exposureMode: ['enum', ['manual', 'single-shot', 'continuous']],
    exposureTime: ['num', 1, 10000],
    exposureCompensation: ['num', -4, 4],
    iso: ['num', 25, 12800],
    whiteBalanceMode: ['enum', ['manual', 'single-shot', 'continuous']],
    colorTemperature: ['num', 2000, 10000],
    zoom: ['num', 1, 10],
    torch: ['bool'],
    frameRate: ['num', 1, 60]
  }
};
function sanitizeProfile(raw) {
  var out = { ok: false, profile: null, dropped: [], errors: [] };
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var plain = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); };
  if (!plain(raw)) { out.errors.push('not-an-object'); return out; }
  var size = 0;
  try { size = JSON.stringify(raw).length; } catch (_) { out.errors.push('not-json'); return out; }
  if (size > PROFILE_MAX_JSON) { out.errors.push('too-large'); return out; }
  if (typeof raw.id !== 'string' || !/^[A-Za-z0-9._-]{1,40}$/.test(raw.id)) out.errors.push('id');
  var prof = { id: String(raw.id) };
  var keys = Object.keys(raw);
  for (var i = 0; i < keys.length; i++) {
    var sec = keys[i];
    if (sec === 'id') continue;
    if (!has(PROFILE_SPEC, sec)) { out.dropped.push(sec); continue; }
    if (!plain(raw[sec])) { out.errors.push(sec); continue; }
    var clean = {}, fields = Object.keys(raw[sec]);
    for (var j = 0; j < fields.length; j++) {
      var f = fields[j], rule = has(PROFILE_SPEC[sec], f) ? PROFILE_SPEC[sec][f] : null, v = raw[sec][f];
      if (!rule) { out.dropped.push(sec + '.' + f); continue; }
      var good = false;
      if (rule[0] === 'enum') good = typeof v === 'string' && rule[1].indexOf(v) >= 0;
      else if (rule[0] === 'bool') good = v === true || v === false;
      else good = typeof v === 'number' && isFinite(v) && v >= rule[1] && v <= rule[2] && (rule[0] !== 'int' || Math.floor(v) === v);
      if (good) clean[f] = v; else out.errors.push(sec + '.' + f);
    }
    prof[sec] = clean;
  }
  var t = prof.trigger;
  if (t && t.type) {
    var need = { distance: ['meters'], angle: ['degrees'], time: ['ms'], burst: ['burstSeconds', 'burstFps', 'burstEveryMs'], auto: [] }[t.type] || [];
    for (var n = 0; n < need.length; n++) if (!has(t, need[n])) out.errors.push('trigger.' + need[n] + '-missing');
    if (t.type === 'burst' && !out.errors.length) {
      if (t.burstEveryMs < t.burstSeconds * 1000) out.errors.push('trigger.burst-overlap');
      if ((t.burstSeconds * t.burstFps) * (60000 / t.burstEveryMs) > PROFILE_MAX_FRAMES_PER_MIN) out.errors.push('trigger.burst-rate');
    }
  } else if (t) {
    out.errors.push('trigger.type-missing');
  }
  if (out.errors.length) return out;
  out.ok = true;
  out.profile = prof;
  return out;
}
// PROFILE-SANITIZER-END
const jsonRes = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
async function loadPinned(env, kind) {
const pin = PINS[kind];
if (mem[kind]) return mem[kind];
if (env && typeof env[pin.test] === 'string') return env[pin.test];
if (!/^[0-9a-f]{7,40}$/i.test(SCAN_COMMIT)) throw new Error('SCAN_COMMIT not pinned to hex SHA');
const urls = [
`https://cdn.jsdelivr.net/gh/${REPO}@${SCAN_COMMIT}/${pin.path}`,
`https://raw.githubusercontent.com/${REPO}/${SCAN_COMMIT}/${pin.path}`
];
for (const u of urls) {
let r;
try { r = await fetch(u, { cf: { cacheTtl: 86400, cacheEverything: true } }); } catch (_) { continue; }
if (!r || !r.ok) continue;
const buf = await r.arrayBuffer();
const hashBuf = await crypto.subtle.digest('SHA-256', buf);
const hex16 = Array.from(new Uint8Array(hashBuf)).slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
if (hex16 !== pin.sha16) throw new Error(`${kind} SHA256 mismatch: got ${hex16}`);
mem[kind] = new TextDecoder().decode(buf);
return mem[kind];
}
throw new Error(`Failed to fetch pinned ${kind}`);
}
export default {
async fetch(req, env) {
try {
if (!req || typeof req.url !== 'string' || !req.headers || typeof req.headers.get !== 'function') {
return jsonRes({ ok: false, code: 'BAD_REQUEST' }, 400);
}
env = env && typeof env === 'object' ? env : {};
if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
let url;
try { url = new URL(req.url); } catch (_) { return jsonRes({ ok: false, code: 'BAD_REQUEST' }, 400); }
const p = url.pathname;
const isGet = req.method === 'GET' || req.method === 'HEAD';
if ((p === '/' || p === '/index.html') && isGet) {
const html = await loadPinned(env, 'html');
return new Response(req.method === 'HEAD' ? null : html, { status: 200, headers: HTML_HEADERS });
}
if (p === '/sw.js' && isGet) {
const js = await loadPinned(env, 'sw');
return new Response(req.method === 'HEAD' ? null : js, { status: 200, headers: SW_HEADERS });
}
if (p === '/favicon.ico') return new Response(null, { status: 204 });
if (p === '/api/health' || p === '/health') {
if (!isGet) return jsonRes({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
return jsonRes({ ok: true, service: 'esh27-scan', version: WORKER_VERSION, commit: SCAN_COMMIT, sw: true, tiers: { r2: !!findR2(env), d1: !!findD1(env), kv: !!findKv(env) } });
}
const rawKey = env.SCAN_KEY || env.KEY || env.AUTH_KEY || env.API_KEY || env.UPLOAD_KEY || env.TOKEN;
const expectedKey = typeof rawKey === 'string' && rawKey.length > 0 ? rawKey : '';
const givenKey = req.headers.get('X-Key') || url.searchParams.get('k') || '';
let uploader = null;
const uploadKeys = expectedKey ? [String(expectedKey)] : [];
let users = {};
try {
const parsed = env.USER_KEYS ? JSON.parse(env.USER_KEYS) : null;
users = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
} catch (_) { users = {}; }
for (const k of Object.values(users)) if (typeof k === 'string' && k.length >= 12) uploadKeys.push(k);
if (expectedKey && eqConst(givenKey, String(expectedKey))) uploader = 'ariel';
else if (givenKey) {
for (const [who, k] of Object.entries(users)) if (typeof k === 'string' && k.length >= 12 && eqConst(givenKey, k)) { uploader = cleanSeg(who, 'user'); break; }
}
const authed = uploadKeys.length === 0 || !!uploader;
if ((p === '/api/upload' || p === '/upload') && req.method === 'POST') {
if (!authed) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
const session = cleanSeg(url.searchParams.get('session'), 'default_session');
const name = cleanSeg(url.searchParams.get('name'), `${Date.now()}.jpg`);
const meta = parseMeta(req.headers.get('X-Meta') || '');
if (uploader) meta.uploader = uploader; else delete meta.uploader;
const ct = req.headers.get('Content-Type') || 'image/jpeg';
const tooLarge = () => jsonRes({ ok: false, code: 'FRAME_TOO_LARGE', maxFrameBytes: MAX_FRAME_BYTES, keepInClientIdb: true }, 413);
const cl = Number(req.headers.get('Content-Length') || '0');
if (Number.isFinite(cl) && (cl < 0 || cl > MAX_FRAME_BYTES)) return tooLarge();
const body = await req.arrayBuffer();
if (!body || typeof body.byteLength !== 'number' || !body.byteLength) return jsonRes({ ok: false, code: 'EMPTY_BODY' }, 400);
if (body.byteLength > MAX_FRAME_BYTES) return tooLarge(); // הדף מקטין ושולח שוב; הצילום נשאר בטלפון
const now = new Date().toISOString();
let d1Error = null;
const r2 = findR2(env);
if (r2) {
try {
await Promise.all([
r2.put(`sessions/${session}/images/${name}`, body, { httpMetadata: { contentType: ct } }),
r2.put(`sessions/${session}/meta/${name}.json`, JSON.stringify({ ...meta, storedAt: now, v: WORKER_VERSION }))
]);
return jsonRes({ ok: true, storage: 'r2', session, name, byteSize: body.byteLength, kvWrites: 0 });
} catch (_) {}
}
const db = findD1(env);
if (db) {
try {
const saved = await saveFrameD1(db, { session, name, now, ct, body, meta });
return jsonRes({ ok: true, storage: saved.chunked ? 'd1-chunked' : 'd1', chunks: saved.chunks, session, name, byteSize: body.byteLength, kvWrites: 0 });
} catch (e) { d1Error = String(e && e.message ? e.message : e).slice(0, 200); } // לא בולעים בשקט: הסיבה חוזרת לדף ב-503
}
const kv = findKv(env);
if (kv) {
try {
await kv.put(`frame:${session}:${name}`, body, { metadata: { session, name, byteSize: body.byteLength, storedAt: now, gps: meta.gps || null } });
return jsonRes({ ok: true, storage: 'kv-single', session, name, byteSize: body.byteLength, kvWrites: 1 });
} catch (e) {
const q = /limit|quota|429|10048/i.test(String(e));
return jsonRes({ ok: false, code: q ? 'KV_QUOTA_EXCEEDED' : 'STORAGE_UNAVAILABLE', d1Error, keepInClientIdb: true, retryAfterSec: 300 }, 503, { 'Retry-After': '300' });
}
}
return jsonRes({ ok: false, code: d1Error ? 'D1_WRITE_FAILED' : 'NO_STORAGE_BINDING', d1Error, keepInClientIdb: true, retryAfterSec: 300 }, 503, { 'Retry-After': '300' });
}
// ---------- פרופיל צילום מרוחק ----------
// GET: אותו מפתח כמו העלאה. POST: רק סוד המנהל (X-Admin-Key); מפתח העלאה לא מספיק. כל POST = גרסה חדשה, הגבוהה ביותר פעילה.
if (p === '/api/profile' && isGet) {
if (!authed) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
const db = findD1(env);
if (!db) return jsonRes({ ok: true, active: false, reason: 'no-d1', limits: LIMITS });
await ensureTables(db);
const want = Number(url.searchParams.get('version') || '0');
const row = Number.isInteger(want) && want > 0
? await db.prepare('SELECT version, profile_id, created_at, profile_json FROM scan_profiles WHERE version = ?1').bind(want).first()
: await db.prepare('SELECT version, profile_id, created_at, profile_json FROM scan_profiles ORDER BY version DESC LIMIT 1').first();
if (!row) return jsonRes({ ok: true, active: false, reason: 'none', limits: LIMITS });
let stored = null;
try { stored = JSON.parse(row.profile_json); } catch (_) {}
const chk = sanitizeProfile(stored); // בודקים שוב גם ביציאה
if (!chk.ok) return jsonRes({ ok: true, active: false, reason: 'stored-invalid', version: row.version, limits: LIMITS });
return jsonRes({ ok: true, active: true, version: row.version, id: chk.profile.id, updatedAt: row.created_at, profile: chk.profile, limits: LIMITS });
}
if (p === '/api/profile' && req.method === 'POST') {
const adm = adminState(req, env, uploadKeys);
if (adm === 'unconfigured') return jsonRes({ ok: false, code: 'ADMIN_NOT_CONFIGURED' }, 503);
if (adm !== 'ok') return jsonRes({ ok: false, error: 'Forbidden' }, 403);
const db = findD1(env);
if (!db) return jsonRes({ ok: false, code: 'NO_D1' }, 503);
const text = await req.text();
if (text.length > PROFILE_MAX_JSON) return jsonRes({ ok: false, code: 'PROFILE_INVALID', errors: ['too-large'] }, 400);
let raw = null;
try { raw = JSON.parse(text); } catch (_) { return jsonRes({ ok: false, code: 'PROFILE_INVALID', errors: ['not-json'] }, 400); }
const chk = sanitizeProfile(raw);
if (!chk.ok) return jsonRes({ ok: false, code: 'PROFILE_INVALID', errors: chk.errors, dropped: chk.dropped }, 400);
await ensureTables(db);
const now = new Date().toISOString();
await db.prepare('INSERT INTO scan_profiles (profile_id, created_at, profile_json) VALUES (?1,?2,?3)').bind(chk.profile.id, now, JSON.stringify(chk.profile)).run();
const row = await db.prepare('SELECT version FROM scan_profiles ORDER BY version DESC LIMIT 1').first();
return jsonRes({ ok: true, version: row ? row.version : null, id: chk.profile.id, updatedAt: now, profile: chk.profile, dropped: chk.dropped });
}
// צילום שלם (גם אם נשמר בחתיכות) – למנהל בלבד, כדי שמפתח העלאה לא יוכל לקרוא צילומים של אחרים.
if (p === '/api/frame' && isGet) {
const adm = adminState(req, env, uploadKeys);
if (adm === 'unconfigured') return jsonRes({ ok: false, code: 'ADMIN_NOT_CONFIGURED' }, 503);
if (adm !== 'ok') return jsonRes({ ok: false, error: 'Forbidden' }, 403);
const db = findD1(env);
if (!db) return jsonRes({ ok: false, code: 'NO_D1' }, 503);
const fr = await readFrameD1(db, cleanSeg(url.searchParams.get('session'), ''), cleanSeg(url.searchParams.get('name'), ''));
if (!fr) return jsonRes({ ok: false, code: 'NOT_FOUND' }, 404);
if (!fr.complete) return jsonRes({ ok: false, code: 'FRAME_INCOMPLETE', got: fr.bytes.byteLength }, 500);
const safeCt = /^image\/(jpeg|jpg|png|webp)$/i.test(String(fr.contentType || '').split(';')[0].trim()) ? String(fr.contentType).split(';')[0].trim().toLowerCase() : 'application/octet-stream';
return new Response(req.method === 'HEAD' ? null : fr.bytes, { status: 200, headers: { 'Content-Type': safeCt, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
if ((p === '/api/session-summary' || p === '/session-summary') && req.method === 'POST') {
if (!authed) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
return jsonRes({ ok: true, storage: 'ack-zero-kv' });
}
return new Response('404 Not Found – scan.esh27.com', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
} catch (err) {
return jsonRes({ ok: false, code: 'WORKER_GUARDED_EXCEPTION', error: 'internal error', keepInClientIdb: true, retryAfterSec: 120 }, 503, { 'Retry-After': '120' });
}
}
};
