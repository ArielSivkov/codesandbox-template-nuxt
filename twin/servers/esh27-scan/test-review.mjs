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
// בלמים (פסק סנהדרין 011): הצהרת גיל, תקרה יומית כוללת, הסגר מלא, הסרת צילום מאושר
{
  const fs = await import('node:fs');
  let seq = 0;
  const fresh = () => import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(new URL('./worker.js', import.meta.url), 'utf8') + '\n//g' + (++seq)).toString('base64'));
  const ADM = 'ADMIN_review_test_key_123456789';
  const jpg = (n) => { const u = new Uint8Array(n); u.set([0xff, 0xd8, 0xff, 0xe0]); return u; };
  const meta = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const AGE = meta({ public: { age: '18+', consent: true } });
  const mk = (extra) => ({ PUBLIC_UPLOADS: '1', PROFILE_ADMIN_KEY: ADM, SCAN_KEY: 'SCANKEY_abcdef123456', DB: makeD1().DB, ...extra });
  const upl = (w, env, name, m = AGE, ip = '10.0.0.1') => w.default.fetch(new Request('https://scan.esh27.com/api/upload?session=g&name=' + name, { method: 'POST', body: jpg(4000), headers: { 'CF-Connecting-IP': ip, 'Content-Type': 'image/jpeg', 'X-Meta': m } }), env);
  {
    const w = await fresh(); const env = mk();
    const r = await upl(w, env, 'noage.jpg', meta({ public: { consent: true } }));
    ok(r.status === 400 && (await r.json()).code === 'AGE_REQUIRED', 'בלי הצהרת גיל → 400 AGE_REQUIRED');
  }
  {
    const w = await fresh(); const env = mk({ PUBLIC_DAILY_FRAMES: '2' });
    const a = await upl(w, env, '1.jpg'), b = await upl(w, env, '2.jpg', AGE, '10.0.0.2'), c = await upl(w, env, '3.jpg', AGE, '10.0.0.3');
    const cj = await c.json();
    ok(a.status === 200 && b.status === 200 && c.status === 503 && cj.code === 'PUBLIC_DAILY_CAP' && cj.keepInClientIdb === true, 'תקרה יומית כוללת: השלישי נעצר (503, נשמר בטלפון)');
  }
  {
    const w = await fresh(); const env = mk({ PUBLIC_PENDING_MAX: '1' });
    const a = await upl(w, env, '1.jpg'), b = await upl(w, env, '2.jpg', AGE, '10.0.0.9');
    ok(a.status === 200 && b.status === 503 && (await b.json()).code === 'PUBLIC_QUARANTINE_FULL', 'הסגר מלא → ההעלאה נעצרת עד בדיקה');
  }
  {
    const w = await fresh(); const env = mk();
    await upl(w, env, 'x.jpg');
    const adm = (p, o = {}) => w.default.fetch(new Request('https://scan.esh27.com' + p, { ...o, headers: { 'X-Admin-Key': ADM, 'Content-Type': 'application/json', ...(o.headers || {}) } }), env);
    const list = await (await adm('/api/public/list')).json();
    const id = list.frames[0].id;
    const ap = await (await adm('/api/public/review', { method: 'POST', body: JSON.stringify({ id, action: 'approve', confirmBlurred: true }) })).json();
    const inMain = await env.DB.prepare('SELECT COUNT(*) AS c FROM scan_frames WHERE id = ?1').bind(id).first();
    const rm = await (await adm('/api/public/review', { method: 'POST', body: JSON.stringify({ id, action: 'remove' }) })).json();
    const after = await env.DB.prepare('SELECT COUNT(*) AS c FROM scan_frames WHERE id = ?1').bind(id).first();
    const st = await env.DB.prepare('SELECT status FROM public_frames WHERE id = ?1').bind(id).first();
    ok(ap.ok && inMain.c === 1 && rm.ok && after.c === 0 && st.status === 'removed', 'צילום מאושר: הסרה מוחקת מ-scan_frames ומסמנת removed');
    const again = await adm('/api/public/review', { method: 'POST', body: JSON.stringify({ id, action: 'remove' }) });
    ok(again.status === 409, 'הסרה חוזרת → 409');
  }
}
console.log(`\n${pass} עברו, ${fail} נכשלו`);
process.exit(fail ? 1 : 0);
