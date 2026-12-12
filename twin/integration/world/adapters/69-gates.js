/* 69-gates.js – שערי כניסה לערים: ירושלים ראשונה (בקשת אריאל 02.12.2026)
 *
 * מה זה: קפיצה ישירה לנקודה ציבורית מוכרת בעיר אחרת, בלי לטוס אליה ובלי להיות שם פיזית (GPS).
 *   קישור:   ?gate=jerusalem (= שער יפו) · ?gate=kotel · ?gate=gonen …   או   ?ll=31.77668,35.22735 (רוחב,אורך WGS84)
 *   תפריט ☰: שורת "🚪 שערי ירושלים".    קוד: YZGates.go('jaffa-gate') → Promise עם תוצאה; האחרונה נשמרת ב-YZGates.last
 *
 * למה צריך: ירושלים כבר נמצאת בנתונים (אריחי הכיסוי הארצי, ענף israel-data) – אבל העולם נפתח רק באשדוד, והמפה הדו־ממדית
 *   תלויה באריחי רקע חיצוניים. השער לא תלוי באף שירות חיצוני.
 *
 * איך (שני שלבים, כי במרחק 60 ק"מ האריחים של היעד עוד לא בזיכרון והגובה שם עוד לא ידוע):
 *   ① מציבים את הדמות בנקודה ומחזיקים אותה (לא נופלת) בזמן שהאריחים שסביבה נטענים.
 *   ② כשנטענו: מציבים שוב על הקרקע האמיתית; אם הנקודה נפלה בתוך בניין – 1.2 מ' החוצה מהקיר הקרוב (אותו כלל כמו ב-GPS).
 *
 * אמת:
 *   · נקודות השערים = קואורדינטות WGS84 שנבדקו מול אריחי הכיסוי הארצי (02.12.2026): ליד כל שער יש בניין עם שם מוכר
 *     (העמודה near). face = כיוון מבט התחלתי במעלות מצפן (0 = צפון, 90 = מזרח).
 *   · הבניינים בירושלים הם עדיין קופסאות, וכ-95% מהגבהים מוערכים לפי כלל. השער לא משנה נתונים – רק מביא אותך לשם.
 *   · שערי "גונן" ו"קריית יובל" הם נקודות שכונתיות (אזורי התחדשות עירונית), לא אתר מסוים.
 *
 * לוגיקה טהורה (נבדקת ב-node: tools/test-gates.js) + חיבור לדפדפן דרך YZW. ?gates=0 מכבה את המודול.
 */
