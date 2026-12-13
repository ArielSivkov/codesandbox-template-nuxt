/* 64-map.js – מפה מלאה שאפשר ללחוץ עליה (לבקשת אריאל, 23.11.2026)
 * לחיצה על המפה המוקטנת (העיגול) פותחת מפה מלאה של כל העולם (אריחי רסטר של OSM/CARTO, נטענים רק כשהמפה פתוחה).
 * גרירה = הזזה, צביטה/גלגלת/＋− = זום, הקשה = בחירת נקודה → "ללכת לכאן" (הדמות קופצת), "מבט מלמעלה" (העין הגדולה), גוגל מפות.
 * קואורדינטות: סצנה → מסגרת הדגימה (toITM) → ITM אמיתי (+sampleOffset) → WGS84 (itm.js). בכיוון ההפוך לקפיצה.
 * מחוץ לישראל: אין עדיין עולם תלת־ממד – המפה מראה, הקפיצה מודיעה (שלב המנוע הגלובלי).
 * ?maptiles=<url עם {z}/{x}/{y}> מחליף מקור אריחים. ?map=0 מכבה.
 * ווים להרחבה (נוספו 23.11.2026 עבור 68-map-layers.js, שינוי מינימלי):
 *   M.layers = [f(ctx, view)] – נקראות אחרי ציור האריחים ולפני הסיכות; view = { w, h, zi, sc, cxp, cyp, toPx(lat, lon) }.
 *   M.onTap(ll, px, py, dbl) – נקרא בכל הקשה; מחזיר true = ההקשה טופלה (בלי בחירת נקודה/זום כפול).
 *   M.pxToLL, M.zoomAt, M.el – גישה לקריאה/הזזה מהמודול המרחיב.
 */
