// Yazam map-data Worker: serves tiles from R2 and collects height corrections (data flywheel).
//   GET  /map-data/index.json                      country index (short cache)
//   GET  /map-data/cities/<slug>/manifest.json     city manifest (short cache)
//   GET  /map-data/tiles/v/<tx>_<ty>.json.gz       vector tile  (gzip passthrough, long cache)
//   GET  /map-data/tiles/t/<tx>_<ty>.bin.gz        terrain tile (gzip passthrough, long cache)
//   POST /map-data/api/corrections                 {osm_id, floors?, height_m?, method, note?}
//   GET  /map-data/api/corrections/export?since=YYYY-MM-DD   (Bearer EXPORT_TOKEN) -> JSON array
const PREFIX = '/map-data/';
// Tiles are public open data (ODbL) -> any origin may GET them. Writes are accepted only from our site.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-contractor-key,authorization' };
const WRITE_ORIGINS = ['https://yazam.esh27.com'];
const MAX_CORRECTION_BYTES = 16384;
function isValidYmd(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function safeEqual(a, b) {               // constant-time string compare
  if (typeof a !== 'string' || typeof b !== 'string' || !a.length || !b.length) return false;
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

export default {
  async fetch(req, env, ctx) {
    let rawUrl, method, headers;
    try {
      rawUrl = req && req.url;
      method = req && req.method;
      headers = req && req.headers;
    } catch (_) {
      return json({ ok: false, error: 'bad request' }, 400);
    }
    if (typeof rawUrl !== 'string' || !headers || typeof headers.get !== 'function') {
      return json({ ok: false, error: 'bad request' }, 400);
    }
    let url;
    try { url = new URL(rawUrl); } catch (e) { return json({ ok: false, error: 'bad url' }, 400); }
    try {
      if (method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET,POST' } });
      if (!url.pathname.startsWith(PREFIX)) return new Response('not found', { status: 404 });
      const key = url.pathname.slice(PREFIX.length);

      if (key === 'api/corrections') {
        if (method !== 'POST') return json({ ok: false, error: 'method' }, 405);
        const o = headers.get('origin');
        if (o && !WRITE_ORIGINS.includes(o)) return json({ ok: false, error: 'origin' }, 403);
        return await saveCorrection(req, env);
      }
      if (key === 'api/corrections/export') {
        if (method !== 'GET') return json({ ok: false, error: 'method' }, 405);
        return await exportCorrections(req, env, url);
      }
      if (method !== 'GET' && method !== 'HEAD') return new Response('method', { status: 405, headers: CORS });
      if (!/^(index\.json|cities\/[a-z0-9-]{1,64}\/manifest\.json|tiles\/(v\/-?\d{1,7}_-?\d{1,7}\.json\.gz|t\/-?\d{1,7}_-?\d{1,7}\.bin\.gz))$/.test(key))
        return new Response('bad key', { status: 400, headers: CORS });

      if (!env || !env.BUCKET) return json({ ok: false, error: 'not configured' }, 503);
      let cache = null;
      try { cache = typeof caches !== 'undefined' && caches.default ? caches.default : null; } catch (e) { cache = null; }
      let res = null;
      if (cache && method === 'GET') { try { res = await cache.match(req); } catch (e) { res = null; } }
      if (res) return res;
      const obj = await env.BUCKET.get(key);
      if (!obj) return new Response('missing', { status: 404, headers: { ...CORS, 'Cache-Control': 'public, max-age=300' } });
      const isTile = key.startsWith('tiles/');
      const h = new Headers(CORS);
      if (obj.httpEtag) h.set('ETag', obj.httpEtag);
      h.set('Cache-Control', isTile ? 'public, max-age=86400, stale-while-revalidate=604800' : 'public, max-age=300');
      if (key.endsWith('.gz')) {
        // stored gzipped: let the browser inflate it transparently
        h.set('Content-Encoding', 'gzip');
        h.set('Content-Type', key.includes('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream');
      } else h.set('Content-Type', 'application/json; charset=utf-8');
      res = new Response(method === 'HEAD' ? null : obj.body, { headers: h, encodeBody: 'manual' });
      if (method === 'GET' && cache && ctx && typeof ctx.waitUntil === 'function') {
        try { ctx.waitUntil(Promise.resolve().then(() => cache.put(req, res.clone())).catch(() => {})); } catch (e) {}
      }
      return res;
    } catch (e) {
      return json({ ok: false, error: 'internal error' }, 500);
    }
  }
};

async function saveCorrection(req, env) {
  if (!env || !env.BUCKET) return json({ ok: false, error: 'not configured' }, 503);
  const rawCl = req.headers.get('content-length');
  const cl = (rawCl == null || rawCl === '' || typeof rawCl === 'symbol') ? 0 : Number(rawCl);
  if (Number.isFinite(cl) && cl < 0) return json({ ok: false, error: 'bad content-length' }, 400);
  if (Number.isFinite(cl) && cl > MAX_CORRECTION_BYTES) return json({ ok: false, error: 'payload too large' }, 413);
  let j;
  try { j = await req.json(); } catch (e) { return json({ ok: false, error: 'json' }, 400); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return json({ ok: false, error: 'json' }, 400);
  let rawOsm, rawFloors, rawHm, rawMethod, rawNote;
  try {
    rawOsm = j.osm_id; rawFloors = j.floors; rawHm = j.height_m; rawMethod = j.method; rawNote = j.note;
  } catch (_) { return json({ ok: false, error: 'json' }, 400); }
  if (rawOsm != null && typeof rawOsm !== 'string' && typeof rawOsm !== 'number') return json({ ok: false, error: 'osm_id' }, 400);
  const id = String(rawOsm == null ? '' : rawOsm).slice(0, 40);
  if (rawFloors != null && typeof rawFloors !== 'number' && typeof rawFloors !== 'string') return json({ ok: false, error: 'floors' }, 400);
  if (rawHm != null && typeof rawHm !== 'number' && typeof rawHm !== 'string') return json({ ok: false, error: 'height_m' }, 400);
  const floors = rawFloors == null || rawFloors === '' ? null : Number(rawFloors);
  const hm = rawHm == null || rawHm === '' ? null : Number(rawHm);
  if (!/^[wrov][\w:.-]+$|^\d+$/.test(id)) return json({ ok: false, error: 'osm_id' }, 400);
  if (floors != null && !(Number.isInteger(floors) && floors >= 1 && floors <= 80)) return json({ ok: false, error: 'floors' }, 400);
  if (hm != null && !(Number.isFinite(hm) && hm >= 2 && hm <= 400)) return json({ ok: false, error: 'height_m' }, 400);
  if (floors == null && hm == null) return json({ ok: false, error: 'empty' }, 400);
  const keys = typeof env.CONTRACTOR_KEYS === 'string' ? env.CONTRACTOR_KEYS.split(',').map(k => k.trim()).filter(Boolean) : [];
  const rawCk = req.headers.get('x-contractor-key');
  const ck = typeof rawCk === 'string' ? rawCk : '';
  const trust = keys.some(k => safeEqual(k, ck)) ? 'contractor' : 'anon';
  if (trust === 'anon') {                // at most one anonymous correction per IP per building per day
    try {
      const c = typeof caches !== 'undefined' && caches.default ? caches.default : null;
      if (c) {
        const rawIp = req.headers.get('cf-connecting-ip');
        const ip = typeof rawIp === 'string' ? rawIp : '';
        const day0 = new Date().toISOString().slice(0, 10);
        const hb = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + id + '|' + day0));
        const rl = new Request('https://rl.yazam.invalid/' + [...new Uint8Array(hb)].map(x => x.toString(16).padStart(2, '0')).join(''));
        if (await c.match(rl)) return json({ ok: false, error: 'rate' }, 429);
        try { await c.put(rl, new Response('1', { headers: { 'Cache-Control': 'max-age=86400' } })); } catch (e) {}
      }
    } catch (e) { /* degraded cache */ }
  }
  const method = ['manual', 'laser', 'lidar', 'photo_ai', 'plan'].includes(rawMethod) ? rawMethod : 'manual';
  const note = typeof rawNote === 'string' ? rawNote.slice(0, 300) : '';
  const rec = { osm_id: id, floors, height_m: hm, method, trust, note,
    date: new Date().toISOString(), contractor: trust === 'contractor' ? ck.slice(0, 6) : null };
  const day = rec.date.slice(0, 10);
  await env.BUCKET.put(`corrections/${day}/${crypto.randomUUID()}.json`, JSON.stringify(rec),
    { httpMetadata: { contentType: 'application/json' } });
  return json({ ok: true, trust });
}

async function exportCorrections(req, env, url) {
  if (!env || !env.BUCKET) return json({ ok: false, error: 'not configured' }, 503);
  if (typeof env.EXPORT_TOKEN !== 'string' || !env.EXPORT_TOKEN || !safeEqual(req.headers.get('authorization') || '', `Bearer ${env.EXPORT_TOKEN}`)) return json({ ok: false }, 401);
  const rawSince = url.searchParams.get('since') || '2000-01-01';
  if (!isValidYmd(rawSince)) return json({ ok: false, error: 'since' }, 400);
  const since = rawSince;
  const out = [];
  let cursor;
  const MAX_PAGES = 50, MAX_ITEMS = 10000;
  let pages = 0;
  do {
    pages++;
    const l = await env.BUCKET.list({ prefix: 'corrections/', cursor, limit: 1000 });
    for (const o of (l && Array.isArray(l.objects) ? l.objects : [])) {
      if (out.length >= MAX_ITEMS) break;
      if (!o || typeof o.key !== 'string' || o.key.slice(12, 22) < since) continue;
      const b = await env.BUCKET.get(o.key);
      if (b) { try { out.push(await b.json()); } catch (e) { /* skip corrupt R2 record */ } }
    }
    cursor = l && l.truncated && l.cursor ? l.cursor : undefined;
  } while (cursor && pages < MAX_PAGES && out.length < MAX_ITEMS);
  return new Response(JSON.stringify(out), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

function json(o, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
