/**
 * עולם 27 — Adapter 49: מצב "מטה אשדוד" (?scene=ashdod-hq) · v0.1
 * כלי שליטה ומודיעין אסטרטגי לאזור: תוכניות אמיתיות מ-iPlan (מטרופול, התחדשות עירונית, אזורי תעשייה),
 * כרטיסי מוקדי חדשנות ותעסוקה (כל כרטיס עם מקור או "לא מאומת"; בלי אתרים ביטחוניים), הצללה חורף/קיץ ומדידה.
 * נתונים: data/intel/ashdod-hq.json (נבנה ב-twin/pipeline/build_ashdod_hq.py, שליפה מ-13.12.2026), פוליגונים ב-ITM אמיתי.
 * בלי ?scene=ashdod-hq המתאם לא נרשם בכלל (רק PURE נחשף לבדיקות). קובץ חדש בלבד: לא נוגע ב-world.js.
 */
(function (root) {
  'use strict';
  const _search = (() => { try { return root.location ? root.location.search : ''; } catch (_) { return ''; } })();
  const ACTIVE = /[?&]scene=ashdod-hq\b/.test(_search);

  const CAT = {
    metropol: { he: 'מטרופול – רובע החדשנות', ic: '🏙', c: '#ffb020', fill: 0xffb020 },
    renewal: { he: 'התחדשות עירונית', ic: '♻', c: '#c86bff', fill: 0xc86bff },
    industry: { he: 'אזורי תעשייה', ic: '🏭', c: '#3fb6ff', fill: 0x3fb6ff },
  };
  const CAT_ORDER = ['metropol', 'renewal', 'industry'];
  const SECURITY = ['בסיס', 'צבא', 'צה"ל', 'צהל', 'אלבט', 'אלביט', 'תע"ש', 'רפאל', 'ביטחוני', 'בטחוני', 'חיל '];
  const SUN = { winter: '2026-12-21', summer: '2026-06-21' };

  // ---- פונקציות טהורות (נבדקות ב-tools/test-ashdod-hq.js)
  const PURE = {
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    safeUrl: u => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : null),
    area: pts => { let a = 0; const n = (pts || []).length; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; a += p.x * q.z - q.x * p.z; } return Math.abs(a / 2); },
    pathLen: pts => { let L = 0; for (let i = 1; i < (pts || []).length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return L; },
    pip: (x, z, rings) => { let c = false; for (const r of rings || []) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const A = r[i], B = r[j]; if ((A.z > z) !== (B.z > z) && x < (B.x - A.x) * (z - A.z) / (B.z - A.z) + A.x) c = !c; } return c; },
    fmtInt: v => Math.round(Number(v) || 0).toLocaleString('he-IL'),
    fmtLen: m => (m >= 1000 ? (m / 1000).toFixed(2) + ' ק״מ' : Math.round(m) + ' מ׳'),
    fmtArea: m2 => Math.round(m2).toLocaleString('he-IL') + ' מ״ר · ' + (m2 / 1000).toFixed(1) + ' דונם',
    shadowLen: (h, elevDeg) => (Number.isFinite(elevDeg) && elevDeg > 0.5 ? h / Math.tan(elevDeg * Math.PI / 180) : Infinity),
    sunPreset: (season, hh) => ({ ymd: SUN[season] || SUN.winter, min: Math.max(0, Math.min(23, hh | 0)) * 60 }),
    isSecurity: t => SECURITY.some(w => String(t || '').includes(w)),
    quant: q => {
      const o = []; if (!q) return o;
      const L = { emp: 'שטח תעסוקה', com: 'שטח מסחר', pub: 'שטח מבני ציבור' };
      for (const k of ['emp', 'com', 'pub']) if (q[k]) o.push(`${L[k]}: ${q[k] > 0 ? '+' : ''}${PURE.fmtInt(q[k])} מ״ר`);
      if (q.units) o.push(`יחידות דיור: ${q.units > 0 ? '+' : ''}${PURE.fmtInt(q.units)}`);
      return o;
    },
    plansOf: (plans, cat) => (plans || []).filter(p => (p.cats || []).includes(cat)),
    mainCat: p => CAT_ORDER.find(c => (p.cats || []).includes(c)) || 'renewal',
    hubLocated: h => !!h && Number.isFinite(h.lat) && Number.isFinite(h.lon) && h.loc !== 'none',
    // גובה שכבת תוכנית: 1.5 מ' מעל הנקודה הגבוהה שנדגמה בקרקע, ולא יורד אף פעם (אריח קרקע שעוד לא נטען מחזיר 0).
    layerY: (prev, groundMax) => Math.max(Number.isFinite(prev) ? prev : 0, (Number.isFinite(groundMax) ? Math.max(0, groundMax) : 0) + 1.5),
    // שכבה "נקברה": הקרקע שמתחתיה נטענה אחרי הבנייה, והיא גבוהה מהשכבה ביותר ממטר.
    buried: (builtY, groundMax) => Number.isFinite(builtY) && Number.isFinite(groundMax) && groundMax + 1.5 - builtY > 1,
    // שם קצר לתגית: חותכים בין מילים ומוסיפים "…" (לא באמצע מילה).
    short: (t, n) => { t = String(t == null ? '' : t).trim(); if (t.length <= n) return t; const c = t.slice(0, n + 1), i = c.lastIndexOf(' '); return (i > n * 0.5 ? c.slice(0, i) : t.slice(0, n)).replace(/[\s,.\-–:]+$/, '') + '…'; },
    // תגית בגובה קבוע בפיקסלים (sizeAttenuation=false: הסקאלה היא יחס לגובה המסך). fov במעלות, viewH = גובה התמונה בפיקסלים.
    labelScale: (px, fov, viewH) => px * 2 * Math.tan((Number.isFinite(fov) ? fov : 60) * Math.PI / 360) / Math.max(200, Number.isFinite(viewH) ? viewH : 768),
    // תגיות שעולות זו על זו: עוברים לפי חשיבות (pr), ומסתירים תגית שחופפת לתגית שכבר מוצגת. rects: {x,y,w,h,pr,on} בפיקסלים.
    declutter: rects => { const keep = [], out = rects.map(() => false);
      for (const i of rects.map((r, i) => i).sort((a, b) => rects[b].pr - rects[a].pr || a - b)) { const r = rects[i]; if (!r.on) continue;
        if (keep.every(k => Math.abs(k.x - r.x) * 2 >= k.w + r.w + 6 || Math.abs(k.y - r.y) * 2 >= k.h + r.h + 4)) { keep.push(r); out[i] = true; } }
      return out; },
    // הלוח מכסה coverPx פיקסלים מימין: בכמה מטרים להזיז ימינה את נקודת המבט, כדי שהנושא יהיה במרכז השטח הפנוי.
    viewShift: (dist, fov, viewH, coverPx) => { const v = coverPx / 2 * dist * 2 * Math.tan(fov * Math.PI / 360) / viewH; return Number.isFinite(v) && v > 0 ? v : 0; },
    // ימין המסך על הקרקע, לפי כיוון המצלמה (40-dev: המצלמה מביטה לכיוון (sin yaw, cos yaw); ימין = כיוון המבט × למעלה).
    screenRight: yaw => ({ x: -Math.cos(yaw), z: Math.sin(yaw) }),
    // לאן לכוון את המצלמה (מרחק dist, הטיה tilt במעלות) כדי שהנקודה p תופיע בפיקסל (px,py) במסך w×h. קרקע שטוחה.
    aimAt: (p, px, py, yaw, dist, tilt, fov, w, h) => {
      const t = tilt * Math.PI / 180, k = Math.tan(fov * Math.PI / 360) * 2 / h, a = Math.atan((h / 2 - py) * k), alt = dist * Math.sin(t); if (!(t - a > 0.05)) return { x: p.x, z: p.z };
      const f = alt / Math.tan(t - a) - alt / Math.tan(t), side = (px - w / 2) * k * alt / Math.sin(t - a) * Math.cos(a), r = PURE.screenRight(yaw);
      return { x: p.x - Math.sin(yaw) * f - r.x * side, z: p.z - Math.cos(yaw) * f - r.z * side };
    },
    // סיבוב בדרך הקצרה (בין -π ל-π), והתקדמות המעוף (אותה נוסחה כמו D.fly ב-40-dev), כדי שהסיבוב ילך יחד עם התנועה.
    turnBy: (from, to) => { const d = to - from; return Math.atan2(Math.sin(d), Math.cos(d)); },
    flyEase: t => { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 2 * t ** 2 : 1 - (-2 * t + 2) ** 2 / 2; },
    // משפט הגבהים לפי מה שבאמת נטען בדף (meta = window.YZ_SEAN_HEIGHTS; חסר = קובץ הגבהים המדודים לא נטען)
    heightsNote: meta => (meta && meta.count > 0
      ? `גבהים: ${PURE.fmtInt(meta.count)} בניינים בעיר נמדדו משכבה 13 ב-GIS של עיריית אשדוד (מקור אחד, לא אומת בשטח); השאר משוערים.`
      : 'גבהים: בגרסה הזו כל גבהי הבניינים משוערים (כלל אצבע לפי סוג הבניין וסביבתו). הטווח (±) והמקור מופיעים בכרטיס של כל בניין.'),
  };
  root.YZAshdodHQ = { PURE, CAT, ACTIVE };
  if (!ACTIVE || !root || !root.YZW || typeof root.YZW.register !== 'function') return;

  const DATA_URL = 'data/intel/ashdod-hq.json';   // קבוע בכוונה (בלי פרמטר כתובת)
  const S = { W: null, data: null, on: { metropol: true, renewal: true, industry: true, hubs: true }, tab: 'layers', sel: null, ui: null, grp: null, objs: [], pins: [], mats: [], gen: 0, tos: [], ivs: [], measure: false, L: null, gy: {}, gsN: 0, gsT: 0, labels: [], turn: null };
  const esc = PURE.esc, $ = id => document.getElementById(id);
  const later = (f, ms) => { const t = setTimeout(f, ms); S.tos.push(t); return t; };

  function load() {
    if (S.data) return Promise.resolve(S.data);
    return fetch(DATA_URL, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(d => { S.data = d; return d; });
  }
  const toLocal = (E, N) => { const c = S.W && S.W.coords; const p = c && typeof c.fromRealITM === 'function' ? c.fromRealITM(E, N) : null; return p && Number.isFinite(p.x) ? p : null; };
  function hubPos(h) { if (!PURE.hubLocated(h)) return null; const c = S.W.coords; if (!c || typeof c.wgs84ToItm !== 'function') return null; const it = c.wgs84ToItm(h.lat, h.lon); return it ? toLocal(it.E, it.N) : null; }
  const H = (x, z) => { try { return Math.max(0, S.W.data.H(x, z)); } catch (_) { return 0; } };

  // ---- שכבות בסצנה
  // תגיות וסיכות: צבעים כמו שצוירו (בלי colorSpace הרקע הכהה יצא אפור בהיר), בלי ערפל ובלי מיפוי גוונים.
  function spriteMat(THREE, cv) {
    const t = new THREE.CanvasTexture(cv); if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true, fog: false, toneMapped: false }); S.mats.push(m); return m;
  }
  function labelMat(THREE, text, color) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), fs = 30; g.font = `700 ${fs}px system-ui,sans-serif`;
    const w = Math.min(1024, Math.ceil(g.measureText(text).width) + 28); cv.width = w; cv.height = fs + 20;
    const g2 = cv.getContext('2d'); g2.font = `700 ${fs}px system-ui,sans-serif`; g2.fillStyle = 'rgba(10,14,20,.82)'; g2.fillRect(0, 0, w, cv.height);
    g2.fillStyle = color; g2.fillRect(w - 8, 0, 8, cv.height); g2.fillStyle = '#fff'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.direction = 'rtl'; g2.fillText(text, w / 2 - 4, cv.height / 2 + 1);
    return { m: spriteMat(THREE, cv), aspect: w / cv.height };
  }
  function pinMat(THREE, ic, color, verified) {
    const n = 72, cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d');
    g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 5, 0, Math.PI * 2); g.fillStyle = color; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; if (!verified) g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]);
    g.font = '34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ic, n / 2, n / 2 + 2);
    return spriteMat(THREE, cv);
  }
  function clearScene() {
    if (S.grp) { try { S.grp.parent && S.grp.parent.remove(S.grp); } catch (_) {} S.grp.traverse(o => { try { o.geometry && o.geometry.dispose(); } catch (_) {} }); }
    for (const m of S.mats) { try { m.map && m.map.dispose(); m.dispose(); } catch (_) {} }
    S.grp = null; S.objs = []; S.pins = []; S.mats = []; S.labels = [];
  }
  // ---- שכבה שנבנתה לפני שאריחי הקרקע שמתחתיה נטענו יושבת מתחת לפני השטח, ולא רואים אותה. נמדד בדפדפן ב-27.12.2026, במבט-העל הראשון
  //      של כניסת ההצגה: 13 מ-30 תוכניות, עד 37 מ' מתחת לקרקע, כולל ליבת מטרופול (נראה רק קו דק). לכן: הגובה של כל תוכנית רק עולה (S.gy),
  //      ופעם ב-1.5 שניות בודקים אם הקרקע "עלתה" מעל שכבה שכבר נבנתה; אם כן, בונים מחדש (לכל היותר פעם ב-3 שניות).
  const ringsGround = rings => { let y = 0; for (const r of rings) for (let i = 0; i < r.length; i += Math.max(1, (r.length / 12) | 0)) y = Math.max(y, H(r[i].x, r[i].z)); return y; };
  function groundSync() {
    if (!S.grp || !S.objs.length) return; const now = Date.now(); if (now - S.gsT < 3000) return;
    for (const ob of S.objs) if (PURE.buried(ob.y, ringsGround(ob.rings))) { S.gsT = now; S.gsN++; build(); return; }
  }
  // ---- תגיות שקוראים גם מהמקרן. נמדד 27.12.2026: הכתב בתגיות של התוכניות יצא 6 עד 8 פיקסלים במחשב נייד (לא קריא).
  //      עכשיו הגובה קבוע בפיקסלים בכל גודל מסך, ותגית שעולה על תגית חשובה ממנה מוסתרת עד שמתקרבים.
  //      ברמת הרחוב התגיות והסיכות ריחפו באוויר כפסים מטושטשים: מוצגות רק במבט העיר.
  function labelSync() {
    const W = S.W, cam = W && W.camera, el = W && W.renderer && W.renderer.domElement; if (!cam || !el || !S.grp) return;
    let dev = true; try { dev = root.YZW.mode() === 'dev'; } catch (_) {}
    for (const o of S.grp.children) if (o.userData.pin) o.visible = dev;
    if (!dev) { for (const L of S.labels) L.s.visible = false; return; } if (!S.labels.length) return;
    const r = el.getBoundingClientRect(), small = phone(); if (!(r.width > 0) || !(r.height > 0)) return;
    const rects = S.labels.map(L => { const h = L.h = L.big ? (small ? 23 : 28) : (small ? 18 : 22), k = PURE.labelScale(h, cam.fov, r.height); if (Math.abs(L.s.scale.y - k) > k * 0.01) L.s.scale.set(k * L.aspect, k, 1);
      const v = L.s.position.clone().project(cam); return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, w: h * L.aspect, h, pr: L.pr, on: v.z <= 1 && v.z >= -1 }; });
    PURE.declutter(rects).forEach((v, i) => { S.labels[i].s.visible = v; });
  }
  function build() {
    clearScene();
    const W = S.W, THREE = (W && W.THREE) || root.THREE; if (!W || !THREE || !W.scene || !S.data) return;
    const grp = new THREE.Group(); grp.name = 'yz-ashdod-hq'; grp.renderOrder = 990; grp.userData.aerialKeep = true;   // שכבת תכנון: צריך לראות אותה דווקא מלמעלה (40-dev מסתיר מעל 700 מ')
    const fills = {}, lines = {}, walls = {};
    for (const k of CAT_ORDER) {
      fills[k] = new THREE.MeshBasicMaterial({ color: CAT[k].fill, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
      lines[k] = new THREE.LineBasicMaterial({ color: CAT[k].fill, transparent: true, opacity: 0.95 });
      walls[k] = new THREE.MeshBasicMaterial({ color: CAT[k].fill, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
      S.mats.push(fills[k], lines[k], walls[k]);
    }
    const selMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }); S.mats.push(selMat);
    for (const p of S.data.plans) {
      const k = PURE.mainCat(p); if (!p.cats.some(c => S.on[c])) continue;
      const rings = p.rings.map(r => r.map(([E, N]) => toLocal(E, N)).filter(Boolean)).filter(r => r.length >= 3); if (!rings.length) continue;
      const y = S.gy[p.oid] = PURE.layerY(S.gy[p.oid], ringsGround(rings));
      const sel = S.sel && S.sel.oid === p.oid;
      const shape = new THREE.Shape(rings[0].map(q => new THREE.Vector2(q.x, -q.z)));
      for (const h of rings.slice(1)) shape.holes.push(new THREE.Path(h.map(q => new THREE.Vector2(q.x, -q.z))));
      const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, sel ? selMat : fills[k]); mesh.position.y = y; mesh.renderOrder = 991; mesh.userData.fill = true; mesh.visible = !SH.on; grp.add(mesh);
      for (const r of rings) {
        const lg = new THREE.BufferGeometry().setFromPoints(r.map(q => new THREE.Vector3(q.x, y + 0.3, q.z))); const ln = new THREE.LineLoop(lg, lines[k]); ln.renderOrder = 992; grp.add(ln);
        const wh = p.core ? 40 : 22, pos = [];   // קיר שקוף לאורך הגבול: נראה גם מגובה של כמה קילומטרים
        for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; pos.push(a.x, y, a.z, b.x, y, b.z, b.x, y + wh, b.z, a.x, y, a.z, b.x, y + wh, b.z, a.x, y + wh, a.z); }
        const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const wm = new THREE.Mesh(wg, walls[k]); wm.renderOrder = 993; grp.add(wm);
      }
      S.objs.push({ p, rings, y });
      if (p.core || p.dunam >= 30 || sel) {
        const c = toLocal(p.c[0], p.c[1]); if (c) {
          const txt = (p.core ? '🏙 מטרופול · ' : CAT[k].ic + ' ') + (p.core ? 'הכניסה הדרומית' : PURE.short(p.n.replace(/,?\s*אשדוד\.?$/, ''), phone() ? 22 : 32));
          const L = labelMat(THREE, txt, CAT[k].c), s = new THREE.Sprite(L.m);
          s.scale.set(0.028 * L.aspect, 0.028, 1); s.position.set(c.x, y + (p.core ? 90 : 45), c.z); s.renderOrder = 1001; s.userData.plan = p; grp.add(s);
          const lab = { s, h: 22, aspect: L.aspect, big: !!p.core || sel, pr: (sel ? 2e6 : p.core ? 1e6 : 0) + (p.dunam || 0) }; S.labels.push(lab); S.pins.push({ v: s.position, plan: p, lab });
        }
      }
    }
    if (S.on.hubs) for (const h of S.data.hubs) {
      const pos = hubPos(h); if (!pos) continue; const y = S.gy['h:' + h.id] = Math.max(S.gy['h:' + h.id] || 0, H(pos.x, pos.z));
      const s = new THREE.Sprite(pinMat(THREE, '💡', h.ver ? '#2fd27a' : '#f5c542', h.ver)); s.scale.set(0.05, 0.05, 1); s.position.set(pos.x, y + 55, pos.z); s.renderOrder = 1002; s.userData.pin = true; grp.add(s);
      const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(pos.x, y, pos.z), new THREE.Vector3(pos.x, y + 55, pos.z)]); const lm = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false }); S.mats.push(lm); const pl = new THREE.Line(lg, lm); pl.userData.pin = true; grp.add(pl);
      S.pins.push({ v: s.position, hub: h });
    }
    W.scene.add(grp); S.grp = grp; labelSync();
  }
  function screenPick(cx, cy) {
    const W = S.W; if (!W || !W.camera || !W.renderer) return null; const r = W.renderer.domElement.getBoundingClientRect(); let best = null, bd = 34 * 34;
    let dev = true; try { dev = root.YZW.mode() === 'dev'; } catch (_) {}
    if (dev) for (const q of S.pins) { const v = q.v.clone().project(W.camera), L = q.lab; if (v.z > 1 || v.z < -1) continue; const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height;
      if (L && !(L.s.visible && Math.abs(sx - cx) <= L.h * L.aspect / 2 + 6 && Math.abs(sy - cy) <= L.h / 2 + 6)) continue;   // שם של תוכנית: רק נגיעה בשלט עצמו, ורק כשהוא מוצג
      const d = (L ? 0 : (sx - cx) ** 2) + (sy - cy) ** 2; if (d < bd) { bd = d; best = q; } }
    if (best) return best;
    const THREE = W.THREE || root.THREE; if (!THREE) return null;
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), W.camera);
    const o = rc.ray.origin, d = rc.ray.direction; if (d.y > -0.02) return null;
    let hit = null, ha = Infinity;
    for (const ob of S.objs) { const t = (ob.y - o.y) / d.y; if (t < 0) continue; const x = o.x + d.x * t, z = o.z + d.z * t; if (PURE.pip(x, z, ob.rings)) { const a = PURE.area(ob.rings[0]); if (a < ha) { ha = a; hit = ob.p; } } }
    return hit ? { plan: hit } : null;
  }

  // ---- מצלמה
  // טלפון לרוחב (למשל כשמקרינים אותו למסך): אין מקום ללוח תחתון, הלוח עומד בצד ימין. sideW = כמה פיקסלים הלוח הפתוח תופס בצד, או 0 כשהוא למטה.
  const lying = () => innerWidth < 900 && innerWidth > innerHeight && innerHeight <= 500, phone = () => innerWidth < 600 || lying(), sideW = () => innerWidth >= 900 ? 424 : lying() ? Math.min(360, innerWidth * 0.46) : 0;
  // הלוח הפתוח בצד הסתיר את אזורי ההתחדשות במבט הראשון: מזיזים את נקודת המבט ימינה (לפי כיוון המצלמה).
  function panelShift(dist, toYaw) {
    try { const W = S.W, p = S.ui && S.ui.p, w = sideW(); if (!p || !w || p.classList.contains('min')) return { x: 0, z: 0 };
      const m = PURE.viewShift(dist, W.camera.fov, innerHeight, w), yaw = Number.isFinite(toYaw) ? toYaw : W.G27.S.cam.yaw, r = PURE.screenRight(yaw); return Number.isFinite(yaw) ? { x: r.x * m, z: r.z * m } : { x: 0, z: 0 };
    } catch (_) { return { x: 0, z: 0 }; }
  }
  function flyLocal(x, z, dist, tilt, yaw, exact) {   // exact: הנקודה כבר מחושבת לשטח הפנוי
    if (!exact) { const sh = panelShift(dist, yaw); x += sh.x; z += sh.z; }
    try { if (root.YZW.mode() !== 'dev') root.YZW.setMode('dev', false, { x, y: H(x, z), z }); } catch (_) {}
    later(() => { const D = root.YZDev && root.YZDev.D; if (!D) return; if (Number.isFinite(tilt) && root.YZDev.set) root.YZDev.set({ tilt }); D.fly = { a: { x: D.tx, z: D.tz, d: Number.isFinite(D.dist) ? D.dist : 900 }, b: { x, z, d: dist }, t: 0 };
      S.turn = null; if (Number.isFinite(yaw)) try { const c = S.W.G27.S.cam; if (Number.isFinite(c.yaw)) S.turn = { f: D.fly, y0: c.yaw, d: PURE.turnBy(c.yaw, yaw) }; } catch (_) {} }, 80);
  }
  // בכל פריים: סיבוב המצלמה צמוד למעוף. נגיעה במסך או מעוף אחר עוצרים אותו.
  function turnSync() {
    const T = S.turn; if (!T) return; const D = root.YZDev && root.YZDev.D, c = S.W && S.W.G27 && S.W.G27.S && S.W.G27.S.cam;
    if (!D || !c || (D.fly !== T.f && !(T.f.t >= 1))) { S.turn = null; return; }
    c.yaw = T.y0 + T.d * PURE.flyEase(T.f.t); if (T.f.t >= 1) S.turn = null;
  }
  function flyPlan(p) { const c = toLocal(p.c[0], p.c[1]); if (c) flyLocal(c.x, c.z, Math.max(450, Math.min(1800, Math.sqrt(p.dunam * 1000) * 2.4))); }
  function flyHub(h) { const t = h.flyTo ? S.data.hubs.find(x => x.id === h.flyTo) : h; const pos = t && hubPos(t); if (pos) flyLocal(pos.x, pos.z, 420); return !!pos; }
  // מבט-העל חוזר תמיד לאותו כיוון, גם אחרי שסובבו את המפה. בטלפון המסך גבוה וצר: מסתובבים כך שהעיר נמצאת מתחת למטרופול ולא לצדו.
  const YAW_WIDE = -0.41, YAW_PHONE = 0.5;
  function overview() {
    const core = S.data && S.data.plans.find(p => p.core); const a = core && toLocal(core.c[0], core.c[1]); const b = toLocal(167300, 635300);   // מרכז העיר (ITM אמיתי משוער: רובע הקריה)
    if (a && phone()) { try { const W = S.W, t = PURE.aimAt(a, (150 + innerWidth - sideW()) / 2, innerHeight * 0.2, YAW_PHONE, 1850, 62, W.camera.fov, innerWidth, innerHeight); if (Number.isFinite(t.x + t.z)) { flyLocal(t.x, t.z, 1850, 62, YAW_PHONE, true); return; } } catch (_) {} }   // טלפון: מטרופול בשטח הפנוי, מימין לכפתורים (150 פיקסלים) ומעל הלוח
    if (a && b) flyLocal((a.x * 0.75 + b.x * 0.25), (a.z * 0.75 + b.z * 0.25), 1850, 62, YAW_WIDE);   // מתחת ל-2 ק"מ: כיפת השמיים (רדיוס 2,000 מ') מסתירה את מה שרחוק ממנה
  }

  // ---- ממשק
  function css() {
    if ($('yzHqCss')) return; const st = document.createElement('style'); st.id = 'yzHqCss';
    st.textContent = `#yzHqP{position:fixed;z-index:31;left:0;right:0;bottom:0;max-height:min(52vh,520px);max-height:min(52dvh,520px);display:flex;flex-direction:column;direction:rtl;text-align:right;background:rgba(12,16,24,.96);color:#eef2f7;border-top:3px solid #ffb020;border-radius:14px 14px 0 0;font:14px/1.45 system-ui,sans-serif;padding-bottom:env(safe-area-inset-bottom)}
@media(min-width:900px){#yzHqP{left:auto;right:12px;bottom:12px;width:400px;max-height:calc(100vh - 140px);border-radius:14px;border:1px solid #39404d;border-top:3px solid #ffb020}}
#yzHqP.min{max-height:116px}#yzHqP.min .body{visibility:hidden}#yzHqP .hd{display:flex;align-items:center;gap:8px;padding:8px 12px 4px;cursor:pointer;flex:none}#yzHqP .hd b{flex:1;font-size:16px}
#yzHqP .x{background:none;border:0;color:#fff;font-size:20px;min-width:40px;min-height:40px}
#yzHqP .tabs{display:flex;gap:6px;overflow-x:auto;padding:4px 10px;flex:none;scrollbar-width:none}#yzHqP .tabs button{flex:none;border:1px solid #3a4352;background:#1c2330;color:#eef2f7;border-radius:16px;padding:6px 12px;min-height:38px;font-size:14px}
#yzHqP .tabs button.on{background:#ffb020;color:#111;border-color:#ffb020;font-weight:700}
#yzHqP .body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 12px 12px;-webkit-overflow-scrolling:touch}
#yzHqP .row{display:block;width:100%;text-align:right;background:#161c27;border:1px solid #263041;color:#eef2f7;border-radius:10px;padding:8px 10px;margin:5px 0;font-size:14px;min-height:40px}
#yzHqP .row small{display:block;color:#9fb0c6;font-size:12px;margin-top:2px}#yzHqP .chk{display:flex;align-items:center;gap:8px;min-height:40px;font-size:15px}#yzHqP .chk input{width:22px;height:22px}
#yzHqP .sw{display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:middle}
#yzHqP .tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:8px;margin-inline-start:4px;background:#3a2a10;color:#ffcf70}#yzHqP .tag.ok{background:#10331f;color:#7ff0ae}
#yzHqP h3{margin:6px 0;font-size:16px}#yzHqP p{margin:5px 0}#yzHqP .k{color:#9fb0c6}#yzHqP a{color:#7cc4ff;word-break:break-all}
#yzHqP .act{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}#yzHqP .act button{flex:1 1 30%;min-height:42px;border-radius:10px;border:0;font-weight:700;background:#ffb020;color:#111;font-size:14px}#yzHqP .act button.sec{background:#263041;color:#eef2f7}
#yzHqP .box{background:#111826;border:1px solid #2a3446;border-radius:10px;padding:8px 10px;margin:8px 0}#yzHqP .big{font-size:18px;font-weight:700}
body.yz-hq #card{z-index:32;background:#0c1420}
@media(min-width:900px){body.yz-hq #yzDevBar{right:424px!important}}
body.yz-hq #menu,body.yz-hq #env,body.yz-hq #mine{z-index:33}
@media(max-width:899px){#yzHqP.min{max-height:52px}#yzHqP.min .tabs{display:none}
body.yz-hq.yz-hq-min #yzDevBar{bottom:calc(env(safe-area-inset-bottom) + 60px)!important}body.yz-hq.yz-hq-min #yzLeg{bottom:calc(env(safe-area-inset-bottom) + 112px)!important}
body.yz-hq:not(.yz-hq-min) #yzDevBar,body.yz-hq:not(.yz-hq-min) #yzLeg{display:none!important}
body.yz-hq:not([data-yz-mode=dev]) #yzHqP{display:none}}
@media(max-width:899px) and (max-height:500px) and (orientation:landscape){#yzHqP{left:auto;right:0;width:min(360px,46vw);max-height:calc(100vh - 54px);max-height:calc(100dvh - 54px);border-radius:14px 0 0 0}}`;
    document.head.appendChild(st);
  }
  function setMin(v) { const p = S.ui && S.ui.p; if (!p) return; const m = v == null ? !p.classList.contains('min') : !!v; p.classList.toggle('min', m); const x = p.querySelector('.x'); if (x) { x.textContent = m ? '▴' : '▾'; x.setAttribute('aria-label', m ? 'פתיחה' : 'מזעור'); } try { document.body.classList.toggle('yz-hq-min', m); } catch (_) {} }
  function ui() {
    if (S.ui) return S.ui; css();
    const p = document.createElement('div'); p.id = 'yzHqP'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'מטה אשדוד');
    p.innerHTML = `<div class="hd"><b>🏛 מטה אשדוד <span style="font-weight:400;font-size:12px;color:#8191a6">תכנון · תעסוקה · ניתוח</span></b><button class="x" aria-label="מזעור">▾</button></div><div class="tabs"></div><div class="body"></div>`;
    document.body.appendChild(p);
    p.querySelector('.hd').onclick = () => setMin();
    p.addEventListener('click', onClick); p.addEventListener('change', onChange);
    S.ui = { p }; return S.ui;
  }
  const TABS = [['layers', '🗺 שכבות'], ['hubs', '💡 מוקדים'], ['tools', '🛠 כלים'], ['src', 'ℹ מקורות']];
  function render() {
    const U = S.ui; if (!U || !S.data) return;
    U.p.querySelector('.tabs').innerHTML = TABS.map(([k, t]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${t}</button>`).join('');
    const B = U.p.querySelector('.body');
    B.innerHTML = S.sel ? (S.sel.oid ? planCard(S.sel) : hubCard(S.sel)) : S.tab === 'layers' ? layersHtml() : S.tab === 'hubs' ? hubsHtml() : S.tab === 'tools' ? toolsHtml() : srcHtml();
    B.scrollTop = 0;
  }
  function layersHtml() {
    const P = S.data.plans;
    const chk = CAT_ORDER.map(k => `<label class="chk"><input type="checkbox" data-cat="${k}" ${S.on[k] ? 'checked' : ''}><span class="sw" style="background:${CAT[k].c}"></span>${CAT[k].ic} ${CAT[k].he} <span class="k">(${PURE.plansOf(P, k).length})</span></label>`).join('') +
      `<label class="chk"><input type="checkbox" data-cat="hubs" ${S.on.hubs ? 'checked' : ''}><span class="sw" style="background:#2fd27a"></span>💡 מוקדי חדשנות ותעסוקה <span class="k">(${S.data.hubs.length})</span></label>`;
    const core = P.find(p => p.core);
    const rows = CAT_ORDER.filter(k => S.on[k]).map(k => `<p class="k" style="margin-top:10px">${CAT[k].ic} ${CAT[k].he}</p>` + PURE.plansOf(P, k).sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0) || b.dunam - a.dunam).map(p => `<button class="row" data-plan="${p.oid}">${p.core ? '⭐ ' : ''}${esc(p.n)}<small>${esc(p.num)} · ${PURE.fmtInt(p.dunam)} דונם · ${esc(p.st)}</small></button>`).join('')).join('');
    return `<div class="act"><button data-act="overview">🛰 אשדוד מלמעלה</button>${core ? `<button data-plan="${core.oid}" data-fly="1">🏙 מטרופול</button>` : ''}</div>${chk}${rows}`;
  }
  function planCard(p) {
    const k = PURE.mainCat(p), q = PURE.quant(p.q), url = PURE.safeUrl(p.url);
    return `<h3>${CAT[k].ic} ${esc(p.n)}</h3>
<p><span class="tag ok">מקור: iPlan</span> <span class="k">${esc(p.num)} · ${esc(p.st)}</span></p>
<p><span class="k">שטח התוכנית:</span> ${PURE.fmtInt(p.dunam)} דונם${p.core ? ' · <b>ליבת רובע החדשנות "מטרופול"</b>' : ''}</p>
${p.core && S.data.metropol_facts ? `<div class="box"><span class="k">רובע מטרופול בכלל (לא רק התוכנית הזו):</span><br>${S.data.metropol_facts.lines.map(esc).join('<br>')}<br><span class="k" style="font-size:12px">מקור: <a href="${esc(PURE.safeUrl(S.data.metropol_facts.src))}" target="_blank" rel="noopener noreferrer">${esc(S.data.metropol_facts.src_he)}</a></span></div>` : ''}
${p.core && S.data.metropol_news ? `<div class="box"><span class="tag">עדכון ${esc(S.data.metropol_news.date_he || S.data.metropol_news.date)}</span><br>${S.data.metropol_news.lines.map(esc).join('<br>')}<br><span class="k" style="font-size:12px">מקור: <a href="${esc(PURE.safeUrl(S.data.metropol_news.src))}" target="_blank" rel="noopener noreferrer">${esc(S.data.metropol_news.src_he)}</a></span></div>` : ''}
${p.goal ? `<div class="box"><span class="k">מטרות התוכנית (מתוך iPlan):</span><br>${esc(p.goal)}</div>` : ''}
${q.length ? `<div class="box"><span class="k">שינוי בזכויות לפי iPlan:</span><br>${q.map(esc).join('<br>')}</div>` : `<p class="k">אין כמויות בנתוני iPlan לתוכנית הזו${p.core ? ' (שלב הודעה 77/78), ולכן לא מוצגות מסות "קיים מול מתוכנן"' : ''}.</p>`}
${p.ren ? `<p>♻ מקושר למתחם <b>${esc(p.ren)}</b> בשכבת המודיעין <span class="k">(${esc(p.renWhy)})</span></p>` : ''}
<div class="act"><button data-act="flysel">✈ טוס לתוכנית</button><button class="sec" data-act="back">→ חזרה</button></div>
${url ? `<p class="k">מסמכי התוכנית (מבא"ת): <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url.replace(/^https?:\/\//, ''))}</a></p>` : ''}
<p class="k" style="font-size:12px">${esc(S.data.source_he)} נשלף ${esc(S.data.fetched)}.</p>`;
  }
  function hubsHtml() {
    return `<p class="k">מוקדי חדשנות ותעסוקה. ירוק = יש מקור; צהוב מקווקו = לא מאומת. אתרים ביטחוניים לא מסומנים.</p>` +
      S.data.hubs.map(h => `<button class="row" data-hub="${esc(h.id)}">💡 ${esc(h.n)}${h.ver ? '<span class="tag ok">מאומת</span>' : '<span class="tag">לא מאומת</span>'}<small>${esc(h.type)}${PURE.hubLocated(h) ? '' : ' · ללא סיכה במפה'}</small></button>`).join('');
  }
  function hubCard(h) {
    const src = (h.src || []).map(PURE.safeUrl).filter(Boolean).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^https?:\/\//, '').slice(0, 70))}</a>`).join('<br>');
    const canFly = PURE.hubLocated(h) || !!h.flyTo;
    return `<h3>💡 ${esc(h.n)}</h3><p>${h.ver ? '<span class="tag ok">מאומת</span>' : '<span class="tag">לא מאומת</span>'} <span class="k">${esc(h.type)}</span></p>
<p>${esc(h.note)}</p><p class="k">${esc(h.srcNote)}</p>
<div class="act">${canFly ? `<button data-act="flysel">✈ ${h.flyTo ? 'טוס לאזור' : 'טוס לשם'}</button>` : ''}<button class="sec" data-act="back">→ חזרה</button></div>
<p class="k">מקורות:</p><p>${src || '— אין מקור ראשוני: "לא מאומת"'}</p>`;
  }
  function toolsHtml() {
    const sun = (S.W && S.W.sun) || {}, el = sun.elevation, az = sun.azimuth, d = S.W && S.W.clock && S.W.clock.date;
    const sl = PURE.shadowLen(30, el);
    const when = d ? d.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    const pts = (root.YZDev && root.YZDev.D && root.YZDev.D.pts) || [];
    return `<div class="box"><b>☀ הצללה חורף/קיץ</b> <span class="k">(תא שטח במטרופול: שער רכבת אשדוד, 603-0154625)</span>
<div class="act"><button data-sun="winter,9">21.12 · 09:00</button><button data-sun="winter,12">21.12 · 12:00</button><button data-sun="winter,15">21.12 · 15:00</button></div>
<div class="act"><button data-sun="summer,9">21.6 · 09:00</button><button data-sun="summer,12">21.6 · 12:00</button><button data-sun="summer,15">21.6 · 15:00</button></div>
<p id="yzHqSun">${when ? `<span class="k">${esc(when)}:</span> ` : ''}גובה השמש ${Number.isFinite(el) ? el.toFixed(1) + '°' : '—'}, כיוון ${Number.isFinite(az) ? Math.round(az) + '°' : '—'} · צל של בניין 30 מ׳ (כ-10 קומות): <b>${Number.isFinite(sl) ? PURE.fmtLen(sl) : 'אין שמש'}</b></p>
${SH.on ? '<p class="k">הצל על הקרקע מודגש. גבהי הבניינים משוערים, ולכן גם הצל הוא הערכה.</p>' : ''}
<div class="act"><button class="sec" data-act="now">⟲ השעה עכשיו</button></div></div>
<div class="box"><b>📏 מדידת מרחק ושטח</b><p class="k">הקישו על הקרקע כדי להוסיף נקודות. שתי נקודות = מרחק; שלוש ומעלה = גם שטח.</p>
<div class="act"><button data-act="measure">${S.measure ? '✓ סיום מדידה' : '📏 התחל מדידה'}</button>${S.measure ? '<button class="sec" data-act="undo">↶ בטל נקודה</button>' : ''}</div>
<p id="yzHqMeas" class="big">${measText(pts)}</p></div>
<div class="box"><b>🌊 קו ראייה לים</b><p class="k">עוד לא נבנה (בצבר).</p></div>`;
  }
  function measText(pts) {
    if (!S.measure && !pts.length) return '';
    const L = PURE.pathLen(pts);
    return `${pts.length} נקודות · אורך ${PURE.fmtLen(L)}${pts.length >= 3 ? '<br>שטח ' + PURE.fmtArea(PURE.area(pts)) : ''}`;
  }
  function srcHtml() {
    const d = S.data, url = PURE.safeUrl(d.source);
    return `<h3>ℹ מקורות ושיטה</h3><p>${esc(d.source_he)}</p><p class="k">נשלף ב-${esc(d.fetched)} מתוך 274 התוכניות בתחום השיפוט של אשדוד. ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">שירות Xplan</a>` : ''}</p>
<div class="box"><b>איך נבחרו התוכניות</b><br>מטרופול: תוכנית ההודעה "הכניסה הדרומית לאשדוד" (603-1498948), כל תוכנית שמרכזה בתוכה, ותוכניות "הרובע המיוחד".<br>התחדשות: "פינוי"/"התחדשות" בשם, או תמ"ל.<br>תעשייה: "תעשייה"/"מלאכה"/"עוגנים" בשם, מ-40 דונם ומעלה.</div>
<div class="box"><b>תיוג</b><br>כל מוקד מסומן "מאומת" (יש מקור ראשוני) או "לא מאומת". אתרים ביטחוניים לא מסומנים במפה.</div>
<div class="box"><b>צבר</b><br>${(d.backlog || []).map(esc).join('<br>')}</div>
<p class="k">${PURE.heightsNote(root.YZ_SEAN_HEIGHTS)}</p>`;
  }
  function select(x, fly) { S.sel = x; if (x) setShade(false); render(); if (x && x.oid) { build(); if (fly) flyPlan(x); } else if (x && fly) flyHub(x); if (fly && S.ui && !sideW()) setMin(true); }
  function onClick(ev) {
    const t = ev.target.closest('[data-tab],[data-plan],[data-hub],[data-act],[data-sun]'); if (!t) return;
    if (t.dataset.tab) { S.tab = t.dataset.tab; S.sel = null; if (S.tab !== 'tools') setShade(false); render(); build(); setMin(false); return; }
    if (t.dataset.plan) { const p = S.data.plans.find(q => String(q.oid) === t.dataset.plan); if (p) select(p, true); return; }
    if (t.dataset.hub) { const h = S.data.hubs.find(q => q.id === t.dataset.hub); if (h) select(h, false); return; }
    if (t.dataset.sun) { const [s, hh] = t.dataset.sun.split(','); shade(s, +hh); return; }
    const a = t.dataset.act;
    if (a === 'back') { const was = S.sel && S.sel.oid; S.sel = null; render(); if (was) build(); }
    else if (a === 'flysel' && S.sel) { if (S.sel.oid) flyPlan(S.sel); else flyHub(S.sel); if (!sideW()) setMin(true); }
    else if (a === 'overview') overview();
    else if (a === 'now') { setShade(false); try { root.YZW.setTime({ preset: 'now' }); } catch (_) {} later(render, 60); }
    else if (a === 'measure') toggleMeasure();
    else if (a === 'undo') { const D = root.YZDev && root.YZDev.D; const u = $('yzDrawUndo'); if (u) u.click(); else if (D && D.pts.length) D.pts.pop(); render(); }
  }
  function onChange(ev) { const c = ev.target.dataset && ev.target.dataset.cat; if (!c) return; S.on[c] = ev.target.checked; build(); render(); }
  function shade(season, hh) {
    const p = PURE.sunPreset(season, hh); try { root.YZW.setTime({ ymd: p.ymd }); root.YZW.setTime({ min: p.min }); } catch (_) {}
    const c = shadeCell(), pos = c && toLocal(c.c[0], c.c[1]);
    if (pos && !S.shadeAt) { flyLocal(pos.x, pos.z, 150, 52); S.shadeAt = true; }
    setShade(true); later(render, 60); later(shadeSync, 150); later(shadeSync, 700);
  }
  // ---- הצללה שרואים בעין (27.12.2026). שלוש בעיות נמדדו בדפדפן:
  //  1. הצל של המנוע מצויר, אבל חלש מאוד: בשמש נמוכה רוב האור בא מהשמיים, והקרקע בצל כהה רק ב-3%–8% (לא נראה לעין).
  //  2. שני משטחי המילוי השקופים של שכבות התכנון מכסים את הקרקע ומחלישים עוד.
  //  3. במבט העיר מפת הצל קפואה כשהמצלמה עומדת (40-dev), ולכן אחרי החלפת שעה נשאר על המסך הצל של השעה הקודמת.
  //  הפתרון, רק בזמן שכלי ההצללה פעיל: משטח "הדגשת צל" על הקרקע (ShadowMaterial: מכהה רק במקום שמפת הצל של המנוע קובעת צל),
  //  בקשת עדכון למפת הצל אחרי כל שינוי שעה או מבט, טווח מפת צל רחב יותר (D.shK), ומילוי השכבות מוסתר (הגבולות נשארים).
  const SH = { on: false, veil: null, vx: 0, vz: 0, vr: 0, key: '', OPACITY: 0.42 };
  function shadeVeil(cx, cz, R) {
    const W = S.W, THREE = W && (W.THREE || root.THREE);
    if (SH.veil) { try { if (SH.veil.parent) SH.veil.parent.remove(SH.veil); SH.veil.geometry.dispose(); SH.veil.material.dispose(); } catch (_) {} SH.veil = null; }
    if (!SH.on || !W || !W.scene || !THREE || typeof THREE.ShadowMaterial !== 'function' || !Number.isFinite(cx) || !Number.isFinite(cz) || !(R > 0)) return;
    const n = 128, g = new THREE.PlaneGeometry(2 * R, 2 * R, n, n); g.rotateX(-Math.PI / 2);
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) + cx, z = P.getZ(i) + cz; P.setXYZ(i, x, H(x, z) + 0.45, z); }   // צמוד לקרקע (45 ס"מ מעל: מעל כבישים ומדרכות)
    P.needsUpdate = true; g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ color: 0x06101c, opacity: SH.OPACITY, depthWrite: false }));
    m.name = 'yz-hq-shade'; m.receiveShadow = true; m.castShadow = false; m.renderOrder = 989; m.userData.aerialKeep = true; m.matrixAutoUpdate = false;
    W.scene.add(m); SH.veil = m; SH.vx = cx; SH.vz = cz; SH.vr = R;
  }
  // השמש של המשחק מכבה הטלת צל באיכות "חסכונית" ובעננות כבדה; כלי הצללה בלי צל חסר טעם, ולכן בזמן הכלי הצל דולק (אם השמש מעל האופק)
  function shadeCast() { const W = S.W, L = W && W.sunLight; try { if (SH.on && L && !L.castShadow && W.sun && W.sun.elevation > 1 && W.renderer.shadowMap.enabled) L.castShadow = true; } catch (_) {} }
  function shadeSync() {
    const W = S.W, D = root.YZDev && root.YZDev.D, L = W && W.sunLight; if (!SH.on || !W || !D || !L || !L.shadow) return;
    let dev = false; try { dev = root.YZW.mode() === 'dev'; } catch (_) {}
    if (!dev) { setShade(false); return; }
    shadeCast();
    const R = Math.min(700, Math.max(320, D.dist * 1.6));   // המשטח מכסה את מה שרואים: 640 מ' במבט הקרוב, עד 1.4 ק"מ כשמתרחקים
    if (!SH.veil || Math.hypot(D.tx - SH.vx, D.tz - SH.vz) > SH.vr * 0.28 || Math.abs(R - SH.vr) > SH.vr * 0.25) shadeVeil(D.tx, D.tz, R);
    const sun = W.sun || {}, key = [Math.round(D.tx), Math.round(D.tz), Math.round(D.dist), (+sun.elevation || 0).toFixed(2), (+sun.azimuth || 0).toFixed(2), L.castShadow ? 1 : 0].join('|');
    if (key !== SH.key && !D.fly && !D.tr && D.still > 0.15) { SH.key = key; L.shadow.needsUpdate = true; D.lastR = 0; }   // עדכון אחד של מפת הצל; D.lastR=0: לצייר את הפריים הבא גם כשהמצלמה עומדת
  }
  function setShade(on) {
    on = !!on; if (SH.on === on) return; SH.on = on; SH.key = '';
    const D = root.YZDev && root.YZDev.D; if (D) { D.shK = on ? 1.3 : 0; D.lastR = 0; }
    if (S.grp) for (const o of S.grp.children) if (o.userData && o.userData.fill) o.visible = !on;
    if (on) shadeSync(); else shadeVeil();
  }
  const shadeCell = () => S.data && S.data.plans.find(p => p.num === '603-0154625');   // שער רכבת אשדוד: תא שטח בתוך ליבת מטרופול
  function toggleMeasure() {
    const Y = root.YZDev; if (!Y) return;
    S.measure = !S.measure; S.measArmed = false;   // measArmed: השרטוט באמת התחיל (אחרת הבדיקה כל 300 מ"ש ביטלה את המדידה לפני שהתחילה)
    if (S.measure) { try { if (root.YZW.mode() !== 'dev') root.YZW.setMode('dev'); } catch (_) {} later(() => { if (S.measure && Y.startDraw) Y.startDraw(); }, 60); }
    else if (Y.D) { const b = $('yzDraw'); if (Y.D.draw && b) b.click(); else Y.D.draw = false; }   // סיום דרך כפתור השרטוט: גם סרגל הכלים מתעדכן
    render();
  }

  // שעת יום להדגמה (בלי ?t=): צהרי היום, כדי שהשכבות והצל ייראו. ?t=HH:MM גובר.
  function noon() { if (/[?&]t=/.test(_search)) return; try { root.YZW.setTime({ preset: 'noon' }); } catch (_) {} }
  const def = {
    id: 'ashdod-hq', name: 'מטה אשדוד', dept: 'integration', order: 49,
    init(world, api) {
      if (S.W) def.dispose(); S.W = world; const g = ++S.gen;
      try { if (api && typeof api.on === 'function') api.on('env', () => { if (g === S.gen) shadeCast(); }); } catch (_) {}   // מיד אחרי שהמשחק מחשב את השמש מחדש (לפני הפריים הבא)
      S.ivs.push(setInterval(() => { if (g === S.gen && SH.on) shadeSync(); }, 300));
      S.gy = {}; S.gsN = 0; S.gsT = 0; S.ivs.push(setInterval(() => { if (g === S.gen) groundSync(); }, 1500)); S.ivs.push(setInterval(() => { if (g === S.gen) labelSync(); }, 250));   // שכבה שנבנתה לפני שהקרקע נטענה: בונים מחדש כשהקרקע מגיעה
      try { document.body.classList.add('yz-hq'); } catch (_) {}
      load().then(() => {
        if (g !== S.gen) return; ui(); render();
        // בלי מגבלת זמן: בכניסת ההצגה העולם מתחיל רק כשלוחצים על כפתור במסך הפתיחה. עם מגבלה של 30 שניות, מי שחיכה במסך הפתיחה (או מכשיר איטי) נשאר בלי שכבות התכנון.
        const iv = setInterval(() => {
          if (g !== S.gen) { clearInterval(iv); return; }
          if (world.stats && world.stats.startMs && root.YZW.ready) { clearInterval(iv); later(() => { if (g !== S.gen) return; noon(); build(); if (!S.street) overview(); }, 500); }
        }, 120); S.ivs.push(iv);
        // עדכון חי: קריאת השמש ונקודות המדידה (זול: רק טקסט)
        S.ivs.push(setInterval(() => {
          if (g !== S.gen || !S.ui || S.tab !== 'tools' || S.sel) return;
          const m = $('yzHqMeas'); if (m) { const D = root.YZDev && root.YZDev.D; const html = measText((D && D.pts) || []); if (m.innerHTML !== html) m.innerHTML = html; if (S.measure && D && D.draw) S.measArmed = true; else if (S.measure && D && !D.draw && S.measArmed) { S.measure = false; S.measArmed = false; render(); } }
        }, 300));
      }).catch(e => { try { root.YZW.notice('🏛 מטה אשדוד: שגיאה בטעינת הנתונים (' + e.message + ')', { ms: 4000 }); } catch (_) {} });
      // כניסת הצגה (?pres=1): הכפתור "מבט על העיר" (#yzGoDev) קובע מצלמה ושעה משלו; אחריו חוזרים למבט המטה.
      const onGo = e => {
        if (e.target && e.target.closest && e.target.closest('#yzGoGame')) { S.street = true; return; }   // נכנסו ברמת הרחוב: לא כופים מבט-על
        if (!(e.target && e.target.closest && e.target.closest('#yzGoDev'))) return;
        const t0 = performance.now(), iv = setInterval(() => {   // מחכים שמעוף הפתיחה של ההצגה ייגמר, ואז עוברים למבט המטה
          const D = root.YZDev && root.YZDev.D; if (g !== S.gen || performance.now() - t0 > 120000) { clearInterval(iv); return; }   // 120 שניות: גם מכשיר איטי מגיע למבט המטה
          if (performance.now() - t0 < 700 || !S.data || !D || D.fly || root.YZW.mode() !== 'dev') return;
          clearInterval(iv); noon(); overview();
        }, 150); S.ivs.push(iv);
      };
      document.addEventListener('click', onGo, true); S.offMode = () => document.removeEventListener('click', onGo, true);
      const el = world.renderer && world.renderer.domElement; let down = null, tapT = 0, tapAt = -1e9;
      const cardOpen = () => { const c = document.getElementById('card'); return !!c && getComputedStyle(c).display !== 'none'; };
      const onDown = e => { clearTimeout(tapT); down = e.target === el ? { x: e.clientX, y: e.clientY, id: e.pointerId, t: e.timeStamp } : null; };
      const onUp = e => {
        const d0 = down; down = null; if (!d0 || e.target !== el || d0.id !== e.pointerId || e.isPrimary === false || S.measure) return;
        if (Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || e.timeStamp - d0.t > 600) return;   // גרירה, או אצבע שנחה על המפה: לא בחירה
        const twice = e.timeStamp - tapAt < 330; tapAt = twice ? -1e9 : e.timeStamp;
        const hit = screenPick(e.clientX, e.clientY); if (!hit) return;
        const open = () => { if (hit.hub) { S.tab = 'hubs'; select(hit.hub, false); } else { S.tab = 'layers'; select(hit.plan, false); } if (S.ui) setMin(false); };
        if (hit.v || !S.ui || !S.ui.p.classList.contains('min')) {   // hit.v = נגעו בסיכה או בשם של תוכנית, ולא סתם בשטח שלה
          const had = cardOpen(); open(); if (hit.v && !had) later(() => { if (cardOpen()) document.getElementById('cClose').click(); }, 420);   // הבניין שמאחורי השלט: הכרטיס שלו לא נשאר מתחת ללוח
          return; }
        // הלוח ממוזער ונגעו בשטח של תוכנית: קודם המפה (40-dev) מחליטה. נגיעה כפולה = התקרבות, בניין = כרטיס אחרי 0.3 שניות.
        // רק אם לא קרה אף אחד מהם הלוח נפתח. כך הוא לא קופץ מתחת לאצבע ולא מסתיר את הסרגל.
        if (!twice) tapT = later(() => { if (!cardOpen()) open(); }, 420);
      };
      if (el) { root.addEventListener('pointerdown', onDown, true); root.addEventListener('pointerup', onUp, true); S.L = { onDown, onUp }; }
    },
    update() { turnSync(); },
    dispose() {
      S.gen++; S.turn = null; for (const t of S.tos) clearTimeout(t); for (const i of S.ivs) clearInterval(i); S.tos = []; S.ivs = [];
      if (S.L) { root.removeEventListener('pointerdown', S.L.onDown, true); root.removeEventListener('pointerup', S.L.onUp, true); S.L = null; }
      if (typeof S.offMode === 'function') { try { S.offMode(); } catch (_) {} } S.offMode = null;
      setShade(false); shadeVeil(); clearScene(); if (S.ui) { try { S.ui.p.remove(); } catch (_) {} S.ui = null; }
      const c = $('yzHqCss'); if (c) c.remove(); try { document.body.classList.remove('yz-hq', 'yz-hq-min'); } catch (_) {}
      S.W = null; S.sel = null; S.measure = false; S.measArmed = false; S.shadeAt = false; S.street = false;
    },
  };
  root.YZAshdodHQ = { PURE, CAT, ACTIVE, S, SH, build, render, select, overview, shade, setShade, toggleMeasure, screenPick, groundSync, labelSync, turnSync };
  try { root.YZW.register(def); } catch (_) {}
})(typeof window !== 'undefined' ? window : this);
