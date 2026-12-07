// כתם שלולית שהתייבשה על הכביש ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-puddle-stain',
        order: 293,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.9 /* משוער */, 0.002 /* משוער */, 0.6 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.3, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 4.5 /* משוער */, 0.001 /* משוער */, 9.0 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-puddle-stain';
            g.add(mesh);
            if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
            else world.scene.add(g);
        },
        dispose: function () {
            if (!g) return;
            if (g.parent) g.parent.remove(g);
            g.traverse(function (c) {
                if (c.isMesh) {
                    c.geometry.dispose();
                    c.material.dispose();
                }
            });
            g = null;
        }
    });
}());
