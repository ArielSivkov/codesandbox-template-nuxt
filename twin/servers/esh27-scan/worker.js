const WORKER_VERSION = '3.2.0-beta1+public';
const D1_ROW_LIMIT_BYTES = 2000000;
const INLINE_MAX_BYTES = 1800000; // עד כאן: שורה אחת ב-scan_frames, כמו תמיד
const CHUNK_BYTES = 1800000; // מעל זה: חתיכות בגודל הזה ב-scan_frame_chunks
const MAX_FRAME_BYTES = 24000000; // 14 חתיכות + 3 שאילתות ≤ 50 שאילתות לקריאה בתוכנית החינמית
const ADMIN_KEY_MIN_LEN = 24;
const SCAN_COMMIT = '984e87b290a841bc0e15dff7541af768b60d99e2';
const HTML_SHA256_16 = '120a2a2cb0e5a655';
const SW_SHA256_16 = '86c5c9800d741673';
const REPO = 'ArielSivkov/codesandbox-template-nuxt';
const PINS = {
  html: { path: 'twin/scan/scan_esh27_v3.html', sha16: HTML_SHA256_16, test: '__TEST_HTML' },
  sw: { path: 'twin/scan/scan_sw.js', sha16: SW_SHA256_16, test: '__TEST_SW' }
};
const CORS = {
'Access-Control-Allow-Origin': '*',
'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
'Access-Control-Allow-Headers': 'Content-Type, X-Key, X-Meta, X-Session-Final, X-Queue-Depth',
'Access-Control-Expose-Headers': 'Retry-After',
'Access-Control-Max-Age': '86400'
};
const HTML_HEADERS = {
'Content-Type': 'text/html; charset=utf-8',
'Cache-Control': 'no-cache, must-revalidate',
'Content-Security-Policy': "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://cdn.jsdelivr.net; media-src 'self' blob:; connect-src 'self' https://scan.esh27.com; worker-src 'self'; frame-ancestors 'none'",
'Permissions-Policy': 'camera=(self), geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self), screen-wake-lock=(self)',
'X-Content-Type-Options': 'nosniff',
'Referrer-Policy': 'strict-origin-when-cross-origin'
};
const SW_HEADERS = {
'Content-Type': 'application/javascript; charset=utf-8',
'Cache-Control': 'no-cache, must-revalidate',
'Service-Worker-Allowed': '/',
'X-Content-Type-Options': 'nosniff'
};
const mem = {};
let d1Ready = false;
async function ensureTables(db) {
if (d1Ready) return;
await db.prepare('CREATE TABLE IF NOT EXISTS scan_frames (id TEXT PRIMARY KEY, session TEXT, name TEXT, created_at TEXT, content_type TEXT, byte_size INTEGER, lat REAL, lon REAL, heading_deg REAL, mode TEXT, meta_json TEXT, image_blob BLOB)').run();
await db.prepare('CREATE TABLE IF NOT EXISTS scan_frame_chunks (frame_id TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (frame_id, idx))').run();
await db.prepare('CREATE TABLE IF NOT EXISTS scan_profiles (version INTEGER PRIMARY KEY AUTOINCREMENT, profile_id TEXT NOT NULL, created_at TEXT NOT NULL, profile_json TEXT NOT NULL)').run();
d1Ready = true;
}
async function saveFrameD1(db, f) {
await ensureTables(db);
const id = `${f.session}:${f.name}`;
const u8 = new Uint8Array(f.body);
const chunked = u8.byteLength > INLINE_MAX_BYTES;
const n = chunked ? Math.ceil(u8.byteLength / CHUNK_BYTES) : 0;
for (let i = 0; i < n; i++) {
await db.prepare('INSERT OR REPLACE INTO scan_frame_chunks (frame_id, idx, data) VALUES (?1,?2,?3)').bind(id, i, u8.slice(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES)).run();
}
await db.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ?1 AND idx >= ?2').bind(id, n).run();
const meta = { ...f.meta }; // meta.storage נקבע רק כאן, לא לפי מה שהטלפון טוען
delete meta.storage;
if (chunked) meta.storage = { chunked: true, chunks: n, chunkBytes: CHUNK_BYTES, table: 'scan_frame_chunks' };
await db.prepare('INSERT OR REPLACE INTO scan_frames VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)')
.bind(id, f.session, f.name, f.now, f.ct, u8.byteLength, meta.gps?.lat ?? null, meta.gps?.lon ?? null, meta.headingDeg ?? null, String(meta.mode || 'unknown'), JSON.stringify(meta), chunked ? null : f.body).run();
return { chunked, chunks: n };
}
const toU8 = (v) => (v instanceof Uint8Array ? v : new Uint8Array(v || []));
async function readFrameD1(db, session, name) {
await ensureTables(db);
const id = `${session}:${name}`;
const row = await db.prepare('SELECT content_type, byte_size, meta_json, image_blob FROM scan_frames WHERE id = ?1').bind(id).first();
if (!row) return null;
let bytes;
if (row.image_blob !== null && row.image_blob !== undefined) bytes = toU8(row.image_blob);
else {
const r = await db.prepare('SELECT idx, data FROM scan_frame_chunks WHERE frame_id = ?1 ORDER BY idx').bind(id).all();
const parts = (r.results || []).map((x) => toU8(x.data));
bytes = new Uint8Array(parts.reduce((a, p) => a + p.byteLength, 0));
let o = 0;
for (const p of parts) { bytes.set(p, o); o += p.byteLength; }
}
return { bytes, complete: bytes.byteLength === row.byte_size, contentType: row.content_type || 'image/jpeg', metaJson: row.meta_json };
}
const LIMITS = { d1RowLimitBytes: D1_ROW_LIMIT_BYTES, inlineMaxBytes: INLINE_MAX_BYTES, chunkBytes: CHUNK_BYTES, maxFrameBytes: MAX_FRAME_BYTES };
function adminState(req, env, uploadKeys) {
const admin = typeof env.PROFILE_ADMIN_KEY === 'string' ? env.PROFILE_ADMIN_KEY : '';
if (admin.length < ADMIN_KEY_MIN_LEN || uploadKeys.some((k) => eqConst(k, admin))) return 'unconfigured';
return eqConst(req.headers.get('X-Admin-Key') || '', admin) ? 'ok' : 'denied';
}
const cleanSeg = (s, fb = 'default') => (typeof s === 'string' && s.trim() ? s.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '_').slice(0, 128) : fb) || fb;
function eqConst(a, b) {
if (typeof a !== 'string' || typeof b !== 'string' || !a.length || a.length !== b.length) return false;
let d = 0;
for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
return d === 0;
}
function parseMeta(b64) {
if (!b64) return {};
try {
const p = b64.replace(/-/g, '+').replace(/_/g, '/');
const raw = atob(p + '='.repeat((4 - (p.length % 4)) % 4));
const u8 = new Uint8Array(raw.length);
for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
const m = JSON.parse(new TextDecoder().decode(u8));
for (const k of ['ua', 'userAgent', 'email', 'phone', 'clientPhone', 'ipAddress']) delete m[k];
return m;
} catch (_) { return {}; }
}
const findR2 = (env) => env && Object.values(env).find((v) => v && typeof v === 'object' && typeof v.put === 'function' && typeof v.head === 'function');
const findD1 = (env) => env && Object.values(env).find((v) => v && typeof v === 'object' && typeof v.prepare === 'function');
const findKv = (env) => env && Object.values(env).find((v) => v && typeof v === 'object' && typeof v.put === 'function' && typeof v.get === 'function' && typeof v.head !== 'function' && typeof v.prepare !== 'function');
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
const r = await fetch(u, { cf: { cacheTtl: 86400, cacheEverything: true } });
if (!r.ok) continue;
const buf = await r.arrayBuffer();
const hashBuf = await crypto.subtle.digest('SHA-256', buf);
const hex16 = Array.from(new Uint8Array(hashBuf)).slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
if (hex16 !== pin.sha16) throw new Error(`${kind} SHA256 mismatch: got ${hex16}`);
mem[kind] = new TextDecoder().decode(buf);
return mem[kind];
}
throw new Error(`Failed to fetch pinned ${kind}`);
}

