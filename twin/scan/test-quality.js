// בדיקת דפדפן ל-v3.2.0 (מצלמה מדומה של Chrome): איכות צילום ושרשרת הנסיגה, רוחב/גובה ב-meta, פרופיל מרוחק
// (נמשך, מוחל, מוטבע בכל צילום, נדחה כשהוא פגום, הקשה אחת חזרה לברירת מחדל), רצף, צילום גדול מדי, ותור ששורד סגירה.
// מריצים: node twin/scan/test-quality.js            (הכול)
//          node twin/scan/test-quality.js --break    (שובר את הדף בכוונה ומוודא שכל שבירה נתפסת)
// מה שמכשיר אמיתי מקבל (זום, מיקוד, גודל סטילס) אי אפשר לדעת מכאן – ImageCapture ויכולות המצלמה כאן הם תחליף (stub).
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const HTML0 = fs.readFileSync(path.join(__dirname, 'scan_esh27_v3.html'), 'utf8');
const SW = fs.readFileSync(path.join(__dirname, 'scan_sw.js'), 'utf8');
const KEY = 'TESTKEY_quality_01';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// רוחב/גובה אמיתיים מתוך בייטים של JPEG (סמן SOF) – כדי לבדוק שה-meta אומר אמת
function jpegSize(buf) {
  if (!buf || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

// רץ בדף לפני הקוד שלו: תחליף ל-ImageCapture ו/או ליכולות המצלמה
function initScript(mode) {
  window.__photoCalls = []; window.__applyCalls = [];
  if (mode.ic === 'none') { try { delete window.ImageCapture; } catch (_) {} window.ImageCapture = undefined; }
  if (mode.ic === 'stub' || mode.ic === 'reject') {
    const IC = function (track) { this.track = track; };
    IC.prototype.getPhotoCapabilities = () => Promise.resolve({ imageWidth: { min: 640, max: 4000, step: 1 }, imageHeight: { min: 480, max: 3000, step: 1 } });
    IC.prototype.takePhoto = function (s) {
      window.__photoCalls.push(s || null);
      if (mode.ic === 'reject') return Promise.reject(new DOMException('camera busy', 'NotReadableError'));
      const small = document.createElement('canvas'); small.width = 500; small.height = 375;
      const sx = small.getContext('2d'), im = sx.createImageData(500, 375);
      for (let i = 0; i < im.data.length; i += 4) { im.data[i] = Math.random() * 255; im.data[i + 1] = Math.random() * 120; im.data[i + 2] = 200 + Math.random() * 55; im.data[i + 3] = 255; }
      sx.putImageData(im, 0, 0);
      const c = document.createElement('canvas'); c.width = (s && s.imageWidth) || 4000; c.height = (s && s.imageHeight) || 3000;
      const cx = c.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(small, 0, 0, c.width, c.height);
      return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.95));
    };
    window.ImageCapture = IC;
  }
  if (mode.caps) {
    const P = MediaStreamTrack.prototype, gc = P.getCapabilities, ac = P.applyConstraints, gs = P.getSettings, fake = {};
    P.getCapabilities = function () { const c = Object.assign({}, gc.call(this), { zoom: { min: 1, max: 4, step: 0.1 }, torch: true, exposureCompensation: { min: -2, max: 2, step: 0.1 }, iso: { min: 50, max: 800, step: 1 } }); delete c.focusMode; return c; };
    P.applyConstraints = function (c) {
      const adv = (c && c.advanced && c.advanced[0]) || {};
      if ('exposureCompensation' in adv) { window.__applyCalls.push({ rejected: adv }); return Promise.reject(new DOMException('not now', 'OverconstrainedError')); }
      const c2 = Object.assign({}, c); delete c2.advanced;
      return ac.call(this, c2).then(() => { window.__applyCalls.push({ ok: adv }); for (const k in fake) delete fake[k]; Object.assign(fake, adv); });
    };
    P.getSettings = function () { return Object.assign({}, gs.call(this), fake); };
  }
}

