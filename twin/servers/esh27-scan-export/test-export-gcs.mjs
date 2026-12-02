// קריאה מ-GCS בוורקר הייצוא, בלי רשת: node twin/servers/esh27-scan-export/test-export-gcs.mjs
import w from './worker.js';
import { fakeGoogle } from '../lib/fake-gcs.mjs';
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const KEY = 'k'.repeat(40), G = fakeGoogle(); globalThis.fetch = G.fetchFn;
G.store.set('hq_a/p1.jpg', new Uint8Array([42, 43])); G.store.set('s9/f.jpg', new Uint8Array([7, 7, 7, 7]));
let d1reads = 0;
const DB = { prepare(sql) { let a = []; const st = { bind(...x) { a = x; return st; },
  async first() {
    if (/FROM hq_photos/.test(sql)) return a[1] === 'p1.jpg' ? { nchunks: 1, bytes: 3, meta_json: '{"gcs_path":"gs://esh27-scans/hq_a/p1.jpg"}' } : a[1] === 'old.jpg' ? { nchunks: 1, bytes: 3, meta_json: '{}' } : a[1] === 'lost.jpg' ? { nchunks: 1, bytes: 3, meta_json: '{"gcs_path":"gs://esh27-scans/hq_a/lost.jpg"}' } : a[1] === 'evil.jpg' ? { nchunks: 1, bytes: 3, meta_json: '{"gcs_path":"gs://other-bucket/x"}' } : null;
    if (/FROM hq_chunks/.test(sql)) { d1reads++; return { data: new Uint8Array([1, 2, 3]).buffer }; }
    if (/FROM scan_frames/.test(sql)) return { content_type: 'image/jpeg', byte_size: 3, meta_json: '{"gcs_path":"gs://esh27-scans/s9/f.jpg"}', image_blob: new Uint8Array([1, 2, 3]).buffer }; return null; } }; return st; } };
const get = (path, env) => w.fetch(new Request('https://x' + path, { headers: { 'X-Key': KEY } }), env);
const E = { EXPORT_KEY: KEY, DB, GCS_SA_JSON: G.saJson }, bytes = async (r) => [...new Uint8Array(await r.arrayBuffer())].join();
ok(await bytes(await get('/frame?session=hq_a&name=p1.jpg', E)) === '42,43' && d1reads === 0, 'hq: עם gcs_path קורא מ-GCS, לא נוגע בחתיכות D1');
ok(await bytes(await get('/frame?session=s9&name=f.jpg', E)) === '7,7,7,7', 'סורק 3.x: עם gcs_path קורא מ-GCS (גם כשיש image_blob ב-D1)');
ok(await bytes(await get('/frame?session=hq_a&name=old.jpg', E)) === '1,2,3', 'בלי gcs_path: קורא מ-D1 כמו קודם');
ok(await bytes(await get('/frame?session=hq_a&name=lost.jpg', E)) === '1,2,3', 'gcs_path קיים אבל האובייקט חסר: נופל ל-D1');
const n = G.log.length; ok(await bytes(await get('/frame?session=hq_a&name=evil.jpg', E)) === '1,2,3' && G.log.length === n, 'gcs_path לדלי זר נדחה (אין קריאה אליו), נופל ל-D1');
ok(await bytes(await get('/frame?session=hq_a&name=p1.jpg', { EXPORT_KEY: KEY, DB })) === '1,2,3', 'בלי GCS_SA_JSON: נופל ל-D1');
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
