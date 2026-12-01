// בדיקת הוורקר v3: דף, /sw.js, בריאות, 401 בלי מפתח, העלאה ל-D1 עם מפתח. מריצים: node twin/scan/test-worker-v3.mjs
import fs from 'node:fs';
const src = fs.readFileSync(new URL('./worker_v3.js', import.meta.url), 'utf8');
const w = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default;
let fail = 0; const check = (ok, m) => { console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) fail++; };
const rows = [];
const DB = { prepare: (sql) => ({ run: async () => {}, bind: (...a) => ({ run: async () => { if (/INSERT/.test(sql)) rows.push(a); } }) }) };
const env = { __TEST_HTML: '<html>scan</html>', __TEST_SW: '/*sw*/', SCAN_KEY: 'K12345678', DB };
const R = (p, o = {}) => w.fetch(new Request('https://scan.esh27.com' + p, o), env);
let r = await R('/'); check(r.status === 200 && (await r.text()).includes('scan'), 'דף הבית');
check(/worker-src 'self'/.test(r.headers.get('content-security-policy')), 'CSP מתיר service worker');
r = await R('/sw.js'); check(r.status === 200 && /javascript/.test(r.headers.get('content-type')) && r.headers.get('service-worker-allowed') === '/', '/sw.js מוגש כ-JS');
r = await R('/api/health'); const h = await r.json(); check(h.ok && h.sw && h.version.startsWith('3.0.2'), 'בריאות ' + h.version);
r = await R('/api/upload?session=s1&name=a.jpg', { method: 'POST', body: 'x' }); check(r.status === 401, 'בלי מפתח → 401');
r = await R('/api/upload?session=s1&name=a.jpg', { method: 'POST', body: 'xyz', headers: { 'X-Key': 'K12345678', 'Content-Type': 'image/jpeg' } });
const j = await r.json(); check(r.status === 200 && j.storage === 'd1' && rows.length === 1 && rows[0][0] === 's1:a.jpg', 'עם מפתח → נשמר ב-D1');
process.exit(fail ? 1 : 0);
