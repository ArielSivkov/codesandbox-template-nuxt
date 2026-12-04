// שלט 'גבעת יונה' על בסיס אבן ליד הפרגולה – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד
(function () {
  'use strict';
  const PW = 1.2, PD = 0.9, PH = 0.4, SW = 0.8, SHh = 0.5, TILT = Math.PI / 6;
  const E = 166560, N = 635786;
  function plaqueTex() {
    const c = (typeof document !== 'undefined' && document.createElement) ? document.createElement('canvas') : null;
    if (c) { c.width = 512; c.height = 320; }
    const x = c && c.getContext && c.getContext('2d');
    if (!x) return new THREE.DataTexture(new Uint8Array([140, 106, 60, 255]), 1, 1);
    x.fillStyle = '#8c6a3c'; x.fillRect(0, 0, 512, 320); // רקע ברונזה – בלי רקע שקוף המפה מחשיכה את כל השלט
    x.strokeStyle = '#3b2a14'; x.lineWidth = 10; x.strokeRect(14, 14, 484, 292);
    x.fillStyle = '#2a1d0e'; x.font = 'bold 96px "Noto Sans Hebrew", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
    x.fillText('גבעת יונה', 256, 160);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace || t.colorSpace; return t;
  }
  let grp = null, tex = null;
  function free(root) {
    const seen = new Set();
    if (tex) { seen.add(tex); tex.dispose(); tex = null; }
    if (!root) return;
    if (root.parent) root.parent.remove(root);
    root.traverse(o => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of ms) if (m && !seen.has(m)) { seen.add(m); if (m.map && !seen.has(m.map)) { seen.add(m.map); m.map.dispose(); } m.dispose(); }
    });
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-jonah-plaque', order: 79,
    init(world) {
      free(grp); grp = null;
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      const T = THREE, g = new T.Group(); g.name = 'lab-jonah-plaque'; grp = g;
      const base = new T.Mesh(new T.BoxGeometry(PW, PH, PD), new T.MeshStandardMaterial({ color: 0xcfc6b2, roughness: 0.95 }));
      base.position.y = PH / 2; base.castShadow = base.receiveShadow = true; g.add(base);
      tex = plaqueTex();
      const plate = new T.Mesh(new T.BoxGeometry(SW, SHh, 0.02), new T.MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.45 }));
      plate.rotation.x = -(Math.PI / 2 - TILT); // משופע 30° מהאופק, פונה למעלה ול־+z
      plate.position.y = PH + Math.sin(TILT) * SHh / 2 + 0.01; plate.castShadow = true; g.add(plate);
      if (hasPlace) window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    update() {}, dispose() { free(grp); grp = null; } });
})();