// סביבה אחת = הקשר דפדפן נקי (IndexedDB ו-localStorage משלו) + שרת מדומה
async function makeEnv(browser, HTML, opt = {}) {
  const ctx = await browser.newContext({ geolocation: { latitude: 31.7905, longitude: 34.6402, accuracy: 4 }, permissions: ['geolocation', 'camera'], viewport: { width: 380, height: 800 } });
  await ctx.addInitScript(initScript, { ic: opt.ic || 'real', caps: !!opt.caps });
  const E = { ctx, uploads: [], profileGets: [], foreign: [], online: true, profile: opt.profile || { ok: true, active: false, limits: { inlineMaxBytes: 1800000, maxFrameBytes: 24000000 } }, reject413Over: 0, chunkOver: 1800000, errors: [] };
  ctx.on('request', (rq) => { const u = rq.url(); if (!/^https:\/\/scan\.esh27\.com\//.test(u) && !/^(blob|data):/.test(u)) E.foreign.push(u); });
  await ctx.route('https://scan.esh27.com/**', async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML });
    if (u.pathname === '/sw.js') return route.fulfill({ status: 200, contentType: 'application/javascript', body: SW });
    if (u.pathname === '/api/profile') {
      E.profileGets.push({ key: req.headers()['x-key'] || '', method: req.method() });
      const body = typeof E.profile === 'string' ? E.profile : JSON.stringify(E.profile);
      return route.fulfill({ status: 200, contentType: 'application/json', body });
    }
    if (u.pathname === '/api/upload') {
      if (!E.online) return route.abort();
      const body = req.postDataBuffer() || Buffer.alloc(0);
      let meta = {};
      try { meta = JSON.parse(Buffer.from(req.headers()['x-meta'] || '', 'base64url').toString()); } catch (_) {}
      const rec = { session: u.searchParams.get('session'), name: u.searchParams.get('name'), bytes: body.length, size: jpegSize(body), meta, status: 200 };
      if (E.reject413Over && body.length > E.reject413Over) { rec.status = 413; E.uploads.push(rec); return route.fulfill({ status: 413, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'FRAME_TOO_LARGE', maxFrameBytes: E.reject413Over, keepInClientIdb: true }) }); }
      E.uploads.push(rec);
      const chunks = body.length > E.chunkOver ? Math.ceil(body.length / E.chunkOver) : 0;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, storage: chunks ? 'd1-chunked' : 'd1', chunks }) });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  E.open = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => E.errors.push(String(e)));
    await page.goto('https://scan.esh27.com/?k=' + KEY);
    await page.waitForFunction(() => { const v = document.getElementById('camVideo'); return v && v.videoWidth > 0; }, null, { timeout: 15000 });
    await sleep(900); // פרופיל + applyConstraints
    return page;
  };
  E.ok = () => E.uploads.filter((x) => x.status === 200);
  E.waitUploads = async (n, ms = 20000) => { const t = Date.now(); while (E.ok().length < n && Date.now() - t < ms) await sleep(150); return E.ok().length >= n; };
  E.shot = async (page) => { const n = E.ok().length; await page.$eval('#manualShotBtn', (b) => b.click()); await E.waitUploads(n + 1); return E.ok()[n]; };
  return E;
}
const truthful = (u) => !!u && !!u.size && u.meta.imageWidth === u.size.w && u.meta.imageHeight === u.size.h && u.meta.capture && u.meta.capture.w === u.size.w && u.meta.capture.h === u.size.h && u.meta.capture.bytes === u.bytes;

