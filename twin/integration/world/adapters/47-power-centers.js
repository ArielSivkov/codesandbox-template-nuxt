/* 47-power-centers.js — שכבת "100 מוקדי הכוח" במצב המדינה (חבילה 038, ESH27).
 *
 * מה זה:
 *   מציג 100 מוקדי כוח מאומתים בישראל (ממשל, מורשת ודת, ידע ובריאות, תיירות, כלכלה, תשתית, מרכז אזורי)
 *   מתוך data/national/power_centers_100.geojson:
 *   1. במבט "כדור" / "ישראל" (67-globe.js) — נקודות צבועות לפי קטגוריה + שמות (עם סינון חפיפות נקי).
 *   2. בעין הגדולה (40-dev.js) מעל 6 ק"מ — אותה שכבה מוטלת מעל כיפת האופק.
 *   3. מצב עיר (ברחוב, ברכב, ברחפן): מוקדים בתוך תחום האריחים ועד 6 ק"מ מהמצלמה מוצגים במקומם, 28 מ' מעל הקרקע.
 *      ההחלטה: הטווין המפורט הוא אשדוד, ולכן ההצגה במקום מוגבלת לרדיוס קרוב (בנקודת ההתחלה: מוקדי אשדוד בלבד).
 *      הכיסוי הארצי (il/nat.json) מרחיב את התחום לכל הארץ, כך שגם בירושלים (שערי הכניסה) יופיעו המוקדים הקרובים.
 *      את הארץ כולה רואים במבט־על: בכדור או בעין הגדולה מעל 6 ק"מ.
 *   4. לחיצה על נקודה פותחת כרטיס (שם, למה, מקור, מחוז, ITM), ובתוך תחום האריחים הטעונים גם טסה אליה.
 *
 * לוגיקה טהורה מיוצאת ל-Node (tools/test-power-centers.js). כיבוי: ?powercenters=0.
 */
