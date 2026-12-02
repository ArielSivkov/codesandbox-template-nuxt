// בדיקת אחסון צילומים גדולים (v3.2.0): חתיכות ב-D1, הרכבה מחדש זהה בייט-בייט, גבול גודל, כשל באמצע, /api/frame למנהל בלבד.
// מריצים: node twin/scan/test-worker-chunks.mjs            (כל הבדיקות)
//          node twin/scan/test-worker-chunks.mjs --break    (שובר את הוורקר בכוונה ומוודא שהבדיקות תופסות כל שבירה)
import { makeD1, loadWorker, sha, bytes, D1_LIMIT } from './test-d1-shim.mjs';
const KEY = 'K12345678', ADMIN = 'ADMIN_secret_0123456789abcdef';
const metaHdr = (m) => Buffer.from(JSON.stringify(m)).toString('base64url');

async function suite(mutate, quiet) {
  const failed = [];
  const check = (ok, m) => { if (!quiet) console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) failed.push(m); };
  const w = await loadWorker(mutate), d1 = makeD1();
  const env = { __TEST_HTML: '<html>scan</html>', __TEST_SW: '/*sw*/', SCAN_KEY: KEY, PROFILE_ADMIN_KEY: ADMIN, DB: d1.DB };
  const R = (p, o = {}) => w.fetch(new Request('https://scan.esh27.com' + p, o), env);
  const up = (name, body, meta = { gps: { lat: 31.8, lon: 34.65 }, headingDeg: 12 }) => R('/api/upload?session=s1&name=' + name, { method: 'POST', body, headers: { 'X-Key': KEY, 'Content-Type': 'image/jpeg', 'X-Meta': metaHdr(meta) } });
  const get = (name, h = { 'X-Admin-Key': ADMIN }) => R('/api/frame?session=s1&name=' + name, { headers: h });
  const frameRow = (name) => d1.raw.prepare('SELECT byte_size, meta_json, image_blob, lat FROM scan_frames WHERE id = ?').get('s1:' + name);
  const chunkRows = (name) => d1.raw.prepare('SELECT idx, length(data) AS n FROM scan_frame_chunks WHERE frame_id = ? ORDER BY idx').all('s1:' + name);
  const same = async (res, u8) => { const b = new Uint8Array(await res.arrayBuffer()); return b.byteLength === u8.byteLength && (await sha(b)) === (await sha(u8)); };

  // 1. בדיוק על הסף: שורה אחת כמו תמיד
  const small = bytes(1800000, 11);
  let r = await up('small.jpg', small), j = await r.json();
  let row = frameRow('small.jpg');
  check(r.status === 200 && j.storage === 'd1' && j.chunks === 0 && row && row.image_blob && row.image_blob.byteLength === 1800000 && chunkRows('small.jpg').length === 0, '1,800,000 בייט → שורה אחת ב-scan_frames, בלי חתיכות');
  check(await same(await get('small.jpg'), small), 'צילום קטן חוזר זהה בייט-בייט');

  // 2. בייט אחד מעל הסף: חתיכות
  const edge = bytes(1800001, 12);
  r = await up('edge.jpg', edge); j = await r.json(); row = frameRow('edge.jpg');
  const es = row ? JSON.parse(row.meta_json).storage : null;
  check(r.status === 200 && j.storage === 'd1-chunked' && j.chunks === 2 && row.image_blob === null && row.byte_size === 1800001 && es && es.chunked && es.chunks === 2, '1,800,001 בייט → 2 חתיכות, image_blob ריק, meta.storage מתעד');
  check(await same(await get('edge.jpg'), edge), 'צילום של 2 חתיכות מורכב מחדש זהה בייט-בייט');
  check(row.lat === 31.8, 'גם לצילום בחתיכות נשמרים lat/lon בעמודות');

  // 3. צילום "מלא" 5 MB
  const big = bytes(5000123, 13);
  r = await up('big.jpg', big); j = await r.json();
  const ch = chunkRows('big.jpg');
  check(j.chunks === 3 && ch.length === 3 && ch.every((c) => c.n <= 1800000) && ch.reduce((a, c) => a + c.n, 0) === 5000123, '5,000,123 בייט → 3 חתיכות (' + ch.map((c) => c.n).join(' + ') + ')');
  check(d1.st.maxBound <= D1_LIMIT, 'שום ערך שנכתב ל-D1 לא עבר 2,000,000 בייט (הגדול: ' + d1.st.maxBound + ')');
  check(await same(await get('big.jpg'), big), 'צילום 5 MB מורכב מחדש זהה בייט-בייט (SHA-256)');

  // 4. העלאה חוזרת באותו שם: קטנה יותר, ואז שורה אחת – בלי חתיכות יתומות
  const mid = bytes(2500000, 14);
  await up('big.jpg', mid);
  check(chunkRows('big.jpg').length === 2 && (await same(await get('big.jpg'), mid)), 'העלאה חוזרת קטנה יותר: החתיכה השלישית הישנה נמחקה והתוכן החדש שלם');
  const tiny = bytes(1234, 15);
  await up('big.jpg', tiny, { storage: { chunked: true, chunks: 99 } });
  row = frameRow('big.jpg');
  check(chunkRows('big.jpg').length === 0 && row.image_blob.byteLength === 1234 && !JSON.parse(row.meta_json).storage, 'אותו שם כצילום קטן: 0 חתיכות, וטענת storage מזויפת מהטלפון נמחקה');

  // 5. מעל הגבול: 413, כלום לא נכתב
  const before = d1.raw.prepare('SELECT count(*) AS n FROM scan_frames').get().n;
  r = await up('huge.jpg', new Uint8Array(24000001)); j = await r.json();
  check(r.status === 413 && j.code === 'FRAME_TOO_LARGE' && j.maxFrameBytes === 24000000 && j.keepInClientIdb === true && d1.raw.prepare('SELECT count(*) AS n FROM scan_frames').get().n === before && chunkRows('huge.jpg').length === 0, '24,000,001 בייט → 413 FRAME_TOO_LARGE, שום שורה לא נכתבה');

  // 6. הגדול ביותר המותר, בוורקר "קר": נשאר בתוך 50 שאילתות לקריאה (תוכנית חינמית)
  const w2 = await loadWorker(mutate), d2 = makeD1();
  const maxU8 = bytes(24000000, 16);
  r = await w2.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=max.jpg', { method: 'POST', body: maxU8, headers: { 'X-Key': KEY } }), { SCAN_KEY: KEY, DB: d2.DB });
  j = await r.json();
  check(r.status === 200 && j.chunks === 14 && d2.st.queries <= 50, '24,000,000 בייט → 14 חתיכות ב-' + d2.st.queries + ' שאילתות (גבול חינמי: 50 לקריאה)');

  // 7. D1 נופל באמצע: 503 עם סיבה, שום צילום חלקי לא נראה, ניסיון חוזר מצליח
  const part = bytes(4000000, 17);
  let nIns = 0;
  d1.st.failWhen = (sql) => /INSERT OR REPLACE INTO scan_frame_chunks/.test(sql) && ++nIns === 2;
  r = await up('flaky.jpg', part); j = await r.json();
  check(r.status === 503 && j.code === 'D1_WRITE_FAILED' && /simulated/.test(j.d1Error || '') && j.keepInClientIdb === true, 'כשל D1 בחתיכה השנייה → 503 D1_WRITE_FAILED עם הסיבה (לא נבלע בשקט)');
  check(!frameRow('flaky.jpg') && (await get('flaky.jpg')).status === 404, 'אחרי כשל באמצע אין שורת scan_frames – צילום חלקי לא נראה לקוראים');
  d1.st.failWhen = null;
  r = await up('flaky.jpg', part);
  check(r.status === 200 && (await same(await get('flaky.jpg'), part)), 'ניסיון חוזר אחרי הכשל → נשמר ומורכב זהה בייט-בייט');

  // 8. /api/frame: מנהל בלבד, וחתיכה חסרה מתגלה
  check((await get('big.jpg', {})).status === 403 && (await get('big.jpg', { 'X-Key': KEY })).status === 403 && (await get('big.jpg', { 'X-Admin-Key': KEY })).status === 403, '/api/frame בלי סוד מנהל / עם מפתח העלאה → 403');
  d1.raw.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ? AND idx = 1').run('s1:flaky.jpg');
  r = await get('flaky.jpg');
  check(r.status === 500 && (await r.json()).code === 'FRAME_INCOMPLETE', 'חתיכה חסרה → 500 FRAME_INCOMPLETE (לא מוחזר קובץ קטוע)');
  return failed;
}

