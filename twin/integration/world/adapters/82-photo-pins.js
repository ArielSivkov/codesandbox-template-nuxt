// סיכות מיקום לצילומי הקטלוג (כלי השוואה): ‎?photopins=1 – סיכה ורודה דקה (3 מ') בכל מיקום צילום (ITM). המיקומים מהקטלוג – משוער, לא נמדד.
// טיוטת ענן (qwen2.5-coder, t:code-photo-pins-20261209b), נסקרה ע"י קלוד 09.12.2026. הועבר מ-lab/394 ל-adapters (09.12, א): בדיקות lab הן לפרטי גיאומטריה בלבד.
'use strict';
(function () {
  if (!window.YZW) return;
  let groups = [], geo = null, mat = null, alive = false;
  YZW.register({
    id: 'lab-photo-pins', order: 394,
    init() {
      if (new URLSearchParams(location.search).get('photopins') !== '1' || !window.THREE) return;
      alive = true;
      geo = new THREE.CylinderGeometry(0.05, 0.05, 3, 8);
      mat = new THREE.MeshBasicMaterial({ color: 0xff00ff });
      fetch('../../data/photos/catalog-001-122.gemini-v2.json')
        .then((r) => r.json())
        .then((d) => {
          if (!alive || typeof window.YZW_placeITM !== 'function') return;
          const items = Array.isArray(d) ? d : (d.items || d.observations || []);
          for (const it of items) {
            const E = parseFloat(it.itm_e != null ? it.itm_e : it.easting);
            const N = parseFloat(it.itm_n != null ? it.itm_n : it.northing);
            if (!isFinite(E) || !isFinite(N)) continue;
            const g = new THREE.Group();
            g.name = 'photo-pin-' + (it.photo_index != null ? it.photo_index : it.id);
            const m = new THREE.Mesh(geo, mat);
            m.position.y = 1.5;
            g.add(m);
            window.YZW_placeITM(g, E, N);
            groups.push(g);
          }
        })
        .catch((e) => console.warn('lab-photo-pins:', e && e.message));
    },
    dispose() {
      alive = false;
      for (const g of groups) if (g.parent) g.parent.remove(g);
      groups = [];
      if (geo) geo.dispose();
      if (mat) mat.dispose();
      geo = mat = null;
    }
  });
})();