(function () {
  if (typeof location === 'undefined' || typeof document === 'undefined' || typeof window === 'undefined' || typeof YZW === 'undefined') return;
  let _search = '';
  try { _search = location && typeof location.search === 'string' ? location.search : ''; } catch (_) { _search = ''; }
  if (/[?&]map=0\b/.test(_search)) return;
  const qs = new URLSearchParams(_search);
  const rawSrc = qs.get('maptiles');
  const SRC = (rawSrc && /^https?:\/\//i.test(rawSrc.trim())) ? rawSrc.trim() : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';
  const ATTR = '© OpenStreetMap contributors · © CARTO';
  const TS = 256, MAXZ = 19, MINZ = 2;
  const IL = { E0: 100000, E1: 300000, N0: 350000, N1: 820000 };   // תחום רשת ישראל (גס) – שם יש עולם תלת־ממד
  const esc = s => (s == null || typeof s === 'symbol') ? '' : String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const css = document.createElement('style'); css.id = 'yzMapCss'; css.textContent = `
#yzMap{position:fixed;inset:0;z-index:44;background:#e8e4da;display:none;touch-action:none}
#yzMap.open{display:block}
body.yz-map-open #yzw-version-badge,body.yz-map-open #yzw-version-panel,body.yz-map-open #yzw-spacex-a27-pill,body.yz-map-open #yzw-spacex-a27-drawer{display:none!important}
#yzMap canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#yzMap .tb{position:absolute;top:calc(env(safe-area-inset-top) + 8px);right:8px;left:8px;display:flex;gap:6px;align-items:center;direction:rtl;pointer-events:none}
#yzMap .tb>*{pointer-events:auto}
#yzMap .tb h2{margin:0;font-size:15px;flex:1;color:#0d1420;text-shadow:0 1px 0 #fff8}
#yzMap .zm{position:absolute;left:10px;top:calc(env(safe-area-inset-top) + 64px);display:flex;flex-direction:column;gap:6px}
#yzMap .zm .btn{width:46px;height:46px;font-size:22px;padding:0}
#yzMap .at{position:absolute;left:6px;bottom:calc(env(safe-area-inset-bottom) + 4px);font-size:10px;color:#333;background:#fffb;border-radius:6px;padding:1px 6px;direction:ltr}
#yzMap .pk{position:absolute;right:8px;left:8px;bottom:calc(env(safe-area-inset-bottom) + 24px);max-width:440px;margin-inline-start:auto;background:rgba(12,20,32,.95);color:#eef3f8;border:1px solid #ffffff26;border-radius:14px;padding:8px 10px;display:none;direction:rtl;box-shadow:0 8px 24px #0008}
#yzMap .pk .c{font:11px ui-monospace,monospace;direction:ltr;text-align:right;color:#a3b3c5;margin-bottom:6px}
#yzMap .pk .r{display:flex;gap:6px;flex-wrap:wrap}
#yzMap .pk .n{font-size:11px;color:#f6cf7f;margin-top:4px}
`; try { if (document.head) document.head.appendChild(css); } catch (_) {}

  const M = { lat: 31.80, lon: 34.65, z: 15, open: false, pick: null, tiles: new Map(), ptrs: new Map(), drag: null, pinch: null, dirty: true, layers: [], onTap: null };
  try { window.YZMap = M; } catch (_) { /* frozen window */ }
  let W, el, cv, cx, pk, eyeTimer = null;

  // ----- מרקטור
  const clampLat = lat => Math.max(-85.05112878, Math.min(85.05112878, Number.isFinite(lat) ? lat : 0));
  const lon2x = (lon, z) => ((Number.isFinite(lon) ? lon : 0) + 180) / 360 * TS * 2 ** z;
  const lat2y = (lat, z) => { const s = Math.sin(clampLat(lat) * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TS * 2 ** z; };
  const x2lon = (x, z) => x / (TS * 2 ** z) * 360 - 180;
  const y2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / (TS * 2 ** z); return 180 / Math.PI * Math.atan(Math.sinh(n)); };

  // ----- סצנה ⇄ WGS84
  function sceneToLL(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const c = W && W.coords; if (!c || typeof c.toITM !== 'function' || typeof c.itmToWgs84 !== 'function') return null;
    try {
      const s = c.toITM(x, z); if (!s || !Number.isFinite(s.E) || !Number.isFinite(s.N)) return null;
      const o = c.sampleOffset || { dE: 0, dN: 0 };
      const ll = c.itmToWgs84(s.E + o.dE, s.N + o.dN);
      return (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lon)) ? ll : null;
    } catch (_) { return null; }
  }
  function llToSample(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const c = W && W.coords; if (!c || typeof c.wgs84ToItm !== 'function') return null;
    try {
      const t = c.wgs84ToItm(lat, lon); if (!t || !Number.isFinite(t.E) || !Number.isFinite(t.N)) return null;
      const o = c.sampleOffset || { dE: 0, dN: 0 };
      return { E: t.E - o.dE, N: t.N - o.dN, trueE: t.E, trueN: t.N };
    } catch (_) { return null; }
  }

  // ----- אריחים
  function tileURL(z, x, y) { const zi = Number.isFinite(z) ? Math.max(0, Math.min(MAXZ, Math.floor(z))) : 0; const n = 2 ** zi; const xi = Number.isFinite(x) ? (((Math.floor(x) % n) + n) % n) : 0; const yi = Number.isFinite(y) ? Math.max(0, Math.min(n - 1, Math.floor(y))) : 0; const sIdx = (((xi + yi) % 4) + 4) % 4; return SRC.replace('{s}', 'abcd'[sIdx]).replace('{z}', zi).replace('{x}', xi).replace('{y}', yi); }
  function tile(z, x, y) {
    const n = 2 ** z; x = ((x % n) + n) % n;
    const k = z + '/' + x + '/' + y; let t = M.tiles.get(k);
    if (!t) { t = { img: new Image(), ok: false }; t.img.crossOrigin = 'anonymous'; t.img.onload = () => { t.ok = true; M.dirty = true; }; t.img.onerror = () => { t.bad = true; }; t.img.src = tileURL(z, x, y); M.tiles.set(k, t);
      if (M.tiles.size > 400) { for (const kk of M.tiles.keys()) { M.tiles.delete(kk); if (M.tiles.size < 300) break; } } }
    else { M.tiles.delete(k); M.tiles.set(k, t); }
    return t;
  }
  function parentImg(z, x, y) { for (let d = 1; d <= 4 && z - d >= 0; d++) { const k = (z - d) + '/' + (x >> d) + '/' + (y >> d), t = M.tiles.get(k); if (t && t.ok) return { t, d, sx: (x & ((1 << d) - 1)) * TS / 2 ** d, sy: (y & ((1 << d) - 1)) * TS / 2 ** d }; } return null; }

  function draw() {
    if (!M.open || !cv || !cx) return; M.dirty = false;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (!(w > 0 && h > 0)) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.fillStyle = '#e8e4da'; cx.fillRect(0, 0, w, h);
    const mz = Number.isFinite(M.z) ? Math.max(MINZ, Math.min(MAXZ, M.z)) : 15;
    const mlat = Number.isFinite(M.lat) ? clampLat(M.lat) : 31.80, mlon = Number.isFinite(M.lon) ? M.lon : 34.65;
    M.z = mz; M.lat = mlat; M.lon = mlon;
    const zi = Math.max(0, Math.min(MAXZ, Math.floor(mz))), sc = 2 ** (mz - zi);
    const cxp = lon2x(mlon, zi), cyp = lat2y(mlat, zi);
    const x0 = Math.floor((cxp - w / 2 / sc) / TS), x1 = Math.floor((cxp + w / 2 / sc) / TS), y0 = Math.max(0, Math.floor((cyp - h / 2 / sc) / TS)), y1 = Math.min(2 ** zi - 1, Math.floor((cyp + h / 2 / sc) / TS));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const sx = (tx * TS - cxp) * sc + w / 2, sy = (ty * TS - cyp) * sc + h / 2, sz = TS * sc + 0.5, t = tile(zi, tx, ty);
      if (t.ok) cx.drawImage(t.img, sx, sy, sz, sz);
      else { const p = parentImg(zi, ((tx % 2 ** zi) + 2 ** zi) % 2 ** zi, ty); if (p) cx.drawImage(p.t.img, p.sx, p.sy, TS / 2 ** p.d, TS / 2 ** p.d, sx, sy, sz, sz); }
    }
    const toPx = (lat, lon) => ({ x: (lon2x(lon, zi) - cxp) * sc + w / 2, y: (lat2y(lat, zi) - cyp) * sc + h / 2 });
    for (const f of M.layers) { try { cx.save(); f(cx, { w, h, zi, sc, cxp, cyp, toPx }); } catch (e) { console.warn('map layer', e); } finally { cx.restore(); } }   // וו שכבות (68-map-layers)
    // בית
    if (W && W.home && W.coords && W.coords.toScene) { const s = W.coords.toScene(W.home.E, W.home.N); const ll = (s && Number.isFinite(s.x) && Number.isFinite(s.z)) ? sceneToLL(s.x, s.z) : null; if (ll) { const p = toPx(ll.lat, ll.lon); cx.font = '20px system-ui'; cx.textAlign = 'center'; cx.fillText('🏠', p.x, p.y + 7); } }
    // נקודה שנבחרה
    if (M.pick) { const p = toPx(M.pick.lat, M.pick.lon); cx.fillStyle = '#e53935'; cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.arc(p.x, p.y - 16, 9, 0, Math.PI * 2); cx.moveTo(p.x - 7, p.y - 11); cx.lineTo(p.x, p.y); cx.lineTo(p.x + 7, p.y - 11); cx.fill(); cx.stroke(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(p.x, p.y - 16, 3.5, 0, Math.PI * 2); cx.fill(); }
    // השחקן
    const me = W && W.player && W.player.pos && sceneToLL(W.player.pos.x, W.player.pos.z);
    if (me) { const p = toPx(me.lat, me.lon), S = W.G27 && W.G27.S, hd = S ? (S.mode === 'car' && S.car ? S.car.h : S.mode === 'heli' && S.heli ? S.heli.h : (S.heading || 0)) : 0;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(Math.PI - (Number.isFinite(hd) ? hd : 0)); cx.fillStyle = '#1e88e5'; cx.strokeStyle = '#fff'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(0, -13); cx.lineTo(10, 10); cx.lineTo(0, 4); cx.lineTo(-10, 10); cx.closePath(); cx.stroke(); cx.fill(); cx.restore(); }
  }

  function loop() { if (!M.open) { M.looping = false; return; } if (M.dirty) draw(); requestAnimationFrame(loop); }
  function startLoop() { if (M.looping) return; M.looping = true; requestAnimationFrame(loop); }

  function zoomAt(nz, px, py) {
    if (!cv || !Number.isFinite(nz) || !Number.isFinite(px) || !Number.isFinite(py)) return;
    const curZ = Number.isFinite(M.z) ? Math.max(MINZ, Math.min(MAXZ, M.z)) : 15;
    const curLat = Number.isFinite(M.lat) ? clampLat(M.lat) : 31.80;
    const curLon = Number.isFinite(M.lon) ? M.lon : 34.65;
    nz = Math.max(MINZ, Math.min(MAXZ, nz)); const w = cv.clientWidth, h = cv.clientHeight;
    const gx = lon2x(curLon, curZ) + (px - w / 2), gy = lat2y(curLat, curZ) + (py - h / 2);   // נקודה תחת האצבע נשארת במקום
    const lonP = x2lon(gx, curZ), latP = y2lat(gy, curZ); M.z = nz;
    M.lon = x2lon(lon2x(lonP, M.z) - (px - w / 2), M.z); M.lat = clampLat(y2lat(lat2y(latP, M.z) - (py - h / 2), M.z)); M.dirty = true;
  }
  function pan(dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const curZ = Number.isFinite(M.z) ? Math.max(MINZ, Math.min(MAXZ, M.z)) : 15;
    const curLat = Number.isFinite(M.lat) ? clampLat(M.lat) : 31.80;
    const curLon = Number.isFinite(M.lon) ? M.lon : 34.65;
    M.z = curZ; M.lon = x2lon(lon2x(curLon, curZ) - dx, curZ); M.lat = Math.max(-85, Math.min(85, y2lat(lat2y(curLat, curZ) - dy, curZ))); M.dirty = true;
  }
  function pxToLL(px, py) {
    const curZ = Number.isFinite(M.z) ? Math.max(MINZ, Math.min(MAXZ, M.z)) : 15;
    const curLat = Number.isFinite(M.lat) ? clampLat(M.lat) : 31.80;
    const curLon = Number.isFinite(M.lon) ? M.lon : 34.65;
    if (!cv || !Number.isFinite(px) || !Number.isFinite(py)) return { lat: curLat, lon: curLon };
    const w = cv.clientWidth, h = cv.clientHeight;
    return { lat: clampLat(y2lat(lat2y(curLat, curZ) + py - h / 2, curZ)), lon: x2lon(lon2x(curLon, curZ) + px - w / 2, curZ) };
  }

  function choose(ll) {
    let rawLat, rawLon;
    try { rawLat = ll && ll.lat; rawLon = ll && ll.lon; } catch (_) { return; }
    if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon) || !pk) return;
    const normLon = (((rawLon + 180) % 360) + 360) % 360 - 180;
    M.pick = { lat: clampLat(rawLat), lon: normLon }; M.dirty = true; const s = llToSample(M.pick.lat, M.pick.lon);
    const inIL = s && s.trueE > IL.E0 && s.trueE < IL.E1 && s.trueN > IL.N0 && s.trueN < IL.N1;
    const sc = inIL && W && W.coords && W.coords.toScene ? W.coords.toScene(s.E, s.N) : null, B = W && W.G27 && W.G27.W && W.G27.W.bounds;
    const inWorld = !!(sc && B && sc.x >= B.minx && sc.x <= B.maxx && sc.z >= B.minz && sc.z <= B.maxz);   // אותה בדיקה כמו GPS (game.js spawnAtLatLon)
    const gmUrl = s && inIL && window.ITM && typeof window.ITM.govmapUrl === 'function' ? window.ITM.govmapUrl(s.trueE, s.trueN) : null;
    pk.innerHTML = `<div class="c">${M.pick.lat.toFixed(5)}, ${M.pick.lon.toFixed(5)}${s && inIL ? ` · ITM ${Math.round(s.trueE)}/${Math.round(s.trueN)}` : ''}</div>
      <div class="r"><button class="btn pri" id="yzMapGo">🚶 ללכת לכאן</button><button class="btn" id="yzMapEye">👁 מבט מלמעלה</button>
      ${gmUrl ? `<a class="btn" target="_blank" rel="noopener" href="${gmUrl}" style="text-decoration:none;display:inline-flex;align-items:center">🗺 GovMap</a>` : ''}
      <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${M.pick.lat.toFixed(6)},${M.pick.lon.toFixed(6)}" style="text-decoration:none;display:inline-flex;align-items:center">🧭 גוגל מפות</a><button class="btn" id="yzMapPkX">✕</button></div>
      ${inWorld ? '' : `<div class="n">🌍 ${inIL ? 'כאן עוד לא נטען עולם תלת־ממד (מחוץ לאזור הנתונים)' : 'כאן עוד אין עולם תלת־ממד – יגיע עם המנוע הגלובלי'}. המפה עצמה מכסה את כל העולם.</div>`}`;
    pk.style.display = 'block';
    pk.querySelector('#yzMapPkX').onclick = () => { M.pick = null; pk.style.display = 'none'; M.dirty = true; };
    const go = pk.querySelector('#yzMapGo'), eye = pk.querySelector('#yzMapEye');
    if (!inWorld) { go.disabled = true; eye.disabled = true; return; }
    go.onclick = () => { M.close(); if (!W) return; if (window.YZChess && YZChess.seated && YZChess.leave) YZChess.leave(); const G = W.G27; if (G && G.S && G.S.inside) G.exitInterior(); if (YZW.mode() !== 'walk') YZW.setMode('walk', true, { x: sc.x, y: 0, z: sc.z }); YZW.placeAt(s.E, s.N, G && G.S ? G.S.heading : 0); YZW.syncURL && YZW.syncURL(); YZW.notice('🚶 קפצת לנקודה במפה', { kind: 'info', ms: 1800 }); };
    eye.onclick = () => { M.close(); if (!W || !W.coords || !W.coords.toScene) return; if (window.YZChess && YZChess.seated && YZChess.leave) YZChess.leave(); const G = W.G27; if (G && G.S && G.S.inside) G.exitInterior(); const p = W.coords.toScene(s.E, s.N); if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return; YZW.setMode('dev'); if (eyeTimer) clearTimeout(eyeTimer); eyeTimer = setTimeout(() => { eyeTimer = null; if (window.YZDev) { YZDev.D.tx = p.x; YZDev.D.tz = p.z; YZDev.D.dist = Math.max(YZDev.D.dist || 0, 300); } if (W && W.G27 && W.G27.W && W.G27.W.update) W.G27.W.update(p.x, p.z, 40); }, 60); };
  }

  function open() {
    if (!el || !pk || !W || !W.coords || !W.coords.itmToWgs84) { if (window.YZW && YZW.notice) YZW.notice('המפה עוד נטענת…', { kind: 'info', ms: 1500 }); return; }
    try { if (window.YZW && typeof YZW.closeSheet === 'function') YZW.closeSheet(); } catch (_) {}
    try { if (window.YZAcct && typeof YZAcct.close === 'function') YZAcct.close(); } catch (_) {}
    try { if (window.YZMP && typeof YZMP.close === 'function') YZMP.close(); } catch (_) {}
    try { if (window.YZW_VersionHUD && typeof YZW_VersionHUD.closePanel === 'function') YZW_VersionHUD.closePanel(); } catch (_) {}
    try { if (window.ESH27UnifiedSuite && typeof ESH27UnifiedSuite.closeHud === 'function') ESH27UnifiedSuite.closeHud(); } catch (_) {}
    try { if (window.G27NPC && G27NPC.ui && typeof G27NPC.ui.close === 'function') G27NPC.ui.close(); } catch (_) {}
    ['menu', 'env', 'mine', 'card'].forEach(id => { const e = document.getElementById(id); if (e) e.style.display = 'none'; });
    if (document.body && document.body.classList) document.body.classList.remove('yz-card-open');
    const mr = document.getElementById('yzMore'), mb = document.getElementById('yzMoreB');
    if (mr) mr.classList.remove('open'); if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
    let me = null; try { me = W.player && W.player.pos ? sceneToLL(W.player.pos.x, W.player.pos.z) : null; } catch (_) { me = null; }
    if (me) { M.lat = clampLat(me.lat); M.lon = me.lon; }
    M.open = true; try { el.classList.add('open'); } catch (_) {} try { if (document.body && document.body.classList) document.body.classList.add('yz-map-open'); } catch (_) {} try { pk.style.display = M.pick ? 'block' : 'none'; } catch (_) {} M.dirty = true; try { startLoop(); } catch (_) {}
  }
  function close() { M.open = false; try { if (el && el.classList) el.classList.remove('open'); } catch (_) {} try { if (document.body && document.body.classList) document.body.classList.remove('yz-map-open'); } catch (_) {} M.ptrs.clear(); M.drag = M.pinch = null; }
  M.openMap = open; M.close = close; M.choose = choose; M.sceneToLL = sceneToLL; M.llToSample = llToSample; M.pxToLL = pxToLL; M.zoomAt = zoomAt;

  function ui() {
    if (!css.isConnected && document.head) document.head.appendChild(css);
    const oldEl = document.getElementById('yzMap'); if (oldEl) oldEl.remove();
    el = document.createElement('div'); el.id = 'yzMap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'מפה');
    el.innerHTML = `<canvas></canvas><div class="tb"><button class="btn" id="yzMapX" aria-label="סגירה">✕</button><h2>🗺 מפה · הקישו על נקודה</h2><button class="btn" id="yzMapMe" aria-label="למיקום שלי">◎</button></div>
      <div class="zm"><button class="btn" id="yzMapZi" aria-label="הגדלה">＋</button><button class="btn" id="yzMapZo" aria-label="הקטנה">－</button></div><div class="pk"></div><div class="at">${esc(ATTR)}</div>`;
    if (document.body) document.body.appendChild(el); M.el = el; cv = el.querySelector('canvas'); cx = cv && cv.getContext ? cv.getContext('2d') : null; pk = el.querySelector('.pk');
    if (!cv) return;
    el.querySelector('#yzMapX').onclick = () => M.close();
    el.querySelector('#yzMapMe').onclick = () => { if (!W || !W.player || !W.player.pos) return; const me = sceneToLL(W.player.pos.x, W.player.pos.z); if (me) { M.lat = me.lat; M.lon = me.lon; if (M.z < 15) M.z = 15; M.dirty = true; } };
    el.querySelector('#yzMapZi').onclick = () => zoomAt(Math.round(M.z) + 1, cv.clientWidth / 2, cv.clientHeight / 2);
    el.querySelector('#yzMapZo').onclick = () => zoomAt(Math.round(M.z) - 1, cv.clientWidth / 2, cv.clientHeight / 2);
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(M.z - Math.sign(e.deltaY) * 0.5, e.offsetX, e.offsetY); }, { passive: false });
    let lastTap = 0;
    cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (er) { /* */ } M.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (M.ptrs.size === 1) M.drag = { x: e.offsetX, y: e.offsetY, x0: e.offsetX, y0: e.offsetY, t: performance.now(), moved: false };
      else if (M.ptrs.size === 2) { const [a, b] = [...M.ptrs.values()]; M.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: M.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; if (M.drag) M.drag.moved = true; } });
    cv.addEventListener('pointermove', e => { if (!M.ptrs.has(e.pointerId)) return; M.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (M.pinch && M.ptrs.size >= 2) { const [a, b] = [...M.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        pan(mx - M.pinch.mx, my - M.pinch.my); M.pinch.mx = mx; M.pinch.my = my; zoomAt(M.pinch.z + Math.log2(Math.max(d, 1) / Math.max(M.pinch.d, 1)), mx, my); }
      else if (M.drag) { const d = M.drag; if (Math.hypot(e.offsetX - d.x0, e.offsetY - d.y0) > 8) d.moved = true; if (d.moved) pan(e.offsetX - d.x, e.offsetY - d.y); d.x = e.offsetX; d.y = e.offsetY; } });
    const up = e => { const d = M.drag; M.ptrs.delete(e.pointerId); if (M.ptrs.size < 2) M.pinch = null;
      if (M.ptrs.size === 1 && d) { const r = [...M.ptrs.values()][0]; d.x = r.x; d.y = r.y; d.moved = true; }
      if (M.ptrs.size === 0) {
        M.drag = null;
        if (d && !d.moved && performance.now() - d.t < 500 && e.type === 'pointerup') { const now = performance.now();
          const dbl = now - lastTap < 300, ll = pxToLL(e.offsetX, e.offsetY);
          let handled = false;
          try { handled = !!(M.onTap && M.onTap(ll, e.offsetX, e.offsetY, dbl)); } catch (err) { console.warn('map onTap', err); }
          if (!handled) { if (dbl) zoomAt(M.z + 1, e.offsetX, e.offsetY); else choose(ll); } lastTap = now; }   // וו הקשה (68-map-layers)
      } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    M._onResize = () => { M.dirty = true; };
    M._onKey = e => { if (M.open && (e.code === 'Escape' || e.key === 'Escape')) { if (!(M.onEsc && M.onEsc())) M.close(); e._yzHandled = true; e.stopImmediatePropagation(); } };
    M._onBlur = () => { M.ptrs.clear(); M.drag = M.pinch = null; };
    M._onVis = () => { if (document.hidden) M._onBlur(); };
    if (typeof addEventListener === 'function') {
      addEventListener('resize', M._onResize);
      addEventListener('orientationchange', M._onResize);
      addEventListener('keydown', M._onKey, true);
      addEventListener('blur', M._onBlur);
    }
    document.addEventListener('visibilitychange', M._onVis);
  }

  const mapDef = {
    id: 'map', name: 'מפה מלאה (לחיצה על המפה המוקטנת)', dept: 'integration', order: 64,
    init(world) {
      mapDef.dispose();
      W = world; ui();
      const mm = document.getElementById('mm'); if (mm) { mm.setAttribute('role', 'button'); mm.setAttribute('aria-label', 'פתיחת מפה מלאה'); mm.title = 'מפה מלאה'; mm.addEventListener('click', open); }
      M.mmClick = open;
    },
    update(dt) { const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 0; if (M.open && (M.acc = (Number.isFinite(M.acc) ? M.acc : 0) + safeDt) > 0.5) { M.acc = 0; M.dirty = true; } },
    dispose() {
      if (eyeTimer) { try { clearTimeout(eyeTimer); } catch (_) {} eyeTimer = null; }
      try { const mm = document.getElementById('mm'); if (mm) mm.removeEventListener('click', open); } catch (_) {}
      if (typeof removeEventListener === 'function') {
        if (M._onResize) {
          try { removeEventListener('resize', M._onResize); } catch (_) {}
          try { removeEventListener('orientationchange', M._onResize); } catch (_) {}
        }
        if (M._onKey) { try { removeEventListener('keydown', M._onKey, true); } catch (_) {} }
        if (M._onBlur) { try { removeEventListener('blur', M._onBlur); } catch (_) {} }
      }
      M._onResize = null; M._onKey = null; M._onBlur = null;
      if (M._onVis) { const vf = M._onVis; M._onVis = null; try { document.removeEventListener('visibilitychange', vf); } catch (_) {} }
      try { close(); } catch (_) {} M.pick = null; M.looping = false; M.acc = 0; M.tiles.clear();
      if (el) { const cur = el; el = null; M.el = null; cv = null; cx = null; pk = null; try { cur.remove(); } catch (_) {} }
      try { if (css.isConnected) css.remove(); } catch (_) {}
      W = null;
    },
  };
  try { if (typeof YZW.register === 'function') YZW.register(mapDef); } catch (_) {}
})();
