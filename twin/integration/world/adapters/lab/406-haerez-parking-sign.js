// שלט חניה כחול "P" על עמוד 2.2 מ' · ליד מפרצי החניה, הארז · כל המידות משוער.
// טיוטת qwen2.5-coder (t:lab-haerez-parking-meter-sign-20261209g), תוקן ע"י קלוד: צבעים (כחול/P לבן), גובה השלט, עמוד אפור.
(function () {
  'use strict';
  const E = 168090, N = 636606; /* משוער – מוזז מהעמודים של 102 */
  let g = null, tex = null;
  YZW.register({ id: 'lab-haerez-parking-sign', order: 406,
    init(world) {
      const T = THREE;
      const poleMat = new T.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.6, metalness: 0.4 });
      const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.2, 8), poleMat); /* משוער */
      pole.position.y = 1.1;
      // בלי DOM (בדיקות Node) – לוח כחול בלי האות; בדפדפן זהה לקודם
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const x = c.getContext('2d');
        x.fillStyle = '#1f4fa8'; x.fillRect(0, 0, 128, 128);
        x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.strokeRect(5, 5, 118, 118);
        x.fillStyle = '#ffffff'; x.font = 'bold 90px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('P', 64, 68);
        tex = new T.CanvasTexture(c);
      }
      const sign = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.02), new T.MeshStandardMaterial(tex ? { map: tex, roughness: 0.5 } : { color: 0x1f4fa8, roughness: 0.5 })); /* משוער */
      sign.position.set(0, 1.95, 0.04);
      g = new T.Group(); g.name = 'lab-haerez-parking-sign'; g.add(pole, sign);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(m => m.dispose());
      if (tex) tex.dispose();
      g = null; tex = null;
    } });
})();
