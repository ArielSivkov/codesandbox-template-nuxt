// תמרור עצור (מתומן אדום, מסגרת לבנה) על עמוד שחור-לבן 2.4 מ' · יציאה מרחוב הארז · כל המידות משוער.
// טיוטת qwen2.5-coder (t:lab-haerez-stop-sign-20261209g), תוקן ע"י קלוד: מתומן במקום מלבן, שלט בראש העמוד, פסים בעמוד.
(function () {
  'use strict';
  const E = 168112, N = 636592; /* משוער – מוזז מהעמודים של 102 */
  let g = null;
  YZW.register({ id: 'lab-haerez-stop-sign', order: 403,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const white = new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 });
      const black = new T.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
      const red = new T.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 });
      const pole = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 2.4, 10), white); /* משוער */
      pole.position.y = 1.2;
      const bands = new T.InstancedMesh(new T.CylinderGeometry(0.037, 0.037, 0.2, 10), black, 4);
      for (let i = 0; i < 4; i++) bands.setMatrixAt(i, m.makeTranslation(0, 0.3 + i * 0.4, 0));
      const oct = r => { const geo = new T.CylinderGeometry(r, r, 0.015, 8); geo.rotateX(Math.PI / 2); geo.rotateZ(Math.PI / 8); return geo; };
      const frame = new T.Mesh(oct(0.33), white); frame.position.set(0, 2.15, 0.045); /* משוער */
      const face = new T.Mesh(oct(0.3), red); face.position.set(0, 2.15, 0.055);
      g = new T.Group(); g.name = 'lab-haerez-stop-sign'; g.add(pole, bands, frame, face);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(x => x.dispose());
      g = null;
    } });
})();