(function (root) {
  'use strict';

  const GATES = Object.freeze([
    Object.freeze({ id: 'jaffa-gate',     city: 'jerusalem', name: 'שער יפו',               lat: 31.77668, lon: 35.22735, face: 100, near: 'מגדל דוד · קניון ממילא' }),
    Object.freeze({ id: 'kotel',          city: 'jerusalem', name: 'רחבת הכותל',            lat: 31.77670, lon: 35.23395, face: 90,  near: 'הכותל המערבי' }),
    Object.freeze({ id: 'safra',          city: 'jerusalem', name: 'כיכר ספרא',             lat: 31.77975, lon: 35.22465, face: 0,   near: 'בנייני העירייה 5–9' }),
    Object.freeze({ id: 'chords-bridge',  city: 'jerusalem', name: 'הכניסה לעיר · גשר המיתרים', lat: 31.78890, lon: 35.19990, face: 90, near: 'מלון שערי ירושלים · מגדל מרום' }),
    Object.freeze({ id: 'olives-lookout', city: 'jerusalem', name: 'מצפה הר הזיתים',        lat: 31.77430, lon: 35.24380, face: 280, near: 'מלון שבע הקשתות' }),
    Object.freeze({ id: 'first-station',  city: 'jerusalem', name: 'התחנה הראשונה',         lat: 31.76720, lon: 35.22470, face: 180, near: 'תחנת הרכבת הישנה' }),
    Object.freeze({ id: 'gonen',          city: 'jerusalem', name: 'גונן (הקטמונים)',       lat: 31.75550, lon: 35.19750, face: 0,   near: 'נקודה שכונתית · אזור התחדשות' }),
    Object.freeze({ id: 'kiryat-yovel',   city: 'jerusalem', name: 'קריית יובל',            lat: 31.76520, lon: 35.17520, face: 0,   near: 'נקודה שכונתית · אזור התחדשות' }),
  ]);
  const ALIAS = Object.freeze({ jerusalem: 'jaffa-gate', jlm: 'jaffa-gate', 'ירושלים': 'jaffa-gate', 'old-city': 'jaffa-gate', katamonim: 'gonen' });
  const D2R = Math.PI / 180;

  const core = {
    GATES, ALIAS,
    WAIT_MS: 12000,    // כמה מחכים לאריחי היעד לפני שמציבים בכל מקרה (רשת איטית)
    PUSH_M: 1.2,       // מרחק מהקיר כשהנקודה נפלה בתוך בניין (כמו spawnAtLatLon ב-game.js)
    find(id) { if (typeof id !== 'string' || !id) return null; const k = id.trim().toLowerCase(); const real = Object.prototype.hasOwnProperty.call(ALIAS, k) ? ALIAS[k] : k; return GATES.find(g => g.id === real) || null; },
    /** ?gate=<מזהה> או ?ll=<lat>,<lon> → { gate } / { error, value } / null (אין בקשה) */
    parse(search) {
      if (search != null && typeof search !== 'string') return null;
      const q = new URLSearchParams(search || ''); const g = q.get('gate');
      if (g !== null) { const x = core.find(g); return x ? { gate: x } : { error: 'unknown-gate', value: g }; }
      const ll = q.get('ll');
      if (ll !== null) { const m = ll.split(',').map(s => (s.trim() === '' ? NaN : Number(s)));
        if (m.length >= 2 && Number.isFinite(m[0]) && Number.isFinite(m[1]) && Math.abs(m[0]) <= 90 && Math.abs(m[1]) <= 180)
          return { gate: { id: 'll', city: '', name: m[0].toFixed(5) + ', ' + m[1].toFixed(5), lat: m[0], lon: m[1], face: 0, near: '' } };
        return { error: 'bad-ll', value: ll }; }
      return null;
    },
    /** מעלות מצפן → heading של המשחק (קדימה = (sin h, cos h) בציר x מזרח / z דרום) */
    yaw(faceDeg) { const b = (Number.isFinite(faceDeg) ? faceDeg : 0) * D2R; return Math.atan2(Math.sin(b), -Math.cos(b)); },
    inBounds(sc, B) { return !!(sc && B && Number.isFinite(sc.x) && Number.isFinite(sc.z) && Number.isFinite(B.minx) && Number.isFinite(B.maxx) && Number.isFinite(B.minz) && Number.isFinite(B.maxz) && sc.x >= B.minx && sc.x <= B.maxx && sc.z >= B.minz && sc.z <= B.maxz); },
    /** נקודה בתוך בניין → PUSH_M מעבר לנקודה הקרובה על הקיר (e = { px, pz }) */
    pushOut(x, z, e) { x = Number.isFinite(x) ? x : 0; z = Number.isFinite(z) ? z : 0; if (!e || !Number.isFinite(e.px) || !Number.isFinite(e.pz)) return { x, z }; const dx = e.px - x, dz = e.pz - z, l = Math.hypot(dx, dz) || 1; return { x: e.px + dx / l * core.PUSH_M, z: e.pz + dz / l * core.PUSH_M }; },
    /** מפתח האריח (1 ק"מ, מסגרת הדגימה) שמכיל את הנקודה */
    tileKey(E, N) { if (!Number.isFinite(E) || !Number.isFinite(N)) return ''; return Math.floor(E / 1000) + '_' + Math.floor(N / 1000); },
    /** האם לאריח היעד יש נתונים אמיתיים (קרקע מהכיסוי). אריח שנכשל/ריק/שטוח-בלי-נתונים = עולם ריק → לא נוחתים שם (באג משחק 02.12: "שער יפו" → עולם אפור שטוח) */
    tileReal(t) { return !!(t && t.hgt && !t.empty && !t.failed); },
    label(g) { if (!g || typeof g !== 'object') return ''; const nm = typeof g.name === 'string' ? g.name : ''; return (g.city === 'jerusalem' ? 'ירושלים · ' : '') + nm; },
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }
  try { if (!root || !root.YZW || typeof root.YZW.register !== 'function' || !root.document) return; } catch (_) { return; }
  let bootSearch = '';
  try { bootSearch = (root.location && root.location.search) || ''; } catch (_) { return; }
  if (/[?&]gates=0\b/.test(bootSearch)) return;

  // ------------------------------------------------------------------ דפדפן
  let W = null, busy = false, active = false, aborted = false, obs = null, urlHandled = false, gen = 0;
  const timers = { ivs: [], tos: [] };
  function clearTimers() { for (const iv of timers.ivs) clearInterval(iv); timers.ivs = []; for (const to of timers.tos) clearTimeout(to); timers.tos = []; }
  const api = { core, GATES, last: null, go };
  const notice = (msg, opt) => { if (YZW && typeof YZW.notice === 'function') YZW.notice(msg, opt); };
  function sample(g) { if (!W || !W.coords || !W.coords.wgs84ToItm) return null; const c = W.coords, t = c.wgs84ToItm(g.lat, g.lon); if (!t || !Number.isFinite(t.E) || !Number.isFinite(t.N)) return null; const o = c.sampleOffset || { dE: 0, dN: 0 }; const dE = Number.isFinite(o.dE) ? o.dE : 0, dN = Number.isFinite(o.dN) ? o.dN : 0; return { E: t.E - dE, N: t.N - dN }; }
  const done = r => { api.last = r; return r; };

  async function go(idOrGate) {
    const g = typeof idOrGate === 'string' ? core.find(idOrGate) : idOrGate;
    if (!g) { notice('🚪 אין שער בשם הזה', { kind: 'info', ms: 2500 }); return done({ ok: false, why: 'unknown-gate' }); }
    let natOff = false; try { natOff = /[?&]nat=0/.test(String(root.location && root.location.search || '')); } catch (_) {}
    if (natOff) { notice('🚪 שערי הערים זמינים רק במצב ארצי', { kind: 'info', ms: 3500 }); return done({ ok: false, why: 'nat-off', gate: g.id }); }   // בלי הכיסוי הארצי אין לאן להגיע (ag/q4-offset)
    if (!Number.isFinite(g.lat) || !Number.isFinite(g.lon) || Math.abs(g.lat) > 90 || Math.abs(g.lon) > 180) {
      notice('🚪 קואורדינטות שער לא תקינות', { kind: 'warn', ms: 3000 });
      return done({ ok: false, why: 'bad-coords', gate: g.id });
    }
    if (!active) return done({ ok: false, why: 'disabled', gate: g.id });
    const G = W && W.G27; if (!G || !W.stats || !W.stats.startMs) return done({ ok: false, why: 'not-started' });
    if (busy) return { ok: false, why: 'busy' };
    const s = sample(g); if (!s) return done({ ok: false, why: 'no-coords' });
    const GW = G.W; if (!GW || typeof GW.toScene !== 'function') return done({ ok: false, why: 'no-world' });
    const sc = GW.toScene(s.E, s.N);
    if (!core.inBounds(sc, GW.bounds)) {
      notice('🚪 ' + core.label(g) + ' – מחוץ לאזור הנתונים שנטען (הכיסוי הארצי לא עלה)', { kind: 'warn', ms: 4500 });
      return done({ ok: false, why: 'out-of-bounds', gate: g.id });
    }
    busy = true; aborted = false;
    try {
      const yaw = core.yaw(g.face), t0 = performance.now(), S = G.S;
      let fromMode = 'walk', prev = null, prevYaw = 0; try { const fp = W.player && W.player.pos ? W.player.pos : S.p; fromMode = YZW.mode(); prevYaw = Number.isFinite(S.heading) ? S.heading : 0; prev = (fp && typeof GW.toITM === 'function') ? GW.toITM(fp.x, fp.z) : null; } catch (_) { prev = null; }   // לחזרה אם האזור לא נטען (ag/q4-offset)
      if (YZW.intro) { YZW.intro.on = false; YZW.intro.arc = null; }
      try { if (root.YZMap && root.YZMap.open && root.YZMap.close) root.YZMap.close(); } catch (_) { /* */ }
      try { if (YZW.closeSheet) YZW.closeSheet(); } catch (_) { /* */ }
      try { if (root.YZChess && root.YZChess.seated && root.YZChess.leave) root.YZChess.leave(); } catch (_) { /* */ }
      try { if (root.YZAcct && root.YZAcct.close) root.YZAcct.close(); } catch (_) { /* */ }
      try { if (root.YZMP && root.YZMP.close) root.YZMP.close(); } catch (_) { /* */ }
      try { if (root.YZW_VersionHUD && root.YZW_VersionHUD.closePanel) root.YZW_VersionHUD.closePanel(); } catch (_) { /* */ }
      try { if (root.ESH27UnifiedSuite && root.ESH27UnifiedSuite.closeHud) root.ESH27UnifiedSuite.closeHud(); } catch (_) { /* */ }
      try { if (root.G27NPC && root.G27NPC.ui && root.G27NPC.ui.close) root.G27NPC.ui.close(); } catch (_) { /* */ }
      ['menu', 'env', 'mine', 'card', 'npcDlg'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
      document.body.classList.remove('yz-card-open');
      const mr = document.getElementById('yzMore'), mb = document.getElementById('yzMoreB');
      if (mr) mr.classList.remove('open'); if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
      notice('🚪 פותח שער: ' + core.label(g) + ' – טוען את האזור…', { kind: 'info', ms: 2200 });
      if (S.inside) G.exitInterior();
      if (YZW.mode() !== 'walk') YZW.setMode('walk', true, { x: sc.x, y: 0, z: sc.z });
      aborted = false;
      YZW.placeAt(s.E, s.N, yaw);                                   // ① הצבה ראשונה – האריחים סביב היעד מתחילים להיטען
      let loaded = false;
      await new Promise(res => { const tick = () => { const dt = performance.now() - t0;
        if (aborted || !active || YZW.mode() !== 'walk') { aborted = true; res(); return; }
        try { if (GW.update) GW.update(sc.x, sc.z, 40); } catch (e) { /* תקלה בבניית אריח לא תוקעת את השער – ממשיכים לחכות עד WAIT_MS */ }
        if (S && S.p) { S.p.x = sc.x; S.p.z = sc.z; S.vy = 0; S.grounded = true; }    // מחזיקים: לא נופלת ולא נסחפת עד שיש קרקע
        loaded = dt > 600 && (typeof GW.pending === 'function' ? GW.pending() === 0 : true);
        if (loaded || dt > core.WAIT_MS) res(); else timers.tos.push(setTimeout(tick, 80)); }; tick(); });
      if (!active) return done({ ok: false, why: 'disabled', gate: g.id });
      if (aborted || YZW.mode() !== 'walk') return done({ ok: false, why: 'aborted', gate: g.id });
      if (typeof core.tileReal === 'function' && GW.tiles && typeof GW.tiles.get === 'function' && !core.tileReal(GW.tiles.get(core.tileKey(s.E, s.N)))) {   // האזור לא נטען → חוזרים, לא משאירים עולם ריק (ag/q4-offset)
        try { if (prev && Number.isFinite(prev.E) && Number.isFinite(prev.N)) { YZW.placeAt(prev.E, prev.N, prevYaw); if (fromMode !== 'walk') YZW.setMode(fromMode, true); } } catch (_) {}
        notice('🚪 ' + core.label(g) + ' – לא הצלחנו לטעון את האזור (אין חיבור לנתוני הכיסוי הארצי). נשארת במקום; נסה שוב מאוחר יותר.', { kind: 'warn', ms: 5000 });
        return done({ ok: false, why: 'area-not-loaded', gate: g.id, waitMs: Math.round(performance.now() - t0) });
      }
      let x = sc.x, z = sc.z; const inB = GW.buildingAt ? GW.buildingAt(x, z) : null;   // ② הצבה סופית על הקרקע האמיתית
      if (inB && GW.edgeDist) { const p = core.pushOut(x, z, GW.edgeDist(inB, x, z)); x = p.x; z = p.z; }
      const it = typeof GW.toITM === 'function' ? GW.toITM(x, z) : null;
      if (!it || !Number.isFinite(it.E) || !Number.isFinite(it.N)) return done({ ok: false, why: 'no-coords', gate: g.id });
      YZW.placeAt(it.E, it.N, yaw);
      if (YZW.syncURL) YZW.syncURL();
      let ground = 0;
      if (typeof GW.H === 'function' && S && S.p) { try { const h = GW.H(S.p.x, S.p.z); if (Number.isFinite(h)) ground = Math.max(h, 0); } catch (_) {} }
      const py = (S && S.p && Number.isFinite(S.p.y)) ? S.p.y : 0;
      notice(loaded ? '🚪 נכנסת: ' + core.label(g) : '🚪 ' + core.label(g) + ' – האזור עוד נטען (רשת איטית)', { kind: 'info', ms: 3200 });
      return done({ ok: true, loaded, gate: g.id, E: it.E, N: it.N, ground: +ground.toFixed(1), y: +py.toFixed(1), movedOutOfBuilding: !!inB, waitMs: Math.round(performance.now() - t0) });
    } catch (e) { return done({ ok: false, why: 'error', message: String(e && e.message || e), gate: g.id }); }
    finally { busy = false; }
  }

  // שורת השערים בתפריט ☰ (התפריט נבנה מחדש בכל פתיחה ב-game.js → מוסיפים את השורה בכל בנייה, בלי לגעת ב-game.js)
  function menuRow() {
    if (!active) return;
    const m = document.getElementById('menu'); if (!m || m.querySelector('#yzGatesRow')) return;
    const row = document.createElement('div'); row.id = 'yzGatesRow';
    row.innerHTML = '<h3 style="margin-top:10px">🚪 שערי ירושלים</h3><div class="row">' +
      GATES.filter(g => g.city === 'jerusalem').map(g => `<button class="btn" data-gate="${g.id}">${g.name}</button>`).join('') +
      '</div><div class="mut" style="font-size:11px">ירושלים עדיין קופסאות עם גובה מוערך. השער רק מביא אותך לשם.</div>';
    row.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-gate]'); if (!b) return; m.style.display = 'none'; go(b.dataset.gate); });
    m.insertBefore(row, m.querySelector('#stats'));
  }
  function hookMenu() { const m = document.getElementById('menu'); if (!m) return false; menuRow(); if (obs) { try { obs.disconnect(); } catch (_) {} obs = null; } if (typeof MutationObserver === 'function') { try { obs = new MutationObserver(menuRow); obs.observe(m, { childList: true }); } catch (_) { obs = null; } } return true; }

  try { root.YZGates = api; } catch (_) {}
  try { root.YZW.register({
    id: 'gates', name: 'שערי כניסה לערים (ירושלים)', dept: 'integration', order: 69,
    init(world, plApi) {
      clearTimers();
      if (obs) { try { obs.disconnect(); } catch (_) {} obs = null; }
      const myGen = ++gen;
      W = world; active = true; aborted = false;
      if (plApi && plApi.on) plApi.on('mode', () => { if (myGen === gen && busy) aborted = true; });
      if (!hookMenu()) { const t = setInterval(() => { if (!active || hookMenu()) clearInterval(t); }, 500); timers.ivs.push(t); timers.tos.push(setTimeout(() => clearInterval(t), 20000)); }
      if (urlHandled) return;
      let search = '';
      try { search = root.location ? root.location.search : ''; } catch (_) { search = ''; }
      const want = core.parse(search); if (!want) return;
      urlHandled = true;
      const delay = /[?&](auto|nointro)/.test(search) ? 400 : 3600;   // אחרי מעוף הפתיחה
      const t = setInterval(() => { if (!active) { clearInterval(t); return; } let started = false; try { started = !!(W && W.stats && W.stats.startMs); } catch (_) { started = false; } if (!started) return; clearInterval(t);
        timers.tos.push(setTimeout(() => { if (!active) return; if (want.gate) go(want.gate); else notice('🚪 שער לא מוכר: ' + want.value, { kind: 'info', ms: 3500 }); }, delay)); }, 200);
      timers.ivs.push(t);
    },
    dispose() {
      gen++;
      active = false; aborted = true;
      clearTimers();
      if (obs) { try { obs.disconnect(); } catch (_) {} obs = null; }
      try { const row = document.getElementById('yzGatesRow'); if (row) row.remove(); } catch (_) {}
      W = null;
    },
  }); } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