// שבירות מכוונות: כל אחת חייבת להפיל לפחות בדיקה אחת
const BREAKS = [
  ['סף החתיכות מעל גבול D1 (CHUNK_BYTES = 2,100,000)', (s) => s.replace('const CHUNK_BYTES = 1800000;', 'const CHUNK_BYTES = 2100000;')],
  ['סף השורה היחידה מעל גבול D1 (INLINE_MAX_BYTES = 6,000,000)', (s) => s.replace('const INLINE_MAX_BYTES = 1800000;', 'const INLINE_MAX_BYTES = 6000000;')],
  ['חתיכות לא ממוינות בהרכבה (בלי ORDER BY idx)', (s) => s.replace('WHERE frame_id = ?1 ORDER BY idx', 'WHERE frame_id = ?1 ORDER BY idx DESC')],
  ['חתיכות ישנות לא נמחקות', (s) => s.replace("await db.prepare('DELETE FROM scan_frame_chunks WHERE frame_id = ?1 AND idx >= ?2').bind(id, n).run();", '')],
  ['בלי גבול גודל (MAX_FRAME_BYTES ענק)', (s) => s.replace('const MAX_FRAME_BYTES = 24000000;', 'const MAX_FRAME_BYTES = 99000000;')],
  ['שגיאת D1 נבלעת בשקט', (s) => s.replace("code: d1Error ? 'D1_WRITE_FAILED' : 'NO_STORAGE_BINDING', d1Error,", "code: 'NO_STORAGE_BINDING',")],
  ['/api/frame פתוח למפתח העלאה', (s) => s.replace("return eqConst(req.headers.get('X-Admin-Key') || '', admin) ? 'ok' : 'denied';", "return (eqConst(req.headers.get('X-Admin-Key') || '', admin) || uploadKeys.some((k) => eqConst(req.headers.get('X-Key') || '', k))) ? 'ok' : 'denied';")],
  ['קובץ קטוע מוחזר בלי בדיקת שלמות', (s) => s.replace('complete: bytes.byteLength === row.byte_size', 'complete: true')],
  ['טענת storage מהטלפון נשמרת', (s) => s.replace('delete meta.storage;\n', '')],
  ['שורת scan_frames נכתבת לפני החתיכות', (s) => s.replace('for (let i = 0; i < n; i++) {\nawait db.prepare(\'INSERT OR REPLACE INTO scan_frame_chunks', "await db.prepare('INSERT OR REPLACE INTO scan_frames (id, session, name, byte_size) VALUES (?1,?2,?3,?4)').bind(id, f.session, f.name, u8.byteLength).run();\nfor (let i = 0; i < n; i++) {\nawait db.prepare('INSERT OR REPLACE INTO scan_frame_chunks")]
];
if (process.argv.includes('--break')) {
  let bad = 0;
  for (const [name, mut] of BREAKS) {
    let failed;
    try { failed = await suite(mut, true); } catch (e) { failed = ['חריגה: ' + String(e.message).slice(0, 80)]; }
    console.log((failed.length ? '✅ נתפס: ' : '❌ לא נתפס: ') + name + (failed.length ? ' → ' + failed[0].slice(0, 70) : ''));
    if (!failed.length) bad++;
  }
  process.exit(bad ? 1 : 0);
} else {
  const failed = await suite(null, false);
  console.log(failed.length ? '❌ נכשלו ' + failed.length : 'הכול עבר');
  process.exit(failed.length ? 1 : 0);
}
