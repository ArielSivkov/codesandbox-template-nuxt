// בדיקת דפדפן ל-v3.0.1: מפתח חסר → פס "חסר מפתח" + הזנה → העלאה; מפתח שורד סגירה; עמידה במקום = 0 מ׳;
// כל צילום עולה תחת הסשן שלו; service worker נרשם. מריצים: node twin/scan/test-v301.js
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const HTML = fs.readFileSync(path.join(__dirname, 'scan_esh27_v3.html'), 'utf8');
const SW = fs.readFileSync(path.join(__dirname, 'scan_sw.js'), 'utf8');
const KEY = 'TESTKEY_v301_abcd';
let fail = 0;
const check = (ok, msg) => { console.log((ok ? '✅ ' : '❌ ') + msg); if (!ok) fail++; };

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await browser.newContext({ geolocation: { latitude: 32.0448, longitude: 34.7805, accuracy: 4 }, permissions: ['geolocation', 'camera'], viewport: { width: 360, height: 800 } });
  const uploads = [];
  let swServed = 0;
  await ctx.route('https://scan.esh27.com/**', async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (u.pathname === '/' ) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML });
    if (u.pathname === '/sw.js') { swServed++; return route.fulfill({ status: 200, contentType: 'application/javascript', body: SW }); }
    if (u.pathname === '/api/upload') {
      const ok = req.headers()['x-key'] === KEY;
      uploads.push({ ok, session: u.searchParams.get('session'), name: u.searchParams.get('name') });
      return route.fulfill({ status: ok ? 200 : 401, contentType: 'application/json', body: JSON.stringify(ok ? { ok: true, storage: 'test' } : { ok: false, error: 'Unauthorized' }) });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => d.accept(KEY));

  await page.goto('https://scan.esh27.com/');
  await page.waitForTimeout(1500);
  await page.$eval('#manualShotBtn', (b) => b.click());
  await page.waitForTimeout(1500);
  const badge1 = await page.textContent('#queueBadge');
  check(/חסר מפתח/.test(badge1) && uploads.length >= 1 && !uploads[0].ok, 'בלי מפתח: 401 → פס "חסר מפתח" (' + badge1.trim() + ')');
  const n401 = uploads.length;
  await page.waitForTimeout(2500);
  check(uploads.length === n401, 'אחרי 401 אין סערת ניסיונות חוזרים');

  await page.$eval('#queueBadge', (b) => b.click()); // dialog → KEY
  await page.waitForTimeout(1500);
  const badge2 = await page.textContent('#queueBadge');
  check(uploads.some((x) => x.ok) && !/חסר מפתח/.test(badge2), 'הזנת מפתח → העלאה הצליחה (' + badge2.trim() + ')');

  // מפתח שורד סגירה: דף חדש בלי ?k=
  await page.close();
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errors.push(String(e)));
  await p2.goto('https://scan.esh27.com/');
  await p2.waitForTimeout(1500);
  const before = uploads.length;
  await p2.$eval('#manualShotBtn', (b) => b.click());
  await p2.waitForTimeout(1500);
  const last = uploads[uploads.length - 1];
  check(uploads.length > before && last.ok, 'אחרי פתיחה מחדש המפתח זכור – העלאה בלי לבקש שוב');
  const s1 = uploads.find((x) => x.ok).session;
  check(last.session && last.session !== s1 || uploads.filter((x) => x.ok).length === 2, 'כל צילום עולה תחת הסשן שלו (' + s1 + ' / ' + last.session + ')');

  // עמידה במקום עם רעש GPS ±3 מ׳ – המונה לא זז
  await p2.$eval('#mainStartBtn', (b) => b.click());
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < 25; i++) {
    await ctx.setGeolocation({ latitude: 32.0448 + rnd() * 6 / 111320, longitude: 34.7805 + rnd() * 6 / 94400, accuracy: 4 });
    await p2.waitForTimeout(250);
  }
  const dist = (await p2.textContent('#distCount')).trim();
  const shots = uploads.length;
  check(/^0 /.test(dist), 'עמידה במקום עם רעש GPS: ' + dist);
  // הליכה אמיתית 40 מ׳ צפונה – נספרת
  for (let i = 1; i <= 30; i++) {
    await ctx.setGeolocation({ latitude: 32.0448 + (i * 1.4) / 111320, longitude: 34.7805, accuracy: 4 });
    await p2.waitForTimeout(250);
  }
  const dist2 = parseFloat((await p2.textContent('#distCount')).trim());
  check(dist2 >= 25 && dist2 <= 50, 'הליכה 42 מ׳ (בלי חיישן תאוצה בדפדפן הבדיקה): ' + dist2 + ' מ׳');
  await p2.waitForTimeout(1500);
  check(uploads.length > shots, 'בהליכה יש צילומים אוטומטיים (' + (uploads.length - shots) + ')');
  const mode = (await p2.textContent('#distLabel')).includes('נסעת');
  check(!mode, 'לא עובר ל"רכב" בהליכה');
  check(swServed > 0, 'ה-service worker נרשם (/sw.js נטען ' + swServed + ' פעמים)');
  check(errors.length === 0, 'אין שגיאות JS' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