// ---------- העלאה ציבורית אנונימית (PUBLIC_UPLOADS === '1') ----------
// תמונות אנונימיות לא נכנסות ל-scan_frames: הן יושבות ב-public_frames (הסגר) עד אישור ידני של מנהל.
// IP גולמי לא נשמר: רק SHA-256 של (מלח | תאריך | IP), והמלח מתחלף בכל יום.
const PUBLIC_MAX_BYTES = 3000000;
const PUBLIC_PER_HOUR = 60;
const PUBLIC_PER_DAY = 300;
const PUBLIC_DDL = [
  'CREATE TABLE IF NOT EXISTS public_frames (id TEXT PRIMARY KEY, session TEXT, name TEXT, created_at TEXT, content_type TEXT, byte_size INTEGER, lat REAL, lon REAL, heading_deg REAL, mode TEXT, meta_json TEXT, image_blob BLOB, status TEXT NOT NULL DEFAULT \'pending\', needs_blur INTEGER NOT NULL DEFAULT 1, ip_hash TEXT, reviewed_at TEXT)',
  'CREATE INDEX IF NOT EXISTS public_frames_status ON public_frames (status, created_at)',
  'CREATE TABLE IF NOT EXISTS public_rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp TEXT NOT NULL)'
];
let publicReady = false;
async function ensurePublicTables(db) {
  if (publicReady) return;
  await ensureTables(db);
  for (const q of PUBLIC_DDL) await db.prepare(q).run();
  publicReady = true;
}
// ממתינים יותר מ-30 יום נמחקים (התמונה והחתיכות), כפי שכתוב במסך ההסכמה. רץ בכל פעולת מנהל ובכל העלאה ציבורית; זול (אינדקס לפי סטטוס+תאריך לא נדרש בנפח הזה).
const PUBLIC_PENDING_TTL_DAYS = 30;
async function purgeExpiredPublic(db, nowMs = Date.now()) {
  const cutoff = new Date(nowMs - PUBLIC_PENDING_TTL_DAYS * 86400000).toISOString();
  const r = await db.prepare("SELECT id FROM public_frames WHERE status = 'pending' AND created_at < ?1 LIMIT 40").bind(cutoff).all();
  const ids = (r.results || []).map((x) => x.id);
  for (const id of ids) {
    await db.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ?1').bind('pub:' + id).run();
    await db.prepare("UPDATE public_frames SET status = 'expired', image_blob = NULL, reviewed_at = ?2 WHERE id = ?1").bind(id, new Date(nowMs).toISOString()).run();
  }
  return ids.length;
}
// JPEG (FF D8 FF) או WebP (RIFF....WEBP) לפי בתים ראשונים. הכותרת Content-Type לא סומכים עליה.
function sniffImage(u8) {
  if (!u8 || u8.length < 12) return null;
  if (u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return 'image/jpeg';
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50) return 'image/webp';
  return null;
}
async function ipHash(req, env, now = new Date()) {
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  const salt = typeof env.PUBLIC_SALT === 'string' && env.PUBLIC_SALT ? env.PUBLIC_SALT : 'esh27-scan-public';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${now.toISOString().slice(0, 10)}|${ip}`));
  return Array.from(new Uint8Array(buf)).slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// מונה לפי שעה ולפי יום, ב-D1. מחזיר { ok } או { ok:false, retryAfterSec, scope }. סופר רק צילום שעבר את כל הבדיקות האחרות.
async function checkRate(db, hash, now = new Date()) {
  await ensurePublicTables(db);
  const iso = now.toISOString();
  const hk = `h:${hash}:${iso.slice(0, 13)}`;
  const dk = `d:${hash}:${iso.slice(0, 10)}`;
  const get = async (k) => { const r = await db.prepare('SELECT n FROM public_rate WHERE k = ?1').bind(k).first(); return r ? Number(r.n) : 0; };
  const [h, d] = [await get(hk), await get(dk)];
  const nextHour = Math.ceil((3600 - (now.getUTCMinutes() * 60 + now.getUTCSeconds())) || 1);
  if (h >= PUBLIC_PER_HOUR) return { ok: false, scope: 'hour', retryAfterSec: nextHour };
  if (d >= PUBLIC_PER_DAY) return { ok: false, scope: 'day', retryAfterSec: Math.max(60, 86400 - (now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds())) };
  const up = 'INSERT INTO public_rate (k, n, exp) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = n + 1';
  await db.prepare(up).bind(hk, new Date(now.getTime() + 2 * 3600e3).toISOString()).run();
  await db.prepare(up).bind(dk, new Date(now.getTime() + 2 * 86400e3).toISOString()).run();
  if (Math.random() < 0.02) await db.prepare('DELETE FROM public_rate WHERE exp < ?1').bind(iso).run();
  return { ok: true, hour: h + 1, day: d + 1 };
}
async function savePublicFrame(db, f) {
  await ensurePublicTables(db);
  await purgeExpiredPublic(db);
  const id = `${f.session}:${f.name}`;
  const u8 = new Uint8Array(f.body);
  const chunked = u8.byteLength > INLINE_MAX_BYTES;
  const n = chunked ? Math.ceil(u8.byteLength / CHUNK_BYTES) : 0;
  for (let i = 0; i < n; i++) {
    // חתיכות מאוחסנות עם קידומת pub: כך שהקריאה הרגילה של scan_frames לא רואה אותן עד האישור
    await db.prepare('INSERT OR REPLACE INTO scan_frame_chunks (frame_id, idx, data) VALUES (?1,?2,?3)').bind('pub:' + id, i, u8.slice(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES)).run();
  }
  const meta = { ...f.meta };
  delete meta.storage;
  if (chunked) meta.storage = { chunked: true, chunks: n, chunkBytes: CHUNK_BYTES, table: 'scan_frame_chunks' };
  await db.prepare('INSERT OR REPLACE INTO public_frames (id, session, name, created_at, content_type, byte_size, lat, lon, heading_deg, mode, meta_json, image_blob, status, needs_blur, ip_hash) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,\'pending\',?13,?14)')
    .bind(id, f.session, f.name, f.now, f.ct, u8.byteLength, meta.gps?.lat ?? null, meta.gps?.lon ?? null, meta.headingDeg ?? null, String(meta.mode || 'unknown'), JSON.stringify(meta), chunked ? null : f.body, f.needsBlur ? 1 : 0, f.ipHash).run();
  return { chunked, chunks: n, id };
}
// בלמים כוללים (פסק סנהדרין 011): תקרה יומית לכל המעלים יחד, וכיבוי אוטומטי כשההסגר מתמלא. ניתנים לכוונון ב-env.
const PUBLIC_DAILY_FRAMES = 150;            // צילומים ציבוריים ליום, כל המעלים יחד
const PUBLIC_DAILY_BYTES = 60 * 1024 * 1024; // בייטים ליום, כל המעלים יחד (D1 החינמי 500MB, כבר תפוס חלקית)
const PUBLIC_PENDING_MAX = 200;             // ממתינים לבדיקה: מעל זה ההעלאה נעצרת עד שאדם בודק
const PUBLIC_PENDING_BYTES = 150 * 1024 * 1024;
function envNum(env, k, d) { const v = Number(env && env[k]); return Number.isFinite(v) && v > 0 ? v : d; }
async function publicGuard(db, env, incomingBytes, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const t = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(byte_size), 0) AS b FROM public_frames WHERE substr(created_at, 1, 10) = ?1').bind(day).first();
  if (t.n + 1 > envNum(env, 'PUBLIC_DAILY_FRAMES', PUBLIC_DAILY_FRAMES) || t.b + incomingBytes > envNum(env, 'PUBLIC_DAILY_BYTES', PUBLIC_DAILY_BYTES)) return { ok: false, code: 'PUBLIC_DAILY_CAP', retryAfterSec: 3600 };
  const q = await db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(byte_size), 0) AS b FROM public_frames WHERE status = 'pending'").first();
  if (q.n + 1 > envNum(env, 'PUBLIC_PENDING_MAX', PUBLIC_PENDING_MAX) || q.b + incomingBytes > envNum(env, 'PUBLIC_PENDING_BYTES', PUBLIC_PENDING_BYTES)) return { ok: false, code: 'PUBLIC_QUARANTINE_FULL', retryAfterSec: 21600 };
  return { ok: true, today: t.n, pending: q.n };
}
async function handlePublicUpload(req, env, url, db) {
  const cl = Number(req.headers.get('Content-Length') || '0');
  const tooBig = () => jsonRes({ ok: false, code: 'FRAME_TOO_LARGE', maxFrameBytes: PUBLIC_MAX_BYTES, keepInClientIdb: true }, 413);
  if (cl > PUBLIC_MAX_BYTES) return tooBig();
  if (!db) return jsonRes({ ok: false, code: 'NO_D1', keepInClientIdb: true, retryAfterSec: 300 }, 503, { 'Retry-After': '300' });
  const body = await req.arrayBuffer();
  if (body.byteLength > PUBLIC_MAX_BYTES) return tooBig();
  const sniffed = sniffImage(new Uint8Array(body, 0, Math.min(16, body.byteLength)));
  if (!sniffed) return jsonRes({ ok: false, code: 'UNSUPPORTED_MEDIA', allowed: ['image/jpeg', 'image/webp'] }, 415);
  const hash = await ipHash(req, env);
  const rate = await checkRate(db, hash);
  if (!rate.ok) return jsonRes({ ok: false, code: 'RATE_LIMITED', scope: rate.scope, retryAfterSec: rate.retryAfterSec }, 429, { 'Retry-After': String(rate.retryAfterSec) });
  await purgeExpiredPublic(db);
  const g = await publicGuard(db, env, body.byteLength);
  if (!g.ok) return jsonRes({ ok: false, code: g.code, paused: true, keepInClientIdb: true, retryAfterSec: g.retryAfterSec }, 503, { 'Retry-After': String(g.retryAfterSec) });
  const session = ('pub-' + hash.slice(0, 8) + '-' + cleanSeg(url.searchParams.get('session'), 'default_session')).slice(0, 128);
  const name = cleanSeg(url.searchParams.get('name'), `${Date.now()}.jpg`);
  const meta = parseMeta(req.headers.get('X-Meta') || '');
  const claim = meta.public && typeof meta.public === 'object' ? meta.public : {};
  if (claim.age !== '18+') return jsonRes({ ok: false, code: 'AGE_REQUIRED', hint: 'consent screen age declaration missing' }, 400);
  meta.uploader = 'public';
  meta.public = { pending: true, consent: claim.consent === true || typeof claim.consent === 'string', clientNeedsBlur: claim.needsBlur !== 0 && claim.needsBlur !== false, age: '18+' };
  const needsBlur = 1; // השרת לא סומך על הטלפון: ההסגר תמיד דורש ביקורת טשטוש לפני אישור
  const now = new Date().toISOString();
  try {
    const saved = await savePublicFrame(db, { session, name, now, ct: sniffed, body, meta, needsBlur, ipHash: hash });
    return jsonRes({ ok: true, storage: 'public-quarantine', pending: true, chunks: saved.chunks, session, name, byteSize: body.byteLength, kvWrites: 0 });
  } catch (e) {
    return jsonRes({ ok: false, code: 'D1_WRITE_FAILED', d1Error: String(e && e.message ? e.message : e).slice(0, 200), keepInClientIdb: true, retryAfterSec: 300 }, 503, { 'Retry-After': '300' });
  }
}
// ממשק מנהל להסגר. אותו שער כמו /api/profile POST ו-/api/frame: X-Admin-Key (PROFILE_ADMIN_KEY).
async function handlePublicAdmin(req, env, url, db, uploadKeys) {
  const adm = adminState(req, env, uploadKeys);
  if (adm === 'unconfigured') return jsonRes({ ok: false, code: 'ADMIN_NOT_CONFIGURED' }, 503);
  if (adm !== 'ok') return jsonRes({ ok: false, error: 'Forbidden' }, 403);
  if (!db) return jsonRes({ ok: false, code: 'NO_D1' }, 503);
  await ensurePublicTables(db);
  await purgeExpiredPublic(db);
  const p = url.pathname;
  if (p === '/api/public/list' && req.method === 'GET') {
    const st = ['pending', 'approved', 'rejected'].includes(url.searchParams.get('status')) ? url.searchParams.get('status') : 'pending';
    const lim = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 50));
    const r = await db.prepare('SELECT id, session, name, created_at, content_type, byte_size, lat, lon, heading_deg, needs_blur, status, reviewed_at FROM public_frames WHERE status = ?1 ORDER BY created_at LIMIT ?2').bind(st, lim).all();
    return jsonRes({ ok: true, status: st, frames: r.results || [] });
  }
  if (p === '/api/public/frame' && req.method === 'GET') {
    const id = String(url.searchParams.get('id') || '');
    const row = await db.prepare('SELECT content_type, byte_size, image_blob FROM public_frames WHERE id = ?1').bind(id).first();
    if (!row) return jsonRes({ ok: false, code: 'NOT_FOUND' }, 404);
    let bytes;
    if (row.image_blob !== null && row.image_blob !== undefined) bytes = toU8(row.image_blob);
    else {
      const r = await db.prepare('SELECT idx, data FROM scan_frame_chunks WHERE frame_id = ?1 ORDER BY idx').bind('pub:' + id).all();
      const parts = (r.results || []).map((x) => toU8(x.data));
      bytes = new Uint8Array(parts.reduce((a, q) => a + q.byteLength, 0));
      let o = 0;
      for (const q of parts) { bytes.set(q, o); o += q.byteLength; }
    }
    if (bytes.byteLength !== row.byte_size) return jsonRes({ ok: false, code: 'FRAME_UNAVAILABLE' }, 410);
    return new Response(bytes, { status: 200, headers: { 'Content-Type': row.content_type || 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  }
  if (p === '/api/public/review' && req.method === 'POST') {
    let b = null;
    try { b = JSON.parse(await req.text()); } catch (_) { return jsonRes({ ok: false, code: 'BAD_JSON' }, 400); }
    const id = b && typeof b.id === 'string' ? b.id : '';
    const row = await db.prepare('SELECT id, status, needs_blur FROM public_frames WHERE id = ?1').bind(id).first();
    if (!row) return jsonRes({ ok: false, code: 'NOT_FOUND' }, 404);
    if (row.status !== 'pending' && b.action !== 'remove') return jsonRes({ ok: false, code: 'ALREADY_REVIEWED', status: row.status }, 409);
    const now = new Date().toISOString();
    if (b.action === 'approve') {
      // needs_blur=1: אישור רק עם הצהרה מפורשת שהתמונה נבדקה/טושטשה (confirmBlurred:true)
      if (row.needs_blur && b.confirmBlurred !== true) return jsonRes({ ok: false, code: 'NEEDS_BLUR', hint: 'send confirmBlurred:true after reviewing faces and plates' }, 409);
      await db.prepare('INSERT OR REPLACE INTO scan_frames (id, session, name, created_at, content_type, byte_size, lat, lon, heading_deg, mode, meta_json, image_blob) SELECT id, session, name, created_at, content_type, byte_size, lat, lon, heading_deg, mode, meta_json, image_blob FROM public_frames WHERE id = ?1').bind(id).run();
      await db.prepare('UPDATE scan_frame_chunks SET frame_id = ?2 WHERE frame_id = ?1').bind('pub:' + id, id).run();
      await db.prepare('UPDATE public_frames SET status = \'approved\', image_blob = NULL, reviewed_at = ?2 WHERE id = ?1').bind(id, now).run();
      return jsonRes({ ok: true, id, status: 'approved' });
    }
    if (b.action === 'reject') {
      await db.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ?1').bind('pub:' + id).run();
      await db.prepare('UPDATE public_frames SET status = \'rejected\', image_blob = NULL, reviewed_at = ?2 WHERE id = ?1').bind(id, now).run();
      return jsonRes({ ok: true, id, status: 'rejected' });
    }
    // הסרה של צילום שכבר אושר (בקשת מחיקה של אדם שמופיע בו, או של הצלם): מוחק מ-scan_frames ומהחתיכות
    if (b.action === 'remove') {
      if (row.status !== 'approved') return jsonRes({ ok: false, code: 'NOT_APPROVED', status: row.status }, 409);
      await db.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ?1').bind(id).run();
      await db.prepare('DELETE FROM scan_frames WHERE id = ?1').bind(id).run();
      await db.prepare("UPDATE public_frames SET status = 'removed', image_blob = NULL, reviewed_at = ?2 WHERE id = ?1").bind(id, now).run();
      return jsonRes({ ok: true, id, status: 'removed' });
    }
    return jsonRes({ ok: false, code: 'BAD_ACTION' }, 400);
  }
  return jsonRes({ ok: false, code: 'NOT_FOUND' }, 404);
}
// מסך ביקורת להסגר של הסורק הציבורי. מוגש מהוורקר ב-GET /review (אותו מקור, ולכן X-Admin-Key עובר בלי לפתוח CORS).
// המפתח נשמר רק ב-sessionStorage של הלשונית, לא נשלח לשום מקום חוץ מ-/api/public/*.
const REVIEW_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow'
};

const REVIEW_HTML = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>הסגר הסורק – ביקורת</title>
<style>
  body { direction: rtl; text-align: right; margin: 0; font: 15px/1.5 system-ui, "Segoe UI", Arial, sans-serif; background: #0f1115; color: #e8e8e8; }
  header { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 10px 14px; background: #171a21; border-bottom: 1px solid #2a2f3a; }
  header h1 { font-size: 17px; margin: 0 0 0 auto; }
  input, select, button { font: inherit; padding: 6px 10px; border-radius: 6px; border: 1px solid #3a4150; background: #0f1115; color: inherit; }
  button { cursor: pointer; background: #222838; }
  button.ok { background: #14532d; border-color: #1f7a43; }
  button.no { background: #5b1a1a; border-color: #8a2a2a; }
  button:disabled { opacity: .45; cursor: default; }
  main { display: grid; grid-template-columns: minmax(220px, 320px) 1fr; min-height: calc(100vh - 56px); }
  #list { border-left: 1px solid #2a2f3a; overflow: auto; max-height: calc(100vh - 56px); }
  .row { padding: 8px 12px; border-bottom: 1px solid #20242d; cursor: pointer; }
  .row.sel { background: #1d2433; }
  .row small { color: #9aa3b2; display: block; }
  #view { padding: 14px; }
  #img { max-width: 100%; max-height: 70vh; display: block; background: #000; border-radius: 6px; }
  .meta { color: #b9c1cf; margin: 8px 0; }
  .actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
  #msg { margin-inline-start: 10px; color: #facc15; }
  .empty { color: #8b93a1; padding: 20px; }
  @media (max-width: 700px) { main { grid-template-columns: 1fr; } #list { max-height: 35vh; border-left: 0; border-bottom: 1px solid #2a2f3a; } }
</style>
</head>
<body>
<header>
  <h1>הסגר הסורק הציבורי</h1>
  <input id="key" type="password" autocomplete="off" placeholder="מפתח מנהל" aria-label="מפתח מנהל">
  <select id="status" aria-label="סטטוס">
    <option value="pending">ממתינים</option>
    <option value="approved">אושרו</option>
    <option value="rejected">נדחו</option>
  </select>
  <button id="load">טען</button>
  <span id="msg" role="status"></span>
</header>
<main>
  <nav id="list"><div class="empty">הזן מפתח מנהל ולחץ "טען".</div></nav>
  <section id="view"><div class="empty">בחר צילום מהרשימה.</div></section>
</main>
<script>
(function () {
  'use strict';
  var KEY_SS = 'esh27-review-key';
  var $ = function (id) { return document.getElementById(id); };
  var frames = [], cur = -1, curUrl = null;
  try { $('key').value = sessionStorage.getItem(KEY_SS) || ''; } catch (_) {}

  function msg(t) { $('msg').textContent = t || ''; }
  function hdr() { return { 'X-Admin-Key': $('key').value.trim() }; }
  function api(path, opt) {
    opt = opt || {};
    opt.headers = Object.assign(hdr(), opt.headers || {});
    opt.cache = 'no-store';
    return fetch(path, opt).then(function (r) {
      if (r.status === 403) throw new Error('מפתח שגוי');
      if (r.status === 503) return r.json().then(function (j) { throw new Error(j.code === 'ADMIN_NOT_CONFIGURED' ? 'אין מפתח מנהל מוגדר בשרת' : (j.code || 'שגיאת שרת')); });
      return r;
    });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(iso) { try { return new Date(iso).toLocaleString('he-IL'); } catch (_) { return iso; } }

  function load() {
    try { sessionStorage.setItem(KEY_SS, $('key').value.trim()); } catch (_) {}
    msg('טוען…');
    api('/api/public/list?limit=200&status=' + encodeURIComponent($('status').value))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        frames = (j && j.frames) || [];
        msg('נמצאו ' + frames.length);
        renderList();
        if (frames.length) pick(0); else $('view').innerHTML = '<div class="empty">אין צילומים בסטטוס הזה.</div>';
      })
      .catch(function (e) { msg(e.message); });
  }

  function renderList() {
    $('list').innerHTML = frames.length ? frames.map(function (f, i) {
      return '<div class="row' + (i === cur ? ' sel' : '') + '" data-i="' + i + '">' + esc(f.name) +
        '<small>' + esc(when(f.created_at)) + ' · ' + Math.round((f.byte_size || 0) / 1024) + 'KB' + (f.needs_blur ? ' · דורש בדיקת טשטוש' : '') + '</small></div>';
    }).join('') : '<div class="empty">ריק.</div>';
  }
  $('list').addEventListener('click', function (e) {
    var row = e.target.closest('.row'); if (row) pick(Number(row.dataset.i));
  });

  function pick(i) {
    cur = i; renderList();
    var f = frames[i]; if (!f) return;
    if (curUrl) { URL.revokeObjectURL(curUrl); curUrl = null; }
    var pending = f.status === 'pending';
    var geo = (f.lat != null && f.lon != null) ? (Number(f.lat).toFixed(6) + ', ' + Number(f.lon).toFixed(6)) : 'אין מיקום';
    $('view').innerHTML =
      '<img id="img" alt="צילום מההסגר" title="לחיצה: גודל מלא" style="cursor:zoom-in">' +
      '<div class="meta">' + esc(f.session) + ' / ' + esc(f.name) + '<br>מיקום: ' + esc(geo) +
        (f.heading_deg != null ? ' · כיוון ' + Math.round(f.heading_deg) + '°' : '') + '<br>הועלה: ' + esc(when(f.created_at)) +
        (f.reviewed_at ? ' · נבדק: ' + esc(when(f.reviewed_at)) : '') + '</div>' +
      (pending ?
        '<div class="actions">' +
          '<label><input type="checkbox" id="blurOk"> עברתי על כל הצילום בגודל מלא: אין פנים, לוחיות, חלונות או פרט מזהה (בכל ספק: לדחות)</label>' +
          '<button class="ok" id="approve" disabled>אשר (A)</button>' +
          '<button class="no" id="reject">דחה ומחק (R)</button>' +
        '</div>' : '<div class="meta">סטטוס: ' + esc(f.status) + '</div>');
    if (pending) {
      $('blurOk').addEventListener('change', function () { $('approve').disabled = !this.checked; });
      $('approve').addEventListener('click', function () { review('approve'); });
      $('reject').addEventListener('click', function () { review('reject'); });
      api('/api/public/frame?id=' + encodeURIComponent(f.id))
        .then(function (r) { if (!r.ok) throw new Error('התמונה לא זמינה (' + r.status + ')'); return r.blob(); })
        .then(function (b) { if (cur !== i) return; curUrl = URL.createObjectURL(b); $('img').src = curUrl; $('img').onclick = function () { var w = window.open(); if (w) { w.opener = null; w.location = curUrl; } }; })
        .catch(function (e) { msg(e.message); });
    } else {
      $('img').replaceWith(Object.assign(document.createElement('div'), { className: 'empty', textContent: 'אחרי ביקורת התמונה לא מוצגת כאן (אושרה: עברה לסריקות; נדחתה: נמחקה).' }));
      if (f.status === 'approved') { var rb = Object.assign(document.createElement('button'), { className: 'no', textContent: 'הסר צילום מאושר (בקשת מחיקה)' }); rb.addEventListener('click', function () { review('remove'); }); $('view').appendChild(rb); }
    }
  }

  function review(action) {
    var f = frames[cur]; if (!f) return;
    if (action === 'approve' && !($('blurOk') && $('blurOk').checked)) { msg('צריך לסמן שבדקת טשטוש'); return; }
    if (action === 'reject' && !confirm('לדחות ולמחוק את התמונה? אי אפשר לבטל.')) return;
    if (action === 'remove' && !confirm('להסיר את הצילום המאושר מהסריקות ולמחוק אותו? אי אפשר לבטל.')) return;
    msg('שולח…');
    api('/api/public/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: f.id, action: action, confirmBlurred: action === 'approve' }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) throw new Error(j.code || 'נכשל');
        msg(action === 'approve' ? 'אושר' : action === 'remove' ? 'הוסר ונמחק' : 'נדחה ונמחק');
        frames.splice(cur, 1);
        if (curUrl) { URL.revokeObjectURL(curUrl); curUrl = null; }
        if (frames.length) pick(Math.min(cur, frames.length - 1)); else { cur = -1; renderList(); $('view').innerHTML = '<div class="empty">סיימת את הרשימה.</div>'; }
      })
      .catch(function (e) { msg(e.message); });
  }

  document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
    if (e.key === 'a' || e.key === 'A' || e.key === 'ש') review('approve');
    else if (e.key === 'r' || e.key === 'R' || e.key === 'ר') review('reject');
    else if (e.key === 'ArrowDown' && cur < frames.length - 1) pick(cur + 1);
    else if (e.key === 'ArrowUp' && cur > 0) pick(cur - 1);
  });
  $('load').addEventListener('click', load);
  $('key').addEventListener('keydown', function (e) { if (e.key === 'Enter') load(); });
})();
</script>
</body>
</html>`;

export { REVIEW_HTML, REVIEW_HEADERS, purgeExpiredPublic, PUBLIC_PENDING_TTL_DAYS };
export { sniffImage, ipHash, checkRate, PUBLIC_MAX_BYTES, PUBLIC_PER_HOUR, PUBLIC_PER_DAY };
export default {
async fetch(req, env = {}) {
try {
if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
const url = new URL(req.url);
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
return jsonRes({ ok: true, service: 'esh27-scan', version: WORKER_VERSION, commit: SCAN_COMMIT, sw: true, publicUploads: env.PUBLIC_UPLOADS === '1', tiers: { r2: !!findR2(env), d1: !!findD1(env), kv: !!findKv(env) } });
}
const expectedKey = env.SCAN_KEY || env.KEY || env.AUTH_KEY || env.API_KEY || env.UPLOAD_KEY || env.TOKEN;
const givenKey = req.headers.get('X-Key') || url.searchParams.get('k') || '';
let uploader = null;
const uploadKeys = [expectedKey, env.FIELD_KEY].filter(k => typeof k === 'string' && k.length >= 12).map(String); // FIELD_KEY: מפתח שטח של אריאל (12.12.2026), נוסף בלי לבטל את SCAN_KEY
let users = {};
try { users = env.USER_KEYS ? JSON.parse(env.USER_KEYS) || {} : {}; } catch (_) { users = {}; }
for (const k of Object.values(users)) if (typeof k === 'string' && k.length >= 12) uploadKeys.push(k);
if (expectedKey && eqConst(givenKey, String(expectedKey))) uploader = 'ariel';
else if (env.FIELD_KEY && givenKey && eqConst(givenKey, String(env.FIELD_KEY))) uploader = 'ariel';
else if (givenKey) {
for (const [who, k] of Object.entries(users)) if (typeof k === 'string' && k.length >= 12 && eqConst(givenKey, k)) { uploader = cleanSeg(who, 'user'); break; }
}
const authed = !expectedKey || !!uploader;
const anon = !authed && !givenKey && env.PUBLIC_UPLOADS === '1'; // אנונימי: רק כשהסוד PUBLIC_UPLOADS=1 וגם בלי שום מפתח (מפתח שגוי = 401)
if (p === '/review' && isGet) return new Response(req.method === 'HEAD' ? null : REVIEW_HTML, { status: 200, headers: REVIEW_HEADERS });
if (p.startsWith('/api/public/')) return handlePublicAdmin(req, env, url, findD1(env), uploadKeys);
if ((p === '/api/upload' || p === '/upload') && req.method === 'POST') {
if (!authed && anon) return handlePublicUpload(req, env, url, findD1(env));
if (!authed) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
const session = cleanSeg(url.searchParams.get('session'), 'default_session');
const name = cleanSeg(url.searchParams.get('name'), `${Date.now()}.jpg`);
const meta = parseMeta(req.headers.get('X-Meta') || '');
if (uploader) meta.uploader = uploader; else delete meta.uploader;
const ct = req.headers.get('Content-Type') || 'image/jpeg';
const tooLarge = () => jsonRes({ ok: false, code: 'FRAME_TOO_LARGE', maxFrameBytes: MAX_FRAME_BYTES, keepInClientIdb: true }, 413);
if (Number(req.headers.get('Content-Length') || '0') > MAX_FRAME_BYTES) return tooLarge();
const body = await req.arrayBuffer();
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
if (p === '/api/profile' && isGet) {
if (!authed && !anon) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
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
if (p === '/api/frame' && isGet) {
const adm = adminState(req, env, uploadKeys);
if (adm === 'unconfigured') return jsonRes({ ok: false, code: 'ADMIN_NOT_CONFIGURED' }, 503);
if (adm !== 'ok') return jsonRes({ ok: false, error: 'Forbidden' }, 403);
const db = findD1(env);
if (!db) return jsonRes({ ok: false, code: 'NO_D1' }, 503);
const fr = await readFrameD1(db, cleanSeg(url.searchParams.get('session'), ''), cleanSeg(url.searchParams.get('name'), ''));
if (!fr) return jsonRes({ ok: false, code: 'NOT_FOUND' }, 404);
if (!fr.complete) return jsonRes({ ok: false, code: 'FRAME_INCOMPLETE', got: fr.bytes.byteLength }, 500);
return new Response(req.method === 'HEAD' ? null : fr.bytes, { status: 200, headers: { 'Content-Type': fr.contentType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
if ((p === '/api/session-summary' || p === '/session-summary') && req.method === 'POST') {
if (!authed) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
return jsonRes({ ok: true, storage: 'ack-zero-kv' });
}
return new Response('404 Not Found – scan.esh27.com', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
} catch (err) {
return jsonRes({ ok: false, code: 'WORKER_GUARDED_EXCEPTION', error: String(err), keepInClientIdb: true, retryAfterSec: 120 }, 503, { 'Retry-After': '120' });
}
}
};
