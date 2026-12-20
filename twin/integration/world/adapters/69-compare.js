/* 69-compare.js – "מצב השוואה למציאות" (בקשת אריאל 01.12.2026). כבוי כברירת מחדל: נפתח מתפריט המצבים (📷) או ב-?compare=1.
 * חצי מסך = המצלמה האחורית של הטלפון, חצי מסך = העולם מאותה נקודה ובאותו כיוון (GPS + מצפן + כוח הכובד).
 * צילום שומר זוג (מצלמה + עולם) ומטא־דאטה ב-IndexedDB של המכשיר בלבד. שום דבר לא נשלח לשום מקום: בתמונות רחוב יש אנשים ולוחיות רישוי,
 * והעלאה היא החלטה של אריאל (לא ממומשת כאן). הורדה = קובץ zip אחד שנבנה במכשיר (js/comparecov.js, בלי קוד צד שלישי).
 * מתמטיקה טהורה: js/comparepose.js (תנוחה) ו-js/comparecov.js (כיסוי/הבדל/zip) – נבדקות ב-node. הקובץ הזה = דפדפן בלבד.
 * אמת: GPS טועה במטרים והמצפן במעלות (ולא מתוקן לצפון אמיתי) – שני החצאים לא מתיישרים בדיוק. שדה הראייה, גובה העין וספי הכיסוי משוערים.
 * לא נבדק על טלפון אמיתי (מצפן, שדה ראייה, הרשאות iOS) – רק בדפדפן בדיקה עם מצלמה, GPS ומצפן מדומים (tools/test-compare-world.js).
 */
