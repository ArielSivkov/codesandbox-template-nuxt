// מצב השוואה למציאות בעולם החי, בדפדפן (מצלמה, GPS ומצפן מדומים): node integration/tools/test-compare-world.js [url]
// ① נפתח מתפריט המצבים; שני החצאים חיים (וידאו מתקדם, העולם מצויר לחצי התחתון), ה-HUD מוסתר, שורת האמת מוצגת בפעם הראשונה
// ② כיוון העולם עוקב אחרי המצפן (סיבוב 90°, עלרוד 20°) והמיקום אחרי ה-GPS (תזוזה של 10 מ')
// ③ צילום אוטומטי (ראשון / ≥15° / ≥2 מ') וצילום ידני שומרים זוג JPEG + מטא־דאטה נכונה; טבעת הכיוונים מתעדכנת; ה-zip נקרא בפייתון
// ④ יציאה עוצרת את המצלמה ומחזירה את העולם בדיוק (גודל הקנבס, שדה ראייה, מצב, לא מושהה); הזוגות נשארים במכשיר; מחיקה מוחקת
// ⑤ שום דבר לא נשלח לרשת בזמן המצב; אין שגיאות JS.
// שבירות מכוונות שנתפסות (נבדקו ידנית 01.12.2026, ראו LOG.md): סימן הכיוון במצלמת העולם הפוך · camStop לא עוצר את המסלול · היציאה לא מחזירה את גודל הקנבס
//   · הצילום לא ממתין לפריים (תמונת עולם ריקה) · הטבעת לא מתעדכנת אחרי צילום.
// לא בודקים מהירות – רינדור תוכנה איטי.
'use strict';
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ITM = require('../world/js/itm.js'), POSE = require('../world/js/comparepose.js');
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?nat=0';
  const exe = fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {};
  const b = await chromium.launch(Object.assign({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, exe));
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const T = { E: 164751 + 40, N: 634164 }, real = ITM.sampleToItm(T.E, T.N), g = ITM.itmToWgs84(real.E, real.N);   // 40 מ' מזרחה מנקודת הפתיחה, במסגרת הדגימה
  const mLat = 1 / 110900, mLon = 1 / (111320 * Math.cos(g.lat * Math.PI / 180)), conv = POSE.gridConvergence(ITM.wgs84ToItm, g.lat, g.lon);
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, geolocation: { latitude: g.lat, longitude: g.lon, accuracy: 4 }, permissions: ['geolocation', 'camera'] });
  const p = await ctx.newPage(); const errs = [], posts = []; let inMode = false;
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL_CONNECTION_FAILED|ERR_CONNECTION|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  p.on('request', r => { if (inMode && (r.method() !== 'GET' || !/^(http:\/\/localhost|blob:|data:)/.test(r.url()))) posts.push({ m: r.method(), u: r.url().slice(0, 80), n: (r.postData() || '').length }); });
  p.on('dialog', d => d.accept());
  // GPS מדומה: רעד של עד מטר סביב היעד; north = היסט צפונה במטרים (משתנה באמצע הבדיקה)
  let stop = false, north = 0;
  const feeder = (async () => { for (let i = 0; !stop; i++) { await ctx.setGeolocation({ latitude: g.lat + (north + ((i % 3) - 1) * 0.5) * mLat, longitude: g.lon + ((i % 2) - 0.5) * 0.6 * mLon, accuracy: 4 }).catch(() => {}); await new Promise(r => setTimeout(r, 400)); } })();
  const sleep = ms => p.waitForTimeout(ms), st = () => p.evaluate(() => YZCompare.state());
  const until = async (fn, arg, ms) => { try { await p.waitForFunction(fn, arg, { timeout: ms || 60000, polling: 200 }); return true; } catch (e) { return false; } };
  const camDir = () => p.evaluate(() => { const d = YZW.world.camera.getWorldDirection(new THREE.Vector3()), c = YZW.world.camera; return { h: ((Math.atan2(d.x, -d.z) * 180 / Math.PI) + 360) % 360, pitch: Math.asin(d.y) * 180 / Math.PI, x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov, aspect: c.aspect }; });
  const snap = () => p.evaluate(() => { const cv = YZW.world.renderer.domElement, c = YZW.world.camera, r = cv.getBoundingClientRect(); return { w: cv.width, h: cv.height, pr: YZW.world.renderer.getPixelRatio(), css: cv.style.cssText, rect: [r.left, r.top, r.width, r.height].map(Math.round).join(), fov: c.fov, aspect: +c.aspect.toFixed(4), near: c.near, order: c.rotation.order, mode: YZW.mode(), paused: YZW.paused, cls: document.body.className, top: getComputedStyle(document.getElementById('top')).display }; });
  const aDiff = (a, c) => Math.abs(POSE.angDiff(a, c));

  await p.goto(base + '&auto&gps=1', { timeout: 120000 }); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && window.YZCompare, null, { timeout: 180000 });
  await until(() => YZW.plugins().some(x => x.id === 'compare' && x.state === 'on'), null, 30000); await sleep(2500);
  const before = await snap(), started = await p.evaluate(() => ({ plug: YZW.plugins().find(x => x.id === 'compare'), on: YZCompare.on, hasUI: !!document.getElementById('yzCmp') }));
  ok(started.plug && started.plug.state === 'on' && !started.on && !started.hasUI && before.mode === 'walk', `כבוי כברירת מחדל: התוסף רשום, המצב סגור, אין ממשק (מצב ${before.mode})`);
  // מצפן מדומה: לאורך זקוף, כיוון 40° (α = 360 − כיוון)
  await p.evaluate(() => { window.__ori = { h: 40, beta: 90 }; window.__oriT = setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: (360 - __ori.h) % 360, beta: __ori.beta, gamma: 0, absolute: true })), 50); });

  // ① כניסה מהתפריט
  await p.evaluate(() => YZW.openSheet('modes')); await sleep(300);
  const btn = await p.$('#yzSheet [data-mode="compare"]:not([disabled])'); ok(!!btn, 'בתפריט המצבים יש כפתור "השוואה למציאות" זמין');
  inMode = true; if (btn) await btn.click(); else await p.evaluate(() => YZW.setMode('compare'));
  const live = await until(() => { const s = YZCompare.state(); return s.on && s.live && s.source === 'absolute' && s.gps && s.gps.source === 'gps'; }, null, 60000);
  let s = await st(); ok(live, `המצב נפתח: מצלמה חיה (${s.video && s.video.w}×${s.video && s.video.h}), מצפן ${s.source}, GPS ${s.gps && s.gps.source}${s.camErr ? ' · ' + s.camErr : ''}`);
  const lay = await p.evaluate(async () => { const r = e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(Math.round).join(); }, v = document.getElementById('yzCmpV'), cv = YZW.world.renderer.domElement, t0 = v.currentTime;
    await new Promise(r => setTimeout(r, 700)); const R = YZW.world.renderer, f0 = R.info.render.frame; await new Promise(r => { let n = 0; requestAnimationFrame(function t() { if (++n >= 4) r(); else requestAnimationFrame(t); }); });
    const vis = id => { const e = document.getElementById(id); return e ? getComputedStyle(e).display : 'none'; }, note = document.getElementById('yzCmpNote');
    return { v: r(v), cv: r(cv), cw: cv.width, ch: cv.height, pr: R.getPixelRatio(), dt: v.currentTime - t0, frames: R.info.render.frame - f0, hud: ['top', 'mm', 'hud', 'joy', 'acts', 'yzBadge', 'yzHUDp', 'yzSheet'].map(vis).join(), note: note ? note.textContent : '', acc: document.getElementById('yzCmpAcc').textContent, seam: r(document.getElementById('yzCmpSeam')), rd: document.getElementById('yzCmpH').textContent + ' ' + document.getElementById('yzCmpP').textContent, mode: YZW.mode(), paused: YZW.paused }; });
  ok(lay.v === '0,0,360,400' && lay.cv === '0,400,360,400' && lay.cw === Math.round(360 * lay.pr) && lay.ch === Math.round(400 * lay.pr), `חצי עליון = וידאו (${lay.v}), חצי תחתון = העולם (${lay.cv}), מאגר הציור ${lay.cw}×${lay.ch}`);
  ok(lay.dt > 0.2 && lay.frames >= 3 && lay.mode === 'compare' && !lay.paused, `שני החצאים חיים: הווידאו התקדם ${lay.dt.toFixed(2)} ש', העולם צויר ${lay.frames} פעמים ב-4 פריימים`);
  ok(/^(none,?)+$/.test(lay.hud), `שאר ה-HUD מוסתר (${lay.hud})`);
  ok(lay.seam === '0,399,360,2' && /\d+° ↕ [+−]\d+°/.test(lay.rd), `קו דק בין החצאים (${lay.seam}) וקריאת כיוון/עלרוד "${lay.rd}"`);
  ok(/לא יתיישרו בדיוק/.test(lay.note) && /רק במכשיר/.test(lay.note), `שורת האמת בפעם הראשונה: "${lay.note.replace('הבנתי', '').trim()}"`);
  ok(/מיקום ±4 מ' לפי הטלפון/.test(lay.acc) && /המצפן לא מכויל\?/.test(lay.acc), `ערכי ה-± הנוכחיים: "${lay.acc}" (כרום לא מדווח דיוק מצפן)`);

  await p.click('#yzCmpNoteX'); ok(!(await p.$('#yzCmpNote')), '"הבנתי" סוגר את שורת האמת');
  // ② כיוון, עלרוד, מיקום
  await until(a => { const d = YZW.world.camera.getWorldDirection(new THREE.Vector3()); let h = Math.atan2(d.x, -d.z) * 180 / Math.PI - a; h = ((h % 360) + 540) % 360 - 180; return Math.abs(h) < 0.5; }, 40 + conv, 30000);
  const c40 = await camDir(); await p.evaluate(() => { __ori.h = 130; });
  await until(a => { const d = YZW.world.camera.getWorldDirection(new THREE.Vector3()); let h = Math.atan2(d.x, -d.z) * 180 / Math.PI - a; h = ((h % 360) + 540) % 360 - 180; return Math.abs(h) < 0.5; }, 130 + conv, 30000);
  const c130 = await camDir();
  ok(aDiff(c40.h, 40 + conv) < 1 && aDiff(c130.h, 130 + conv) < 1 && Math.abs(POSE.angDiff(c40.h, c130.h) - 90) < 1, `מצלמת העולם עוקבת אחרי המצפן: 40° → ${c40.h.toFixed(1)}°, 130° → ${c130.h.toFixed(1)}° (הפרש ${POSE.angDiff(c40.h, c130.h).toFixed(1)}°; כולל התכנסות רשת ${conv.toFixed(2)}°)`);
  await p.evaluate(() => { __ori.beta = 110; }); await until(() => Math.abs(Math.asin(YZW.world.camera.getWorldDirection(new THREE.Vector3()).y) * 180 / Math.PI - 20) < 0.7, null, 30000);
  const cUp = await camDir(); s = await st();
  ok(Math.abs(cUp.pitch - 20) < 1 && aDiff(cUp.h, 130 + conv) < 1, `הטיית הטלפון 20° למעלה → העולם מביט ${cUp.pitch.toFixed(1)}° למעלה, הכיוון נשאר ${cUp.h.toFixed(1)}°`);
  const geo = await p.evaluate(() => { const W = G27.W, c = YZW.world.camera.position, sp = YZCompare.state(); return { E: c.x + W.OX, N: W.OY - c.z, eye: c.y - Math.max(W.H(c.x, c.z), 0), fov: YZW.world.camera.fov, aspect: YZW.world.camera.aspect, vfov: sp.vfov, hfov: sp.hfov, src: sp.fovSrc, vid: sp.video }; });
  const expF = POSE.paneFov(geo.vid.w, geo.vid.h, 67, 360, 400);
  ok(Math.hypot(geo.E - T.E, geo.N - T.N) < 6 && Math.abs(geo.eye - 1.5) < 0.05, `נקודת המבט ${Math.hypot(geo.E - T.E, geo.N - T.N).toFixed(1)} מ' ממיקום ה-GPS המדומה, ${geo.eye.toFixed(2)} מ' מעל הקרקע`);
  ok(Math.abs(geo.fov - expF.v) < 0.01 && Math.abs(geo.aspect - 0.9) < 1e-6 && /משוער/.test(geo.src), `שדה ראייה: וידאו ${geo.vid.w}×${geo.vid.h}, צלע ארוכה 67° → אנכי ${geo.fov.toFixed(2)}° (חישוב: ${expF.v.toFixed(2)}°), מקור "${geo.src}"`);

  // ③ צילום: אוטומטי (ראשון + סיבוב של 90°), ידני, ותזוזה
  await until(() => YZCompare.state().count >= 2 && !YZCompare.state().busy, null, 30000);
  const autos = await p.evaluate(async () => { const out = []; for (let i = 1; i <= YZCompare.state().count; i++) { const r = await YZCompare.read(i); out.push({ id: i, reason: r.meta.reason, h: r.meta.heading.world }); } return out; });
  ok(autos.length >= 2 && autos[0].reason === 'first' && autos.some(a => a.reason === 'heading') && autos.every((a, i) => !i || aDiff(a.h, autos[i - 1].h) >= 14.9), `צילום אוטומטי: ${autos.map(a => a.reason + '@' + Math.round(a.h) + '°').join(', ')} (כל אחד ≥15° מהקודם)`);
  await p.evaluate(() => { __ori.beta = 110; }); await sleep(1200);
  const n0 = (await st()).count;
  const man = await p.evaluate(async () => { const m = await YZCompare.capture(); if (!m) return null; const r = await YZCompare.read(m.id);
    const info = async u8 => { const bm = await createImageBitmap(new Blob([u8], { type: 'image/jpeg' })), c = document.createElement('canvas'); c.width = 32; c.height = 32; const x = c.getContext('2d'); x.drawImage(bm, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let mn = 255, mx = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; mn = Math.min(mn, l); mx = Math.max(mx, l); } return { w: bm.width, h: bm.height, range: mx - mn, magic: u8[0] === 0xFF && u8[1] === 0xD8, n: u8.length }; };
    return { meta: r.meta, cam: await info(r.cam), world: await info(r.world), ver: YZW.version, tier: YZW.world.quality.tier }; });
  s = await st();
  ok(man && s.count === n0 + 1 && man.cam.magic && man.world.magic && man.cam.n > 1500 && man.world.n > 1500, `צילום ידני שמר זוג JPEG (מצלמה ${man && man.cam.n} בתים, עולם ${man && man.world.n} בתים); המונה ${n0} → ${s.count}`);
  if (man) { const m = man.meta, dLL = Math.hypot((m.position.lat - g.lat) / mLat, (m.position.lon - g.lon) / mLon), it = ITM.wgs84ToItm(m.position.lat, m.position.lon);
    ok(man.cam.w === m.image.w && man.cam.h === m.image.h && man.world.w === m.image.w && man.world.h === m.image.h && Math.abs(m.image.w / m.image.h - 0.9) < 0.01 && man.cam.range > 20 && man.world.range > 20 && m.world.renderLumaRange[1] - m.world.renderLumaRange[0] > 20,
      `שתי התמונות ${m.image.w}×${m.image.h} ולא ריקות (טווח בהירות: מצלמה ${Math.round(man.cam.range)}, עולם ${Math.round(man.world.range)})`);
    ok(m.position.source === 'gps' && dLL < 3 && m.position.accuracyM === 4 && /watchPosition/.test(m.position.how) && m.position.entryLock && m.position.entryLock.how === 'ננעל', `מיקום: GPS, ${dLL.toFixed(1)} מ' מהמיקום שהוזן, ±${m.position.accuracyM} מ', "${m.position.how.slice(0, 44)}…", נעילת הכניסה: ${m.position.entryLock && m.position.entryLock.how}`);
    ok(Math.hypot(m.itm.E - it.E, m.itm.N - it.N) < 6 && m.itm.crs === 'EPSG:2039' && Math.abs(m.itm.E - m.worldSample.E - 1507.82) < 0.02 && Math.abs(m.itm.N - m.worldSample.N - 757.76) < 0.02, `ITM אמיתי ${m.itm.E}, ${m.itm.N} (${Math.hypot(m.itm.E - it.E, m.itm.N - it.N).toFixed(1)} מ' מהמרת ה-GPS); מסגרת הדגימה נשמרת בנפרד, בהיסט 1507.82/757.76`);
    ok(aDiff(m.heading.world, 130 + conv) < 1.5 && aDiff(m.heading.compass, 130) < 1.5 && Math.abs(m.pitch - 20) < 1.5 && Math.abs(m.roll) < 1 && m.heading.source === 'absolute' && m.heading.accuracyDeg === null && m.heading.state === 'unknown' && /מגנטי/.test(m.heading.north),
      `כיוון ${m.heading.world}° (מצפן ${m.heading.compass}° + התכנסות ${m.heading.gridConvergence}°), עלרוד ${m.pitch}°, גלגול ${m.roll}°, דיוק מצפן: לא מדווח`);
    ok(m.fov.longDeg === 67 && /משוער/.test(m.fov.source) && Math.abs(m.fov.verticalDeg - expF.v) < 0.1 && m.fov.video.w === geo.vid.w && m.world.host === man.ver && m.quality === man.tier && m.screen.angle === 0 && m.screen.w === 360 && m.screen.h === 800 && !isNaN(Date.parse(m.time)) && Math.abs(Date.parse(m.time) - Date.now()) < 120000 && m.reason === 'manual',
      `שדה ראייה ${m.fov.longDeg}° (${m.fov.source.slice(0, 22)}…), גרסת עולם ${m.world.host}/${m.world.semver}#${m.world.build}, איכות ${m.quality}, מסך ${m.screen.type} ${m.screen.angle}°, זמן ${m.time}`);
    ok(m.diff && m.diff.grid.length === 9 && m.diff.grid.every(v => v >= 0 && v <= 442) && /לא מדד דיוק/.test(m.diff.note) && Array.isArray(m.buildings), `סיכום הבדל 3×3: ממוצע ${m.diff.mean} מתוך ${m.diff.max} ("${m.diff.note}"); חזיתות בתמונה: ${m.buildings.reduce((a, x) => a + x.edges.length, 0)} ב-${m.buildings.length} בניינים`); }
  // טבעת: התאים של 40° ושל 130° מכוסים, התא של 250° לא; הציור מתעדכן
  const ring = await p.evaluate(() => { const s = YZCompare.state(), col = i => document.querySelector(`#yzCmpRd [data-bin="${i}"]`).getAttribute('stroke'); return { r: s.ring, c4: col(4), c13: col(13), c25: col(25), hint: document.getElementById('yzCmpHint').textContent, badges: s.badges, target: s.target, n: document.getElementById('yzCmpN').textContent }; });
  ok(ring.r[4] > 0 && ring.r[13] > 0 && !ring.r[25] && ring.c4 === '#5cc8a0' && ring.c13 === '#5cc8a0' && ring.c25 !== '#5cc8a0', `טבעת הכיוונים: ${ring.r.filter(v => v > 0).length}/36 תאים; 40° ו-130° מסומנים, 250° חסר`);
  ok(/מכאן צולמו \d+\/36 כיוונים/.test(ring.hint) && /משוער/.test(ring.hint) && ring.badges.every(x => ['good', 'partial', 'missing'].includes(x.status)) && new RegExp('^' + s.count + ' זוגות').test(ring.n), `רמז: "${ring.hint}" · תגים על בניינים: ${ring.badges.map(x => x.status).join(',') || 'אין בניין במבט'} · מונה "${ring.n}"`);
  // תזוזה של 10 מ' צפונה: המיקום עוקב וצילום אוטומטי נוסף
  const cBefore = await camDir(); north = 10;
  const moved = await until(a => { const W = G27.W, c = YZW.world.camera.position; return Math.hypot(c.x + W.OX - a.E, W.OY - c.z - a.N) < 3; }, { E: T.E, N: T.N + 10 }, 40000);
  await until(n => YZCompare.state().count > n && !YZCompare.state().busy, s.count, 20000);
  const cAfter = await camDir(), lastM = await p.evaluate(async () => (await YZCompare.read(YZCompare.state().count)).meta);
  ok(moved && lastM.reason === 'move', `ה-GPS זז 10 מ' צפונה → נקודת המבט זזה ${Math.hypot(cAfter.x - cBefore.x, cAfter.z - cBefore.z).toFixed(1)} מ' (z ${(cAfter.z - cBefore.z).toFixed(1)}), וצולם זוג אוטומטי (${lastM.reason})`);
  // zip
  s = await st(); const zb64 = await p.evaluate(async () => { const z = await YZCompare.zipBytes(); let o = ''; for (let i = 0; i < z.length; i += 32768) o += String.fromCharCode.apply(null, z.subarray(i, i + 32768)); return btoa(o); });
  { const f = path.join(os.tmpdir(), 'yz-compare-world-' + process.pid + '.zip'); fs.writeFileSync(f, Buffer.from(zb64, 'base64'));
    const py = cp.spawnSync('python3', ['-c', 'import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1])\nc=json.loads(z.read("captures.json"))\nprint(json.dumps({"bad":z.testzip(),"n":len(z.namelist()),"count":c["count"],"jpg":z.read("000001_cam.jpg")[:2].hex(),"wj":z.read("000001_world.jpg")[:2].hex(),"reason":json.loads(z.read("000001.json"))["reason"],"readme":"README.txt" in z.namelist()}))', f], { encoding: 'utf8' });
    let r = null; try { r = JSON.parse(py.stdout); } catch (e) { console.log(py.stderr || py.error); } fs.unlinkSync(f);
    ok(r && r.bad === null && r.count === s.count && r.n === 2 + 3 * s.count && r.jpg === 'ffd8' && r.wj === 'ffd8' && r.reason === 'first' && r.readme, `📦 zip אחד (${(zb64.length * 0.75 / 1024).toFixed(0)}KB): ${r && r.n} קבצים = README + captures.json + 3×${s.count} זוגות; פייתון קורא ומאמת CRC`); }

  // ④ יציאה
  await p.evaluate(() => { window.__tr = YZCompare.track; window.__n = YZCompare.state().count; }); await p.click('#yzCmpX'); await sleep(2500); inMode = false;
  const after = await snap(), gone = await p.evaluate(async () => { const R = YZW.world.renderer, f0 = R.info.render.frame; await new Promise(r => { let n = 0; requestAnimationFrame(function t() { if (++n >= 4) r(); else requestAnimationFrame(t); }); });
    const W = G27.W, S = G27.S; return { track: __tr && __tr.readyState, on: YZCompare.on, ui: !!document.getElementById('yzCmp'), video: !!document.querySelector('video'), frames: R.info.render.frame - f0, E: S.p.x + W.OX, N: W.OY - S.p.z, override: G27.input.override, player: (YZW.world.scene.getObjectByName('player') || {}).visible, lsMode: localStorage.getItem('yzw.mode') }; });
  ok(gone.track === 'ended' && !gone.on && !gone.ui && !gone.video, `יציאה: מסלול המצלמה ${gone.track}, הממשק והווידאו הוסרו`);
  // מאגר הציור = מלבן המסך × יחס הפיקסלים הנוכחי: הרזולוציה הדינמית (js/drs.js, 02.12) רשאית לשנות את היחס באמצע הבדיקה (ב-Actions: 306×680 מול 360×800 – אדום מ-02.12 21:48)
  // מחלקות ה-body בלי yz-toast-open: הודעה חולפת (2.2 ש', game.js toast) שנפתחה לפני הכניסה ונסגרה בזמנה – לא שארית של המצב (אדום ב-Actions מ-04.12 00:17: 'yz-toast-open' מול '')
  const cls = q => q.cls.split(/\s+/).filter(c => c && c !== 'yz-toast-open').sort().join(' ');
  const fullBuf = q => q.rect === '0,0,360,800' && Math.abs(q.w - 360 * q.pr) < 1 && Math.abs(q.h - 800 * q.pr) < 1;
  ok(fullBuf(after) && fullBuf(before) && after.css === before.css && after.rect === before.rect && after.fov === before.fov && after.aspect === before.aspect && after.near === before.near && after.order === before.order,
    `העולם חזר בדיוק: קנבס ${after.w}×${after.h} (${after.rect}, יחס פיקסלים ${after.pr}), שדה ראייה ${after.fov}°, יחס ${after.aspect} – כמו לפני (${before.w}×${before.h}, ${before.fov}°, ${before.aspect})`);
  ok(after.mode === before.mode && !after.paused && cls(after) === cls(before) && !/\byz-cmp\b/.test(after.cls) && after.top === before.top && gone.frames >= 3 && gone.override === null && gone.lsMode !== '"compare"', `מצב ${after.mode} כמו לפני, לא מושהה, ה-HUD חזר, העולם ממשיך לצייר (${gone.frames}/4), הקלט שוחרר; המצב לא נשמר כמצב פתיחה`);
  ok(Math.hypot(gone.E - T.E, gone.N - (T.N + 10)) < 6, `הדמות נשארת במיקום ה-GPS האחרון (${Math.hypot(gone.E - T.E, gone.N - (T.N + 10)).toFixed(1)} מ' ממנו)`);
  ok(posts.length === 0, 'בזמן המצב לא יצאה אף בקשת רשת מחוץ לדף עצמו (שום דבר לא הועלה)' + (posts.length ? ': ' + JSON.stringify(posts.slice(0, 3)) : ''));
  // כניסה שנייה: הזוגות נטענים מהמכשיר, שורת האמת לא חוזרת, מחיקה מוחקת
  await p.evaluate(() => YZW.setMode('compare')); await until(n => YZCompare.state().on && YZCompare.state().count >= n, await p.evaluate(() => __n), 30000);
  const again = await p.evaluate(() => ({ n: YZCompare.state().count, n0: __n, note: !!document.getElementById('yzCmpNote') }));
  ok(again.n >= again.n0 && again.n0 >= 4 && !again.note, `כניסה שנייה: ${again.n} זוגות נטענו מהאחסון של המכשיר (היו ${again.n0}); שורת האמת לא מוצגת שוב`);
  await p.evaluate(() => { const a = document.getElementById('yzCmpAuto'); if (a.classList.contains('on')) a.click(); }); await until(() => !YZCompare.state().auto && !YZCompare.state().busy, null, 10000); await sleep(1200);   // בלי צילום אוטומטי, כדי שהמחיקה תישאר ריקה
  await p.click('#yzCmpDel'); await until(() => YZCompare.state().count === 0, null, 15000);
  const wiped = await p.evaluate(async () => ({ n: YZCompare.state().count, r: await YZCompare.read(1), ring: YZCompare.state().ring.filter(v => v > 0).length }));
  ok(wiped.n === 0 && !wiped.r.meta && !wiped.r.cam, `"מחיקה" מוחקת הכול מהמכשיר (מונה ${wiped.n}, זוג 1 ${wiped.r.meta ? 'עדיין קיים' : 'לא קיים'})`);
  const jump = await p.evaluate(() => { const c = YZW.world.camera; YZCompare.leave(); return { fov: c.fov, near: c.near }; });   // מיד אחרי היציאה, באותו פריים
  await sleep(1500);
  await p.evaluate(() => new Promise(r => { let n = 0; requestAnimationFrame(function t() { if (++n >= 4) r(); else requestAnimationFrame(t); }); }));   // כמו ביציאה הראשונה: 4 פריימים אחרי היציאה (רינדור תוכנה איטי ב-Actions)
  ok(jump.fov === before.fov && jump.near === before.near, `באותו פריים של היציאה שדה הראייה כבר ${jump.fov}° (לפני: ${before.fov}°) – בלי קפיצה של פריים ל-72° מ-resize של המשחק`);
  const end = await snap(); ok(end.mode === before.mode && fullBuf(end) && end.fov === before.fov, `יציאה שנייה: שוב ${end.mode}, ${end.w}×${end.h}, ${end.fov}°`);
  // הרזולוציה הדינמית (host.js) משנה יחס פיקסלים ושולחת resize – בגוף ראשון שדה הראייה נשאר באותו פריים (היה 72°: אדום ב-Actions 04.12 09:46, קנבס 324×720)
  { const r = await p.evaluate(() => { const c = YZW.world.camera, n0 = c.near; dispatchEvent(new Event('resize')); return { fov: c.fov, near: n0 }; }); ok(r.near >= 0.2 || r.fov === before.fov, `resize כמו של הרזולוציה הדינמית בגוף ראשון: שדה ראייה ${r.fov}° באותו פריים (לפני: ${before.fov}°)`); }
  // ⑥ משוב אריאל 04.12 (אנדרואיד): "המצלמה לא נפתחה (AbortError)" – ניסיון חוזר אחד אוטומטי, ואם נכשל שוב – הודעה בעברית וכפתור "לנסות שוב"
  await p.evaluate(() => { const md = navigator.mediaDevices, orig = md.getUserMedia.bind(md); window.__gumFail = 1; window.__gumCalls = 0;
    md.getUserMedia = c => { __gumCalls++; if (__gumFail > 0) { __gumFail--; return Promise.reject(new DOMException('Timeout starting video source', 'AbortError')); } return orig(c); }; });
  await p.evaluate(() => YZW.setMode('compare'));
  const rec1 = await until(() => { const s = YZCompare.state(); return s.on && s.live; }, null, 30000), s1 = await st();
  ok(rec1 && s1.camTries === 1 && !s1.camErr && await p.evaluate(() => __gumCalls) === 2, `AbortError פעם אחת → ניסיון חוזר אוטומטי, המצלמה חיה (ניסיונות ${s1.camTries}, קריאות ${await p.evaluate(() => __gumCalls)}${s1.camErr ? ' · ' + s1.camErr : ''})`);
  await p.evaluate(() => YZCompare.leave()); await sleep(1200);
  await p.evaluate(() => { __gumFail = 2; }); await p.evaluate(() => YZW.setMode('compare'));
  const btnOn = await until(() => YZCompare.state().camRetryBtn, null, 20000), s2 = await st();
  ok(btnOn && /תפוסה/.test(s2.camErr) && !/AbortError/.test(s2.camErr) && !s2.live, `AbortError פעמיים → הודעה בעברית "${s2.camErr}" וכפתור "לנסות שוב"`);
  const tr0 = await p.evaluate(() => __gumCalls); await p.click('#yzCmpRetry');
  const rec2 = await until(() => { const s = YZCompare.state(); return s.live && !s.camErr && !s.camRetryBtn; }, null, 30000);
  ok(rec2 && (await p.evaluate(() => __gumCalls)) === tr0 + 1, 'הכפתור פותח את המצלמה שוב, ההודעה והכפתור נעלמים');
  await p.evaluate(() => YZCompare.leave()); await sleep(1200);
  ok(errs.length === 0, 'אין שגיאות JS' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  stop = true; await feeder; await b.close(); console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
