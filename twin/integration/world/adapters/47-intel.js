/**
 * עולם 27 — Adapter 47: שכבת מודיעין עירוני (אשדוד) · v0.7.2-intel
 * רשימות: 100 ספוטים, אתרי בנייה, פרויקטים בתכנון, קרקעות, התחדשות עירונית, פרסומי עירייה וכתבות, מקורות GIS.
 * נתונים: data/intel/ashdod.json (נבנה ב-twin/pipeline/build_intel.py מתוך מחקר החטיבה + צוות אדום).
 * מעל המחקר: בדיקת מקורות כפולה של 27.12.2026 (checked-2026-12-27.json). ver=true מוצג "נבדק מול מקורות", ולא "אומת": הדפים המלאים לא נפתחו.
 * כל פריט נושא מקור, סימון "נבדק מול מקורות" או "לא אומת" ואיכות מיקום (מקור / בניין OSM / משוער לפי רחוב / ללא מיקום).
 * קובץ חדש בלבד: לא נוגע ב-world.js. ?intel=0 מכבה, ?intel=1 פותח את הלוח. מקור הנתונים קבוע (אין פרמטר כתובת – צוות אדום, XSS).
 */
(function (root) {
  'use strict';
  const _search = (() => { try { return root.location ? root.location.search : ''; } catch (_) { return ''; } })();
  if (!root || !root.YZW || typeof root.YZW.register !== 'function' || /[?&]intel=0\b/.test(_search)) return;

  const KIND = {
    spots: { he: 'ספוטים', ic: '⭐', c: '#f5c542' },
    construction: { he: 'בבנייה', ic: '🏗', c: '#ff7a1a' },
    planning: { he: 'בתכנון', ic: '📐', c: '#4da3ff' },
    land: { he: 'קרקעות', ic: '🟩', c: '#3ccf6e' },
    renewal: { he: 'התחדשות', ic: '♻', c: '#c86bff' },
    muni: { he: 'עירייה וכתבות', ic: '📰', c: '#ff5c8a' },
    gis: { he: 'מקורות GIS', ic: '🗂', c: '#9aa4b2' },
  };
  const ORDER = ['spots', 'construction', 'planning', 'land', 'renewal', 'muni', 'gis'];
  const LOC = { src: '📍 מיקום מהמקור', osm: '🏢 לפי בניין במפת OSM', st: '≈ משוער: נקודה על הרחוב', approx: '≈ מיקום מקורב', none: '— ללא מיקום במפה' };

  // ---- פונקציות טהורות (נבדקות ב-test-intel.js)
  const PURE = {
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    safeUrl: u => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : null),
    counts: items => { const o = {}; for (const i of items || []) o[i.k] = (o[i.k] || 0) + 1; return o; },
    located: i => !!i && Number.isFinite(i.x) && Number.isFinite(i.y) && i.loc !== 'none',
    locLabel: l => LOC[l] || LOC.none,
    approxLoc: l => l === 'st' || l === 'approx',
    num: v => (Number.isFinite(Number(v)) ? String(Number(v)) : '0'),
    filter: (items, k, q) => {
      const t = String(q || '').trim();
      return (items || []).filter(i => (!k || k === 'all' || i.k === k) &&
        (!t || [i.n, i.addr, i.dev, i.st, i.nb, i.note, ...(i.dups || []).map(d => d.n), ...(i.rel || []).map(d => d.n)].some(v => v && String(v).includes(t))));
    },
  };

  const S = { W: null, data: null, on: false, kind: 'spots', q: '', sel: null, pins: null, ui: null, loading: null, pinsOn: true, gen: 0 };
  const esc = PURE.esc;
  const $ = id => document.getElementById(id);
  const DATA_URL = 'data/intel/ashdod.json';   // קבוע בכוונה

  function load() {
    if (S.data) return Promise.resolve(S.data);
    if (S.loading) return S.loading;
    S.loading = fetch(DATA_URL, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(d => { S.data = d; return d; }).catch(e => { S.loading = null; throw e; });
    return S.loading;
  }

  // ---- סיכות בסצנה
  // חומרים נשמרים במטמון לפי סוג/גודל/דיוק (לא נבנים מחדש בכל הקשה), ומשוחררים ב-dispose
  const MATS = new Map();
  function pinMat(THREE, k, big, approx) {
    const key = k + (big ? '!' : '') + (approx ? '~' : ''); if (MATS.has(key)) return MATS.get(key);
    const K = KIND[k] || KIND.spots, n = big ? 96 : 64, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d'); g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 5, 0, Math.PI * 2); g.fillStyle = K.c; g.fill();
    g.lineWidth = big ? 8 : 5; g.strokeStyle = '#fff'; if (approx) g.setLineDash([n / 9, n / 12]); g.stroke(); g.setLineDash([]);
    g.font = Math.round(n * 0.46) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#111'; g.fillText(approx ? '≈' : K.ic, n / 2, n / 2 + 2);
    const t = new THREE.CanvasTexture(cv); t.needsUpdate = true;
    const m = new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true, opacity: approx ? 0.62 : 1 });
    MATS.set(key, m); return m;
  }
  function disposeMats() { for (const m of MATS.values()) { try { m.map && m.map.dispose(); m.dispose(); } catch (_) {} } MATS.clear(); }
  function clearPins() {
    const P = S.pins; if (!P) return; S.pins = null;
    try { P.group.parent && P.group.parent.remove(P.group); } catch (_) {}
    try { P.lineGeo.dispose(); P.lineMat.dispose(); } catch (_) {}
  }
  function buildPins() {
    clearPins();
    const W = S.W, THREE = (W && W.THREE) || root.THREE; if (!W || !THREE || !W.scene || !S.data || !S.pinsOn) return;
    const list = PURE.filter(S.data.items, S.kind, S.q).filter(PURE.located); if (!list.length) return;
    const group = new THREE.Group(); group.name = 'yz-intel-pins'; group.renderOrder = 999;
    const seg = [], pts = [];
    for (const it of list) {
      const p = W.coords.toScene(it.x, it.y); if (!p || !Number.isFinite(p.x)) continue;
      const y0 = Math.max(0, W.data.H(p.x, p.z)), big = S.sel && S.sel.id === it.id, top = y0 + (big ? 60 : 38);
      const s = new THREE.Sprite(pinMat(THREE, it.k, big, PURE.approxLoc(it.loc))); s.position.set(p.x, top, p.z); s.scale.set(big ? 0.07 : 0.045, big ? 0.07 : 0.045, 1); s.renderOrder = 1000; s.userData.intel = it;
      group.add(s); pts.push({ it, v: s.position });
      seg.push(p.x, y0, p.z, p.x, top, p.z);
    }
    const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthTest: false });
    const lines = new THREE.LineSegments(lineGeo, lineMat); lines.renderOrder = 998; group.add(lines);
    W.scene.add(group); S.pins = { group, lineGeo, lineMat, pts };
  }
  function pickPin(cx, cy) {
    const P = S.pins, W = S.W; if (!P || !W || !W.camera || !W.renderer) return null;
    const r = W.renderer.domElement.getBoundingClientRect(); let best = null, bd = 30 * 30;
    for (const q of P.pts) {
      const v = q.v.clone().project(W.camera); if (v.z > 1 || v.z < -1) continue;
      const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height, d = (sx - cx) ** 2 + (sy - cy) ** 2;
      if (d < bd) { bd = d; best = q.it; }
    }
    return best;
  }

  // ---- טיסה לפריט
  function fly(it) {
    const W = S.W; if (!W || !PURE.located(it)) return false;
    const p = W.coords.toScene(it.x, it.y); if (!p || !Number.isFinite(p.x)) return false;
    const B = W.data && W.data.bounds;
    if (B && (p.x < B.minx || p.x > B.maxx || p.z < B.minz || p.z > B.maxz)) { YZW.notice('🔎 הפריט מחוץ לעולם התלת־ממד', { kind: 'info', ms: 2400 }); return false; }
    const y = Math.max(0, W.data.H(p.x, p.z));
    const dv = root.YZDev && root.YZDev.D;
    if (!(dv && dv.on)) { try { YZW.setMode('dev', false, { x: p.x, y, z: p.z }); } catch (_) {} }
    const D = root.YZDev && root.YZDev.D;
    if (D && D.on) { const d0 = Number.isFinite(D.dist) ? D.dist : 900; D.fly = { a: { x: D.tx, z: D.tz, d: d0 }, b: { x: p.x, z: p.z, d: it.k === 'spots' ? 380 : 520 }, t: 0 }; }
    return true;
  }

  // ---- ממשק
  function css() {
    if ($('yzIntelCss')) return;
    const st = document.createElement('style'); st.id = 'yzIntelCss';
    st.textContent = `#yzIntelB{position:fixed;z-index:13;left:8px;top:calc(env(safe-area-inset-top) + 180px);font-weight:700;font-size:13px;padding:6px 10px;min-height:36px}
body.yz-ovl #yzIntelB,body.yz-ovl #yzIntelP,body.yz-map-open #yzIntelB,body.yz-map-open #yzIntelP,body.yz-cmp #yzIntelB,body.yz-acct-open #yzIntelB,body.yz-acct-open #yzIntelP,body.yz-chess #yzIntelB,body.yz-chess #yzIntelP,body.yz-clean #yzIntelB,body.yz-clean #yzIntelP,body.inside #yzIntelB,body.inside #yzIntelP,body[data-yz-mode=region] #yzIntelB,body[data-yz-mode=globe] #yzIntelB{display:none!important}
#yzIntelP{position:fixed;z-index:30;left:0;right:0;bottom:0;max-height:max(50vh,min(62vh,calc(100vh - 280px)));max-height:max(50dvh,min(62dvh,calc(100dvh - 280px)));display:none;flex-direction:column;direction:rtl;text-align:right;background:rgba(14,18,26,.96);color:#eef2f7;border-top:2px solid #f5c542;border-radius:14px 14px 0 0;font:14px/1.4 system-ui,sans-serif;padding-bottom:env(safe-area-inset-bottom)}
#yzIntelP.on{display:flex}#yzIntelP.min{max-height:max(34vh,min(36vh,calc(100vh - 300px)))}#yzIntelP.min .tools{display:none}#yzIntelP.min .foot{font-size:10px;padding:2px 10px}#yzIntelP .hd,#yzIntelP .tabs,#yzIntelP .tools,#yzIntelP .foot{flex:none}#yzIntelP .hd{cursor:pointer}#yzIntelP .hd{display:flex;align-items:center;gap:8px;padding:8px 10px 4px}#yzIntelP .hd b{flex:1;font-size:15px}
#yzIntelP .x{background:none;border:0;color:#fff;font-size:22px;min-width:40px;min-height:40px}
#yzIntelP .tabs{display:flex;gap:6px;overflow-x:auto;padding:4px 10px;scrollbar-width:none}#yzIntelP .tabs button{flex:none;border:1px solid #3a4352;background:#1c2330;color:#eef2f7;border-radius:16px;padding:6px 10px;min-height:36px;font-size:13px}
#yzIntelP .tabs button.on{background:#f5c542;color:#111;border-color:#f5c542;font-weight:700}
#yzIntelP .tools{display:flex;gap:8px;padding:4px 10px}#yzIntelP input{flex:1;min-width:0;background:#0b0f15;border:1px solid #3a4352;color:#fff;border-radius:8px;padding:7px 9px;font-size:16px}
#yzIntelP .tools label{display:flex;align-items:center;gap:4px;font-size:12px;white-space:nowrap}
#yzIntelP .list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 10px 10px;-webkit-overflow-scrolling:touch}
#yzIntelP .row{display:block;width:100%;text-align:right;background:#161c27;border:1px solid #263041;color:#eef2f7;border-radius:10px;padding:8px 10px;margin:5px 0;font-size:14px}
#yzIntelP .row small{display:block;color:#9fb0c6;font-size:12px;margin-top:2px}#yzIntelP .tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:8px;margin-inline-start:4px;background:#3a2a10;color:#ffcf70}
#yzIntelP .card h3{margin:4px 0 6px;font-size:16px}#yzIntelP .card p{margin:4px 0}#yzIntelP .card .k{color:#9fb0c6}#yzIntelP .card a{color:#7cc4ff;word-break:break-all}
#yzIntelP .card .red{background:#2a1218;border:1px solid #6b2333;border-radius:8px;padding:6px 8px;margin:6px 0;font-size:13px}
#yzIntelP .card .act{display:flex;gap:8px;margin:8px 0}#yzIntelP .card .act button{flex:1;min-height:40px;border-radius:10px;border:0;font-weight:700;background:#f5c542;color:#111}#yzIntelP .card .act button.sec{background:#263041;color:#eef2f7}
#yzIntelP .foot{font-size:11px;color:#8191a6;padding:4px 10px 8px}`;
    document.head.appendChild(st);
  }
  function ui() {
    if (S.ui) return S.ui; css();
    const b = document.createElement('button'); b.id = 'yzIntelB'; b.className = 'btn'; b.textContent = '🔎 מודיעין';
    b.setAttribute('aria-label', 'שכבת מודיעין עירוני: אתרי בנייה, תכנון, קרקעות, התחדשות');
    b.onclick = () => (S.on ? close() : open());
    const p = document.createElement('div'); p.id = 'yzIntelP'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'מודיעין עירוני אשדוד');
    p.innerHTML = `<div class="hd"><b>🔎 מודיעין עירוני · אשדוד <span style="font-weight:400;font-size:11px;color:#8191a6">v0.7.2</span></b><button class="x" aria-label="סגירה">✕</button></div>
<div class="tabs"></div><div class="tools"><input type="search" placeholder="חיפוש: רחוב, יזם, שם…" aria-label="חיפוש"><label><input type="checkbox" checked> סיכות</label></div><div class="list"></div>
<div class="foot">✔ = נבדק מול מקורות ב-27.12.2026, לפי תקצירי חיפוש. <b>לא אומת</b> = חסרה הוכחה. "≈" = מיקום משוער. נתונים: ויקיפדיה (CC-BY-SA), OSM (ODbL); כתבות ואתרי ממשל לעיון בלבד.</div>`;
    document.body.appendChild(b); document.body.appendChild(p);
    p.querySelector('.x').onclick = ev => { ev.stopPropagation(); close(); };
    p.querySelector('.hd').onclick = () => p.classList.toggle('min');
    const inp = p.querySelector('.tools input[type=search]'); let qt = 0; inp.oninput = () => { S.q = inp.value; S.sel = null; render(); clearTimeout(qt); qt = setTimeout(buildPins, 220); };
    const cb = p.querySelector('.tools input[type=checkbox]'); cb.onchange = () => { S.pinsOn = cb.checked; buildPins(); };
    p.querySelector('.list').addEventListener('click', ev => {
      const t = ev.target.closest('[data-id],[data-act]'); if (!t) return;
      if (t.dataset.act === 'back') { S.sel = null; render(); buildPins(); return; }
      if (t.dataset.act === 'fly') { if (fly(S.sel)) U0().p.classList.add('min'); return; }
      const it = S.data.items.find(i => i.id === t.dataset.id); if (it) select(it, true);
    });
    S.ui = { b, p }; return S.ui;
  }
  function render() {
    const U = S.ui; if (!U || !S.data) return;
    const cnt = PURE.counts(S.data.items);
    U.p.querySelector('.tabs').innerHTML = ORDER.filter(k => cnt[k]).map(k => `<button data-k="${k}" class="${k === S.kind ? 'on' : ''}">${KIND[k].ic} ${KIND[k].he} ${cnt[k]}</button>`).join('') +
      `<button data-k="about" class="${S.kind === 'about' ? 'on' : ''}">ℹ על הנתונים</button>`;
    U.p.querySelectorAll('.tabs button').forEach(bt => { bt.onclick = () => { S.kind = bt.dataset.k; S.sel = null; render(); buildPins(); }; });
    const L = U.p.querySelector('.list');
    if (S.kind === 'about') { L.innerHTML = about(); return; }
    if (S.sel) { L.innerHTML = card(S.sel); L.scrollTop = 0; return; }
    const list = PURE.filter(S.data.items, S.kind, S.q);
    L.innerHTML = list.length ? list.map(i => `<button class="row" data-id="${esc(i.id)}">${PURE.located(i) ? (PURE.approxLoc(i.loc) ? '<span style="opacity:.7">≈ </span>' : '📍 ') : '<span style="opacity:.5">○ </span>'}${i.ver === true ? '<span style="color:#7fe0a0" title="נבדק מול מקורות">✔</span> ' : ''}${esc(i.n)}${i.ver === true ? '' : '<span class="tag">לא אומת</span>'}
<small>${esc([i.st, i.dev, i.nb || i.addr].filter(Boolean).join(' · ') || i.cat || '')}</small></button>`).join('') : '<p>אין פריטים.</p>';
  }
  function card(i) {
    const K = KIND[i.k] || KIND.spots;
    const kv = (k, v) => (v ? `<p><span class="k">${k}:</span> ${esc(v)}</p>` : '');
    const src = (i.src || []).map(PURE.safeUrl).filter(Boolean).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^https?:\/\//, '').slice(0, 70))}</a>`).join('<br>');
    const red = (i.red || []).map(r => `<div class="red">⚠ צוות אדום (${esc(r.severity)}): ${esc(r.problem)}${r.fix ? '<br><span class="k">תיקון מוצע:</span> ' + esc(r.fix) : ''}</div>`).join('');
    const dups = (i.dups || []).map(d => `<div class="red" style="background:#141f2c;border-color:#2b4a6b">🔁 אותו פרויקט מופיע גם ב"${esc((KIND[d.k] || {}).he || d.k)}"${d.n ? ': ' + esc(d.n) : ''}${d.status ? ' בסטטוס "' + esc(d.status) + '"' : ''}</div>`).join('');
    return `<div class="card"><h3>${K.ic} ${esc(i.n)}</h3>
<p>${i.ver === true ? '<span style="color:#7fe0a0">✔ נבדק מול מקורות</span>' : '<span class="tag">לא אומת</span>'} <span class="k">${esc(PURE.locLabel(i.loc))}${i.street ? ' (' + esc(i.street) + ')' : ''}${i.osm_name ? ' (' + esc(i.osm_name) + ')' : ''}</span></p>
<div class="act">${PURE.located(i) ? '<button data-act="fly">✈ טוס לשם</button>' : ''}<button class="sec" data-act="back">→ לרשימה</button></div>
${kv('סוג', i.cat)}${kv('סטטוס', i.st)}${kv('יזם/גורם', i.dev)}${kv('יחידות', i.units)}${kv('תאריך', i.date)}${kv('כתובת', i.addr)}${kv('שכונה', i.nb)}
<p>${esc(i.note)}</p>${red}${dups}${(i.rel || []).length ? '<p class="k">קשור (מקומות סמוכים או חופפים):</p>' + i.rel.map(r => `<button class="row" data-id="${esc(r.id)}">${esc(r.n)}</button>`).join('') : ''}
<p class="k">מקורות:</p><p>${src || '—'}</p>${i.lic ? `<p class="k" style="font-size:12px">${esc(i.lic)}</p>` : ''}</div>`;
  }
  function about() {
    const d = S.data, st = d.stats || {}, loc = st.loc || {}, N = PURE.num;
    const red = (d.red || []).map(r => `<div class="red">⚖ ${esc(r.verdict)}<br>${esc(r.coherence_he)}</div>`).join('');
    const chk = ((d.check || {}).note_he || []).map(t => `<p>${esc(t)}</p>`).join('');
    const sums = ORDER.filter(k => d.summaries && d.summaries[k]).map(k => `<p><b>${KIND[k].ic} ${KIND[k].he}</b><br>${esc(d.summaries[k]).replace(/\n/g, '<br>')}</p>`).join('');
    return `<div class="card"><h3>ℹ על הנתונים</h3>
<p>${N(d.items.length)} פריטים · ${N(+N(loc.src) + +N(loc.osm) + +N(loc.st) + +N(loc.approx))} עם מיקום במפה (${N(loc.src)} מהמקור, ${N(loc.osm)} לפי בניין OSM, ${N(loc.st)} משוער לפי רחוב, ${N(loc.approx)} מקורב) · ${N(loc.none)} ברשימה בלבד.</p>
${chk}<p>הוצאו ${N(st.dropped)} פריטים שגויים, ישנים או כפולים, ואוחדו ${N(st.merged)}.</p>${red}${sums}</div>`;
  }
  const U0 = () => S.ui;
  function select(it, flyToo) { S.sel = it; S.kind = it.k; render(); buildPins(); if (flyToo && PURE.located(it) && fly(it) && S.ui) S.ui.p.classList.add('min'); }
  // לוח אחד בכל פעם (playtest 0.7.4: ☰ נפתח מעל לוח המודיעין והם נערמו)
  function closeOthers() {
    try { if (root.YZW && root.YZW.closeSheet) root.YZW.closeSheet(); } catch (_) {}
    const m = $('menu'); if (m) m.style.display = 'none';
    const mr = $('yzMore'), mb = $('yzMoreB'); if (mr) mr.classList.remove('open'); if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
  }
  function open() {
    closeOthers(); const U = ui(); S.on = true; U.p.classList.add('on'); U.b.textContent = '✕ מודיעין';
    if (!S.data) U.p.querySelector('.list').innerHTML = '<p>טוען…</p>';
    return load().then(() => { if (!S.on) return; render(); buildPins(); }).catch(e => { U.p.querySelector('.list').innerHTML = '<p>שגיאה בטעינת הנתונים: ' + esc(e.message) + '</p>'; });
  }
  function close() { S.on = false; const U = S.ui; if (U) { U.p.classList.remove('on', 'min'); U.b.textContent = '🔎 מודיעין'; } clearPins(); }

  // הקשה על סיכה: מאזינים על window בשלב capture, כי 40-dev עוצר את האירוע לפני שהוא מגיע ל-canvas במצב 'dev'.
  // לא עוצרים את האירוע בעצמנו, כדי לא להשאיר את 40-dev ו-game.js עם מצביע "תקוע".
  let L = null, down = null, placeT = 0, offMode = null;
  // מיקום הכפתור: ליד "אזורי"/"כדור" כשהם מוצגים; אחרת המקום הפנוי הראשון בטור השמאלי (לא על השעון/תגים/כפתורים)
  const AVOID = '#yzBadge,#yzMp,#yzw-version-badge,#yzWanted,#yzGlobeB,#yzRegB,#yzGlobeZ,#joy,#acts,.btn,button';
  function visRect(e) { if (!e || e.id === 'yzIntelB' || e.closest('#yzIntelP')) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return null; const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 ? q : null; }
  function placeBtn() {
    const U = S.ui; if (!U) return; const b = U.b, bw = b.offsetWidth || 84, bh = b.offsetHeight || 36;
    const anchors = ['yzRegB', 'yzGlobeB'].map($).map(e => visRect(e) && e).filter(Boolean);
    const rects = [...document.querySelectorAll(AVOID)].map(visRect).filter(Boolean);
    const free = (x, y) => x + bw <= innerWidth - 4 && y + bh <= innerHeight - 4 && !rects.some(q => !(q.right <= x - 2 || q.left >= x + bw + 2 || q.bottom <= y - 2 || q.top >= y + bh + 2));
    const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0;
    const cands = [];
    if (anchors.length) { const r = anchors.map(e => e.getBoundingClientRect()).reduce((a, c) => (c.right > a.right ? c : a)); cands.push([Math.round(r.right + 6), Math.round(r.top)]); }
    for (const y of [180, 224, 268, 312, 356]) cands.push([8, sat + y]);
    for (const y of [180, 224, 268]) cands.push([100, sat + y]);
    const c = cands.find(([x, y]) => free(x, y)) || cands[0];
    const L = c[0] + 'px', T = c[1] + 'px'; if (b.style.left !== L) b.style.left = L; if (b.style.top !== T) b.style.top = T;
  }
  const def = {
    id: 'intel', name: 'מודיעין עירוני (אשדוד)', dept: 'integration', order: 47,
    init(world, plApi) {
      if (S.W) def.dispose();
      S.W = world; const g = ++S.gen; ui();
      const el = world.renderer && world.renderer.domElement;
      if (el) {
        const onDown = e => { down = e.target === el ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; };
        const onUp = e => {
          const d0 = down; down = null; if (!d0 || e.target !== el || d0.id !== e.pointerId || !S.pins) return;
          if (Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8) return;
          const it = pickPin(e.clientX, e.clientY); if (it) { if (!S.on) open().then(() => select(it, false)); else select(it, false); }
        };
        root.addEventListener('pointerdown', onDown, true); root.addEventListener('pointerup', onUp, true); L = { onDown, onUp };
      }
      const onMode = e => { const m = (e && (e.id || e.to)) || (document.body && document.body.dataset.yzMode); if (m === 'region' || m === 'globe') close(); setTimeout(placeBtn, 50); };
      try { if (root.YZW.bus && root.YZW.bus.on) offMode = root.YZW.bus.on('mode', onMode) || null; else if (plApi && plApi.on) offMode = plApi.on('mode', onMode) || null; } catch (_) {}
      const onTop = e => { if (S.on && e.target && e.target.closest && e.target.closest('#bMenu,#yzMoreB,#mode')) close(); };
      document.addEventListener('click', onTop, true); L = L || {}; L.onTop = onTop;
      placeT = setInterval(placeBtn, 1000); placeBtn();
      if (/[?&]intel=1\b/.test(_search)) setTimeout(() => { if (g === S.gen) open(); }, 1500);
    },
    dispose() {
      S.gen++; close(); clearInterval(placeT);
      if (L) { if (L.onDown) { root.removeEventListener('pointerdown', L.onDown, true); root.removeEventListener('pointerup', L.onUp, true); } if (L.onTop) document.removeEventListener('click', L.onTop, true); L = null; }
      if (typeof offMode === 'function') { try { offMode(); } catch (_) {} } offMode = null;
      if (S.ui) { try { S.ui.b.remove(); S.ui.p.remove(); } catch (_) {} S.ui = null; }
      const c = $('yzIntelCss'); if (c) c.remove();
      disposeMats(); S.W = null; S.q = ''; S.sel = null; S.kind = 'spots'; S.pinsOn = true;
    },
  };
  root.YZIntel = { S, PURE, open, close, select, fly, load, _html: { card, about } };
  try { root.YZW.register(def); } catch (_) {}
})(typeof window !== 'undefined' ? window : this);
