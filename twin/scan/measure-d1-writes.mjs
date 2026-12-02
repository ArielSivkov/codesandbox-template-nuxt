// מדידה על D1 מקומי (workerd דרך miniflare): rows_written לכל כתיבה, הרכבה מחדש, והאם גבול 2MB נאכף מקומית (לא נאכף).
// לא חלק מבדיקות החובה. מריצים מתיקייה שיש בה miniflare: node twin/scan/measure-d1-writes.mjs
import { Miniflare } from 'miniflare';
import fs from 'node:fs';
const src = fs.readFileSync((process.argv[2] || new URL('./worker_v3.js', import.meta.url)), 'utf8');
const mf = new Miniflare({ modules: true, script: src, d1Databases: { DB: 'scan-test' }, bindings: { SCAN_KEY: 'K12345678', PROFILE_ADMIN_KEY: 'ADMIN_secret_0123456789abcdef', __TEST_HTML: '<html/>', __TEST_SW: '//' }, compatibilityDate: '2025-01-01' });
const db = await mf.getD1Database('DB');
const rnd = (n) => { const u = new Uint8Array(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(u.subarray(i, Math.min(n, i + 65536))); return u; };
const up = async (name, u8) => { const r = await mf.dispatchFetch('https://scan.esh27.com/api/upload?session=m1&name=' + name, { method: 'POST', body: u8, headers: { 'X-Key': 'K12345678', 'Content-Type': 'image/jpeg' } }); return [r.status, await r.json()]; };
const a = rnd(300000), b = rnd(5000123);
console.log('upload 300KB', JSON.stringify(await up('a.jpg', a)));
console.log('upload 5MB', JSON.stringify(await up('b.jpg', b)));
const g = await mf.dispatchFetch('https://scan.esh27.com/api/frame?session=m1&name=b.jpg', { headers: { 'X-Admin-Key': 'ADMIN_secret_0123456789abcdef' } });
const back = new Uint8Array(await g.arrayBuffer());
console.log('roundtrip 5MB through workerd D1 identical:', g.status, back.length === b.length && Buffer.compare(Buffer.from(back), Buffer.from(b)) === 0);
// rows_written כפי ש-D1 המקומי מדווח, לאותן פקודות שהוורקר מריץ
let m = await db.prepare('INSERT OR REPLACE INTO scan_frames VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)').bind('m2:x.jpg', 'm2', 'x.jpg', 't', 'image/jpeg', 10, null, null, null, 'walk', '{}', rnd(300000)).run();
console.log('scan_frames insert (new row): rows_written =', m.meta.rows_written, 'rows_read =', m.meta.rows_read);
m = await db.prepare('INSERT OR REPLACE INTO scan_frames VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)').bind('m2:x.jpg', 'm2', 'x.jpg', 't', 'image/jpeg', 10, null, null, null, 'walk', '{}', rnd(300000)).run();
console.log('scan_frames insert (replace existing): rows_written =', m.meta.rows_written);
m = await db.prepare('INSERT OR REPLACE INTO scan_frame_chunks (frame_id, idx, data) VALUES (?1,?2,?3)').bind('m2:y.jpg', 0, rnd(1800000)).run();
console.log('chunk insert 1.8MB: rows_written =', m.meta.rows_written, 'size_after =', m.meta.size_after);
m = await db.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ?1 AND idx >= ?2').bind('m2:y.jpg', 1).run();
console.log('delete stale chunks (none): rows_written =', m.meta.rows_written, 'rows_read =', m.meta.rows_read);
for (const n of [1999000, 2000001, 2100000]) {
  try { await db.prepare('INSERT OR REPLACE INTO scan_frame_chunks (frame_id, idx, data) VALUES (?1,?2,?3)').bind('m3:z', n, rnd(n)).run(); console.log('blob', n, 'accepted'); }
  catch (e) { console.log('blob', n, 'REJECTED:', String(e.message).slice(0, 90)); }
}
const p = await mf.dispatchFetch('https://scan.esh27.com/api/profile', { method: 'POST', body: JSON.stringify({ id: 'mf', trigger: { type: 'time', ms: 1000 } }), headers: { 'X-Admin-Key': 'ADMIN_secret_0123456789abcdef' } });
console.log('profile POST', p.status, JSON.stringify(await p.json()));
const q = await mf.dispatchFetch('https://scan.esh27.com/api/profile', { headers: { 'X-Key': 'K12345678' } });
console.log('profile GET', q.status, JSON.stringify(await q.json()).slice(0, 160));
await mf.dispose();
