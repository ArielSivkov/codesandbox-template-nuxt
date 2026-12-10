// תמרור מעבר חציה: עמוד אפור 2.4 מ', לוח כחול 0.6×0.6 עם משולש לבן והולך רגל שחור, 2 עמודים 10 מ' זה מזה · הארז E≈168120 N≈636580 משוער.
(function () {
  'use strict';
  const E = 168120, N = 636580; /* משוער */
  let g = null, tex = null;
  function drawSign(ctx) {
    ctx.fillStyle = '#1f4fbf'; ctx.fillRect(0, 0, 256, 256);
    ctx.beginPath(); ctx.moveTo(128, 28); ctx.lineTo(28, 220); ctx.lineTo(228, 220); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.beginPath(); ctx.arc(128, 105, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(122, 120, 12, 45);
    ctx.fillRect(106, 128, 44, 7);
    ctx.fillRect(116, 165, 7, 35); ctx.fillRect(134, 165, 7, 35);
  }
  YZW.register({ id: 'lab-haerez-crosswalk-sign', order: 404,
    init(world) {
      const T = THREE;
      const gray = new T.MeshStandardMaterial({ color: 0xbfc2c4, roughness: 0.6, metalness: 0.4 });
      const boardMat = new T.MeshStandardMaterial({ color: 0x1f4fbf, roughness: 0.7 });
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256;
        drawSign(c.getContext('2d'));
        tex = new T.CanvasTexture(c); boardMat.map = tex; boardMat.color.set(0xffffff);
      }
      const postGeo = new T.CylinderGeometry(0.04, 0.04, 2.4, 10); /* משוער */
      const frameGeo = new T.BoxGeometry(0.62, 0.62, 0.03);
      const boardGeo = new T.PlaneGeometry(0.6, 0.6);
      g = new T.Group(); g.name = 'lab-haerez-crosswalk-sign';
      [-5, 5].forEach(x => {
        const p = new T.Mesh(postGeo, gray); p.position.set(x, 1.2, 0);
        const f = new T.Mesh(frameGeo, gray); f.position.set(x, 2.1, 0.06);
        const b = new T.Mesh(boardGeo, boardMat); b.position.set(x, 2.1, 0.077);
        g.add(p, f, b);
      });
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
