// gcs.js – לקוח Google Cloud Storage זעיר וללא תלויות, ל-Cloudflare Workers (וגם Node 20+).
// אימות: חשבון שירות (JSON ב-secret GCS_SA_JSON) -> JWT חתום RS256 ב-WebCrypto -> אסימון OAuth מ-oauth2.googleapis.com/token (נשמר עד פקיעה).
// אין כאן כתובות ציבוריות ואין חתימת URL: כל גישה עוברת דרך וורקר עם אסימון.
const SCOPE = 'https://www.googleapis.com/auth/devstorage.read_write';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const enc = new TextEncoder();
export const b64url = (b) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const b64urlStr = (s) => b64url(enc.encode(s));
export const sha256Hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
export function parseServiceAccount(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  if (!o || !o.client_email || !o.private_key) throw new Error('service account JSON missing client_email/private_key');
  return o;
}
async function importKey(pem) {
  const der = Uint8Array.from(atob(pem.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}
// JWT חתום לחשבון שירות (RS256). nowS = שניות יוניקס.
export async function signJwt(sa, nowS, scope = SCOPE, ttl = 3600) {
  const head = b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64urlStr(JSON.stringify({ iss: sa.client_email, scope, aud: sa.token_uri || DEFAULT_TOKEN_URI, iat: nowS, exp: nowS + ttl }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await importKey(sa.private_key), enc.encode(head + '.' + claims));
  return head + '.' + claims + '.' + b64url(sig);
}
const encPath = (name) => encodeURIComponent(name);   // '/' בשם אובייקט חייב להיות מקודד ב-JSON API
const tokenCache = new Map();   // client_email -> { token, exp }
export function createGcs(saJson, opts = {}) {
  const sa = parseServiceAccount(saJson), bucket = opts.bucket || 'esh27-scans', f = opts.fetch || ((...a) => fetch(...a)), now = opts.now || (() => Math.floor(Date.now() / 1000));
  const cache = opts.cache || tokenCache;
  async function token() {
    const c = cache.get(sa.client_email); if (c && c.exp - 60 > now()) return c.token;
    const t = now(), assertion = await signJwt(sa, t);
    const r = await f(sa.token_uri || DEFAULT_TOKEN_URI, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + assertion });
    if (!r.ok) throw new Error('gcs token ' + r.status);
    const j = await r.json(); if (!j.access_token) throw new Error('gcs token: no access_token');
    cache.set(sa.client_email, { token: j.access_token, exp: t + (j.expires_in || 3600) });
    return j.access_token;
  }
  async function call(url, init = {}) {
    const r = await f(url, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + await token() } });
    return r;
  }
  return {
    bucket, token,
    path: (name) => `gs://${bucket}/${name}`,
    async putObject(name, bytes, contentType = 'application/octet-stream') {
      const r = await call(`https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encPath(name)}`, { method: 'POST', headers: { 'Content-Type': contentType }, body: bytes });
      if (!r.ok) throw new Error('gcs put ' + r.status);
      return await r.json();   // { name, size, md5Hash, crc32c, generation, ... }
    },
    async getObject(name) {   // -> Uint8Array או null אם לא קיים
      const r = await call(`https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encPath(name)}?alt=media`);
      if (r.status === 404) return null; if (!r.ok) throw new Error('gcs get ' + r.status);
      return new Uint8Array(await r.arrayBuffer());
    },
    async listObjects(prefix = '') {   // -> [{name,size,...}] כל העמודים
      const out = []; let pageToken = '';
      do {
        const r = await call(`https://storage.googleapis.com/storage/v1/b/${bucket}/o?prefix=${encodeURIComponent(prefix)}&maxResults=1000${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`);
        if (!r.ok) throw new Error('gcs list ' + r.status);
        const j = await r.json(); out.push(...(j.items || [])); pageToken = j.nextPageToken || '';
      } while (pageToken);
      return out;
    },
  };
}
// עוזר לוורקרים: מחזיר לקוח אם GCS_SA_JSON מוגדר ותקין, אחרת null (ואז נשארים על D1 בלבד).
export function gcsFromEnv(env, opts = {}) {
  if (!env || !env.GCS_SA_JSON) return null;
  try { return createGcs(env.GCS_SA_JSON, { bucket: env.GCS_BUCKET || 'esh27-scans', ...opts }); } catch (e) { return null; }
}
// KEEP_D1: ברירת מחדל true (בטוח). רק הערך 'false'/false מכבה.
export const keepD1 = (env) => !(env.KEEP_D1 === false || String(env.KEEP_D1).toLowerCase() === 'false');
export const gcsName = (session, name) => `${session}/${name}`;
export function parseGcsPath(p, bucket) { const m = /^gs:\/\/([^/]+)\/(.+)$/.exec(p || ''); return m && (!bucket || m[1] === bucket) ? m[2] : null; }
