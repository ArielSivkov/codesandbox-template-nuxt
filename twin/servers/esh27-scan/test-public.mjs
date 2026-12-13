// בדיקות העלאה ציבורית: node twin/servers/esh27-scan/test-public.mjs
import fs from 'node:fs';
import { makeD1, bytes } from '../../scan/test-d1-shim.mjs';
let fail = 0; const check = (ok, m) => { console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) fail++; };
let seq = 0;
async function load() {
  const src = fs.readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
  return import('data:text/javascript;base64,' + Buffer.from(src + '\n//' + (++seq)).toString('base64'));
}
const jpeg = (n, seed = 1) => { const b = bytes(n, seed); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xe0; return b; };
const webp = (n) => { const b = bytes(n, 3); b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]); return b; };
const ADMIN = 'ADMIN_test_key_0123456789_abcdef';
const IP = '203.0.113.77';
const metaB64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

// 1. magic bytes
{
  const m = await load();
  check(m.sniffImage(jpeg(100)) === 'image/jpeg', 'magic: JPEG מזוהה');
  check(m.sniffImage(webp(100)) === 'image/webp', 'magic: WebP מזוהה');
  const png = bytes(100); png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  check(m.sniffImage(png) === null, 'magic: PNG נדחה');
  check(m.sniffImage(new TextEncoder().encode('<html>script</html>')) === null, 'magic: HTML נדחה');
  check(m.sniffImage(new Uint8Array(4)) === null, 'magic: קצר מדי נדחה');
  const riffWav = bytes(100); riffWav.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
  check(m.sniffImage(riffWav) === null, 'magic: RIFF שאינו WebP נדחה');
}
// 2. rate limit (פונקציה ישירה, זמן מדומה)
{
  const m = await load(); const { DB, raw } = makeD1();
  const t = new Date('2026-12-12T10:05:00Z');
  let okN = 0; for (let i = 0; i < m.PUBLIC_PER_HOUR; i++) if ((await m.checkRate(DB, 'h1', t)).ok) okN++;
  check(okN === 60, 'rate: 60 בשעה עוברים');
  const r61 = await m.checkRate(DB, 'h1', t);
  check(!r61.ok && r61.scope === 'hour' && r61.retryAfterSec > 0 && r61.retryAfterSec <= 3600, 'rate: 61 בשעה נחסם עם Retry-After');
  check((await m.checkRate(DB, 'h2', t)).ok, 'rate: hash אחר לא מושפע');
  check((await m.checkRate(DB, 'h1', new Date('2026-12-12T11:05:00Z'))).ok, 'rate: שעה הבאה מתאפסת');
  let day = 0, last; for (let h = 12; h < 24 && day < 400; h++) { const tt = new Date(`2026-12-12T${h}:00:00Z`); for (let i = 0; i < 60; i++) { last = await m.checkRate(DB, 'h1', tt); if (last.ok) day++; } }
  check(!last.ok && last.scope === 'day', 'rate: תקרה יומית 300 נאכפת (' + (day + 61) + ' עברו ביום)');
  check(raw.prepare("SELECT n FROM public_rate WHERE k LIKE 'd:h1:%'").get().n <= 300, 'rate: המונה היומי ≤ 300');
}
// 3. ניתוב הסגר + אדמין
const KEY = 'SCANKEY_abcdef123456';
const mkEnv = (extra = {}) => { const d = makeD1(); return { d, env: { SCAN_KEY: KEY, PROFILE_ADMIN_KEY: ADMIN, DB: d.DB, ...extra } }; };
const req = (w, env, p, o = {}) => w.default.fetch(new Request('https://scan.esh27.com' + p, o), env);
const AGE_META = () => metaB64({ public: { age: '18+', consent: true } });
const up = (body, h = {}) => ({ method: 'POST', body, headers: { 'CF-Connecting-IP': IP, 'Content-Type': 'image/jpeg', 'X-Meta': AGE_META(), ...h } });
{
  const w = await load();
  // כבוי כברירת מחדל
  let { d, env } = mkEnv();
  let r = await req(w, env, '/api/upload?session=s&name=a.jpg', up(jpeg(5000)));
  check(r.status === 401, 'בלי PUBLIC_UPLOADS: אנונימי → 401');
  // פעיל
  ({ d, env } = mkEnv({ PUBLIC_UPLOADS: '1' }));
  r = await req(w, env, '/api/upload?session=s&name=a.jpg', up(jpeg(5000), { 'X-Meta': metaB64({ gps: { lat: 31.8, lon: 34.65 }, headingDeg: 90, uploader: 'ariel', public: { needsBlur: 1, consent: '2026-12-12', age: '18+' } }) }));
  let j = await r.json();
  check(r.status === 200 && j.pending === true && j.storage === 'public-quarantine', 'אנונימי → הסגר');
  const pf = d.raw.prepare('SELECT * FROM public_frames').all();
  check(pf.length === 1 && pf[0].status === 'pending' && pf[0].needs_blur === 1 && pf[0].session.startsWith('pub-'), 'שורה ב-public_frames, pending + needs_blur');
  check(JSON.parse(pf[0].meta_json).uploader === 'public', 'uploader נכפה ל-public (הטלפון לא יכול לטעון "ariel")');
  check(d.raw.prepare('SELECT count(*) c FROM scan_frames').get().c === 0, 'scan_frames נשאר ריק');
  const dump = JSON.stringify(['public_frames', 'public_rate', 'scan_frames'].map((t) => d.raw.prepare('SELECT * FROM ' + t).all().map((x) => Object.values(x).map((v) => (v instanceof Uint8Array ? '' : String(v))))));
  check(!dump.includes(IP), 'IP גולמי לא נשמר בשום טבלה');
  check(pf[0].ip_hash && pf[0].ip_hash.length === 32, 'נשמר hash בלבד');
  // סוגי קבצים וגודל
  r = await req(w, env, '/api/upload?session=s&name=b.jpg', up(new TextEncoder().encode('<script>alert(1)</script>0000')));
  check(r.status === 415, 'לא-תמונה → 415');
  r = await req(w, env, '/api/upload?session=s&name=c.jpg', up(webp(4000), { 'Content-Type': 'image/webp' }));
  check(r.status === 200, 'WebP מתקבל');
  r = await req(w, env, '/api/upload?session=s&name=big.jpg', up(jpeg(3000001)));
  check(r.status === 413 && (await r.json()).maxFrameBytes === 3000000, '>3MB → 413');
  // מפתח שגוי = 401 גם כשהציבורי פתוח
  r = await req(w, env, '/api/upload?session=s&name=d.jpg', up(jpeg(5000), { 'X-Key': 'WRONGKEY_abcdef123456' }));
  check(r.status === 401, 'מפתח שגוי → 401 (לא נופל לאנונימי)');
  // מפתח תקין → ישר ל-scan_frames
  r = await req(w, env, '/api/upload?session=k&name=e.jpg', up(jpeg(5000), { 'X-Key': KEY }));
  j = await r.json();
  check(r.status === 200 && j.storage === 'd1' && d.raw.prepare('SELECT count(*) c FROM scan_frames').get().c === 1, 'מפתח תקין → scan_frames ישירות');
  check(d.raw.prepare('SELECT count(*) c FROM public_frames').get().c === 2, 'העלאת מפתח לא נכנסה להסגר');
  // תקרת קצב דרך ה-API (ה-IP כבר צרך 3 מהן)
  let n429 = 0; for (let i = 0; i < 70; i++) { r = await req(w, env, `/api/upload?session=s&name=r${i}.jpg`, up(jpeg(2000, i + 5))); if (r.status === 429) { n429++; if (n429 === 1) check(r.headers.get('Retry-After') > 0, '429 עם Retry-After'); } }
  check(n429 >= 12, 'API: אחרי 60 בשעה מקבלים 429 (' + n429 + ')');
  // אדמין
  r = await req(w, env, '/api/public/list'); check(r.status === 403, 'list בלי מפתח → 403');
  r = await req(w, env, '/api/public/list', { headers: { 'X-Key': KEY } }); check(r.status === 403, 'list עם מפתח העלאה → 403 (דרוש מפתח מנהל)');
  const A = { 'X-Admin-Key': ADMIN };
  r = await req(w, env, '/api/public/list?status=pending', { headers: A }); j = await r.json();
  check(r.status === 200 && j.frames.length >= 2, 'list עם מנהל → ' + j.frames.length + ' ממתינים');
  const id = pf[0].id;
  r = await req(w, env, '/api/public/review', { method: 'POST', headers: A, body: JSON.stringify({ id, action: 'approve' }) });
  check(r.status === 409 && (await r.json()).code === 'NEEDS_BLUR', 'אישור בלי confirmBlurred → 409');
  r = await req(w, env, '/api/public/frame?id=' + encodeURIComponent(id), { headers: A }); check(r.status === 200 && (await r.arrayBuffer()).byteLength === 5000, 'צפייה בתמונה בהסגר (מנהל)');
  r = await req(w, env, '/api/public/review', { method: 'POST', headers: A, body: JSON.stringify({ id, action: 'approve', confirmBlurred: true }) });
  check(r.status === 200, 'אישור עם confirmBlurred');
  r = await req(w, env, `/api/frame?session=${pf[0].session}&name=a.jpg`, { headers: A });
  check(r.status === 200 && (await r.arrayBuffer()).byteLength === 5000, 'אחרי אישור התמונה נקראת מ-scan_frames');
  const id2 = d.raw.prepare("SELECT id FROM public_frames WHERE name='c.jpg'").get().id;
  r = await req(w, env, '/api/public/review', { method: 'POST', headers: A, body: JSON.stringify({ id: id2, action: 'reject' }) });
  check(r.status === 200 && d.raw.prepare('SELECT image_blob FROM public_frames WHERE id=?').get(id2).image_blob === null, 'דחייה מוחקת את התמונה');
  r = await req(w, env, '/api/public/review', { method: 'POST', headers: A, body: JSON.stringify({ id: id2, action: 'approve', confirmBlurred: true }) });
  check(r.status === 409, 'אי אפשר לאשר אחרי דחייה');
  // תמונה בחתיכות (2.5MB)
  const w2 = await load(); // מופע טרי: דגלי ensureTables הם ברמת המודול
  ({ d, env } = mkEnv({ PUBLIC_UPLOADS: '1' }));
  const big = jpeg(2500000, 9);
  r = await req(w2, env, '/api/upload?session=c&name=big.jpg', up(big, { 'CF-Connecting-IP': '198.51.100.9' }));
  check(r.status === 200 && (await r.json()).chunks === 2, 'תמונה 2.5MB נשמרת בחתיכות בהסגר');
  const pid = d.raw.prepare('SELECT id, session FROM public_frames').get();
  check(d.raw.prepare("SELECT count(*) c FROM scan_frame_chunks WHERE frame_id LIKE 'pub:%'").get().c === 2, 'החתיכות עם קידומת pub:');
  r = await req(w2, env, '/api/public/review', { method: 'POST', headers: A, body: JSON.stringify({ id: pid.id, action: 'approve', confirmBlurred: true }) });
  r = await req(w2, env, `/api/frame?session=${pid.session}&name=big.jpg`, { headers: A });
  const got = new Uint8Array(await r.arrayBuffer());
  check(r.status === 200 && got.byteLength === big.byteLength && got[100] === big[100] && got[2400000] === big[2400000], 'תמונה בחתיכות אחרי אישור נקראת שלמה');
}
// 4. מיגרציה אידמפוטנטית
{
  const { raw } = makeD1();
  const sql = fs.readFileSync(new URL('./migrations/0001_public_uploads.sql', import.meta.url), 'utf8');
  try { raw.exec(sql); raw.exec(sql); check(raw.prepare("SELECT count(*) c FROM sqlite_master WHERE name IN ('public_frames','public_rate','public_frames_status')").get().c === 3, 'מיגרציה רצה פעמיים בלי שגיאה'); }
  catch (e) { check(false, 'מיגרציה: ' + e.message); }
}
// 5. הוורקר הקיים (v3) לא נשבר: ללא PUBLIC_UPLOADS כל ההתנהגות כמו קודם
{
  const w = await load(); const { env } = mkEnv();
  let r = await req(w, env, '/api/health'); const h = await r.json(); check(h.ok && h.publicUploads === false, 'health: publicUploads כבוי');
  r = await req(w, env, '/api/profile'); check(r.status === 401, 'profile בלי מפתח → 401 כשהציבורי כבוי');
}
process.exit(fail ? 1 : 0);
