/* מתאם: מחלקת הדמויות (swarm/npc/js: life, dialogue, crowd, npc) — אנשים אמיתיים (Quaternius CC0, VAT), שגרות, שבת, שיח.
 * מחליף את הולכי הרגל-קופסאות של גרסת הגישור (life-lite ממשיך רק עם הרכבים; צפיפות הרכבים מ-npc.density()).
 * שעון = שעון העולם (לא new Date) → אותה שעה, אותה שבת; גשם = מזג האוויר האחד. מצלמה אחת לכל המוצר (F5 של המארח).
 * הקשה על דמות → שיח (לפני הקשה על בניין). "הדגמת הדמויות" של המחלקה = כאן מצב/פריסט: ?people=busy / ?t=17:30.
 */
(function () {
  'use strict';
  const N = { npc: null, cv: null };
  YZW.register({
    id: 'npc', name: 'דמויות: אנשים, שגרות, שבת, שיח', dept: 'npc', order: 58, timeoutMs: 90000,
    scripts: ['mods/npc/js/life.js', 'mods/npc/js/dialogue.js', 'mods/npc/js/crowd.js', 'mods/npc/js/npc.js'], requires: () => !!(window.NPC && window.NPC.create),
    async init(world, api) {
      const G = world.G27, S = G.S;
      const posOf = () => { const p = world.player.pos, m = world.player.mode; return { x: p.x, z: p.z, vx: m === 'car' ? Math.sin(S.car.h) * S.car.v : 0, vz: m === 'car' ? Math.cos(S.car.h) * S.car.v : 0, speed: world.player.speed || 0,
        mode: m === 'car' ? 'car' : m === 'walk' || m === 'jetpack' ? 'foot' : 'air' }; };
      N.npc = await NPC.create({ scene: api.group(), camera: world.camera, renderer: world.renderer, W: world.data.W, assets: 'assets/', vendor: 'vendor/', data: 'mods/npc/data/dialogues.json',
        player: posOf, clock: () => world.clock.date, weather: () => ({ rain: world.weather.rain || 0 }) });
      const p = posOf(); N.npc.spawnAround(p.x, p.z); N.npc.warmup(30, 5);
      world.providers.pedestrians = 'npc'; world.providers.density = () => N.npc.density();
      N.cv = world.renderer.domElement; let down = null;
      const canTap = () => {
        if (world.player.inside) return false;
        const m = world.player.mode;
        if (m === 'dev' || m === 'globe' || m === 'compare' || m === 'present') return false;
        const cl = document.body && document.body.classList;
        return !(cl && (cl.contains('yz-ovl') || cl.contains('yz-map-open') || cl.contains('yz-cmp') || cl.contains('yz-acct-open') || cl.contains('yz-card-open')));
      };
      const closeDlg = () => { if (N.npc && N.npc.talking && N.npc.ui) N.npc.ui.close(); };
      N.pd = e => { down = { x: e.clientX, y: e.clientY }; }; N.pu = e => { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || !canTap()) return; try { if (N.npc.tap(e.clientX, e.clientY)) { e.stopImmediatePropagation(); e.preventDefault(); } } catch (er) { /* */ } };
      N.kd = e => { if (e.code === 'Escape' && N.npc && N.npc.talking && N.npc.ui) { N.npc.ui.close(); e._yzHandled = true; e.stopImmediatePropagation(); } };
      N.cv.addEventListener('pointerdown', N.pd, true); N.cv.addEventListener('pointerup', N.pu, true);
      addEventListener('keydown', N.kd, true);
      api.on('mode', closeDlg);
      window.G27NPC = N.npc;
    },
    update(dt, world) {
      if (world.player.inside) { if (N.npc && N.npc.talking && N.npc.ui) N.npc.ui.close(); return; }
      N.npc.update(Math.min(0.05, dt));
    },
    dispose(world) { if (N.cv) { N.cv.removeEventListener('pointerdown', N.pd, true); N.cv.removeEventListener('pointerup', N.pu, true); N.cv = null; }
      if (N.kd) { removeEventListener('keydown', N.kd, true); N.kd = null; }
      N.pd = null; N.pu = null;
      if (N.npc && N.npc.ui) N.npc.ui.close();
      const st = document.getElementById('npcUiCss'); if (st) st.remove();
      document.querySelectorAll('.npcTag,.npcBub,#npcDlg').forEach(el => el.remove());
      world.providers.pedestrians = null; world.providers.density = null; try { N.npc && N.npc.dispose && N.npc.dispose(); } catch (e) { /* */ } N.npc = null; if (typeof window !== 'undefined') window.G27NPC = null; },
  });
})();
