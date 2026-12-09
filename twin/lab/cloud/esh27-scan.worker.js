// scan.esh27.com – הדף נמשך מהריפו (twin/scan/scan-site.html), כך שעדכון = git push.
// API: /api/upload (X-Key), /api/ping. התמונות נשמרות ב-KV SCAN, ומשם esh27-vision מכניס אותן לתור.
const SRC = 'https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/scan/scan-site.html';
const eqC = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || !a.length || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const okKey = (req, env) => { const k = req && req.headers && typeof req.headers.get === 'function' ? req.headers.get('X-Key') : null; return !!k && !!env && (eqC(k, env.SCAN_KEY) || eqC(k, env.LINK_KEY)); };
const H_SEC = { 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' };
export default {
  async fetch(req, env, ctx) {
    try {
      if (!req || typeof req.url !== 'string') return new Response('bad request', { status: 400, headers: H_SEC });
      let url;
      try { url = new URL(req.url); } catch (e) { return new Response('bad request', { status: 400, headers: H_SEC }); }
      if (url.pathname === '/' || url.pathname === '/index.html') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('method not allowed', { status: 405, headers: H_SEC });
        const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null, ck = new Request(SRC);
        let r = cache ? await cache.match(ck) : null;
        if (!r) {
          let g;
          try { g = await fetch(SRC, { cf: { cacheTtl: 60 } }); } catch (e) { return new Response('הדף לא זמין כרגע', { status: 503, headers: H_SEC }); }
          if (!g.ok) return new Response('הדף לא זמין כרגע', { status: 503, headers: H_SEC });
          r = new Response(await g.text(), { headers: { 'cache-control': 'max-age=60' } });
          if (cache && ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(cache.put(ck, r.clone()));
        }
        return new Response(r.body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
          'permissions-policy': 'camera=(self), microphone=(self), geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self)' } });
      }
      if (url.pathname === '/api/upload') {
        if (req.method !== 'POST') return new Response('method not allowed', { status: 405, headers: H_SEC });
        if (!okKey(req, env)) return new Response('unauthorized', { status: 401, headers: H_SEC });
        if (!env || !env.SCAN) return new Response('storage unavailable', { status: 503, headers: H_SEC });
        const cl = Number(req.headers.get('content-length'));
        if (Number.isFinite(cl) && cl > 24000000) return new Response('bad size', { status: 413, headers: H_SEC });
        const clean = s => { const c = String(s || '').replace(/[^\w.\-]/g, '_').replace(/\.{2,}/g, '_').slice(0, 120); return (c && c !== '.' && c !== '..' && !/^_+$/.test(c)) ? c : ''; };
        const session = clean(url.searchParams.get('session')), name = clean(url.searchParams.get('name'));
        if (!session || !name) return new Response('bad request', { status: 400, headers: H_SEC });
        const body = await req.arrayBuffer();
        if (body.byteLength < 1000 || body.byteLength > 24000000) return new Response('bad size', { status: 413, headers: H_SEC });
        let meta = '{}';
        try {
          const rawH = (req.headers && typeof req.headers.get === 'function' ? req.headers.get('X-Meta') : '') || '';
          if (rawH && rawH.length <= 16384) {
            const b64 = rawH.replace(/-/g, '+').replace(/_/g, '/');
            const pad = b64.length % 4 ? b64 + '='.repeat(4 - (b64.length % 4)) : b64;
            const bin = atob(pad); const u8 = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            const decoded = new TextDecoder().decode(u8);
            const parsed = JSON.parse(decoded);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) meta = decoded;
          }
        } catch (e) { meta = '{}'; }
        try {
          await env.SCAN.put('img/' + session + '/' + name, body, { metadata: { bytes: body.byteLength, at: Date.now() } });
          await env.SCAN.put('meta/' + session + '/' + name + '.json', meta);
        } catch (e) { return new Response('storage error', { status: 503, headers: H_SEC }); }
        return Response.json({ ok: true, key: 'img/' + session + '/' + name }, { headers: H_SEC });
      }
      if (url.pathname === '/api/ping') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('method not allowed', { status: 405, headers: H_SEC });
        return Response.json({ ok: true, key_ok: okKey(req, env) }, { headers: H_SEC });
      }
      return new Response('not found', { status: 404, headers: H_SEC });
    } catch (e) {
      return new Response('server error', { status: 500, headers: H_SEC });
    }
  }
};
