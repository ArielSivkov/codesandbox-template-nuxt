// בדיקת "סריקת מקום" (v3.1.0): פרופיל מהקישור, 360° ממלא 24 ריבועים, קירות, שלט/קנה מידה, ותיוג room בכל צילום.
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const HTML = fs.readFileSync(path.join(__dirname, 'scan_esh27_v3.html'), 'utf8');
let fail = 0; const check = (ok, m) => { console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) fail++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 380, height: 800 }, geolocation: { latitude: 31.78, longitude: 34.62, accuracy: 5 }, permissions: ['geolocation', 'camera'] });
  const metas = [];
  await ctx.route('https://scan.esh27.com/**', r => { const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: HTML });
    if (u.pathname === '/api/upload') { const m = r.request().headers()['x-meta']; metas.push(JSON.parse(Buffer.from(m, 'base64url').toString())); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    return r.fulfill({ status: 204, body: '' }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('https://scan.esh27.com/?k=TESTKEY_room1&p=site'); await p.waitForTimeout(1200);
  check(!/p=site/.test(p.url()), 'הפרופיל נקרא מהקישור והקישור נוקה');
  check((await p.textContent('#roomStartBtn')).includes('אתר בנייה'), 'כפתור: ' + (await p.textContent('#roomStartBtn')).trim());
  await p.$eval('#roomStartBtn', b => b.click()); await p.waitForTimeout(300);
  check(await p.$eval('#roomPanel', e => e.classList.contains('on')), 'פאנל הסריקה נפתח');
  for (let a = 0; a <= 1100; a += 3.7) { await p.evaluate(al => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: al % 360, beta: 90, gamma: 0, absolute: true })), a); await p.waitForTimeout(140); if (a > 360 && (await p.textContent('#roomTitle')).includes('2/3')) break; }
  await p.waitForTimeout(500);
  const green = await p.$$eval('#roomRing i.ok', l => l.length);
  console.log('ring', await p.$$eval('#roomRing i', l => l.map(e => e.classList.contains('ok') ? 1 : 0).join('')));
  const title = await p.textContent('#roomTitle');
  check(green === 24 || title.includes('2/3'), '360°: ' + green + '/24 ריבועים, ועבר לשלב: ' + title.trim());
  for (const beta of [60, 90, 120]) { for (let i = 0; i < 6; i++) { await p.evaluate(bt => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 10, beta: bt, gamma: 0, absolute: true })), beta); await p.waitForTimeout(250); } }
  const bands = await p.textContent('#roomBands');
  check(/[1-9]\/8/.test(bands), 'קירות: ' + bands.replace(/\s+/g, ' ').trim());
  await p.$eval('#roomNextBtn', b => b.click()); await p.waitForTimeout(200);
  check((await p.textContent('#roomShotBtn')).includes('שלט'), 'שלב 3 באתר בנייה: ' + (await p.textContent('#roomShotBtn')).trim());
  await p.$eval('#roomShotBtn', b => b.click()); await p.waitForTimeout(400);
  await p.$eval('#roomEndBtn', b => b.click()); await p.waitForTimeout(2500);
  const room = metas.filter(m => m.room);
  check(room.length >= 26 && room.every(m => m.room.kind === 'site' && /^site_/.test(m.room.id)), 'כל צילומי הסריקה מתויגים room.kind=site (' + room.length + ' הועלו)');
  check(room.some(m => m.reason === 'room-permit-sign'), 'צילום שלט ההיתר מתויג room-permit-sign');
  check(room.some(m => /^room-360-/.test(m.reason)) && room.some(m => /^room-wall-/.test(m.reason)), 'יש צילומי 360 וצילומי קירות');
  check(!(await p.$eval('#roomPanel', e => e.classList.contains('on'))), 'הפאנל נסגר בסיום');
  await p.goto('https://scan.esh27.com/'); await p.waitForTimeout(700);
  check((await p.textContent('#roomStartBtn')).includes('אתר בנייה'), 'הפרופיל נשמר בטלפון אחרי פתיחה מחדש');
  // בחירה מתוך מסך סוג הסריקה: מפעל → הכפתור הגדול מתחיל את הסריקה המודרכת
  await p.$eval('#modeChip', b => b.click()); await p.waitForTimeout(200);
  check(await p.$eval('#modeSheet', e => e.classList.contains('on')), 'מסך "מה סורקים?" נפתח עם ' + (await p.$$eval('#modeGrid button', l => l.length)) + ' אפשרויות');
  await p.$eval('#modeGrid button[data-m="factory"]', b => b.click()); await p.waitForTimeout(200);
  await p.$eval('#mainStartBtn', b => b.click()); await p.waitForTimeout(400);
  check((await p.textContent('#roomTitle')).includes('מפעל') && (await p.textContent('#mainStartBtn')).trim() === 'סיום', 'מפעל: הכפתור הגדול פתח סריקה מודרכת (' + (await p.textContent('#roomTitle')).trim() + ')');
  await p.$eval('#mainStartBtn', b => b.click()); await p.waitForTimeout(300);
  await p.$eval('#modeChip', b => b.click()); await p.$eval('#modeGrid button[data-m="road"]', b => b.click()); await p.waitForTimeout(200);
  check((await p.textContent('#motionLockBtn')).includes('נהיגה') || (await p.textContent('#motionLockBtn')).includes('רכב'), 'דרך: מצב תנועה ננעל לרכב (' + (await p.textContent('#motionLockBtn')).trim() + ')');
  await p.$eval('#modeChip', b => b.click()); await p.$eval('#modeGrid button[data-m="scooter"]', b => b.click()); await p.waitForTimeout(200);
  check((await p.textContent('#modeChip')).includes('קורקינט') && (await p.textContent('#motionLockBtn')).includes('הליכה'), 'קורקינט: נעול על הליכה, לא קופץ לרכב (' + (await p.textContent('#motionLockBtn')).trim() + ')');
  check((await p.$$eval('#modeGrid button', l => l.length)) === 8, '8 סוגי סריקה במסך');
  check(errs.length === 0, 'אין שגיאות JS' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
