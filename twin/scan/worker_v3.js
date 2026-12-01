// esh27-scan · scan.esh27.com — מקור הוורקר החי (v3).
// הדף וה-service worker נמשכים מהריפו בקומיט נעוץ + בדיקת SHA256, כך ששינוי בענף לא משנה את האתר עד פריסה מכוונת.
// v3.0.2 (01.12.2026): מגיש גם /sw.js (העלאה ברקע), נעוץ לקומיט של סורק v3.0.2.
// v3.0.3: מפתחות אישיים (סוד USER_KEYS = JSON {"שם":"מפתח"}) – כל העלאה מסומנת בשם המעלה בצד השרת, וביטול = מחיקת השם.
const WORKER_VERSION = '3.0.3+b35';
const SCAN_COMMIT = '15a178b328ac486a6a4546dcd2bb0c1ba5f6b2f8';
const HTML_SHA256_16 = 'b9e3e8b1a98c5b3c';
const SW_SHA256_16 = '762c897510327777';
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
return jsonRes({ ok: true, service: 'esh27-scan', version: WORKER_VERSION, commit: SCAN_COMMIT, sw: true, tiers: { r2: !!findR2(env), d1: !!findD1(env), kv: !!findKv(env) } });
}
const expectedKey = env.SCAN_KEY || env.KEY || env.AUTH_KEY || env.API_KEY || env.UPLOAD_KEY || env.TOKEN;
const givenKey = req.headers.get('X-Key') || url.searchParams.get('k') || '';
let uploader = null;
if (expectedKey && eqConst(givenKey, String(expectedKey))) uploader = 'ariel';
else if (givenKey && env.USER_KEYS) {
try {
const users = JSON.parse(env.USER_KEYS);
for (const [who, k] of Object.entries(users)) if (typeof k === 'string' && k.length >= 12 && eqConst(givenKey, k)) { uploader = cleanSeg(who, 'user'); break; }
} catch (_) {}
}
const authed = !expectedKey || !!uploader;
if ((p === '/api/upload' || p === '/upload') && req.method === 'POST') {
if (!authed) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
const session = cleanSeg(url.searchParams.get('session'), 'default_session');
const name = cleanSeg(url.searchParams.get('name'), `${Date.now()}.jpg`);
const meta = parseMeta(req.headers.get('X-Meta') || '');
if (uploader) meta.uploader = uploader; else delete meta.uploader;
const ct = req.headers.get('Content-Type') || 'image/jpeg';
const body = await req.arrayBuffer();
const now = new Date().toISOString();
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
if (!d1Ready) {
await db.prepare('CREATE TABLE IF NOT EXISTS scan_frames (id TEXT PRIMARY KEY, session TEXT, name TEXT, created_at TEXT, content_type TEXT, byte_size INTEGER, lat REAL, lon REAL, heading_deg REAL, mode TEXT, meta_json TEXT, image_blob BLOB)').run();
d1Ready = true;
}
await db.prepare('INSERT OR REPLACE INTO scan_frames VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)')
.bind(`${session}:${name}`, session, name, now, ct, body.byteLength, meta.gps?.lat ?? null, meta.gps?.lon ?? null, meta.headingDeg ?? null, String(meta.mode || 'unknown'), JSON.stringify(meta), body).run();
return jsonRes({ ok: true, storage: 'd1', session, name, byteSize: body.byteLength, kvWrites: 0 });
} catch (_) {}
}
const kv = findKv(env);
if (kv) {
try {
await kv.put(`frame:${session}:${name}`, body, { metadata: { session, name, byteSize: body.byteLength, storedAt: now, gps: meta.gps || null } });
return jsonRes({ ok: true, storage: 'kv-single', session, name, byteSize: body.byteLength, kvWrites: 1 });
} catch (e) {
const q = /limit|quota|429|10048/i.test(String(e));
return jsonRes({ ok: false, code: q ? 'KV_QUOTA_EXCEEDED' : 'STORAGE_UNAVAILABLE', keepInClientIdb: true, retryAfterSec: 300 }, 503, { 'Retry-After': '300' });
}
}
return jsonRes({ ok: false, code: 'NO_STORAGE_BINDING', keepInClientIdb: true, retryAfterSec: 300 }, 503, { 'Retry-After': '300' });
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
