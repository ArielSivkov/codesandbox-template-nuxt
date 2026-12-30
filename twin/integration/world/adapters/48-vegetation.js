/* מתאם: מחלקת הצמחייה (swarm/vegetation/vegetation.js — ES module): עצים לפי מין (פיקוס, זית, דקלים…), כיסוי קרקע (דשא/חול/דיונה),
 * עונות לפי תאריך העולם, נדנוד ברוח מהמקור האחד, LOD רשת→כרטיס. אריחים: mods/vegetation/data/tiles/g/<key>.json.gz לפי האריחים של המשחק.
 * כנות: כל הצמחייה באשדוד כרגע משוערת (אין עצי OSM בדגימה) — התווית מוצגת ב-HUD ובלוח המודולים.
 * גדוד הצמחייה (24.11.2026): עם js/flora.js (?flora=0 מכבה) — עצים מכרטיסי עלים עם טקסטורות, גזע מעוגל עם קליפה, לילה ופנסים, צל רק לקרובים.
 * דקל דור 2 (29.12.2026, משוער): גובה ריאלי, כתר וגזע שלא נמתחים עם הגובה, כתר צפוף לדקלים הקרובים. ?palm=0 מחזיר את הקודם, ?palmhero=0 מכבה רק את הכתר הצפוף.
 * מחלקת הצמחייה מציירת עכשיו את *כל* העצים: עצי הרחוב והדקלים של world.js נמסרים לה כמשבצות (בלי כפילות ברדיוס 6 מ'),
 * ו-world.js מפסיק לצייר אותם (W.setTreesExternal). אריחי הכיסוי הארצי (בלי שכבת צמחייה) מקבלים אריח ריק + המשבצות.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof YZW === 'undefined') return;
  const V = { veg: null, root: null, world: null, keys: new Set(), pending: new Set(), fed: new Set(), F: null, lightT: 0, slots: 0, gen: 0 };
  try { window.YZVeg = V; } catch (_) {}
  const qs = (() => { try { return new URLSearchParams((typeof location !== 'undefined' && location && location.search) || ''); } catch (_) { return { get: () => null }; } })();
  async function fetchJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); let b = await r.arrayBuffer(); if (b.byteLength >= 2) { const u = new Uint8Array(b, 0, 2);
    if (u[0] === 0x1f && u[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } return JSON.parse(new TextDecoder().decode(b)); }
  const owns = W => !!(W && W.setTreesExternal);   // world.js יודע להסתיר את העצים שלו → אפשר למסור אותם כמשבצות
  function emptyTile(key) { const ks = (key == null || typeof key === 'symbol') ? '' : String(key); const parts = ks.split('_').map(Number); const tx = Number.isFinite(parts[0]) ? parts[0] : 0, ty = Number.isFinite(parts[1]) ? parts[1] : 0; return { key: ks, ox: tx * 1000, oy: ty * 1000, n: 0, E: new Float64Array(0), N: new Float64Array(0), h: new Float32Array(0), sp: new Uint8Array(0), src: new Uint8Array(0), codes: [], lc: null }; }
  /** עצי הרחוב (c=2) והדקלים (c≥3) של world.js → משבצות. מין לעצי רחוב לפי פלטת הרחוב של המחלקה; דקלים: תמר/וושינגטוניה לפי גוש 250 מ'. */
  // צמח לא עומד על אספלט: אריחי הצמחייה נוצרו עם מסכת כבישים גסה (10 מ'), ולכן חלקם על הכביש המצויר (בדיקת שפיות 02.12)
  const offRoad = world => { const W = world && world.data && world.data.W; return W && W.roadClear ? (x, z) => W.roadClear(x, z, 0.5) : null; };
  function feed(world, t) {
    const W = world && world.data && world.data.W; if (!V.veg || !t || !owns(W) || !W.treesExternal || !V.keys.has(t.key) || V.fed.has(t.key) || !t.hi) return;   // ?worldtrees=1 → world.js מצייר בעצמו, לא מוסרים
    const slots = [], tr = t.treeXZ, pa = t.palms && t.palms.userData && t.palms.userData.xz;
    if (tr) for (let i = 0; i < tr.length; i += 2) slots.push({ x: tr[i], z: tr[i + 1], cls: 2, maxCrown: 9 });
    if (pa) for (let i = 0; i < pa.length; i += 2) { const E = pa[i] + W.OX, N = W.OY - pa[i + 1], b = (Math.imul(Math.floor(E / 250), 73856093) ^ Math.imul(Math.floor(N / 250), 19349663)) >>> 0;
      slots.push({ x: pa[i], z: pa[i + 1], species: b % 100 < 55 ? 'PHOE' : 'WASH' }); }
    const ok = offRoad(world); V.fed.add(t.key); if (ok) for (let i = slots.length - 1; i >= 0; i--) if (!ok(slots[i].x, slots[i].z)) slots.splice(i, 1);
    if (slots.length) V.slots += V.veg.fillSlots(t.key, slots, { dedupe: 6 });
  }
  async function add(world, t) { if (!t || !t.blds) return; const key = t.key; if (V.keys.has(key) || V.pending.has(key)) return; const gen = V.gen; V.pending.add(key);
    try {
      if (window.W27 && W27.isExtra && W27.isExtra(key)) {   // לאריחי הכיסוי הארצי אין שכבת צמחייה — אריח ריק שמקבל את עצי world.js
        if (V.gen === gen && owns(world.data.W) && V.veg && world.data.tiles.has(key)) { V.veg.addTile(key, emptyTile(key)); V.keys.add(key); feed(world, t); } return; }
      const g = await fetchJSON('mods/vegetation/data/tiles/g/' + key + '.json.gz'); if (V.gen !== gen || !V.veg || !world.data.tiles.has(key)) return; V.veg.addTile(key, g, { keep: offRoad(world) }); if (t.terrain) V.veg.applyGroundCover(t.terrain, key); V.keys.add(key); feed(world, t); }
    catch (e) { /* אריח בלי צמחייה — לא שגיאה */ if (V.gen === gen && V.veg && owns(world.data.W) && !V.keys.has(key) && world.data.tiles.has(key)) { V.veg.addTile(key, emptyTile(key)); V.keys.add(key); feed(world, t); } }
    finally { V.pending.delete(key); } }
  // בהירות הכרטיסים הרחוקים (נאפו באור יום) = יחס התאורה עכשיו לתאורת האפייה → בלילה הם לא "זוהרים"
  const lum = c => c ? (0.2126 * (c.r || 0) + 0.7152 * (c.g || 0) + 0.0722 * (c.b || 0)) : 0;
  let BAKE = null;
  function farLight(world) {
    if (!world) return;
    const h = world.hemi, s = world.sunLight; if (!h || !V.veg || !V.veg.setLight) return;
    if (!BAKE) {
      if (typeof THREE === 'undefined' || !THREE || !THREE.Color) return;
      const C = x => new THREE.Color(x);
      BAKE = 1.35 * (lum(C(0xdfeaff)) * 0.6 + lum(C(0x6a5a40)) * 0.4) + 2.2 * lum(C(0xfff2dd)) * 0.5;
    }
    const now = h.intensity * (lum(h.color) * 0.6 + lum(h.groundColor) * 0.4) + (s && s.visible !== false ? s.intensity * lum(s.color) * 0.5 : 0);
    const ufn = V.F && V.F.uniforms && V.F.uniforms.uFloraNight ? V.F.uniforms.uFloraNight.value : 0;
    const lift = Number.isFinite(ufn) ? ufn * Math.PI : 0;
    const ratio = (now + lift) / BAKE;
    if (Number.isFinite(ratio)) V.veg.setLight(Math.max(0.08, Math.min(1.25, ratio)));
  }
  try {
    YZW.register({
      id: 'vegetation', name: 'צמחייה: עצים, דשא, דיונות, עונות, רוח (משוער)', dept: 'vegetation', order: 48,
      late: true,   // בחירת LOD אחרי עדכון המצב והמצלמה: במצבי תוסף (עין גדולה, מטוס…) המצלמה שמציירת ≠ מצלמת המשחק — אחרת עצים שבתמונה לא נבחרים
      async init(world, api) {
        if (V.veg) { try { V.veg.dispose(); } catch (e) { /* */ } V.veg = null; V.keys.clear(); V.pending.clear(); V.fed.clear(); }
        if (!world || !api || !world.data || !world.data.W || typeof api.group !== 'function') return;
        const gen = ++V.gen;
        const mod = await import(new URL('mods/vegetation/vegetation.js', location.href).href);
        if (V.gen !== gen) return;
        const W = world.data.W;
        const isHigh = !!(world.quality && world.quality.tier === 'high');
        V.F = qs.get('flora') !== '0' && window.ESHFlora && ESHFlora.init ? ESHFlora : null;
        V.world = world;
        V.root = api.group();
        V.veg = mod.createVegetation(THREE, { renderer: world.renderer, scene: V.root, origin: { OX: W.OX, OY: W.OY }, heightAt: (x, z) => Math.max(0, typeof world.data.H === 'function' ? world.data.H(x, z) : 0), budget: isHigh ? 'desktop' : 'phone', flora: V.F, floraNormal: isHigh,
          palm2: !!(V.F && V.F.palm2), palmHero: qs.get('palmhero') !== '0', budgetOverride: world.quality && world.quality.tier === 'low' ? { heroMax: 6, heroNear: 24 } : undefined });   // דקל דור 2: ?palm=0 מכבה הכול, ?palmhero=0 רק את הכתר הצפוף לקרובים   // מפת נורמל לעלים רק בשכבה הגבוהה: בטלפון היא ~חצי מעלות הציור של העצים הקרובים (נמדד)
        if (owns(W) && qs.get('worldtrees') !== '1') W.setTreesExternal(true);   // ?worldtrees=1 — להשוואה: גם העצים של world.js (כפילויות)
        const sync = () => { if (V.gen !== gen || !V.veg) return; if (world.weather && world.weather.wind) V.veg.setWind(world.weather.wind); if (world.clock && world.clock.date) V.veg.setDate(world.clock.date); }; if (api.on) api.on('env', sync); sync();
        if (api.eachTile) api.eachTile((t, kind) => { if (V.gen !== gen || !V.veg || !t) return; if (kind === 'remove') { V.fed.delete(t.key); if (V.keys.delete(t.key)) V.veg.removeTile(t.key); } else if (kind === 'add') add(world, t); else if (kind === 'lod') feed(world, t); });
      },
      update(dt, world) {
        if (!V.veg || !world) return;
        const d = Number.isFinite(dt) && dt >= 0 ? dt : 0;
        let cam = null;
        try { cam = world.camera; } catch (_) { cam = null; }
        if (cam && typeof V.veg.update === 'function') { try { V.veg.update(cam, d); } catch (_) {} }
        if (V.F && typeof V.F.update === 'function') { try { V.F.update(world); } catch (_) {} }
        V.lightT = (Number.isFinite(V.lightT) ? V.lightT : 0) - d;
        if (V.lightT <= 0) { V.lightT = 1; try { farLight(world); } catch (_) {} }
      },
      dispose(world) { V.gen++; if (V.veg) try { V.veg.dispose(); } catch (e) { /* */ } if (V.root && V.root.parent) { try { V.root.parent.remove(V.root); } catch (_) {} } V.root = null; V.veg = null; V.F = null; V.keys.clear(); V.pending.clear(); V.fed.clear(); V.slots = 0; V.lightT = 0; const w = world || V.world; V.world = null; const W = w && w.data && w.data.W; if (owns(W)) try { W.setTreesExternal(false); } catch (_) {} },
      hudPanels: [{ id: 'veg', render(el, world) { try { if (!el || !world || !world.player) return; if (world.player.mode === 'dev' && V.keys.size) el.textContent = '🌳 צמחייה משוערת — אין עדיין נתוני עצים מ-OSM באשדוד'; } catch (_) {} } }],
    });
  } catch (_) {}
})();
