// טלאי אספלט במדרכה ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-asphalt-patch',
        order: 296,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.8 /* משוער */, 0.003 /* משוער */, 0.5 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x3d3d3b, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 1.5 /* משוער */, 0.0015 /* משוער */, 10.5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-asphalt-patch';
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
