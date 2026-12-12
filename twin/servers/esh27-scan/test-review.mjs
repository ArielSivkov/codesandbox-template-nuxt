// בדיקות למסך הביקורת /review: מוגש מהוורקר, RTL, CSP הדוק, בלי סודות, וה-JS שבתוכו תקין.
import worker, { REVIEW_HTML, purgeExpiredPublic } from './worker.js';
import { makeD1 } from '../../scan/test-d1-shim.mjs';
import vm from 'node:vm';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };
const r = await worker.fetch(new Request('https://scan.esh27.com/review'), {});
const t = await r.text();
ok(r.status === 200, 'GET /review מחזיר 200');
ok(/<html lang="he" dir="rtl">/.test(t), 'הדף RTL בעברית');
const csp = r.headers.get('Content-Security-Policy') || '';
ok(/default-src 'none'/.test(csp) && /connect-src 'self'/.test(csp) && /frame-ancestors 'none'/.test(csp), 'CSP הדוק (none, connect self, בלי מסגור)');
ok(r.headers.get('Cache-Control') === 'no-store' && /noindex/.test(r.headers.get('X-Robots-Tag') || ''), 'no-store ו-noindex');
ok(!/FIELD_KEY|SCAN_KEY|PROFILE_ADMIN_KEY|USER_KEYS/.test(t), 'אין שמות של סודות או ערכים בדף');
const js = (t.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
let parsed = true; try { new vm.Script(js); } catch (e) { parsed = false; console.log(e.message); }
ok(js.length > 500 && parsed, 'ה-JS שבדף תקין תחבירית');
ok(/sessionStorage/.test(js) && !/localStorage/.test(js), 'המפתח רק ב-sessionStorage');
ok(/confirmBlurred: action === 'approve'/.test(js) && /blurOk/.test(js), 'אישור דורש סימון בדיקת טשטוש');
ok(/\/api\/public\/list/.test(js) && /\/api\/public\/frame/.test(js) && /\/api\/public\/review/.test(js), 'משתמש בשלושת נתיבי ה-API');
const h = await worker.fetch(new Request('https://scan.esh27.com/review', { method: 'HEAD' }), {});
ok(h.status === 200 && (await h.text()) === '', 'HEAD בלי גוף');
const post = await worker.fetch(new Request('https://scan.esh27.com/review', { method: 'POST' }), {});
ok(post.status !== 200 || !/הסגר הסורק/.test(await post.text()), 'POST לא מגיש את הדף');
ok(REVIEW_HTML.includes('X-Admin-Key'), 'שולח X-Admin-Key (אותו מקור)');
// מחיקה של ממתינים אחרי 30 יום
{
  const db = makeD1().DB;
  await db.prepare("CREATE TABLE IF NOT EXISTS public_frames (id TEXT PRIMARY KEY, session TEXT, name TEXT, created_at TEXT, content_type TEXT, byte_size INTEGER, lat REAL, lon REAL, heading_deg REAL, mode TEXT, meta_json TEXT, image_blob BLOB, needs_blur INTEGER, status TEXT, ip_hash TEXT, reviewed_at TEXT)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS scan_frame_chunks (frame_id TEXT, idx INTEGER, data BLOB)").run();
  const now = Date.parse('2026-12-13T00:00:00Z');
  const ins = (id, created, status) => db.prepare("INSERT INTO public_frames (id, created_at, status, image_blob, needs_blur) VALUES (?1, ?2, ?3, ?4, 1)").bind(id, created, status, new Uint8Array([1, 2, 3])).run();
  await ins('old', '2026-11-01T00:00:00Z', 'pending');
  await ins('new', '2026-12-10T00:00:00Z', 'pending');
  await ins('oldok', '2026-10-01T00:00:00Z', 'approved');
  await db.prepare("INSERT INTO scan_frame_chunks (frame_id, idx, data) VALUES ('pub:old', 0, ?1)").bind(new Uint8Array([9])).run();
  const n = await purgeExpiredPublic(db, now);
  const st = (id) => db.prepare('SELECT status, image_blob FROM public_frames WHERE id = ?1').bind(id).first();
  const o = await st('old'), nw = await st('new'), ap = await st('oldok');
  const ch = await db.prepare("SELECT COUNT(*) AS c FROM scan_frame_chunks WHERE frame_id = 'pub:old'").first();
  ok(n === 1 && o.status === 'expired' && o.image_blob === null && ch.c === 0, 'ממתין בן יותר מ-30 יום נמחק (תמונה וחתיכות)');
  ok(nw.status === 'pending' && nw.image_blob !== null, 'ממתין חדש נשאר');
  ok(ap.status === 'approved', 'מאושר ישן לא נוגעים בו');
}
console.log(`\n${pass} עברו, ${fail} נכשלו`);
process.exit(fail ? 1 : 0);
