/* מתאם: חבילת הנכסים CC0 (swarm/assets/pack/models, תקציב BUDGET-mobile.txt): מחליף את רכב המשחק (קופסה אדומה) בדגם car_sedan.glb
 * (440 משולשים, 11KB, בתקציב "רכב ≤ 5,000"). הגלגלים המקוריים מוסתרים; הלוגיקה של המשחק (תנועה, התנגשות) לא משתנה.
 */
(function () {
  'use strict';
  const S = { car: null, model: null, hidden: [], gen: 0 };
  function disposeModel(m) {
    if (!m || typeof m.traverse !== 'function') return;
    try {
      m.traverse(o => {
        if (!o) return;
        try { if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose(); } catch (_) {}
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        ms.forEach(mm => {
          if (!mm) return;
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
            try { if (mm[k] && typeof mm[k].dispose === 'function') mm[k].dispose(); } catch (_) {}
          }
          try { if (typeof mm.dispose === 'function') mm.dispose(); } catch (_) {}
        });
      });
    } catch (_) {}
  }
  const spec = Object.freeze({
    id: 'assets', name: 'נכסי CC0: דגם רכב', dept: 'assets', order: 56,
    async init(world, api) {
      if (!world || !api) return;
      spec.dispose();
      // מונע הורדה כפולה של vendor/loaders.js ו-car_sedan.glb כשכבר הותקן דגם רכב או רכב אריאל
      try {
        if (world.arielCar) return;
        let already = false;
        const scPre = world.scene;
        if (scPre && typeof scPre.traverse === 'function') {
          scPre.traverse(o => { if (!already && o && o.userData && o.userData.wheels && o.isGroup && (o.userData.model || (Array.isArray(o.children) && o.children.some(c => c && c.name === 'ariel-a1')))) already = true; });
        }
        if (already) return;
      } catch (_) {}
      const myGen = ++S.gen;
      let G = null;
      try { G = window.ESH_GLTF; } catch (_) { G = null; }
      if (!G) { if (typeof api.loadScript !== 'function') return; await api.loadScript('vendor/loaders.js'); try { G = window.ESH_GLTF; } catch (_) { G = null; } }
      if (myGen !== S.gen) return;
      if (!G || !G.GLTFLoader) return;
      if (typeof G.GLTFLoader !== 'function') return;
      const L = new G.GLTFLoader(); if (G.MeshoptDecoder && typeof L.setMeshoptDecoder === 'function') L.setMeshoptDecoder(G.MeshoptDecoder);
      const gltf = await new Promise((ok, no) => { try { L.load('mods/assets/models/car_sedan.glb', ok, undefined, no); } catch (e) { no(e); } });
      if (!gltf || !gltf.scene) return;
      let sc = null;
      try { sc = world && world.scene; } catch (_) { sc = null; }
      if (myGen !== S.gen || !sc || typeof sc.traverse !== 'function' || typeof THREE === 'undefined' || typeof THREE.Box3 !== 'function' || typeof THREE.Vector3 !== 'function') { disposeModel(gltf.scene); return; }
      try { sc.traverse(o => { if (!S.car && o && o.userData && o.userData.wheels && o.isGroup) S.car = o; }); } catch (_) {}
      if (!S.car) { disposeModel(gltf.scene); throw new Error('רכב המשחק לא נמצא'); }
      const m = gltf.scene;
      let hasAriel = false;
      try {
        const box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(1e-3, Number.isFinite(sz.x) ? sz.x : 0, Number.isFinite(sz.z) ? sz.z : 0);
        const k = 4.3 / maxDim; m.scale.setScalar(k); if (Number.isFinite(sz.x) && Number.isFinite(sz.z) && sz.x > sz.z) m.rotation.y = Math.PI / 2;
        box.setFromObject(m); if (Number.isFinite(box.min.y)) m.position.y -= box.min.y; m.traverse(o => { if (o && o.isMesh) { o.castShadow = true; } });
        const isAriel = c => c && (c.name === 'ariel-a1' || c.name === 'ariel-a1-beam');
        const kids = Array.isArray(S.car.children) ? S.car.children : [];
        hasAriel = !!(world.arielCar || kids.some(isAriel));
        for (const c of kids) { if (c && c.visible && !isAriel(c)) { c.visible = false; S.hidden.push(c); } }
        if (hasAriel) m.visible = false;
        S.car.add(m);
        S.model = m;
      } catch (err) {
        disposeModel(m);
        if (!hasAriel) for (const c of S.hidden) if (c) { try { c.visible = true; } catch (_) {} }
        S.hidden = []; S.model = null; S.car = null;
        throw err;
      }
    },
    dispose() {
      S.gen++;
      if (S.model) {
        try { if (S.car && typeof S.car.remove === 'function') S.car.remove(S.model); } catch (_) {}
        disposeModel(S.model);
      }
      let hasAriel = false;
      try { hasAriel = !!(S.car && Array.isArray(S.car.children) && S.car.children.some(c => c && c.name === 'ariel-a1')); } catch (_) { hasAriel = false; }
      if (!hasAriel) for (const c of S.hidden) if (c) { try { c.visible = true; } catch (_) {} }
      S.hidden = []; S.model = null; S.car = null;
    },
  });
  try { if (typeof window !== 'undefined' && typeof YZW !== 'undefined' && YZW && typeof YZW.register === 'function') YZW.register(spec); } catch (_) {}
})();