(function () {
  'use strict';
  if (typeof location === 'undefined' || typeof window === 'undefined' || typeof document === 'undefined' || typeof YZW === 'undefined') return;
  const qs = (() => { try { return new URLSearchParams((location && location.search) || ''); } catch (_) { return { get: () => null }; } })(), $ = id => document.getElementById(id);
  const safeNum = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  const now = () => performance.now() / 1000;
  const MAX_PAIRS = 500;   // בלם לצילום האוטומטי (משוער: כ-100–200KB לזוג)
  let P = null, V = null, W0 = null, API = null;
  const C = { on: false, gen: 0, from: 'walk', saved: null, pn: null, raw: null, sawAbs: false, h: null, p: 0, r: 0, conv: 0, pos: null, eye: { x: 0, y: 0, z: 0 }, inB: null,
    gps: { st: null, wid: null, state: 'off', est: null, estT: 0, out: false }, stream: null, video: null, camErr: '', track: null,
    fovLong: 67, fovSrc: '', vfov: 45, hfov: 41, offset: 0, auto: true, roll: true, caps: [], cov: new Map(), seq: 0, bytes: 0, last: null, busy: false, uiT: 0, bdT: 0, ringKey: '', oriPerm: 'n/a', flashT: 0 };

  // ---------------------------------------------------------------- אחסון במכשיר (IndexedDB): meta קטן + img (שני ה-JPEG)
  const DB = {
    db: null,
    open() { return DB.db ? Promise.resolve(DB.db) : new Promise((ok, no) => { const r = indexedDB.open('yzw-compare', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('img', { keyPath: 'id' }); };
      r.onsuccess = () => { DB.db = r.result; ok(DB.db); }; r.onerror = () => no(r.error || new Error('אין אחסון במכשיר')); }); },
    tx(stores, mode, fn) { return DB.open().then(db => new Promise((ok, no) => { const t = db.transaction(stores, mode); let out; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error || new Error('שגיאת אחסון')); out = fn(t); })); },
    all(store) { return DB.open().then(db => new Promise((ok, no) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
    get(store, id) { return DB.open().then(db => new Promise((ok, no) => { const r = db.transaction(store).objectStore(store).get(id); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
    put(meta, cam, world) { return DB.tx(['meta', 'img'], 'readwrite', t => { t.objectStore('meta').put(meta); t.objectStore('img').put({ id: meta.id, cam, world }); }); },
    clear() { return DB.tx(['meta', 'img'], 'readwrite', t => { t.objectStore('meta').clear(); t.objectStore('img').clear(); }); },
  };

  // ---------------------------------------------------------------- חיישנים
  function screenAngle() { try { if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle; } catch (e) { /* */ } return typeof window.orientation === 'number' ? window.orientation : 0; }
  function onOri(e) {
    const r = P.fromEvent(e, screenAngle()); if (!r) return;
    if (r.source === 'relative' && C.sawAbs) return;   // אנדרואיד שולח גם אירוע יחסי – כשיש מוחלט, מתעלמים ממנו
    if (r.source !== 'relative') C.sawAbs = true; C.raw = r; C.rawT = now();
  }
  function oriStart(fromGesture) {
    const DOE = window.DeviceOrientationEvent; if (!DOE) { C.oriPerm = 'none'; return; }
    // מאזינים תמיד (בלי הרשאה פשוט לא מגיעים אירועים). iOS – וגם כרום חדש – דורשים requestPermission מתוך מחוות משתמש:
    // מנסים עכשיו (כניסה מכפתור = מחווה); אם נדחה ואין אירועים – מוצג כפתור "הפעלת מצפן". זרימת iOS לא אומתה על מכשיר.
    oriStop(); addEventListener('deviceorientationabsolute', onOri, true); addEventListener('deviceorientation', onOri, true);
    if (typeof DOE.requestPermission !== 'function') { C.oriPerm = 'granted'; return; }
    C.oriPerm = 'ask'; let p; try { p = DOE.requestPermission(); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).then(s => { if (!C.on) return; C.oriPerm = s === 'granted' ? 'granted' : fromGesture === 'button' ? 'denied' : 'ask'; ui(); }).catch(() => { if (C.on) { C.oriPerm = fromGesture === 'button' ? 'denied' : 'ask'; ui(); } });
  }
  function oriStop() { removeEventListener('deviceorientationabsolute', onOri, true); removeEventListener('deviceorientation', onOri, true); }
  function gpsStart() {
    const g = C.gps, L = window.GPSLock; g.est = null; g.out = false;
    if (!navigator.geolocation || !L || !window.ITM) { g.state = 'none'; return; }
    g.st = L.create(now()); g.state = 'wait';
    g.wid = navigator.geolocation.watchPosition(pos => { if (L.push(g.st, { lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy, t: now() })) g.state = 'on'; },
      err => { g.state = err.code === 1 ? 'denied' : g.state === 'on' ? 'on' : 'error'; ui(); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });   // אותן הגדרות ואותו סינון כמו נעילת הכניסה (js/gpslock.js)
  }
  function gpsStop() { const g = C.gps; if (g.wid !== null && navigator.geolocation) navigator.geolocation.clearWatch(g.wid); g.wid = null; g.state = 'off'; g.st = null; }
  function camStart() {
    C.camErr = ''; const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { C.camErr = 'אין גישה למצלמה בדפדפן הזה (צריך https)'; ui(); return; }
    md.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }).then(s => {
      if (!C.on) { s.getTracks().forEach(t => t.stop()); return; }   // המצב נסגר בזמן חלון ההרשאה
      C.stream = s; C.track = s.getVideoTracks()[0] || null; const v = C.video; v.srcObject = s; const pl = v.play(); if (pl && pl.catch) pl.catch(() => { /* ינוגן אחרי מחווה */ }); fovUpdate(); ui();
    }).catch(e => { C.camErr = e && e.name === 'NotAllowedError' ? 'אין הרשאה למצלמה' : 'המצלמה לא נפתחה' + (e && e.name ? ' (' + e.name + ')' : ''); ui(); });
  }
  function camStop() { if (C.stream) C.stream.getTracks().forEach(t => t.stop()); C.stream = null; C.track = null; if (C.video) { try { C.video.pause(); } catch (e) { /* */ } C.video.srcObject = null; } }
  function trackSettings() { const out = {}; try { const s = C.track && C.track.getSettings ? C.track.getSettings() : {}; for (const k of ['width', 'height', 'frameRate', 'facingMode', 'zoom', 'resizeMode']) if (s[k] != null) out[k] = s[k]; } catch (e) { /* */ } return out; }
  /** שדה ראייה: אף דפדפן לא מדווח אותו. לכן: ברירת מחדל מתועדת (comparepose.js) או המחוון – בשני המקרים "משוער"; zoom של המסלול (כשמדווח) מצמצם אותו. */
  function fovUpdate() {
    const v = C.video, pn = C.pn.cam, vw = v && v.videoWidth ? v.videoWidth : (C.pn.portrait ? 720 : 1280), vh = v && v.videoHeight ? v.videoHeight : (C.pn.portrait ? 1280 : 720);
    const z = +trackSettings().zoom || 1, eff = z > 1 ? 2 * Math.atan(Math.tan(C.fovLong * Math.PI / 360) / z) * 180 / Math.PI : C.fovLong, f = P.paneFov(vw, vh, eff, pn.w, pn.h);
    C.vfov = f.v; C.hfov = f.h; C.vid = { w: vw, h: vh, real: !!(v && v.videoWidth) }; C.zoom = z; C.fovEff = eff;
  }

  // ---------------------------------------------------------------- פריסה: חצי מצלמה, חצי עולם
  const CSS = `
body.yz-cmp>*:not(#cv):not(#yzCmp):not(#yzNotices):not(script):not(style):not(link){display:none!important}
#yzCmp{position:fixed;inset:0;z-index:30;direction:rtl;color:#eef3f8;font-size:12.5px;touch-action:none;user-select:none;-webkit-user-select:none}
#yzCmp video{position:absolute;object-fit:cover;background:#05090f}
#yzCmp .msg{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;color:#ffb39a;font-size:14px;pointer-events:none}
#yzCmp .wp{position:absolute;overflow:hidden;pointer-events:none}
#yzCmp .seam{position:absolute;background:#f2b84b;opacity:.9;pointer-events:none}
#yzCmp .rd{position:absolute;width:84px;height:84px;margin:-42px 0 0 -42px;pointer-events:none}
#yzCmp .rd svg{position:absolute;inset:0}
#yzCmp .rd .c{position:absolute;inset:11px;border-radius:50%;background:rgba(12,20,32,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;direction:ltr;line-height:1.15}
#yzCmp .rd b{font-size:17px;font-variant-numeric:tabular-nums}
#yzCmp .rd span{font-size:10.5px;color:#a3b3c5;font-variant-numeric:tabular-nums}
#yzCmp .acc{position:absolute;transform:translateX(-50%);background:rgba(12,20,32,.82);border:1px solid rgba(255,255,255,.16);border-radius:9px;padding:2px 8px;font-size:11px;white-space:nowrap;max-width:96vw;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
#yzCmp .acc.warn{border-color:#ff8a65;color:#ffd2c2}
#yzCmp .bar{position:absolute;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
#yzCmp button{font:inherit;font-size:12.5px;color:#eef3f8;background:rgba(12,20,32,.86);border:1px solid rgba(255,255,255,.22);border-radius:12px;padding:6px 10px;min-height:38px;cursor:pointer}
#yzCmp button.on{border-color:#f2b84b;color:#f2b84b}
#yzCmp .cnt{background:rgba(12,20,32,.86);border:1px solid rgba(255,255,255,.22);border-radius:12px;padding:6px 10px;min-height:38px;display:flex;align-items:center;font-variant-numeric:tabular-nums}
#yzCmp .shot{width:62px;height:62px;border-radius:50%;border:3px solid #fff;background:rgba(242,184,75,.9);color:#1b1300;font-weight:700;padding:0}
#yzCmp .shot:active{transform:scale(.94)}
#yzCmp .hint{position:absolute;left:6px;right:6px;text-align:center;background:rgba(12,20,32,.8);border-radius:9px;padding:3px 8px;font-size:11.5px;pointer-events:none}
#yzCmp .bdg{position:absolute;transform:translate(-50%,-50%);border-radius:10px;padding:1px 7px;font-size:11px;font-weight:700;white-space:nowrap;background:rgba(12,20,32,.85);border:1.5px solid #a3b3c5}
#yzCmp .bdg.good{border-color:#5cc8a0;color:#8fe0c0}#yzCmp .bdg.partial{border-color:#f2b84b;color:#f6cf7f}#yzCmp .bdg.missing{border-color:#ff8a65;color:#ffb39a}
#yzCmp .set{z-index:3;position:absolute;left:8px;right:8px;background:rgba(12,20,32,.96);border:1px solid rgba(255,255,255,.2);border-radius:14px;padding:10px;display:none;max-width:420px;max-height:calc(100dvh - 64px);overflow-y:auto;margin:0 auto}
#yzCmp .set label{display:block;margin:6px 0}#yzCmp .set input[type=range]{width:100%;accent-color:#f2b84b;height:26px}
#yzCmp .set .mut,#yzCmp .note .mut{color:#a3b3c5;font-size:11px}
#yzCmp .note{position:absolute;left:8px;right:8px;max-width:420px;margin:0 auto;background:#12202ef5;border:1px solid #f2b84b;border-radius:12px;padding:8px 10px;font-size:12.5px;display:flex;gap:8px;align-items:flex-start}
#yzCmp .note b{flex:1;font-weight:500}
#yzCmp .fl{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .25s}
`;
  function build() {
    const el = document.createElement('div'); el.id = 'yzCmp';
    let ring = ''; for (let i = 0; i < 36; i++) { const a0 = (i * 10 + 1) * Math.PI / 180, a1 = (i * 10 + 9) * Math.PI / 180, R = 38, x0 = 42 + R * Math.sin(a0), y0 = 42 - R * Math.cos(a0), x1 = 42 + R * Math.sin(a1), y1 = 42 - R * Math.cos(a1);
      ring += `<path data-bin="${i}" d="M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}" fill="none" stroke="#ffffff38" stroke-width="6"/>`; }
    el.innerHTML = `<video id="yzCmpV" playsinline muted autoplay aria-label="מצלמת הטלפון"></video><div class="msg" id="yzCmpMsg"></div>
<div class="wp" id="yzCmpW"><div class="hint" id="yzCmpHint"></div></div>
<div class="seam" id="yzCmpSeam"></div>
<div class="acc" id="yzCmpAcc"></div>
<div class="rd" id="yzCmpRd" aria-label="כיוון, עלרוד וכיסוי"><svg viewBox="0 0 84 84">${ring}<path id="yzCmpNdl" d="M42 0l5 8h-10z" fill="#f2b84b"/><text x="42" y="14.5" font-size="7" fill="#a3b3c5" text-anchor="middle">צ</text></svg><div class="c"><b id="yzCmpH">—</b><span id="yzCmpP"></span></div></div>
<div class="bar" id="yzCmpTop"><button id="yzCmpX" aria-label="יציאה ממצב ההשוואה">✕ חזרה</button><span class="cnt" id="yzCmpN">0 זוגות</span><button id="yzCmpDl">📦 הורדה</button><button id="yzCmpDel">מחיקה</button><button id="yzCmpSetB" aria-label="הגדרות">⚙</button><button id="yzCmpOri" style="display:none">🧭 הפעלת מצפן</button></div>
<div class="bar" id="yzCmpBot"><button class="shot" id="yzCmpShot" aria-label="צילום זוג">צלם</button><button id="yzCmpAuto"></button></div>
<div class="set" id="yzCmpSet"></div>
<div class="fl" id="yzCmpFl"></div>`;
    document.body.appendChild(el); C.video = $('yzCmpV'); C.video.onloadedmetadata = C.video.onresize = () => { fovUpdate(); };
    $('yzCmpX').onclick = leave; $('yzCmpShot').onclick = () => capture('manual'); $('yzCmpDl').onclick = () => exportZip(true); $('yzCmpDel').onclick = wipe;
    $('yzCmpAuto').onclick = () => { C.auto = !C.auto; API.store.set('auto', C.auto); ui(); };
    $('yzCmpSetB').onclick = () => { const s = $('yzCmpSet'); const open = s.style.display !== 'block'; s.style.display = open ? 'block' : 'none'; const n = $('yzCmpNote'), ht = $('yzCmpHint'); if (n) n.style.visibility = open ? 'hidden' : ''; if (ht) ht.style.visibility = open ? 'hidden' : ''; if (open) settings(); };
    $('yzCmpOri').onclick = () => oriStart('button');
    // בלי חיישן כיוון (מחשב, או לפני הרשאה): גרירה על המסך מסובבת את המבט ידנית, כדי שאפשר יהיה לנסות את המצב
    let drag = null; el.addEventListener('pointerdown', e => { if (!C.raw && !e.target.closest('button,input,.set,.note')) drag = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointermove', e => { if (!drag || C.raw) return; C.h = P.norm360(C.h - (e.clientX - drag.x) * 0.25); C.p = Math.max(-80, Math.min(80, C.p + (e.clientY - drag.y) * 0.25)); drag = { x: e.clientX, y: e.clientY }; });
    const up = () => { drag = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    C.clearDrag = up;
    addEventListener('blur', up); document.addEventListener('visibilitychange', up);
    if (!API.store.get('seenNote', false)) { const n = document.createElement('div'); n.className = 'note'; n.id = 'yzCmpNote';
      n.innerHTML = '<b>GPS ומצפן של טלפון טועים במטרים ובמעלות, ולכן שני החצאים לא יתיישרו בדיוק. זה כלי השוואה גס, לא מדידה. <span class="mut">התמונות נשמרות רק במכשיר הזה.</span></b><button id="yzCmpNoteX">הבנתי</button>';
      el.appendChild(n); API.store.set('seenNote', true); $('yzCmpNoteX').onclick = () => n.remove(); }
  }
  function settings() {
    const s = $('yzCmpSet'); if (!s) return;
    syncTopOffsets();
    s.innerHTML = `<label>שדה ראייה של המצלמה (צלע ארוכה): <b id="yzCmpFovL">${Math.round(C.fovLong)}</b>° <span class="mut">משוער</span><input type="range" id="yzCmpFov" min="40" max="110" step="1" value="${C.fovLong}"></label>
<div class="mut">הדפדפן לא מדווח שדה ראייה. ברירת המחדל ${P.DEFAULT_FOV_LONG}° מניחה עדשה ראשית שקולה ל-26 מ"מ – לא נמדד על הטלפון הזה. כוונו עד שרוחב הבניינים בשני החצאים דומה.</div>
<label>תיקון כיוון ידני: <b id="yzCmpOffL">${C.offset}</b>° <span class="mut">המצפן מגנטי ולא מתוקן לצפון אמיתי</span><input type="range" id="yzCmpOff" min="-45" max="45" step="1" value="${C.offset}"></label>
<div class="bar" style="position:static"><button id="yzCmpRoll" class="${C.roll ? 'on' : ''}">${C.roll ? '✔' : '○'} העולם נוטה עם הטלפון</button><button id="yzCmpSetX">סגירה</button></div>
<div class="mut">ספי הכיסוי (משוער): "נסרק טוב" = ${Math.round(V.GOOD_FRAC * 100)}% מאורך הקירות צולמו מעד ${V.GOOD_M} מ' ובזווית עד ${V.GOOD_INC}° מהניצב. הסתרה נבדקת לפי טביעות הבניינים בלבד.</div>`;
    $('yzCmpFov').oninput = e => { C.fovLong = +e.target.value; C.fovSrc = 'מחוון ידני (משוער)'; API.store.set('fov', C.fovLong); $('yzCmpFovL').textContent = Math.round(C.fovLong); fovUpdate(); };
    $('yzCmpOff').oninput = e => { C.offset = +e.target.value; API.store.set('offset', C.offset); $('yzCmpOffL').textContent = C.offset; };
    $('yzCmpRoll').onclick = () => { C.roll = !C.roll; API.store.set('roll', C.roll); settings(); };
    $('yzCmpSetX').onclick = () => { s.style.display = 'none'; const n = $('yzCmpNote'), ht = $('yzCmpHint'); if (n) n.style.visibility = ''; if (ht) ht.style.visibility = ''; };
  }
  const px = v => Math.round(v) + 'px';
  function syncTopOffsets() {
    const top = $('yzCmpTop'), set = $('yzCmpSet'), note = $('yzCmpNote');
    if (!top) return;
    const topBottom = Math.ceil(top.getBoundingClientRect().bottom || 48);
    if (set) { set.style.top = px(Math.max(56, topBottom + 8)); set.style.maxHeight = `calc(100dvh - ${Math.max(64, topBottom + 18)}px)`; }
    if (note && C.pn) note.style.top = C.pn.portrait ? px(Math.max(C.pn.cam.h * 0.3, topBottom + 8)) : px(Math.max(56, topBottom + 8));
  }
  function layout() {
    if (!C.on) return; const w = innerWidth, h = innerHeight, pn = C.pn = P.panes(w, h), cv = W0.renderer.domElement, a = pn.cam, b = pn.world;
    cv.style.cssText = C.saved.css + `;left:${px(b.x)};top:${px(b.y)};right:auto;bottom:auto;width:${px(b.w)};height:${px(b.h)}`;
    W0.renderer.setSize(b.w, b.h, false);
    const st = (el, r) => { el.style.left = px(r.x); el.style.top = px(r.y); el.style.width = px(r.w); el.style.height = px(r.h); };
    st(C.video, a); st($('yzCmpMsg'), a); st($('yzCmpW'), b);
    const seam = $('yzCmpSeam'), rd = $('yzCmpRd'), acc = $('yzCmpAcc'), top = $('yzCmpTop'), bot = $('yzCmpBot'), set = $('yzCmpSet'), note = $('yzCmpNote'), hint = $('yzCmpHint');
    if (pn.portrait) { st(seam, { x: 0, y: b.y - 1, w, h: 2 }); rd.style.left = px(w / 2); rd.style.top = px(b.y); acc.style.left = px(w / 2); acc.style.top = px(b.y + 46); }
    else { st(seam, { x: b.x - 1, y: 0, w: 2, h }); rd.style.left = px(b.x); rd.style.top = px(h / 2); acc.style.left = px(b.x); acc.style.top = px(h / 2 + 46); }
    top.style.cssText = 'top:calc(env(safe-area-inset-top) + 6px);right:6px;left:6px'; bot.style.cssText = `bottom:calc(env(safe-area-inset-bottom) + 10px);left:${px(b.x)};width:${px(b.w)};justify-content:center`;
    const topBottom = Math.ceil(top.getBoundingClientRect().bottom || 48);
    hint.style.bottom = '84px'; syncTopOffsets();
    fovUpdate();
  }

  // ---------------------------------------------------------------- מיקום, תנוחה ומצלמת העולם
  function worldHeading() { return P.norm360((C.h == null ? 0 : C.h) + C.conv + C.offset); }
  function toLatLon(x, z) { const c = W0 && W0.coords; if (!c || !c.toRealITM || !c.itmToWgs84) return null; const r = c.toRealITM(x, z); if (!r) return null; const ll = c.itmToWgs84(r.E, r.N); return ll ? Object.assign({ E: r.E, N: r.N }, ll) : null; }
  function fromLatLon(lat, lon) { const I = window.ITM, r = I.wgs84ToItm(lat, lon), s = I.itmToSample(r.E, r.N); return W0.data.W.toScene(s.E, s.N); }   // WGS84 → ITM → מסגרת הדגימה → סצנה (כמו spawnAtLatLon)
  function stepPose(dt) {
    const Wd = W0.data.W, g = C.gps, L = window.GPSLock;
    if (C.raw) { C.h = P.smoothAngle(C.h, C.raw.heading, dt); C.p = P.smoothLin(C.p, C.raw.pitch, dt, 0.12); C.r = P.smoothLin(C.r, C.raw.roll, dt, 0.12); }
    let tgt = null;
    if (g.st && L) { const e = L.estimate(g.st, now());
      if (e) { const sc = fromLatLon(e.lat, e.lon), B = Wd.bounds; g.out = !!(B && (sc.x < B.minx || sc.x > B.maxx || sc.z < B.minz || sc.z > B.maxz)); g.est = e; g.estT = now(); if (!g.out) tgt = sc; } }
    if (tgt) { const inB = Wd.buildingAt(tgt.x, tgt.z);   // GPS בתוך טביעת בניין → מטר מחוץ לקיר הקרוב (כמו בכניסה)
      if (inB) { const ed = Wd.edgeDist(inB, tgt.x, tgt.z), dx = ed.px - tgt.x, dz = ed.pz - tgt.z, l = Math.hypot(dx, dz) || 1; tgt = { x: ed.px + dx / l * 1.2, z: ed.pz + dz / l * 1.2 }; C.inB = inB.id; } else C.inB = null;
      const d = Math.hypot(tgt.x - C.pos.x, tgt.z - C.pos.z), k = d > 30 ? 1 : 1 - Math.exp(-dt / 0.5); C.pos.x += (tgt.x - C.pos.x) * k; C.pos.z += (tgt.z - C.pos.z) * k; }
    const gy = Math.max(Wd.H(C.pos.x, C.pos.z), 0); C.eye.x = C.pos.x; C.eye.z = C.pos.z; C.eye.y = gy + P.EYE_M; C.ground = gy;
    const S = W0.G27.S; S.heading = S.cam.yaw = P.gameYaw(worldHeading());
  }
  function applyCamera() {
    const cam = W0 && W0.camera, e = P.euler(worldHeading(), C.p, C.roll ? C.r : 0), b = C.pn && C.pn.world;
    if (!cam) return;
    cam.position.set(C.eye.x, C.eye.y, C.eye.z); cam.rotation.set(e.x, e.y, e.z, 'YXZ');
    cam.fov = C.vfov; if (b && b.w > 0 && b.h > 0) cam.aspect = b.w / b.h; cam.near = 0.1; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (W0.sky) W0.sky.position.copy(cam.position);
    if (C.player && C.player.visible) C.player.visible = false;   // תוסף המצלמה מחזיר את הדמות בכל החלפת מצב – כאן המבט יוצא מהראש שלה
  }
  function gpsInfo() {
    const g = C.gps, e = g.est, entry = W0.G27.gps && W0.G27.gps();
    if (e && !g.out) return { source: 'gps', lat: e.lat, lon: e.lon, acc: e.acc, n: e.n, ageS: +(now() - g.estT).toFixed(1), how: `watchPosition: ממוצע משוקלל של ${e.n} קריאות טריות (js/gpslock.js); הדיוק = מה שהטלפון מדווח לקריאה הטובה` };
    const ll = toLatLon(C.pos.x, C.pos.z) || {};
    const why = g.out ? 'ה-GPS מחוץ לאזור הנתונים' : g.state === 'denied' ? 'אין הרשאת מיקום' : g.state === 'none' ? 'אין GPS בדפדפן' : 'אין קריאת GPS טרייה';
    return { source: 'world', lat: ll.lat, lon: ll.lon, acc: entry ? entry.acc : null, n: 0, ageS: null, how: (entry ? `נעילת הכניסה (${entry.how || 'GPS'}), בלי עדכון חי` : 'מיקום הדמות בעולם, לא GPS') + ' · ' + why };
  }

  // ---------------------------------------------------------------- תצוגה: קריאה, דיוק, טבעת, תגים על בניינים
  function nearBlds(r) { return W0.data.near(C.pos.x, C.pos.z, r).slice(); }
  function ui() {
    if (!C.on || !$('yzCmp')) return;
    const cs = P.compassState(C.raw), gi = gpsInfo(), wh = worldHeading();
    $('yzCmpH').textContent = C.h == null ? '—' : Math.round(wh) % 360 + '°'; $('yzCmpP').textContent = C.raw ? '↕ ' + (C.p >= 0 ? '+' : '−') + Math.abs(Math.round(C.p)) + '°' : 'ידני: גררו';
    $('yzCmpNdl').setAttribute('transform', `rotate(${wh.toFixed(1)} 42 42)`);
    const acc = $('yzCmpAcc'), gtxt = gi.source === 'gps' ? `מיקום ±${Math.round(gi.acc)} מ' לפי הטלפון` : (C.gps.state === 'denied' ? 'אין הרשאת מיקום – עומדים במקום הדמות' : C.gps.state === 'wait' ? 'מחפש לוויינים…' : 'בלי מיקום חי – עומדים במקום הדמות');
    acc.textContent = gtxt + ' · ' + (!C.raw && C.oriPerm === 'denied' ? 'אין הרשאה לחיישני תנועה' : cs.text); acc.className = 'acc' + (cs.state !== 'ok' || gi.source !== 'gps' ? ' warn' : '');
    $('yzCmpMsg').textContent = C.camErr; $('yzCmpOri').style.display = !C.raw && (C.oriPerm === 'ask' || C.oriPerm === 'denied') ? '' : 'none'; syncTopOffsets();
    $('yzCmpN').textContent = `${C.caps.length} זוגות` + (C.bytes ? ` · ${(C.bytes / 1048576).toFixed(1)}MB` : '');
    const au = $('yzCmpAuto'); au.textContent = (C.auto ? '✔' : '○') + ` אוטומטי (${V.AUTO_DEG}° / ${V.AUTO_M} מ')`; au.className = C.auto ? 'on' : '';
    // טבעת: מה צולם מהנקודה הזאת
    const ring = V.ring(C.caps, C.pos), key = ring.join('');
    if (key !== C.ringKey) { C.ringKey = key; C.ring = ring; $('yzCmpRd').querySelectorAll('[data-bin]').forEach(p => p.setAttribute('stroke', ring[+p.dataset.bin] ? '#5cc8a0' : '#ffffff38')); }
  }
  function badges() {
    const box = $('yzCmpW'); if (!box) return; box.querySelectorAll('.bdg').forEach(n => n.remove());
    const wh = worldHeading(), b = C.pn.world, cam = W0.camera, blds = nearBlds(110), v3 = new THREE.Vector3(), list = [];
    for (const bl of blds) { const d = Math.hypot(bl.cx - C.pos.x, bl.cz - C.pos.z); if (d > 100 || d < 2) continue;
      if (Math.abs(P.angDiff(wh, V.bearing(C.pos.x, C.pos.z, bl.cx, bl.cz))) > C.hfov / 2) continue; list.push({ bl, d }); }
    list.sort((p, q) => p.d - q.d); let n = 0; C.badges = []; const tb = $('yzCmpTop'), barB = tb ? tb.getBoundingClientRect().bottom : 0;
    for (const it of list) { if (n >= 6) break; const bl = it.bl;
      const ed = W0.data.edgeDist(bl, C.pos.x, C.pos.z); if (V.blocked(C.pos.x, C.pos.z, ed.px, ed.pz, blds.filter(o => o !== bl))) continue;   // הנקודה הקרובה של הבניין מוסתרת
      v3.set(bl.cx, Math.min(bl.top, C.eye.y + it.d * 0.25), bl.cz).project(cam); if (v3.z > 1 || Math.abs(v3.x) > 0.95) continue;
      const s = V.status(bl.p, C.cov.get(bl.id)), el = document.createElement('div'); el.className = 'bdg ' + s.status; el.dataset.id = bl.id;
      el.textContent = (s.status === 'good' ? '✓ ' : s.status === 'partial' ? '◐ ' : '✗ ') + s.label;
      el.style.left = px((v3.x + 1) / 2 * b.w); el.style.top = px(P.badgeTop((1 - v3.y) / 2 * b.h, b, barB)); box.appendChild(el); C.badges.push({ id: bl.id, status: s.status }); n++; }
    const hit = V.rayHit({ x: C.pos.x, z: C.pos.z, heading: wh }, blds, 110), hint = $('yzCmpHint'), rs = V.ringSummary(C.ring || []);
    let t = `מכאן צולמו ${rs.done}/${rs.total} כיוונים` + (rs.done && rs.missing ? ' · ' + V.ringMissingText(C.ring) : '');
    if (hit) { const s = V.status(hit.b.p, C.cov.get(hit.b.id)); t = `${hit.b.name || 'הבניין שמולך'} (${Math.round(hit.d)} מ'): ${s.label}${s.hint && s.status !== 'missing' ? ' – ' + s.hint : ''} · ` + t; C.target = { id: hit.b.id, status: s.status, hint: s.hint }; } else C.target = null;
    hint.textContent = t + ' (משוער)';
  }

  // ---------------------------------------------------------------- צילום זוג
  const blob = (cv, q) => new Promise(ok => cv.toBlob(b => ok(b), 'image/jpeg', q));
  function small(src, sx, sy, sw, sh) { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, sx, sy, sw, sh, 0, 0, 48, 48); return x.getImageData(0, 0, 48, 48).data; }
  function versionInfo() { const v = window.YZW_VersionHUD && YZW_VersionHUD.getVersionInfo ? YZW_VersionHUD.getVersionInfo() : {}; return { host: YZW.version, semver: v.semver || null, build: v.build_number || null, commit: v.commit || null }; }
  function capture(reason) {
    const v = C.video; if (!C.on || C.busy) return Promise.resolve(null);
    if (!v || v.readyState < 2 || !v.videoWidth) { if (reason === 'manual') YZW.notice('אין תמונת מצלמה – הזוג לא נשמר', { ms: 2500 }); return Promise.resolve(null); }
    if (C.caps.length >= MAX_PAIRS) { if (reason === 'manual' || !C.fullSaid) { C.fullSaid = true; YZW.notice(`יש ${MAX_PAIRS} זוגות במכשיר – הורידו ומחקו לפני שממשיכים`, { ms: 5000 }); } return Promise.resolve(null); }
    C.busy = true; C.last = { t: now(), heading: worldHeading(), x: C.pos.x, z: C.pos.z };
    // requestAnimationFrame: רצים אחרי הפריים של המשחק באותו סבב ציור, כשמאגר הציור של WebGL עדיין מלא – זה "אותו רגע" של שני החצאים
    return new Promise(res => requestAnimationFrame(async () => {
      let meta = null;
      try {
        fovUpdate(); const gl = W0.renderer.domElement, pn = C.pn;
        if (!pn || !pn.cam || pn.cam.w <= 0 || pn.cam.h <= 0) throw new Error('חלון מצלמה לא תקין');
        const cr = P.cropRect(v.videoWidth, v.videoHeight, pn.cam.w, pn.cam.h), ow = Math.max(1, Math.round(Math.min(720, cr.w))), oh = Math.max(1, Math.round(ow * pn.cam.h / pn.cam.w));
        const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = b.width = ow; a.height = b.height = oh;
        const ca = a.getContext('2d'), cb = b.getContext('2d'); if (!ca || !cb) throw new Error('אין הקשר 2D');
        ca.drawImage(v, cr.x, cr.y, cr.w, cr.h, 0, 0, ow, oh); cb.drawImage(gl, 0, 0, gl.width, gl.height, 0, 0, ow, oh);
        const sa = small(a, 0, 0, ow, oh), sb = small(b, 0, 0, ow, oh), diff = V.diffGrid(sa, sb, 48, 48);
        let lum = 0, lmin = 255, lmax = 0; for (let i = 0; i < sb.length; i += 4) { const l = (sb[i] + sb[i + 1] + sb[i + 2]) / 3; lum += l; if (l < lmin) lmin = l; if (l > lmax) lmax = l; }
        const wh = worldHeading(), gi = gpsInfo(), cs = P.compassState(C.raw), ll = toLatLon(C.pos.x, C.pos.z) || {}, smp = W0.coords.toITM(C.pos.x, C.pos.z), so = screen.orientation || {}, t = new Date();
        // סבב 57 בענן: הסף של הצילום האוטומטי (≥15°) נמדד מול C.last – שיהיה הכיוון שנשמר בזוג בפועל (פריים אחד אחרי ההחלטה), לא הכיוון ברגע ההחלטה; אחרת בסיבוב נשמרו זוגות 5° זה מזה
        if (C.last && Number.isFinite(wh)) { C.last.heading = wh; C.last.x = C.pos.x; C.last.z = C.pos.z; }
        const vis = V.visible({ x: C.pos.x, z: C.pos.z, heading: wh, hfov: C.hfov }, nearBlds(V.PART_M + 30));
        const [ba, bb] = await Promise.all([blob(a, 0.85), blob(b, 0.85)]); if (!ba || !bb) throw new Error('כישלון קידוד JPEG');
        const [ua, ub] = await Promise.all([ba.arrayBuffer(), bb.arrayBuffer()]);
        meta = { id: ++C.seq, v: 1, time: t.toISOString(), reason,
          position: { source: gi.source, lat: gi.lat, lon: gi.lon, accuracyM: gi.acc, fixes: gi.n, ageS: gi.ageS, how: gi.how, movedOutOfBuilding: C.inB, entryLock: (W0.G27.gps && W0.G27.gps()) || null },
          itm: { E: +(+ll.E).toFixed(2), N: +(+ll.N).toFixed(2), crs: 'EPSG:2039', note: 'ITM אמיתי של נקודת המבט בעולם = מסגרת הדגימה + ההיסט' },
          worldSample: { E: +smp.E.toFixed(2), N: +smp.N.toFixed(2), note: 'מסגרת הדגימה של האריחים – לא ITM אמיתי' }, scene: { x: +C.eye.x.toFixed(2), y: +C.eye.y.toFixed(2), z: +C.eye.z.toFixed(2), eyeM: P.EYE_M, eyeNote: 'גובה עין משוער' },
          heading: { world: +wh.toFixed(1), compass: C.h == null ? null : +C.h.toFixed(1), gridConvergence: +C.conv.toFixed(3), manualOffset: C.offset, source: C.raw ? C.raw.source : 'none', accuracyDeg: C.raw ? C.raw.accuracy : null, state: cs.state, stateText: cs.text, north: 'מגנטי – לא תוקן לצפון אמיתי', gimbal: !!(C.raw && C.raw.gimbal) },
          pitch: +C.p.toFixed(1), roll: +C.r.toFixed(1), rollApplied: C.roll,
          fov: { longDeg: C.fovLong, effectiveLongDeg: +C.fovEff.toFixed(1), verticalDeg: +C.vfov.toFixed(1), horizontalDeg: +C.hfov.toFixed(1), source: C.fovSrc, zoom: C.zoom, video: { w: v.videoWidth, h: v.videoHeight }, crop: { x: Math.round(cr.x), y: Math.round(cr.y), w: Math.round(cr.w), h: Math.round(cr.h) }, track: trackSettings() },
          world: Object.assign(versionInfo(), { clock: W0.clock.date ? new Date(W0.clock.date).toISOString() : null, sunElevation: +W0.sun.elevation.toFixed(1), renderMeanLuma: +(lum / (sb.length / 4)).toFixed(1), renderLumaRange: [Math.round(lmin), Math.round(lmax)] }),
          quality: W0.quality.tier, screen: { type: so.type || null, angle: screenAngle(), w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1, layout: pn.portrait ? 'מצלמה למעלה, עולם למטה' : 'מצלמה משמאל, עולם מימין' },
          image: { w: ow, h: oh, camBytes: ua.byteLength, worldBytes: ub.byteLength, jpegQuality: 0.85 }, diff, buildings: vis,
          estimated: 'משוער: שדה ראייה, גובה עין, ספי כיסוי, סיכום ההבדל. לא אומת: מצפן (מגנטי), התאמת הזמן בין שני החצאים עד פריים אחד' };
        await DB.put(meta, ua, ub);
        C.caps.push({ id: meta.id, x: C.pos.x, z: C.pos.z, heading: wh, hfov: C.hfov }); C.bytes += ua.byteLength + ub.byteLength; V.accumulate(C.cov, vis); C.ringKey = '';
        const fl = $('yzCmpFl'); if (fl) { fl.style.transition = 'none'; fl.style.opacity = '0.55'; requestAnimationFrame(() => { fl.style.transition = 'opacity .25s'; fl.style.opacity = '0'; }); }
        ui(); badges();
      } catch (e) { console.warn('[compare] capture', e); YZW.notice('הצילום לא נשמר: ' + (e && e.message || e), { ms: 4000 }); meta = null; }
      C.busy = false; res(meta);
    }));
  }
  async function zipBytes() {
    const metas = await DB.all('meta'), imgs = await DB.all('img'), enc = s => new TextEncoder().encode(s), by = new Map(imgs.map(i => [i.id, i])), files = [], pad = n => String(n).padStart(6, '0');
    // שמות הקבצים ב-ASCII; הטקסט עצמו UTF-8
    files.push({ name: 'README.txt', data: enc('השוואה למציאות – עולם תאום אשדוד\nכל זוג: NNNNNN_cam.jpg (מצלמת הטלפון), NNNNNN_world.jpg (העולם מאותה נקודה וכיוון), NNNNNN.json (מטא־דאטה).\ncaptures.json = כל המטא־דאטה יחד.\nמשוער: שדה ראייה, גובה עין, ספי כיסוי, סיכום ההבדל (לא מדד דיוק). המצפן מגנטי ולא אומת. GPS: הדיוק הוא מה שהטלפון דיווח.\nבתמונות המצלמה עשויים להופיע אנשים ולוחיות רישוי – לא להעביר הלאה בלי החלטה.\n') });
    files.push({ name: 'captures.json', data: enc(JSON.stringify({ exported: new Date().toISOString(), count: metas.length, world: versionInfo(), thresholds: { GOOD_M: V.GOOD_M, GOOD_INC: V.GOOD_INC, PART_M: V.PART_M, PART_INC: V.PART_INC, GOOD_FRAC: V.GOOD_FRAC, SPOT_M: V.SPOT_M, BIN_DEG: V.BIN_DEG, note: 'משוער' }, captures: metas }, null, 1)) });
    for (const m of metas) { const im = by.get(m.id), d = new Date(m.time); files.push({ name: pad(m.id) + '.json', data: enc(JSON.stringify(m, null, 1)), date: d });
      if (im) { files.push({ name: pad(m.id) + '_cam.jpg', data: new Uint8Array(im.cam), date: d }); files.push({ name: pad(m.id) + '_world.jpg', data: new Uint8Array(im.world), date: d }); } }
    return V.zip(files);
  }
  async function exportZip(download) {
    try { if (!C.caps.length) { YZW.notice('אין זוגות להורדה', { kind: 'info', ms: 2000 }); return null; }
      const z = await zipBytes(); if (!download) return z;
      const d = new Date(), name = `ashdod-compare-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.zip`;
      const url = URL.createObjectURL(new Blob([z], { type: 'application/zip' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      YZW.notice(`📦 ${C.caps.length} זוגות ירדו כקובץ ${name} (${(z.length / 1048576).toFixed(1)}MB). נשארו גם במכשיר.`, { kind: 'info', ms: 5000 }); return z;
    } catch (e) { YZW.notice('ההורדה נכשלה: ' + (e && e.message || e), { ms: 4000 }); return null; }
  }
  async function wipe(ev, sure) {
    if (!C.caps.length) return; if (!sure && !confirm(`למחוק ${C.caps.length} זוגות מהמכשיר? אי אפשר לשחזר.`)) return;
    try { await DB.clear(); C.caps = []; C.cov = new Map(); C.bytes = 0; C.seq = 0; C.last = null; C.ringKey = ''; C.fullSaid = false; ui(); badges(); YZW.notice('הזוגות נמחקו מהמכשיר', { kind: 'info', ms: 2000 }); } catch (e) { YZW.notice('המחיקה נכשלה: ' + (e && e.message || e), { ms: 4000 }); }
  }
  async function loadStored() {
    try { const metas = await DB.all('meta'); if (!C.on) return; C.caps = []; C.cov = new Map(); C.bytes = 0; C.seq = 0;
      for (const m of metas) { if (!m || !m.worldSample || !m.heading || !m.fov) continue; C.seq = Math.max(C.seq, m.id || 0); C.bytes += (m.image ? (m.image.camBytes || 0) + (m.image.worldBytes || 0) : 0); V.accumulate(C.cov, m.buildings);
        const sc = W0.data.W.toScene(m.worldSample.E, m.worldSample.N); C.caps.push({ id: m.id, x: sc.x, z: sc.z, heading: m.heading.world, hfov: m.fov.horizontalDeg }); }
      C.ringKey = ''; ui();
    } catch (e) { C.camErr = C.camErr || ''; YZW.notice('אין אחסון במכשיר – צילומים לא יישמרו (' + (e && e.message || e) + ')', { ms: 5000 }); }
  }

  // ---------------------------------------------------------------- כניסה ויציאה
  function onResize() { if (C.on) layout(); }
  function onKey(e) {
    if (!C.on || e.code !== 'Escape') return;
    e._yzHandled = true;
    const s = $('yzCmpSet');
    if (s && s.style.display === 'block') { s.style.display = 'none'; const n = $('yzCmpNote'), ht = $('yzCmpHint'); if (n) n.style.visibility = ''; if (ht) ht.style.visibility = ''; e.stopImmediatePropagation(); return; }
    e.stopImmediatePropagation(); leave();
  }
  function enter(world, from, pos) { try { enter0(world, from, pos); } catch (e) { try { exit(world); } catch (e2) { /* */ } throw e; } }
  function enter0(world, from, pos) {
    const G = world.G27, S = G.S, cam = world.camera, cv = world.renderer.domElement, sz = world.renderer.getSize(new THREE.Vector2());
    C.from = from && from !== 'compare' ? from : 'walk';
    C.saved = { css: cv.style.cssText, w: sz.x, h: sz.y, fov: cam.fov, aspect: cam.aspect, near: cam.near, order: cam.rotation.order, camPitch: S.cam.pitch, camDist: S.cam.dist };
    C.on = true; C.raw = null; C.sawAbs = false; C.p = 0; C.r = 0; C.last = null; C.busy = false; C.inB = null; C.camErr = ''; C.target = null; C.badges = [];
    C.pos = { x: pos.x, z: pos.z }; C.h = P.headingFromGameYaw(S.cam.yaw);
    const rawFov = safeNum(API && API.store ? API.store.get('fov', P.DEFAULT_FOV_LONG) : P.DEFAULT_FOV_LONG);
    C.fovLong = Number.isFinite(rawFov) ? Math.max(40, Math.min(110, rawFov)) : P.DEFAULT_FOV_LONG; C.fovSrc = (API && API.store ? API.store.get('fov', null) : null) == null ? `ברירת מחדל ${P.DEFAULT_FOV_LONG}° (משוער: עדשה שקולה ל-26 מ"מ)` : 'מחוון ידני (משוער)';
    const rawOff = safeNum(API && API.store ? API.store.get('offset', 0) : 0);
    C.offset = Number.isFinite(rawOff) ? Math.max(-45, Math.min(45, rawOff)) : 0; C.auto = (API && API.store ? API.store.get('auto', true) : true) !== false; C.roll = (API && API.store ? API.store.get('roll', true) : true) !== false;
    const ll = toLatLon(pos.x, pos.z); C.conv = ll && world.coords.wgs84ToItm ? P.gridConvergence(world.coords.wgs84ToItm, ll.lat, ll.lon) : 0;
    C.h = P.norm360(C.h - C.conv - C.offset);   // עד שהמצפן מדווח: ממשיכים מהכיוון שהדמות הביטה אליו
    C.player = world.scene.getObjectByName('player') || null;
    if (YZW.intro) YZW.intro.on = false;   // מעוף הפתיחה לא ירוץ מעל המבט הזה
    try { if (window.YZW && YZW.closeSheet) YZW.closeSheet(); } catch (_) {}
    try { if (window.YZAcct && YZAcct.close) YZAcct.close(); } catch (_) {}
    try { if (window.YZMP && YZMP.close) YZMP.close(); } catch (_) {}
    try { if (window.YZW_VersionHUD && YZW_VersionHUD.closePanel) YZW_VersionHUD.closePanel(); } catch (_) {}
    try { if (window.ESH27UnifiedSuite && ESH27UnifiedSuite.closeHud) ESH27UnifiedSuite.closeHud(); } catch (_) {}
    try { if (window.G27NPC && G27NPC.ui && G27NPC.ui.close) G27NPC.ui.close(); } catch (_) {}
    ['menu', 'env', 'mine', 'card'].forEach(id => { const el = $(id); if (el) el.style.display = 'none'; });
    try { document.body.classList.remove('yz-card-open'); } catch (_) {}
    const mr = $('yzMore'), mb = $('yzMoreB'); if (mr) mr.classList.remove('open'); if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
    document.body.classList.add('yz-cmp'); build(); C.pn = P.panes(innerWidth, innerHeight); layout(); addEventListener('resize', onResize); addEventListener('orientationchange', onResize); addEventListener('keydown', onKey, true);
    oriStart(true); gpsStart(); camStart(); loadStored(); stepPose(0); applyCamera(); ui();
    // קישורי ?mp= (מרובה משתתפים) ו-?p= (יומן בודקים) שולחים את מיקום הדמות לשרת – ובמצב הזה הוא המיקום האמיתי. מודיעים; ההחלטה אצל אריאל.
    if (qs.get('mp') || qs.get('p')) YZW.notice('שימו לב: בקישור הזה מיקום הדמות נשלח לשרת (משחק משותף / יומן בודקים), וכאן הוא המיקום האמיתי שלכם', { ms: 9000 });
  }
  function exit(world) {
    if (!C.on) return; C.on = false;
    try { camStop(); } catch (_) {}
    try { gpsStop(); } catch (_) {}
    try { oriStop(); } catch (_) {}
    try { removeEventListener('resize', onResize); } catch (_) {}
    try { removeEventListener('orientationchange', onResize); } catch (_) {}
    try { removeEventListener('keydown', onKey, true); } catch (_) {}
    if (C.clearDrag) { try { removeEventListener('blur', C.clearDrag); } catch (_) {} try { document.removeEventListener('visibilitychange', C.clearDrag); } catch (_) {} C.clearDrag = null; }
    try { const el = $('yzCmp'); if (el) el.remove(); } catch (_) {}
    C.video = null;
    try { document.body.classList.remove('yz-cmp'); } catch (_) {}
    if (C.player) try { C.player.visible = true; } catch (_) {}
    const w = world || W0, s = C.saved;
    if (s && w && w.camera && w.renderer && w.G27 && w.G27.S) {
      const cam = w.camera, S = w.G27.S;
      try { w.renderer.domElement.style.cssText = s.css; w.renderer.setSize(s.w, s.h, false); } catch (_) {}
      try { cam.rotation.order = s.order; cam.fov = s.fov; cam.aspect = s.aspect; cam.near = s.near; if (typeof cam.updateProjectionMatrix === 'function') cam.updateProjectionMatrix(); S.cam.pitch = s.camPitch; S.cam.dist = s.camDist; } catch (_) {}
      try { dispatchEvent(new Event('resize')); } catch (_) {}   // אם המסך הסתובב בזמן המצב – המשחק מתאים את עצמו לגודל הנוכחי
    }
    C.saved = null;
  }
  function leave() { YZW.setMode(C.from || 'walk', true); }
  function modeUpdate(dt) {
    dt = Number.isFinite(dt) && dt >= 0 ? dt : 0;
    stepPose(dt);
    const t = now(); if (t - C.uiT > 0.1) { C.uiT = t; ui(); } if (t - C.bdT > 0.3) { C.bdT = t; badges(); }
    if (C.auto && !C.busy && C.raw && C.raw.source !== 'relative') { const why = V.autoReason(C.last, { t, heading: worldHeading(), x: C.pos.x, z: C.pos.z }); if (why) capture(why); }
    return { x: C.pos.x, y: C.ground || 0, z: C.pos.z, speed: 0, alt: P.EYE_M };
  }

  const spec = {
    id: 'compare', name: 'השוואה למציאות (מצלמה מול העולם)', dept: 'integration', order: 69, late: true,
    scripts: ['js/comparepose.js', 'js/comparecov.js'],
    requires: () => !!(window.ComparePose && window.CompareCov),
    init(world, api) {
      if (!world || !api) return;
      if (W0 || $('yzCmpCss')) spec.dispose(W0 || world);
      const myGen = ++C.gen;
      P = window.ComparePose; V = window.CompareCov; W0 = world; API = api;
      const st = document.createElement('style'); st.id = 'yzCmpCss'; st.textContent = CSS; if (document.head) document.head.appendChild(st);
      // "כבוי כברירת מחדל": המצב לא נשמר כמצב הפתיחה של הביקור הבא
      api.on('mode', m => { if (myGen !== C.gen) return; if (m && m.id === 'compare') { try { localStorage.setItem('yzw.mode', JSON.stringify(C.from || 'walk')); } catch (e) { /* */ } } });
      if (qs.get('compare') === '1') { const go = () => { if (myGen !== C.gen) return; if (C.bootT) clearTimeout(C.bootT); C.bootT = setTimeout(() => { C.bootT = null; if (myGen === C.gen && W0 && YZW.mode() !== 'compare') YZW.setMode('compare'); }, 300); }; if (world.stats && world.stats.startMs) go(); else api.on('started', go); }
    },
    update() { if (C.on) applyCamera(); },   // late: אחרי כל מי שנוגע במצלמה (המשחק, תוסף המצלמה)
    dispose(world) {
      C.gen++;
      if (C.bootT) { try { clearTimeout(C.bootT); } catch (_) {} C.bootT = null; }
      try { if (C.on) exit(world || W0); } catch (_) {}
      try { const st = $('yzCmpCss'); if (st) st.remove(); } catch (_) {}
      C.caps = []; C.cov = new Map(); C.ringKey = ''; C.bytes = 0; C.seq = 0; C.raw = null; C.busy = false; W0 = null; API = null;
    },
    modes: [{ id: 'compare', name: 'השוואה למציאות', icon: '📷', sub: 'מצלמה מול העולם', kind: 'plugin', enter, exit, update: modeUpdate }],
  };
  YZW.register(spec);
  try {
    window.YZCompare = {
      get on() { return C.on; }, capture: () => capture('manual'), zipBytes, exportZip, wipe: () => wipe(null, true), leave,
      read: id => Promise.all([DB.get('meta', id), DB.get('img', id)]).then(([meta, img]) => ({ meta, cam: img ? new Uint8Array(img.cam) : null, world: img ? new Uint8Array(img.world) : null })),
      state: () => ({ on: C.on, from: C.from, heading: C.h, worldHeading: C.on ? worldHeading() : null, pitch: C.p, roll: C.r, conv: C.conv, offset: C.offset, pos: C.pos && { x: C.pos.x, z: C.pos.z }, eye: Object.assign({}, C.eye),
        vfov: C.vfov, hfov: C.hfov, fovLong: C.fovLong, fovSrc: C.fovSrc, video: C.vid || null, camErr: C.camErr, live: !!(C.video && C.video.readyState >= 2 && C.video.videoWidth), trackState: C.track ? C.track.readyState : null,
        gps: gpsSafe(), compass: P ? P.compassState(C.raw) : null, source: C.raw ? C.raw.source : null, count: C.caps.length, bytes: C.bytes, ring: (C.ring || []).slice(), auto: C.auto, busy: C.busy, badges: (C.badges || []).slice(), target: C.target, panes: C.pn, oriPerm: C.oriPerm }),
      set auto(v) { C.auto = !!v; }, get track() { return C.track; },
    };
  } catch (_) {}
  function gpsSafe() { try { return C.on ? gpsInfo() : null; } catch (e) { return null; } }
})();