const SCENARIOS = {
  // A. ברירת מחדל, דפדפן כמו שהוא: מה שנרשם ב-meta זהה למה שבאמת עלה
  async basic(browser, HTML, check) {
    const E = await makeEnv(browser, HTML), page = await E.open();
    const u = await E.shot(page);
    const c = (u && u.meta.capture) || {};
    check(truthful(u), 'ברירת מחדל: רוחב/גובה/בייטים ב-meta זהים לקובץ שעלה (' + (u && u.size ? u.size.w + '×' + u.size.h + ', ' + u.bytes + ' בייט' : 'אין צילום') + ')');
    check(['photo', 'video'].includes(c.path) && c.requested === 'photo' && c.q === 0.92 && typeof c.latencyMs === 'number', 'נרשמו מסלול הצילום (' + c.path + (c.fallback ? ', ' + c.fallback : '') + '), האיכות 0.92 וזמן הלכידה');
    check(c.track && c.track.width > 0 && c.track.height > 0 && c.track.frameRate > 0 && !('deviceId' in c.track) && !('groupId' in c.track), 'הגדרות המצלמה נרשמו (' + (c.track ? c.track.width + '×' + c.track.height + ' @' + c.track.frameRate : '-') + ') בלי מזהי מכשיר');
    check(u && u.meta.profile && u.meta.profile.id === 'builtin-3.2.0' && u.meta.profile.version === 0 && u.meta.profile.source === 'builtin', 'בלי פרופיל מרוחק: הצילום מוטבע builtin-3.2.0 גרסה 0');
    check(E.profileGets.length >= 1 && E.profileGets.every((g) => g.key === KEY && g.method === 'GET'), 'הפרופיל נמשך ב-GET עם מפתח ההעלאה');
    check((await page.textContent('#profilePill')).includes('ברירת מחדל'), 'המסך מראה: ' + (await page.textContent('#profilePill')).trim());
    check(E.foreign.length === 0, 'שום בקשה לא יצאה מחוץ ל-scan.esh27.com' + (E.foreign.length ? ': ' + E.foreign[0] : ''));
    check(E.errors.length === 0, 'אין שגיאות JS' + (E.errors.length ? ': ' + E.errors.join(' | ') : ''));
    await E.ctx.close();
  },
  // B. שרשרת הנסיגה: סטילס → זרם וידאו → כמו 3.1.1
  async chain(browser, HTML, check) {
    let E = await makeEnv(browser, HTML, { ic: 'stub' }), page = await E.open();
    let u = await E.shot(page);
    const calls = await page.evaluate(() => window.__photoCalls);
    check(truthful(u) && u.meta.capture.path === 'photo' && u.size.w === 4000 && u.size.h === 3000 && !u.meta.capture.fallback, 'ImageCapture זמין → סטילס 4000×3000 (הגדול שהמכשיר מדווח), meta אמיתי');
    check(calls.length === 1 && calls[0] && calls[0].imageWidth === 4000 && calls[0].imageHeight === 3000 && u.meta.capture.photoSettings.imageWidth === 4000, 'takePhoto נקרא עם הגודל המרבי מ-getPhotoCapabilities');
    check(u.bytes > 600000 && /MB|KB/.test(await page.textContent('#captureInfoText')), 'הצילום גדול בהרבה מ-184KB של היום (' + u.bytes + ' בייט), והמסך מציג מה צולם');
    await page.$eval('#qualityModeBtn', (b) => b.click()); await sleep(400);
    u = await E.shot(page);
    check(truthful(u) && u.meta.capture.path === 'legacy' && u.meta.capture.q === 0.85 && Math.max(u.size.w, u.size.h) <= 1920 && u.meta.profile.localOverride === 'legacy', 'כפתור "כמו 3.1.1" → ההתנהגות הישנה (עד 1920, 0.85), מסומן ב-meta');
    await E.ctx.close();

    E = await makeEnv(browser, HTML, { ic: 'reject' }); page = await E.open();
    const got = [];
    for (let i = 0; i < 4; i++) got.push(await E.shot(page));
    check(got.every(truthful) && got.every((x) => x.meta.capture.path === 'video'), 'takePhoto נכשל → כל 4 הצילומים עלו בכל זאת, מזרם הווידאו');
    check(/^photo-error:NotReadableError/.test(got[0].meta.capture.fallback) && got[3].meta.capture.fallback === 'photo-disabled', 'סיבת הנסיגה נרשמת: ' + got[0].meta.capture.fallback + ' → אחרי 3 כשלים ' + got[3].meta.capture.fallback);
    check((await page.evaluate(() => window.__photoCalls.length)) === 3, 'אחרי 3 כשלים מפסיקים לנסות סטילס');
    await E.ctx.close();

    E = await makeEnv(browser, HTML, { ic: 'none' }); page = await E.open();
    u = await E.shot(page);
    check(truthful(u) && u.meta.capture.path === 'video' && u.meta.capture.fallback === 'no-imagecapture' && u.meta.capture.q === 0.92 && u.size.w === u.meta.capture.track.width, 'בלי ImageCapture (כמו ב-Safari/Firefox) → פריים מלא מהזרם באיכות 0.92');
    check(E.errors.length === 0, 'אין שגיאות JS' + (E.errors.length ? ': ' + E.errors.join(' | ') : ''));
    await E.ctx.close();
  },
  // C. פרופיל מרוחק: נמשך, מוחל, מדווח לכל אילוץ, מוטבע, ואפשר לחזור לברירת מחדל בהקשה
  async profile(browser, HTML, check) {
    const prof = { ok: true, active: true, version: 7, id: 'exp-test', updatedAt: '2026-12-01T20:00:00.000Z', limits: { inlineMaxBytes: 1800000, maxFrameBytes: 24000000 },
      profile: { id: 'exp-test', capture: { path: 'video', jpegQuality: 0.8 }, trigger: { type: 'time', ms: 1000 }, camera: { focusMode: 'manual', exposureCompensation: 1, iso: 3200, zoom: 2, torch: true } } };
    const E = await makeEnv(browser, HTML, { caps: true, profile: prof }), page = await E.open();
    check(/exp-test · v7/.test(await page.textContent('#profilePill')), 'הפרופיל הפעיל מוצג תמיד: ' + (await page.textContent('#profilePill')).trim());
    let u = await E.shot(page);
    const p = (u && u.meta.profile) || {}, cons = p.constraints || {};
    check(p.id === 'exp-test' && p.version === 7 && p.source === 'server', 'כל צילום מוטבע בפרופיל: ' + p.id + ' גרסה ' + p.version);
    check(cons.zoom === 'applied' && cons.torch === 'applied' && cons.focusMode === 'unsupported' && cons.exposureCompensation === 'rejected' && cons.iso === 'out-of-range', 'דיווח לכל אילוץ: ' + JSON.stringify(cons));
    check(u.meta.capture.track.zoom === 2 && u.meta.capture.track.torch === true, 'הגדרות המצלמה בפועל נרשמות בצילום (zoom 2, torch)');
    const calls = await page.evaluate(() => window.__applyCalls);
    const lastOk = calls.filter((c) => c.ok).pop();
    check(lastOk && lastOk.ok.zoom === 2 && lastOk.ok.torch === true && !('exposureCompensation' in lastOk.ok) && !('focusMode' in lastOk.ok), 'האילוצים שהתקבלו מוחלים יחד; מה שנדחה או לא נתמך לא נשלח שוב');
    check(truthful(u) && u.meta.capture.path === 'video' && u.meta.capture.q === 0.8, 'מסלול ואיכות לפי הפרופיל (video, 0.8)');
    check(/הופעל/.test(await page.textContent('#profileInfoText')) && /לא נתמך/.test(await page.textContent('#profileInfoText')), 'המסך מפרט מה המצלמה קיבלה ומה לא');
    const n0 = E.ok().length;
    await page.$eval('#mainStartBtn', (b) => b.click());
    await E.waitUploads(n0 + 3, 15000);
    const timed = E.ok().slice(n0).filter((x) => x.meta.reason === 'profile-time-1000ms');
    check(timed.length >= 3 && timed.every((x) => x.meta.profile.version === 7), 'טריגר "כל 1000ms" מהפרופיל מצלם (' + timed.length + ' צילומים)');
    check((await page.textContent('#spacingPill')).includes('כל 1 ש׳'), 'המסך מראה את הטריגר: ' + (await page.textContent('#spacingPill')).trim());
    await page.$eval('#mainStartBtn', (b) => b.click()); await sleep(1500);
    await page.$eval('#profilePill', (b) => b.click()); await sleep(600);
    check((await page.textContent('#profilePill')).includes('ברירת מחדל'), 'הקשה אחת על הפרופיל → ' + (await page.textContent('#profilePill')).trim());
    u = await E.shot(page);
    check(u.meta.profile.id === 'builtin-3.2.0' && u.meta.profile.version === 0 && u.meta.capture.q !== 0.8 && Object.keys(u.meta.profile.constraints).length === 0, 'אחרי ההקשה הצילום הבא בברירת המחדל (בלי האילוצים של הפרופיל)');
    await page.$eval('#profilePill', (b) => b.click()); await sleep(600);
    u = await E.shot(page);
    check(u.meta.profile.id === 'exp-test' && u.meta.profile.version === 7, 'הקשה נוספת מחזירה את הפרופיל המרוחק');
    check(E.foreign.length === 0 && E.errors.length === 0, 'אין בקשות החוצה ואין שגיאות JS' + (E.errors.length ? ': ' + E.errors.join(' | ') : ''));
    await E.ctx.close();
  },
  // D. פרופיל פגום / עוין → ברירת מחדל, ונאמר על המסך
  async hostile(browser, HTML, check) {
    const lim = { inlineMaxBytes: 1800000, maxFrameBytes: 24000000 };
    const cases = [
      ['ערך מחוץ לטווח', { ok: true, active: true, version: 3, limits: lim, profile: { id: 'bad', capture: { jpegQuality: 5 } } }],
      ['מספר גרסה לא תקין', { ok: true, active: true, version: 'DROP TABLE', limits: lim, profile: { id: 'x', capture: { jpegQuality: 0.9 } } }],
      ['לא JSON', '<html>login</html>'],
      ['טריגר שמציף', { ok: true, active: true, version: 4, limits: lim, profile: { id: 'flood', trigger: { type: 'burst', burstSeconds: 3, burstFps: 10, burstEveryMs: 3000 } } }]
    ];
    for (const [name, body] of cases) {
      const E = await makeEnv(browser, HTML, { profile: body }), page = await E.open();
      const pill = (await page.textContent('#profilePill')).trim(), log = await page.textContent('#logBox');
      const u = await E.shot(page);
      check(/⚠️/.test(pill) && /ברירת מחדל/.test(pill) && /לא תקין/.test(log) && u.meta.profile.id === 'builtin-3.2.0' && u.meta.capture.q === 0.92, 'פרופיל פגום (' + name + ') → ברירת מחדל + הודעה על המסך (' + pill + ')');
      check(E.errors.length === 0, 'אין שגיאות JS (' + name + ')' + (E.errors.length ? ': ' + E.errors.join(' | ') : ''));
      await E.ctx.close();
    }
    const E = await makeEnv(browser, HTML, { profile: { ok: true, active: true, version: 5, limits: lim, profile: { id: 'mixed', uploadUrl: 'https://evil.example/steal', capture: { jpegQuality: 0.7, endpoint: 'https://evil.example' }, script: 'alert(1)' } } }), page = await E.open();
    const u = await E.shot(page);
    check(u.meta.profile.id === 'mixed' && u.meta.capture.q === 0.7 && E.foreign.length === 0 && !/evil/.test(JSON.stringify(u.meta)) && !/evil/.test(await page.content()), 'שדות זרים (כתובת, סקריפט) נזרקים: השדה התקין פועל, שום דבר לא נשלח ל-evil.example');
    await E.ctx.close();
  },
  // E. רצף ("וידאו" של פריימים): K פריימים בקצב קבוע, כל אחד צילום רגיל עם מזהה ומספר
  async burst(browser, HTML, check) {
    const prof = { ok: true, active: true, version: 9, limits: { inlineMaxBytes: 1800000, maxFrameBytes: 24000000 }, profile: { id: 'burst-test', trigger: { type: 'burst', burstSeconds: 1, burstFps: 5, burstEveryMs: 4000 } } };
    const E = await makeEnv(browser, HTML, { ic: 'stub', profile: prof }), page = await E.open();
    check((await page.textContent('#spacingPill')).includes('רצף 5'), 'המסך מראה רצף: ' + (await page.textContent('#spacingPill')).trim());
    await page.$eval('#mainStartBtn', (b) => b.click());
    await E.waitUploads(10, 25000);
    await page.$eval('#mainStartBtn', (b) => b.click());
    await sleep(1500);
    const b = E.ok().filter((x) => x.meta.burst);
    const ids = [...new Set(b.map((x) => x.meta.burst.id))];
    const first = b.filter((x) => x.meta.burst.id === ids[0]).sort((x, y) => x.meta.burst.index - y.meta.burst.index);
    check(ids.length >= 2 && first.length === 5 && first.map((x) => x.meta.burst.index).join('') === '01234' && first.every((x) => x.meta.burst.of === 5 && x.meta.burst.fps === 5), 'רצף ראשון: 5 פריימים עם index 0–4, ורצף שני עם מזהה אחר (' + ids.join(', ') + ')');
    check(b.every((x) => truthful(x) && x.meta.reason === 'burst' && x.meta.capture.path === 'video' && x.meta.capture.fallback === 'burst' && x.meta.profile.version === 9), 'כל פריים ברצף הוא צילום רגיל מהזרם (לא קובץ וידאו), עם meta מלא');
    check(new Set(b.map((x) => x.name)).size === b.length, 'לכל פריים ברצף שם קובץ משלו – אין דריסה');
    const n = E.ok().length; await sleep(4500);
    check(E.ok().length === n, 'אחרי "עצור" אין עוד רצפים');
    check(E.errors.length === 0, 'אין שגיאות JS' + (E.errors.length ? ': ' + E.errors.join(' | ') : ''));
    await E.ctx.close();
  },
  // F. צילום גדול מדי: הקטנה מבוקרת, אף פעם לא נזרק, והמשתמש רואה מה נעשה
  async oversize(browser, HTML, check) {
    let E = await makeEnv(browser, HTML, { ic: 'stub', profile: { ok: true, active: true, version: 2, limits: { inlineMaxBytes: 400000, maxFrameBytes: 24000000 }, profile: { id: 'one-row', capture: { oversize: 'reencode' } } } });
    let page = await E.open();
    let u = await E.shot(page);
    const re = (u && u.meta.capture.reencode) || {};
    check(truthful(u) && u.bytes <= 400000 && re.why === 'd1-row-limit' && re.fromBytes > 400000 && re.fromW === 4000 && re.limit === 400000 && re.steps >= 1, 'oversize=reencode: הוקטן מ-' + re.fromBytes + ' ל-' + (u && u.bytes) + ' בייט (גבול 400,000), ונרשם ב-meta');
    check(/הוקטן/.test(await page.textContent('#logBox')), 'המשתמש רואה ביומן שהצילום הוקטן');
    await E.ctx.close();

    E = await makeEnv(browser, HTML, { ic: 'stub' }); E.reject413Over = 600000; page = await E.open();
    await page.$eval('#manualShotBtn', (b) => b.click());
    await E.waitUploads(1, 30000);
    u = E.ok()[0];
    const rejected = E.uploads.filter((x) => x.status === 413);
    check(rejected.length === 1 && u && u.name === rejected[0].name && truthful(u) && u.bytes <= 600000 && u.meta.capture.reencode.why === 'server-413', 'השרת החזיר 413 → אותו צילום הוקטן (' + (rejected[0] ? rejected[0].bytes : '?') + ' → ' + (u && u.bytes) + ' בייט) ועלה; לא נזרק');
    await sleep(800);
    check(/תור נקי/.test(await page.textContent('#queueBadge')) && /גדול מדי/.test(await page.textContent('#logBox')), 'התור התרוקן והמשתמש רואה מה קרה (' + (await page.textContent('#queueBadge')).trim() + ')');
    check(E.errors.length === 0, 'אין שגיאות JS' + (E.errors.length ? ': ' + E.errors.join(' | ') : ''));
    await E.ctx.close();
  },
  // G. התור (IndexedDB) שורד סגירת הדף גם עם צילומים של מגה-בייטים
  async queue(browser, HTML, check) {
    const E = await makeEnv(browser, HTML, { ic: 'stub' }); E.online = false; E.chunkOver = 1000000; // השרת המדומה מחלק לחתיכות מעל 1MB
    let page = await E.open();
    const idb = (pg) => pg.evaluate(() => new Promise((res) => { const r = indexedDB.open('esh27_scan_queue_v3', 1); r.onsuccess = () => { const q = r.result.transaction('frames').objectStore('frames').getAll(); q.onsuccess = () => { r.result.close(); res(q.result.map((x) => ({ id: x.id, session: x.session, len: (x.dataUrl || '').length, w: x.meta && x.meta.imageWidth }))); }; }; }));
    for (let i = 0; i < 3; i++) { await page.$eval('#manualShotBtn', (b) => b.click()); await sleep(1300); }
    const saved = await idb(page);
    check(saved.length === 3 && saved.every((x) => x.len > 800000 && x.w === 4000), 'בלי רשת: 3 צילומי סטילס מלאים שמורים ב-IndexedDB (' + saved.map((x) => Math.round(x.len / 1024) + 'KB').join(', ') + ')');
    check(/3 /.test(await page.textContent('#drawerQueueStat')) && E.ok().length === 0, 'המסך מראה 3 ממתינים, כלום לא עלה');
    const session = saved[0] && saved[0].session;
    await page.close(); E.online = true;
    page = await E.open();
    await E.waitUploads(3, 30000); await sleep(800);
    const up = E.ok();
    check(up.length === 3 && up.every((x) => truthful(x) && x.size.w === 4000 && x.session === session), 'אחרי סגירה ופתיחה: 3/3 עלו שלמים (4000×3000) תחת הסשן שבו צולמו');
    check((await idb(page)).length === 0, 'הזיכרון בטלפון התרוקן אחרי ההעלאה');
    check(up.every((x) => x.bytes > 1000000) && /נשמר ב-2 חתיכות/.test(await page.textContent('#logBox')), 'כשהשרת שומר בחתיכות, היומן אומר זאת ("נשמר ב-2 חתיכות")');
    check(E.errors.length === 0, 'אין שגיאות JS' + (E.errors.length ? ': ' + E.errors.join(' | ') : ''));
    await E.ctx.close();
  }
};

