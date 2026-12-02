// בדיקת סקריפט ההעברה בלי רשת: node twin/servers/tools/test-migrate.mjs
import { migrate } from './migrate_d1_to_gcs.mjs';
import { createGcs } from '../lib/gcs.js';
import { fakeGoogle } from '../lib/fake-gcs.mjs';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const KEY = 'SECRET-' + 'k'.repeat(40), G = fakeGoogle(), logs = [], dir = mkdtempSync(join(tmpdir(), 'mig-'));
const frames = { s1: [{ name: 'a.jpg', byte_size: 3 }, { name: 'b.jpg', byte_size: 2 }], hq_x: [{ name: 'p.jpg', byte_size: 4 }] }, data = { 's1/a.jpg': [1, 2, 3], 's1/b.jpg': [9, 9], 'hq_x/p.jpg': [5, 6, 7, 8] };
let calls = 0, badKey = 0, corrupt = false;
const exportFetch = async (url, init = {}) => {
  url = String(url); if (!url.startsWith('https://export.test')) return G.fetchFn(url, init);
  calls++; if (init.headers['X-Key'] !== KEY) { badKey++; return new Response('', { status: 401 }); }
  const u = new URL(url);
  if (u.pathname === '/sessions') return Response.json({ ok: true, sessions: [{ session: 's1' }], hq: [{ session: 'hq_x' }] });
  if (u.pathname === '/frames') return Response.json({ ok: true, n: frames[u.searchParams.get('session')].length, frames: frames[u.searchParams.get('session')] });
  const d = data[u.searchParams.get('session') + '/' + u.searchParams.get('name')]; return d ? new Response(new Uint8Array(d), { headers: { 'Content-Type': 'image/jpeg' } }) : new Response('', { status: 404 });
};
// אחסון שמשחית אחת ההעלאות: האימות חייב לתפוס
const gcs = createGcs(G.saJson, { fetch: async (u, i) => { const r = await G.fetchFn(u, i); if (corrupt && i?.method === 'POST') { const n = decodeURIComponent(/name=([^&]+)/.exec(String(u))[1]); G.store.set(n, new Uint8Array([0])); } return r; }, cache: new Map() });
const opts = { exportUrl: 'https://export.test', exportKey: KEY, gcs, progressFile: join(dir, 'p.json'), reportFile: join(dir, 'r.json'), fetch: exportFetch, log: (m) => logs.push(m) };
const r1 = await migrate(opts);
ok(r1.moved === 3 && r1.failed === 0 && G.store.get('s1/a.jpg').join() === '1,2,3' && G.store.get('hq_x/p.jpg').join() === '5,6,7,8', 'כל הפריימים (גם hq_) הועלו לנתיב session/name');
ok(r1.deletable.length === 3 && r1.deletableBytes === 9, 'הדוח מונה 3 שורות בטוחות למחיקה, 9 בייט');
ok(badKey === 0 && !logs.join('\n').includes(KEY) && !readFileSync(join(dir, 'p.json'), 'utf8').includes(KEY) && !readFileSync(join(dir, 'r.json'), 'utf8').includes(KEY), 'המפתח הראשי לא מודפס ולא נכתב לקבצים');
const before = G.log.length; const r2 = await migrate(opts);
ok(r2.moved === 0 && r2.skipped === 3 && G.log.length === before, 'הרצה שנייה: ממשיך מקובץ ההתקדמות, אפס העלאות מחדש');
ok(![...G.log, ...logs].some(l => /DELETE/.test(l)), 'אף קריאת DELETE לא נשלחה (לא לענן, לא לוורקר)');
frames.s1.push({ name: 'c.jpg', byte_size: 1 }); data['s1/c.jpg'] = [4]; corrupt = true;
const r3 = await migrate({ ...opts, only: 's1' });
ok(r3.failed === 1 && r3.notDeletable[0].why.includes('sha256 mismatch') && !r3.deletable.some(d => d.name === 'c.jpg'), 'העלאה משובשת: אימות sha256 נכשל והשורה לא מסומנת כבטוחה למחיקה');
corrupt = false; frames.s1[2].byte_size = 5; const r4 = await migrate({ ...opts, only: 's1' });
ok(r4.failed === 1 && /size/.test(r4.notDeletable[0].why), 'גודל שלא תואם למה שהמסד טוען: נכשל');
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
