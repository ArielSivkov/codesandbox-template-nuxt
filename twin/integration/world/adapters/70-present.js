/* מתאם: מחלקת המצגת (swarm/present → mods/present). מצגת יזם = כניסת "יזם" שנייה.
 * פער ממשק (נרשם ביומן): createPresenter יוצר WebGLRenderer + סצנה + טעינת נתונים משלו, ולא מקבל את הסצנה המשותפת.
 * לכן מתאם דק: שכבת iframe מעל העולם, העולם מושהה (לא מצויר) כל זמן שהמצגת פתוחה, וההקשר עובר בכתובת:
 * הבניין הנבחר (site), התאריך והשעה מהשעון האחד. ביציאה חוזרים לאותה נקודה.
 */
(function () {
  'use strict';
  let ovl = null, onKey = null, lastWorld = null, addedCoords = false;
  const _win = typeof window !== 'undefined' ? window : null;
  function closeOvl() {
    if (onKey) {
      const fn = onKey; onKey = null;
      try { if (typeof removeEventListener === 'function') removeEventListener('keydown', fn, true); } catch (_) {}
    }
    if (ovl) {
      const el = ovl; ovl = null;
      try { if (typeof el.remove === 'function') el.remove(); } catch (_) {}
    }
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try {
  YZW.register({
    id: 'present', name: 'מצגת יזם (שתילת פרויקט, צל, סיפור)', dept: 'present', order: 70, provides: ['present'],
    scripts: ['mods/present/js/geo.js'],
    requires: () => !!(_win && _win.PGEO),
    init(world) {
      lastWorld = world || null;
      addedCoords = false;
      try {
        if (world && world.coords && !world.coords.itmToWgs84 && _win && _win.PGEO) {
          if (Object.isExtensible(world.coords)) {
            world.coords.itmToWgs84 = _win.PGEO.itmToWgs84;
            world.coords.wgs84ToItm = _win.PGEO.wgs84ToItm;
            addedCoords = true;
          }
        }
      } catch (_) { addedCoords = false; }
    },
    dispose(world) {
      closeOvl();
      world = world || lastWorld;
      try { if (world && 'presentFrom' in world) delete world.presentFrom; } catch (_) {}
      try {
        if (addedCoords && world && world.coords) {
          try { delete world.coords.itmToWgs84; } catch (_) {}
          try { delete world.coords.wgs84ToItm; } catch (_) {}
        }
      } catch (_) {}
      addedCoords = false;
      lastWorld = null;
    },
    modes: [{
      id: 'present', name: 'מצגת יזם', icon: '🎬', sub: 'פרויקט מוצע', kind: 'overlay',
      enter(world, from, pos) {
        if (!world || typeof document === 'undefined' || !document.body) return;
        lastWorld = world;
        let bldAt = null;
        if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && world.data && typeof world.data.buildingAt === 'function') {
          try { bldAt = world.data.buildingAt(pos.x, pos.z, 30); } catch (_) { bldAt = null; }
        }
        const sel = (world.player && world.player.selected) || bldAt;
        const rawDt = world.clock && world.clock.date;
        const dtVal = (rawDt != null && typeof rawDt !== 'symbol' && Number.isFinite(+rawDt)) ? rawDt : new Date();
        let sc = { date: '2026-01-01', hour: 12 };
        try {
          const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(dtVal);
          const g = k => (p.find(x => x.type === k) || {}).value;
          const hour = (+g('hour') % 24) + (+g('minute')) / 60;
          sc = { date: `${g('year') || '2026'}-${g('month') || '01'}-${g('day') || '01'}`, hour: Number.isFinite(hour) ? +hour.toFixed(2) : 12 };
        } catch (e) { /* fallback date */ }
        if (sel && (typeof sel.id === 'string' || typeof sel.id === 'number')) sc.site = sel.id;
        let hash = ''; try { hash = _win && _win.PGEO && _win.PGEO.encodeScenario ? String(_win.PGEO.encodeScenario(sc) || '') : ''; } catch (e) { hash = ''; }
        closeOvl();
        try { const stray = document.getElementById('yzOverlay'); if (stray && typeof stray.remove === 'function') stray.remove(); } catch (_) {}
        try { if (_win && _win.YZW && typeof YZW.closeSheet === 'function') YZW.closeSheet(); } catch (_) {}
        ovl = document.createElement('div'); ovl.id = 'yzOverlay'; ovl.style.display = 'block';
        const ifr = document.createElement('iframe');
        ifr.title = 'מצגת יזם';
        ifr.src = 'mods/present/index.html' + (hash ? '#' + encodeURIComponent(hash) : '');
        ifr.setAttribute('allow', 'clipboard-write');
        const btn = document.createElement('button');
        btn.className = 'btn x'; btn.id = 'yzOvX'; btn.textContent = '✕ חזרה לעולם';
        let backed = false;
        const back = () => { if (backed) return; backed = true; closeOvl(); try { if (_win && _win.YZW && typeof YZW.setMode === 'function') YZW.setMode(from === 'present' || !from ? 'dev' : from); } catch (_) {} };
        btn.onclick = back;
        ovl.appendChild(ifr); ovl.appendChild(btn);
        document.body.appendChild(ovl);
        onKey = e => { if (e && e.code === 'Escape') { e._yzHandled = true; if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); back(); } }; if (typeof addEventListener === 'function') addEventListener('keydown', onKey, true);
        try { if (_win && _win.YZW && YZW.world && Object.isExtensible(YZW.world)) YZW.world.presentFrom = from; } catch (_) {}
      },
      exit() { closeOvl(); },
      update(dt, world) { let p = null; try { p = world && world.player && world.player.pos; } catch (_) { p = null; } p = p || { x: 0, y: 0, z: 0 }; return { x: Number.isFinite(p.x) ? p.x : 0, y: Number.isFinite(p.y) ? p.y : 0, z: Number.isFinite(p.z) ? p.z : 0, speed: 0 }; },
    }],
  });
  } catch (_) {}
})();
