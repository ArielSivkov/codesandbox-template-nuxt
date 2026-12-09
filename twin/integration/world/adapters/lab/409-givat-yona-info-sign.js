// שלט מידע 1.2×0.8 מ' על שני עמודים חומים, כותרת "גבעת יונה" · גבעת יונה · כל המידות משוער.
// טיוטת qwen2.5-coder (t:lab-givat-yona-info-sign-20261209h), תוקן ע"י קלוד: שני עמודים, מסגרת חומה, לוח מול המסגרת (z-fighting), dispose לטקסטורה.
(function () {
  'use strict';
  const E = 163605, N = 635912; /* משוער */
  let g = null, tex = null;
  YZW.register({ id: 'lab-givat-yona-info-sign', order: 409,
    init(world) {
      const T = THREE;
      const brown = new T.MeshStandardMaterial({ color: 0x5a3e2b, roughness: 0.6, metalness: 0.4 });
      const postGeo = new T.CylinderGeometry(0.035, 0.035, 1.8, 10); /* משוער */
      const p1 = new T.Mesh(postGeo, brown), p2 = new T.Mesh(postGeo, brown);
      p1.position.set(-0.55, 0.9, 0); p2.position.set(0.55, 0.9, 0);
      const frame = new T.Mesh(new T.BoxGeometry(1.24, 0.84, 0.03), brown);
      frame.position.set(0, 1.38, 0.04);
      // בלי DOM (בדיקות Node) – לוח בהיר בלי כיתוב; בדפדפן זהה לקודם
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = 512; c.height = 340;
        const x = c.getContext('2d');
        x.fillStyle = '#efe9da'; x.fillRect(0, 0, 512, 340);
        x.fillStyle = '#2f4a2a'; x.fillRect(0, 0, 512, 70);
        x.fillStyle = '#ffffff'; x.font = 'bold 44px Arial'; x.textAlign = 'center'; x.direction = 'rtl';
        x.fillText('גבעת יונה', 256, 50);
        tex = new T.CanvasTexture(c);
      }
      const board = new T.Mesh(new T.PlaneGeometry(1.2, 0.8), new T.MeshStandardMaterial(tex ? { map: tex, roughness: 0.7 } : { color: 0xefe9da, roughness: 0.7 }));
      board.position.set(0, 1.38, 0.057);
      g = new T.Group(); g.name = 'lab-givat-yona-info-sign'; g.add(p1, p2, frame, board);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const geos = new Set(), mats = new Set();
      g.traverse(c => { if (c.isMesh) { geos.add(c.geometry); mats.add(c.material); } });
      geos.forEach(o => o.dispose()); mats.forEach(m => m.dispose());
      if (tex) tex.dispose();
      g = null; tex = null;
    } });
})();
