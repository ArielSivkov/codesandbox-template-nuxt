// מרזב אנכי אפור בקצה החזית ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-rain-downpipe), תוקן ע"י קלוד (סיבוב 90° השכיב את הצינור לאורך הקיר – הוסר; dispose נפל כש-g ריק; 04.12: קוצר ל-6 מ' – חפף את המרזב 169). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-rain-downpipe', order: 154,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pipe = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 6.0, 12), new T.MeshStandardMaterial({ color: 0x8a8a86, roughness: 0.6, metalness: 0.3 })); /* משוער */
      pipe.position.set(X + 0.05, 3.0, 17.8); /* משוער – מהקרקע עד תחתית המרזב האופקי 169 בגובה 6.0 (הגג ~6 מ'); היה 9 מ' וחדר 3 מ' מעל הגג ודרך המרזב */
      g = new T.Group(); g.name = 'lab-haerez-rain-downpipe'; g.add(pipe);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
