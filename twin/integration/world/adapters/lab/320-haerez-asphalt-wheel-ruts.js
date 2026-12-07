// שני פסי גלגלים כהים ומלוטשים באספלט של רחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-asphalt-wheel-ruts',
        order: 320,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.5 /* משוער */, 0.003 /* משוער */, 10 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x2b2b2a, roughness: 0.75, metalness: 0 });
            material.polygonOffset = true;
            material.polygonOffsetFactor = -2;
            material.polygonOffsetUnits = -2;
            const mesh = new T.InstancedMesh(geometry, material, 2);
            const m4 = new T.Matrix4();
            m4.makeTranslation(X + 5.9 /* משוער */, 0.0015 /* משוער */, 26 /* משוער */);
            mesh.setMatrixAt(0, m4);
            m4.makeTranslation(X + 7.6 /* משוער */, 0.0015 /* משוער */, 26 /* משוער */);
            mesh.setMatrixAt(1, m4);
            g = new T.Group();
            g.name = 'lab-haerez-asphalt-wheel-ruts';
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
