/* מתאם: מחלקת המצגת (swarm/present → mods/present). מצגת יזם = כניסת "יזם" שנייה.
 * פער ממשק (נרשם ביומן): createPresenter יוצר WebGLRenderer + סצנה + טעינת נתונים משלו, ולא מקבל את הסצנה המשותפת.
 * לכן מתאם דק: שכבת iframe מעל העולם, העולם מושהה (לא מצויר) כל זמן שהמצגת פתוחה, וההקשר עובר בכתובת:
 * הבניין הנבחר (site), התאריך והשעה מהשעון האחד. ביציאה חוזרים לאותה נקודה.
 */
(function () {
  'use strict';
  let ovl = null, onKey = null;
  function closeOvl() { if (onKey) { if (typeof removeEventListener === 'function') removeEventListener('keydown', onKey, true); onKey = null; } if (ovl) { ovl.remove(); ovl = null; } }
  if (typeof YZW === 'undefined') return;
  YZW.register({
    id: 'present', name: 'מצגת יזם (שתילת פרויקט, צל, סיפור)', dept: 'present', order: 70, provides: ['present'],
    scripts: ['mods/present/js/geo.js'],
    requires: () => !!window.PGEO,
    init(world) { if (world && world.coords && !world.coords.itmToWgs84 && window.PGEO) { world.coords.itmToWgs84 = PGEO.itmToWgs84; world.coords.wgs84ToItm = PGEO.wgs84ToItm; } },
    dispose(world) { closeOvl(); if (world && 'presentFrom' in world) delete world.presentFrom; },
    modes: [{
      id: 'present', name: 'מצגת יזם', icon: '🎬', sub: 'פרויקט מוצע', kind: 'overlay',
      enter(world, from, pos) {
        if (!world || typeof document === 'undefined' || !document.body) return;
        const sel = (world.player && world.player.selected) || (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && world.data && typeof world.data.buildingAt === 'function' ? world.data.buildingAt(pos.x, pos.z, 30) : null);
        const dtVal = world.clock && world.clock.date && Number.isFinite(+world.clock.date) ? world.clock.date : new Date();
        const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(dtVal);
        const g = k => (p.find(x => x.type === k) || {}).value; const hour = (+g('hour') % 24) + (+g('minute')) / 60;
        const sc = { date: `${g('year') || '2026'}-${g('month') || '01'}-${g('day') || '01'}`, hour: Number.isFinite(hour) ? +hour.toFixed(2) : 12 }; if (sel) sc.site = sel.id;
        let hash = ''; try { hash = window.PGEO && PGEO.encodeScenario ? String(PGEO.encodeScenario(sc) || '') : ''; } catch (e) { hash = ''; }
        closeOvl();
        const stray = document.getElementById('yzOverlay'); if (stray) stray.remove();
        if (window.YZW && YZW.closeSheet) YZW.closeSheet();
        ovl = document.createElement('div'); ovl.id = 'yzOverlay'; ovl.style.display = 'block';
        const ifr = document.createElement('iframe');
        ifr.title = 'מצגת יזם';
        ifr.src = 'mods/present/index.html' + (hash ? '#' + encodeURIComponent(hash) : '');
        ifr.setAttribute('allow', 'clipboard-write');
        const btn = document.createElement('button');
        btn.className = 'btn x'; btn.id = 'yzOvX'; btn.textContent = '✕ חזרה לעולם';
        const back = () => { if (window.YZW && typeof YZW.setMode === 'function') YZW.setMode(from === 'present' || !from ? 'dev' : from); };
        btn.onclick = back;
        ovl.appendChild(ifr); ovl.appendChild(btn);
        document.body.appendChild(ovl);
        onKey = e => { if (e.code === 'Escape') { e._yzHandled = true; e.stopImmediatePropagation(); back(); } }; if (typeof addEventListener === 'function') addEventListener('keydown', onKey, true);
        if (window.YZW && YZW.world) YZW.world.presentFrom = from;
      },
      exit() { closeOvl(); },
      update(dt, world) { const p = (world && world.player && world.player.pos) || { x: 0, y: 0, z: 0 }; return { x: Number.isFinite(p.x) ? p.x : 0, y: Number.isFinite(p.y) ? p.y : 0, z: Number.isFinite(p.z) ? p.z : 0, speed: 0 }; },
    }],
  });
})();
