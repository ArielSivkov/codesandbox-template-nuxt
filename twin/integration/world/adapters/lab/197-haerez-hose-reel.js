// גלגלת צינור השקיה על הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-hose-reel), תוקן ע"י קלוד (קופסה → תוף עגול על הקיר; פלסטיק: metalness 0.7→0). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-hose-reel',
    order: 197,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const drum = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.1, 16) /* משוער */, new T.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.7, metalness: 0 }));
      drum.rotation.z = Math.PI / 2; /* ציר התוף ניצב לקיר */
      drum.position.set(X + 0.05, 0.8, -2.0); /* משוער – צמוד לקיר; z=19 יצא מעבר לקצה הפלינתה (146, עד z≈18) */
      g = new T.Group();
      g.name = 'lab-haerez-hose-reel';
      g.add(drum);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
      else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    }
  });
}());
