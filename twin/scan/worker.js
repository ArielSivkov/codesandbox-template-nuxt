// scan.esh27.com – הדף נמשך מהריפו (twin/scan/scan-site.html), כך שעדכון = git push.
// אחסון (24.11.2026): KV החינמי מוגבל ל-1,000 כתיבות ביום לכל החשבון – כשנגמר, כל העלאה החזירה 500.
// עכשיו התמונות נשמרות ב-D1 (esh27-scan, 100,000 כתיבות ביום חינם) בחתיכות של 1MB; KV רק גיבוי אם D1 נכשל.
// כש-R2 יופעל בחשבון – לעבור אליו (10GB חינם) ולשמור את אותו ממשק. נפרס ל-esh27-scan ב-24.11.2026 (D1 9fe38da6-65f4-4228-b776-83c0e72fd9b8).
const SRC = 'https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/scan/scan-site.html';
const CHUNK = 1000000;
// סוג הקובץ לפי הסיומת – תמונות, מקטעי וידאו (webm/mp4) ויומני החיישנים שלהם
const mimeOf = n => /\.webm$/i.test(n) ? 'video/webm' : /\.mp4$/i.test(n) ? 'video/mp4' : /\.json$/i.test(n) ? 'application/json' : /\.png$/i.test(n) ? 'image/png' : 'image/jpeg';
function eq(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || !a.length || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const okKey = (req, env) => { if (!env) return false; const k = req.headers.get('X-Key') || ''; return eq(k, env.SCAN_KEY) || eq(k, env.LINK_KEY); };
const clean = s => { const v = typeof s === 'string' ? s.replace(/[^\w.\-]/g, '_').slice(0, 120) : ''; return (!v || v === '.' || v === '..' || v.includes('..')) ? '' : v; };
const toBytes = v => ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : (v instanceof ArrayBuffer || Array.isArray(v)) ? new Uint8Array(v) : null;
const MAX_UPLOAD = 24000000;
const API_HEADERS = Object.freeze({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
const apiJson = (o, status = 200) => Response.json(o, { status, headers: API_HEADERS });

async function saveD1(env, session, name, body, meta) {
  if (!env || !env.DB) throw new Error('no D1');
  const u8 = new Uint8Array(body), n = Math.ceil(u8.length / CHUNK), at = Date.now();
  const st = [env.DB.prepare('DELETE FROM chunks WHERE session=? AND name=?').bind(session, name)];
  for (let i = 0; i < n; i++) st.push(env.DB.prepare('INSERT INTO chunks(session,name,idx,data) VALUES(?,?,?,?)').bind(session, name, i, u8.slice(i * CHUNK, (i + 1) * CHUNK)));
  // הרשומה הראשית נכתבת אחרונה באותה עסקה – תמונה חלקית לא תופיע ברשימה
  st.push(env.DB.prepare('INSERT OR REPLACE INTO photos(session,name,bytes,at,meta,nchunks) VALUES(?,?,?,?,?,?)').bind(session, name, u8.length, at, meta, n));
  await env.DB.batch(st);
}

export default {
  async fetch(req, env, ctx) {
    try {
      if (!req || typeof req.url !== 'string' || !req.headers || typeof req.headers.get !== 'function') {
        return new Response('bad request', { status: 400, headers: API_HEADERS });
      }
      let url;
      try { url = new URL(req.url); } catch (_) { return new Response('bad request', { status: 400, headers: API_HEADERS }); }
      const isGet = req.method === 'GET' || req.method === 'HEAD';
      if (url.pathname === '/' || url.pathname === '/index.html') {
        if (!isGet) return new Response('method not allowed', { status: 405, headers: API_HEADERS });
        const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null, ck = new Request(SRC);
        let r = cache ? await cache.match(ck) : null;
        if (!r) { let g; try { g = await fetch(SRC, { cf: { cacheTtl: 60 } }); } catch (_) { return new Response('הדף לא זמין כרגע', { status: 503 }); } if (!g || !g.ok) return new Response('הדף לא זמין כרגע', { status: 503 }); r = new Response(await g.text(), { headers: { 'cache-control': 'max-age=60' } }); if (cache && ctx && ctx.waitUntil) ctx.waitUntil(cache.put(ck, r.clone())); }
        return new Response(req.method === 'HEAD' ? null : r.body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
          'permissions-policy': 'camera=(self), microphone=(self), geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self)' } });
      }
      if (url.pathname === '/api/upload') {
        if (req.method !== 'POST') return new Response('method not allowed', { status: 405, headers: API_HEADERS });
        if (!okKey(req, env)) return new Response('unauthorized', { status: 401, headers: API_HEADERS });
        const session = clean(url.searchParams.get('session')), name = clean(url.searchParams.get('name'));
        if (!session || !name) return new Response('bad request', { status: 400, headers: API_HEADERS });
        const cl = Number(req.headers.get('Content-Length') || '0');
        if (Number.isFinite(cl) && (cl < 0 || cl > MAX_UPLOAD)) return new Response('bad size', { status: 413, headers: API_HEADERS });
        const body = await req.arrayBuffer();
        if (!body || typeof body.byteLength !== 'number' || body.byteLength < 1000 || body.byteLength > MAX_UPLOAD) return new Response('bad size', { status: 413, headers: API_HEADERS });
        let meta = '{}';
        try {
          const raw = (req.headers.get('X-Meta') || '').slice(0, 4096);
          if (raw) {
            const norm = raw.replace(/-/g, '+').replace(/_/g, '/');
            const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
            const bytes = Uint8Array.from(atob(padded), c => c.charCodeAt(0));
            const parsed = JSON.parse(new TextDecoder().decode(bytes));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) meta = JSON.stringify(parsed);
          }
        } catch (e) { meta = '{}'; }
        try { await saveD1(env, session, name, body, meta); return apiJson({ ok: true, store: 'd1', key: session + '/' + name }); }
        catch (e1) {
          if (env && env.SCAN && typeof env.SCAN.put === 'function') {
            try {
              await env.SCAN.put('img/' + session + '/' + name, body, { metadata: { bytes: body.byteLength, at: Date.now() } });
              await env.SCAN.put('meta/' + session + '/' + name + '.json', meta);
              return apiJson({ ok: true, store: 'kv', key: 'img/' + session + '/' + name });
            } catch (e2) { /* fallback failed */ }
          }
          return apiJson({ ok: false, error: 'storage' }, 507);
        }
      }
      if (url.pathname === '/api/list') {   // לצרכנים (פס הייצור): רשימת תמונות ב-D1
        if (!isGet) return new Response('method not allowed', { status: 405, headers: API_HEADERS });
        if (!okKey(req, env)) return new Response('unauthorized', { status: 401, headers: API_HEADERS });
        if (!env || !env.DB) return apiJson({ ok: false, error: 'not configured' }, 503);
        const rawSince = Number(url.searchParams.get('since'));
        const since = Number.isFinite(rawSince) && rawSince > 0 ? rawSince : 0;
        const r = await env.DB.prepare('SELECT session,name,bytes,at,meta FROM photos WHERE at>? ORDER BY at LIMIT 500').bind(since).all();
        return apiJson({ ok: true, photos: (r && Array.isArray(r.results)) ? r.results : [] });
      }
      if (url.pathname === '/api/img' || url.pathname === '/api/file') {
        if (!isGet) return new Response('method not allowed', { status: 405, headers: API_HEADERS });
        if (!okKey(req, env)) return new Response('unauthorized', { status: 401, headers: API_HEADERS });
        if (!env || !env.DB) return apiJson({ ok: false, error: 'not configured' }, 503);
        const session = clean(url.searchParams.get('session')), name = clean(url.searchParams.get('name'));
        if (!session || !name) return new Response('bad request', { status: 400, headers: API_HEADERS });
        const r = await env.DB.prepare('SELECT data FROM chunks WHERE session=? AND name=? ORDER BY idx').bind(session, name).all();
        const rows = (r && Array.isArray(r.results)) ? r.results : [];
        if (!rows.length) return new Response('not found', { status: 404, headers: API_HEADERS });
        const parts = [];
        let total = 0;
        for (const x of rows) {
          const p = toBytes(x && x.data);
          if (!p) return new Response('corrupt chunk', { status: 500, headers: API_HEADERS });
          total += p.length;
          if (total > MAX_UPLOAD) return new Response('too large', { status: 500, headers: API_HEADERS });
          parts.push(p);
        }
        const out = new Uint8Array(total);
        let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
        return new Response(req.method === 'HEAD' ? null : out, { headers: { 'content-type': mimeOf(name), 'content-disposition': 'inline; filename="' + name + '"', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
      }
      if (url.pathname === '/api/ping') {
        if (!isGet) return new Response('method not allowed', { status: 405, headers: API_HEADERS });
        return apiJson({ ok: true, key_ok: okKey(req, env) });
      }
      return new Response('not found', { status: 404, headers: API_HEADERS });
    } catch (e) {
      return apiJson({ ok: false, error: 'guarded' }, 500);
    }
  }
};
