/* מתאם: מחלקת הדמויות (swarm/npc/js: life, dialogue, crowd, npc) — אנשים אמיתיים (Quaternius CC0, VAT), שגרות, שבת, שיח.
 * מחליף את הולכי הרגל-קופסאות של גרסת הגישור (life-lite ממשיך רק עם הרכבים; צפיפות הרכבים מ-npc.density()).
 * שעון = שעון העולם (לא new Date) → אותה שעה, אותה שבת; גשם = מזג האוויר האחד. מצלמה אחת לכל המוצר (F5 של המארח).
 * הקשה על דמות → שיח (לפני הקשה על בניין). "הדגמת הדמויות" של המחלקה = כאן מצב/פריסט: ?people=busy / ?t=17:30.
 */
(function () {
  'use strict';
  const N = { npc: null, root: null, world: null, cv: null, gen: 0, extra: [], cap: null, max0: null };
  if (typeof YZW === 'undefined' || typeof YZW.register !== 'function') return;
  const spec = {
    id: 'npc', name: 'דמויות: אנשים, שגרות, שבת, שיח', dept: 'npc', order: 58, timeoutMs: 90000,
    scripts: ['mods/npc/js/life.js', 'mods/npc/js/dialogue.js', 'mods/npc/js/crowd.js', 'mods/npc/js/npc.js'], requires: () => typeof window !== 'undefined' && !!(window.NPC && window.NPC.create),
    async init(world, api) {
      spec.dispose(world);
      if (!world || !world.G27 || !world.G27.S || !api) return;
      const gen = ++N.gen;
      N.world = world;
      const G = world.G27, S = G.S;
      const posOf = () => { const p = (world.player && world.player.pos) || { x: 0, z: 0 }, m = (world.player && world.player.mode) || 'walk';
        const px = Number.isFinite(p.x) ? p.x : 0, pz = Number.isFinite(p.z) ? p.z : 0;
        const ch = (S.car && Number.isFinite(S.car.h)) ? S.car.h : 0, cv = (S.car && Number.isFinite(S.car.v)) ? S.car.v : 0;
        const spd = (world.player && Number.isFinite(world.player.speed)) ? world.player.speed : 0;
        return { x: px, z: pz, vx: m === 'car' && S.car ? Math.sin(ch) * cv : 0, vz: m === 'car' && S.car ? Math.cos(ch) * cv : 0, speed: spd,
          mode: m === 'car' ? 'car' : m === 'walk' || m === 'jetpack' ? 'foot' : 'air' }; };
      const root = api.group();
      N.root = root;
      // שכבות אחרות (סוכני העיר, מעבדת הדמויות) מציירות דרך אותו המון: window.YZCrowdExtra = רשימת פונקציות שמחזירות פריטים ל-crowd.push
      const extra = () => { const out = N.extra; out.length = 0; const reg = (typeof window !== 'undefined' && Array.isArray(window.YZCrowdExtra)) ? window.YZCrowdExtra : null; if (!reg) return out;
        for (const f of reg) { if (typeof f !== 'function') continue; try { const a = f(world); if (Array.isArray(a)) for (const it of a) if (it) out.push(it); } catch (_) {} } return out; };
      let created;
      try {
        created = await NPC.create({ scene: root, camera: world.camera, renderer: world.renderer, W: world.data && world.data.W, assets: 'assets/', vendor: 'vendor/', data: 'mods/npc/data/dialogues.json',
          extra, player: posOf, clock: () => world.clock && world.clock.date, weather: () => ({ rain: (world.weather && world.weather.rain) || 0 }),
          // כניסת ההצגה (?pres=1): רק השיח המקומי, בלי שאלה חופשית שנשלחת לשרת. השדה בא אחרון, ולכן גובר גם על כתובת מודל שהשרת מוסיף בתחילת האובייקט.
          ...(typeof window !== 'undefined' && window.YZ_PRES ? { llm: {} } : null) });
      } catch (err) {
        try { if (root && root.parent && root.parent.remove) root.parent.remove(root); } catch (_) {}
        if (N.root === root) N.root = null;
        throw err;
      }
      if (gen !== N.gen || !created) {
        try { created && created.ui && created.ui.close && created.ui.close(); } catch (e) { /* */ }
        try { created && created.dispose && created.dispose(); } catch (e) { /* */ }
        try { if (root && root.parent) root.parent.remove(root); } catch (_) {}
        if (N.root === root) N.root = null;
        return;
      }
      N.npc = created;
      // תקרת גופים מלאים לפי איכות (טלפון: כ-20 קרובים, השאר דמות שטוחה). ?crowdnear=80 מחזיר את ההתנהגות הקודמת
      let capQ = NaN; try { capQ = parseInt(new URLSearchParams(location.search).get('crowdnear'), 10); } catch (_) {}
      const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
      N.cap = () => { try { const cr = N.npc && N.npc.crowd; if (!cr || !cr.opts) return; if (N.max0 == null) N.max0 = cr.opts.maxNear;
        const t = world.quality && world.quality.tier, min = (typeof window !== 'undefined' && window.YZCrowdNearMin) | 0;   // מעבדת הדמויות מבקשת מינימום כשהיא פתוחה (באי אין המון אחר)
        const n = Number.isFinite(capQ) && capQ > 0 ? capQ : Math.max(min, t === 'low' ? 20 : t === 'medium' ? (touch ? 20 : 48) : N.max0);
        cr.opts.maxNear = Math.max(1, Math.min(N.max0, n)); } catch (_) {} };
      N.cap();
      const p = posOf(); try { N.npc.spawnAround(p.x, p.z); N.npc.warmup(30, 5); } catch (_) {}
      if (world.providers) { try { world.providers.pedestrians = 'npc'; world.providers.density = () => N.npc ? N.npc.density() : 1; } catch (_) {} }
      N.cv = world.renderer && world.renderer.domElement; let down = null;
      const canTap = () => {
        if (world.player && world.player.inside) return false;
        const m = world.player && world.player.mode;
        if (m === 'dev' || m === 'globe' || m === 'compare' || m === 'present') return false;
        if (typeof document === 'undefined') return true;
        const cl = document.body && document.body.classList;
        if (cl && (cl.contains('yz-ovl') || cl.contains('yz-map-open') || cl.contains('yz-cmp') || cl.contains('yz-acct-open') || cl.contains('yz-card-open') || cl.contains('yz-chess'))) return false;
        const vis = id => { const el = document.getElementById(id); return !!(el && typeof getComputedStyle === 'function' && getComputedStyle(el).display !== 'none'); };
        if (vis('menu') || vis('env') || vis('mine') || vis('yzSheet') || vis('yzw-version-panel') || vis('yzw-spacex-a27-drawer')) return false;
        const more = document.getElementById('yzMore'); if (more && more.classList.contains('open')) return false;
        const mp = document.getElementById('yzMpP'); if (mp && !mp.hidden) return false;
        return true;
      };
      const closeDlg = () => { try { if (N.npc && N.npc.talking && N.npc.ui && typeof N.npc.ui.close === 'function') N.npc.ui.close(); } catch (er) { /* */ } };
      N.pd = e => { if (!e) return; down = (!e._yzDismissed && canTap()) ? { x: e.clientX, y: e.clientY } : null; }; N.pu = e => { const d0 = down; down = null; if (!e || !d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || !canTap() || !N.npc || typeof N.npc.tap !== 'function') return; try { if (N.npc.tap(e.clientX, e.clientY)) { if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); if (typeof e.preventDefault === 'function') e.preventDefault(); } } catch (er) { /* */ } };
      N.kd = e => { if (!e) return; if (e.code === 'Escape' && N.npc && N.npc.talking && N.npc.ui) { try { if (typeof N.npc.ui.close === 'function') N.npc.ui.close(); } catch (er) { /* */ } e._yzHandled = true; if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); } };
      if (N.cv) { try { N.cv.addEventListener('pointerdown', N.pd, true); N.cv.addEventListener('pointerup', N.pu, true); } catch (_) {} }
      try { if (typeof addEventListener === 'function') addEventListener('keydown', N.kd, true); } catch (_) {}
      if (typeof api.on === 'function') api.on('mode', () => { if (gen !== N.gen) return; closeDlg(); });
      if (typeof window !== 'undefined') try { window.G27NPC = N.npc; } catch (_) {}
    },
    update(dt, world) {
      let inside = false;
      try { if (!N.npc || !world || !world.player) return; inside = !!world.player.inside; } catch (_) { return; }
      if (inside) { try { if (N.npc.talking && N.npc.ui && typeof N.npc.ui.close === 'function') N.npc.ui.close(); } catch (er) { /* */ } return; }
      const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(0.05, dt) : 0;
      if (N.cap) N.cap();
      try { N.npc.update(safeDt); } catch (_) {}
    },
    dispose(world) {
      N.gen++;
      if (typeof document !== 'undefined') {
        try { const st = document.getElementById('npcUiCss'); if (st) st.remove(); } catch (_) {}
        try { document.querySelectorAll('.npcTag,.npcBub,#npcDlg').forEach(el => { try { el.remove(); } catch (_) {} }); } catch (_) {}
      }
      if (N.cv) {
        try { N.cv.removeEventListener('pointerdown', N.pd, true); } catch (_) {}
        try { N.cv.removeEventListener('pointerup', N.pu, true); } catch (_) {}
        N.cv = null;
      }
      if (N.kd) {
        try { if (typeof removeEventListener === 'function') removeEventListener('keydown', N.kd, true); } catch (_) {}
        N.kd = null;
      }
      N.pd = null; N.pu = null;
      try { N.npc && N.npc.ui && N.npc.ui.close && N.npc.ui.close(); } catch (_) {}
      world = world || N.world; N.world = null;
      try { if (world && world.providers) { world.providers.pedestrians = null; world.providers.density = null; } } catch (_) {}
      try { N.npc && N.npc.dispose && N.npc.dispose(); } catch (e) { /* */ }
      try { if (N.root && N.root.parent && N.root.parent.remove) N.root.parent.remove(N.root); } catch (_) {}
      N.root = null; N.npc = null; N.cap = null; N.max0 = null; N.extra.length = 0;
      if (typeof window !== 'undefined') try { window.G27NPC = null; } catch (_) {}
    },
  };
  try { YZW.register(spec); } catch (_) {}
})();
