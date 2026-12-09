// esh27-scan-export – קריאה בלבד של פריימי הסורק (D1 esh27-scan) בשביל צנרת השחזור. וורקר נפרד: הסורק החי לא משתנה.
// אין כאן כתיבה, מחיקה או רשימה בלי מפתח. שתי רמות גישה:
//   מפתח ראשי (כותרת X-Key, סוד EXPORT_KEY) – רשימת סשנים, הנפקת אסימון.
//   אסימון לסשן אחד (כותרת X-Token או ?t=) – תוקף קצר (ברירת מחדל שעתיים, עד 6), קורא רק את הסשן שלו. זה מה שמקבלת מחברת השחזור.
const V = '1.2.0';   // 1.1.0: גם סשנים של הסורק המהיר (esh27-scan-hq): שם שמתחיל ב-hq_ נקרא מהטבלאות hq_photos/hq_chunks
const H = Object.freeze({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
function eq(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function sign(secret, msg) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg))); }
const SESSION_RE = /^[a-zA-Z0-9._-]{1,128}$/;
const safeSeg = s => typeof s === 'string' && SESSION_RE.test(s) && s !== '.' && s !== '..' && !s.includes('..');
const MAX_FRAME_BYTES = 50 * 1024 * 1024, MAX_CHUNKS = 100;
const SAFE_IMG_MIME = /^image\/(jpeg|jpg|png|webp|gif|avif|heic|heif)$/i;
const toBytes = v => ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : (v instanceof ArrayBuffer || Array.isArray(v)) ? new Uint8Array(v) : null;
export async function tokenFor(secret, session, exp) {
  if (typeof secret !== 'string' || !secret.length) throw new TypeError('invalid secret');
  if (!safeSeg(session)) throw new TypeError('invalid session');
  if (typeof exp !== 'number' || !Number.isInteger(exp) || exp <= 0) throw new TypeError('invalid exp');
  return `${session}~${exp}~${await sign(secret, session + '|' + exp)}`;
}
export async function sessionOfToken(secret, tok, nowS) {
  if (typeof secret !== 'string' || !secret.length || typeof tok !== 'string' || typeof nowS !== 'number' || !Number.isFinite(nowS)) return null;
  const m = /^([a-zA-Z0-9._-]{1,128})~(\d{9,11})~([0-9a-f]{64})$/.exec(tok); if (!m || !safeSeg(m[1])) return null;
  if (+m[2] < nowS) return null; return eq(m[3], await sign(secret, m[1] + '|' + m[2])) ? m[1] : null;
}
export default {
  async fetch(req, env) {
    try {
      if (!req || typeof req.url !== 'string' || !req.headers || typeof req.headers.get !== 'function') return json({ ok: false, error: 'bad request' }, 400);
      let u;
      try { u = new URL(req.url); } catch (_) { return json({ ok: false, error: 'bad request' }, 400); }
      const p = u.pathname;
      if (req.method !== 'GET' && req.method !== 'HEAD') return json({ ok: false, error: 'method' }, 405);
      if (p === '/health') return json({ ok: true, service: 'esh27-scan-export', v: V, readOnly: true });
      if (!env || typeof env.EXPORT_KEY !== 'string' || env.EXPORT_KEY.length < 32 || !env.DB) return json({ ok: false, error: 'not configured' }, 503);
      const master = eq(req.headers.get('X-Key') || '', env.EXPORT_KEY);
      const tokSession = master ? null : await sessionOfToken(env.EXPORT_KEY, req.headers.get('X-Token') || u.searchParams.get('t') || '', Math.floor(Date.now() / 1000));
      if (!master && !tokSession) return json({ ok: false, error: 'Unauthorized' }, 401);
      const session = u.searchParams.get('session') || '';
      if (p === '/sessions') {
        if (!master) return json({ ok: false, error: 'master key required' }, 403);
        const r = await env.DB.prepare("SELECT session, COUNT(*) n, SUM(byte_size) bytes, MIN(created_at) first, MAX(created_at) last, AVG(lat) lat, AVG(lon) lon FROM scan_frames GROUP BY session ORDER BY last DESC LIMIT 200").all();
        let hq = []; try { const hqRes = await env.DB.prepare("SELECT session, COUNT(*) n, SUM(bytes) bytes, MIN(created_at) first, MAX(created_at) last FROM hq_photos WHERE done = 1 GROUP BY session ORDER BY last DESC LIMIT 200").all(); hq = (hqRes && Array.isArray(hqRes.results)) ? hqRes.results : []; } catch (e) { /* הטבלה נוצרת בהעלאה הראשונה */ }
        return json({ ok: true, sessions: (r && Array.isArray(r.results)) ? r.results : [], hq });
      }
      if (!safeSeg(session)) return json({ ok: false, error: 'session' }, 400);
      if (!master && session !== tokSession) return json({ ok: false, error: 'token is for another session' }, 403);
      if (p === '/mint') {
        if (!master) return json({ ok: false, error: 'master key required' }, 403);
        const rawTtl = u.searchParams.get('ttl');
        const parsedTtl = rawTtl !== null && /^-?\d+$/.test(rawTtl) ? Number(rawTtl) : 7200;
        const ttl = Math.max(60, Math.min(6 * 3600, parsedTtl)), exp = Math.floor(Date.now() / 1000) + ttl;
        return json({ ok: true, session, exp, token: await tokenFor(env.EXPORT_KEY, session, exp) });
      }
      const HQ = session.startsWith('hq_');
      if (p === '/frames' && HQ) {
        const r = await env.DB.prepare('SELECT name, created_at, bytes AS byte_size, w, h, nchunks, meta_json FROM hq_photos WHERE session = ?1 AND done = 1 ORDER BY name LIMIT 2000').bind(session).all();
        const frames = (r && Array.isArray(r.results)) ? r.results : [];
        return json({ ok: true, session, n: frames.length, frames });
      }
      if (p === '/frame' && HQ) {
        const name = u.searchParams.get('name') || ''; if (!safeSeg(name)) return json({ ok: false, error: 'name' }, 400);
        const ph = await env.DB.prepare('SELECT nchunks, bytes FROM hq_photos WHERE session = ?1 AND name = ?2 AND done = 1').bind(session, name).first();
        if (!ph) return json({ ok: false, error: 'not found' }, 404);
        if (!(Number.isInteger(ph.bytes) && ph.bytes > 0 && ph.bytes <= MAX_FRAME_BYTES && Number.isInteger(ph.nchunks) && ph.nchunks >= 1 && ph.nchunks <= MAX_CHUNKS)) return json({ ok: false, error: 'invalid photo metadata' }, 500);
        const out = new Uint8Array(ph.bytes); let off = 0;
        for (let i = 0; i < ph.nchunks; i++) {   // חתיכה אחת בכל שאילתה: שורה ב-D1 מוגבלת בגודלה
          const c = await env.DB.prepare('SELECT data FROM hq_chunks WHERE session = ?1 AND name = ?2 AND idx = ?3').bind(session, name, i).first();
          if (!c || !c.data) return json({ ok: false, error: 'chunk missing', idx: i }, 500);
          const b = toBytes(c.data); if (!b) return json({ ok: false, error: 'corrupt chunk data', idx: i }, 500);
          if (off + b.length > out.length) return json({ ok: false, error: 'size mismatch' }, 500); out.set(b, off); off += b.length;
        }
        if (off !== out.length) return json({ ok: false, error: 'size mismatch' }, 500);
        return new Response(req.method === 'HEAD' ? null : out, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
      }
      if (p === '/frames') {
        const r = await env.DB.prepare('SELECT name, created_at, content_type, byte_size, lat, lon, heading_deg, mode, meta_json FROM scan_frames WHERE session = ?1 ORDER BY created_at LIMIT 2000').bind(session).all();
        const frames = (r && Array.isArray(r.results)) ? r.results : [];
        return json({ ok: true, session, n: frames.length, frames });
      }
      if (p === '/frame') {
        const name = u.searchParams.get('name') || ''; if (!safeSeg(name)) return json({ ok: false, error: 'name' }, 400);
        const id = `${session}:${name}`, row = await env.DB.prepare('SELECT content_type, byte_size, image_blob FROM scan_frames WHERE id = ?1').bind(id).first();
        if (!row) return json({ ok: false, error: 'not found' }, 404);
        let b;
        if (row.image_blob) {
          b = toBytes(row.image_blob);
          if (!b || b.byteLength === 0 || b.byteLength > MAX_FRAME_BYTES) return json({ ok: false, error: 'corrupt image_blob' }, 500);
        } else {   // סורק 3.2: צילום מעל 1.8MB נשמר בחתיכות ב-scan_frame_chunks (image_blob ריק); חתיכה אחת בכל שאילתה
          const wantBytes = Number(row.byte_size);
          if (!(Number.isInteger(wantBytes) && wantBytes > 0 && wantBytes <= MAX_FRAME_BYTES)) return json({ ok: false, error: 'invalid byte_size' }, 500);
          b = new Uint8Array(wantBytes); let off = 0;
          for (let i = 0; i < MAX_CHUNKS; i++) {
            const c = await env.DB.prepare('SELECT data FROM scan_frame_chunks WHERE frame_id = ?1 AND idx = ?2').bind(id, i).first();
            if (!c || !c.data) break; const d = toBytes(c.data);
            if (!d) return json({ ok: false, error: 'corrupt chunk data', idx: i }, 500);
            if (off + d.length > b.length) return json({ ok: false, error: 'size mismatch' }, 500); b.set(d, off); off += d.length;
          }
          if (!off || off !== b.length) return json({ ok: false, error: 'incomplete frame', got: off, want: b.length }, 500);
        }
        return new Response(req.method === 'HEAD' ? null : b, { status: 200, headers: { 'Content-Type': SAFE_IMG_MIME.test(row.content_type || '') ? row.content_type : 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
      }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) { return json({ ok: false, error: 'guarded' }, 500); }
  },
};
