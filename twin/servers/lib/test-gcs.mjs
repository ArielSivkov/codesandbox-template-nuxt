// בדיקת gcs.js בלי רשת: node twin/servers/lib/test-gcs.mjs
import { createGcs, signJwt, b64url, gcsFromEnv, keepD1, parseGcsPath } from './gcs.js';
import { generateKeyPairSync, createVerify } from 'node:crypto';
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const sa = { client_email: 'w@p.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
const jwt = await signJwt(sa, 1000), [h, c, s] = jwt.split('.');
const claims = JSON.parse(Buffer.from(c, 'base64url')), head = JSON.parse(Buffer.from(h, 'base64url'));
ok(head.alg === 'RS256' && head.typ === 'JWT' && claims.iss === sa.client_email && claims.aud === sa.token_uri && claims.exp === 4600 && /devstorage/.test(claims.scope), 'JWT: כותרת ותביעות נכונות');
ok(createVerify('RSA-SHA256').update(h + '.' + c).verify(publicKey, Buffer.from(s, 'base64url')), 'JWT: החתימה RS256 מאומתת מול המפתח הציבורי');
ok(b64url(new Uint8Array([251, 255, 254])) === '-__-', 'base64url בלי + / =');
const calls = [], store = new Map(); let t = 5000, tokens = 0;
const fakeFetch = async (url, init = {}) => {
  url = String(url); calls.push({ url, init });
  if (url === sa.token_uri) { tokens++; const p = new URLSearchParams(init.body); ok(p.get('grant_type') === 'urn:ietf:params:oauth:grant-type:jwt-bearer' && p.get('assertion').split('.').length === 3, 'החלפת JWT: grant_type ו-assertion'); return Response.json({ access_token: 'tok' + tokens, expires_in: 3600 }); }
  if (init.headers.Authorization !== 'Bearer tok' + tokens) return new Response('no', { status: 401 });
  const m = /\/b\/([^/]+)\/o(?:\/([^?]+))?/.exec(url);
  if (init.method === 'POST') { const n = decodeURIComponent(/name=([^&]+)/.exec(url)[1]); store.set(n, new Uint8Array(init.body)); return Response.json({ name: n, size: String(init.body.length) }); }
  if (m[2]) { const o = store.get(decodeURIComponent(m[2])); return o ? new Response(o) : new Response('', { status: 404 }); }
  const pre = new URL(url).searchParams.get('prefix'), pt = new URL(url).searchParams.get('pageToken'), names = [...store.keys()].filter(k => k.startsWith(pre));
  return Response.json(pt ? { items: names.slice(1).map(name => ({ name })) } : { items: names.slice(0, 1).map(name => ({ name })), nextPageToken: names.length > 1 ? 'p2' : undefined });
};
const g = createGcs(JSON.stringify(sa), { fetch: fakeFetch, now: () => t, cache: new Map() });
const r = await g.putObject('sess1/a.jpg', new Uint8Array([1, 2, 3]), 'image/jpeg');
ok(r.name === 'sess1/a.jpg' && calls.at(-1).url.includes('name=sess1%2Fa.jpg') && calls.at(-1).url.includes('/b/esh27-scans/') && calls.at(-1).init.headers['Content-Type'] === 'image/jpeg', 'העלאה: אובייקט, דלי וסוג תוכן');
ok((await g.getObject('sess1/a.jpg')).join() === '1,2,3' && await g.getObject('sess1/none') === null, 'קריאה: בתים זהים, 404 -> null');
await g.putObject('sess1/b.jpg', new Uint8Array([4]));
ok((await g.listObjects('sess1/')).map(x => x.name).join() === 'sess1/a.jpg,sess1/b.jpg', 'רשימה לפי קידומת, כולל מעבר עמודים');
ok(tokens === 1, 'האסימון נשמר במטמון בין קריאות'); t += 3600; await g.getObject('sess1/a.jpg'); ok(tokens === 2, 'אסימון שפג מוחלף');
ok(gcsFromEnv({}) === null && gcsFromEnv({ GCS_SA_JSON: 'garbage' }) === null && gcsFromEnv({ GCS_SA_JSON: JSON.stringify(sa) }) !== null, 'gcsFromEnv: בלי סוד או סוד שבור -> null');
ok(keepD1({}) && keepD1({ KEEP_D1: 'true' }) && !keepD1({ KEEP_D1: 'false' }), 'KEEP_D1: ברירת מחדל true');
ok(parseGcsPath('gs://esh27-scans/a/b.jpg', 'esh27-scans') === 'a/b.jpg' && parseGcsPath('gs://other/a', 'esh27-scans') === null, 'parseGcsPath מסרב לדלי זר');
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