// שבירות מכוונות: [שם, אילו תרחישים חייבים להיכשל, שינוי בקוד הדף]
const BREAKS = [
  ['רוחב/גובה לא נרשמים ב-meta', 'basic', (s) => s.replace('    meta.imageWidth = w;\n    meta.imageHeight = h;\n', '')],
  ['גודל הקובץ ב-meta שגוי', 'basic', (s) => s.replace('q: q, bytes: bytes, srcW: info.srcW', 'q: q, bytes: bytes + 1, srcW: info.srcW')],
  ['הפרופיל נמשך בלי מפתח', 'basic', (s) => s.replace("    if (AUTH_KEY) headers['X-Key'] = AUTH_KEY;\n    var before = profileStamp();", '    var before = profileStamp();')],
  ['מזהה מכשיר נשלח ב-meta', 'basic', (s) => s.replace("var TRACK_KEYS = ['width',", "var TRACK_KEYS = ['deviceId', 'width',")],
  ['סטילס שנכשל לא נופל לזרם (הצילום אובד)', 'chain', (s) => s.replace("      grabStreamInto(job, 'video'); // הצילום לא הולך לאיבוד\n", '')],
  ['מתעלמים מגודל הסטילס המרבי', 'chain', (s) => s.replace('var s = Math.min(1, maxEdge / Math.max(c.imageWidth.max, c.imageHeight.max));', 'var s = 0.5;')],
  ['הפרופיל לא מוטבע בצילום', 'profile', (s) => s.replace('profile: { id: eff.id, version: eff.version, source: eff.source, constraints: cons },', "profile: { id: 'x', version: 0, source: 'builtin', constraints: cons },")],
  ['כל אילוץ מדווח "הופעל"', 'profile', (s) => s.replace("catch (_) { delete accepted[k]; status[k] = 'rejected'; }", "catch (_) { status[k] = 'applied'; }")],
  ['איכות ה-JPEG מהפרופיל לא מוחלת', 'profile', (s) => s.replace('q: old ? (job.qDepth >= 6 ? 0.78 : 0.85) : job.eff.capture.jpegQuality });', 'q: old ? (job.qDepth >= 6 ? 0.78 : 0.85) : 0.92 });')],
  ['"חזרה לברירת מחדל" לא עובדת', 'profile', (s) => s.replace('    var useRemote = !!PROF.remote && !PROF.off;\n    var src = useRemote', '    var useRemote = !!PROF.remote;\n    var src = useRemote')],
  ['טריגר הזמן מהפרופיל לא מצלם', 'profile', (s) => s.replace("if (now - (S.lastShotAtMs || 0) >= t.ms) captureFrame('profile-time-' + t.ms + 'ms');", '')],
  ['הדף לא בודק את הפרופיל', 'hostile', (s) => s.replace('    var chk = sanitizeProfile(j.profile);\n    var ver = j.version;', '    var chk = { ok: true, profile: j.profile, errors: [] };\n    var ver = j.version;')],
  ['פרופיל פגום בלי הודעה על המסך', 'hostile', (s) => s.replace("        addLog('⚠️ ' + PROF.error + ' — מצלם בברירת המחדל של הסורק', 'err');", '').replace("pill.textContent = (PROF.error ? '⚠️ ' : '🎛️ ')", "pill.textContent = ('🎛️ ')")],
  ['מספר הפריים ברצף תקוע', 'burst', (s) => s.replace('burst: { id: id, index: i, of: n, fps: t.burstFps }', 'burst: { id: id, index: 0, of: n, fps: t.burstFps }')],
  ['הרצף ממשיך אחרי "עצור"', 'burst', (s) => s.replace("      if (!S.running) { stopBurst(); return; }\n      captureFrame('burst'", "      captureFrame('burst'").replace("if (!S.running || (S.room && S.room.active)) return;\n    var t = effectiveProfile().trigger, now", 'var t = effectiveProfile().trigger, now')],
  ['בלי הקטנה לגבול (reencode)', 'oversize', (s) => s.replace('    if (bytes > limit) {\n      var r = shrinkCanvasToLimit(captureCanvas, q, limit);', '    if (false) {\n      var r = shrinkCanvasToLimit(captureCanvas, q, limit);')],
  ['413 מטופל כשגיאת שרת רגילה (נתקע בתור)', 'oversize', (s) => s.replace('      if (res.status === 413) {\n', '      if (false) {\n')],
  ['הצילום לא נשמר ב-IndexedDB', 'queue', (s) => s.replace("        tx.objectStore('frames').put(item);\n        tx.oncomplete = function () {\n          if (memQueue.get(item.id) === item)", "        tx.oncomplete = function () {\n          if (memQueue.get(item.id) === item)")],
  ['צילום משוחזר עולה בלי התמונה (תקציר בלבד)', 'queue', (s) => s.replace('    if (cur && cur.dataUrl) return Promise.resolve(cur);\n    return new Promise(function (resolve) {\n      if (!idbDb) { resolve(null); return; }', '    return Promise.resolve(cur || null);\n    return new Promise(function (resolve) {\n      if (!idbDb) { resolve(null); return; }')]
];

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  let exit = 0;
  if (process.argv.includes('--break')) {
    const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
    for (const [name, scen, mut] of BREAKS) {
      if (only && scen !== only) continue;
      const broken = mut(HTML0);
      if (broken === HTML0) { console.log('❌ השבירה לא שינתה את הקוד: ' + name); exit = 1; continue; }
      const failed = [];
      try { await SCENARIOS[scen](browser, broken, (ok, m) => { if (!ok) failed.push(m); }); } catch (e) { failed.push('חריגה: ' + String(e.message || e).slice(0, 80)); }
      console.log((failed.length ? '✅ נתפס: ' : '❌ לא נתפס: ') + name + ' [' + scen + ']' + (failed.length ? ' → ' + failed[0].slice(0, 80) : ''));
      if (!failed.length) exit = 1;
    }
  } else {
    let fail = 0;
    const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
    for (const name of Object.keys(SCENARIOS)) {
      if (only && name !== only) continue;
      console.log('— ' + name + ' —');
      try { await SCENARIOS[name](browser, HTML0, (ok, m) => { console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) fail++; }); }
      catch (e) { console.log('❌ חריגה בתרחיש ' + name + ': ' + (e.stack || e)); fail++; }
    }
    console.log(fail ? '❌ נכשלו ' + fail : 'הכול עבר');
    exit = fail ? 1 : 0;
  }
  await browser.close();
  process.exit(exit);
})().catch((e) => { console.error(e); process.exit(1); });
