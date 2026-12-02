// כתיבה כפולה ל-GCS בסורק המהיר, בלי רשת: node twin/servers/esh27-scan-hq/test-hq-gcs.mjs
import w from './worker.js';
import { fakeGoogle } from '../lib/fake-gcs.mjs';
import { createHash } from 'node:crypto';
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const KEY = 'h'.repeat(64), G = fakeGoogle(); globalThis.fetch = G.fetchFn;
function mkDb() { const chunks = new Map(), photos = new Map(); return { chunks, photos, prepare(sql) { let a = []; const st = { bind(...x) { a = x; return st; },
  async run() { if (/INSERT OR REPLACE INTO hq_chunks/.test(sql)) chunks.set(a.slice(0, 3).join('|'), new Uint8Array(a[3])); else if (/INSERT OR REPLACE INTO hq_photos/.test(sql)) photos.set(a[0] + '|' + a[1], { bytes: a[2], meta: a[7] }); else if (/DELETE FROM hq_chunks/.test(sql)) for (const k of [...chunks.keys()]) if (k.startsWith(a[0] + '|' + a[1] + '|')) chunks.delete(k); return {}; },
  async first() { if (/COUNT\(\*\).*FROM hq_chunks/.test(sql)) { const v = [...chunks.entries()].filter(([k]) => k.startsWith(a[0] + '|' + a[1] + '|') && +k.split('|')[2] < a[2]); return { n: v.length, bytes: v.reduce((s, [, d]) => s + d.length, 0) }; }
    if (/SELECT data FROM hq_chunks/.test(sql)) { const d = chunks.get(a.join('|')); return d ? { data: d.buffer.slice(d.byteOffset, d.byteOffset + d.length) } : null; } return { n: 0, bytes: 0 }; } }; return st; } }; }
const A = new Uint8Array(1500000).map((_, i) => i % 249), parts = [A.slice(0, 900000), A.slice(900000)], sha = createHash('sha256').update(A).digest('hex');
async function upload(env, session) { const c = (i) => w.fetch(new Request(`https://x/api/chunk?session=${session}&name=a.jpg&idx=${i}&total=2`, { method: 'POST', headers: { 'X-Key': KEY }, body: parts[i] }), env); await c(0); return c(1); }
{ const DB = mkDb(), env = { HQ_KEY: KEY, DB, GCS_SA_JSON: G.saJson }, r = await (await upload(env, 's1')).json();
  const meta = JSON.parse(DB.photos.get('s1|a.jpg').meta);
  ok(r.ok && r.done && r.gcs === true, 'GCS מוגדר: ההעלאה מצליחה ומדווחת gcs:true');
  ok(G.store.get('s1/a.jpg')?.every((v, i) => v === A[i]) && G.store.get('s1/a.jpg').length === 1500000, 'האובייקט ב-gs://esh27-scans/s1/a.jpg זהה בית לבית');
  ok(meta.gcs_path === 'gs://esh27-scans/s1/a.jpg' && meta.sha256 === sha, 'D1 meta_json מכיל gcs_path ו-sha256');
  ok(DB.chunks.size === 2, 'KEEP_D1 ברירת מחדל: החתיכות נשארות ב-D1'); }
{ const DB = mkDb(), env = { HQ_KEY: KEY, DB, GCS_SA_JSON: G.saJson, KEEP_D1: 'false' }, r = await (await upload(env, 's2')).json();
  ok(r.ok && DB.chunks.size === 0 && JSON.parse(DB.photos.get('s2|a.jpg').meta).gcs_path, 'KEEP_D1=false: אחרי הצלחה בענן החתיכות נמחקות מ-D1, המטא נשאר'); }
{ const DB = mkDb(), env = { HQ_KEY: KEY, DB, GCS_SA_JSON: G.saJson, KEEP_D1: 'false' }; G.setFail(true); const res = await upload(env, 's3');
  ok(res.status === 502 && !DB.photos.has('s3|a.jpg') && DB.chunks.size === 2, 'KEEP_D1=false וענן נפל: 502, אין רישום, החתיכות נשמרות לניסיון חוזר'); G.setFail(false); }
{ const DB = mkDb(), env = { HQ_KEY: KEY, DB, GCS_SA_JSON: G.saJson }; G.setFail(true); const r = await (await upload(env, 's4')).json();
  ok(r.ok && r.gcs === false && JSON.parse(DB.photos.get('s4|a.jpg').meta).gcs_pending === true, 'KEEP_D1=true וענן נפל: נשמר ב-D1 ומסומן gcs_pending'); G.setFail(false); }
{ const n = G.log.length, DB = mkDb(), r = await (await upload({ HQ_KEY: KEY, DB }, 's5')).json();
  ok(r.ok && !r.gcs && G.log.length === n && !('gcs_path' in JSON.parse(DB.photos.get('s5|a.jpg').meta)), 'בלי GCS_SA_JSON: התנהגות D1 בלבד, אפס קריאות לגוגל'); }
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
