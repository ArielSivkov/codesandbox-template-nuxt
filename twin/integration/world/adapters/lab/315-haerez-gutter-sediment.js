// פס משקע כהה לאורך תעלת הניקוז ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-gutter-sediment',
        order: 315,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.08 /* משוער */, 0.003 /* משוער */, 6 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x5a5146, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.InstancedMesh(geometry, material, 1);
            const m4 = new T.Matrix4();
            m4.makeTranslation(X + 3.55 /* משוער */, 0.0215 /* משוער */, 12 /* משוער */);
            mesh.setMatrixAt(0, m4);
            g = new T.Group();
            g.name = 'lab-haerez-gutter-sediment';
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
