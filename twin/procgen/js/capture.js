/* מצלמת שטח: תמונה + קובץ צד JSON (לפי schema/observation.schema.json) עם GPS, ITM, כיוון מצלמה אמיתי, הטיה, גלגול, זמן.
 * בלי שרת: הורדה / שיתוף בלבד. טקסטים רק דרך textContent. */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined' || !window.ESH_ITM) return;
  const I = window.ESH_ITM, $ = id => document.getElementById(id);
  let savedN = 0; try { savedN = +(localStorage.getItem('esh_cap_n') || 0); } catch (e) { savedN = 0; }
  const S = { geo: null, ori: null, iosHeading: null, absolute: false, decl: Number.isFinite(I.DECL_DEFAULT) ? I.DECL_DEFAULT : 5, n: Number.isFinite(savedN) && savedN >= 0 ? Math.floor(savedN) : 0 };
  if (!Number.isFinite(S.n)) S.n = 0;
  let geoWatchId = null, oriEvent = null;
  const activeUrls = [];
  const trackUrl = u => { activeUrls.push(u); return u; };
  const clearUrls = () => { while (activeUrls.length) { try { URL.revokeObjectURL(activeUrls.pop()); } catch (e) {} } };
  const SAMPLE_TO_ITM = [1507.82, 757.76];   // twin/pipeline/frame.py (הישן 1524.6/753.6 הזיז כל צילום GPS ב-17.29 מ')
  const set = (id, txt, cls) => { const e = $(id); if (!e) return; e.textContent = txt; e.className = cls || ''; };

  const prop = (o, k) => { if (!o || typeof o !== 'object') return undefined; try { return o[k]; } catch (_) { return undefined; } };
  function startGeo() {
    if (!navigator.geolocation) { set('gps', 'אין תמיכה במיקום', 'bad'); return; }
    if (geoWatchId != null) { try { navigator.geolocation.clearWatch(geoWatchId); } catch (e) {} geoWatchId = null; }
    geoWatchId = navigator.geolocation.watchPosition(p => {
      const c = prop(p, 'coords');
      const lat = prop(c, 'latitude'), lon = prop(c, 'longitude'), acc = prop(c, 'accuracy');
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      const safeAcc = Number.isFinite(acc) && acc >= 0 ? acc : 50;
      const alt = prop(c, 'altitude'), altAcc = prop(c, 'altitudeAccuracy'), ts = prop(p, 'timestamp');
      S.geo = { lat, lon, acc: safeAcc, alt: Number.isFinite(alt) ? alt : null, altAcc: Number.isFinite(altAcc) ? altAcc : null, t: ts };
      set('gps', `${S.geo.lat.toFixed(6)}, ${S.geo.lon.toFixed(6)} · ±${Math.round(safeAcc)} מ'`, safeAcc <= 10 ? 'ok' : safeAcc <= 25 ? 'warn' : 'bad');
      const [e, n] = I.wgs84ToITM(S.geo.lat, S.geo.lon, S.geo.alt || 0); S.geo.itm = [e, n]; set('itm', `${e.toFixed(1)} / ${n.toFixed(1)}`, 'mut'); updSky();
    },
      err => set('gps', 'שגיאה: ' + (prop(err, 'message') || 'מיקום לא זמין'), 'bad'), { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  }
  function onOri(e) {
    if (!e || typeof e !== 'object') return;
    let alpha = prop(e, 'alpha'), absolute = !!(prop(e, 'absolute') || prop(e, 'type') === 'deviceorientationabsolute');
    const wch = prop(e, 'webkitCompassHeading');
    if (typeof wch === 'number' && Number.isFinite(wch)) { alpha = I.iosAlpha(wch); absolute = true; S.iosAcc = prop(e, 'webkitCompassAccuracy'); }
    const beta = prop(e, 'beta'), gamma = prop(e, 'gamma');
    if (!Number.isFinite(alpha) || !Number.isFinite(beta)) return;
    const p = I.cameraPose(alpha, beta, Number.isFinite(gamma) ? gamma : 0);
    S.ori = { mag: p.heading, heading: I.magToTrue(p.heading, S.decl), pitch: p.pitch, roll: p.roll, absolute, t: performance.now() };
    set('head', absolute ? `${S.ori.heading.toFixed(0)}° (מגנטי ${p.heading.toFixed(0)}° + ${S.decl}°)` : 'יחסי בלבד – אין צפון', absolute ? 'ok' : 'bad');
    set('tilt', `${p.pitch.toFixed(0)}° / ${p.roll.toFixed(0)}°`, 'mut'); drawCompass();
  }
  async function startOri() {
    try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') set('head', 'אין הרשאה לחיישנים – ממתין לנתונים', 'warn'); } } catch (e) { set('head', 'שגיאת הרשאה – ממתין לנתונים', 'warn'); }
    if (oriEvent) { window.removeEventListener(oriEvent, onOri); oriEvent = null; }
    oriEvent = ('ondeviceorientationabsolute' in window) ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(oriEvent, onOri);
  }
  const permBtn = $('perm');
  if (permBtn) permBtn.onclick = () => { startGeo(); startOri(); permBtn.textContent = 'חיישנים פעילים'; loadSky(); };

  // שמש/ירח (מחלקת השמיים, sky.js) – בדיקת שפיות למצפן
  let SKY = null;
  async function loadSky() { try { SKY = await import('../../sky/src/sky.js')   /* נתיב יחסי לקובץ הסקריפט */; updSky(); } catch (e) { set('sky', 'מודול השמיים לא זמין', 'mut'); } }
  function updSky() {
    if (!SKY) return;
    try {
      const lat = S.geo && Number.isFinite(S.geo.lat) ? S.geo.lat : 31.8055, lon = S.geo && Number.isFinite(S.geo.lon) ? S.geo.lon : 34.6425, obs = SKY.observer(lat, lon, 20), t = SKY.time(new Date());
      const m = SKY.moon(t, obs, { apparent: true }), s = SKY.body('Sun', t, obs, { apparent: true });
      const vis = [m && m.alt > 0 ? `ירח ${m.az.toFixed(0)}° בגובה ${m.alt.toFixed(0)}°` : null, s && s.alt > 0 ? `שמש ${s.az.toFixed(0)}° בגובה ${s.alt.toFixed(0)}°` : null].filter(Boolean);
      set('sky', vis.join(' · ') || 'אין ירח/שמש מעל האופק', 'mut'); S.sky = { moon: { az: m.az, alt: m.alt }, sun: { az: s.az, alt: s.alt } };
      const sh = $('skyHint'); if (sh) sh.textContent = vis.length ? 'כוון את מרכז המסך אל הירח/השמש: הכיוון למעלה צריך להראות את אותו אזימוט (±5°). אחרת – כיול בצורת 8.' : '';
    } catch (e) {}
  }
  const skyTimer = setInterval(updSky, 30000);
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', () => {
      clearInterval(skyTimer); clearUrls();
      if (geoWatchId != null && navigator.geolocation) { try { navigator.geolocation.clearWatch(geoWatchId); } catch (e) {} geoWatchId = null; }
      if (oriEvent) { try { window.removeEventListener(oriEvent, onOri); } catch (e) {} oriEvent = null; }
    });
  }
  function drawCompass() { const c = $('compass'); const x = c && c.getContext && c.getContext('2d'); if (!x) return; const W = c.width; x.clearRect(0, 0, W, W); x.save(); x.translate(W / 2, W / 2);
    x.strokeStyle = '#33435f'; x.lineWidth = 4; x.beginPath(); x.arc(0, 0, W / 2 - 6, 0, 6.283); x.stroke();
    const h = S.ori ? S.ori.heading : 0; x.rotate(-h * Math.PI / 180); x.fillStyle = '#e63946'; x.beginPath(); x.moveTo(0, -W / 2 + 14); x.lineTo(-10, -W / 2 + 40); x.lineTo(10, -W / 2 + 40); x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 22px system-ui'; x.textAlign = 'center'; x.fillText('צ', 0, -W / 2 + 64);
    if (S.sky && S.sky.moon.alt > 0) { x.rotate(S.sky.moon.az * Math.PI / 180); x.fillStyle = '#ffe066'; x.beginPath(); x.arc(0, -W / 2 + 20, 9, 0, 6.283); x.fill(); }
    x.restore(); }

  // צילום
  let pre = null;
  const snap = () => ({ t_iso: new Date().toISOString(), geo: S.geo && Object.assign({}, S.geo), ori: S.ori && Object.assign({}, S.ori) });
  const shutterBtn = $('shutter'), fileEl = $('file');
  if (shutterBtn && fileEl) shutterBtn.onclick = () => { pre = snap(); fileEl.click(); };
  if (fileEl) fileEl.onchange = async () => {
    try {
      const f = fileEl.files && fileEl.files[0]; if (!f) return; const post = snap(); const buf = await f.arrayBuffer();
      let sha = '';
      try { if (typeof crypto !== 'undefined' && crypto && crypto.subtle) sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (_) { sha = ''; }
      S.n = (Number.isFinite(S.n) ? S.n : 0) + 1; try { localStorage.setItem('esh_cap_n', String(S.n)); } catch (e) {}
      const d = new Date(), pad = v => String(v).padStart(2, '0'), id = String(900 + (S.n % 100)).padStart(3, '0');   // 9xx = צילומי מצלמת השטח (לא מתנגש ב-001–899)
      const name = `${id}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.jpg`;
      const use = pre && pre.geo ? pre : post, g = use.geo, o = (pre && pre.ori) || post.ori;
      const moved = pre && pre.ori && post.ori ? Math.abs(((post.ori.heading - pre.ori.heading + 540) % 360) - 180) : null;
      const gAcc = g && Number.isFinite(g.acc) ? g.acc : 50;
      const accConf = g ? Math.max(0.05, Math.min(0.95, 1 - gAcc / 50)) : 0;
      const side = { v: 1, frame: { sample_to_itm: SAMPLE_TO_ITM, crs: 'EPSG:2039' }, source: 'capture.html', photos: [{
        id, file: name, sha256: sha, time_local: use.t_iso, orientation: 'לאורך',
        pos: g ? { x: +(g.itm[0] - SAMPLE_TO_ITM[0]).toFixed(1), y: +(g.itm[1] - SAMPLE_TO_ITM[1]).toFixed(1), r_m: Math.round(g.acc), prov: 'נצפה', conf: +accConf.toFixed(2), src: 'GPS הטלפון (watchPosition, enableHighAccuracy)', street: null, itm: g.itm.map(v => +v.toFixed(2)), wgs84: [+g.lat.toFixed(7), +g.lon.toFixed(7)], alt_m: g.alt, alt_acc_m: g.altAcc }
               : { x: null, y: null, r_m: 0, prov: 'משוער', conf: 0, src: 'אין GPS', street: null, itm: null, wgs84: null },
        heading: o && o.absolute ? { v: +o.heading.toFixed(1), prov: 'נצפה', conf: 0.6, pm: 10, method: 'מצפן', src: `מגנטי ${o.mag.toFixed(1)}° + סטייה ${S.decl}° (משוער)` + (moved != null ? `; תזוזה בין לחיצה לחזרה ${moved.toFixed(1)}°` : '') }
                 : { v: null, prov: 'משוער', conf: 0, method: 'לא ידוע', src: 'אין מצפן מוחלט' },
        pitch: o ? { v: +o.pitch.toFixed(1), prov: 'נצפה', conf: 0.6, pm: 5 } : { v: null, prov: 'משוער', conf: 0 },
        roll: o ? +o.roll.toFixed(1) : null,
        fov_h: { v: 54.9, prov: 'משוער', conf: 0.5, src: 'מצלמה ראשית ~26 מ"מ, לאורך' },
        style_class: { v: null, prov: 'משוער', conf: 0 }, quality: { he: 'ממתין לניתוח' }, findings: [], status: 'stub', sky: S.sky || null,
        privacy: { plates_visible: false, plates_recorded: false, private_names_recorded: false, faces: false } }] };
      const json = new Blob([JSON.stringify(side, null, 1)], { type: 'application/json' }), img = new File([buf], name, { type: f.type || 'image/jpeg' });
      clearUrls();
      const L = $('last'); if (!L) return;
      L.textContent = '';
      const p = document.createElement('p'); p.textContent = `${name} · ${g ? '±' + Math.round(gAcc) + ' מ\'' : 'בלי GPS'} · ${o && o.absolute ? o.heading.toFixed(0) + '°' : 'בלי כיוון'}`; L.appendChild(p);
      const im = document.createElement('img'); im.alt = name; im.src = trackUrl(URL.createObjectURL(img)); L.appendChild(im);
      const dl = (blob, fn, label) => { const b = document.createElement('button'); b.className = 's'; b.textContent = label; b.onclick = () => { const a = document.createElement('a'); const u = URL.createObjectURL(blob); a.href = u; a.download = fn; a.click(); setTimeout(() => { try { URL.revokeObjectURL(u); } catch (e) {} }, 60000); }; L.appendChild(b); };
      dl(img, name, 'הורד תמונה'); dl(json, name.replace('.jpg', '.json'), 'הורד קובץ נתונים');
      if (navigator.canShare && navigator.canShare({ files: [img] })) { const b = document.createElement('button'); b.className = 's'; b.textContent = 'שתף שניהם';
        b.onclick = () => navigator.share({ files: [img, new File([json], name.replace('.jpg', '.json'), { type: 'application/json' })], title: name }).catch(() => {}); L.appendChild(b); }
    } catch (e) { set('gps', 'שגיאה בעיבוד קובץ', 'bad'); }
  };
  drawCompass();
})();