(function (root) {
  'use strict';

  const DATA_URL = 'data/national/power_centers_100.geojson';
  const MIN_EYE_DIST_M = 6000;
  const CITY_MAX_DIST_M = 6000;   // מצב עיר: מוקדים בתוך האריחים עד 6 ק"מ מהמצלמה
  const CITY_PIN_H_M = 28;        // גובה הסיכה מעל הקרקע במצב עיר
  const RE_KM = 6371;
  const RE_M = 6371000;
  const FAR_FLAT_M = 12000;
  const D2R = Math.PI / 180;

  const CATEGORY_COLORS = Object.freeze({
    'ממשל': '#ef5350',
    'מורשת ודת': '#f2b84b',
    'ידע ובריאות': '#4fc3f7',
    'תיירות': '#66bb6a',
    'כלכלה': '#ba68c8',
    'תשתית': '#ff9800',
    'מרכז אזורי': '#26c6da',
  });
  const FALLBACK_COLOR = '#cfd8dc';

  const safeStr = v => {
    if (v == null || typeof v === 'symbol') return '';
    try { return String(v); } catch (_) { return ''; }
  };
  const esc = s => safeStr(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : NaN);

  function categoryColor(cat) {
    const k = safeStr(cat).trim();
    return Object.prototype.hasOwnProperty.call(CATEGORY_COLORS, k) ? CATEGORY_COLORS[k] : FALLBACK_COLOR;
  }

  function isSafeUrl(u) {
    const s = safeStr(u).trim();
    return /^https?:\/\/[^\s"'<>]+$/i.test(s);
  }

  function parseGeoJSON(raw) {
    let data = raw;
    if (typeof raw === 'string') {
      try { data = JSON.parse(raw); } catch (_) { return { ok: false, error: 'invalid-json', features: [], byId: new Map(), categories: {} }; }
    }
    if (!data || typeof data !== 'object' || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
      return { ok: false, error: 'not-feature-collection', features: [], byId: new Map(), categories: {} };
    }
    const features = [];
    const byId = new Map();
    const categories = {};
    for (let i = 0; i < data.features.length; i++) {
      const f = data.features[i];
      if (!f || typeof f !== 'object') continue;
      const p = (f.properties && typeof f.properties === 'object') ? f.properties : {};
      const coords = (f.geometry && f.geometry.type === 'Point' && Array.isArray(f.geometry.coordinates)) ? f.geometry.coordinates : null;
      const lon = Number.isFinite(num(p.lon)) ? num(p.lon) : (coords ? num(coords[0]) : NaN);
      const lat = Number.isFinite(num(p.lat)) ? num(p.lat) : (coords ? num(coords[1]) : NaN);
      const itm_e = num(p.itm_e);
      const itm_n = num(p.itm_n);
      const name_he = safeStr(p.name_he).trim();
      if (!name_he || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      if (!Number.isFinite(itm_e) || !Number.isFinite(itm_n)) continue;
      const id = Number.isFinite(num(p.id)) ? Math.round(num(p.id)) : (i + 1);
      const category = safeStr(p.category).trim() || 'אחר';
      const rec = Object.freeze({
        id,
        name_he,
        name_en: safeStr(p.name_en).trim(),
        category,
        color: categoryColor(category),
        district: safeStr(p.district).trim(),
        city: safeStr(p.city).trim(),
        itm_e: Math.round(itm_e),
        itm_n: Math.round(itm_n),
        lat,
        lon,
        why_he: safeStr(p.why_he).trim(),
        source_url: isSafeUrl(p.source_url) ? safeStr(p.source_url).trim() : '',
        confidence: safeStr(p.confidence).trim(),
        verified_by: safeStr(p.verified_by).trim(),
      });
      features.push(rec);
      byId.set(id, rec);
      categories[category] = (categories[category] || 0) + 1;
    }
    return { ok: features.length > 0, error: features.length > 0 ? null : 'empty', features, byId, categories };
  }

  function inTileBounds(sc, bounds) {
    if (!sc || !bounds) return false;
    const x = num(sc.x), z = num(sc.z);
    const minx = num(bounds.minx), maxx = num(bounds.maxx), minz = num(bounds.minz), maxz = num(bounds.maxz);
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(minx) || !Number.isFinite(maxx) || !Number.isFinite(minz) || !Number.isFinite(maxz)) return false;
    return x >= minx && x <= maxx && z >= minz && z <= maxz;
  }

  function isBigEyeActive(devState, farView) {
    if (!devState || !devState.on) return false;
    const dist = num(devState.dist);
    const alt = farView ? num(farView.alt) : NaN;
    return (Number.isFinite(dist) && dist > MIN_EYE_DIST_M) || (Number.isFinite(alt) && alt > MIN_EYE_DIST_M);
  }

  // מצב התצוגה: 'globe' | 'eye' | 'city' | null
  function pickMode(globeActive, eyeActive, cityOn) {
    if (globeActive) return 'globe';
    if (eyeActive) return 'eye';
    return cityOn ? 'city' : null;
  }

  function cityPinVisible(sc, bounds, camPos, maxDist) {
    if (!inTileBounds(sc, bounds) || !camPos) return false;
    const d = Math.hypot(num(sc.x) - num(camPos.x), num(sc.z) - num(camPos.z));
    return Number.isFinite(d) && d <= (Number.isFinite(maxDist) ? maxDist : CITY_MAX_DIST_M);
  }

  function ll2v(lat, lon, r) {
    const p = lat * D2R, l = lon * D2R;
    return [r * Math.cos(l) * Math.cos(p), r * Math.sin(p), -r * Math.sin(l) * Math.cos(p)];
  }

  function horizonVisible(pt, camArr, R) {
    const rp = Math.hypot(pt[0], pt[1], pt[2]);
    const rc = Math.hypot(camArr[0], camArr[1], camArr[2]);
    if (!(rp > 1e-9) || !(rc > 1e-9)) return false;
    const cosAng = (pt[0] * camArr[0] + pt[1] * camArr[1] + pt[2] * camArr[2]) / (rp * rc);
    return cosAng > Math.min(1, R / rc);
  }

  function curveDropM(dx, dz) {
    const r = Math.hypot(dx, dz);
    if (!Number.isFinite(r) || r <= FAR_FLAT_M) return 0;
    return (r * r - FAR_FLAT_M * FAR_FLAT_M) / (2 * RE_M);
  }

  function declutterLabels(items, minDx, minDy) {
    const dxLim = Number.isFinite(minDx) && minDx > 0 ? minDx : 74;
    const dyLim = Number.isFinite(minDy) && minDy > 0 ? minDy : 22;
    const placed = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || !it.visible) { if (it) it.showLabel = false; continue; }
      let collides = false;
      for (let j = 0; j < placed.length; j++) {
        const q = placed[j];
        if (Math.abs(it.sx - q.sx) < dxLim && Math.abs(it.sy - q.sy) < dyLim) { collides = true; break; }
      }
      it.showLabel = !collides;
      if (!collides) placed.push(it);
    }
    return placed.length;
  }

  function buildCardHtml(pt, canFly) {
    const confCls = pt.confidence === 'גבוה' ? 'ok' : pt.confidence === 'בינוני' ? 'mid' : 'low';
    const srcHtml = pt.source_url
      ? `<a class="btn" style="padding:3px 8px;min-height:26px;font-size:12px" target="_blank" rel="noopener noreferrer" href="${esc(pt.source_url)}">🔗 פתיחת מקור</a>`
      : '';
    const verText = [pt.verified_by, pt.confidence ? `<span class="tag ${confCls}">${esc(pt.confidence)}</span>` : ''].filter(Boolean).join(' ');
    const locText = [pt.city, pt.district ? 'מחוז ' + pt.district : ''].filter(Boolean).join(' · ');
    const flyNote = canFly
      ? '<p class="note">הנקודה בתוך תחום האריחים הטעונים — אפשר לטוס אליה ישירות.</p>'
      : '<p class="note">מחוץ לתחום האריחים הטעונים כרגע — כרטיס מידע בלבד.</p>';
    const flyBtn = canFly ? '<button class="btn pri" id="yzPcFly">✈ טוס למוקד</button>' : '';
    let gmUrl = null;
    if (Number.isFinite(pt.itm_e) && Number.isFinite(pt.itm_n)) {
      if (root && root.ITM && typeof root.ITM.govmapUrl === 'function') {
        gmUrl = root.ITM.govmapUrl(pt.itm_e, pt.itm_n);
      } else if (pt.itm_e >= 100000 && pt.itm_e <= 300000 && pt.itm_n >= 350000 && pt.itm_n <= 820000) {
        gmUrl = `https://www.govmap.gov.il/?c=${Math.round(pt.itm_e)},${Math.round(pt.itm_n)}&z=10&lay=SUB_GUSH_ALL,PARCEL_ALL`;
      }
    }
    const gmBtn = gmUrl ? `<a class="btn" style="padding:4px 9px;min-height:28px;font-size:12px" target="_blank" rel="noopener noreferrer" href="${esc(gmUrl)}">🗺 גוש/חלקה ב-GovMap</a>` : '';
    const actsHtml = (flyBtn || gmBtn) ? `<div class="acts">${flyBtn}${gmBtn}</div>` : '';
    return `<h2><span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:${esc(pt.color)};flex:0 0 auto"></span>${esc(pt.name_he)}<button class="btn x" id="yzPcX" aria-label="סגירה">✕</button></h2>`
      + `<table>`
      + `<tr><td>קטגוריה</td><td><span class="tag" style="background:${esc(pt.color)}33;color:${esc(pt.color)};margin:0">${esc(pt.category)}</span></td></tr>`
      + (locText ? `<tr><td>מיקום</td><td>${esc(locText)}</td></tr>` : '')
      + `<tr><td>למה מוקד כוח</td><td>${esc(pt.why_he || '—')}</td></tr>`
      + `<tr><td>מקור ואימות</td><td>${verText || '—'}${srcHtml ? ' <div style="margin-top:4px">' + srcHtml + '</div>' : ''}</td></tr>`
      + `<tr><td>קואורדינטות (ITM)</td><td class="ltr">${pt.itm_e}, ${pt.itm_n}</td></tr>`
      + `</table>`
      + flyNote
      + actsHtml;
  }

  const core = Object.freeze({
    DATA_URL,
    MIN_EYE_DIST_M,
    CITY_MAX_DIST_M,
    CATEGORY_COLORS,
    FALLBACK_COLOR,
    categoryColor,
    isSafeUrl,
    parseGeoJSON,
    inTileBounds,
    isBigEyeActive,
    pickMode,
    cityPinVisible,
    ll2v,
    horizonVisible,
    curveDropM,
    declutterLabels,
    buildCardHtml,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = core;
    return;
  }

  let bootSearch = '';
  try { bootSearch = (root && root.location && typeof root.location.search === 'string') ? root.location.search : ''; } catch (_) { bootSearch = ''; }
  if (!root || !root.YZW || typeof root.YZW.register !== 'function' || !root.document || /[?&]powercenters=0\b/.test(bootSearch)) return;

  // ------------------------------------------------------------------ מצב דפדפן
  const S = {
    W: null,
    gen: 0,
    enabled: true,
    cityOn: true,
    ready: false,
    loading: false,
    error: null,
    features: [],
    byId: new Map(),
    categories: {},
    activeCat: null,
    selectedId: null,
    visibleMode: null,
    visibleCount: 0,
    labelCount: 0,
    legSig: '',
    scopeCats: null,
    scopeTotal: 0,
    scopeIsLocal: false,
    ui: { style: null, layer: null, legend: null },
    nodes: [],
    keyFn: null,
    readyPromise: null,
  };

  const $ = id => { try { return document.getElementById(id); } catch (_) { return null; } };
  const getDev = () => { try { return root.YZDev && root.YZDev.D; } catch (_) { return null; } };
  const getGlobe = () => { try { return root.YZGlobe && root.YZGlobe.S; } catch (_) { return null; } };
  const getFar = () => { try { return root.YZFar && root.YZFar.view; } catch (_) { return null; } };

  function toScenePoint(pt) {
    const W = S.W;
    if (!W || !W.coords || !pt) return null;
    try {
      if (typeof W.coords.fromRealITM === 'function') {
        const sc = W.coords.fromRealITM(pt.itm_e, pt.itm_n);
        if (sc && Number.isFinite(sc.x) && Number.isFinite(sc.z)) return sc;
      }
      if (typeof W.coords.wgs84ToItm === 'function' && typeof W.coords.fromRealITM === 'function') {
        const it = W.coords.wgs84ToItm(pt.lat, pt.lon);
        if (it && Number.isFinite(it.E) && Number.isFinite(it.N)) return W.coords.fromRealITM(it.E, it.N);
      }
    } catch (_) {}
    return null;
  }

  function isPointInBounds(pt) {
    const W = S.W;
    if (!W || !W.data || !W.data.bounds) return false;
    const sc = toScenePoint(pt);
    return sc ? inTileBounds(sc, W.data.bounds) : false;
  }

  function closeOtherPanels() {
    try { if (root.YZW && root.YZW.closeSheet) root.YZW.closeSheet(); } catch (_) {}
    try { if (root.YZAcct && root.YZAcct.close) root.YZAcct.close(); } catch (_) {}
    try { if (root.YZMP && root.YZMP.close) root.YZMP.close(); } catch (_) {}
    try { if (root.YZW_VersionHUD && root.YZW_VersionHUD.closePanel) root.YZW_VersionHUD.closePanel(); } catch (_) {}
    try { if (root.ESH27UnifiedSuite && root.ESH27UnifiedSuite.closeHud) root.ESH27UnifiedSuite.closeHud(); } catch (_) {}
    try { if (root.G27NPC && root.G27NPC.ui && root.G27NPC.ui.close) root.G27NPC.ui.close(); } catch (_) {}
    ['menu', 'env', 'mine', 'npcDlg'].forEach(id => { const el = $(id); if (el) el.style.display = 'none'; });
    const mr = $('yzMore'), mb = $('yzMoreB');
    if (mr) mr.classList.remove('open');
    if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
  }

  function flyToPoint(pt) {
    const W = S.W;
    if (!W || !pt) return false;
    const sc = toScenePoint(pt);
    if (!sc || !W.data || !inTileBounds(sc, W.data.bounds)) return false;
    const G = getGlobe();
    if (G && G.on && root.YZGlobe && typeof root.YZGlobe.landAt === 'function') {
      root.YZGlobe.landAt({ x: sc.x, z: sc.z, lat: pt.lat, lon: pt.lon });
      return true;
    }
    const D = getDev();
    if (D && D.on) {
      D.vel = null;
      D.vyaw = 0;
      D.tr = null;
      D.fly = {
        a: { x: Number.isFinite(D.tx) ? D.tx : sc.x, z: Number.isFinite(D.tz) ? D.tz : sc.z, d: Math.max(15, Number.isFinite(D.dist) ? D.dist : 1000) },
        b: { x: sc.x, z: sc.z, d: 650 },
        t: 0,
      };
      return true;
    }
    if (root.YZW && typeof root.YZW.setMode === 'function') {
      const y = (typeof W.data.H === 'function') ? Math.max(0, W.data.H(sc.x, sc.z)) : 0;
      root.YZW.setMode('dev', false, { x: sc.x, y, z: sc.z });
      const D2 = getDev();
      if (D2 && D2.on) {
        D2.fly = {
          a: { x: Number.isFinite(D2.tx) ? D2.tx : sc.x, z: Number.isFinite(D2.tz) ? D2.tz : sc.z, d: Math.max(15, Number.isFinite(D2.dist) ? D2.dist : 1000) },
          b: { x: sc.x, z: sc.z, d: 650 },
          t: 0,
        };
      }
      return true;
    }
    return false;
  }

  function openCard(pt, opts) {
    if (!pt) return false;
    const card = $('card');
    if (!card) return false;
    S.selectedId = pt.id;
    try { if (S.W && S.W.player) S.W.player.selected = null; } catch (_) {}
    closeOtherPanels();
    const canFly = isPointInBounds(pt);
    card.innerHTML = buildCardHtml(pt, canFly);
    card.style.display = 'block';
    card.dataset.yzPcId = String(pt.id);
    if (document.body) document.body.classList.add('yz-card-open');
    const bx = $('yzPcX');
    if (bx) bx.onclick = () => {
      card.style.display = 'none';
      delete card.dataset.yzPcId;
      S.selectedId = null;
      if (document.body) document.body.classList.remove('yz-card-open');
    };
    const bf = $('yzPcFly');
    if (bf) bf.onclick = () => flyToPoint(pt);
    if (canFly && (!opts || opts.autoFly !== false)) {
      flyToPoint(pt);
    }
    return true;
  }

  function selectById(id, opts) {
    const pt = S.byId.get(Number(id));
    if (!pt) return false;
    return openCard(pt, opts);
  }

  function buildUI() {
    if (S.ui.layer) return;
    const st = document.createElement('style');
    st.id = 'yzPcStyle';
    st.textContent = `#yzPcLayer{position:fixed;inset:0;z-index:11;pointer-events:none;overflow:hidden;display:none}
#yzPcLayer .pc-pin{position:absolute;left:0;top:0;transform:translate(-50%,-50%);pointer-events:auto;display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:24px;min-height:24px;background:transparent;border:0;padding:3px;margin:0;cursor:pointer;color:#eef3f8;font:700 11px/1.15 system-ui,-apple-system,"Segoe UI","Noto Sans Hebrew",Arial,sans-serif;direction:rtl;white-space:nowrap}
#yzPcLayer .pc-dot{width:9px;height:9px;border-radius:50%;border:1.5px solid rgba(5,10,18,.88);box-shadow:0 0 6px rgba(0,0,0,.75);flex:0 0 auto;transition:transform .12s ease}
#yzPcLayer .pc-pin:hover .pc-dot,#yzPcLayer .pc-pin.sel .pc-dot{transform:scale(1.45);border-color:#fff}
#yzPcLayer .pc-lbl{background:rgba(8,14,26,.78);border:1px solid rgba(255,255,255,.16);border-radius:9px;padding:1px 6px;text-shadow:0 1px 2px #000;display:none}
#yzPcLayer .pc-pin.lbl .pc-lbl,#yzPcLayer .pc-pin:hover .pc-lbl,#yzPcLayer .pc-pin:focus-visible .pc-lbl,#yzPcLayer .pc-pin.sel .pc-lbl{display:inline-block}
#yzPcLegend{position:fixed;z-index:12;top:calc(env(safe-area-inset-top) + 56px);right:8px;max-width:min(280px,calc(100vw - 16px));background:rgba(10,16,28,.86);border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:5px 8px;color:#eef3f8;font-size:11px;direction:rtl;display:none;backdrop-filter:blur(4px)}
#yzPcLegend .hdr{display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:700}
#yzPcLegend .cats{display:none;flex-wrap:wrap;gap:4px;margin-top:6px}
#yzPcLegend.open .cats{display:flex}
#yzPcLegend .cat{display:inline-flex;align-items:center;gap:4px;font:inherit;font-size:11px;color:#eef3f8;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:3px 8px;min-height:28px;cursor:pointer}
#yzPcLegend .cat.on{border-color:#f2b84b;background:rgba(242,184,75,.2)}
#yzPcLegend .sw{width:8px;height:8px;border-radius:50%;display:inline-block}`;
    document.head.appendChild(st);
    S.ui.style = st;

    const layer = document.createElement('div');
    layer.id = 'yzPcLayer';
    layer.setAttribute('aria-label', 'שכבת 100 מוקדי הכוח');
    document.body.appendChild(layer);
    S.ui.layer = layer;

    const legend = document.createElement('div');
    legend.id = 'yzPcLegend';
    document.body.appendChild(legend);
    S.ui.legend = legend;
  }

  function renderLegend() {
    const el = S.ui.legend;
    if (!el) return;
    const useLocal = !!S.scopeIsLocal && S.scopeCats;
    const catMap = useLocal ? S.scopeCats : S.categories;
    const cats = Object.keys(S.categories);
    const total = useLocal ? S.scopeTotal : S.features.length;
    const title = useLocal ? `📍 מוקדי כוח באזור · ${total}` : `📍 מוקדי כוח · ${total}`;
    const shownCats = useLocal ? cats.filter(c => (catMap[c] || 0) > 0 || S.activeCat === c) : cats;
    const chips = [`<button class="cat ${S.activeCat === null ? 'on' : ''}" data-cat="">הכל (${total})</button>`]
      .concat(shownCats.map(c => `<button class="cat ${S.activeCat === c ? 'on' : ''}" data-cat="${esc(c)}"><span class="sw" style="background:${esc(categoryColor(c))}"></span>${esc(c)} (${catMap[c] || 0})</button>`));
    el.innerHTML = `<div class="hdr" id="yzPcLegHdr"><span>${title}</span><span style="margin-inline-start:auto;opacity:.75">${el.classList.contains('open') ? '▴' : '▾'}</span></div><div class="cats">${chips.join('')}</div>`;
    const hdr = $('yzPcLegHdr');
    if (hdr) hdr.onclick = () => { el.classList.toggle('open'); renderLegend(); };
    el.querySelectorAll('.cat').forEach(btn => {
      btn.onclick = () => {
        const c = btn.dataset.cat || null;
        S.activeCat = (S.activeCat === c) ? null : c;
        S.legSig = '';
        renderLegend();
        refresh();
      };
    });
  }

  function rebuildNodes() {
    const layer = S.ui.layer;
    if (!layer) return;
    layer.textContent = '';
    S.nodes = [];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < S.features.length; i++) {
      const pt = S.features[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pc-pin';
      btn.dataset.id = String(pt.id);
      btn.dataset.cat = pt.category;
      btn.title = `${pt.name_he} (${pt.category})`;
      btn.setAttribute('aria-label', `${pt.name_he} · ${pt.category}`);
      btn.innerHTML = `<span class="pc-dot" style="background:${esc(pt.color)}"></span><span class="pc-lbl">${esc(pt.name_he)}</span>`;
      btn.style.display = 'none';
      btn.addEventListener('pointerdown', e => { e.stopPropagation(); });
      btn.addEventListener('click', e => { e.stopPropagation(); openCard(pt, { autoFly: S.visibleMode !== 'city' }); });
      frag.appendChild(btn);
      S.nodes.push({ pt, el: btn, sx: 0, sy: 0, visible: false, showLabel: false });
    }
    layer.appendChild(frag);
    renderLegend();
  }

  function loadData() {
    const myGen = ++S.gen;
    S.loading = true;
    S.error = null;
    if (typeof fetch !== 'function') {
      S.loading = false;
      S.error = 'no-fetch';
      return Promise.resolve(false);
    }
    S.readyPromise = fetch(DATA_URL)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(json => {
        if (myGen !== S.gen) return false;
        const parsed = parseGeoJSON(json);
        if (!parsed.ok) throw new Error(parsed.error || 'parse-failed');
        S.features = parsed.features;
        S.byId = parsed.byId;
        S.categories = parsed.categories;
        S.ready = true;
        S.loading = false;
        rebuildNodes();
        refresh();
        return true;
      })
      .catch(err => {
        if (myGen !== S.gen) return false;
        S.loading = false;
        S.error = safeStr(err && err.message ? err.message : err);
        return false;
      });
    return S.readyPromise;
  }

  const tmpV = (typeof THREE !== 'undefined' && THREE && typeof THREE.Vector3 === 'function') ? new THREE.Vector3() : null;

  function hideAll() {
    S.visibleMode = null;
    S.visibleCount = 0;
    S.labelCount = 0;
    if (S.ui.layer) S.ui.layer.style.display = 'none';
    if (S.ui.legend) S.ui.legend.style.display = 'none';
  }

  function refresh() {
    if (!S.W || !S.enabled || !S.ready || !S.ui.layer || !S.nodes.length || !tmpV) {
      hideAll();
      return;
    }
    const G = getGlobe();
    const D = getDev();
    const F = getFar();
    const globeActive = !!(G && G.on && G.built && G.cam && !G.busy);
    const eyeActive = !globeActive && isBigEyeActive(D, F);
    const mode = pickMode(globeActive, eyeActive, S.cityOn);
    if (!mode) {
      hideAll();
      return;
    }

    const w = Math.max(1, root.innerWidth || 1);
    const h = Math.max(1, root.innerHeight || 1);
    const cam = globeActive ? G.cam : S.W.camera;
    if (!cam || !cam.position) { hideAll(); return; }

    S.visibleMode = mode;
    S.ui.layer.style.display = 'block';
    if (S.ui.legend) S.ui.legend.style.display = 'block';

    const camArr = [cam.position.x, cam.position.y, cam.position.z];
    const globeMath = root.YZGlobe && root.YZGlobe.MATH;
    const tx = D ? (num(D.tx) || 0) : 0;
    const tz = D ? (num(D.tz) || 0) : 0;

    const visibleItems = [];
    const localCats = mode === 'city' ? {} : null;
    let localTotal = 0;
    for (let i = 0; i < S.nodes.length; i++) {
      const node = S.nodes[i];
      const pt = node.pt;
      node.visible = false;
      node.showLabel = false;
      let scCity = null;
      if (mode === 'city') {
        scCity = node.sc || (node.sc = toScenePoint(pt));
        if (scCity && cityPinVisible(scCity, S.W.data && S.W.data.bounds, cam.position, CITY_MAX_DIST_M)) {
          localTotal++;
          localCats[pt.category] = (localCats[pt.category] || 0) + 1;
        }
      }
      if (S.activeCat && pt.category !== S.activeCat) {
        node.el.style.display = 'none';
        continue;
      }

      if (globeActive) {
        const v3 = (globeMath && typeof globeMath.ll2v === 'function')
          ? globeMath.ll2v(pt.lat, pt.lon, RE_KM * 1.003)
          : ll2v(pt.lat, pt.lon, RE_KM * 1.003);
        const vis = (globeMath && typeof globeMath.isHorizonVisible === 'function')
          ? globeMath.isHorizonVisible(v3, camArr, RE_KM)
          : horizonVisible(v3, camArr, RE_KM);
        if (!vis) { node.el.style.display = 'none'; continue; }
        tmpV.set(v3[0], v3[1], v3[2]).project(cam);
      } else if (mode === 'city') {
        const sc = scCity;
        if (!sc || !cityPinVisible(sc, S.W.data && S.W.data.bounds, cam.position, CITY_MAX_DIST_M)) { node.el.style.display = 'none'; continue; }
        const gy = (S.W.data && typeof S.W.data.H === 'function') ? Math.max(0, S.W.data.H(sc.x, sc.z)) : 0;
        tmpV.set(sc.x, gy + CITY_PIN_H_M, sc.z).project(cam);
      } else {
        const sc = toScenePoint(pt);
        if (!sc) { node.el.style.display = 'none'; continue; }
        const drop = curveDropM(sc.x - tx, sc.z - tz);
        const baseY = (S.W.data && typeof S.W.data.H === 'function' && inTileBounds(sc, S.W.data.bounds))
          ? Math.max(0, S.W.data.H(sc.x, sc.z))
          : 0;
        tmpV.set(sc.x, baseY + 120 - drop, sc.z).project(cam);
      }

      if (!Number.isFinite(tmpV.x) || !Number.isFinite(tmpV.y) || !Number.isFinite(tmpV.z) || tmpV.z < -1 || tmpV.z > 1) {
        node.el.style.display = 'none';
        continue;
      }
      const sx = (tmpV.x * 0.5 + 0.5) * w;
      const sy = (-tmpV.y * 0.5 + 0.5) * h;
      if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) {
        node.el.style.display = 'none';
        continue;
      }
      node.sx = sx;
      node.sy = sy;
      node.visible = true;
      visibleItems.push(node);
    }

    // Prioritize selected item for label placement
    if (S.selectedId != null && visibleItems.length > 1) {
      visibleItems.sort((a, b) => (b.pt.id === S.selectedId ? 1 : 0) - (a.pt.id === S.selectedId ? 1 : 0));
    }

    const labelCount = declutterLabels(visibleItems, 80, 22);
    for (let i = 0; i < visibleItems.length; i++) {
      const node = visibleItems[i];
      node.el.style.display = 'inline-flex';
      node.el.style.left = node.sx.toFixed(1) + 'px';
      node.el.style.top = node.sy.toFixed(1) + 'px';
      node.el.classList.toggle('lbl', node.showLabel);
      node.el.classList.toggle('sel', node.pt.id === S.selectedId);
    }
    S.visibleCount = visibleItems.length;
    S.labelCount = labelCount;
    const isLocal = mode === 'city';
    const legSig = isLocal ? ('city:' + localTotal + ':' + (S.activeCat || '')) : ('nat:' + S.features.length + ':' + (S.activeCat || ''));
    if (legSig !== S.legSig) {
      S.scopeIsLocal = isLocal;
      S.scopeTotal = isLocal ? localTotal : S.features.length;
      S.scopeCats = isLocal ? localCats : S.categories;
      S.legSig = legSig;
      renderLegend();
    }
    if (mode === 'city' && !visibleItems.length) {
      if (S.activeCat) {
        S.ui.layer.style.display = 'none';
        if (S.ui.legend) S.ui.legend.style.display = 'block';
      } else {
        hideAll();
      }
    }
  }

  const api = {
    core,
    get ready() { return S.ready; },
    get count() { return S.features.length; },
    get features() { return S.features; },
    get categories() { return S.categories; },
    get readyPromise() { return S.readyPromise; },
    stats: () => ({
      ready: S.ready,
      enabled: S.enabled,
      cityOn: S.cityOn,
      count: S.features.length,
      visibleMode: S.visibleMode,
      visibleCount: S.visibleCount,
      labelCount: S.labelCount,
      selectedId: S.selectedId,
      error: S.error,
    }),
    setCity: v => { S.cityOn = !!v; refresh(); return S.cityOn; },
    setCategory: c => { S.activeCat = c ? String(c) : null; S.legSig = ''; renderLegend(); refresh(); return S.activeCat; },
    openCard,
    selectById,
    flyToPoint,
    refresh,
  };
  try { root.YZPowerCenters = api; } catch (_) {}

  const spec = {
    id: 'power-centers',
    name: '100 מוקדי הכוח (מצב המדינה)',
    dept: 'national (מצב מדינה)',
    order: 47,
    late: true,
    provides: ['power-centers'],
    requires: () => !!(typeof window !== 'undefined' && window.THREE && window.YZW && typeof document !== 'undefined'),
    settings: [{
      id: 'power-centers-on',
      label: '📍 100 מוקדי הכוח (כדור / עין גדולה > 6 ק״מ)',
      type: 'toggle',
      get: () => S.enabled,
      set: v => { S.enabled = !!v; refresh(); },
    }, {
      id: 'power-centers-city',
      label: '📍 מוקדי כוח קרובים (עד 6 ק״מ) גם ברחוב',
      type: 'toggle',
      get: () => S.cityOn,
      set: v => { S.cityOn = !!v; refresh(); },
    }],
    init(world) {
      if (!world) return;
      if (S.W) spec.dispose(S.W);
      S.W = world;
      buildUI();
      S.keyFn = e => {
        if (e && e.code === 'Escape' && S.selectedId != null) {
          const card = $('card');
          if (card && card.dataset.yzPcId) {
            card.style.display = 'none';
            delete card.dataset.yzPcId;
            S.selectedId = null;
            if (document.body) document.body.classList.remove('yz-card-open');
          }
        }
      };
      if (typeof addEventListener === 'function') addEventListener('keydown', S.keyFn);
      loadData();
    },
    update() {
      try { refresh(); } catch (_) {}
    },
    dispose() {
      S.gen++;
      if (S.keyFn && typeof removeEventListener === 'function') {
        try { removeEventListener('keydown', S.keyFn); } catch (_) {}
      }
      S.keyFn = null;
      for (const k of ['layer', 'legend', 'style']) {
        if (S.ui[k]) {
          try { S.ui[k].remove(); } catch (_) {}
          S.ui[k] = null;
        }
      }
      S.nodes = [];
      S.W = null;
      S.visibleMode = null;
      S.visibleCount = 0;
      S.labelCount = 0;
      S.selectedId = null;
    },
  };

  try { root.YZW.register(spec); } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
