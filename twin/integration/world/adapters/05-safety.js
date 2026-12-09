/* בטיחות ועמידות (תיקוני הצוות האדום שאפשר לעשות מבחוץ, בלי לגעת בקוד המשחק):
 *  6  הרמת השחקן/רכב/מסוק אל הקרקע כשהאריח שמתחתם נטען (לא "תקוע מתחת לחולות")
 *  7  כשהרשת חוזרת ('online') – כל האריחים שנכשלו מנוסים מחדש מיד
 *  8  הגנת NaN/Infinity: מיקום/מהירות לא סופיים → חזרה למצב התקין האחרון
 *  14 "הנכסים שלי" ב-ITM: הגירה של רשומות ישנות + חישוב מחדש של מיקום הסצנה מ-E/N
 *  10 שלט העסק רק על נכס שהמשתמש בחר: כפתור "🏪 זה העסק שלי" בכרטיס הבניין
 */
(function () {
  'use strict';
  const good = { p: null, car: null, heli: null };
  const finNum = v => typeof v === 'number' && Number.isFinite(v);
  const fin = o => !!(o && finNum(o.x) && finNum(o.y) && finNum(o.z));
  const snap = o => ({ x: o.x, y: o.y, z: o.z });
  let nanFix = 0, gen = 0, _on = null, _mo = null;
  const spec = {
    id: 'safety', name: 'עמידות: NaN, קרקע, רשת, נכסים ב-ITM', dept: 'integration (צוות אדום)', order: 5, core: true,
    init(world, api) {
      spec.dispose();
      if (!world || !world.G27 || !world.data || !api) return;
      const myGen = ++gen;
      const G = world.G27, W = world.data;
      // 6: אריח נטען מתחת לשחקן → מרימים לקרקע
      if (typeof api.on === 'function') api.on('tile', ev => { if (myGen !== gen || !ev || ev.kind !== 'add' || !ev.tile || !ev.tile.blds || !G.S) return; const S = G.S;
        const lift = (o, r) => { if (!fin(o) || typeof W.H !== 'function') return false; let rawH; try { rawH = W.H(o.x, o.z); } catch (_) { return false; } const h = Math.max(finNum(rawH) ? rawH : 0, 0); let rawG = h; if (typeof W.floorAt === 'function') { try { rawG = W.floorAt(o.x, o.z, o.y + 60); } catch (_) { rawG = h; } } const g = finNum(rawG) ? rawG : h; if (o.y < h - 0.3) { try { o.y = Math.max(h, Math.min(g, h + 3)); if (r) S.vy = 0; } catch (_) {} return true; } return false; };
        try { if (lift(S.p, true) && world.stats) world.stats.lifted = (world.stats.lifted || 0) + 1; } catch (_) {}
        lift(S.car);
        if (fin(S.heli) && typeof W.H === 'function') { try { const hh = W.H(S.heli.x, S.heli.z); const minH = Math.max(finNum(hh) ? hh : 0, 0); if (S.heli.y < minH) S.heli.y = minH; } catch (_) {} } });
      // 7: הרשת חזרה
      _on = () => { try { if (!W.tiles) return; let n = 0; for (const [k, t] of W.tiles) if (t && t.failed && !t.bad) { W.tiles.delete(k); n++; } if (n && typeof YZW !== 'undefined' && YZW && typeof YZW.notice === 'function') YZW.notice('הרשת חזרה — טוען מחדש ' + n + ' אריחים', { kind: 'info', ms: 2000 }); } catch (_) {} };
      try { if (typeof addEventListener === 'function') addEventListener('online', _on); } catch (_) {}
      // 14: הגירת נכסים ל-ITM
      let mig = 0; if (G.mine && typeof G.mine.values === 'function' && W.W && typeof W.W.toITM === 'function' && typeof W.W.toScene === 'function') for (const o of G.mine.values()) { if (!o) continue; try { if (!finNum(o.E) || !finNum(o.N)) { if (finNum(o.cx) && finNum(o.cz)) { const it = W.W.toITM(o.cx, o.cz); if (it && finNum(it.E) && finNum(it.N)) { o.E = Math.round(it.E); o.N = Math.round(it.N); mig++; } else continue; } else continue; } const s = W.W.toScene(o.E, o.N); if (s && finNum(s.x) && finNum(s.z)) { o.cx = Math.round(s.x); o.cz = Math.round(s.z); } } catch (_) { /* ignore bad property entry */ } }
      if (mig) try { localStorage.setItem('w27.mine', JSON.stringify([...G.mine.values()])); } catch (e) { /* */ }
      // 10: בחירת העסק מתוך הכרטיס
      const card = typeof document !== 'undefined' ? document.getElementById('card') : null;
      if (card && typeof MutationObserver === 'function') {
      _mo = new MutationObserver(() => { const acts = card.querySelector('.acts'); if (!acts || acts.querySelector('#yzBiz')) return; const nm = card.querySelector('.ltr'); if (!nm || typeof nm.textContent !== 'string') return;
        const id = nm.textContent.trim(); if (!id) return; let isCur = (() => { try { return localStorage.getItem('w27.bizId') === id; } catch (e) { return false; } })();
        const b = document.createElement('button'); b.className = 'btn'; b.id = 'yzBiz'; b.textContent = isCur ? '🏪 העסק שלי ✓' : '🏪 זה העסק שלי';
        b.onclick = () => { try { isCur = localStorage.getItem('w27.bizId') === id; if (isCur) localStorage.removeItem('w27.bizId'); else localStorage.setItem('w27.bizId', id); } catch (e) { /* */ }
          const wasCur = isCur; isCur = !wasCur;
          if (typeof YZW !== 'undefined' && YZW && typeof YZW.notice === 'function') YZW.notice(wasCur ? 'השלט יוסר בטעינה הבאה' : 'שלט "אריאל שיפוצים" יוצב על הבניין הזה בטעינה הבאה', { kind: 'info' });
          b.textContent = isCur ? '🏪 העסק שלי ✓' : '🏪 זה העסק שלי'; };
        acts.appendChild(b); const sel = typeof world.data.buildingById === 'function' ? world.data.buildingById(id) : null; if (sel && world.player) try { world.player.selected = sel; } catch (_) {} });
      try { _mo.observe(card, { childList: true }); } catch (_) {}
      }
    },
    update(dt, world) {
      let S = null, stats = {};
      try { if (!world || !world.G27 || !world.G27.S) return; S = world.G27.S; stats = world.stats || {}; } catch (_) { return; }
      for (const k of ['p', 'car', 'heli']) {
        let o = null;
        try { o = S[k]; } catch (_) { continue; }
        if (!o) continue;
        let isOk = false;
        try { isOk = fin(o) && (k !== 'car' || finNum(o.h) && finNum(o.v)) && (k !== 'heli' || finNum(o.h) && finNum(o.v) && finNum(o.vy)); } catch (_) { isOk = false; }
        if (isOk) { try { good[k] = snap(o); } catch (_) {} }
        else {
          try { Object.assign(o, good[k] || { x: 0, y: 0, z: 0 }); } catch (_) {}
          try {
            if ('v' in o) o.v = 0; if ('vy' in o) o.vy = 0;
            if (k === 'car') { if (!finNum(o.h)) o.h = 0; o.steer = 0; o.pitch = o.roll = 0; }
            if (k === 'heli') { if (!finNum(o.h)) o.h = 0; o.tilt = o.bank = 0; }
          } catch (_) {}
          nanFix++; try { stats.nanFix = nanFix; } catch (_) {}
        }
      }
      try {
        if (!Number.isFinite(S.vy)) S.vy = 0; if (!Number.isFinite(S.heading)) S.heading = 0; if (!Number.isFinite(S.speed)) S.speed = 0;
        if ('fuel' in S && !Number.isFinite(S.fuel)) { S.fuel = 1; nanFix++; stats.nanFix = nanFix; }
        if (S.cam) { if (!Number.isFinite(S.cam.yaw)) S.cam.yaw = 0; if (!Number.isFinite(S.cam.pitch)) S.cam.pitch = 0.25; if (!Number.isFinite(S.cam.dist) || S.cam.dist <= 0) S.cam.dist = 6; }
      } catch (_) {}
      try {
        if (world.camera && world.camera.position && !fin(world.camera.position)) { const bp = fin(S.p) ? S.p : { x: 0, y: 0, z: 0 }; if (typeof world.camera.position.set === 'function') world.camera.position.set(bp.x, bp.y + 3, bp.z); else { world.camera.position.x = bp.x; world.camera.position.y = bp.y + 3; world.camera.position.z = bp.z; } if (world.camera.quaternion && typeof world.camera.quaternion.set === 'function') world.camera.quaternion.set(0, 0, 0, 1); if (typeof world.camera.updateMatrixWorld === 'function') world.camera.updateMatrixWorld(true); }
      } catch (_) {}
      let q = null;
      try { q = S.drone; } catch (_) { q = null; }
      if (q) {
        let qFin = false;
        try { qFin = fin(q); } catch (_) { qFin = false; }
        if (!qFin) { let bp = { x: 0, y: 0, z: 0 }; try { if (fin(S.p)) bp = S.p; } catch (_) {} try { Object.assign(q, { x: bp.x, y: bp.y + 1, z: bp.z, vx: 0, vy: 0, vz: 0 }); } catch (_) {} nanFix++; try { stats.nanFix = nanFix; } catch (_) {} }
        let dFix = false;
        try {
          if ('vx' in q && !Number.isFinite(q.vx)) { q.vx = 0; dFix = true; }
          if ('vy' in q && !Number.isFinite(q.vy)) { q.vy = 0; dFix = true; }
          if ('vz' in q && !Number.isFinite(q.vz)) { q.vz = 0; dFix = true; }
          if ('yaw' in q && !Number.isFinite(q.yaw)) { q.yaw = 0; dFix = true; }
          if ('pitch' in q && !Number.isFinite(q.pitch)) { q.pitch = 0; dFix = true; }
        } catch (_) {}
        if (dFix) { nanFix++; try { stats.nanFix = nanFix; } catch (_) {} }
      }
    },
    dispose() {
      gen++;
      if (_on) {
        try { if (typeof removeEventListener === 'function') removeEventListener('online', _on); } catch (_) {}
        _on = null;
      }
      if (_mo) {
        try { if (typeof _mo.disconnect === 'function') _mo.disconnect(); } catch (_) {}
        _mo = null;
      }
      if (this) { this._on = null; this._mo = null; }
      good.p = good.car = good.heli = null;
    },
  };
  try { if (typeof YZW !== 'undefined' && YZW && typeof YZW.register === 'function') YZW.register(spec); } catch (_) {}
})();
