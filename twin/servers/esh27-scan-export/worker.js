import { gcsFromEnv, parseGcsPath } from '../lib/gcs.js';
// esh27-scan-export – קריאה בלבד של פריימי הסורק (D1 esh27-scan) בשביל צנרת השחזור. וורקר נפרד: הסורק החי לא משתנה.
// אין כאן כתיבה, מחיקה או רשימה בלי מפתח. שתי רמות גישה:
//   מפתח ראשי (כותרת X-Key, סוד EXPORT_KEY) – רשימת סשנים, הנפקת אסימון.
//   אסימון לסשן אחד (כותרת X-Token או ?t=) – תוקף קצר (ברירת מחדל שעתיים, עד 6), קורא רק את הסשן שלו. זה מה שמקבלת מחברת השחזור.
const V = '1.3.0';   // 1.1.0: גם סשנים של הסורק המהיר (esh27-scan-hq): שם שמתחיל ב-hq_ נקרא מהטבלאות hq_photos/hq_chunks
const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
function eq(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function sign(secret, msg) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg))); }
const SESSION_RE = /^[a-zA-Z0-9._-]{1,128}$/;

// קריאה מ-GCS לפי gcs_path ב-meta_json. מחזיר Uint8Array, או null אם אין gcs_path/אין לקוח/האובייקט חסר/שגיאה (ואז נופלים ל-D1).
async function fromGcs(env, metaJson) {
  let m; try { m = JSON.parse(metaJson || '{}'); } catch (e) { return null; }
  const g = m && m.gcs_path ? gcsFromEnv(env) : null; if (!g) return null;
  const obj = parseGcsPath(m.gcs_path, g.bucket); if (!obj) return null;
  try { return await g.getObject(obj); } catch (e) { return null; }
}
const IMG = (b, ct) => new Response(b, { status: 200, headers: { 'Content-Type': ct, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
export async function tokenFor(secret, session, exp) { return `${session}~${exp}~${await sign(secret, session + '|' + exp)}`; }
export async function sessionOfToken(secret, tok, nowS) {
  const m = /^([a-zA-Z0-9._-]{1,128})~(\d{9,11})~([0-9a-f]{64})$/.exec(tok || ''); if (!m) return null;
  if (+m[2] < nowS) return null; return eq(m[3], await sign(secret, m[1] + '|' + m[2])) ? m[1] : null;
}
export default {
  async fetch(req, env) {
    try {
      const u = new URL(req.url), p = u.pathname;
      if (p === '/health') return json({ ok: true, service: 'esh27-scan-export', v: V, readOnly: true });
      if (req.method !== 'GET') return json({ ok: false, error: 'method' }, 405);
      if (!env.EXPORT_KEY || env.EXPORT_KEY.length < 32 || !env.DB) return json({ ok: false, error: 'not configured' }, 503);
      const master = eq(req.headers.get('X-Key') || '', env.EXPORT_KEY);
      const tokSession = master ? null : await sessionOfToken(env.EXPORT_KEY, req.headers.get('X-Token') || u.searchParams.get('t') || '', Math.floor(Date.now() / 1000));
      if (!master && !tokSession) return json({ ok: false, error: 'Unauthorized' }, 401);
      const session = u.searchParams.get('session') || '';
      if (p === '/sessions') {
        if (!master) return json({ ok: false, error: 'master key required' }, 403);
        const r = await env.DB.prepare("SELECT session, COUNT(*) n, SUM(byte_size) bytes, MIN(created_at) first, MAX(created_at) last, AVG(lat) lat, AVG(lon) lon FROM scan_frames GROUP BY session ORDER BY last DESC LIMIT 200").all();
        let hq = []; try { hq = (await env.DB.prepare("SELECT session, COUNT(*) n, SUM(bytes) bytes, MIN(created_at) first, MAX(created_at) last FROM hq_photos WHERE done = 1 GROUP BY session ORDER BY last DESC LIMIT 200").all()).results; } catch (e) { /* הטבלה נוצרת בהעלאה הראשונה */ }
        return json({ ok: true, sessions: r.results, hq });
      }
      if (!SESSION_RE.test(session)) return json({ ok: false, error: 'session' }, 400);
      if (!master && session !== tokSession) return json({ ok: false, error: 'token is for another session' }, 403);
      if (p === '/mint') {
        if (!master) return json({ ok: false, error: 'master key required' }, 403);
        const ttl = Math.max(60, Math.min(6 * 3600, parseInt(u.searchParams.get('ttl') || '7200', 10) || 7200)), exp = Math.floor(Date.now() / 1000) + ttl;
        return json({ ok: true, session, exp, token: await tokenFor(env.EXPORT_KEY, session, exp) });
      }
      const HQ = session.startsWith('hq_');
      if (p === '/frames' && HQ) {
        const r = await env.DB.prepare('SELECT name, created_at, bytes AS byte_size, w, h, nchunks, meta_json FROM hq_photos WHERE session = ?1 AND done = 1 ORDER BY name LIMIT 2000').bind(session).all();
        return json({ ok: true, session, n: r.results.length, frames: r.results });
      }
      if (p === '/frame' && HQ) {
        const name = u.searchParams.get('name') || ''; if (!SESSION_RE.test(name)) return json({ ok: false, error: 'name' }, 400);
        const ph = await env.DB.prepare('SELECT nchunks, bytes, meta_json FROM hq_photos WHERE session = ?1 AND name = ?2 AND done = 1').bind(session, name).first();
        if (!ph) return json({ ok: false, error: 'not found' }, 404);
        const gb = await fromGcs(env, ph.meta_json); if (gb) return IMG(gb, 'image/jpeg');
        const out = new Uint8Array(ph.bytes); let off = 0;
        for (let i = 0; i < ph.nchunks; i++) {   // חתיכה אחת בכל שאילתה: שורה ב-D1 מוגבלת בגודלה
          const c = await env.DB.prepare('SELECT data FROM hq_chunks WHERE session = ?1 AND name = ?2 AND idx = ?3').bind(session, name, i).first();
          if (!c || !c.data) return json({ ok: false, error: 'chunk missing', idx: i }, 500);
          const b = new Uint8Array(c.data); if (off + b.length > out.length) return json({ ok: false, error: 'size mismatch' }, 500); out.set(b, off); off += b.length;
        }
        if (off !== out.length) return json({ ok: false, error: 'size mismatch' }, 500);
        return new Response(out, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
      }
      if (p === '/frames') {
        const r = await env.DB.prepare('SELECT name, created_at, content_type, byte_size, lat, lon, heading_deg, mode, meta_json FROM scan_frames WHERE session = ?1 ORDER BY created_at LIMIT 2000').bind(session).all();
        return json({ ok: true, session, n: r.results.length, frames: r.results });
      }
      if (p === '/frame') {
        const name = u.searchParams.get('name') || ''; if (!SESSION_RE.test(name)) return json({ ok: false, error: 'name' }, 400);
        const id = `${session}:${name}`, row = await env.DB.prepare('SELECT content_type, byte_size, meta_json, image_blob FROM scan_frames WHERE id = ?1').bind(id).first();
        if (!row) return json({ ok: false, error: 'not found' }, 404);
        const gb = await fromGcs(env, row.meta_json); if (gb) return IMG(gb, /^image\/[a-z0-9.+-]+$/.test(row.content_type || '') ? row.content_type : 'image/jpeg');
        let b;
        if (row.image_blob) b = new Uint8Array(row.image_blob);
        else {   // סורק 3.2: צילום מעל 1.8MB נשמר בחתיכות ב-scan_frame_chunks (image_blob ריק); חתיכה אחת בכל שאילתה
          b = new Uint8Array(row.byte_size || 0); let off = 0;
          for (let i = 0; ; i++) {
            const c = await env.DB.prepare('SELECT data FROM scan_frame_chunks WHERE frame_id = ?1 AND idx = ?2').bind(id, i).first();
            if (!c || !c.data) break; const d = new Uint8Array(c.data);
            if (off + d.length > b.length) return json({ ok: false, error: 'size mismatch' }, 500); b.set(d, off); off += d.length;
          }
          if (!off || off !== b.length) return json({ ok: false, error: 'incomplete frame', got: off, want: b.length }, 500);
        }
        return new Response(b, { status: 200, headers: { 'Content-Type': /^image\/[a-z0-9.+-]+$/.test(row.content_type || '') ? row.content_type : 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
      }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) { return json({ ok: false, error: 'guarded', detail: String(e).slice(0, 200) }, 500); }
  },
};
