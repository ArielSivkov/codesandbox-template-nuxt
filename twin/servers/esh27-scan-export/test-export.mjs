// בדיקת וורקר הייצוא בלי רשת: node twin/servers/esh27-scan-export/test-export.mjs
import w, { tokenFor, sessionOfToken } from './worker.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const KEY = 'k'.repeat(40), rows = [{ id: 's1:f1.jpg', session: 's1', name: 'f1.jpg', created_at: '2026-12-01T10:00:00Z', content_type: 'image/jpeg', byte_size: 3, lat: 31.8, lon: 34.65, heading_deg: 10, mode: 'walk', meta_json: '{}', image_blob: new Uint8Array([1, 2, 3]).buffer },
  { id: 's2:f1.jpg', session: 's2', name: 'f1.jpg', created_at: '2026-12-01T11:00:00Z', content_type: 'image/jpeg', byte_size: 2, image_blob: new Uint8Array([9, 9]).buffer }];
const DB = { prepare(sql) { let a = []; const st = { bind(...x) { a = x; return st; },
  async all() { if (/FROM hq_photos/.test(sql) && /GROUP BY/.test(sql)) return { results: [{ session: 'hq_a_1', n: 1 }] }; if (/FROM hq_photos/.test(sql)) return { results: a[0] === 'hq_a_1' ? [{ name: 'p1.jpg', byte_size: 5, w: 3200, h: 2400, nchunks: 2 }] : [] }; if (/GROUP BY session/.test(sql)) return { results: [...new Set(rows.map(r => r.session))].map(s => ({ session: s, n: rows.filter(r => r.session === s).length })) }; return { results: rows.filter(r => r.session === a[0]).map(({ image_blob, id, session, ...r }) => r) }; },
  async first() { if (/FROM scan_frame_chunks/.test(sql)) return a[0] === 's3:big.jpg' && a[1] < 2 ? { data: (a[1] === 0 ? new Uint8Array([5, 6]) : new Uint8Array([7])).buffer } : null; if (/FROM hq_photos/.test(sql)) return a[0] === 'hq_a_1' && a[1] === 'p1.jpg' ? { nchunks: 2, bytes: 5 } : null; if (/FROM hq_chunks/.test(sql)) return { data: a[2] === 0 ? new Uint8Array([7, 8, 9]).buffer : new Uint8Array([1, 2]).buffer }; return rows.find(r => r.id === a[0]) || null; } }; if (!/^SELECT/i.test(sql)) throw new Error('write attempted: ' + sql); return st; } };
const env = { EXPORT_KEY: KEY, DB }, get = (path, h = {}, method = 'GET') => w.fetch(new Request('https://x' + path, { method, headers: h }), env);
const now = Math.floor(Date.now() / 1000);
ok((await get('/health')).status === 200, 'health פתוח ולא חושף נתונים');
ok((await get('/sessions')).status === 401 && (await get('/frames?session=s1')).status === 401 && (await get('/frame?session=s1&name=f1.jpg')).status === 401, 'בלי מפתח: 401 על הכול');
ok((await get('/sessions', { 'X-Key': 'k'.repeat(39) + 'x' })).status === 401, 'מפתח שגוי באותו אורך: 401');
const s = await (await get('/sessions', { 'X-Key': KEY })).json(); ok(s.ok && s.sessions.length === 2, 'מפתח ראשי: רשימת סשנים');
const m = await (await get('/mint?session=s1&ttl=600', { 'X-Key': KEY })).json(); ok(m.ok && m.exp - now <= 601 && /^s1~\d+~[0-9a-f]{64}$/.test(m.token), 'הנפקת אסימון לסשן אחד');
const T = { 'X-Token': m.token };
const fr = await (await get('/frames?session=s1', T)).json(); ok(fr.ok && fr.n === 1 && !('image_blob' in fr.frames[0]), 'אסימון: רשימת פריימים של הסשן שלו (בלי התמונה עצמה)');
const img = await get('/frame?session=s1&name=f1.jpg', T); ok(img.status === 200 && new Uint8Array(await img.arrayBuffer()).join() === '1,2,3' && img.headers.get('Content-Type') === 'image/jpeg', 'אסימון: מוריד פריים');
ok((await get('/frames?session=s2', T)).status === 403 && (await get('/frame?session=s2&name=f1.jpg', T)).status === 403, 'אסימון של s1 לא קורא את s2');
ok((await get('/sessions', T)).status === 403 && (await get('/mint?session=s1', T)).status === 403, 'אסימון לא מנפיק אסימונים ולא רואה רשימת סשנים');
ok(await sessionOfToken(KEY, await tokenFor(KEY, 's1', now - 5), now) === null, 'אסימון שפג תוקפו נדחה');
ok(await sessionOfToken(KEY, (await tokenFor(KEY, 's1', now + 600)).replace('s1~', 's2~'), now) === null, 'אסימון שהסשן בו שונה ביד נדחה');
ok(await sessionOfToken('other'.repeat(8), m.token, now) === null, 'אסימון שנחתם בסוד אחר נדחה');
ok((await get('/frames?session=s1', {}, 'POST')).status === 405 && (await get('/frame?session=s1&name=..%2Fx', T)).status === 400, 'רק GET; שם קובץ חשוד נדחה');
ok((await w.fetch(new Request('https://x/sessions', { headers: { 'X-Key': 'short' } }), { EXPORT_KEY: 'short', DB })).status === 503, 'מפתח ראשי קצר מ-32 תווים: הוורקר מסרב לעבוד');
{ const mh = await (await get('/mint?session=hq_a_1', { 'X-Key': KEY })).json(), TH = { 'X-Token': mh.token };
  const fh = await (await get('/frames?session=hq_a_1', TH)).json(); ok(fh.ok && fh.n === 1 && fh.frames[0].w === 3200, 'סורק מהיר: רשימת תמונות של סשן hq_ עם מידות');
  const ih = await get('/frame?session=hq_a_1&name=p1.jpg', TH); ok(ih.status === 200 && new Uint8Array(await ih.arrayBuffer()).join() === '7,8,9,1,2', 'סורק מהיר: התמונה מורכבת מהחתיכות לפי הסדר');
  ok((await get('/frame?session=hq_a_1&name=nope.jpg', TH)).status === 404 && (await get('/frames?session=hq_a_1', T)).status === 403, 'סורק מהיר: תמונה שלא קיימת 404; אסימון של סשן אחר 403');
  const sl = await (await get('/sessions', { 'X-Key': KEY })).json(); ok(sl.hq && sl.hq.length === 1, 'רשימת הסשנים כוללת את סשני הסורק המהיר'); }
rows.push({ id: 's3:big.jpg', session: 's3', name: 'big.jpg', content_type: 'image/jpeg', byte_size: 3, image_blob: null });
{ const m3 = await (await get('/mint?session=s3', { 'X-Key': KEY })).json(); const r3 = await get('/frame?session=s3&name=big.jpg', { 'X-Token': m3.token });
  ok(r3.status === 200 && new Uint8Array(await r3.arrayBuffer()).join() === '5,6,7', 'סורק 3.2: צילום בחתיכות (image_blob ריק) מורכב לפי הסדר'); }
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
