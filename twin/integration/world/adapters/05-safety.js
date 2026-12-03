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
  const fin = o => o && isFinite(o.x) && isFinite(o.y) && isFinite(o.z);
  const snap = o => ({ x: o.x, y: o.y, z: o.z });
  let nanFix = 0;
  YZW.register({
    id: 'safety', name: 'עמידות: NaN, קרקע, רשת, נכסים ב-ITM', dept: 'integration (צוות אדום)', order: 5, core: true,
    init(world, api) {
      const G = world.G27, W = world.data;
      // 6: אריח נטען מתחת לשחקן → מרימים לקרקע
      api.on('tile', ({ tile, kind }) => { if (kind !== 'add' || !tile.blds) return; const S = G.S;
        const lift = (o, r) => { const g = W.floorAt(o.x, o.z, o.y + 60); const h = Math.max(W.H(o.x, o.z), 0); if (o.y < h - 0.3) { o.y = Math.max(h, Math.min(g, h + 3)); if (r) S.vy = 0; return true; } return false; };
        if (lift(S.p, true)) world.stats.lifted = (world.stats.lifted || 0) + 1; lift(S.car); if (S.heli.y < Math.max(W.H(S.heli.x, S.heli.z), 0)) S.heli.y = Math.max(W.H(S.heli.x, S.heli.z), 0); });
      // 7: הרשת חזרה
      this._on = () => { let n = 0; for (const [k, t] of W.tiles) if (t.failed && !t.bad) { W.tiles.delete(k); n++; } if (n) YZW.notice('הרשת חזרה — טוען מחדש ' + n + ' אריחים', { kind: 'info', ms: 2000 }); };
      addEventListener('online', this._on);
      // 14: הגירת נכסים ל-ITM
      let mig = 0; for (const o of G.mine.values()) { if (!o) continue; if (o.E == null || !isFinite(o.E) || !isFinite(o.N)) { if (isFinite(o.cx) && isFinite(o.cz)) { const it = W.W.toITM(o.cx, o.cz); o.E = Math.round(it.E); o.N = Math.round(it.N); mig++; } else continue; } const s = W.W.toScene(o.E, o.N); if (isFinite(s.x) && isFinite(s.z)) { o.cx = Math.round(s.x); o.cz = Math.round(s.z); } }
      if (mig) try { localStorage.setItem('w27.mine', JSON.stringify([...G.mine.values()])); } catch (e) { /* */ }
      // 10: בחירת העסק מתוך הכרטיס
      const card = document.getElementById('card');
      if (card) {
      this._mo = new MutationObserver(() => { const acts = card.querySelector('.acts'); if (!acts || acts.querySelector('#yzBiz')) return; const nm = card.querySelector('.ltr'); if (!nm) return;
        const id = nm.textContent.trim(); let isCur = (() => { try { return localStorage.getItem('w27.bizId') === id; } catch (e) { return false; } })();
        const b = document.createElement('button'); b.className = 'btn'; b.id = 'yzBiz'; b.textContent = isCur ? '🏪 העסק שלי ✓' : '🏪 זה העסק שלי';
        b.onclick = () => { try { isCur = localStorage.getItem('w27.bizId') === id; if (isCur) localStorage.removeItem('w27.bizId'); else localStorage.setItem('w27.bizId', id); } catch (e) { /* */ }
          const wasCur = isCur; isCur = !wasCur;
          YZW.notice(wasCur ? 'השלט יוסר בטעינה הבאה' : 'שלט "אריאל שיפוצים" יוצב על הבניין הזה בטעינה הבאה', { kind: 'info' });
          b.textContent = isCur ? '🏪 העסק שלי ✓' : '🏪 זה העסק שלי'; };
        acts.appendChild(b); const sel = world.data.buildingById(id); if (sel) world.player.selected = sel; });
      this._mo.observe(card, { childList: true });
      }
    },
    update(dt, world) {
      const S = world.G27.S;
      for (const k of ['p', 'car', 'heli']) { const o = S[k]; if (fin(o) && (k !== 'car' || isFinite(o.h) && isFinite(o.v)) && (k !== 'heli' || isFinite(o.h) && isFinite(o.v) && isFinite(o.vy))) good[k] = snap(o);
        else if (good[k]) { Object.assign(o, good[k]); if ('v' in o) o.v = 0; if ('vy' in o) o.vy = 0; if (k === 'car') { if (!isFinite(o.h)) o.h = 0; o.steer = 0; o.pitch = o.roll = 0; } if (k === 'heli') { if (!isFinite(o.h)) o.h = 0; o.tilt = o.bank = 0; } nanFix++; world.stats.nanFix = nanFix; } }
      if (!isFinite(S.vy)) S.vy = 0; if (!isFinite(S.heading)) S.heading = 0; if (!isFinite(S.cam.yaw)) S.cam.yaw = 0; if (!isFinite(S.cam.pitch)) S.cam.pitch = 0.25; if (!isFinite(S.cam.dist) || S.cam.dist <= 0) S.cam.dist = 6; if (!isFinite(S.speed)) S.speed = 0;
      if (world.camera && !fin(world.camera.position)) { world.camera.position.set(S.p.x, S.p.y + 3, S.p.z); world.camera.quaternion.set(0, 0, 0, 1); world.camera.updateMatrixWorld(true); }
      const q = S.drone;
      if (q) {
        if (!(isFinite(q.x) && isFinite(q.y) && isFinite(q.z))) { Object.assign(q, { x: S.p.x, y: S.p.y + 1, z: S.p.z, vx: 0, vy: 0, vz: 0 }); nanFix++; world.stats.nanFix = nanFix; }
        let dFix = false;
        if ('vx' in q && !isFinite(q.vx)) { q.vx = 0; dFix = true; }
        if ('vy' in q && !isFinite(q.vy)) { q.vy = 0; dFix = true; }
        if ('vz' in q && !isFinite(q.vz)) { q.vz = 0; dFix = true; }
        if ('yaw' in q && !isFinite(q.yaw)) { q.yaw = 0; dFix = true; }
        if ('pitch' in q && !isFinite(q.pitch)) { q.pitch = 0; dFix = true; }
        if (dFix) { nanFix++; world.stats.nanFix = nanFix; }
      }
    },
    dispose() { if (this._on) { removeEventListener('online', this._on); this._on = null; } if (this._mo) { this._mo.disconnect(); this._mo = null; } good.p = good.car = good.heli = null; },
  });
})();
