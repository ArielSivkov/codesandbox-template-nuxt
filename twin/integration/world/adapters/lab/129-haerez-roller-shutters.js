// שני תריסי גלילה עם ארגז על חלונות בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roller-shutters), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-roller-shutters', order: 129,
    init(world) {
      const T = THREE, X = -6.0, ZS = [-10, -13], YB = 4.3; /* משוער – YB = מרכז ארגז התריס */
      const boxes = new T.InstancedMesh(new T.BoxGeometry(0.2, 0.2, 1.4), new T.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.6, metalness: 0.05 }), 2); /* משוער */
      const slats = new T.InstancedMesh(new T.BoxGeometry(0.03, 1.2, 1.3), new T.MeshStandardMaterial({ color: 0xc9c7c2, roughness: 0.7, metalness: 0.05 }), 2); /* משוער */
      const m = new T.Matrix4();
      ZS.forEach((z, i) => {
        boxes.setMatrixAt(i, m.makeTranslation(X + 0.1, YB, z));
        slats.setMatrixAt(i, m.makeTranslation(X + 0.115, YB - 0.7, z));
      });
      g = new T.Group(); g.name = 'lab-haerez-roller-shutters'; g.add(boxes, slats);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
