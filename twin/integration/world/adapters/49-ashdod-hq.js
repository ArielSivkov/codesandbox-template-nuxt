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
  };
  root.YZAshdodHQ = { PURE, CAT, ACTIVE };
  if (!ACTIVE || !root || !root.YZW || typeof root.YZW.register !== 'function') return;

  const DATA_URL = 'data/intel/ashdod-hq.json';   // קבוע בכוונה (בלי פרמטר כתובת)
  const S = { W: null, data: null, on: { metropol: true, renewal: true, industry: true, hubs: true }, tab: 'layers', sel: null, ui: null, grp: null, objs: [], pins: [], mats: [], gen: 0, tos: [], ivs: [], measure: false, L: null };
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
  function labelMat(THREE, text, color) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), fs = 30; g.font = `700 ${fs}px system-ui,sans-serif`;
    const w = Math.min(1024, Math.ceil(g.measureText(text).width) + 28); cv.width = w; cv.height = fs + 20;
    const g2 = cv.getContext('2d'); g2.font = `700 ${fs}px system-ui,sans-serif`; g2.fillStyle = 'rgba(10,14,20,.82)'; g2.fillRect(0, 0, w, cv.height);
    g2.fillStyle = color; g2.fillRect(w - 8, 0, 8, cv.height); g2.fillStyle = '#fff'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.direction = 'rtl'; g2.fillText(text, w / 2 - 4, cv.height / 2 + 1);
    const t = new THREE.CanvasTexture(cv); const m = new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true });
    S.mats.push(m); return { m, aspect: w / cv.height };
  }
  function pinMat(THREE, ic, color, verified) {
    const n = 72, cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d');
    g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 5, 0, Math.PI * 2); g.fillStyle = color; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; if (!verified) g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]);
    g.font = '34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ic, n / 2, n / 2 + 2);
    const t = new THREE.CanvasTexture(cv); const m = new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true });
    S.mats.push(m); return m;
  }
  function clearScene() {
    if (S.grp) { try { S.grp.parent && S.grp.parent.remove(S.grp); } catch (_) {} S.grp.traverse(o => { try { o.geometry && o.geometry.dispose(); } catch (_) {} }); }
    for (const m of S.mats) { try { m.map && m.map.dispose(); m.dispose(); } catch (_) {} }
    S.grp = null; S.objs = []; S.pins = []; S.mats = [];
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
      let y = 0; for (const r of rings) for (let i = 0; i < r.length; i += Math.max(1, (r.length / 12) | 0)) y = Math.max(y, H(r[i].x, r[i].z)); y += 1.5;
      const sel = S.sel && S.sel.oid === p.oid;
      const shape = new THREE.Shape(rings[0].map(q => new THREE.Vector2(q.x, -q.z)));
      for (const h of rings.slice(1)) shape.holes.push(new THREE.Path(h.map(q => new THREE.Vector2(q.x, -q.z))));
      const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, sel ? selMat : fills[k]); mesh.position.y = y; mesh.renderOrder = 991; grp.add(mesh);
      for (const r of rings) {
        const lg = new THREE.BufferGeometry().setFromPoints(r.map(q => new THREE.Vector3(q.x, y + 0.3, q.z))); const ln = new THREE.LineLoop(lg, lines[k]); ln.renderOrder = 992; grp.add(ln);
        const wh = p.core ? 40 : 22, pos = [];   // קיר שקוף לאורך הגבול: נראה גם מגובה של כמה קילומטרים
        for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; pos.push(a.x, y, a.z, b.x, y, b.z, b.x, y + wh, b.z, a.x, y, a.z, b.x, y + wh, b.z, a.x, y + wh, a.z); }
        const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const wm = new THREE.Mesh(wg, walls[k]); wm.renderOrder = 993; grp.add(wm);
      }
      S.objs.push({ p, rings, y });
      if (p.core || p.dunam >= 30 || sel) {
        const c = toLocal(p.c[0], p.c[1]); if (c) {
          const txt = (p.core ? '🏙 מטרופול · ' : CAT[k].ic + ' ') + (p.core ? 'הכניסה הדרומית' : p.n.replace(/,?\s*אשדוד\.?$/, '').slice(0, 34));
          const L = labelMat(THREE, txt, CAT[k].c), s = new THREE.Sprite(L.m), sc = p.core ? 0.05 : 0.034;
          s.scale.set(sc * L.aspect / 1.8, sc / 1.8, 1); s.position.set(c.x, y + (p.core ? 90 : 45), c.z); s.renderOrder = 1001; s.userData.plan = p; grp.add(s); S.pins.push({ v: s.position, plan: p });
        }
      }
    }
    if (S.on.hubs) for (const h of S.data.hubs) {
      const pos = hubPos(h); if (!pos) continue; const y = H(pos.x, pos.z);
      const s = new THREE.Sprite(pinMat(THREE, '💡', h.ver ? '#2fd27a' : '#f5c542', h.ver)); s.scale.set(0.05, 0.05, 1); s.position.set(pos.x, y + 55, pos.z); s.renderOrder = 1002; grp.add(s);
      const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(pos.x, y, pos.z), new THREE.Vector3(pos.x, y + 55, pos.z)]); const lm = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false }); S.mats.push(lm); grp.add(new THREE.Line(lg, lm));
      S.pins.push({ v: s.position, hub: h });
    }
    W.scene.add(grp); S.grp = grp;
  }
  function screenPick(cx, cy) {
    const W = S.W; if (!W || !W.camera || !W.renderer) return null; const r = W.renderer.domElement.getBoundingClientRect(); let best = null, bd = 34 * 34;
    for (const q of S.pins) { const v = q.v.clone().project(W.camera); if (v.z > 1 || v.z < -1) continue; const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height, d = (sx - cx) ** 2 + (sy - cy) ** 2; if (d < bd) { bd = d; best = q; } }
    if (best) return best;
    const THREE = W.THREE || root.THREE; if (!THREE) return null;
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), W.camera);
    const o = rc.ray.origin, d = rc.ray.direction; if (d.y > -0.02) return null;
    let hit = null, ha = Infinity;
    for (const ob of S.objs) { const t = (ob.y - o.y) / d.y; if (t < 0) continue; const x = o.x + d.x * t, z = o.z + d.z * t; if (PURE.pip(x, z, ob.rings)) { const a = PURE.area(ob.rings[0]); if (a < ha) { ha = a; hit = ob.p; } } }
    return hit ? { plan: hit } : null;
  }

  // ---- מצלמה
  function flyLocal(x, z, dist, tilt) {
    try { if (root.YZW.mode() !== 'dev') root.YZW.setMode('dev', false, { x, y: H(x, z), z }); } catch (_) {}
    later(() => { const D = root.YZDev && root.YZDev.D; if (!D) return; if (Number.isFinite(tilt) && root.YZDev.set) root.YZDev.set({ tilt }); D.fly = { a: { x: D.tx, z: D.tz, d: Number.isFinite(D.dist) ? D.dist : 900 }, b: { x, z, d: dist }, t: 0 }; }, 80);
  }
  function flyPlan(p) { const c = toLocal(p.c[0], p.c[1]); if (c) flyLocal(c.x, c.z, Math.max(450, Math.min(1800, Math.sqrt(p.dunam * 1000) * 2.4))); }
  function flyHub(h) { const t = h.flyTo ? S.data.hubs.find(x => x.id === h.flyTo) : h; const pos = t && hubPos(t); if (pos) flyLocal(pos.x, pos.z, 420); return !!pos; }
  function overview() {
    const core = S.data && S.data.plans.find(p => p.core); const a = core && toLocal(core.c[0], core.c[1]); const b = toLocal(167300, 635300);   // מרכז העיר (ITM אמיתי משוער: רובע הקריה)
    if (a && b) flyLocal((a.x * 0.75 + b.x * 0.25), (a.z * 0.75 + b.z * 0.25), 1850, 62);   // מתחת ל-2 ק"מ: כיפת השמיים (רדיוס 2,000 מ') מסתירה את מה שרחוק ממנה
  }

  // ---- ממשק
  function css() {
    if ($('yzHqCss')) return; const st = document.createElement('style'); st.id = 'yzHqCss';
    st.textContent = `#yzHqP{position:fixed;z-index:31;left:0;right:0;bottom:0;max-height:min(52vh,520px);max-height:min(52dvh,520px);display:flex;flex-direction:column;direction:rtl;text-align:right;background:rgba(12,16,24,.96);color:#eef2f7;border-top:3px solid #ffb020;border-radius:14px 14px 0 0;font:14px/1.45 system-ui,sans-serif;padding-bottom:env(safe-area-inset-bottom)}
@media(min-width:900px){#yzHqP{left:auto;right:12px;bottom:12px;width:400px;max-height:calc(100vh - 140px);border-radius:14px;border:1px solid #39404d;border-top:3px solid #ffb020}}
#yzHqP.min{max-height:116px}#yzHqP .hd{display:flex;align-items:center;gap:8px;padding:8px 12px 4px;cursor:pointer;flex:none}#yzHqP .hd b{flex:1;font-size:16px}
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
#yzHqP .box{background:#111826;border:1px solid #2a3446;border-radius:10px;padding:8px 10px;margin:8px 0}#yzHqP .big{font-size:18px;font-weight:700}`;
    document.head.appendChild(st);
  }
  function ui() {
    if (S.ui) return S.ui; css();
    const p = document.createElement('div'); p.id = 'yzHqP'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'מטה אשדוד');
    p.innerHTML = `<div class="hd"><b>🏛 מטה אשדוד <span style="font-weight:400;font-size:12px;color:#8191a6">תכנון · תעסוקה · ניתוח</span></b><button class="x" aria-label="מזעור">▾</button></div><div class="tabs"></div><div class="body"></div>`;
    document.body.appendChild(p);
    p.querySelector('.hd').onclick = () => p.classList.toggle('min');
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
<p class="k">גבהים: 4,868 בניינים בעיר נמדדו משכבה 13 בעיריית אשדוד; השאר משוערים.</p>`;
  }
  function select(x, fly) { S.sel = x; render(); if (x && x.oid) { build(); if (fly) flyPlan(x); } else if (x && fly) flyHub(x); if (fly && S.ui && innerWidth < 900) S.ui.p.classList.add('min'); }
  function onClick(ev) {
    const t = ev.target.closest('[data-tab],[data-plan],[data-hub],[data-act],[data-sun]'); if (!t) return;
    if (t.dataset.tab) { S.tab = t.dataset.tab; S.sel = null; render(); build(); return; }
    if (t.dataset.plan) { const p = S.data.plans.find(q => String(q.oid) === t.dataset.plan); if (p) select(p, true); return; }
    if (t.dataset.hub) { const h = S.data.hubs.find(q => q.id === t.dataset.hub); if (h) select(h, false); return; }
    if (t.dataset.sun) { const [s, hh] = t.dataset.sun.split(','); shade(s, +hh); return; }
    const a = t.dataset.act;
    if (a === 'back') { const was = S.sel && S.sel.oid; S.sel = null; render(); if (was) build(); }
    else if (a === 'flysel' && S.sel) { if (S.sel.oid) flyPlan(S.sel); else flyHub(S.sel); if (innerWidth < 900) S.ui.p.classList.add('min'); }
    else if (a === 'overview') overview();
    else if (a === 'now') { try { root.YZW.setTime({ preset: 'now' }); } catch (_) {} later(render, 60); }
    else if (a === 'measure') toggleMeasure();
    else if (a === 'undo') { const D = root.YZDev && root.YZDev.D; const u = $('yzDrawUndo'); if (u) u.click(); else if (D && D.pts.length) D.pts.pop(); render(); }
  }
  function onChange(ev) { const c = ev.target.dataset && ev.target.dataset.cat; if (!c) return; S.on[c] = ev.target.checked; build(); render(); }
  function shade(season, hh) {
    const p = PURE.sunPreset(season, hh); try { root.YZW.setTime({ ymd: p.ymd }); root.YZW.setTime({ min: p.min }); } catch (_) {}
    const c = shadeCell(), pos = c && toLocal(c.c[0], c.c[1]);
    if (pos && !S.shadeAt) { flyLocal(pos.x, pos.z, 150, 52); S.shadeAt = true; }
    later(render, 60);
  }
  const shadeCell = () => S.data && S.data.plans.find(p => p.num === '603-0154625');   // שער רכבת אשדוד: תא שטח בתוך ליבת מטרופול
  function toggleMeasure() {
    const Y = root.YZDev; if (!Y) return;
    S.measure = !S.measure;
    if (S.measure) { try { if (root.YZW.mode() !== 'dev') root.YZW.setMode('dev'); } catch (_) {} later(() => { if (Y.startDraw) Y.startDraw(); }, 60); }
    else if (Y.D) { Y.D.draw = false; }
    render();
  }

  // שעת יום להדגמה (בלי ?t=): צהרי היום, כדי שהשכבות והצל ייראו. ?t=HH:MM גובר.
  function noon() { if (/[?&]t=/.test(_search)) return; try { root.YZW.setTime({ preset: 'noon' }); } catch (_) {} }
  const def = {
    id: 'ashdod-hq', name: 'מטה אשדוד', dept: 'integration', order: 49,
    init(world) {
      if (S.W) def.dispose(); S.W = world; const g = ++S.gen;
      try { document.body.classList.add('yz-hq'); } catch (_) {}
      load().then(() => {
        if (g !== S.gen) return; ui(); render();
        const t0 = performance.now(), iv = setInterval(() => {
          if (g !== S.gen) { clearInterval(iv); return; }
          if (world.stats && world.stats.startMs && root.YZW.ready) { clearInterval(iv); later(() => { if (g !== S.gen) return; noon(); build(); overview(); }, 500); }
          else if (performance.now() - t0 > 30000) clearInterval(iv);
        }, 120); S.ivs.push(iv);
        // עדכון חי: קריאת השמש ונקודות המדידה (זול: רק טקסט)
        S.ivs.push(setInterval(() => {
          if (g !== S.gen || !S.ui || S.tab !== 'tools' || S.sel) return;
          const m = $('yzHqMeas'); if (m) { const D = root.YZDev && root.YZDev.D; const html = measText((D && D.pts) || []); if (m.innerHTML !== html) m.innerHTML = html; if (S.measure && D && !D.draw) { S.measure = false; render(); } }
        }, 300));
      }).catch(e => { try { root.YZW.notice('🏛 מטה אשדוד: שגיאה בטעינת הנתונים (' + e.message + ')', { ms: 4000 }); } catch (_) {} });
      // כניסת הצגה (?pres=1): הכפתור "מבט על העיר" (#yzGoDev) קובע מצלמה ושעה משלו; אחריו חוזרים למבט המטה.
      const onGo = e => {
        if (!(e.target && e.target.closest && e.target.closest('#yzGoDev'))) return;
        const t0 = performance.now(), iv = setInterval(() => {   // מחכים שמעוף הפתיחה של ההצגה ייגמר, ואז עוברים למבט המטה
          const D = root.YZDev && root.YZDev.D; if (g !== S.gen || performance.now() - t0 > 25000) { clearInterval(iv); return; }
          if (performance.now() - t0 < 700 || !S.data || !D || D.fly || root.YZW.mode() !== 'dev') return;
          clearInterval(iv); noon(); overview();
        }, 150); S.ivs.push(iv);
      };
      document.addEventListener('click', onGo, true); S.offMode = () => document.removeEventListener('click', onGo, true);
      const el = world.renderer && world.renderer.domElement; let down = null;
      const onDown = e => { down = e.target === el ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; };
      const onUp = e => {
        const d0 = down; down = null; if (!d0 || e.target !== el || d0.id !== e.pointerId || S.measure) return;
        if (Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8) return;
        const hit = screenPick(e.clientX, e.clientY); if (!hit) return;
        if (hit.hub) { S.tab = 'hubs'; select(hit.hub, false); } else if (hit.plan) { S.tab = 'layers'; select(hit.plan, false); }
        if (S.ui) S.ui.p.classList.remove('min');
      };
      if (el) { root.addEventListener('pointerdown', onDown, true); root.addEventListener('pointerup', onUp, true); S.L = { onDown, onUp }; }
    },
    dispose() {
      S.gen++; for (const t of S.tos) clearTimeout(t); for (const i of S.ivs) clearInterval(i); S.tos = []; S.ivs = [];
      if (S.L) { root.removeEventListener('pointerdown', S.L.onDown, true); root.removeEventListener('pointerup', S.L.onUp, true); S.L = null; }
      if (typeof S.offMode === 'function') { try { S.offMode(); } catch (_) {} } S.offMode = null;
      clearScene(); if (S.ui) { try { S.ui.p.remove(); } catch (_) {} S.ui = null; }
      const c = $('yzHqCss'); if (c) c.remove(); try { document.body.classList.remove('yz-hq'); } catch (_) {}
      S.W = null; S.sel = null; S.measure = false; S.shadeAt = false;
    },
  };
  root.YZAshdodHQ = { PURE, CAT, ACTIVE, S, build, render, select, overview, shade, toggleMeasure, screenPick };
  try { root.YZW.register(def); } catch (_) {}
})(typeof window !== 'undefined' ? window : this);
