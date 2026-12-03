// שלט ירוק עם חץ להכוונה למקלט על חזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-shelter-sign), תוקן ע"י קלוד (השלט ריחף מטר מהקיר). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-shelter-sign', order: 137,
    init(world) {
      const T = THREE, X = -6.0, YB = 2.0; /* משוער */
      const plate = new T.Mesh(new T.BoxGeometry(0.01, 0.3, 0.5), new T.MeshStandardMaterial({ color: 0x1f7a3a, roughness: 0.6, metalness: 0.1 })); /* משוער */
      const arrow = new T.Mesh(new T.BoxGeometry(0.005, 0.08, 0.3), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })); /* משוער */
      plate.position.set(X + 0.005, YB, 14.5); /* צמוד לקיר */
      arrow.position.set(X + 0.0125, YB, 14.5); /* לפני הלוח */
      g = new T.Group(); g.name = 'lab-haerez-shelter-sign'; g.add(plate, arrow);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
