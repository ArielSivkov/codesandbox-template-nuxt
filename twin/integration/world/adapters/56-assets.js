/* מתאם: חבילת הנכסים CC0 (swarm/assets/pack/models, תקציב BUDGET-mobile.txt): מחליף את רכב המשחק (קופסה אדומה) בדגם car_sedan.glb
 * (440 משולשים, 11KB, בתקציב "רכב ≤ 5,000"). הגלגלים המקוריים מוסתרים; הלוגיקה של המשחק (תנועה, התנגשות) לא משתנה.
 */
(function () {
  'use strict';
  const S = { car: null, model: null, hidden: [] };
  YZW.register({
    id: 'assets', name: 'נכסי CC0: דגם רכב', dept: 'assets', order: 56,
    async init(world, api) {
      if (!window.ESH_GLTF) await api.loadScript('vendor/loaders.js');
      const G = window.ESH_GLTF, L = new G.GLTFLoader(); if (G.MeshoptDecoder) L.setMeshoptDecoder(G.MeshoptDecoder);
      const gltf = await new Promise((ok, no) => L.load('mods/assets/models/car_sedan.glb', ok, undefined, no));
      world.scene.traverse(o => { if (!S.car && o.userData && o.userData.wheels && o.isGroup) S.car = o; });
      if (!S.car) throw new Error('רכב המשחק לא נמצא');
      const m = gltf.scene; const box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3());
      const k = 4.3 / Math.max(sz.x, sz.z); m.scale.setScalar(k); if (sz.x > sz.z) m.rotation.y = Math.PI / 2;
      box.setFromObject(m); m.position.y -= box.min.y; m.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      const isAriel = c => c && (c.name === 'ariel-a1' || c.name === 'ariel-a1-beam');
      const hasAriel = !!(world.arielCar || S.car.children.some(isAriel));
      for (const c of S.car.children) { if (c.visible && !isAriel(c)) { c.visible = false; S.hidden.push(c); } }
      if (hasAriel) m.visible = false;
      S.car.add(m); S.model = m;
    },
    dispose() {
      if (S.model) {
        if (S.car) S.car.remove(S.model);
        S.model.traverse(o => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach(mm => mm && mm.dispose && mm.dispose()); });
      }
      const hasAriel = !!(S.car && S.car.children.some(c => c && c.name === 'ariel-a1'));
      if (!hasAriel) for (const c of S.hidden) c.visible = true;
      S.hidden = []; S.model = null; S.car = null;
    },
  });
})();
